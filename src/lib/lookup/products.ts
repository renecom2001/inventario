import type { Barcode } from "../barcode";
import type { Candidate, ItemType } from "../types";
import { getJson, SourceUnavailable } from "./http";

interface DiscogsRelease { id: number; title: string; year?: string; format?: string[]; catno?: string; uri?: string }

export async function lookupVinyl(barcode: Barcode): Promise<Candidate[]> {
  const token = process.env.DISCOGS_TOKEN;
  if (!token) throw new SourceUnavailable("no tiene clave configurada");
  const data = await getJson(
    `https://api.discogs.com/database/search?type=release&per_page=10&barcode=${barcode.main}`,
    { Authorization: `Discogs token=${token}` },
  );
  const results = (data as { results?: DiscogsRelease[] } | null)?.results ?? [];
  return results
    .filter((r) => !r.format || r.format.includes("Vinyl"))
    .map((release) => {
      const [artist, ...album] = release.title.split(" - ");
      return {
        type: "vinyl" as const,
        title: album.join(" - ") || release.title,
        grouping: album.length > 0 ? artist!.trim() : null,
        year: Number(release.year) || null,
        barcode: barcode.code,
        imageUrl: null,
        source: "discogs" as const,
        sourceUrl: `https://www.discogs.com/release/${release.id}`,
        variant: release.catno && release.catno.toLowerCase() !== "none" ? release.catno : "",
        note: null,
        series: null,
        issueNumber: null,
      };
    });
}

interface UpcItem { title: string; brand?: string; category?: string; images?: string[] }

export function guessType(title: string, category: string): ItemType | null {
  const text = `${title} ${category}`.toLowerCase();
  if (/\blego\b/.test(text)) return "lego";
  if (/blu-?ray|4k ultra hd|\buhd\b/.test(text)) return "bluray";
  if (/\bvinyl\b/.test(text) && !/funko|figure/.test(text)) return "vinyl";
  if (/video game|nintendo|playstation|\bps[1-5]\b|\bxbox\b|game ?cube|\bwii\b/.test(text)) return "videogame";
  if (/funko|figure|collectible|statue/.test(text)) return "collectible";
  return null;
}

const CONSOLES: [RegExp, string][] = [
  [/switch 2/i, "Nintendo Switch 2"], [/\bswitch\b/i, "Nintendo Switch"], [/\bwii ?u\b/i, "Wii U"], [/\bwii\b/i, "Wii"],
  [/game ?cube/i, "GameCube"], [/nintendo 64|\bn64\b/i, "Nintendo 64"], [/super nintendo|\bsnes\b/i, "Super Nintendo"],
  [/\bnes\b/i, "NES"], [/\b3ds\b/i, "Nintendo 3DS"], [/nintendo ds|\bds\b/i, "Nintendo DS"], [/game ?boy advance|\bgba\b/i, "Game Boy Advance"],
  [/game ?boy colou?r|\bgbc\b/i, "Game Boy Color"], [/game ?boy/i, "Game Boy"],
  [/playstation 5|\bps5\b/i, "PlayStation 5"], [/playstation 4|\bps4\b/i, "PlayStation 4"], [/playstation 3|\bps3\b/i, "PlayStation 3"],
  [/playstation 2|\bps2\b/i, "PlayStation 2"], [/\bvita\b/i, "PS Vita"], [/\bpsp\b|playstation portable/i, "PSP"], [/playstation|\bps1\b/i, "PlayStation"],
  [/xbox series/i, "Xbox Series"], [/xbox one/i, "Xbox One"], [/xbox 360/i, "Xbox 360"], [/xbox/i, "Xbox"],
];

export const guessConsole = (title: string): string | null => CONSOLES.find(([pattern]) => pattern.test(title))?.[1] ?? null;

const REVIEW = "Revisa el tipo, el nombre y el grupo antes de agregar.";

export async function lookupProduct(barcode: Barcode, type: ItemType | null): Promise<Candidate[]> {
  const data = await getJson(`https://api.upcitemdb.com/prod/trial/lookup?upc=${barcode.main}`);
  const items = (data as { items?: UpcItem[] } | null)?.items ?? [];
  return items.filter((item) => item.title).map((item) => {
    const itemType = type ?? guessType(item.title, item.category ?? "");
    const grouping = itemType === "videogame" ? guessConsole(item.title) : (item.brand || null);
    const unsure = type === null || (itemType === "videogame" && !grouping);
    return {
      ...blank(barcode), type: itemType, title: item.title, grouping,
      imageUrl: item.images?.find((url) => url.startsWith("https://")) ?? null,
      source: "upcitemdb" as const,
      note: unsure ? REVIEW : null,
    };
  });
}

interface ScandexGame { igdb_metadata?: { name?: string; platform?: { name?: string } | null } | null }

/** ScanDex solo tiene videojuegos. Sus condiciones permiten guardar el nombre y la consola, no el identificador de IGDB. */
export async function lookupGame(barcode: Barcode): Promise<Candidate[]> {
  const token = process.env.SCANDEX_TOKEN;
  if (!token) throw new SourceUnavailable("no tiene clave configurada");
  const data = await getJson(`https://scandex.gamery.app/api/v2/lookup?value=${barcode.main}`, { Authorization: token });
  const game = (data as ScandexGame | null)?.igdb_metadata;
  if (!game?.name) return [];
  const platform = game.platform?.name ?? null;
  return [{
    ...blank(barcode), type: "videogame", title: game.name, grouping: platform && (guessConsole(platform) ?? platform),
    source: "scandex", note: platform ? null : REVIEW,
  }];
}

interface GuruProduct { found?: boolean; name?: string; brand?: string; category_name?: string; web_url?: string }

/** ProductGuru cubre productos en general, sin clave ni imágenes. Pide citar la fuente con enlace. */
export async function lookupGeneral(barcode: Barcode, type: ItemType | null): Promise<Candidate[]> {
  const data = (await getJson(`https://myproduct.guru/lookup/${barcode.main}.json`)) as GuruProduct | null;
  if (!data?.name || data.found === false) return [];
  const itemType = type ?? guessType(data.name, data.category_name ?? "");
  return [{
    ...blank(barcode), type: itemType, title: data.name,
    grouping: itemType === "videogame" ? guessConsole(data.name) : (data.brand || null),
    source: "productguru", sourceUrl: data.web_url?.startsWith("https://myproduct.guru/") ? data.web_url : "https://myproduct.guru",
    note: REVIEW,
  }];
}

function blank(barcode: Barcode) {
  return { barcode: barcode.code, year: null, imageUrl: null, sourceUrl: null, variant: "", series: null, issueNumber: null };
}
