"use client";

import { useState } from "react";

/** Foto del artículo. Si no carga, se quita y queda la portada dibujada que está detrás. */
export function Cover({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)}
      // La foto pudo fallar antes de que la página quedara activa.
      ref={(image) => { if (image?.complete && image.naturalWidth === 0) setFailed(true); }}
    />
  );
}
