"use client";

import { useRef, useState, type FormEvent } from "react";
import { CONSOLE_NAMES } from "@/lib/consoles";
import { ITEM_TYPES, TYPE_INFO, type Candidate, type GameOption, type ItemType, type SeriesOption } from "@/lib/types";
import { CopyFields, readCopy } from "./copy-fields";
import { shrinkPhoto, uploadPhoto } from "./photo";
import { PhotoInput } from "./photo-input";
import { messageOf, request } from "./request";

export interface KnownSeries { name: string; yearBegan: number | null; metronId: number | null; gcdId: number | null }
export interface Saved { itemId: number; seriesId: number | null; title: string; photoError?: string }

interface Props {
  start: Partial<Candidate>;
  known: KnownSeries[];
  onSaved: (saved: Saved) => void;
  onCancel: () => void;
}

export function ItemForm({ start, known, onSaved, onCancel }: Props) {
  const [type, setType] = useState<ItemType>(start.type ?? "comic");
  const [title, setTitle] = useState(start.title ?? "");
  const [grouping, setGrouping] = useState(start.grouping ?? "");
  const [games, setGames] = useState<GameOption[] | null>(null);
  const [game, setGame] = useState<GameOption | null>(null);
  const [series, setSeries] = useState({ name: start.series?.name ?? "", yearBegan: start.series?.yearBegan ?? null, volume: start.series?.volume ?? null, metronId: start.series?.metronId ?? null, gcdId: start.series?.gcdId ?? null });
  const [options, setOptions] = useState<SeriesOption[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null);
  // Un solo identificador por formulario: repetir el envío no duplica el ejemplar.
  const [clientId] = useState(() => crypto.randomUUID());
  const alert = useRef<HTMLParagraphElement>(null);
  const info = TYPE_INFO[type];

  const identified = series.metronId !== null || series.gcdId !== null;
  const typed = series.name.trim().toLowerCase();
  const suggestions = typed.length > 1 && !identified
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

  async function searchGames() {
    setBusy(true);
    setError(null);
    setGame(null);
    try {
      setGames((await request<{ games: GameOption[] }>(`/api/juegos/buscar?nombre=${encodeURIComponent(title)}`)).games);
    } catch (caught) {
      showError(caught);
    } finally {
      setBusy(false);
    }
  }

  function pickGame(picked: GameOption) {
    setGame(picked);
    setGames(null);
    setTitle(picked.title);
    if (picked.consoles.length === 1) setGrouping(picked.consoles[0]!);
    else if (!picked.consoles.includes(grouping)) setGrouping("");
  }

  async function pickPhoto(file: File) {
    setError(null);
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ blob, preview: URL.createObjectURL(blob) });
    } catch (caught) {
      showError(caught);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const saved = await request<Omit<Saved, "title">>("/api/articulos", "POST", {
        ...start, ...(type === "videogame" && game ? { year: game.year, source: "wikidata", sourceUrl: game.sourceUrl, imageUrl: null } : {}),
        clientId, type, title, barcode: form.get("barcode"),
        grouping, variant: form.get("variant"),
        series: type === "comic" ? series : null, issueNumber: form.get("issueNumber"),
        copy: readCopy(form),
      });
      // El artículo ya quedó guardado: si la foto falla se avisa, pero no se repite el alta.
      const photoError = photo ? await uploadPhoto(saved.itemId, photo.blob).then(() => undefined, messageOf) : undefined;
      onSaved({ ...saved, photoError, title: type === "comic" ? `${series.name} #${form.get("issueNumber")}` : title });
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
            <input type="radio" name="type" checked={type === option} onChange={() => { setType(option); setGrouping(option === start.type ? (start.grouping ?? "") : ""); }} />
            <span>{TYPE_INFO[option].one}</span>
          </label>
        ))}
      </fieldset>
      {(photo || start.imageUrl) && <img className="cover" src={photo?.preview ?? start.imageUrl!} alt={photo ? "Tu foto" : ""} referrerPolicy="no-referrer" />}
      <PhotoInput text={photo ? "Cambiar foto" : "Ponerle mi foto"} disabled={busy} onPick={pickPhoto} />
      {start.note && <p className="notice">{start.note}</p>}

      {type === "comic" ? (
        <>
          <label>Serie
            <input value={series.name} required maxLength={300} autoComplete="off" placeholder="Batman, Amazing Spider-Man…"
              onChange={(e) => { setSeries({ ...series, name: e.target.value, metronId: null, gcdId: null }); setOptions(null); }} />
          </label>
          {suggestions.length > 0 && (
            <div className="options" aria-label="Series que ya tienes">
              {suggestions.map((s) => (
                <button type="button" key={`${s.name}-${s.yearBegan}-${s.metronId}-${s.gcdId}`} onClick={() => setSeries({ ...s, volume: null })}>
                  {s.name}{s.yearBegan ? ` (${s.yearBegan})` : ""}, ya la tienes
                </button>
              ))}
            </div>
          )}
          {!identified && series.name.trim().length > 1 && (
            <button type="button" onClick={searchSeries} disabled={busy}>Buscar serie en el catálogo</button>
          )}
          {options && (options.length === 0
            ? <p className="muted">El catálogo no tiene una serie con ese nombre. Puedes guardarla como la escribiste.</p>
            : <div className="options">
                {options.map((o) => (
                  <button type="button" key={`${o.metronId}-${o.gcdId}`} onClick={() => { setSeries(o); if (o.publisher) setGrouping(o.publisher); setOptions(null); }}>
                    {o.name}{o.yearBegan ? ` (${o.yearBegan})` : ""}{o.volume ? `, volumen ${o.volume}` : ""}{o.publisher ? `, ${o.publisher}` : ""}, {o.issueCount} {o.issueCount === 1 ? "número" : "números"}
                  </button>
                ))}
              </div>)}
          <div className="grid2">
            <label>Año de inicio
              <input inputMode="numeric" value={series.yearBegan ?? ""} placeholder="2016"
                onChange={(e) => setSeries({ ...series, yearBegan: Number(e.target.value.replace(/\D/g, "")) || null, metronId: null, gcdId: null })} />
            </label>
            <label>Número<input name="issueNumber" defaultValue={start.issueNumber ?? ""} required maxLength={25} autoComplete="off" /></label>
          </div>
        </>
      ) : (
        <label>Nombre<input value={title} onChange={(e) => { setTitle(e.target.value); setGame(null); setGames(null); }} required maxLength={300} autoComplete="off" /></label>
      )}
      {type === "videogame" && !game && title.trim().length > 1 && title !== start.title && (
        <button type="button" onClick={searchGames} disabled={busy}>Buscar juego por nombre</button>
      )}
      {type === "videogame" && games && (games.length === 0
        ? <p className="muted">El catálogo no tiene un juego con ese nombre. Prueba con el nombre en inglés, o guárdalo como lo escribiste.</p>
        : <div className="options" aria-label="Juegos encontrados">
            {games.map((g) => (
              <button type="button" key={g.sourceUrl} onClick={() => pickGame(g)}>
                {g.title}{g.year ? ` (${g.year})` : ""}{g.consoles.length > 0 ? `, ${g.consoles.join(", ")}` : ""}
              </button>
            ))}
          </div>)}
      {type === "videogame" && game && game.consoles.length > 1 && (
        <fieldset className="choices">
          <legend className="field">¿De qué consola es el tuyo?</legend>
          {game.consoles.map((name) => (
            <label key={name}>
              <input type="radio" name="console" checked={grouping === name} onChange={() => setGrouping(name)} />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="grid2">
        <label>{info.grouping}<input name="grouping" value={grouping} onChange={(e) => setGrouping(e.target.value)} list={type === "videogame" ? "consoles" : undefined} placeholder={info.groupingHint} maxLength={120} /></label>
        <datalist id="consoles">{CONSOLE_NAMES.map((name) => <option key={name} value={name} />)}</datalist>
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
