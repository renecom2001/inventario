// Recorre la app en Chrome con una cámara simulada. Requiere `npm run build` y TEST_DATABASE_URL (la vacía).
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import pg from "pg";
import { chromium } from "playwright-core";
import { upcBits, writeBarcodeVideo } from "./barcode-video.mjs";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Falta TEST_DATABASE_URL");
const base = "http://localhost:3111";
const shots = process.env.SHOTS_DIR ?? "/tmp/scaneo-shots";
mkdirSync(shots, { recursive: true });
const video = `${shots}/comic.y4m`;
writeBarcodeVideo(video, "759606095582", "00111");

const env = { ...process.env, DATABASE_URL: url, APP_PASSWORD: "prueba-e2e", SESSION_SECRET: "s".repeat(40), TWITCH_CLIENT_ID: "x", TWITCH_CLIENT_SECRET: "x", RETAILERAPI_KEY: "x", NODE_OPTIONS: "--import ./tests/e2e/fake-sources.mjs" };
execFileSync("node", ["scripts/migrate.mjs"], { env: { ...process.env, DATABASE_URL: url } });
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("TRUNCATE series, series_issues, items, copies, pending_scans RESTART IDENTITY CASCADE");

const server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", "3111"], { env, stdio: "inherit" });
for (let i = 0; ; i++) {
  if ((await fetch(`${base}/api/salud`).catch(() => null))?.ok) break;
  if (i === 60) throw new Error("El servidor no arrancó");
  await new Promise((resolve) => setTimeout(resolve, 500));
}

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
});
try {
  assert.equal((await fetch(`${base}/api/buscar?codigo=1`)).status, 401);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ["camera"] });
  context.setDefaultTimeout(10_000);
  const drawing = (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#a32a1c"/></svg>' });
  await context.route("https://files1.comics.org/**", drawing);
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && !message.text().includes("401") && problems.push(message.text()));
  const shot = (name) => page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
  const typeCode = async (code) => {
    await page.getByLabel("Escribir el código").fill(code);
    await page.getByRole("button", { name: "Buscar", exact: true }).click();
  };

  // Acceso
  await page.goto(`${base}/tiradas`);
  assert.equal(new URL(page.url()).pathname, "/entrar");
  await page.getByLabel("Contraseña").fill("equivocada");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByText("La contraseña no es correcta.").waitFor();
  await page.getByLabel("Contraseña").fill("prueba-e2e");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("heading", { name: "Tu inventario está vacío" }).waitFor();
  await shot("1-vacio");

  // Cámara: lee el cómic con su suplemento y lo identifica
  await page.goto(`${base}/escanear`);
  await page.getByText("Agregar al inventario").waitFor({ timeout: 20_000 });
  assert.equal(await page.getByLabel("Número", { exact: true }).inputValue(), "1");
  assert.equal(await page.getByLabel("Código de barras").inputValue(), "75960609558200111");
  await shot("2-formulario");
  await page.getByText("Agregar al inventario").dblclick();
  await page.getByText("ya está en tu inventario").waitFor();
  assert.equal((await db.query("SELECT count(*)::int AS n FROM copies")).rows[0].n, 1);

  // La cámara sigue viendo el mismo código: ahora dice que ya lo tienes
  await page.getByRole("heading", { name: /Ya tienes Phoenix/ }).waitFor({ timeout: 20_000 });

  // Tirada con catálogo, y alta desde un número faltante con CGC
  await page.goto(`${base}/tiradas`);
  await page.getByText("1 de 5").waitFor();
  await page.getByRole("link", { name: /Phoenix/ }).click();
  await page.getByText("Tienes 1 de 5. Te faltan 4.").waitFor();
  await page.getByRole("link", { name: /Número 3, te falta/ }).click();
  await page.getByRole("radio", { name: "Calificado" }).check();
  await page.getByLabel("Calificación").fill("9.8");
  await page.getByLabel("Número de certificado").fill("4012345001");
  await shot("3-cgc");
  await page.getByText("Agregar al inventario").click();
  await page.getByText("ya está en tu inventario").waitFor();
  await page.goto(`${base}/serie/1`);
  await page.getByText("Tienes 2 de 5. Te faltan 3.").waitFor();
  await page.getByLabel("Hasta").fill("3");
  await page.getByRole("button", { name: "Guardar rango" }).click();
  await page.getByText("Tienes 2 de 3. Te falta 1.").waitFor();
  await shot("4-serie");

  // Sin cámara: videojuego por código, código desconocido a mano
  const plain = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await context.storageState() });
  await plain.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("x", "NotAllowedError")); });
  plain.setDefaultTimeout(10_000);
  for (const each of [context, plain]) {
    await each.route("https://images.igdb.com/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="960"><rect width="720" height="960" fill="#1f4fae"/></svg>' }));
  }
  const page2 = await plain.newPage();
  page2.on("pageerror", (error) => problems.push(error.message));
  await page2.goto(`${base}/escanear?tipo=videogame`);
  await page2.getByText("La cámara está bloqueada").waitFor();

  // La foto funciona aunque la cámara en vivo esté bloqueada
  const photo = async (text) => Buffer.from((await page2.evaluate((bits) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 3000, height: 4000 });
    const context = canvas.getContext("2d");
    context.fillStyle = "#ddd";
    context.fillRect(0, 0, 3000, 4000);
    context.fillStyle = "#111";
    [...bits].forEach((bit, i) => bit === "1" && context.fillRect(900 + i * 9, 1700, 9, 500));
    return canvas.toDataURL("image/jpeg").split(",")[1];
  }, text)), "base64");
  const takePhoto = async (bits) => page2.getByLabel("Tomar foto del código").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: await photo(bits) });
  await takePhoto("");
  await page2.getByText("No se encontró un código en la foto").waitFor();
  await takePhoto(upcBits("045496870010"));
  await page2.getByText("Agregar al inventario").waitFor();
  assert.equal(await page2.getByLabel("Código de barras").inputValue(), "045496870010");
  await page2.getByRole("button", { name: "Cancelar" }).click();
  await page2.getByLabel("Escanear varios seguidos").check();
  const type2 = async (code) => {
    await page2.getByLabel("Escribir el código").fill(code);
    await page2.getByRole("button", { name: "Buscar", exact: true }).click();
  };
  await type2("045496870010");
  await page2.getByText("Super Mario 64 agregado").waitFor();
  await type2("045496870010");
  await page2.getByText("Ya tenías Super Mario 64").waitFor();
  await type2("5702016617245");
  await page2.getByText("Quedó en pendientes por revisar").waitFor();
  await type2("123");
  await page2.getByText("Ese código no es válido").waitFor();
  await type2("1463338591");
  await page2.getByText("Faltan dígitos").waitFor();
  await page2.screenshot({ path: `${shots}/5-varios.png`, fullPage: true });

  await page2.goto(`${base}/pendientes`);
  await page2.getByRole("link", { name: "Completar" }).click();
  await page2.getByRole("radio", { name: "LEGO" }).check();
  await page2.getByLabel("Nombre").fill("Millennium Falcon 75192");
  await page2.getByLabel("Tema").fill("Star Wars");
  await page2.getByLabel("Ponerle mi foto").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: await photo("") });
  await page2.getByAltText("Tu foto").waitFor();
  await page2.getByText("Agregar al inventario").click();
  await page2.getByText("ya está en tu inventario").waitFor();
  await page2.goto(`${base}/pendientes`);
  await page2.getByText("No queda ninguno por revisar.").waitFor();
  assert.equal((await db.query("SELECT i.title FROM photos p JOIN items i ON i.id = p.item_id WHERE p.own")).rows[0].title, "Millennium Falcon 75192");

  // Un juego que ninguna fuente conoce se busca por nombre, y después su código ya se reconoce
  await page2.goto(`${base}/escanear?tipo=videogame`);
  await type2("5035228125216");
  await page2.getByText("Este código no está en las fuentes gratuitas").waitFor();
  await page2.getByText("Qué respondió cada fuente").click();
  await page2.getByText("RetailerAPI: no tiene este código").waitFor();
  await page2.screenshot({ path: `${shots}/11-fuentes.png`, fullPage: true });
  await page2.getByLabel("Nombre").fill("FC 27");
  await page2.getByRole("button", { name: "Buscar juego por nombre" }).click();
  await page2.screenshot({ path: `${shots}/8-juego.png`, fullPage: true });
  await page2.getByRole("button", { name: /EA Sports FC 27 \(2026\)/ }).click();
  await page2.getByRole("radio", { name: "PlayStation 5" }).check();
  await page2.screenshot({ path: `${shots}/9-consola.png`, fullPage: true });
  assert.equal(await page2.getByLabel("Consola", { exact: true }).inputValue(), "PlayStation 5");
  await page2.getByText("Agregar al inventario").click();
  await page2.getByText("ya está en tu inventario").waitFor();
  await type2("5035228125216");
  await page2.getByRole("heading", { name: "Ya tienes EA Sports FC 27" }).waitFor();

  // Un lanzamiento reciente: basta escanear, aunque las tiendas tarden
  await page2.goto(`${base}/escanear?tipo=videogame`);
  await type2("014633385915");
  await page2.getByRole("heading", { name: "Buscando en tiendas" }).waitFor();
  await page2.screenshot({ path: `${shots}/10-tiendas.png`, fullPage: true });
  await page2.getByText("Agregar al inventario").waitFor({ timeout: 20_000 });
  assert.equal(await page2.getByLabel("Nombre").inputValue(), "EA SPORTS FC 27");
  assert.equal(await page2.getByLabel("Consola", { exact: true }).inputValue(), "PlayStation 5");
  await page2.getByText("Agregar al inventario").click();
  await page2.getByText("ya está en tu inventario").waitFor();

  // La portada de un juego sin imagen se busca sola, y la foto propia manda sobre ella
  const { rows: [mario] } = await db.query("SELECT id FROM items WHERE title = 'Super Mario 64'");
  for (let i = 0; i < 40 && !(await db.query("SELECT image_url FROM items WHERE id = $1", [mario.id])).rows[0].image_url; i++) await new Promise((resolve) => setTimeout(resolve, 250));
  assert.match((await db.query("SELECT image_url FROM items WHERE id = $1", [mario.id])).rows[0].image_url, /igdb.*co64/);
  await page2.goto(`${base}/articulo/${mario.id}`);
  await page2.getByRole("link", { name: "Portada de IGDB" }).waitFor();
  await page2.getByLabel("Ponerle mi foto").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: await photo(upcBits("045496870010")) });
  const mine = page2.getByAltText("Tu foto de Super Mario 64");
  await mine.waitFor();
  await page2.waitForFunction(() => document.querySelector(".stage-photo")?.naturalWidth > 0);
  assert.equal(await mine.evaluate((image) => Math.max(image.naturalWidth, image.naturalHeight)), 1100);
  assert.equal((await fetch(base + (await mine.getAttribute("src")))).status, 401);
  await page2.screenshot({ path: `${shots}/8-foto.png` });
  await page2.getByRole("button", { name: "Quitar mi foto" }).click();
  await page2.getByRole("link", { name: "Portada de IGDB" }).waitFor();

  // Borrar el último ejemplar devuelve el número a los faltantes
  await page.goto(`${base}/serie/1`);
  await page.getByRole("link", { name: /Número 3, lo tienes/ }).click();
  await page.getByRole("button", { name: "Borrar" }).click();
  await page.getByRole("button", { name: "Borrar artículo" }).click();
  await page.getByText("Tienes 1 de 3. Te faltan 2.").waitFor();

  await page.goto(base);
  await page.getByRole("heading", { name: "5 artículos en tu colección" }).waitFor();
  await page.getByRole("heading", { name: "Últimos escaneados" }).waitFor();
  assert.ok(await page.locator(".shelf:not(.starters) li").count() <= 6);
  // Lo ya guardado recibe género, sinopsis, editorial y artista sin que nadie los escriba
  const unfinished = "SELECT count(*)::int AS n FROM items WHERE (type = 'comic' AND (artists = '{}' OR grouping IS NULL)) OR (type = 'videogame' AND (genres = '{}' OR synopsis IS NULL))";
  for (let i = 0; i < 40 && (await db.query(unfinished)).rows[0].n > 0; i++) await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal((await db.query(unfinished)).rows[0].n, 0);
  // La portada del cómic se descarga y no pasa por foto de la persona
  assert.equal((await db.query("SELECT count(*)::int AS n FROM photos p JOIN items i ON i.id = p.item_id WHERE i.type = 'comic' AND NOT p.own")).rows[0].n, 1);
  await page.reload();
  await shot("6-inicio");
  await page.getByRole("link", { name: "PlayStation 5 2" }).click();
  await page.getByRole("heading", { name: "PlayStation 5", exact: true }).waitFor();
  await page.getByText("Deportes").first().waitFor();
  await shot("11-consola");
  await page.getByRole("link", { name: /^EA Sports FC 27/i }).first().click();
  await page.getByText("es un videojuego de fútbol").waitFor();
  await shot("12-ficha");
  await page.goto(`${base}/tipo/videogame`);
  await page.getByRole("heading", { name: /Nintendo 64/ }).waitFor();
  await shot("13-videojuegos");
  await page.goto(`${base}/?q=marvel+artgerm+phoenix`);
  assert.equal(await page.locator(".shelf li").count(), 1);
  await page.goto(`${base}/tipo/comic?editorial=Marvel`);
  await page.getByRole("link", { name: /Artgerm/ }).first().waitFor();
  await page.goto(base);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot("7-escritorio");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    for (const path of ["/", "/tiradas", "/serie/1", "/tipo/comic", "/tipo/videogame", "/tipo/videogame?consola=PlayStation+5", "/articulo/1"]) {
      await page.goto(base + path);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} se desborda a ${width}px`);
    }
  }
  assert.deepEqual(problems, []);
  console.log("Recorrido completo: correcto");
} finally {
  await browser.close();
  server.kill();
  await db.end();
}
