"use client";

import { useState } from "react";
import { TYPE_INFO, type ItemType } from "@/lib/types";
import { Scanner } from "./scanner";

const GRADERS: Partial<Record<ItemType, string[]>> = { comic: ["CGC", "CBCS", "PSA"], videogame: ["WATA", "CGC", "VGA"] };

/** Datos de un ejemplar. Los lee `readCopy` desde el formulario. */
export function CopyFields({ type }: { type: ItemType }) {
  const { conditions } = TYPE_INFO[type];
  const [condition, setCondition] = useState(conditions[0]!);
  const [cert, setCert] = useState("");
  const [scanning, setScanning] = useState(false);

  return (
    <>
      <fieldset className="choices">
        <legend className="field">Estado</legend>
        {conditions.map((option) => (
          <label key={option}>
            <input type="radio" name="condition" value={option} checked={condition === option} onChange={() => setCondition(option)} />
            <span>{option}</span>
          </label>
        ))}
      </fieldset>
      {condition === "Calificado" && (
        <>
          <div className="grid2">
            <label>Empresa<select name="grader">{GRADERS[type]?.map((g) => <option key={g}>{g}</option>)}</select></label>
            <label>Calificación<input name="grade" inputMode="decimal" placeholder="9.8" required /></label>
            {type === "comic" && (
              <label>Etiqueta<select name="labelType"><option>Universal</option><option>Signature Series</option><option>Qualified</option><option>Restored</option><option>Conserved</option></select></label>
            )}
          </div>
          <label>Número de certificado<input name="certNumber" value={cert} onChange={(e) => setCert(e.target.value)} autoComplete="off" /></label>
          {scanning
            ? <Scanner label onCode={(code) => { setCert(code.slice(0, 40)); setScanning(false); }} />
            : <button type="button" onClick={() => setScanning(true)}>Escanear la etiqueta</button>}
          <p className="muted small">Compara el número leído con el impreso en la etiqueta.</p>
        </>
      )}
      <details>
        <summary>Precio pagado y notas</summary>
        <div className="stack" style={{ marginTop: ".75rem" }}>
          <div className="grid2">
            <label>Precio pagado<input name="paidAmount" inputMode="decimal" /></label>
            <label>Moneda<select name="paidCurrency"><option value="MXN">Pesos</option><option value="USD">Dólares</option></select></label>
          </div>
          <label>Notas<textarea name="notes" rows={2} maxLength={2000} /></label>
        </div>
      </details>
    </>
  );
}

export function readCopy(form: FormData) {
  return Object.fromEntries(["condition", "grader", "grade", "certNumber", "labelType", "paidAmount", "paidCurrency", "notes"].map((key) => [key, form.get(key)]));
}
