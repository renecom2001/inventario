import Link from "next/link";

export function Dock({ current }: { current?: "inventario" | "tiradas" | "escanear" }) {
  return (
    <nav className="dock" aria-label="Principal">
      <Link href="/" aria-current={current === "inventario" ? "page" : undefined}>Inventario</Link>
      <Link href="/escanear" className="scan" aria-current={current === "escanear" ? "page" : undefined}>Escanear</Link>
      <Link href="/tiradas" aria-current={current === "tiradas" ? "page" : undefined}>Tiradas</Link>
    </nav>
  );
}
