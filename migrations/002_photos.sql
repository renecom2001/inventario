-- La foto que toma la persona. Vive aparte para no cargarla al listar artículos.
CREATE TABLE photos (
  item_id    bigint PRIMARY KEY REFERENCES items ON DELETE CASCADE,
  jpeg       bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Búsqueda de portadas: cuándo volver a intentar y qué fuentes había en el último intento.
ALTER TABLE items ADD COLUMN cover_retry_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE items ADD COLUMN cover_sources text;
