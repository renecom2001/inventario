import Link from "next/link";
import { Dock } from "@/components/dock";
import { requireSession } from "@/lib/api";
import { listSeries } from "@/lib/repo";

export const metadata = { title: "Tiradas" };

export default async function RunsPage() {
  await requireSession();
  const series = await listSeries();
  return (
    <>
      <main className="page stack loose">
        <h1>Tiradas de cómics</h1>
        {series.length === 0 && <p>Cuando agregues un cómic, su serie aparecerá aquí con los números que te faltan. <Link href="/escanear?tipo=comic">Escanea un cómic</Link>.</p>}
        {series.length > 0 && (
          <ul className="items">
            {series.map(({ series: s, run }) => (
              <li key={s.id}>
                <Link href={`/serie/${s.id}`}>
                  <span className="grow stack" style={{ gap: ".375rem" }}>
                    <span className="row between">
                      <strong>{s.name}{s.year_began ? ` (${s.year_began})` : ""}</strong>
                      <span>{run.ownedCount} de {run.total}</span>
                    </span>
                    <span className="meter" aria-hidden="true"><span style={{ width: `${run.total ? (run.ownedCount / run.total) * 100 : 0}%` }} /></span>
                    <span className="muted small">{run.missing.length === 0 ? "No te falta ninguno de la lista" : `Te ${run.missing.length === 1 ? "falta" : "faltan"} ${run.missing.slice(0, 12).join(", ")}${run.missing.length > 12 ? ` y ${run.missing.length - 12} más` : ""}`}</span>
                  </span>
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
