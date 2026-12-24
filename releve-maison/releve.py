#!/usr/bin/env python3
"""La relève de la maison — lit Home Assistant et écrit un livret pour ses habitants.

Lecture seule : l'outil ne fait qu'interroger Home Assistant (états, pièces,
configuration des automatisations). Il n'appelle aucun service et n'écrit rien.

    python releve.py --demo
    python releve.py --url http://homeassistant.local:8123      (jeton dans HA_TOKEN)
    python releve.py --depuis instantane.json --config livret.toml

Python 3.11 ou plus récent, sans dépendance.
"""
from __future__ import annotations

import argparse
import datetime as dt
import fnmatch
import html
import json
import os
import sys
import tomllib
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ICI = Path(__file__).resolve().parent

# --------------------------------------------------------------------------
# 1. Lecture de Home Assistant
# --------------------------------------------------------------------------

GABARIT_PIECES = """
{% set ns = namespace(et=[], p=[], e=[]) %}
__ETAGES__
{% for a in areas() %}
{% set ns.p = ns.p + [{'id': a, 'nom': area_name(a), 'etage': __ETAGE_DE__}] %}
{% for x in area_entities(a) %}{% if not is_hidden_entity(x) %}
{% set ns.e = ns.e + [{'id': x, 'piece': a}] %}
{% endif %}{% endfor %}
{% endfor %}
{{ {'etages': ns.et, 'pieces': ns.p, 'entites': ns.e} | to_json }}
"""
BOUCLE_ETAGES = (
    "{% for f in floors() %}"
    "{% set ns.et = ns.et + [{'id': f, 'nom': floor_name(f)}] %}{% endfor %}"
)
GABARIT_APPAREILS = """
{% set ns = namespace(d=[]) %}
{% for d in __IDS__ %}
{% set ns.d = ns.d + [{'id': d, 'nom': device_attr(d, 'name_by_user') or device_attr(d, 'name'), 'piece': area_id(d)}] %}
{% endfor %}
{{ ns.d | to_json }}
"""


class ErreurHA(Exception):
    pass


class HomeAssistant:
    def __init__(self, url: str, jeton: str):
        self.base = url.rstrip("/")
        self.jeton = jeton

    def _appel(self, chemin: str, corps: dict | None = None) -> str:
        req = urllib.request.Request(self.base + chemin)
        req.add_header("Authorization", "Bearer " + self.jeton)
        donnees = None
        if corps is not None:
            donnees = json.dumps(corps).encode()
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, donnees, timeout=30) as rep:
                return rep.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            if e.code == 401:
                raise ErreurHA("Jeton refusé par Home Assistant (401).") from e
            raise ErreurHA(f"{chemin} : erreur {e.code}") from e
        except (urllib.error.URLError, TimeoutError) as e:
            raise ErreurHA(f"Home Assistant injoignable à {self.base} : {e}") from e

    def json(self, chemin: str):
        return json.loads(self._appel(chemin))

    def gabarit(self, texte: str):
        """Fait évaluer un gabarit par Home Assistant (calcul, sans effet)."""
        return json.loads(self._appel("/api/template", {"template": texte}))


def lire(ha: HomeAssistant) -> dict:
    """Interroge Home Assistant et renvoie un instantané (dictionnaire JSON)."""
    cfg = ha.json("/api/config")
    etats = ha.json("/api/states")

    avec_etages = GABARIT_PIECES.replace("__ETAGES__", BOUCLE_ETAGES).replace(
        "__ETAGE_DE__", "floor_id(a)"
    )
    try:
        plan = ha.gabarit(avec_etages)
    except ErreurHA:  # versions sans étages (avant 2024.4)
        plan = ha.gabarit(
            GABARIT_PIECES.replace("__ETAGES__", "").replace("__ETAGE_DE__", "none")
        )

    piece_de = {e["id"]: e["piece"] for e in plan["entites"]}
    entites, autos = [], []
    for s in etats:
        eid, attr = s["entity_id"], s.get("attributes", {})
        entites.append(
            {
                "id": eid,
                "nom": attr.get("friendly_name") or eid,
                "piece": piece_de.get(eid),
                "classe": attr.get("device_class"),
            }
        )
        if eid.startswith("automation."):
            config = None
            if attr.get("id"):
                try:
                    config = ha.json(
                        "/api/config/automation/config/"
                        + urllib.parse.quote(str(attr["id"]), safe="")
                    )
                except ErreurHA:
                    config = None  # automatisation écrite hors de l'éditeur
            autos.append(
                {
                    "entity_id": eid,
                    "nom": attr.get("friendly_name") or eid,
                    "active": s.get("state") == "on",
                    "dernier": attr.get("last_triggered"),
                    "config": config,
                }
            )

    ids = sorted({d for a in autos for d in references(a["config"])["appareils"]})
    appareils = []
    if ids:
        try:
            appareils = ha.gabarit(GABARIT_APPAREILS.replace("__IDS__", json.dumps(ids)))
        except ErreurHA:
            appareils = []

    return {
        "maison": {"nom": cfg.get("location_name"), "version": cfg.get("version")},
        "releve_le": dt.date.today().isoformat(),
        "etages": plan["etages"],
        "pieces": plan["pieces"],
        "entites": entites,
        "appareils": appareils,
        "automatisations": autos,
    }


