import type pg from "pg";
import { rows, transaction } from "./db";
import { buildRun, normalizeIssue, type Run } from "./issues";
import type { ItemType, OwnedMatch } from "./types";
import { InputError, type CopyInput, type NewItem } from "./validate";

export interface ItemRow {
  id: number;
  type: ItemType;
  title: string;
  grouping: string | null;
  year: number | null;
  barcode: string | null;
  /** La foto propia si existe; si no, la portada que dio una fuente. */
  image_url: string | null;
  own_photo: boolean;
  source: string;
  source_url: string | null;
  series_id: number | null;
  issue_number: string | null;
  variant: string;
  genres: string[];
  /** Artistas de la portada, en cómics. */
  artists: string[];
  synopsis: string | null;
  synopsis_lang: string | null;
  synopsis_url: string | null;
  series_name: string | null;
  series_year: number | null;
  copies: number;
  best_grade: number | null;
}

export interface CopyRow {
  id: number;
  condition: string;
  grader: string | null;
  grade: number | null;
  cert_number: string | null;
  label_type: string | null;
  paid_amount: number | null;
  paid_currency: string | null;
  notes: string | null;
  created_at: Date;
}

export interface SeriesRow {
  id: number;
  name: string;
  year_began: number | null;
  volume: number | null;
  publisher: string | null;
  metron_id: number | null;
  gcd_id: number | null;
  goal_from: number | null;
  goal_to: number | null;
  catalog_at: Date | null;
}

const ITEM_SELECT = `
  SELECT i.*, count(c.id) AS copies, max(c.grade) AS best_grade,
    s.name AS series_name, s.year_began AS series_year,
    coalesce(p.own, false) AS own_photo,
    coalesce('/api/articulos/' || i.id || '/foto?v=' || floor(extract(epoch FROM p.updated_at) * 1000), i.image_url) AS image_url
  FROM items i JOIN copies c ON c.item_id = i.id LEFT JOIN photos p ON p.item_id = i.id LEFT JOIN series s ON s.id = i.series_id`;
const ITEM_GROUP = "GROUP BY i.id, p.item_id, s.id";

/** Sin acentos ni mayúsculas, para que "accion" encuentre "Acción". */
const folded = (sql: string) => `translate(lower(${sql}), 'áéíóúüñ', 'aeiouun')`;

async function findOrCreateSeries(client: pg.PoolClient, item: NewItem): Promise<number> {
  const series = item.series!;
  if (series.metronId !== null || series.gcdId !== null) {
    const known = await client.query<{ id: number }>("SELECT id FROM series WHERE metron_id = $1 OR gcd_id = $2 ORDER BY id LIMIT 1", [series.metronId, series.gcdId]);
    if (known.rows[0]) return known.rows[0].id;
    // Adopta la serie que se haya capturado a mano, o identificado en el otro catálogo, antes que esta.
    const adopted = await client.query<{ id: number }>(
      `UPDATE series SET metron_id = coalesce($1, metron_id), gcd_id = coalesce($5, gcd_id), volume = coalesce($4, volume), year_began = coalesce($3, year_began)
       WHERE id = (SELECT id FROM series WHERE lower(name) = lower($2)
                   AND ($1::int IS NULL OR metron_id IS NULL) AND ($5::int IS NULL OR gcd_id IS NULL)
                   AND (year_began = $3 OR year_began IS NULL) ORDER BY year_began NULLS LAST LIMIT 1)
       RETURNING id`,
      [series.metronId, series.name, series.yearBegan, series.volume, series.gcdId],
    );
    if (adopted.rows[0]) return adopted.rows[0].id;
  } else {
    const matches = await client.query<{ id: number }>(
      `SELECT id FROM series WHERE lower(name) = lower($1) AND year_began IS NOT DISTINCT FROM $2
       ORDER BY gcd_id NULLS LAST, metron_id NULLS LAST LIMIT 1`,
      [series.name, series.yearBegan],
    );
    if (matches.rows[0]) return matches.rows[0].id;
  }
  const created = await client.query<{ id: number }>(
    `INSERT INTO series (name, year_began, volume, publisher, metron_id, gcd_id) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (lower(name), coalesce(year_began, 0), coalesce(metron_id, 0), coalesce(gcd_id, 0)) DO UPDATE SET name = series.name
     RETURNING id`,
    [series.name, series.yearBegan, series.volume, item.grouping, series.metronId, series.gcdId],
  );
  return created.rows[0]!.id;
}

