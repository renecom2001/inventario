import Link from "next/link";
import { Dock } from "@/components/dock";
import { Spines } from "@/components/spines";
import { requireSession } from "@/lib/api";
import { listSeries } from "@/lib/repo";

export const metadata = { title: "Tiradas" };

export default async function RunsPage() {
  await requireSession();
  const series = await listSeries();
  return (
    <>
      <main className="page">
        <header className="head">
          <h1>Tiradas de cómics</h1>
          {series.length === 0
            ? <p className="lead">Cuando agregues un cómic, su serie aparecerá aquí con los números que te faltan. <Link href="/escanear?tipo=comic">Escanea un cómic</Link>.</p>
            : <p className="lead">Cada lomo es un número que tienes y cada hueco, uno que te falta.</p>}
        </header>
        {series.length > 0 && (
          <ul className="runs">
            {series.map(({ series: s, run }) => (
              <li key={s.id}>
                <Link href={`/serie/${s.id}`}>
                  <span className="runs-head">
                    <strong>{s.name}{s.year_began ? ` (${s.year_began})` : ""}</strong>
                    <span>{run.ownedCount} de {run.total}</span>
                  </span>
                  <Spines cells={run.cells} />
                  <span className="muted small">{run.missing.length === 0 ? "No te falta ninguno de la lista" : `Te ${run.missing.length === 1 ? "falta" : "faltan"} ${run.missing.slice(0, 12).join(", ")}${run.missing.length > 12 ? ` y ${run.missing.length - 12} más` : ""}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Dock current="tiradas" />
    </>
  );
}