# --------------------------------------------------------------------------
# 2. Des automatisations aux phrases
# --------------------------------------------------------------------------


def liste(v) -> list:
    if v is None:
        return []
    return v if isinstance(v, list) else [v]


def references(config) -> dict:
    """Entités, pièces et appareils cités quelque part dans une automatisation."""
    trouve = {"entites": set(), "pieces": set(), "appareils": set()}
    cles = {"entity_id": "entites", "scene": "entites", "area_id": "pieces", "device_id": "appareils"}

    def marche(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in cles:
                    for item in liste(v):
                        if isinstance(item, str):
                            for morceau in item.split(","):
                                trouve[cles[k]].add(morceau.strip())
                marche(v)
        elif isinstance(x, list):
            for v in x:
                marche(v)

    marche(config or {})
    return trouve


def duree(v) -> str:
    if v is None:
        return ""
    if isinstance(v, dict):
        s = (
            v.get("days", 0) * 86400
            + v.get("hours", 0) * 3600
            + v.get("minutes", 0) * 60
            + v.get("seconds", 0)
        )
    elif isinstance(v, (int, float)):
        s = v
    else:
        try:
            morceaux = [float(p) for p in str(v).split(":")]
        except ValueError:
            return str(v)
        while len(morceaux) < 3:
            morceaux.insert(0, 0)
        s = morceaux[0] * 3600 + morceaux[1] * 60 + morceaux[2]
    s = int(s)
    h, m, sec = s // 3600, (s % 3600) // 60, s % 60
    bouts = []
    if h:
        bouts.append(f"{h} h")
    if m:
        bouts.append(f"{m} min")
    if sec or not bouts:
        bouts.append(f"{sec} s")
    return " ".join(bouts)


JOURS = {"mon": "lundi", "tue": "mardi", "wed": "mercredi", "thu": "jeudi",
         "fri": "vendredi", "sat": "samedi", "sun": "dimanche"}
OUVRANTS = {"door", "window", "opening", "garage_door"}
GESTES = {"turn_on": "allumer", "turn_off": "éteindre", "toggle": "basculer",
          "open": "ouvrir", "close": "fermer", "lock": "verrouiller", "unlock": "déverrouiller"}
VERBES = {
    ("light", "turn_on"): "allume", ("light", "turn_off"): "éteint",
    ("switch", "turn_on"): "allume", ("switch", "turn_off"): "éteint",
    ("fan", "turn_on"): "met en marche", ("fan", "turn_off"): "arrête",
    ("cover", "open_cover"): "ouvre", ("cover", "close_cover"): "ferme",
    ("cover", "stop_cover"): "arrête", ("cover", "set_cover_position"): "règle la position de",
    ("lock", "lock"): "verrouille", ("lock", "unlock"): "déverrouille",
    ("climate", "set_temperature"): "règle la température de",
    ("climate", "set_hvac_mode"): "change le mode de",
    ("climate", "set_preset_mode"): "change le mode de",
    ("climate", "turn_off"): "coupe", ("climate", "turn_on"): "met en marche",
    ("scene", "turn_on"): "applique l'ambiance",
    ("media_player", "media_play"): "lance la lecture sur",
    ("media_player", "media_pause"): "met en pause", ("media_player", "media_stop"): "arrête",
    ("media_player", "play_media"): "lance un média sur",
    ("media_player", "volume_set"): "règle le volume de",
    ("vacuum", "start"): "lance", ("vacuum", "return_to_base"): "renvoie à sa base",
    ("alarm_control_panel", "alarm_disarm"): "désarme",
    ("automation", "turn_on"): "réactive l'automatisation",
    ("automation", "turn_off"): "suspend l'automatisation",
    ("input_boolean", "turn_on"): "active", ("input_boolean", "turn_off"): "désactive",
    (None, "turn_on"): "allume", (None, "turn_off"): "éteint", (None, "toggle"): "bascule",
}


class Maison:
    """Instantané + de quoi nommer les choses."""

    def __init__(self, instantane: dict):
        self.d = instantane
        self.entites = {e["id"]: e for e in instantane["entites"]}
        self.pieces = {p["id"]: p for p in instantane["pieces"]}
        self.appareils = {a["id"]: a for a in instantane.get("appareils", [])}

    def nom(self, eid: str) -> str:
        e = self.entites.get(eid)
        return f"« {e['nom'] if e else eid} »"

    def noms(self, ids) -> str:
        return ", ".join(self.nom(i) for i in ids)

    def nom_piece(self, pid: str) -> str:
        p = self.pieces.get(pid)
        return p["nom"] if p else pid

    def nom_appareil(self, did: str) -> str:
        a = self.appareils.get(did)
        return f"« {a['nom']} »" if a and a.get("nom") else "un appareil"

    # ---- états ----
    def devient(self, eid: str, etat) -> str:
        if etat is None:
            return "change d'état"
        etat = str(etat)
        dom = eid.split(".")[0]
        classe = (self.entites.get(eid) or {}).get("classe")
        if dom == "binary_sensor":
            if classe == "motion":
                return "détecte un mouvement" if etat == "on" else "ne détecte plus de mouvement"
            if classe in ("occupancy", "presence"):
                return "détecte une présence" if etat == "on" else "ne détecte plus personne"
            if classe in OUVRANTS:
                return "s'ouvre" if etat == "on" else "se ferme"
            if classe == "smoke" and etat == "on":
                return "détecte de la fumée"
            if classe == "moisture" and etat == "on":
                return "détecte une fuite d'eau"
            return "s'active" if etat == "on" else "se désactive"
        if dom in ("person", "device_tracker"):
            if etat == "home":
                return "rentre à la maison"
            if etat == "not_home":
                return "quitte la maison"
        if dom in ("light", "switch", "fan", "input_boolean", "media_player") and etat in ("on", "off"):
            return "s'allume" if etat == "on" else "s'éteint"
        fixe = {("cover", "open"): "s'ouvre", ("cover", "closed"): "se ferme",
                ("lock", "locked"): "se verrouille", ("lock", "unlocked"): "se déverrouille"}
        return fixe.get((dom, etat), f"passe à « {etat} »")

    def est(self, eid: str, etat) -> str:
        etat = str(etat)
        dom = eid.split(".")[0]
        classe = (self.entites.get(eid) or {}).get("classe")
        if dom in ("person", "device_tracker") and etat in ("home", "not_home"):
            return "est à la maison" if etat == "home" else "est absent"
        if dom == "binary_sensor" and classe in OUVRANTS:
            return "est ouvert" if etat == "on" else "est fermé"
        if dom == "sun":
            return "est couché" if etat == "below_horizon" else "est levé"
        if etat in ("on", "off"):
            return "est allumé" if etat == "on" else "est éteint"
        return f"est sur « {etat} »"

    # ---- déclencheurs ----
    def declencheur(self, t: dict) -> str:
        genre = t.get("trigger") or t.get("platform")
        attente = f" pendant au moins {duree(t["for"])}" if t.get("for") else ""
        ids = liste(t.get("entity_id"))
        if genre == "state":
            return " ou ".join(f"{self.nom(i)} {self.devient(i, cible)}"
                               for i in ids for cible in (liste(t.get("to")) or [None])) + attente
        if genre == "numeric_state":
            bornes = []
            if "above" in t:
                bornes.append(f"dépasse {t['above']}")
            if "below" in t:
                bornes.append(f"descend sous {t['below']}")
            return f"{self.noms(ids)} {' et '.join(bornes) or 'change'}{attente}"
        if genre == "time":
            heures = []
            for h in liste(t.get("at")):
                h = str(h)
                heures.append(f"l'heure réglée dans {self.nom(h)}" if "." in h and ":" not in h
                              else "à " + h[:5].replace(":", " h "))
            return " ou ".join(heures)
        if genre == "sun":
            moment = "au coucher du soleil" if t.get("event") == "sunset" else "au lever du soleil"
            decal = str(t.get("offset") or "")
            if decal.strip("-+0: "):
                sens = "avant" if decal.startswith("-") else "après"
                return f"{duree(decal.lstrip('-+'))} {sens} " + moment[3:].replace("coucher", "le coucher").replace("lever", "le lever")
            return moment
        if genre == "time_pattern":
            return "à intervalles réguliers"
        if genre == "zone":
            sens = "quitte" if t.get("event") == "leave" else "entre dans"
            return f"{self.noms(ids)} {sens} la zone {self.nom(t.get('zone', ''))}"
        if genre == "homeassistant":
            return "au redémarrage du système domotique"
        if genre == "device":
            geste = " ".join(str(t[k]).replace("_", " ") for k in ("type", "subtype") if t.get(k))
            return f"on actionne {self.nom_appareil(t.get('device_id', ''))} ({geste})" + attente
        if genre == "calendar":
            return f"un événement de l'agenda {self.noms(ids)} commence ou se termine"
        if genre == "tag":
            return "on présente un badge"
        return f"un signal technique arrive ({genre})"

    # ---- conditions ----
    def condition(self, c) -> str:
        if not isinstance(c, dict):
            return "une condition technique est remplie"
        genre = c.get("condition")
        ids = liste(c.get("entity_id"))
        if genre == "state":
            etats = liste(c.get("state"))
            return " et ".join(self.nom(i) + " " + " ou ".join(self.est(i, e) for e in etats) for i in ids)
        if genre == "numeric_state":
            bornes = []
            if "above" in c:
                bornes.append(f"au-dessus de {c['above']}")
            if "below" in c:
                bornes.append(f"en dessous de {c['below']}")
            return f"{self.noms(ids)} est {' et '.join(bornes)}"
        if genre == "time":
            bouts = []
            if c.get("after"):
                bouts.append(f"après {str(c['after'])[:5]}")
            if c.get("before"):
                bouts.append(f"avant {str(c['before'])[:5]}")
            if c.get("weekday"):
                bouts.append("le " + ", ".join(JOURS.get(j, j) for j in liste(c["weekday"])))
            return "on est " + " et ".join(bouts) if bouts else "à certaines heures"
        if genre == "sun":
            if c.get("after") == "sunset" or c.get("before") == "sunrise":
                return "il fait nuit"
            return "il fait jour"
        if genre in ("and", "or", "not"):
            mot = {"and": " et ", "or": " ou ", "not": " ni "}[genre]
            interieur = mot.join(self.condition(x) for x in liste(c.get("conditions")))
            return ("aucune de ces situations : " + interieur) if genre == "not" else interieur
        if genre == "zone":
            return f"{self.noms(ids)} est dans la zone {self.nom(c.get('zone', ''))}"
        return "une condition technique est remplie"

    # ---- actions ----
    def cible(self, a: dict) -> str:
        cible = a.get("target") or {}
        donnees = a.get("data") or {}
        ents = liste(cible.get("entity_id")) or liste(a.get("entity_id")) or liste(donnees.get("entity_id"))
        bouts = [self.nom(e) for e in ents if isinstance(e, str)]
        bouts += [f"tout dans la pièce {self.nom_piece(p)}" for p in liste(cible.get("area_id"))]
        bouts += [self.nom_appareil(d) for d in liste(cible.get("device_id"))]
        return ", ".join(bouts)

    def actions(self, seq) -> list[str]:
        phrases = []
        for a in liste(seq):
            if not isinstance(a, dict):
                continue
            service = a.get("action") or a.get("service")
            if isinstance(service, str):
                dom, _, nom_service = service.partition(".")
                cible = self.cible(a)
                donnees = a.get("data") or {}
                if dom == "notify" or nom_service == "send_message":
                    phrases.append("envoie une notification")
                elif dom == "tts" or nom_service == "speak":
                    phrases.append("fait une annonce vocale")
                elif dom == "script":
                    quoi = cible or self.nom("script." + nom_service)
                    phrases.append(f"lance le scénario {quoi}")
                else:
                    verbe = VERBES.get((dom, nom_service)) or VERBES.get((None, nom_service))
                    if verbe:
                        phrase = f"{verbe} {cible or 'un appareil'}"
                        if "temperature" in donnees:
                            phrase += f" à {donnees['temperature']} °C"
                        if "position" in donnees:
                            phrase += f" à {donnees['position']} %"
                        phrases.append(phrase)
                    else:
                        phrases.append(f"commande {cible or 'un appareil'} ({service})")
            elif "delay" in a:
                phrases.append(f"attend {duree(a['delay'])}")
            elif "wait_for_trigger" in a or "wait_template" in a:
                phrases.append("attend qu'un événement se produise")
            elif "scene" in a:
                phrases.append(f"applique l'ambiance {self.nom(a['scene'])}")
            elif "choose" in a:
                cas = []
                for option in liste(a["choose"]):
                    si = " et ".join(self.condition(c) for c in liste(option.get("conditions")))
                    cas.append(f"si {si} : " + ", puis ".join(self.actions(option.get("sequence")) or ["rien"]))
                if a.get("default"):
                    cas.append("sinon : " + ", puis ".join(self.actions(a["default"]) or ["rien"]))
                phrases.append("selon la situation — " + " ; ".join(cas))
            elif "if" in a:
                si = " et ".join(self.condition(c) for c in liste(a["if"]))
                phrase = f"si {si} : " + ", puis ".join(self.actions(a.get("then")) or ["rien"])
                if a.get("else"):
                    phrase += " ; sinon : " + ", puis ".join(self.actions(a["else"]) or ["rien"])
                phrases.append(phrase)
            elif "repeat" in a:
                phrases += self.actions((a["repeat"] or {}).get("sequence"))
            elif "sequence" in a or "parallel" in a:
                phrases += self.actions(a.get("sequence") or a.get("parallel"))
            elif "device_id" in a and "type" in a:
                geste = GESTES.get(a["type"], str(a["type"]).replace("_", " "))
                cible = self.nom(a["entity_id"]) if isinstance(a.get("entity_id"), str) and "." in a["entity_id"] \
                    else self.nom_appareil(a["device_id"])
                phrases.append(f"fait {geste} {cible}")
            elif "condition" in a:
                phrases.append(f"continue seulement si {self.condition(a)}")
        return phrases

    # ---- automatisation entière ----
    def decrire(self, auto: dict) -> dict:
        cfg = auto.get("config")
        if not cfg:
            return {"quand": None, "si": None, "alors": []}
        decl = [self.declencheur(t) for t in liste(cfg.get("triggers") or cfg.get("trigger"))
                if isinstance(t, dict)]
        cond = [self.condition(c) for c in liste(cfg.get("conditions") or cfg.get("condition"))]
        return {
            "quand": " ; ou ".join(decl) or None,
            "si": " et ".join(cond) or None,
            "alors": self.actions(cfg.get("actions") or cfg.get("action")),
        }

    def pieces_de(self, auto: dict) -> set:
        refs = references(auto.get("config"))
        pieces = set(refs["pieces"])
        for e in refs["entites"]:
            p = (self.entites.get(e) or {}).get("piece")
            if p:
                pieces.add(p)
        for d in refs["appareils"]:
            p = (self.appareils.get(d) or {}).get("piece")
            if p:
                pieces.add(p)
        return pieces & set(self.pieces)


# --------------------------------------------------------------------------
# 3. Le livret
# --------------------------------------------------------------------------

COMMANDES = {
    "light": "Lumière", "switch": "Prise ou interrupteur", "cover": "Volet ou store",
    "climate": "Chauffage", "lock": "Serrure", "fan": "Ventilation",
    "media_player": "Audio / vidéo", "vacuum": "Aspirateur", "alarm_control_panel": "Alarme",
}
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
        "septembre", "octobre", "novembre", "décembre"]


