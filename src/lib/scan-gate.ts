import { parseBarcode } from "./barcode";

const ADDON_WAIT_MS = 1200;
const REPEAT_MS = 3000;

/**
 * Decide cuándo una lectura de la cámara es definitiva.
 * Pide dos lecturas iguales, espera el suplemento de 5 dígitos si puede ser un cómic
 * y no repite un código que sigue frente a la cámara.
 */
export class ScanGate {
  private candidate: { main: string; best: string; since: number; reads: number } | null = null;
  private last: { main: string; code: string; at: number } | null = null;

  push(raw: string, now: number, waitAddon = true): string | null {
    const parsed = parseBarcode(raw);
    if (!parsed) return null;

    // Los números de una misma serie comparten el código principal: solo cambia el suplemento.
    const sameItem = this.last?.main === parsed.main && (parsed.addon === "" || parsed.code === this.last.code);
    if (this.last && sameItem && now - this.last.at < REPEAT_MS) {
      this.last.at = now;
      return null;
    }

    if (this.candidate?.main !== parsed.main) {
      this.candidate = { main: parsed.main, best: parsed.code, since: now, reads: 1 };
      return null;
    }

    this.candidate.reads += 1;
    if (parsed.code.length > this.candidate.best.length) {
      this.candidate.best = parsed.code;
      this.candidate.reads = 1;
      return null;
    }
    // Solo los cómics llevan suplemento, y su código principal siempre es un UPC de 12 dígitos.
    const mayGrow = waitAddon && parsed.main.length === 12;
    const hasAddon = this.candidate.best.length > parsed.main.length;
    if (hasAddon ? parsed.code !== this.candidate.best : mayGrow && now - this.candidate.since < ADDON_WAIT_MS) return null;

    const accepted = this.candidate.best;
    this.last = { main: parsed.main, code: accepted, at: now };
    this.candidate = null;
    return accepted;
  }
}
