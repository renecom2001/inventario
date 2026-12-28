import Link from "next/link";
import { notFound } from "next/navigation";
import { Dock } from "@/components/dock";
import { CollectionObject, Ghost } from "@/components/object";
import { Spines } from "@/components/spines";
import { requireSession } from "@/lib/api";
import { getSeries, type ItemRow } from "@/lib/repo";
import { SeriesTools } from "./series-tools";

const BASIS = {
  goal: "La lista usa el rango que elegiste.",
  gaps: "Sin catálogo para esta serie, solo se ven los huecos hasta tu número más alto. Elige un rango para completarla.",
};

const VIEWS = [["", "Todos"], ["faltan", "Me faltan"], ["tengo", "Los tengo"]] as const;

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ver?: string | string[] }>;
}

export default async function SeriesPage({ params, searchParams }: Props) {
  await requireSession();
  const id = Number((await params).id);
  const found = Number.isSafeInteger(id) ? await getSeries(id) : null;
  if (!found) notFound();
  const { series, run, items } = found;

  const byNumber = new Map<string, ItemRow[]>();
  for (const item of items) byNumber.set(item.issue_number!, [...(byNumber.get(item.issue_number!) ?? []), item]);

  const { ver } = await searchParams;
  const view = VIEWS.find(([key]) => key === ver)?.[0] ?? "";
  const cells = run.cells.filter(({ owned }) => view === "" || owned === (view === "tengo"));

  return (
    <>
      <main className="page">
        <header className="head">
          <Link href="/tiradas" className="back">Volver a tiradas</Link>
          <h1>{series.name}{series.year_began ? ` (${series.year_began})` : ""}</h1>
          <p className="lead">Tienes {run.ownedCount} de {run.total}. {run.missing.length > 0 && <>Te {run.missing.length === 1 ? "falta" : "faltan"} {run.missing.length}.</>}</p>
          <Spines cells={run.cells} />
        </header>
        <section className="stack">
          <nav className="views" aria-label="Números que se muestran">
            {VIEWS.map(([key, name]) => (
              <Link key={key} href={`/serie/${series.id}${key && `?ver=${key}`}`} scroll={false} aria-current={view === key ? "true" : undefined}>{name}</Link>
            ))}
          </nav>
          {cells.length === 0 && <p>{view === "faltan" ? "No te falta ninguno de esta lista." : "Todavía no tienes números de esta serie."}</p>}
          <ul className="run">
            {cells.map(({ number, owned }) => {
              const own = byNumber.get(number) ?? [];
              const best = own.reduce<ItemRow | null>((top, item) => (top === null || (item.best_grade ?? 0) > (top.best_grade ?? 0) ? item : top), null);
              if (!owned || !best) {
                return (
                  <li key={number}>
                    <Link href={`/escanear?serie=${series.id}&numero=${encodeURIComponent(number)}`} aria-label={`Número ${number}, te falta. Agregarlo`}>
                      <Ghost type="comic">{number}</Ghost>
                    </Link>
                  </li>
                );
              }
              const grade = best.best_grade;
              return (
                <li key={number}>
                  <Link href={own.length === 1 ? `/articulo/${best.id}` : `#n-${number}`} aria-label={`Número ${number}, lo tienes${grade !== null ? `, calificado ${grade.toFixed(1)}` : ""}`}>
                    <CollectionObject item={best} />
                    <span className="run-note">{number}{own.length > 1 && <span className="muted">, {own.length} variantes</span>}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="muted small">{run.basis !== "catalog" ? BASIS[run.basis] : series.gcd_id
            ? <>La lista de números viene de <a href={`https://www.comics.org/series/${series.gcd_id}/`} target="_blank" rel="noopener">Grand Comics Database</a>, CC BY-SA 4.0.</>
            : "La lista de números viene del catálogo de Metron."}</p>
        </section>
        {[...byNumber].filter(([, own]) => own.length > 1).map(([number, own]) => (
          <section key={number} id={`n-${number}`} className="stack">
            <h2>Variantes del número {number}</h2>
            <ul className="items">{own.map((item) => <li key={item.id}><Link href={`/articulo/${item.id}`}>{item.variant || "Portada principal"}</Link></li>)}</ul>
          </section>
        ))}
        <SeriesTools id={series.id} from={series.goal_from} to={series.goal_to} hasSource={series.gcd_id !== null || series.metron_id !== null} />
      </main>
      <Dock current="tiradas" />
    </>
  );
}
