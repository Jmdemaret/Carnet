import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildApp } from "../src/app.js";

let app;
let token;
let marc;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
  token = (await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "camille.lambert@carnet.be", password: "carnet2026" } })).json().token;
  marc = (await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "marc.denis@carnet.be", password: "carnet2026" } })).json().token;
});
afterAll(async () => { await app.close(); });
const auth = (t) => ({ authorization: `Bearer ${t || token}` });
const classCount = async () => (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json().length;

describe("sauvegardes (backup / restauration / retour arrière)", () => {
  it("crée une sauvegarde nommée avec un résumé", async () => {
    const res = await app.inject({ method: "POST", url: "/api/admin/snapshots", headers: auth(), payload: { label: "Point de départ" } });
    expect(res.statusCode).toBe(201);
    const snap = res.json();
    expect(snap.label).toBe("Point de départ");
    expect(snap.counts).toHaveProperty("eleves");
    expect(snap).not.toHaveProperty("payload"); // jamais exposé dans la liste
  });

  it("refuse un libellé vide", async () => {
    const res = await app.inject({ method: "POST", url: "/api/admin/snapshots", headers: auth(), payload: { label: "  " } });
    expect(res.statusCode).toBe(400);
  });

  it("restaure l'état et annule les changements faits depuis (retour arrière)", async () => {
    const before = await classCount();
    // sauvegarde de l'état courant
    const snap = (await app.inject({ method: "POST", url: "/api/admin/snapshots", headers: auth(), payload: { label: "Avant ajout" } })).json();
    // mutation : nouvelle classe
    await app.inject({ method: "POST", url: "/api/admin/classes", headers: auth(), payload: { nom: "TEST-SNAP-ZZ", niveau: "5e", anneeScolaire: "2025-2026" } });
    expect(await classCount()).toBe(before + 1);
    // restauration → la classe ajoutée disparaît
    const r = await app.inject({ method: "POST", url: `/api/admin/snapshots/${snap.id}/restore`, headers: auth() });
    expect(r.statusCode).toBe(200);
    expect(r.json().safetyId).toBeTruthy();
    expect(await classCount()).toBe(before);
    const noms = (await app.inject({ method: "GET", url: "/api/classes", headers: auth() })).json().map((c) => c.nom);
    expect(noms).not.toContain("TEST-SNAP-ZZ");
  });

  it("crée une sauvegarde auto « Avant restauration » et la liste survit à la restauration", async () => {
    const list = (await app.inject({ method: "GET", url: "/api/admin/snapshots", headers: auth() })).json();
    expect(list.some((s) => s.kind === "auto" && s.label.startsWith("Avant restauration"))).toBe(true);
  });

  it("l'admin reste connecté après une restauration (auth DB-authoritative)", async () => {
    const me = await app.inject({ method: "GET", url: "/api/auth/me", headers: auth() });
    expect(me.statusCode).toBe(200);
  });

  it("télécharge le contenu complet et le ré-importe", async () => {
    const snap = (await app.inject({ method: "POST", url: "/api/admin/snapshots", headers: auth(), payload: { label: "À exporter" } })).json();
    const dl = await app.inject({ method: "GET", url: `/api/admin/snapshots/${snap.id}/download`, headers: auth() });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-disposition"]).toContain("attachment");
    const data = JSON.parse(dl.body);
    expect(Array.isArray(data.student)).toBe(true);
    const imp = await app.inject({ method: "POST", url: "/api/admin/snapshots/import", headers: auth(), payload: { label: "Réimporté", data } });
    expect(imp.statusCode).toBe(201);
    expect(imp.json().counts.eleves).toBe(data.student.length);
  });

  it("rejette un import au format invalide", async () => {
    const res = await app.inject({ method: "POST", url: "/api/admin/snapshots/import", headers: auth(), payload: { label: "X", data: { nope: 1 } } });
    expect(res.statusCode).toBe(400);
  });

  it("supprime une sauvegarde", async () => {
    const snap = (await app.inject({ method: "POST", url: "/api/admin/snapshots", headers: auth(), payload: { label: "Jetable" } })).json();
    const del = await app.inject({ method: "DELETE", url: `/api/admin/snapshots/${snap.id}`, headers: auth() });
    expect(del.statusCode).toBe(200);
    const res = await app.inject({ method: "DELETE", url: `/api/admin/snapshots/${snap.id}`, headers: auth() });
    expect(res.statusCode).toBe(404);
  });

  it("interdit les sauvegardes à un non-admin", async () => {
    expect((await app.inject({ method: "GET", url: "/api/admin/snapshots", headers: auth(marc) })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/api/admin/snapshots", headers: auth(marc), payload: { label: "X" } })).statusCode).toBe(403);
  });
});
