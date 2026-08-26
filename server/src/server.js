import { buildApp } from "./app.js";

const app = buildApp({ logger: true });
// Bind a dedicated backend port. We deliberately do NOT read the generic
// PORT env var: dev harnesses (Vite preview, some PaaS) inject PORT for the
// web server, and honoring it here makes the API collide with the frontend.
const port = Number(process.env.API_PORT) || 3001;

// En local on n'écoute que sur la boucle locale. Dans un conteneur (Render,
// Railway, Fly…), il FAUT écouter sur 0.0.0.0, sinon la plateforme ne peut pas
// joindre le service et le déploiement échoue en « port scan timeout ».
const host = process.env.API_HOST || "127.0.0.1";

app.listen({ port, host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
