-- Los juegos de disparos son de acción, y "Rompecabezas" es el nombre que se usa en México.
UPDATE items SET genres = (
  SELECT array_agg(genre ORDER BY place) FROM (
    SELECT genre, min(place) AS place
    FROM unnest(array_replace(array_replace(genres, 'Disparos', 'Acción'), 'Puzles', 'Rompecabezas')) WITH ORDINALITY AS g(genre, place)
    GROUP BY genre
  ) names
) WHERE type = 'videogame' AND genres && '{Disparos,Puzles}';
