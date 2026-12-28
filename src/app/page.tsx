import Link from "next/link";
import { after } from "next/server";
import { Dock } from "@/components/dock";
import { Ghost } from "@/components/object";
import { SearchBox } from "@/components/search-box";
import { Shelf } from "@/components/shelf";
import { Tabs } from "@/components/tabs";
import { requireSession } from "@/lib/api";
import { enrich } from "@/lib/lookup/details";
import { countCopies, DIMENSIONS, groupBy, typeHref } from "@/lib/organize";
import { listItems, listPending, listSeries, type ItemRow } from "@/lib/repo";
import { ITEM_TYPES, TYPE_INFO } from "@/lib/types";

const LATEST = 6;
const HINT = "Prueba: dc artgerm batman";
const kind = (item: ItemRow) => [TYPE_INFO[item.type].one, item.grouping].filter(Boolean).join(", ");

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
            <SearchBox query={query} placeholder={HINT} />
          </header>
          {items.length > 0 ? <Shelf items={items} detail={kind} /> : <p>No tienes nada con ese texto. Prueba con menos palabras.</p>}
        </main>
        <Dock current="inventario" />
      </>
    );
  }

  // Completa de a pocos las portadas y los datos que falten; se ven en la siguiente visita.
  after(enrich);
  const [items, pending, series] = await Promise.all([listItems({ limit: 5000 }), listPending(), listSeries()]);
  const byType = (type: ItemRow["type"]) => items.filter((item) => item.type === type);
  const filled = ITEM_TYPES.filter((type) => byType(type).length > 0);
  const empty = ITEM_TYPES.filter((type) => !filled.includes(type));
  const total = countCopies(items);
  const missing = series.reduce((sum, { run }) => sum + run.missing.length, 0);

  return (
    <>
      <main className="page">
        <header className="head">
          <h1>{total === 0 ? "Tu inventario está vacío" : `${total} ${total === 1 ? "artículo" : "artículos"} en tu colección`}</h1>
          {total === 0
            ? <p className="lead">Toca <Link href="/escanear">Escanear</Link> y apunta la cámara a un código de barras. Cada cosa que agregues ocupará su lugar en estas repisas.</p>
            : <SearchBox placeholder={HINT} />}
        </header>
        {pending.length > 0 && (
          <p className="notice"><Link href="/pendientes">{pending.length === 1 ? "1 código escaneado espera tu revisión" : `${pending.length} códigos escaneados esperan tu revisión`}</Link></p>
        )}
        {items.length > 0 && (
          <section className="bay">
            <h2 className="bay-head">Últimos escaneados</h2>
            <Shelf items={items.slice(0, LATEST)} detail={(item) => item.grouping ?? TYPE_INFO[item.type].one} />
          </section>
        )}
        {filled.map((type) => {
          const own = byType(type);
          const divider = DIMENSIONS[type][0]!;
          return (
            <section key={type} className="bay">
              <div className="bay-head">
                <h2><Link href={typeHref(type)}>{TYPE_INFO[type].many} <span className="count">{countCopies(own)}</span></Link></h2>
                {type === "comic" && missing > 0
                  ? <Link href="/tiradas">{missing === 1 ? "Te falta 1 número" : `Te faltan ${missing} números`}</Link>
                  : <Link href={typeHref(type)} aria-label={`Ver todo: ${TYPE_INFO[type].many}`}>Ver todo</Link>}
              </div>
              <Tabs label={`${TYPE_INFO[type].many} por ${divider.name.toLowerCase()}`} tabs={groupBy(own, divider).map(({ name, count }) => ({ name, count, href: typeHref(type, { [divider.key]: name }) }))} />
            </section>
          );
        })}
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
