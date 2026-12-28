import type { CSSProperties } from "react";
import { TYPE_INFO, type ItemType } from "@/lib/types";
import { Cover } from "./cover";

export interface ObjectData {
  type: ItemType;
  title: string;
  grouping: string | null;
  image_url: string | null;
  own_photo: boolean;
  issue_number: string | null;
  best_grade: number | null;
}

/** Tintas de las portadas sin foto: fondo y texto con contraste suficiente. */
const INKS = [
  ["#c8321f", "#fff3df"], ["#1f4fae", "#fff3df"], ["#f0b51c", "#1b2340"], ["#217a4b", "#fff3df"],
  ["#ec7a2b", "#251522"], ["#8c2f5f", "#ffe9d6"], ["#8fc6d8", "#16283f"], ["#f1e3c6", "#a32a1c"],
] as const;

const PLATFORMS: [RegExp, string][] = [
  [/playstation|\bps ?\d|\bpsp\b|vita/i, "#0b3f9e"],
  [/xbox/i, "#0f6e16"],
  [/nintendo|switch|\bwii|game ?boy|game ?cube|\b(3ds|nds|ds|s?nes|n64)\b/i, "#c21722"],
];

function inkFor(text: string) {
  let hash = 7;
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0x5bd1e995) >>> 0;
  return INKS[(hash >>> 16) % INKS.length]!;
}

/** El título ocupa el ancho de la portada: el tamaño depende de la palabra más larga. */
function titleSize(title: string, room: number) {
  const longest = Math.max(...title.split(/[\s-]+/).map((word) => word.length), 1);
  const byWord = 84 / (longest * 0.5);
  const byLength = room / Math.sqrt(Math.max(title.length, 1));
  return Math.max(9, Math.min(34, byWord, byLength));
}

/** Un artículo con la forma de su empaque. Sin foto, se dibuja su portada. Es decorativo: el nombre va aparte. */
export function CollectionObject({ item }: { item: ObjectData }) {
  const { type, grouping, issue_number: issue, best_grade: grade } = item;
  const title = issue ? item.title.replace(/\s+#\S+$/, "") : item.title;
  const [ink, on] = inkFor(type === "vinyl" ? `${grouping}${title}` : title);
  const platform = type === "videogame" ? PLATFORMS.find(([pattern]) => pattern.test(grouping ?? ""))?.[1] ?? "#33404a" : undefined;
  const style = { "--ink": ink, "--on": on, "--platform": platform, "--title": `${titleSize(title, type === "comic" ? 92 : 118)}cqw` } as CSSProperties;
  const strip = type === "videogame" || type === "bluray";

  if (item.own_photo) {
    return (
      <span className={`object photo photo-${type}`} aria-hidden="true">
        <Cover src={item.image_url!} />
        {grade !== null && <span className="photo-grade">{grade.toFixed(1)}</span>}
      </span>
    );
  }

  const body = (
    <span className={`obj obj-${type}${type === "bluray" && /4k|uhd/i.test(grouping ?? "") ? " uhd" : ""}`} style={style}>
      {strip && <span className="obj-strip">{grouping ?? TYPE_INFO[type].one}</span>}
      <span className="obj-face">
        {type === "comic" && <span className="obj-corner">{grouping && <span>{grouping}</span>}<b>{issue}</b></span>}
        <span className="obj-title">{title}</span>
        {type === "comic" && <span className="obj-number">{issue}</span>}
        {type === "collectible" && <span className="obj-window"><i /></span>}
        {type === "lego" && <span className="obj-brick"><i /><i /><i /><i /></span>}
        {item.image_url && <Cover src={item.image_url} />}
      </span>
    </span>
  );

  if (grade === null) return <span className="object" aria-hidden="true">{body}</span>;
  return (
    <span className="object slab" aria-hidden="true">
      <span className="slab-label"><b>{grade.toFixed(1)}</b><span>{title}{issue ? ` #${issue}` : ""}</span></span>
      {body}
    </span>
  );
}

/** El hueco de un artículo que todavía no está. */
export function Ghost({ type, children }: { type: ItemType; children?: React.ReactNode }) {
  return <span className={`object ghost ghost-${type}`}>{children}</span>;
}
