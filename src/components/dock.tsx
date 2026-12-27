import Link from "next/link";

type Place = "inventario" | "tiradas" | "escanear";

const ICONS: Record<Place, string> = {
  inventario: "M3 20h18M5 20V7h5v13M10 20V4h4v16M14 20v-9h5v9",
  escanear: "M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10.5 8v8M13.5 8v8M17 8v8",
  tiradas: "M4 4h3v16H4zM10 4h3v16h-3zM16 5l3-.7L22 20l-3 .6z",
};

const PLACES: { place: Place; href: string; name: string }[] = [
  { place: "inventario", href: "/", name: "Inventario" },
  { place: "escanear", href: "/escanear", name: "Escanear" },
  { place: "tiradas", href: "/tiradas", name: "Tiradas" },
];

export function Dock({ current }: { current?: Place }) {
  return (
    <nav className="dock" aria-label="Principal">
      {PLACES.map(({ place, href, name }) => (
        <Link key={place} href={href} className={place === "escanear" ? "scan" : undefined} aria-current={current === place ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[place]} /></svg>
          {name}
        </Link>
      ))}
    </nav>
  );
}
