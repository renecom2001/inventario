import { guessConsole } from "./consoles";
import type { ItemRow } from "./repo";
import type { ItemType } from "./types";

/** Una forma de separar un tipo de artículo. El orden de las formas es el camino: DC, luego Artgerm, luego Batman. */
export interface Dimension {
  /** Nombre en la dirección: /tipo/comic?editorial=DC */
  key: string;
  name: string;
  none: string;
  of: (item: ItemRow) => string[];
  /** Hay muchos valores con un solo artículo: comparten la última repisa. */
  crowded?: boolean;
}

/** "DC Comics" y "DC" son la misma editorial. */
export const publisherName = (name: string) => name.trim().replace(/\s+(?:comics|entertainment)$/i, "") || name;
/** Firma como Artgerm, pero los catálogos lo registran con su nombre completo. */
export const artistName = (name: string) => (/artgerm|^stanley lau$/i.test(name) ? "Artgerm" : name);

const group = (change: (name: string) => string = (name) => name) => (item: ItemRow) => (item.grouping ? [change(item.grouping)] : []);
const genre: Dimension = { key: "genero", name: "Género", none: "Sin género", of: (item) => item.genres };

export const DIMENSIONS: Record<ItemType, Dimension[]> = {
  videogame: [{ key: "consola", name: "Consola", none: "Sin consola", of: group((name) => guessConsole(name) ?? name) }, genre],
  comic: [
    { key: "editorial", name: "Editorial", none: "Sin editorial", of: group(publisherName) },
    { key: "artista", name: "Artista de portada", none: "Sin artista", of: (item) => item.artists, crowded: true },
    { key: "serie", name: "Serie", none: "Sin serie", of: (item) => (item.series_name ? [`${item.series_name}${item.series_year ? ` (${item.series_year})` : ""}`] : []), crowded: true },
  ],
  vinyl: [genre, { key: "artista", name: "Artista", none: "Sin artista", of: group(), crowded: true }],
  bluray: [genre, { key: "formato", name: "Formato", none: "Sin formato", of: group() }],
  lego: [{ key: "tema", name: "Tema", none: "Sin tema", of: group() }],
  collectible: [{ key: "linea", name: "Marca o línea", none: "Sin marca", of: group() }],
};

export const valuesOf = (dimension: Dimension, item: ItemRow) => {
  const values = dimension.of(item);
  return values.length > 0 ? values : [dimension.none];
};

export const countCopies = (items: ItemRow[]) => items.reduce((sum, item) => sum + item.copies, 0);

export interface Group { name: string; items: ItemRow[]; count: number }

/** Los grupos de una forma de separar, del más lleno al menos lleno. Lo que no tiene el dato va al final. */
export function groupBy(items: ItemRow[], dimension: Dimension): Group[] {
  const groups = new Map<string, ItemRow[]>();
  for (const item of items) for (const name of valuesOf(dimension, item)) groups.set(name, [...(groups.get(name) ?? []), item]);
  return [...groups]
    .map(([name, own]) => ({ name, items: own, count: countCopies(own) }))
    .sort((a, b) => Number(a.name === dimension.none) - Number(b.name === dimension.none) || b.count - a.count || a.name.localeCompare(b.name, "es", { numeric: true }));
}

export type Chosen = Record<string, string>;

export const applyChosen = (items: ItemRow[], dimensions: Dimension[], chosen: Chosen) =>
  items.filter((item) => dimensions.every((d) => chosen[d.key] === undefined || valuesOf(d, item).includes(chosen[d.key]!)));

export function typeHref(type: ItemType, chosen: Chosen = {}): string {
  const query = new URLSearchParams(chosen).toString();
  return `/tipo/${type}${query && `?${query}`}`;
}