async function findExistingItem(client: pg.PoolClient, item: NewItem, seriesId: number | null): Promise<number | null> {
  if (item.barcode) {
    const byCode = await client.query<{ id: number }>("SELECT id FROM items WHERE type = $1 AND barcode = $2", [item.type, item.barcode]);
    if (byCode.rows[0]) return byCode.rows[0].id;
  }
  if (seriesId !== null) {
    const byNumber = await client.query<{ id: number; barcode: string | null }>(
      "SELECT id, barcode FROM items WHERE series_id = $1 AND issue_number = $2 AND lower(variant) = lower($3)",
      [seriesId, item.issueNumber, item.variant],
    );
    const found = byNumber.rows[0];
    if (!found) return null;
    if (found.barcode && item.barcode && found.barcode !== item.barcode) {
      throw new InputError("Ya tienes este número con otro código de barras. Escribe el nombre de la variante para distinguirlos.");
    }
    if (item.barcode) await client.query("UPDATE items SET barcode = $1 WHERE id = $2", [item.barcode, found.id]);
    return found.id;
  }
  if (item.barcode) return null;
  // Sin código, dos altas con el mismo nombre y grupo son ejemplares del mismo artículo.
  const byName = await client.query<{ id: number }>(
    `SELECT id FROM items WHERE type = $1 AND barcode IS NULL AND lower(title) = lower($2)
     AND lower(coalesce(grouping, '')) = lower(coalesce($3, '')) AND lower(variant) = lower($4)`,
    [item.type, item.title, item.grouping, item.variant],
  );
  return byName.rows[0]?.id ?? null;
}

const COPY_COLUMNS = "condition, grader, grade, cert_number, label_type, paid_amount, paid_currency, notes";
const copyValues = (copy: CopyInput) => [
  copy.condition, copy.grader, copy.grade, copy.certNumber, copy.labelType, copy.paidAmount, copy.paidCurrency, copy.notes,
];

function translateConflict(error: unknown): never {
  if ((error as { constraint?: string }).constraint === "copies_cert") {
    throw new InputError("Ese número de certificado ya está en tu inventario.");
  }
  throw error;
}

