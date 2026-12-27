import Link from "next/link";
import type { CSSProperties } from "react";
import { Dock } from "@/components/dock";
import { ItemList } from "@/components/item-list";
import { requireSession } from "@/lib/api";
import { countsByType, listItems, listPending } from "@/lib/repo";
import { ITEM_TYPES, TYPE_INFO } from "@/lib/types";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireSession();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const [counts, items, pending] = await Promise.all([countsByType(), listItems(query ? { query, limit: 100 } : { limit: 8 }), listPending()]);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return (
    <>
      <main className="page stack loose">
        <header className="stack">
          <h1>{total === 0 ? "Tu inventario está vacío" : `${total} ${total === 1 ? "artículo" : "artículos"} en tu colección`}</h1>
          <form className="row" role="search" style={{ flexWrap: "nowrap" }}>
            <input name="q" type="search" defaultValue={query} aria-label="Buscar en tu inventario" placeholder="Nombre, consola, código o certificado" />
            <button>Buscar</button>
          </form>
        </header>
        {pending.length > 0 && (
          <p className="notice"><Link href="/pendientes">{pending.length === 1 ? "1 código escaneado espera tu revisión" : `${pending.length} códigos escaneados esperan tu revisión`}</Link></p>
        )}
        {query ? (
          <section className="stack">
            <div className="row between"><h2>Resultados de “{query}”</h2><Link href="/">Quitar búsqueda</Link></div>
            {items.length > 0 ? <ItemList items={items} showType /> : <p>No tienes nada con ese texto. Prueba con menos palabras.</p>}
          </section>
        ) : (
          <>
            <nav className="box" aria-label="Tipos de artículo">
              {ITEM_TYPES.map((type, i) => (
                <Link key={type} href={`/tipo/${type}`} className="divider" style={{ "--tab": i } as CSSProperties}>
                  <span className="tab">{TYPE_INFO[type].many}</span>
                  <span className="card"><strong>{counts[type] ?? 0}</strong><span className="muted">{counts[type] === 1 ? "ejemplar" : "ejemplares"}</span></span>
                </Link>
              ))}
            </nav>
            {items.length > 0 ? (
              <section className="stack"><h2>Agregados recientemente</h2><ItemList items={items} showType /></section>
            ) : (
              <p>Toca <Link href="/escanear">Escanear</Link> y apunta la cámara a un código de barras para agregar el primero.</p>
            )}
          </>
        )}
      </main>
      <Dock current="inventario" />
    </>
  );
}
