/** Compara nombres sin acentos, signos ni la edición, que no cambia de qué juego se trata. */
export const plain = (name: string) =>
  name.normalize("NFD").replace(/\p{M}|[™®©]/gu, "").toLowerCase()
    .replace(/[\s:–-]+(?:standard|launch|deluxe|day one|greatest hits|complete|limited|special|collector'?s)(?: edition)?$/, "")
    .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
