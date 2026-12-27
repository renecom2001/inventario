import Link from "next/link";
import { notFound } from "next/navigation";
import { Dock } from "@/components/dock";
import { ItemList } from "@/components/item-list";
import { requireSession } from "@/lib/api";
import { listItems, type ItemRow } from "@/lib/repo";
import { isItemType, TYPE_INFO } from "@/lib/types";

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

  return (
    <>
      <main className="page stack loose">
        <header>
          <Link href="/" className="back">Volver al inventario</Link>
          <h1>{info.many}</h1>
          {type === "comic" && <p><Link href="/tiradas">Ver por tirada y qué números faltan</Link></p>}
        </header>
        {sorted.length === 0 && <p>Aún no tienes nada aquí. <Link href={`/escanear?tipo=${type}`}>Escanea el primero</Link>.</p>}
        {sorted.map(([name, items]) => (
          <section key={name} className="stack">
            <h2>{name}</h2>
            <ItemList items={items.sort((a, b) => a.title.localeCompare(b.title, "es", { numeric: true }))} />
          </section>
        ))}
      </main>
      <Dock current="inventario" />
    </>
  );
}
