import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Dock } from "@/components/dock";
import { SearchBox } from "@/components/search-box";
import { Shelf } from "@/components/shelf";
import { Tabs } from "@/components/tabs";
import { requireSession } from "@/lib/api";
import { enrich } from "@/lib/lookup/details";
import { applyChosen, countCopies, DIMENSIONS, groupBy, typeHref, valuesOf, type Chosen, type Dimension } from "@/lib/organize";
import { listItems, type ItemRow } from "@/lib/repo";
import { isItemType, TYPE_INFO } from "@/lib/types";

const PER_SHELF = 6;
/** Hasta aquí todo cabe en unas pocas repisas: separarlas dejaría una por artículo. */
const FEW = 12;
const byTitle = (a: ItemRow, b: ItemRow) => a.title.localeCompare(b.title, "es", { numeric: true });
const show = (dimension?: Dimension) => (item: ItemRow) => dimension?.of(item).join(", ") || null;

interface Props {
  params: Promise<{ type: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TypePage({ params, searchParams }: Props) {
  await requireSession();
  const { type } = await params;
  if (!isItemType(type)) notFound();
  after(enrich);
  const info = TYPE_INFO[type];
  const dimensions = DIMENSIONS[type];
  const search = await searchParams;
  const query = typeof search.q === "string" ? search.q.trim() : "";
  const chosen: Chosen = {};
  for (const { key } of dimensions) if (typeof search[key] === "string") chosen[key] = search[key];

  const items = applyChosen(await listItems({ type, query, limit: 5000 }), dimensions, chosen); // Del último escaneado al primero.
  const open = dimensions.filter(({ key }) => chosen[key] === undefined);
  const [divider, ...others] = open;
  const path = dimensions.flatMap(({ key }) => chosen[key] ?? []);
  const previous = { ...chosen };
  const lastKey = dimensions.findLast(({ key }) => chosen[key] !== undefined)?.key;
  if (lastKey) delete previous[lastKey];
  const total = countCopies(items);

  const groups = divider && !query ? groupBy(items, divider) : [];
  const tabbed = query ? [] : open.map((dimension) => ({ dimension, tabs: groupBy(items, dimension) })).filter(({ tabs }) => tabs.length > 1);
  // Nada que separar: repisas sin título, y los separadores siguen arriba.
  const flat = groups.length === 0 || (path.length > 0 && items.length <= FEW) || (groups.length === 1 && groups[0]!.name === divider!.none);
  const own = groups.filter((group) => !divider!.crowded || group.items.length > 1);
  const shared = groups.filter((group) => divider!.crowded && group.items.length === 1).flatMap((group) => group.items);
  const detail = show((flat ? open : others).find(({ key }) => key !== "serie"));

  return (
    <>
      <main className="page">
        <header className="head">
          {query
            ? <Link href={typeHref(type, chosen)} className="back">Quitar búsqueda</Link>
            : <Link href={path.length > 0 ? typeHref(type, previous) : "/"} className="back">Volver a{path.length > 0 && " "}{path.length > 1 ? path.at(-2) : path.length === 1 ? info.many : "l inventario"}</Link>}
          <h1>{path.at(-1) ?? info.many}</h1>
          {path.length > 0 && <p className="lead">{[info.many, ...path.slice(0, -1)].join(", ")}: {total} {total === 1 ? "artículo" : "artículos"}</p>}
          {(items.length > 0 || query) && <SearchBox query={query} keep={chosen} label={`Buscar en ${path.at(-1) ?? info.many}`} placeholder={`Buscar en ${path.at(-1) ?? info.many}`} />}
          {type === "comic" && path.length === 0 && items.length > 0 && <p><Link href="/tiradas">Ver por tirada y qué números faltan</Link></p>}
        </header>
        {items.length === 0 && (query || path.length > 0
          ? <p>No tienes nada {query ? "con ese texto" : "aquí"}. <Link href={typeHref(type)}>Ver todo: {info.many}</Link></p>
          : <p>Aún no tienes nada aquí. <Link href={`/escanear?tipo=${type}`}>Escanea el primero</Link>.</p>)}
        {tabbed.length > 0 && <div className="dividers">{tabbed.map(({ dimension, tabs }) => (
            <section key={dimension.key} className="bay">
              <h2 className="tabs-name">{dimension.name}</h2>
              <Tabs label={dimension.name} tabs={tabs.map(({ name, count }) => ({ name, count, href: typeHref(type, { ...chosen, [dimension.key]: name }) }))} />
            </section>
        ))}</div>}
        {items.length > 0 && flat && <section className={`bay bay-${type}`}><Shelf items={items.toSorted(byTitle)} detail={detail} /></section>}
        {!flat && own.map((group) => {
          const href = typeHref(type, { ...chosen, [divider!.key]: group.name });
          return (
            <section key={group.name} className={`bay bay-${type}`}>
              <div className="bay-head">
                <h2><Link href={href}>{group.name} <span className="count">{group.count}</span></Link></h2>
                <Link href={href} aria-label={`Ver todo: ${group.name}`}>Ver todo</Link>
              </div>
              <Shelf scroll items={group.items.slice(0, PER_SHELF)} detail={detail} />
            </section>
          );
        })}
        {!flat && shared.length > 0 && (
          <section className={`bay bay-${type}`}>
            {own.length > 0 && <h2 className="bay-head">Los demás <span className="count">{countCopies(shared)}</span></h2>}
            <Shelf items={shared.toSorted(byTitle)} detail={(item) => valuesOf(divider!, item).join(", ")} />
          </section>
        )}
      </main>
      <Dock current="inventario" />
    </>
  );
}
