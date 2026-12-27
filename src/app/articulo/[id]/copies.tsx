"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CopyFields, readCopy } from "@/components/copy-fields";
import { messageOf, request } from "@/components/request";
import type { ItemType } from "@/lib/types";

export function DeleteCopy({ id, last, after }: { id: number; last: boolean; after: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    try {
      await request(`/api/ejemplares/${id}`, "DELETE");
      if (last) router.replace(after);
      router.refresh();
    } catch (caught) {
      setError(messageOf(caught));
      setBusy(false);
    }
  }

  if (!asking) return <button className="quiet" onClick={() => setAsking(true)}>Borrar</button>;
  return (
    <div className="stack" style={{ gap: ".25rem" }}>
      <button className="danger" disabled={busy} onClick={remove}>{last ? "Borrar artículo" : "Borrar ejemplar"}</button>
      <button className="quiet" onClick={() => setAsking(false)}>Conservar</button>
      {error && <p className="small" role="alert">{error}</p>}
    </div>
  );
}

export function AddCopy({ itemId, type }: { itemId: number; type: ItemType }) {
  const router = useRouter();
  // Cambia con cada formulario abierto; repetir el mismo envío no duplica.
  const [clientId, setClientId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const copy = readCopy(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await request(`/api/articulos/${itemId}/ejemplares`, "POST", { clientId, copy });
      setClientId(null);
      router.refresh();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  if (!clientId) return <div><button onClick={() => setClientId(crypto.randomUUID())}>Agregar otro ejemplar</button></div>;
  return (
    <form className="stack sheet" onSubmit={submit}>
      <CopyFields type={type} />
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy}>Agregar ejemplar</button>
        <button type="button" className="quiet" onClick={() => setClientId(null)}>Cancelar</button>
      </div>
    </form>
  );
}
