import Link from "next/link";
import { notFound } from "next/navigation";
import { Dock } from "@/components/dock";
import { requireSession } from "@/lib/api";
import { getItem } from "@/lib/repo";
import { TYPE_INFO } from "@/lib/types";
import { AddCopy, DeleteCopy } from "./copies";

const SOURCES: Record<string, string> = { metron: "Datos de Metron", discogs: "Data provided by Discogs.", productguru: "Data: ProductGuru" };

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const id = Number((await params).id);
  const found = Number.isSafeInteger(id) ? await getItem(id) : null;
  if (!found) notFound();
  const { item, copies } = found;
  const info = TYPE_INFO[item.type];
  const facts: [string, string | number | null][] = [[info.grouping, item.grouping], ["Variante o edición", item.variant], ["Año", item.year], ["Código de barras", item.barcode]];

  return (
    <>
      <main className="page stack loose">
        <header className="stack">
          <Link href={item.series_id ? `/serie/${item.series_id}` : `/tipo/${item.type}`} className="back">{item.series_id ? "Ver la tirada" : `Volver a ${info.many}`}</Link>
          <h1>{item.title}</h1>
          {item.image_url && <img className="cover" src={item.image_url} alt={`Portada de ${item.title}`} referrerPolicy="no-referrer" />}
          <dl className="grid2">
            {facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="muted small">{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {item.source_url && SOURCES[item.source] && <p className="small"><a href={item.source_url} target="_blank" rel="noopener">{SOURCES[item.source]}</a></p>}
        </header>
        <section className="stack">
          <h2>{copies.length === 1 ? "Tienes 1 ejemplar" : `Tienes ${copies.length} ejemplares`}</h2>
          <ul className="items">
            {copies.map((copy) => (
              <li key={copy.id}>
                <div className="line">
                  <div className="grow">
                    <strong>{copy.condition}</strong>
                    {copy.grade !== null && <> <span className="badge">{copy.grader} {copy.grade.toFixed(1)}</span></>}
                    {copy.cert_number && <p className="small">Certificado {copy.cert_number}{copy.label_type ? `, ${copy.label_type}` : ""}</p>}
                    {copy.paid_amount !== null && <p className="small">Pagaste {copy.paid_amount.toLocaleString("es-MX", { style: "currency", currency: copy.paid_currency! })}</p>}
                    {copy.notes && <p className="small">{copy.notes}</p>}
                  </div>
                  <DeleteCopy id={copy.id} last={copies.length === 1} after={item.series_id ? `/serie/${item.series_id}` : `/tipo/${item.type}`} />
                </div>
              </li>
            ))}
          </ul>
          <AddCopy itemId={item.id} type={item.type} />
        </section>
      </main>
      <Dock current="inventario" />
    </>
  );
}
