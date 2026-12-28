/** De la más específica a la más general: gana la primera que coincide. */
const CONSOLES: [RegExp, string][] = [
  [/switch 2/i, "Nintendo Switch 2"], [/\bswitch\b/i, "Nintendo Switch"], [/\bwii ?u\b/i, "Wii U"], [/\bwii\b/i, "Wii"],
  [/game ?cube/i, "GameCube"], [/nintendo 64|\bn64\b/i, "Nintendo 64"], [/super nintendo|\bsnes\b/i, "Super Nintendo"],
  [/\bnes\b|nintendo entertainment system/i, "NES"], [/\b3ds\b/i, "Nintendo 3DS"], [/nintendo ds|\bds\b/i, "Nintendo DS"], [/game ?boy advance|\bgba\b/i, "Game Boy Advance"],
  [/game ?boy colou?r|\bgbc\b/i, "Game Boy Color"], [/game ?boy/i, "Game Boy"],
  [/playstation 5|\bps5\b/i, "PlayStation 5"], [/playstation 4|\bps4\b/i, "PlayStation 4"], [/playstation 3|\bps3\b/i, "PlayStation 3"],
  [/playstation 2|\bps2\b/i, "PlayStation 2"], [/\bvita\b/i, "PS Vita"], [/\bpsp\b|playstation portable/i, "PSP"], [/playstation|\bps1\b/i, "PlayStation"],
  [/xbox series/i, "Xbox Series"], [/xbox one/i, "Xbox One"], [/xbox 360/i, "Xbox 360"], [/xbox/i, "Xbox"],
];

export const guessConsole = (title: string): string | null => CONSOLES.find(([pattern]) => pattern.test(title))?.[1] ?? null;

export const CONSOLE_NAMES = CONSOLES.map(([, name]) => name);

const FULL_NAME = "(?:nintendo (?:switch 2|switch|64|3ds|ds|gamecube|wii u|wii)|(?:sony )?playstation [2-5]|(?:sony )?playstation|(?:microsoft )?xbox (?:series x ?(?:\\||\\/|and|&)? ?s|series [xs]|one|360))";
const SHORT_NAME = `(?:${FULL_NAME}|ps[1-5]|xbox|switch 2|switch|wii u|wii|gamecube|n64|snes|nes|3ds|ds|psp|(?:ps )?vita|game ?boy(?: advance| colou?r)?|gba|gbc)`;
const TAIL = "(?: (?:video ?)?games?)?";
const PLATFORM_AT_END = new RegExp(`(?:\\s*[([]\\s*(?:for )?${SHORT_NAME}${TAIL}\\s*[)\\]]|\\s*[-–|,:]\\s*(?:for )?${SHORT_NAME}${TAIL}|\\s+for ${SHORT_NAME}${TAIL}|\\s+${FULL_NAME}${TAIL})\\s*$`, "i");

/** Quita la consola que las tiendas ponen al final: "EA Sports FC 27 - PlayStation 5" queda en "EA Sports FC 27". */
export function gameTitle(raw: string): string {
  let title = raw.trim();
  for (let i = 0; i < 3; i++) title = title.replace(PLATFORM_AT_END, "").trim() || title;
  return title;
}
