import { Dock } from "@/components/dock";
import type { KnownSeries } from "@/components/item-form";
import { requireSession } from "@/lib/api";
import { parseBarcode } from "@/lib/barcode";
import { normalizeIssue } from "@/lib/issues";
import { getSeries, listSeries } from "@/lib/repo";
import { isItemType, type Candidate } from "@/lib/types";
import { ScanFlow } from "./scan-flow";

export const metadata = { title: "Escanear" };

type Query = Promise<Record<"tipo" | "codigo" | "serie" | "numero", string | string[] | undefined>>;

export default async function ScanPage({ searchParams }: { searchParams: Query }) {
  await requireSession();
  const { tipo, codigo, serie, numero } = await searchParams;
  const known: KnownSeries[] = (await listSeries()).map(({ series }) => ({ name: series.name, yearBegan: series.year_began, metronId: series.metron_id, gcdId: series.gcd_id }));

  let start: Partial<Candidate> | null = null;
  if (typeof serie === "string" && /^\d{1,15}$/.test(serie)) {
    const found = await getSeries(Number(serie));
    if (found) {
      const { name, year_began, volume, metron_id, gcd_id, publisher } = found.series;
      start = {
        type: "comic", grouping: publisher, issueNumber: typeof numero === "string" ? normalizeIssue(numero) : null,
        series: { name, yearBegan: year_began, volume, metronId: metron_id, gcdId: gcd_id },
      };
    }
  }
  const code = typeof codigo === "string" ? parseBarcode(codigo)?.code ?? null : null;

  return (
    <>
      <main className="page narrow stack">
        <h1>Escanear</h1>
        <ScanFlow known={known} initialType={isItemType(tipo) ? tipo : null} initialCode={code} start={start} />
      </main>
      <Dock current="escanear" />
    </>
  );
}
