import { writeFileSync } from "node:fs";

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const invert = (bits) => bits.replace(/./g, (b) => (b === "0" ? "1" : "0"));
const G = L.map((bits) => [...invert(bits)].reverse().join(""));
const ADDON_PARITY = ["GGLLL", "GLGLL", "GLLGL", "GLLLG", "LGGLL", "LLGGL", "LLLGG", "LGLGL", "LGLLG", "LLGLG"];

export function upcBits(code) {
  const digits = [...code].map(Number);
  return "101" + digits.slice(0, 6).map((d) => L[d]).join("") + "01010" + digits.slice(6).map((d) => invert(L[d])).join("") + "101";
}
function addonBits(code) {
  const digits = [...code].map(Number);
  const check = (3 * (digits[0] + digits[2] + digits[4]) + 9 * (digits[1] + digits[3])) % 10;
  return "1011" + digits.map((d, i) => (ADDON_PARITY[check][i] === "L" ? L[d] : G[d])).join("01");
}

/** Un video corto con un UPC-A y su suplemento, para usarlo como cámara de Chrome. */
export function writeBarcodeVideo(path, upc, addon) {
  const [width, height, module] = [1280, 720, 5];
  const bits = upcBits(upc) + "0".repeat(10) + addonBits(addon);
  const luma = Buffer.alloc(width * height, 235);
  const left = Math.floor((width - bits.length * module) / 2);
  for (let y = 220; y < 500; y++) {
    for (let i = 0; i < bits.length; i++) {
      if (bits[i] === "1" && (i < 95 || y > 260)) luma.fill(16, y * width + left + i * module, y * width + left + (i + 1) * module);
    }
  }
  const frame = Buffer.concat([Buffer.from("FRAME\n"), luma, Buffer.alloc((width * height) / 2, 128)]);
  writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`), ...Array(5).fill(frame)]));
}
