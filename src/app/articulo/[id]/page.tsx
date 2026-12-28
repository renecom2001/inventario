import Link from "next/link";
import { notFound } from "next/navigation";
import { Dock } from "@/components/dock";
import { CollectionObject } from "@/components/object";
import { requireSession } from "@/lib/api";
import { DIMENSIONS, typeHref, valuesOf } from "@/lib/organize";
import { getItem } from "@/lib/repo";
import { TYPE_INFO } from "@/lib/types";
import { PhotoTools } from "./photo-tools";
import { AddCopy, DeleteCopy } from "./copies";

const SOURCES: Record<string, string> = { gcd: "Datos de Grand Comics Database, CC BY-SA 4.0", metron: "Datos de Metron", discogs: "Data provided by Discogs.", productguru: "Data: ProductGuru", wikidata: "Ficha en Wikidata" };

const COVER_SOURCES = [
  { host: "https://images.igdb.com/", text: "Portada de IGDB", href: "https://www.igdb.com" },
  { host: "https://coverartarchive.org/", text: "Portada de Cover Art Archive", href: "https://coverartarchive.org" },
];

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const id = Number((await params).id);
  const found = Number.isSafeInteger(id) ? await getItem(id) : null;
  if (!found) notFound();
  const { item, copies } = found;
  const info = TYPE_INFO[item.type];
  const coverSource = COVER_SOURCES.find(({ host }) => item.image_url?.startsWith(host));
  const facts: [string, string | number | null][] = [["Variante o edición", item.variant], ["Año", item.year], ["Código de barras", item.barcode]];

  return (
    <>
      <main className="page">
        <Link href={item.series_id ? `/serie/${item.series_id}` : `/tipo/${item.type}`} className="back">{item.series_id ? "Ver la tirada" : `Volver a ${info.many}`}</Link>
        <header className="feature">
          <div className="stage">
            {item.own_photo ? <img className="stage-photo" src={item.image_url!} alt={`Tu foto de ${item.title}`} /> : <CollectionObject item={item} />}
          </div>
          <div className="stack">
          <h1>{item.title}</h1>
          {item.synopsis && (
            <div className="synopsis">
              <p lang={item.synopsis_lang ?? undefined}>{item.synopsis}</p>
              {item.synopsis_url && <p className="small"><a href={item.synopsis_url} target="_blank" rel="noopener">{item.synopsis_url.includes("wikipedia.org/") ? "Texto de Wikipedia, CC BY-SA" : "Texto de IGDB"}</a></p>}
            </div>
          )}
          <dl className="facts">
            {DIMENSIONS[item.type].filter((d) => d.key !== "serie" && d.of(item).length > 0).map((d) => (
              <div key={d.key}><dt className="muted">{d.name}</dt><dd>{valuesOf(d, item).map((value, i) => <span key={value}>{i > 0 && ", "}<Link href={typeHref(item.type, { [d.key]: value })}>{value}</Link></span>)}</dd></div>
            ))}
            {facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="muted">{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <PhotoTools id={item.id} own={item.own_photo} />
          {coverSource && <p className="small"><a href={coverSource.href} target="_blank" rel="noopener">{coverSource.text}</a></p>}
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