export async function addItem(item: NewItem): Promise<{ itemId: number; seriesId: number | null; duplicate: boolean }> {
  return transaction(async (client) => {
    // Un alta a la vez: es una app de una persona y evita carreras al crear series o artículos.
    await client.query("SELECT pg_advisory_xact_lock(727002)");
    const repeated = await client.query<{ item_id: number; series_id: number | null }>(
      "SELECT c.item_id, i.series_id FROM copies c JOIN items i ON i.id = c.item_id WHERE c.client_id = $1",
      [item.clientId],
    );
    if (repeated.rows[0]) return { itemId: repeated.rows[0].item_id, seriesId: repeated.rows[0].series_id, duplicate: true };

    const seriesId = item.type === "comic" ? await findOrCreateSeries(client, item) : null;
    let itemId = await findExistingItem(client, item, seriesId);
    if (itemId === null) {
      const created = await client.query<{ id: number }>(
        `INSERT INTO items (type, title, grouping, year, barcode, image_url, source, source_url, series_id, issue_number, variant)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [item.type, item.title, item.grouping, item.year, item.barcode, item.imageUrl, item.source, item.sourceUrl, seriesId, item.issueNumber, item.variant],
      );
      itemId = created.rows[0]!.id;
    }
    await client.query(
      `INSERT INTO copies (item_id, client_id, ${COPY_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [itemId, item.clientId, ...copyValues(item.copy)],
    );
    if (item.barcode) await client.query("DELETE FROM pending_scans WHERE barcode = $1", [item.barcode]);
    return { itemId, seriesId, duplicate: false };
  }).catch(translateConflict);
}

export async function addCopy(itemId: number, clientId: string, copy: CopyInput): Promise<void> {
  await rows(
    `INSERT INTO copies (item_id, client_id, ${COPY_COLUMNS})
     SELECT id, $2, $3, $4, $5, $6, $7, $8, $9, $10 FROM items WHERE id = $1 ON CONFLICT (client_id) DO NOTHING`,
    [itemId, clientId, ...copyValues(copy)],
  ).catch(translateConflict);
}

/** Al borrar el último ejemplar se borra el artículo, así su número vuelve a faltar. */
export async function deleteCopy(copyId: number): Promise<{ itemId: number; itemDeleted: boolean } | null> {
  return transaction(async (client) => {
    const deleted = await client.query<{ item_id: number }>("DELETE FROM copies WHERE id = $1 RETURNING item_id", [copyId]);
    const itemId = deleted.rows[0]?.item_id;
    if (itemId === undefined) return null;
    const removed = await client.query("DELETE FROM items WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM copies WHERE item_id = $1)", [itemId]);
    return { itemId, itemDeleted: removed.rowCount === 1 };
  });
}

export const findOwned = (barcode: string) =>
  rows<OwnedMatch>(
    `SELECT i.id AS "itemId", i.type, i.title, i.grouping, count(c.id) AS copies
     FROM items i JOIN copies c ON c.item_id = i.id WHERE i.barcode = $1 GROUP BY i.id`,
    [barcode],
  );

export async function listItems(filter: { type?: ItemType; query?: string; limit?: number }): Promise<ItemRow[]> {
  // Cada palabra puede estar en un dato distinto: "dc artgerm batman" es editorial, artista y serie.
  const words = (filter.query ?? "").split(/\s+/).filter(Boolean).map((word) => `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  return rows<ItemRow>(
    `${ITEM_SELECT}
     WHERE ($1::text IS NULL OR i.type = $1)
       AND NOT EXISTS (
         SELECT 1 FROM unnest($2::text[]) word
         WHERE ${folded("concat_ws(' ', i.title, i.grouping, i.variant, i.year, i.barcode, array_to_string(i.genres, ' '), array_to_string(i.artists, ' '))")} NOT LIKE ${folded("word")}
           AND NOT EXISTS (SELECT 1 FROM copies WHERE item_id = i.id AND cert_number LIKE word))
     ${ITEM_GROUP} ORDER BY max(c.created_at) DESC, i.id DESC LIMIT $3`,
    [filter.type ?? null, words, filter.limit ?? 500],
  );
}

export async function getItem(id: number): Promise<{ item: ItemRow; copies: CopyRow[] } | null> {
  const [item] = await rows<ItemRow>(`${ITEM_SELECT} WHERE i.id = $1 ${ITEM_GROUP}`, [id]);
  if (!item) return null;
  return { item, copies: await rows<CopyRow>("SELECT * FROM copies WHERE item_id = $1 ORDER BY created_at, id", [id]) };
}

export interface SeriesWithRun {
  series: SeriesRow;
  run: Run;
}

function runFor(series: SeriesRow, catalog: string[], owned: string[]): Run {
  return buildRun({ catalog, owned, goalFrom: series.goal_from, goalTo: series.goal_to });
}

export async function listSeries(): Promise<SeriesWithRun[]> {
  const result = await rows<SeriesRow & { catalog: string[]; owned: string[] }>(
    `SELECT s.*,
       ARRAY(SELECT number FROM series_issues WHERE series_id = s.id) AS catalog,
       ARRAY(SELECT DISTINCT issue_number FROM items WHERE series_id = s.id) AS owned
     FROM series s WHERE goal_to IS NOT NULL OR EXISTS (SELECT 1 FROM items WHERE series_id = s.id)
     ORDER BY lower(s.name), s.year_began`,
  );
  return result.map((row) => ({ series: row, run: runFor(row, row.catalog, row.owned) }));
}

export async function getSeries(id: number): Promise<(SeriesWithRun & { items: ItemRow[] }) | null> {
  const [series] = await rows<SeriesRow>("SELECT * FROM series WHERE id = $1", [id]);
  if (!series) return null;
  const catalog = await rows<{ number: string }>("SELECT number FROM series_issues WHERE series_id = $1", [id]);
  const items = await rows<ItemRow>(`${ITEM_SELECT} WHERE i.series_id = $1 ${ITEM_GROUP} ORDER BY i.id`, [id]);
  return { series, items, run: runFor(series, catalog.map((c) => c.number), items.map((i) => i.issue_number!)) };
}

export async function setGoal(id: number, from: number | null, to: number | null): Promise<boolean> {
  const updated = await rows("UPDATE series SET goal_from = $2, goal_to = $3 WHERE id = $1 RETURNING id", [id, from, to]);
  return updated.length === 1;
}

export async function saveCatalog(seriesId: number, issues: { number: string; coverDate: string | null }[]): Promise<void> {
  const unique = new Map(issues.map((issue) => [normalizeIssue(issue.number), issue.coverDate]));
  unique.delete("");
  if (unique.size === 0) return;
  await transaction(async (client) => {
    await client.query("DELETE FROM series_issues WHERE series_id = $1", [seriesId]);
    await client.query(
      "INSERT INTO series_issues (series_id, number, cover_date) SELECT $1, * FROM unnest($2::text[], $3::date[])",
      [seriesId, [...unique.keys()], [...unique.values()]],
    );
    await client.query("UPDATE series SET catalog_at = now() WHERE id = $1", [seriesId]);
  });
}

export interface PendingRow {
  barcode: string;
  type: ItemType | null;
  reason: string;
  created_at: Date;
}

export const listPending = () => rows<PendingRow>("SELECT * FROM pending_scans ORDER BY created_at");

export async function savePending(barcode: string, type: ItemType | null, reason: string): Promise<void> {
  await rows(
    `INSERT INTO pending_scans (barcode, type, reason) VALUES ($1, $2, $3)
     ON CONFLICT (barcode) DO UPDATE SET type = excluded.type, reason = excluded.reason`,
    [barcode, type, reason],
  );
}

export async function deletePending(barcode: string): Promise<void> {
  await rows("DELETE FROM pending_scans WHERE barcode = $1", [barcode]);
}
