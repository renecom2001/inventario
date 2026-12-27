import Link from "next/link";
import { Dock } from "@/components/dock";
import { requireSession } from "@/lib/api";
import { listPending } from "@/lib/repo";
import { TYPE_INFO } from "@/lib/types";
import { DiscardPending } from "./discard";

export const metadata = { title: "Pendientes" };

export default async function PendingPage() {
  await requireSession();
  const pending = await listPending();
  return (
    <>
      <main className="page">
        <header className="head">
          <Link href="/" className="back">Volver al inventario</Link>
          <h1>Códigos por revisar</h1>
        </header>
        {pending.length === 0 ? <p>No queda ninguno por revisar.</p> : (
          <ul className="items">
            {pending.map((scan) => (
              <li key={scan.barcode}>
                <div className="line">
                  <div className="grow">
                    <strong className="code">{scan.barcode}</strong>{scan.type && `, ${TYPE_INFO[scan.type].one.toLowerCase()}`}
                    <p className="muted small">{scan.reason}</p>
                  </div>
                  <div className="row">
                    <Link className="button" href={`/escanear?codigo=${scan.barcode}${scan.type ? `&tipo=${scan.type}` : ""}`}>Completar</Link>
                    <DiscardPending barcode={scan.barcode} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Dock />
    </>
  );
}
