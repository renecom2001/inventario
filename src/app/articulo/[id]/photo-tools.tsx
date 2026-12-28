"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { shrinkPhoto, uploadPhoto } from "@/components/photo";
import { PhotoInput } from "@/components/photo-input";
import { messageOf, request } from "@/components/request";

export function PhotoTools({ id, own }: { id: number; own: boolean }) {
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

  return (
    <div className="stack">
      <div className="row">
        <PhotoInput text={busy ? "Guardando…" : own ? "Cambiar mi foto" : "Ponerle mi foto"} disabled={busy} onPick={(file) => run(async () => uploadPhoto(id, await shrinkPhoto(file)))} />
        {own && <button className="quiet" disabled={busy} onClick={() => run(() => request(`/api/articulos/${id}/foto`, "DELETE"))}>Quitar mi foto</button>}
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
    </div>
  );
}
