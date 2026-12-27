"use client";

import { useRef, useState, type FormEvent } from "react";
import type { SeriesOption } from "@/lib/lookup/metron";
import { ITEM_TYPES, TYPE_INFO, type Candidate, type ItemType } from "@/lib/types";
import { CopyFields, readCopy } from "./copy-fields";
import { messageOf, request } from "./request";

export interface KnownSeries { name: string; yearBegan: number | null; metronId: number | null }
export interface Saved { itemId: number; seriesId: number | null; title: string }

interface Props {
  start: Partial<Candidate>;
  known: KnownSeries[];
  onSaved: (saved: Saved) => void;
  onCancel: () => void;
}

export function ItemForm({ start, known, onSaved, onCancel }: Props) {
  const [type, setType] = useState<ItemType>(start.type ?? "comic");
  const [title, setTitle] = useState(start.title ?? "");
  const [series, setSeries] = useState({ name: start.series?.name ?? "", yearBegan: start.series?.yearBegan ?? null, volume: start.series?.volume ?? null, metronId: start.series?.metronId ?? null });
  const [options, setOptions] = useState<SeriesOption[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Un solo identificador por formulario: repetir el envío no duplica el ejemplar.
  const [clientId] = useState(() => crypto.randomUUID());
  const alert = useRef<HTMLParagraphElement>(null);
  const info = TYPE_INFO[type];

  const typed = series.name.trim().toLowerCase();
  const suggestions = typed.length > 1 && series.metronId === null
    ? known.filter((s) => s.name.toLowerCase().includes(typed) && !(s.name.toLowerCase() === typed && s.yearBegan === series.yearBegan)).slice(0, 4)
    : [];

  function showError(caught: unknown) {
    setError(messageOf(caught));
    requestAnimationFrame(() => alert.current?.scrollIntoView({ block: "center" }));
  }

  async function searchSeries() {
    setBusy(true);
    setError(null);
    try {
      setOptions((await request<{ series: SeriesOption[] }>(`/api/series/buscar?nombre=${encodeURIComponent(series.name)}`)).series);
    } catch (caught) {
      showError(caught);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const saved = await request<Omit<Saved, "title">>("/api/articulos", "POST", {
        ...start, clientId, type, title, barcode: form.get("barcode"),
        grouping: form.get("grouping"), variant: form.get("variant"),
        series: type === "comic" ? series : null, issueNumber: form.get("issueNumber"),
        copy: readCopy(form),
      });
      onSaved({ ...saved, title: type === "comic" ? `${series.name} #${form.get("issueNumber")}` : title });
    } catch (caught) {
      showError(caught);
      setBusy(false);
    }
  }

  return (
    <form className="stack sheet" onSubmit={submit}>
      <fieldset className="choices">
        <legend className="field">Tipo</legend>
        {ITEM_TYPES.map((option) => (
          <label key={option}>
            <input type="radio" name="type" checked={type === option} onChange={() => setType(option)} />
            <span>{TYPE_INFO[option].one}</span>
          </label>
        ))}
      </fieldset>
      {start.imageUrl && <img className="cover" src={start.imageUrl} alt="" referrerPolicy="no-referrer" />}
      {start.note && <p className="notice">{start.note}</p>}

      {type === "comic" ? (
        <>
          <label>Serie
            <input value={series.name} required maxLength={300} autoComplete="off" placeholder="Batman, Amazing Spider-Man…"
              onChange={(e) => { setSeries({ ...series, name: e.target.value, metronId: null }); setOptions(null); }} />
          </label>
          {suggestions.length > 0 && (
            <div className="options" aria-label="Series que ya tienes">
              {suggestions.map((s) => (
                <button type="button" key={`${s.name}-${s.yearBegan}-${s.metronId}`} onClick={() => setSeries({ ...s, volume: null })}>
                  {s.name}{s.yearBegan ? ` (${s.yearBegan})` : ""}, ya la tienes
                </button>
              ))}
            </div>
          )}
          {series.metronId === null && series.name.trim().length > 1 && (
            <button type="button" onClick={searchSeries} disabled={busy}>Buscar serie en el catálogo</button>
          )}
          {options && (options.length === 0
            ? <p className="muted">El catálogo no tiene una serie con ese nombre. Puedes guardarla como la escribiste.</p>
            : <div className="options">
                {options.map((o) => (
                  <button type="button" key={o.metronId} onClick={() => { setSeries(o); setOptions(null); }}>
                    {o.name} ({o.yearBegan}), volumen {o.volume}, {o.issueCount} números
                  </button>
                ))}
              </div>)}
          <div className="grid2">
            <label>Año de inicio
              <input inputMode="numeric" value={series.yearBegan ?? ""} placeholder="2016"
                onChange={(e) => setSeries({ ...series, yearBegan: Number(e.target.value.replace(/\D/g, "")) || null, metronId: null })} />
            </label>
            <label>Número<input name="issueNumber" defaultValue={start.issueNumber ?? ""} required maxLength={25} autoComplete="off" /></label>
          </div>
        </>
      ) : (
        <label>Nombre<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={300} /></label>
      )}

      <div className="grid2">
        <label>{info.grouping}<input name="grouping" key={type} defaultValue={type === start.type || !start.type ? (start.grouping ?? "") : ""} placeholder={info.groupingHint} maxLength={120} /></label>
        <label>Variante o edición<input name="variant" defaultValue={start.variant ?? ""} maxLength={120} /></label>
      </div>
      <label>Código de barras<input name="barcode" inputMode="numeric" defaultValue={start.barcode ?? ""} /></label>
      <CopyFields key={type} type={type} />

      {error && <p ref={alert} className="notice error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy}>{busy ? "Agregando…" : "Agregar al inventario"}</button>
        <button type="button" className="quiet" onClick={onCancel}>Cancelar</button>
      </div>
      {start.source === "discogs" && start.sourceUrl && (
        <p className="small muted"><a href={start.sourceUrl} target="_blank" rel="noopener">Data provided by Discogs.</a></p>
      )}
    </form>
  );
}
