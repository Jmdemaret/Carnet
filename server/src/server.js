import { buildApp } from "./app.js";

const app = buildApp({ logger: true });
// Bind a dedicated backend port. We deliberately do NOT read the generic
// PORT env var: dev harnesses (Vite preview, some PaaS) inject PORT for the
// web server, and honoring it here makes the API collide with the frontend.
const port = Number(process.env.API_PORT) || 3001;

app.listen({ port, host: "127.0.0.1" }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
