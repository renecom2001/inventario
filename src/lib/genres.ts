/** Las fuentes dan cientos de géneros en inglés. Se reducen a unos pocos en español para que sirvan de separadores. */
type Rules = [RegExp, string][];

// De lo que más distingue a lo más general: se guardan los dos primeros que apliquen.
const WORK_RULES: Rules = [
  [/horror/i, "Terror"], [/sport|football|soccer|basketball|baseball|golf|tennis|wrestling|skateboard/i, "Deportes"], [/racing|driving/i, "Carreras"],
  [/fighting|beat ['’]?em up|brawler/i, "Peleas"], [/role[- ]playing|\brpg\b/i, "Rol"], [/shoot/i, "Acción"], [/platform/i, "Plataformas"],
  [/strategy|tactic|tower defen[sc]e|\bmoba\b/i, "Estrategia"], [/puzzle/i, "Rompecabezas"], [/music|rhythm|dance/i, "Música"], [/party/i, "Fiesta"],
  [/card|board game|quiz|trivia/i, "Mesa y cartas"], [/visual novel/i, "Novela visual"], [/simulat/i, "Simulación"], [/adventure|point-and-click|metroidvania/i, "Aventura"],
  [/action|hack and slash|stealth|survival(?! horror)/i, "Acción"], [/arcade|pinball/i, "Arcade"],
];
const FILM_RULES: Rules = [
  [/horror|slasher/i, "Terror"], [/animat|anime/i, "Animación"], [/superhero/i, "Superhéroes"], [/science fiction/i, "Ciencia ficción"], [/fantasy/i, "Fantasía"],
  [/documentary/i, "Documental"], [/musical/i, "Musical"], [/western/i, "Western"], [/\bwar\b/i, "Guerra"], [/thriller|suspense/i, "Suspenso"], [/crime|gangster|heist/i, "Crimen"],
  [/comedy/i, "Comedia"], [/romance|romantic/i, "Romance"], [/adventure/i, "Aventura"], [/action|martial arts/i, "Acción"], [/drama/i, "Drama"],
];
const MUSIC_RULES: Rules = [
  [/soundtrack|\bscore\b|video game music/i, "Banda sonora"], [/metal|grindcore|djent/i, "Metal"], [/punk|hardcore|\bemo\b/i, "Punk"], [/hip[- ]hop|\brap\b|trap/i, "Hip hop"],
  [/jazz|bebop|swing/i, "Jazz"], [/reggae|\bska\b|\bdub\b|dancehall/i, "Reggae y ska"], [/latin|salsa|cumbia|mariachi|ranchera|bolero|bossa|tango|samba|mpb|norte[ñn]o/i, "Latina"],
  [/soul|funk|r&b|rhythm and blues|disco|motown/i, "Soul, funk y R&B"], [/\bblues\b/i, "Blues"], [/electro|techno|house|trance|ambient|synth|drum and bass|dubstep|idm|downtempo|trip hop/i, "Electrónica"],
  [/country|americana|bluegrass/i, "Country"], [/classical|baroque|opera|orchestral|romantic era/i, "Clásica"], [/rock|grunge|shoegaze|new wave|britpop/i, "Rock"], [/folk|singer-songwriter/i, "Folk"], [/pop/i, "Pop"],
];

const rank = (rules: Rules, names: string[]) => [...new Set(rules.filter(([pattern]) => names.some((name) => pattern.test(name))).map(([, genre]) => genre))];

export function gameGenres(names: string[]): string[] {
  const found = rank(WORK_RULES, names);
  // "Sports simulation" y "racing simulation" son deportes y carreras, no simuladores.
  return found.filter((genre) => genre !== "Simulación" || !found.some((g) => g === "Deportes" || g === "Carreras")).slice(0, 2);
}
export const filmGenres = (names: string[]) => rank(FILM_RULES, names).slice(0, 2);

/** Los géneros de un disco vienen del más votado al menos votado: manda el primero que se reconoce. */
export function musicGenres(names: string[]): string[] {
  return [...new Set(names.flatMap((name) => rank(MUSIC_RULES, [name]).slice(0, 1)))].slice(0, 2);
}

/** Las primeras frases completas que quepan; si la primera no cabe, se corta en una palabra. */
export function shorten(text: string, max = 320): string {
  const clean = text.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();
  let result = "";
  for (const sentence of clean.split(/(?<=\p{L}{3}[.!?…]["»”]?)\s+(?=[\p{Lu}¿¡"«“])/u)) {
    if ((result + sentence).length > max) break;
    result += `${result && " "}${sentence}`;
  }
  return result || (clean.length > max ? `${clean.slice(0, max).replace(/[\s,;:.]+\S*$/, "")}…` : clean);
}
