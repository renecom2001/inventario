// Se carga con --import en el servidor de prueba: responde como las fuentes externas, sin red.
let storeCalls = 0;
const realFetch = globalThis.fetch;
const page = (results) => ({ results, next: null, previous: null, count: results.length });
const series = { id: 5, name: "Phoenix Resurrection" };
const cover = "https://files1.comics.org/img/1.jpg?verify=1";
const issue = (number) => ({ id: Number(number), number, series, variant_name: "", variant_of: null, key_date: "2018-02-00", barcode: `75960609558200${number}11`, cover_url: cover });
const artists = { 1: "Stanley Lau (as Artgerm)", 3: "Leinil Francis Yu" };
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/APn+v//Z", "base64");

function answer(url) {
  if (url.hostname === "files1.comics.org") return new Response(jpeg, { headers: { "Content-Type": "image/jpeg" } });
  if (url.hostname === "www.comics.org") {
    const path = url.pathname.replace("/api/v2", "");
    if (path === "/issues/" && url.searchParams.has("series")) return page(["1", "2", "3", "4", "5"].map(issue).filter(({ number }) => (url.searchParams.get("number") ?? number) === number));
    if (path === "/issues/") return page(url.searchParams.get("barcode") === "75960609558200111" ? [issue("1")] : []);
    const id = /^\/issues\/(\d)\/$/.exec(path)?.[1];
    if (id) return { ...issue(id), stories: [{ type: { name: "cover" }, pencils: [artists[id] ?? "?"] }] };
    if (path === "/series/5/") return { ...series, year_began: 2017, publisher: { name: "Marvel" }, publication_type: "magazine", issue_count: 5 };
    if (path === "/series/") return page([{ id: 8, name: "Batman", year_began: 2016, publisher: { name: "DC" }, publication_type: "magazine", issue_count: 163 }]);
  }
  if (url.hostname === "api.upcitemdb.com") {
    return { items: url.searchParams.get("upc") === "045496870010" ? [{ title: "Super Mario 64 Nintendo 64", brand: "Nintendo", category: "Video Game Software", images: [] }] : [] };
  }
  if (url.hostname === "es.wikipedia.org") return { query: { pages: [{ extract: "EA Sports FC 27 es un videojuego de fútbol con las ligas y los equipos de la temporada." }] } };
  if (url.hostname === "www.wikidata.org") {
    const names = { Q90: "PlayStation 5", Q91: "PlayStation 4", Q92: "association football video game" };
    const claims = { P136: [{ mainsnak: { datavalue: { value: { id: "Q92" } } } }], P400: ["Q90", "Q91"].map((id) => ({ mainsnak: { datavalue: { value: { id } } } })), P577: [{ mainsnak: { datavalue: { value: { time: "+2026-09-25T00:00:00Z" } } } }] };
    if (url.searchParams.get("action") === "query") return { query: { search: [{ title: "Q1" }] } };
    return { entities: Object.fromEntries(url.searchParams.get("ids").split("|").map((id) => [id, { id, labels: { en: { value: names[id] ?? "EA Sports FC 27" } }, claims: names[id] ? {} : claims, ...(names[id] ? {} : { sitelinks: { eswiki: { title: "EA Sports FC 27" } } }) }])) };
  }
  if (url.hostname === "api.retailerapi.com") {
    if (!url.pathname.endsWith("/014633385915")) return { status: 404, error: "not_found" };
    // Como un código nuevo de verdad: sigue buscando en la prueba de arranque y en el primer escaneo.
    return storeCalls++ < 2 ? { status: 404, error: "scrape_pending" } : { title: "EA SPORTS FC 27 - PlayStation 5", upc: "014633385915" };
  }
  if (url.hostname === "id.twitch.tv") return { access_token: "t", expires_in: 5000 };
  if (url.hostname === "api.igdb.com") return [{ name: "Super Mario 64", cover: { image_id: "co64" }, platforms: [{ name: "Nintendo 64" }], genres: [{ name: "Platform" }], url: "https://www.igdb.com/games/super-mario-64", summary: "Mario explores Princess Peach's castle to recover the Power Stars." }];
  if (url.hostname === "musicbrainz.org") return { releases: [] };
  if (url.hostname === "myproduct.guru") return { found: false };
  return null;
}

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? input));
  const body = answer(url);
  return body instanceof Response ? body : body ? Response.json(body, { status: body.status ?? 200 }) : realFetch(input, init);
};
