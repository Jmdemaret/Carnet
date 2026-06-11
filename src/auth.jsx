import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken, setUnauthorizedHandler, login as apiLogin } from "./api.js";

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    const token = getToken();
    if (!token) { setReady(true); return; }
    api("/auth/me")
      .then((u) => setUser(u))
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  async function doLogin(email, password) {
    const { token, user } = await apiLogin(email, password);
    setToken(token);
    setUser(user);
  }
  function logout() {
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, login: doLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("camille.lambert@carnet.be");
  const [password, setPassword] = useState("carnet2026");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "oklch(0.99 0.006 255)", fontFamily: "'Hanken Grotesque', system-ui, sans-serif" }}>
      <form onSubmit={submit} style={{ width: 340, background: "#fff", border: "1px solid oklch(0.92 0.006 255)", borderRadius: 16, padding: 28, boxShadow: "0 4px 24px rgba(20,30,60,.06)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11, marginBottom: 20 }}>
          <div style={{ width: 34, height: 34, borderRadius: 10, background: "#2f6bd6", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>C</div>
          <div>
            <div style={{ font: "700 17px/1 'Bricolage Grotesque', sans-serif", color: "oklch(0.26 0.02 260)" }}>Carnet</div>
            <div style={{ fontSize: 11, color: "oklch(0.55 0.015 260)", fontWeight: 600 }}>Suivi · FW-B</div>
          </div>
        </div>
        <label style={{ fontSize: 13, fontWeight: 700, color: "oklch(0.26 0.02 260)" }}>Email</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username"
          style={inp} />
        <label style={{ fontSize: 13, fontWeight: 700, color: "oklch(0.26 0.02 260)", marginTop: 14, display: "block" }}>Mot de passe</label>
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password"
          style={inp} />
        {error && <div style={{ color: "oklch(0.52 0.16 25)", fontSize: 13, marginTop: 12 }}>{error}</div>}
        <button type="submit" disabled={busy}
          style={{ width: "100%", marginTop: 18, padding: "11px", borderRadius: 10, border: "none", background: "#2f6bd6", color: "#fff", fontWeight: 700, fontSize: 14, cursor: busy ? "default" : "pointer", opacity: busy ? 0.6 : 1, fontFamily: "inherit" }}>
          {busy ? "Connexion…" : "Se connecter"}
        </button>
        <p style={{ fontSize: 11.5, color: "oklch(0.55 0.015 260)", marginTop: 14, textAlign: "center" }}>Démo : carnet2026</p>
      </form>
    </div>
  );
}
const inp = { width: "100%", marginTop: 6, padding: "10px 12px", borderRadius: 10, border: "1px solid oklch(0.92 0.006 255)", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box", outline: "none" };
