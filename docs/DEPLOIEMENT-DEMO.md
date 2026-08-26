# Déployer la démonstration

## Pourquoi deux hébergeurs

Netlify sert des **fichiers statiques**. L'application a besoin, en plus, d'un
**serveur Node qui tourne en permanence** (Fastify + Prisma + SQLite) pour
authentifier, lire et écrire. Netlify seul afficherait l'écran de connexion
sans jamais pouvoir connecter personne.

Le découpage :

| Partie | Où | Quoi |
|---|---|---|
| Frontend | **Netlify** | les fichiers construits par Vite |
| Backend | **Render / Railway / Fly.io** | le serveur Node + la base |

Netlify relaie `/api/*` vers le backend. Le navigateur ne voit qu'une seule
origine, donc **aucune configuration CORS n'est nécessaire**.

---

## 1. Backend (à faire en premier)

Le `Dockerfile` est dans `server/`. Sur **Render** :

1. *New* → *Web Service* → connecter le dépôt.
2. **Root Directory** : `Bulletin/server`
3. **Runtime** : Docker (détecté automatiquement).
4. Variables d'environnement — aucune n'est obligatoire. Optionnelles :
   - `JWT_SECRET` : sinon un secret aléatoire est tiré à chaque démarrage
     (les sessions ouvertes sont alors invalidées au redémarrage).
   - `ANTHROPIC_API_KEY` : pour la génération IA des remarques de bulletin.
5. Déployer, puis **noter l'URL** (`https://xxx.onrender.com`).

Vérification : `https://xxx.onrender.com/api/health` doit renvoyer `{"ok":true}`.

> **La base est reconstruite à chaque démarrage** : migrations, données de
> référence, puis enrichissement démo. C'est voulu pour une démonstration —
> elle repart toujours propre. **N'y mettez jamais de vraies données** : elles
> seraient effacées au premier redémarrage.

---

## 2. Frontend

1. Ouvrir `netlify.toml` et remplacer `REMPLACER-PAR-VOTRE-BACKEND.onrender.com`
   par l'URL obtenue à l'étape 1.
2. Sur Netlify : *Add new site* → *Import an existing project*.
3. **Base directory** : `Bulletin`
   **Build command** : `npm ci && npm run build`
   **Publish directory** : `dist`
4. Déployer.

---

## 3. Se connecter

Tous les comptes de démonstration partagent le mot de passe **`carnet2026`**.

| Email | Rôle |
|---|---|
| `camille.lambert@carnet.be` | titulaire **+ administratrice** — à privilégier |
| `luis.garcia@carnet.be` | direction + administrateur |
| `marc.denis@carnet.be` | titulaire, non administrateur |

La base contient 5 classes, 96 élèves, un horaire complet, des appels déjà
faits, des absences (justifiées et non), des évaluations cotées et un corrigé.

---

## Ce qui ne fonctionnera PAS en ligne

À dire avant toute démonstration, pour ne pas être pris au dépourvu :

- **Lecture des copies manuscrites** (écran Injection) et **correction
  automatique** (Phase 2). Elles reposent sur **Ollama tournant en local** :
  aucun modèle de vision n'est joignable depuis un serveur hébergé. Les écrans
  s'affichent, mais la lecture échouera avec « Ollama injoignable ».
  C'est la contrepartie assumée du choix « 100 % local, zéro coût de jetons » :
  ce qui protège les données interdit de les traiter à distance.
- **Remarques IA de bulletin** : nécessitent `ANTHROPIC_API_KEY`, sinon
  l'endpoint renvoie 503 et l'interface affiche « IA non configurée ».
- **Persistance** : toute donnée saisie pendant la démonstration disparaît au
  redémarrage du service (les offres gratuites mettent le service en veille).

Tout le reste — classes, élèves, horaire, journal, **présences**, **absences et
suivi**, évaluations, cotes, bulletins, PDF, administration — fonctionne
normalement.

---

## Sécurité

Cette démonstration est **publique**. Elle ne contient que des données
synthétiques : ne l'alimentez jamais avec des données réelles d'élèves.
Le RGPD s'applique à la première vraie donnée saisie.
