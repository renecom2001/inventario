-- Datos para organizar la colección. Se completan solos después de guardar, igual que las portadas.
ALTER TABLE items ADD COLUMN genres text[] NOT NULL DEFAULT '{}';
-- Artistas de la portada, solo en cómics.
ALTER TABLE items ADD COLUMN artists text[] NOT NULL DEFAULT '{}';
ALTER TABLE items ADD COLUMN synopsis text;
ALTER TABLE items ADD COLUMN synopsis_lang text CHECK (synopsis_lang IN ('es', 'en'));
ALTER TABLE items ADD COLUMN synopsis_url text;
ALTER TABLE items ADD COLUMN details_retry_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE items ADD COLUMN details_sources text;
