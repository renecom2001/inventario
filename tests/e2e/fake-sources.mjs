// Se carga con --import en el servidor de prueba: responde como las fuentes externas, sin red.
const realFetch = globalThis.fetch;
const page = (results) => ({ results, next: null, previous: null, count: results.length });
const series = { id: 5, name: "Phoenix Resurrection", volume: 1, year_began: 2017 };
const issue = (number) => ({ id: Number(number), number, cover_date: "2018-02-01", image: null, issue: `Phoenix #${number}`, series });

function answer(url) {
  if (url.hostname === "metron.cloud") {
    if (url.pathname === "/api/series/5/issue_list/") return page(["1", "2", "3", "4", "5"].map(issue));
    if (url.pathname === "/api/issue/") return page(url.searchParams.get("upc") === "75960609558200111" ? [issue("1")] : []);
    if (url.pathname === "/api/series/") return page([{ id: 8, series: "Batman (2016)", year_began: 2016, volume: 3, issue_count: 150 }]);
  }
  if (url.hostname === "api.upcitemdb.com") {
    return { items: url.searchParams.get("upc") === "045496870010" ? [{ title: "Super Mario 64 Nintendo 64", brand: "Nintendo", category: "Video Game Software", images: [] }] : [] };
  }
  if (url.hostname === "myproduct.guru") return { found: false };
  return null;
}

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? input));
  const body = answer(url);
  return body ? Response.json(body) : realFetch(input, init);
};