def date_fr(iso) -> str:
    try:
        d = dt.datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return ""
    return f"{d.day}{'er' if d.day == 1 else ''} {MOIS[d.month - 1]} {d.year}"


def h(x) -> str:
    return html.escape(str(x))


def majuscule(s: str) -> str:
    return s[:1].upper() + s[1:]


def bloc_auto(m: Maison, auto: dict, notes: dict) -> str:
    d = m.decrire(auto)
    lignes = [f"<h4>{h(auto['nom'])}{'' if auto['active'] else ' <span class=off>désactivée</span>'}</h4>"]
    if d["quand"] is None and not d["alors"]:
        lignes.append("<p class=vide>Détail non lisible depuis Home Assistant "
                      "(automatisation écrite à la main, hors de l'éditeur). À décrire dans les notes.</p>")
    else:
        if d["quand"]:
            lignes.append(f"<p><b>Quand</b> {h(d['quand'])}.</p>")
        if d["si"]:
            lignes.append(f"<p><b>Seulement si</b> {h(d['si'])}.</p>")
        if d["alors"]:
            etapes = "".join(f"<li>{h(majuscule(a))}.</li>" for a in d["alors"])
            lignes.append(f"<p><b>Alors la maison :</b></p><ol>{etapes}</ol>")
    if notes.get(auto["entity_id"]):
        lignes.append(f"<p class=note>{h(notes[auto['entity_id']])}</p>")
    if auto.get("dernier"):
        lignes.append(f"<p class=petit>Dernier déclenchement : {h(date_fr(auto['dernier']))}</p>")
    return "<div class=auto>" + "".join(lignes) + "</div>"


