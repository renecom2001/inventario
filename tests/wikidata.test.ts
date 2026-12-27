import { afterEach, expect, it, vi } from "vitest";
import { searchGames } from "../src/lib/lookup/wikidata";

afterEach(() => vi.unstubAllGlobals());

const label = (value: string, language = "en") => ({ [language]: { language, value } });
const platform = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
const released = (time: string) => ({ mainsnak: { datavalue: { value: { time } } } });
const ENTITIES: Record<string, object> = {
  Q1: { id: "Q1", labels: label("EA Sports FC 27", "mul"), claims: { P400: [platform("Q90"), platform("Q91"), platform("Q92"), platform("Q93")], P577: [released("+2026-09-25T00:00:00Z")] } },
  Q2: { id: "Q2", labels: label("Crash Bandicoot"), claims: { P400: [platform("Q94")], P577: [released("+1996-11-08T00:00:00Z"), released("+1996-09-09T00:00:00Z")] } },
  Q90: { id: "Q90", labels: label("PlayStation 5") }, Q91: { id: "Q91", labels: label("Xbox Series X") }, Q92: { id: "Q92", labels: label("Xbox Series S") },
  Q93: { id: "Q93", labels: label("Microsoft Windows") }, Q94: { id: "Q94", labels: label("PlayStation") },
};

function serve(find: (search: string) => string[]) {
  const searches: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const params = new URL(url).searchParams;
    if (params.get("action") === "query") {
      searches.push(params.get("srsearch")!);
      return Response.json({ query: { search: find(params.get("srsearch")!).map((title) => ({ title })) } });
    }
    return Response.json({ entities: Object.fromEntries(params.get("ids")!.split("|").map((id) => [id, ENTITIES[id]])) });
  });
  return searches;
}

it("encuentra un juego reciente aunque se escriba pegado, solo con sus consolas", async () => {
  const searches = serve((search) => (search.startsWith("FC 27") ? ["Q1"] : []));
  expect(await searchGames("FC27")).toEqual([{ title: "EA Sports FC 27", year: 2026, consoles: ["PlayStation 5", "Xbox Series"], sourceUrl: "https://www.wikidata.org/wiki/Q1" }]);
  expect(searches).toEqual(["FC27 haswbstatement:P31=Q7889", "FC 27 haswbstatement:P31=Q7889"]);
});

it("encuentra uno de PS1 y usa su primera fecha", async () => {
  serve(() => ["Q2"]);
  expect(await searchGames("Crash: Bandicoot")).toMatchObject([{ title: "Crash Bandicoot", year: 1996, consoles: ["PlayStation"] }]);
});

it("sin resultados no pide más datos", async () => {
  const searches = serve(() => []);
  expect(await searchGames("zzz")).toEqual([]);
  expect(await searchGames("!!")).toEqual([]);
  expect(searches).toHaveLength(1);
});
