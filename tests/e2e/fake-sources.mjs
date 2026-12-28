// Se carga con --import en el servidor de prueba: responde como las fuentes externas, sin red.
let storeCalls = 0;
const realFetch = globalThis.fetch;
const page = (results) => ({ results, next: null, previous: null, count: results.length });
const series = { id: 5, name: "Phoenix Resurrection", volume: 1, year_began: 2017 };
const issue = (number) => ({ id: Number(number), number, cover_date: "2018-02-01", image: null, issue: `Phoenix #${number}`, series });

function answer(url) {
  if (url.hostname === "metron.cloud") {
    if (url.pathname === "/api/series/5/issue_list/") return page(["1", "2", "3", "4", "5"].map(issue));
    if (url.pathname === "/api/issue/") return page(url.searchParams.get("upc") === "75960609558200111" ? [issue("1")] : []);
    if (url.pathname === "/api/issue/1/") return { publisher: { name: "Marvel" }, credits: [{ creator: "Stanley \"Artgerm\" Lau", role: [{ name: "Cover" }] }], variants: [] };
    if (url.pathname === "/api/issue/3/") return { publisher: { name: "Marvel" }, credits: [{ creator: "Leinil Francis Yu", role: [{ name: "Cover" }] }], variants: [] };
    if (url.pathname === "/api/series/") return page([{ id: 8, series: "Batman (2016)", year_began: 2016, volume: 3, issue_count: 150 }]);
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
  return body ? Response.json(body, { status: body.status ?? 200 }) : realFetch(input, init);
};