def composer(instantane: dict, cfg: dict) -> str:
    m = Maison(instantane)
    notes = cfg.get("notes", {})
    ignorer = cfg.get("ignorer", [])
    maison = cfg.get("maison", {})
    nom_maison = maison.get("nom") or instantane["maison"].get("nom") or "La maison"
    autos = sorted(
        (a for a in instantane["automatisations"]
         if not any(fnmatch.fnmatch(a["entity_id"], motif) for motif in ignorer)),
        key=lambda a: a["nom"].lower(),
    )
    pieces_auto = {a["entity_id"]: m.pieces_de(a) for a in autos}

    def commandes(pid):
        return sorted(
            (e for e in instantane["entites"]
             if e["piece"] == pid and e["id"].split(".")[0] in COMMANDES
             and not any(fnmatch.fnmatch(e["id"], motif) for motif in ignorer)),
            key=lambda e: (list(COMMANDES).index(e["id"].split(".")[0]), e["nom"].lower()),
        )

    p = []
    p.append(f"""<section class=couverture>
<p class=surtitre>Le livret de la maison</p>
<h1>{h(nom_maison)}</h1>
<p>Ce que fait la maison toute seule, comment la commander à la main,<br>
quoi faire si quelque chose ne marche plus, et qui appeler.</p>
<p class=petit>Relevé du {h(date_fr(instantane.get('releve_le', '')))}
{('· rédigé par ' + h(maison['redige_par'])) if maison.get('redige_par') else ''}</p>
</section>""")

    # --- pannes et contacts : ce qu'on cherche en premier ---
    p.append("<section><h2>Si quelque chose ne marche plus</h2>")
    pannes = cfg.get("pannes", [])
    if pannes:
        for panne in pannes:
            p.append(f"<div class=panne><h4>{h(panne.get('titre', ''))}</h4>"
                     f"<p>{h(panne.get('quoi_faire', ''))}</p></div>")
    else:
        p.append("<p class=vide>À compléter par la personne qui a installé la maison : "
                 "que faire si Internet est coupé, si le boîtier domotique est éteint, "
                 "si une lumière ne répond plus (section « pannes » du fichier livret.toml).</p>")
    p.append("<h2>Qui appeler</h2>")
    contacts = cfg.get("contacts", [])
    if contacts:
        p.append("<table><tr><th>Pour</th><th>Qui</th><th>Téléphone</th></tr>")
        for c in contacts:
            p.append(f"<tr><td>{h(c.get('role', ''))}<br><span class=petit>{h(c.get('quand', ''))}</span></td>"
                     f"<td>{h(c.get('nom', ''))}</td><td class=tel>{h(c.get('telephone', ''))}</td></tr>")
        p.append("</table>")
    else:
        p.append("<p class=vide>À compléter (section « contacts » du fichier livret.toml).</p>")
    p.append("</section>")

    # --- pièce par pièce ---
    etages = list(instantane["etages"])
    if any(not x.get("etage") for x in instantane["pieces"]):
        etages.append({"id": None, "nom": "Autres pièces" if etages else "Les pièces"})
    for etage in etages:
        pieces = sorted((x for x in instantane["pieces"] if (x.get("etage") or None) == etage["id"]),
                        key=lambda x: x["nom"].lower())
        contenu = []
        for piece in pieces:
            cmd = commandes(piece["id"])
            ici = [a for a in autos if piece["id"] in pieces_auto[a["entity_id"]]]
            if not cmd and not ici:
                continue
            contenu.append(f"<div class=piece><h3>{h(piece['nom'])}</h3>")
            if cmd:
                contenu.append("<p class=rubrique>Ce que vous pouvez commander</p><table>")
                for e in cmd:
                    note = notes.get(e["id"], "")
                    contenu.append(f"<tr><td>{h(e['nom'])}</td><td class=petit>{COMMANDES[e['id'].split('.')[0]]}</td>"
                                   f"<td>{h(note)}</td></tr>")
                contenu.append("</table>")
            if ici:
                contenu.append("<p class=rubrique>Ce qui se fait tout seul ici</p>")
                contenu += [bloc_auto(m, a, notes) for a in ici if a["active"]]
                eteintes = [a["nom"] for a in ici if not a["active"]]
                if eteintes:
                    contenu.append("<p class=petit>Désactivées pour l'instant : " + h(", ".join(eteintes)) + ".</p>")
            contenu.append("</div>")
        if contenu:
            p.append(f"<section><h2>{h(etage['nom'])}</h2>{''.join(contenu)}</section>")

    # --- le reste ---
    ailleurs = [a for a in autos if not pieces_auto[a["entity_id"]]]
    if ailleurs:
        p.append("<section><h2>Pour toute la maison</h2>"
                 "<p>Ces automatismes ne sont liés à aucune pièce en particulier.</p>"
                 + "".join(bloc_auto(m, a, notes) for a in ailleurs) + "</section>")
    inactives = [a for a in autos if not a["active"] and pieces_auto[a["entity_id"]]]
    if inactives:
        p.append("<section><h2>Automatismes désactivés</h2>"
                 "<p>Ils existent mais ne tournent pas en ce moment.</p>"
                 + "".join(bloc_auto(m, a, notes) for a in inactives) + "</section>")

    actives = sum(1 for a in autos if a["active"])
    p.append(f"<footer>{len(autos)} automatismes relevés, dont {actives} actifs · "
             f"{len(instantane['pieces'])} pièces · Home Assistant {h(instantane['maison'].get('version') or '')}"
             "<br>Livret produit par lecture seule : rien n'a été modifié dans la maison.</footer>")

    return GABARIT_HTML.replace("__TITRE__", h(nom_maison)).replace("__CORPS__", "\n".join(p))


