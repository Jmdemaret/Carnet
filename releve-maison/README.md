# La relève de la maison — prototype

Lit une installation Home Assistant **sans rien y modifier** et écrit un livret
imprimable pour ceux qui vivent là : ce qu'on peut commander pièce par pièce, ce
qui se fait tout seul (chaque automatisation traduite en phrases), quoi faire en
cas de panne, qui appeler.

Un seul fichier, `releve.py`, Python 3.11+ sans dépendance.

## Essayer

```
python releve.py --demo                  # maison d'exemple -> livret.html
```

Le résultat de cette commande est dans `exemple/` (HTML et PDF).

## Sur une vraie maison

1. Dans Home Assistant : profil → Sécurité → créer un *jeton d'accès longue durée*
   (compte administrateur).
2. Placer le jeton dans la variable `HA_TOKEN` (il n'est jamais écrit sur disque) :
   - PowerShell : `$env:HA_TOKEN = "..."`
3. `python releve.py --url http://homeassistant.local:8123 --config livret.toml --instantane maison.json`
4. Ouvrir `livret.html`, puis Imprimer → PDF ou papier.

`--instantane` garde une copie JSON de ce qui a été lu ; `--depuis maison.json`
refait le livret sans réinterroger la maison (utile pour retoucher les notes).

## Ce que la machine ne sait pas

Home Assistant ignore où se trouve l'interrupteur, où est le boîtier et qui
appeler. Cela s'écrit une fois dans `livret.toml` (modèle : `livret.exemple.toml`).
Sans ce fichier, le livret affiche des encadrés « À compléter ».

## Ce qui est lu

| Adresse | Pour |
| --- | --- |
| `GET /api/config` | nom de la maison, version |
| `GET /api/states` | appareils, automatisations, dernier déclenchement |
| `POST /api/template` | étages, pièces, rattachement des appareils (calcul sans effet) |
| `GET /api/config/automation/config/<id>` | déclencheurs, conditions, actions |

Aucun service n'est appelé.

## Limites connues

- La lecture a été essayée contre un faux serveur (`test_releve.py`), **pas encore
  contre un vrai Home Assistant**.
- Les automatisations écrites à la main hors de l'éditeur (sans `id`) sont listées
  mais leur détail n'est pas lisible par cette voie.
- Gabarits, scripts appelés et blueprints ne sont pas dépliés : le livret dit
  « lance le scénario … » ou « condition technique ».
- Pas encore de bouton « maison simple ».

## Essais

```
python -m unittest
```
