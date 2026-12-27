import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page narrow stack">
      <h1>Esta página no existe</h1>
      <p>Puede que el artículo se haya borrado. <Link href="/">Volver al inventario</Link>.</p>
    </main>
  );
}
