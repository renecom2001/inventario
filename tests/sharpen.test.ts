import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { sharpen } from "../src/lib/sharpen";
import { upcBits } from "./e2e/barcode-video.mjs";

prepareZXingModule({ overrides: { wasmBinary: readFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm").buffer as ArrayBuffer } });

/** Un código de barras con cada módulo de `module` píxeles y un desenfoque gaussiano de `sigma` módulos. */
function blurredCode(code: string, module: number, sigma: number) {
  const bits = "0".repeat(12) + upcBits(code) + "0".repeat(12);
  const [width, height] = [Math.round(bits.length * module), 160];
  const row = Array.from({ length: width }, (_, x) => {
    let sum = 0;
    let weight = 0;
    for (let d = -4; d <= 4; d += 0.05) {
      const w = Math.exp((-d * d) / (2 * sigma * sigma));
      sum += w * (bits[Math.floor(x / module + d)] === "1" ? 40 : 215);
      weight += w;
    }
    return sum / weight;
  });
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([row[i % width]!, row[i % width]!, row[i % width]!, 255], 4 * i);
  return { data, width, height, colorSpace: "srgb" } as ImageData;
}
const decode = async (image: ImageData) => (await readBarcodes(image, { formats: ["EAN13", "UPCA"] }))[0]?.text ?? null;

it("el realce recupera un código desenfocado que no se leía", async () => {
  const image = blurredCode("711719577966", 2.6, 0.5);
  expect(await decode(image)).toBeNull();
  sharpen(image.data, image.width, image.height);
  expect(await decode(image)).toContain("711719577966");
});
