CREATE TABLE series (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         text NOT NULL CHECK (name <> ''),
  year_began   int,
  volume       int,
  publisher    text,
  metron_id    int UNIQUE,
  goal_from    int CHECK (goal_from >= 0),
  goal_to      int CHECK (goal_to >= goal_from),
  catalog_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
-- Dos series pueden llamarse igual y empezar el mismo año solo si Metron las distingue.
CREATE UNIQUE INDEX series_identity ON series (lower(name), coalesce(year_began, 0), coalesce(metron_id, 0));

CREATE TABLE series_issues (
  series_id  bigint NOT NULL REFERENCES series ON DELETE CASCADE,
  number     text NOT NULL,
  cover_date date,
  PRIMARY KEY (series_id, number)
);

CREATE TABLE items (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type         text NOT NULL CHECK (type IN ('comic', 'videogame', 'lego', 'collectible', 'vinyl', 'bluray')),
  title        text NOT NULL CHECK (title <> ''),
  -- Consola, tema, línea, artista o formato, según el tipo.
  grouping     text,
  year         int,
  barcode      text,
  image_url    text,
  source       text NOT NULL DEFAULT 'manual',
  source_url   text,
  series_id    bigint REFERENCES series,
  issue_number text,
  variant      text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((type = 'comic') = (series_id IS NOT NULL)),
  CHECK ((series_id IS NULL) = (issue_number IS NULL))
);
CREATE UNIQUE INDEX items_barcode ON items (type, barcode) WHERE barcode IS NOT NULL;
CREATE UNIQUE INDEX items_comic ON items (series_id, issue_number, lower(variant)) WHERE series_id IS NOT NULL;
CREATE INDEX items_type ON items (type, created_at DESC);

CREATE TABLE copies (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id        bigint NOT NULL REFERENCES items ON DELETE CASCADE,
  -- Lo genera el celular: evita duplicados si se toca "Agregar" dos veces.
  client_id      uuid NOT NULL UNIQUE,
  condition      text NOT NULL,
  grader         text,
  grade          numeric(3, 1) CHECK (grade BETWEEN 0.5 AND 10),
  cert_number    text,
  label_type     text,
  paid_amount    numeric(10, 2) CHECK (paid_amount >= 0),
  paid_currency  text CHECK (paid_currency IN ('MXN', 'USD')),
  notes          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK ((paid_amount IS NULL) = (paid_currency IS NULL))
);
CREATE INDEX copies_item ON copies (item_id);
CREATE UNIQUE INDEX copies_cert ON copies (grader, cert_number) WHERE cert_number IS NOT NULL;

CREATE TABLE pending_scans (
  barcode    text PRIMARY KEY,
  type       text,
  reason     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