GABARIT_HTML = """<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Livret — __TITRE__</title>
<style>
@page { size: A4; margin: 18mm 16mm; }
* { box-sizing: border-box; }
body { font: 12.5pt/1.5 Georgia, "Times New Roman", serif; color: #1d1b18; background: #f4f1ea;
       margin: 0; text-wrap: pretty; }
main { max-width: 190mm; margin: 0 auto; padding: 10mm 8mm; background: #fff; }
h1, h2, h3, h4, .surtitre, .rubrique, th, footer, .off {
  font-family: "Helvetica Neue", Arial, sans-serif; }
h1 { font-size: 34pt; line-height: 1.1; margin: 0 0 8mm; }
h2 { font-size: 19pt; margin: 0 0 4mm; padding-bottom: 2mm; border-bottom: 2px solid #1d1b18; }
h3 { font-size: 14.5pt; margin: 7mm 0 1mm; }
h4 { font-size: 11.5pt; margin: 0 0 1mm; }
p { margin: 0 0 1.5mm; }
ol { margin: 0 0 1.5mm; padding-left: 6mm; }
section { margin-bottom: 12mm; }
.couverture { min-height: 120mm; display: flex; flex-direction: column; justify-content: center; }
.surtitre, .rubrique { text-transform: uppercase; letter-spacing: .08em; font-size: 8.5pt; color: #7a5a1e; }
.rubrique { margin: 4mm 0 1.5mm; font-weight: bold; }
.petit { font-size: 9.5pt; color: #6b655c; }
.vide { font-style: italic; color: #8a3b1c; border: 1px dashed #c9a08f; padding: 2.5mm 3mm; }
.note { font-style: italic; }
.off { font-size: 8pt; font-weight: normal; border: 1px solid #999; border-radius: 3px;
       padding: 0 1.5mm; color: #666; vertical-align: middle; }
.auto, .panne { border-left: 3px solid #d9b25f; padding: 1mm 0 1mm 4mm; margin: 0 0 4mm;
                break-inside: avoid; }
.panne { border-left-color: #8a3b1c; }
table { width: 100%; border-collapse: collapse; margin-bottom: 2mm; }
td, th { text-align: left; vertical-align: top; padding: 1.2mm 3mm 1.2mm 0; border-bottom: 1px solid #e4dfd3; }
th { font-size: 8.5pt; text-transform: uppercase; letter-spacing: .06em; color: #6b655c; }
.piece td:first-child { width: 40%; } .piece td:nth-child(2) { width: 22%; }
.tel { white-space: nowrap; font-weight: bold; }
.piece { break-inside: avoid-page; }
footer { font-size: 8.5pt; color: #6b655c; border-top: 1px solid #e4dfd3; padding-top: 3mm; }
@media print {
  body { background: #fff; font-size: 11pt; }
  main { max-width: none; padding: 0; }
  section { break-before: page; margin: 0; }
  .couverture { break-before: auto; min-height: 240mm; }
  h2, h3, h4, .rubrique { break-after: avoid; }
}
</style></head><body><main>
__CORPS__
</main></body></html>
"""

