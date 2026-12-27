export interface Lens { deviceId: string; label: string }

const FRONT = /front|frontal|delantera|user/i;

/** Las cámaras traseras. El nombre viene en el idioma del teléfono y solo aparece tras dar permiso. */
export function rearLenses(devices: Lens[]): Lens[] {
  return devices.filter((d) => d.label !== "" && !FRONT.test(d.label));
}

/**
 * En los iPhone con varias lentes, Safari abre por omisión la principal, que no enfoca de cerca.
 * La cámara triple o la doble gran angular cambian solas a la lente que sí enfoca un código a pocos centímetros.
 */
export function closeUpLens(devices: Lens[]): Lens | null {
  const rear = rearLenses(devices);
  return rear.find((d) => /tripl/i.test(d.label))
    ?? rear.find((d) => /dual|doble/i.test(d.label) && /wide|angular/i.test(d.label))
    ?? null;
}

/** La parte del video que se ve en pantalla cuando se recorta para llenar su espacio (object-fit: cover). */
export function visibleArea(video: { width: number; height: number }, view: { width: number; height: number }) {
  if (view.width === 0 || view.height === 0) return { x: 0, y: 0, ...video };
  const scale = Math.max(view.width / video.width, view.height / video.height);
  const width = Math.min(video.width, Math.round(view.width / scale));
  const height = Math.min(video.height, Math.round(view.height / scale));
  return { x: Math.floor((video.width - width) / 2), y: Math.floor((video.height - height) / 2), width, height };
}
