# Démonstration en SERVICE UNIQUE : le serveur Node sert aussi le frontend.
# Un seul hébergement, aucune URL d'API à recopier, aucun CORS à configurer.
#
# La base est reconstruite À CHAQUE DÉMARRAGE (migrations + données de
# référence + enrichissement démo). C'est voulu : une démonstration repart
# toujours propre, et le disque des offres gratuites est éphémère de toute
# façon. NE JAMAIS y mettre de données réelles — elles seraient effacées.

# ── Étape 1 : construire le frontend ────────────────────────────────────────
FROM node:20-slim AS web
WORKDIR /web
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY src ./src
COPY public ./public
RUN npm run build

# ── Étape 2 : serveur + frontend construit ──────────────────────────────────
FROM node:20-slim

# Prisma a besoin d'OpenSSL pour son moteur de requêtes.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dépendances d'abord : couche mise en cache tant que package.json ne bouge pas.
# `npm ci` complet car le CLI Prisma est en devDependencies.
COPY server/package*.json ./
RUN npm ci

COPY server/prisma ./prisma
RUN npx prisma generate

COPY server/src ./src
COPY --from=web /web/dist ./web

# 0.0.0.0 est indispensable en conteneur : sur 127.0.0.1 la plateforme ne peut
# pas joindre le service et le déploiement échoue en « port scan timeout ».
ENV API_HOST=0.0.0.0
ENV DATABASE_URL=file:./demo.db
ENV WEB_DIR=/app/web
EXPOSE 3001

# JWT_SECRET vient de render.yaml (généré par Render). S'il manque malgré tout,
# on en tire un au hasard plutôt que d'en figer un dans l'image publique.
CMD ["sh", "-c", "npx prisma migrate deploy \
 && node prisma/seed.js \
 && node prisma/seed-demo.js \
 && JWT_SECRET=${JWT_SECRET:-$(head -c 32 /dev/urandom | base64)} API_PORT=${PORT:-3001} node src/server.js"]
