"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ItemForm, type KnownSeries, type Saved } from "@/components/item-form";
import { messageOf, request } from "@/components/request";
import { Scanner } from "@/components/scanner";
import { comicAddon, parseBarcode } from "@/lib/barcode";
import { ITEM_TYPES, TYPE_INFO, type Candidate, type ItemType, type LookupResult } from "@/lib/types";

type Step =
  | { name: "scan" }
  | { name: "looking"; code: string; slow: boolean }
  | { name: "result"; result: LookupResult }
  | { name: "form"; start: Partial<Candidate>; code: string | null; trace?: LookupResult["trace"] };

interface LogEntry { code: string; text: string; href: string | null }

interface Props {
  known: KnownSeries[];
  initialType: ItemType | null;
  initialCode: string | null;
  start: Partial<Candidate> | null;
}

/** Lo que ya se sabe de un código sin identificar, para no escribirlo de nuevo. */
function blankFrom(code: string, type: ItemType | null): Partial<Candidate> {
  const parsed = parseBarcode(code);
  const addon = parsed && comicAddon(parsed);
  const comic = type === "comic" || (type === null && addon);
  return { type: comic ? "comic" : type ?? "videogame", barcode: code, issueNumber: comic && addon ? addon.issue : null };
}

// RetailerAPI tarda de 30 a 60 segundos con un código nuevo y admite 5 consultas por minuto.
const RETRY_MS = 15_000;
const RETRIES = 5;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const lookupPath = (code: string, type: ItemType | null) => `/api/buscar?codigo=${code}${type ? `&tipo=${type}` : ""}`;

