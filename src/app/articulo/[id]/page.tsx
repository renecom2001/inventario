import Link from "next/link";
import { notFound } from "next/navigation";
import { Dock } from "@/components/dock";
import { CollectionObject } from "@/components/object";
import { requireSession } from "@/lib/api";
import { getItem } from "@/lib/repo";
import { TYPE_INFO } from "@/lib/types";
import { AddCopy, DeleteCopy } from "./copies";

const SOURCES: Record<string, string> = { metron: "Datos de Metron", discogs: "Data provided by Discogs.", productguru: "Data: ProductGuru", wikidata: "Ficha en Wikidata" };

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
      <main className="page">
        <Link href={item.series_id ? `/serie/${item.series_id}` : `/tipo/${item.type}`} className="back">{item.series_id ? "Ver la tirada" : `Volver a ${info.many}`}</Link>
        <header className="feature">
          <div className="stage"><CollectionObject item={item} /></div>
          <div className="stack">
          <h1>{item.title}</h1>
          <dl className="facts">
            {facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="muted">{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {item.source_url && SOURCES[item.source] && <p className="small"><a href={item.source_url} target="_blank" rel="noopener">{SOURCES[item.source]}</a></p>}
          </div>
        </header>
        <section className="stack">
          <h2>{copies.length === 1 ? "Tienes 1 ejemplar" : `Tienes ${copies.length} ejemplares`}</h2>
          <ul className="copies">
            {copies.map((copy) => (
              <li key={copy.id}>
                <div className="line">
                  <div className="grow">
                    {copy.grade !== null
                      ? <strong className="grade"><b>{copy.grade.toFixed(1)}</b> {copy.grader}</strong>
                      : <strong>{copy.condition}</strong>}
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
