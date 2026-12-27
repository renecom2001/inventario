import Link from "next/link";
import { notFound } from "next/navigation";
import { Dock } from "@/components/dock";
import { requireSession } from "@/lib/api";
import { getSeries, type ItemRow } from "@/lib/repo";
import { SeriesTools } from "./series-tools";

const BASIS = {
  catalog: "La lista de números viene del catálogo de Metron.",
  goal: "La lista usa el rango que elegiste.",
  gaps: "Sin catálogo para esta serie, solo se ven los huecos hasta tu número más alto. Elige un rango para completarla.",
};

export default async function SeriesPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const id = Number((await params).id);
  const found = Number.isSafeInteger(id) ? await getSeries(id) : null;
  if (!found) notFound();
  const { series, run, items } = found;

  const byNumber = new Map<string, ItemRow[]>();
  for (const item of items) byNumber.set(item.issue_number!, [...(byNumber.get(item.issue_number!) ?? []), item]);

  return (
    <>
      <main className="page stack loose">
        <header>
          <Link href="/tiradas" className="back">Volver a tiradas</Link>
          <h1>{series.name}{series.year_began ? ` (${series.year_began})` : ""}</h1>
          <p>Tienes {run.ownedCount} de {run.total}. {run.missing.length > 0 && <>Te {run.missing.length === 1 ? "falta" : "faltan"} {run.missing.length}.</>}</p>
        </header>
        <section className="stack">
          <div className="legend small">
            <span><i style={{ background: "var(--cyan)" }} />Lo tienes</span>
            <span><i style={{ background: "var(--yellow)" }} />Calificado</span>
            <span><i style={{ border: "2px dashed var(--magenta)" }} />Te falta</span>
          </div>
          <div className="run">
            {run.cells.map(({ number, owned }) => {
              const own = byNumber.get(number) ?? [];
              const grade = Math.max(0, ...own.map((item) => item.best_grade ?? 0));
              if (!owned) {
                return <Link key={number} className="need" href={`/escanear?serie=${series.id}&numero=${encodeURIComponent(number)}`} aria-label={`Número ${number}, te falta. Agregarlo`}>{number}</Link>;
              }
              return (
                <Link key={number} className={grade ? "graded" : "have"} href={own.length === 1 ? `/articulo/${own[0]!.id}` : `#n-${number}`} aria-label={`Número ${number}, lo tienes${grade ? `, calificado ${grade.toFixed(1)}` : ""}`}>
                  {number}
                  {grade > 0 && <small>{grade.toFixed(1)}</small>}
                  {own.length > 1 && <small>{own.length} var.</small>}
                </Link>
              );
            })}
          </div>
          <p className="muted small">{BASIS[run.basis]}</p>
        </section>
        {[...byNumber].filter(([, own]) => own.length > 1).map(([number, own]) => (
          <section key={number} id={`n-${number}`} className="stack">
            <h2>Variantes del número {number}</h2>
            <ul className="items">{own.map((item) => <li key={item.id}><Link href={`/articulo/${item.id}`}>{item.variant || "Portada principal"}</Link></li>)}</ul>
          </section>
        ))}
        <SeriesTools id={series.id} from={series.goal_from} to={series.goal_to} hasSource={series.metron_id !== null} />
      </main>
      <Dock current="tiradas" />
    </>
  );
}