export function ScanFlow({ known, initialType, initialCode, start }: Props) {
  const [type, setType] = useState(initialType);
  const [batch, setBatch] = useState(false);
  const [step, setStep] = useState<Step>(start ? { name: "form", start, code: null } : { name: "scan" });
  const [log, setLog] = useState<LogEntry[]>([]);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef(Promise.resolve());
  // Cambia al salir de una búsqueda: una respuesta tardía ya no mueve la pantalla.
  const search = useRef(0);

  const look = useCallback(async (code: string, as: ItemType | null) => {
    const current = ++search.current;
    setStep({ name: "looking", code, slow: false });
    setSaved(null);
    setError(null);
    try {
      let result = await request<LookupResult>(lookupPath(code, as));
      const trace = result.trace;
      for (let i = 0; i < RETRIES && result.status === "searching" && search.current === current; i++) {
        setStep({ name: "looking", code, slow: true });
        await pause(RETRY_MS);
        if (search.current === current) {
          result = await request<LookupResult>(`${lookupPath(code, as)}&otra`);
          trace.splice(-1, 1, ...result.trace);
        }
      }
      if (search.current !== current) return;
      if (result.status === "searching") result = { ...result, message: "Las tiendas tardaron demasiado en responder. Completa los datos: se guardan con su código y la próxima vez la app lo reconoce." };
      const [only] = result.candidates;
      if (result.owned.length === 0 && result.candidates.length === 1 && only) setStep({ name: "form", start: only, code });
      else if (result.owned.length === 0 && result.candidates.length === 0 && blankFrom(code, as).type !== "comic") {
        setStep({ name: "form", start: { ...blankFrom(code, as), note: result.message }, code, trace });
      } else setStep({ name: "result", result });
    } catch (caught) {
      if (search.current !== current) return;
      setError(messageOf(caught));
      setStep({ name: "scan" });
    }
  }, []);

  useEffect(() => {
    if (initialCode) void look(initialCode, initialType);
    return () => { search.current++; };
  }, [initialCode, initialType, look]);

  /** En serie: agrega solo lo que se identificó sin dudas y deja lo demás en pendientes. */
  async function addInBatch(code: string, as: ItemType | null) {
    const note = (text: string, href: string | null = null) =>
      setLog((entries) => [{ code, text, href }, ...entries.filter((e) => e.code !== code)]);
    note("Buscando…");
    try {
      const { owned, candidates, message } = await request<LookupResult>(lookupPath(code, as));
      if (owned[0]) return note(`Ya tenías ${owned[0].title}. No se agregó otro.`, `/articulo/${owned[0].itemId}`);
      const [only] = candidates;
      if (candidates.length === 1 && only?.type && !only.note) {
        const added = await request<{ itemId: number }>("/api/articulos", "POST", {
          ...only, clientId: crypto.randomUUID(), copy: { condition: TYPE_INFO[only.type].conditions[0] },
        });
        return note(`${only.title} agregado`, `/articulo/${added.itemId}`);
      }
      const reason = message ?? (candidates.length > 1 ? "Hay varias ediciones con este código." : only?.note ?? "Falta confirmar los datos.");
      await request("/api/pendientes", "POST", { barcode: code, type: as, reason });
      note("Quedó en pendientes por revisar", "/pendientes");
    } catch (caught) {
      note(`No se guardó. ${messageOf(caught)} Escanéalo de nuevo.`);
    }
  }

  function onCode(code: string) {
    if (batch) queue.current = queue.current.then(() => addInBatch(code, type));
    else void look(code, type);
  }

  function typeCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("code") as HTMLInputElement;
    const parsed = parseBarcode(field.value);
    if (!parsed) {
      const digits = field.value.replace(/\D/g, "").length;
      return setError(digits === 10 || digits === 11
        ? "Faltan dígitos. Escribe también los números pequeños de los extremos: son 12 o 13 en total."
        : "Ese código no es válido. Revisa los dígitos.");
    }
    setError(null);
    field.value = "";
    onCode(parsed.code);
  }

  async function finish(result: Saved, code: string | null) {
    setSaved(result);
    setStep({ name: "scan" });
    window.scrollTo({ top: 0 });
    // Un cómic sin suplemento se guarda sin código, así que el pendiente se quita aquí.
    if (code) await request(`/api/pendientes?codigo=${code}`, "DELETE").catch(() => undefined);
  }

  if (step.name === "form") {
    return (
      <div className="stack">
        <ItemForm start={step.start} known={known} onSaved={(result) => finish(result, step.code)} onCancel={() => setStep({ name: "scan" })} />
        {step.trace && (
          <details>
            <summary>Qué respondió cada fuente</summary>
            <p className="small">Código {step.code}</p>
            <ul className="small">{step.trace.map(({ source, answer }) => <li key={source}>{source}: {answer}</li>)}</ul>
          </details>
        )}
      </div>
    );
  }

  if (step.name === "looking") {
    const { code, slow } = step;
    if (!slow) return <p role="status">Buscando el código {code}…</p>;
    const leave = (next: Step) => { search.current++; setStep(next); };
    return (
      <section className="stack sheet">
        <h2>Buscando en tiendas…</h2>
        <p role="status">Es un código nuevo para la app. Puede tardar hasta un minuto, y los datos se llenan solos.</p>
        <div className="row">
          <button onClick={() => leave({ name: "form", start: blankFrom(code, type), code })}>Escribir los datos</button>
          <button className="quiet" onClick={() => leave({ name: "scan" })}>Escanear otro</button>
        </div>
      </section>
    );
  }

  if (step.name === "result") {
    const { owned, candidates, message, barcode } = step.result;
    return (
      <section className="stack" aria-live="polite">
        {owned.map((match) => (
          <div key={match.itemId} className="sheet stack">
            <h2>Ya tienes {match.title}</h2>
            <p>{match.copies === 1 ? "Hay 1 ejemplar" : `Hay ${match.copies} ejemplares`} en tu inventario.</p>
            <div><Link className="button primary" href={`/articulo/${match.itemId}`}>Ver o agregar otro ejemplar</Link></div>
          </div>
        ))}
        {message && <p className="notice">{message}</p>}
        {candidates.length > 1 && (
          <>
            <h2>¿Cuál es el tuyo?</h2>
            <div className="options">
              {candidates.map((candidate, i) => (
                <button key={i} onClick={() => setStep({ name: "form", start: candidate, code: barcode })}>
                  {[candidate.title, candidate.grouping, candidate.year, candidate.variant].filter(Boolean).join(", ")}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="row">
          {owned.length === 0 && <button className="primary" onClick={() => setStep({ name: "form", start: blankFrom(barcode, type), code: barcode })}>Capturar a mano</button>}
          <button onClick={() => setStep({ name: "scan" })}>Escanear otro</button>
        </div>
      </section>
    );
  }

  return (
    <div className="stack">
      {saved && <p className="notice" role="status"><Link href={saved.seriesId ? `/serie/${saved.seriesId}` : `/articulo/${saved.itemId}`}>{saved.title}</Link> ya está en tu inventario.{saved.photoError && ` La foto no se guardó: ${saved.photoError} Agrégala desde el artículo.`}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <Scanner onCode={onCode} waitAddon={type === null || type === "comic"} />
      <label className="check"><input type="checkbox" checked={batch} onChange={(e) => setBatch(e.target.checked)} />Escanear varios seguidos</label>
      {batch && <p className="muted small">Se agrega lo que se identifique sin dudas, con el primer estado de cada tipo (por ejemplo, "Sin calificar"). Lo demás queda en pendientes.</p>}
      {log.length > 0 && (
        <ul className="items" aria-live="polite">
          {log.map((entry) => <li key={entry.code}><div className="line"><span className="grow">{entry.href ? <Link href={entry.href}>{entry.text}</Link> : entry.text}<br /><span className="muted small">{entry.code}</span></span></div></li>)}
        </ul>
      )}
      <fieldset className="choices">
        <legend className="field">Qué vas a escanear</legend>
        {[null, ...ITEM_TYPES].map((option) => (
          <label key={option ?? "auto"}>
            <input type="radio" name="scan-type" checked={type === option} onChange={() => setType(option)} />
            <span>{option ? TYPE_INFO[option].one : "Detectar"}</span>
          </label>
        ))}
      </fieldset>
      <form className="row" onSubmit={typeCode} style={{ flexWrap: "nowrap", alignItems: "end" }}>
        <label style={{ flex: 1 }}>Escribir el código<input name="code" inputMode="numeric" autoComplete="off" required /></label>
        <button>Buscar</button>
      </form>
      <div><button onClick={() => setStep({ name: "form", start: { type: type ?? "comic" }, code: null })}>Agregar sin código</button></div>
    </div>
  );
}
