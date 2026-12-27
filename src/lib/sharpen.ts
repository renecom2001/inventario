/** Promedio móvil en una dirección. `step` separa los píxeles vecinos y `lineStep` las líneas. */
function average(from: Float32Array, to: Float32Array, length: number, lines: number, step: number, lineStep: number, radius: number) {
  const size = 2 * radius + 1;
  for (let line = 0; line < lines; line++) {
    const start = line * lineStep;
    const at = (i: number) => from[start + Math.min(length - 1, Math.max(0, i)) * step]!;
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += at(i);
    for (let i = 0; i < length; i++) {
      to[start + i * step] = sum / size;
      sum += at(i + radius + 1) - at(i - radius);
    }
  }
}

/**
 * Realza las barras de una imagen algo desenfocada y la deja en grises, en el mismo arreglo RGBA.
 * Los valores se eligieron midiendo códigos EAN-13 con distintos tamaños y desenfoques.
 */
export function sharpen(rgba: Uint8ClampedArray, width: number, height: number, radius = 4, amount = 3) {
  const count = width * height;
  const gray = new Float32Array(count);
  for (let i = 0; i < count; i++) gray[i] = (rgba[4 * i]! * 3 + rgba[4 * i + 1]! * 6 + rgba[4 * i + 2]!) / 10;
  let blurred: Float32Array = gray.slice();
  const other = new Float32Array(count);
  for (let pass = 0; pass < 2; pass++) {
    average(blurred, other, width, height, 1, width, radius);
    average(other, blurred, height, width, width, 1, radius);
  }
  for (let i = 0; i < count; i++) {
    const value = gray[i]! + amount * (gray[i]! - blurred[i]!);
    rgba[4 * i] = rgba[4 * i + 1] = rgba[4 * i + 2] = value;
  }
}
