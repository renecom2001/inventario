import Link from "next/link";
import { notFound } from "next/navigation";
import { Dock } from "@/components/dock";
import { Shelf } from "@/components/shelf";
import { requireSession } from "@/lib/api";
import { listItems, type ItemRow } from "@/lib/repo";
import { isItemType, TYPE_INFO } from "@/lib/types";

const byTitle = (a: ItemRow, b: ItemRow) => a.title.localeCompare(b.title, "es", { numeric: true });

export default async function TypePage({ params }: { params: Promise<{ type: string }> }) {
  await requireSession();
  const { type } = await params;
  if (!isItemType(type)) notFound();
  const info = TYPE_INFO[type];

  const groups = new Map<string, ItemRow[]>();
  for (const item of await listItems({ type, limit: 5000 })) {
    const name = item.grouping ?? `Sin ${info.grouping.toLowerCase()}`;
    groups.set(name, [...(groups.get(name) ?? []), item]);
  }
  const sorted = [...groups].sort(([a], [b]) => a.localeCompare(b, "es", { numeric: true }));
  // Un grupo de un solo artículo no llena una repisa: todos esos comparten la última.
  const own = sorted.filter(([, items]) => items.length > 1);
  const shared = sorted.filter(([, items]) => items.length === 1).flatMap(([, items]) => items);

  return (
    <>
      <main className="page">
        <header className="head">
          <Link href="/" className="back">Volver al inventario</Link>
          <h1>{info.many}</h1>
          {type === "comic" && sorted.length > 0 && <p><Link href="/tiradas">Ver por tirada y qué números faltan</Link></p>}
        </header>
        {sorted.length === 0 && <p>Aún no tienes nada aquí. <Link href={`/escanear?tipo=${type}`}>Escanea el primero</Link>.</p>}
        {own.map(([name, items]) => (
          <section key={name} className={`bay bay-${type}`}>
            <h2 className="bay-head">{name} <span className="count">{items.length}</span></h2>
            <Shelf items={items.sort(byTitle)} />
          </section>
        ))}
        {shared.length > 0 && (
          <section className={`bay bay-${type}`}>
            {own.length > 0 && <h2 className="bay-head">Los demás <span className="count">{shared.length}</span></h2>}
            <Shelf items={shared} detail={(item) => item.grouping} />
          </section>
        )}
      </main>
      <Dock current="inventario" />
    </>
  );
}
