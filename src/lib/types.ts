export const ITEM_TYPES = ["comic", "videogame", "lego", "collectible", "vinyl", "bluray"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const isItemType = (value: unknown): value is ItemType =>
  ITEM_TYPES.includes(value as ItemType);

interface TypeInfo {
  one: string;
  many: string;
  /** Qué significa `grouping` en este tipo. */
  grouping: string;
  groupingHint: string;
  conditions: string[];
}

export const TYPE_INFO: Record<ItemType, TypeInfo> = {
  comic: { one: "Cómic", many: "Cómics", grouping: "Editorial", groupingHint: "DC, Marvel, Image…", conditions: ["Sin calificar", "Calificado"] },
  videogame: { one: "Videojuego", many: "Videojuegos", grouping: "Consola", groupingHint: "Nintendo 64, PlayStation 2, Xbox 360…", conditions: ["Completo", "Suelto", "Sellado", "Con caja, sin manual", "Calificado"] },
  lego: { one: "LEGO", many: "LEGO", grouping: "Tema", groupingHint: "Star Wars, Technic, City…", conditions: ["Sellado", "Completo con caja", "Completo sin caja", "Incompleto"] },
  collectible: { one: "Coleccionable", many: "Coleccionables", grouping: "Marca o línea", groupingHint: "Funko Pop, Hot Toys, NECA…", conditions: ["En caja", "Suelto", "Sellado", "Caja dañada"] },
  vinyl: { one: "Vinilo", many: "Vinilos", grouping: "Artista", groupingHint: "Nombre del artista o banda", conditions: ["Muy bueno", "Como nuevo", "Sellado", "Bueno", "Con desgaste"] },
  bluray: { one: "Blu-ray", many: "Blu-ray", grouping: "Formato", groupingHint: "Blu-ray, 4K UHD, Steelbook…", conditions: ["Completo", "Sellado", "Solo disco"] },
};

export interface Candidate {
  type: ItemType | null;
  title: string;
  grouping: string | null;
  year: number | null;
  barcode: string | null;
  imageUrl: string | null;
  source: "manual" | "gcd" | "metron" | "discogs" | "upcitemdb" | "scandex" | "productguru" | "wikidata" | "retailerapi";
  sourceUrl: string | null;
  variant: string;
  /** Aviso para la persona, por ejemplo cuando la portada exacta no está confirmada. */
  note: string | null;
  series: { name: string; yearBegan: number | null; volume: number | null; metronId: number | null; gcdId: number | null } | null;
  issueNumber: string | null;
}

/** Una serie de cómics encontrada por nombre en alguno de los catálogos. */
export interface SeriesOption {
  metronId: number | null;
  gcdId: number | null;
  name: string;
  yearBegan: number | null;
  volume: number | null;
  issueCount: number;
  publisher: string | null;
}

/** Un juego encontrado por nombre, con las consolas en las que salió. */
export interface GameOption { title: string; year: number | null; consoles: string[]; sourceUrl: string }

export interface OwnedMatch {
  itemId: number;
  type: ItemType;
  title: string;
  grouping: string | null;
  copies: number;
}

export interface LookupResult {
  barcode: string;
  owned: OwnedMatch[];
  candidates: Candidate[];
  /**
   * "unavailable" significa que la fuente no respondió, no que el artículo no exista.
   * "searching" significa que una fuente lo está buscando y conviene preguntar de nuevo en unos segundos.
   */
  status: "searching" | "found" | "not_found" | "unavailable";
  message: string | null;
  /** Qué respondió cada fuente consultada, para entender por qué un código no se encontró. */
  trace: { source: string; answer: string }[];
}
