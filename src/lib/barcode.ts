export interface Barcode {
  /** Solo dígitos: UPC de 12, EAN de 8 o 13, con el suplemento de 5 o 2 al final si existe. */
  code: string;
  main: string;
  addon: string;
}

function checksumOk(digits: string): boolean {
  const body = digits.slice(0, -1).split("").reverse();
  const sum = body.reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(digits.at(-1));
}

/** Acepta lo que entrega el lector o lo que se escribe a mano. Devuelve null si no es un UPC o EAN válido. */
export function parseBarcode(raw: string): Barcode | null {
  if (!/^[\d\s+-]+$/.test(raw)) return null;
  let digits = raw.replace(/\D/g, "");

  // El lector entrega los UPC-A como EAN-13 con un cero al inicio.
  if ([13, 15, 18].includes(digits.length) && digits.startsWith("0")) digits = digits.slice(1);

  for (const mainLength of [12, 13, 8]) {
    const addon = digits.slice(mainLength);
    if (digits.length < mainLength || ![0, 2, 5].includes(addon.length)) continue;
    const main = digits.slice(0, mainLength);
    if (checksumOk(main)) return { code: main + addon, main, addon };
  }
  return null;
}

/** El suplemento de un cómic: 3 dígitos de número, 1 de portada y 1 de impresión. */
export function comicAddon(barcode: Barcode): { issue: string; cover: string; printing: string } | null {
  if (barcode.main.length !== 12 || barcode.addon.length !== 5) return null;
  return {
    issue: String(Number(barcode.addon.slice(0, 3))),
    cover: barcode.addon.charAt(3),
    printing: barcode.addon.charAt(4),
  };
}
