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

export async function lookupProduct(barcode: Barcode, type: ItemType | null): Promise<Candidate[]> {
  const data = await getJson(`https://api.upcitemdb.com/prod/trial/lookup?upc=${barcode.main}`);
  const items = (data as { items?: UpcItem[] } | null)?.items ?? [];
  return items.filter((item) => item.title).map((item) => ({
    type: type ?? guessType(item.title, item.category ?? ""),
    title: item.title,
    grouping: item.brand || null,
    year: null,
    barcode: barcode.code,
    imageUrl: item.images?.find((url) => url.startsWith("https://")) ?? null,
    source: "upcitemdb" as const,
    sourceUrl: null,
    variant: "",
    note: type === null || type === "videogame" ? "Revisa el nombre y el grupo antes de agregar." : null,
    series: null,
    issueNumber: null,
  }));
}
