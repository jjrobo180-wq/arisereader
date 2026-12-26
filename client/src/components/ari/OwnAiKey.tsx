// "Use your own OpenAI key" in Ari's settings (server/ownAiKey.ts, Dec 18, 2026). The key goes to the server once and
// is never shown again: only its last 4 characters come back.
import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";

export type OwnKeyState = { connected: boolean; hint?: string; model?: string };

/** Whether this account has its own OpenAI key connected (for the line under Ari's box). */
export function useOwnAiKey(token: string | null) {
  const [state, setState] = useState<OwnKeyState | null>(null);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetch(`${API_BASE}/api/assistant/own-key`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive && d) setState(d); }).catch(() => {});
    return () => { alive = false; };
  }, [token]);
  return [state, setState] as const;
}

export function OwnAiKeySettings({ token, state, setState }: { token: string | null; state: OwnKeyState | null; setState: (s: OwnKeyState) => void }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const send = async (method: "PUT" | "DELETE") => {
    if (!token) return;
    setBusy(true); setNote("");
    try {
      const r = await fetch(`${API_BASE}/api/assistant/own-key`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: method === "PUT" ? JSON.stringify({ key: key.trim() }) : undefined });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setNote(d.message || "That didn't work. Try again."); return; }
      setState(d); setKey("");
      setNote(method === "PUT" ? "Connected. Ari now answers with your OpenAI account." : "Removed. Ari uses Arise's AI again.");
    } catch { setNote("Couldn't reach Arise. Check your connection."); }
    finally { setBusy(false); }
  };
  return <div data-testid="ari-own-key">
    <h3 style={{ margin: "28px 0 4px", fontSize: 15, fontWeight: 600, color: "var(--a-strong)", display: "flex", alignItems: "center", gap: 8 }}><KeyRound className="h-4 w-4" /> Use your own OpenAI account</h3>
    <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--a-muted)" }}>
      Paste an API key from your OpenAI account and Ari answers with {state?.model || "GPT-4.1"} on it, with no monthly limit here: OpenAI bills you for what you use.
      This is an OpenAI developer key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "underline" }}>platform.openai.com</a>, not your ChatGPT Plus plan or password.
    </p>
    {state?.connected
      ? <div className="ari-mi" style={{ background: "var(--a-raised)", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ flex: 1 }}>Connected: <b>{state.hint}</b></span>
          <button type="button" className="ari-btn" disabled={busy} onClick={() => void send("DELETE")} style={{ color: "var(--a-bad)" }}>Remove</button>
        </div>
      : <form onSubmit={(e) => { e.preventDefault(); if (key.trim()) void send("PUT"); }} style={{ display: "flex", gap: 8 }}>
          <input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-..." aria-label="OpenAI API key"
            style={{ flex: 1, minWidth: 0, height: 40, borderRadius: 10, border: "1px solid var(--a-line)", background: "var(--a-raised)", padding: "0 12px", color: "var(--a-strong)" }} />
          <button type="submit" className="ari-btn is-main" disabled={busy || !key.trim()}>{busy ? "Checking…" : "Connect"}</button>
        </form>}
    {note && <p role="status" style={{ margin: "8px 0 0", fontSize: 13, color: "var(--a-muted)" }}>{note}</p>}
    <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--a-muted)" }}>Your key is locked on Arise's server, only ever sent to OpenAI, and never shown again.</p>
  </div>;
}
