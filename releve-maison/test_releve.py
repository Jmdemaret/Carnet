"""Essais : python -m unittest dans ce dossier."""
import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import releve

ICI = Path(__file__).resolve().parent
DEMO = json.loads((ICI / "demo" / "instantane.json").read_text("utf-8"))


class FauxHA(BaseHTTPRequestHandler):
    """Imite les quatre adresses lues, et note toute requête reçue."""

    vues = []

    def log_message(self, *a):
        pass

    def _repond(self, code, corps):
        data = corps if isinstance(corps, bytes) else json.dumps(corps).encode()
        self.send_response(code)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        FauxHA.vues.append(("GET", self.path))
        if self.headers.get("Authorization") != "Bearer bon":
            return self._repond(401, {})
        if self.path == "/api/config":
            return self._repond(200, {"location_name": "Essai", "version": "2026.12.1"})
        if self.path == "/api/states":
            return self._repond(200, [
                {"entity_id": "light.entree", "state": "off", "attributes": {"friendly_name": "Entrée"}},
                {"entity_id": "automation.a", "state": "on",
                 "attributes": {"friendly_name": "Auto A", "id": "17", "last_triggered": None}},
                {"entity_id": "automation.b", "state": "off", "attributes": {"friendly_name": "Auto B"}},
            ])
        if self.path == "/api/config/automation/config/17":
            return self._repond(200, {"triggers": [{"trigger": "device", "device_id": "d1", "type": "press"}],
                                      "actions": [{"action": "light.toggle", "target": {"entity_id": "light.entree"}}]})
        self._repond(404, {})

    def do_POST(self):
        corps = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FauxHA.vues.append(("POST", self.path))
        if self.path != "/api/template":
            return self._repond(404, {})
        if "floors()" in corps["template"]:
            return self._repond(400, {})  # vieille version : pas d'étages
        if "device_attr" in corps["template"]:
            return self._repond(200, [{"id": "d1", "nom": "Bouton", "piece": "entree"}])
        self._repond(200, {"etages": [], "pieces": [{"id": "entree", "nom": "Entrée", "etage": None}],
                           "entites": [{"id": "light.entree", "piece": "entree"}]})


class Lecture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.serveur = HTTPServer(("127.0.0.1", 0), FauxHA)
        threading.Thread(target=cls.serveur.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.serveur.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.serveur.shutdown()

    def test_lecture_complete(self):
        FauxHA.vues.clear()
        inst = releve.lire(releve.HomeAssistant(self.url, "bon"))
        self.assertEqual(inst["maison"]["nom"], "Essai")
        self.assertEqual(len(inst["automatisations"]), 2)
        self.assertIsNone(inst["automatisations"][1]["config"])
        self.assertEqual(inst["appareils"][0]["nom"], "Bouton")
        # seules écritures possibles : aucune. Les POST ne visent que le calcul de gabarit.
        self.assertTrue(all(c == "/api/template" for m, c in FauxHA.vues if m == "POST"))
        page = releve.composer(inst, {})
        self.assertIn("on actionne « Bouton » (press)", page)
        self.assertIn("Bascule « Entrée »", page)

    def test_jeton_refuse(self):
        with self.assertRaises(releve.ErreurHA):
            releve.lire(releve.HomeAssistant(self.url, "mauvais"))


class Phrases(unittest.TestCase):
    def setUp(self):
        self.m = releve.Maison(DEMO)
        self.autos = {a["entity_id"]: a for a in DEMO["automatisations"]}

    def decrit(self, cle):
        return self.m.decrire(self.autos["automation." + cle])

    def test_mouvement(self):
        d = self.decrit("entree_mouvement")
        self.assertEqual(d["quand"], "« Détecteur de l'entrée » détecte un mouvement")
        self.assertEqual(d["si"], "il fait nuit")
        self.assertEqual(d["alors"][1], "attend 3 min")

    def test_ancienne_syntaxe_et_decalage(self):
        d = self.decrit("volets_soir")
        self.assertEqual(d["quand"], "30 min après le coucher du soleil")
        self.assertIn("ferme « Volet de la baie vitrée », « Volet de la chambre »", d["alors"])

    def test_conditions(self):
        d = self.decrit("cafe_matin")
        self.assertEqual(d["quand"], "à 06 h 45")
        self.assertIn("lundi", d["si"])
        self.assertIn("« Claire » est à la maison", d["si"])

    def test_choix(self):
        d = self.decrit("bouton_chevet")
        self.assertIn("« Bouton de chevet »", d["quand"])
        self.assertIn("sinon : allume « Lumière de la chambre »", d["alors"][0])

    def test_pieces(self):
        self.assertEqual(self.m.pieces_de(self.autos["automation.bouton_chevet"]), {"chambre", "entree"})
        self.assertEqual(self.m.pieces_de(self.autos["automation.fuite_cuisine"]), {"cuisine"})

    def test_durees(self):
        self.assertEqual(releve.duree("00:20:00"), "20 min")
        self.assertEqual(releve.duree({"hours": 2}), "2 h")
        self.assertEqual(releve.duree(90), "1 min 30 s")

    def test_livret(self):
        page = releve.composer(DEMO, {"ignorer": ["switch.*_voyant"]})
        self.assertNotIn("Voyant du module", page)
        self.assertIn("Détail non lisible", page)
        self.assertIn("À compléter", page)


if __name__ == "__main__":
    unittest.main()
