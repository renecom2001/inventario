import Link from "next/link";
import { after } from "next/server";
import { Dock } from "@/components/dock";
import { Ghost } from "@/components/object";
import { Shelf } from "@/components/shelf";
import { requireSession } from "@/lib/api";
import { fillCovers } from "@/lib/lookup/covers";
import { countsByType, listItems, listPending, listSeries, type ItemRow } from "@/lib/repo";
import { ITEM_TYPES, TYPE_INFO } from "@/lib/types";

const PER_SHELF = 14;
const kind = (item: ItemRow) => [TYPE_INFO[item.type].one, item.grouping].filter(Boolean).join(", ");

function SearchBox({ query }: { query: string }) {
  return (
    <form className="search" role="search">
      <input name="q" type="search" defaultValue={query} aria-label="Buscar en tu inventario" placeholder="Nombre, consola o código" />
      <button aria-label="Buscar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21" /></svg></button>
    </form>
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireSession();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";

  if (query) {
    const items = await listItems({ query, limit: 100 });
    return (
      <>
        <main className="page">
          <header className="head">
            <Link href="/" className="back">Quitar búsqueda</Link>
            <h1>Resultados de “{query}”</h1>
            <SearchBox query={query} />
          </header>
          {items.length > 0 ? <Shelf items={items} detail={kind} /> : <p>No tienes nada con ese texto. Prueba con menos palabras.</p>}
        </main>
        <Dock current="inventario" />
      </>
    );
  }

  // Completa de a pocos las portadas que falten; se ven en la siguiente visita.
  after(fillCovers);
  const [counts, pending, series] = await Promise.all([countsByType(), listPending(), listSeries()]);
  const filled = ITEM_TYPES.filter((type) => counts[type]);
  const empty = ITEM_TYPES.filter((type) => !counts[type]);
  const shelves = await Promise.all(filled.map((type) => listItems({ type, limit: PER_SHELF })));
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const missing = series.reduce((sum, { run }) => sum + run.missing.length, 0);

  return (
    <>
      <main className="page">
        <header className="head">
          <h1>{total === 0 ? "Tu inventario está vacío" : `${total} ${total === 1 ? "artículo" : "artículos"} en tu colección`}</h1>
          {total === 0
            ? <p className="lead">Toca <Link href="/escanear">Escanear</Link> y apunta la cámara a un código de barras. Cada cosa que agregues ocupará su lugar en estas repisas.</p>
            : <SearchBox query="" />}
        </header>
        {pending.length > 0 && (
          <p className="notice"><Link href="/pendientes">{pending.length === 1 ? "1 código escaneado espera tu revisión" : `${pending.length} códigos escaneados esperan tu revisión`}</Link></p>
        )}
        {filled.map((type, i) => (
          <section key={type} className={`bay bay-${type}`}>
            <div className="bay-head">
              <h2><Link href={`/tipo/${type}`}>{TYPE_INFO[type].many} <span className="count">{counts[type]}</span></Link></h2>
              {type === "comic" && missing > 0
                ? <Link href="/tiradas">{missing === 1 ? "Te falta 1 número" : `Te faltan ${missing} números`}</Link>
                : <Link href={`/tipo/${type}`} aria-label={`Ver todo: ${TYPE_INFO[type].many}`}>Ver todo</Link>}
            </div>
            <Shelf items={shelves[i]!} scroll detail={(item) => (type === "comic" ? null : item.grouping)} />
          </section>
        ))}
        {empty.length > 0 && (
          <section>
            {total > 0 && <h2 className="bay-head">Repisas por estrenar</h2>}
            <ul className="shelf starters">
              {empty.map((type) => (
                <li key={type}>
                  <Link href={`/escanear?tipo=${type}`}>
                    <span className="stand"><Ghost type={type} /></span>
                    <span className="tag"><strong>{TYPE_INFO[type].many}</strong><span className="muted">Agregar</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <Dock current="inventario" />
    </>
  );
}
