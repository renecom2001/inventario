import type { Barcode } from "../barcode";
import { gameTitle, guessConsole } from "../consoles";
import type { Candidate, ItemType } from "../types";
import { getJson, SourcePending, SourceUnavailable } from "./http";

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

const REVIEW = "Revisa el tipo, el nombre y el grupo antes de agregar.";

export async function lookupProduct(barcode: Barcode, type: ItemType | null): Promise<Candidate[]> {
  const data = await getJson(`https://api.upcitemdb.com/prod/trial/lookup?upc=${barcode.main}`);
  const items = (data as { items?: UpcItem[] } | null)?.items ?? [];
  return items.filter((item) => item.title).map((item) => {
    const itemType = type ?? guessType(item.title, item.category ?? "");
    const grouping = itemType === "videogame" ? guessConsole(item.title) : (item.brand || null);
    const unsure = type === null || (itemType === "videogame" && !grouping);
    return {
      ...blank(barcode), type: itemType, title: itemType === "videogame" ? gameTitle(item.title) : item.title, grouping,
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
    ...blank(barcode), type: itemType, title: itemType === "videogame" ? gameTitle(data.name) : data.name,
    grouping: itemType === "videogame" ? guessConsole(data.name) : (data.brand || null),
    source: "productguru", sourceUrl: data.web_url?.startsWith("https://myproduct.guru/") ? data.web_url : "https://myproduct.guru",
    note: REVIEW,
  }];
}

interface StoreProduct { title?: string; image_url?: string; brand?: string; upc?: string; ean?: string; gtin?: string; categories?: string[]; identity?: { state?: string } }

export const UNCONFIRMED = "La tienda no confirmó este código. Revisa que sea tu artículo antes de agregar.";

const sameCode = (a: string, b: string) => a.replace(/^0+/, "") === b.replace(/^0+/, "");

/**
 * RetailerAPI busca en tiendas de Estados Unidos, así que conoce los lanzamientos recientes.
 * Va al final porque su plan gratuito da 1,000 consultas al mes.
 */
export async function lookupStores(barcode: Barcode, type: ItemType | null): Promise<Candidate[]> {
  const key = process.env.RETAILERAPI_KEY;
  if (!key) throw new SourceUnavailable("no tiene clave configurada");
  const data = (await getJson(
    `https://api.retailerapi.com/v1/products/${barcode.main}`,
    { Authorization: `Bearer ${key}` },
    (status, body) => {
      if (body.includes("scrape_pending")) throw new SourcePending();
      if (status === 403 && /quota/i.test(body)) throw new SourceUnavailable("llegó a su límite de consultas del mes");
      if (/retailer_unavailable/.test(body)) throw new SourceUnavailable("no respondió");
    },
  )) as StoreProduct | null;
  if (!data?.title) return [];
  // Un número de 12 dígitos también puede ser un identificador interno de Walmart: se descarta si trae otro código.
  const codes = [data.upc, data.ean, data.gtin].filter((code) => code).map(String);
  const matches = codes.some((code) => sameCode(code, barcode.main));
  if (codes.length > 0 && !matches) return [];
  const confirmed = matches && data.identity?.state !== "unconfirmed";
  const itemType = type ?? guessType(data.title, (data.categories ?? []).join(" "));
  const grouping = itemType === "videogame" ? guessConsole(`${data.title} ${(data.categories ?? []).join(" ")}`) : (data.brand || null);
  return [{
    ...blank(barcode), type: itemType, title: itemType === "videogame" ? gameTitle(data.title) : data.title, grouping,
    imageUrl: data.image_url?.startsWith("https://") ? data.image_url : null,
    source: "retailerapi", note: !confirmed ? UNCONFIRMED : type === null || !grouping ? REVIEW : null,
  }];
}

function blank(barcode: Barcode) {
  return { barcode: barcode.code, year: null, imageUrl: null, sourceUrl: null, variant: "", series: null, issueNumber: null };
}