# --------------------------------------------------------------------------
# 4. Ligne de commande
# --------------------------------------------------------------------------


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Écrit le livret d'une maison Home Assistant (lecture seule).")
    source = ap.add_mutually_exclusive_group(required=True)
    source.add_argument("--url", help="adresse de Home Assistant ; le jeton se lit dans la variable HA_TOKEN")
    source.add_argument("--depuis", metavar="FICHIER", help="relire un instantané JSON déjà enregistré")
    source.add_argument("--demo", action="store_true", help="maison d'exemple, sans Home Assistant")
    ap.add_argument("--config", metavar="TOML", help="notes, pannes et contacts (voir livret.exemple.toml)")
    ap.add_argument("--sortie", default="livret.html", help="fichier produit (défaut : livret.html)")
    ap.add_argument("--instantane", metavar="FICHIER", help="enregistrer aussi ce qui a été lu, en JSON")
    args = ap.parse_args(argv)

    cfg = {}
    try:
        if args.demo:
            instantane = json.loads((ICI / "demo" / "instantane.json").read_text("utf-8"))
            if not args.config:
                args.config = str(ICI / "livret.exemple.toml")
        elif args.depuis:
            instantane = json.loads(Path(args.depuis).read_text("utf-8"))
        else:
            jeton = os.environ.get("HA_TOKEN")
            if not jeton:
                print("Il manque le jeton : créez un « jeton d'accès longue durée » dans votre profil "
                      "Home Assistant et placez-le dans la variable d'environnement HA_TOKEN.", file=sys.stderr)
                return 2
            instantane = lire(HomeAssistant(args.url, jeton))
        if args.config:
            cfg = tomllib.loads(Path(args.config).read_text("utf-8"))
    except (ErreurHA, OSError, ValueError) as e:
        print(f"Erreur : {e}", file=sys.stderr)
        return 1

    if args.instantane:
        Path(args.instantane).write_text(json.dumps(instantane, ensure_ascii=False, indent=2), "utf-8")
    Path(args.sortie).write_text(composer(instantane, cfg), "utf-8")
    n = len(instantane["automatisations"])
    illisibles = sum(1 for a in instantane["automatisations"] if not a.get("config"))
    print(f"Livret écrit dans {args.sortie} — {n} automatisations"
          + (f", dont {illisibles} sans détail lisible" if illisibles else "") + ".")
    return 0


if __name__ == "__main__":
    sys.exit(main())
