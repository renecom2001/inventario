-- Grand Comics Database identifica cómics sin clave. Una serie puede estar en los dos catálogos.
ALTER TABLE series ADD COLUMN gcd_id int UNIQUE;
DROP INDEX series_identity;
CREATE UNIQUE INDEX series_identity ON series (lower(name), coalesce(year_began, 0), coalesce(metron_id, 0), coalesce(gcd_id, 0));

-- Las direcciones de portada de esa fuente vencen, así que se guarda la imagen. `own` distingue la foto de la persona.
ALTER TABLE photos ADD COLUMN own boolean NOT NULL DEFAULT true;
