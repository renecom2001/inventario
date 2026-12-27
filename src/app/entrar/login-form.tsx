"use client";

import { useState, type FormEvent } from "react";
import { messageOf, request } from "@/components/request";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    try {
      await request("/api/entrar", "POST", { password });
      // Carga completa: descarta lo que el navegador guardó sin sesión.
      window.location.assign("/");
    } catch (caught) {
      setError(messageOf(caught));
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>Contraseña<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>Entrar</button>
    </form>
  );
}
