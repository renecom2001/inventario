"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { messageOf, request } from "@/components/request";

export function SeriesTools({ id, from, to, hasSource }: { id: number; from: number | null; to: number | null; hasSource: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      router.refresh();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => request(`/api/series/${id}`, "PATCH", { from: form.get("from"), to: form.get("to") }));
  }

  return (
    <section className="stack">
      <h2>Números que quieres completar</h2>
      <form className="stack" onSubmit={save}>
        <div className="grid2" style={{ maxWidth: "24rem" }}>
          <label>Desde<input name="from" inputMode="numeric" defaultValue={from ?? ""} placeholder="1" /></label>
          <label>Hasta<input name="to" inputMode="numeric" defaultValue={to ?? ""} placeholder="50" /></label>
        </div>
        <p className="muted small">Déjalos vacíos para incluir toda la serie.</p>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div className="row">
          <button disabled={busy}>Guardar rango</button>
          {hasSource && <button type="button" className="quiet" disabled={busy} onClick={() => run(() => request(`/api/series/${id}`, "POST"))}>Actualizar lista del catálogo</button>}
        </div>
      </form>
    </section>
  );
}
