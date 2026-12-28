import { expect, it } from "vitest";
import { filmGenres, gameGenres, musicGenres, shorten } from "../src/lib/genres";
import { filmTitle } from "../src/lib/lookup/details";
import { applyChosen, artistName, DIMENSIONS, groupBy, typeHref } from "../src/lib/organize";
import type { ItemRow } from "../src/lib/repo";

const item = (data: Partial<ItemRow>) => ({ genres: [], artists: [], grouping: null, series_name: null, series_year: null, copies: 1, ...data }) as ItemRow;

it("reduce los géneros de las fuentes a separadores en español", () => {
  expect(gameGenres(["survival horror", "third-person shooter"])).toEqual(["Terror", "Acción"]);
  expect(gameGenres(["Adventure", "Shooter", "Action", "Horror"])).toEqual(["Terror", "Acción"]);
  expect(gameGenres(["association football video game", "sports simulation video game"])).toEqual(["Deportes"]);
  expect(gameGenres(["action-adventure game"])).toEqual(["Aventura", "Acción"]);
  expect(gameGenres(["Role-playing (RPG)", "Hack and slash/Beat 'em up"])).toEqual(["Peleas", "Rol"]);
  expect(gameGenres(["first-person shooter", "action game"])).toEqual(["Acción"]);
  expect(gameGenres(["algo raro"])).toEqual([]);
  expect(filmGenres(["superhero film", "action film", "drama film"])).toEqual(["Superhéroes", "Acción"]);
  expect(musicGenres(["alternative rock", "electronic", "rock", "house"])).toEqual(["Rock", "Electrónica"]);
});

it("recorta la sinopsis en una frase completa", () => {
  expect(shorten("Leon llega al pueblo.[1] Busca a la hija del presidente. X" + "x".repeat(400))).toBe("Leon llega al pueblo. Busca a la hija del presidente.");
  expect(shorten("palabra ".repeat(100))).toMatch(/^palabra .*palabra…$/);
  expect(shorten("")).toBe("");
});

it("limpia el nombre de una película", () => {
  expect(filmTitle("The Batman (4K Ultra HD + Blu-ray + Digital)")).toBe("The Batman");
  expect(filmTitle("Dune: Part Two - 4K Ultra HD")).toBe("Dune: Part Two");
  expect(filmTitle("Blade Runner 2049")).toBe("Blade Runner 2049");
});

it("va de DC a Artgerm y de ahí a Batman", () => {
  const comics = [
    item({ grouping: "DC Comics", artists: ["Artgerm"], series_name: "Batman", series_year: 2016, copies: 2 }),
    item({ grouping: "DC", artists: ["Artgerm", "Jim Lee"], series_name: "Supergirl" }),
    item({ grouping: "Marvel", artists: ["Artgerm"], series_name: "Thor" }),
    item({ series_name: "Saga" }),
  ];
  const [publisher, artist, series] = DIMENSIONS.comic;
  expect(groupBy(comics, publisher!).map(({ name, count }) => [name, count])).toEqual([["DC", 3], ["Marvel", 1], ["Sin editorial", 1]]);
  const dc = applyChosen(comics, DIMENSIONS.comic, { editorial: "DC" });
  expect(groupBy(dc, artist!).map(({ name }) => name)).toEqual(["Artgerm", "Jim Lee"]);
  const artgerm = applyChosen(comics, DIMENSIONS.comic, { editorial: "DC", artista: "Artgerm" });
  expect(groupBy(artgerm, series!).map(({ name }) => name)).toEqual(["Batman (2016)", "Supergirl"]);
  expect(applyChosen(comics, DIMENSIONS.comic, { editorial: "Sin editorial" })).toHaveLength(1);
  expect(artistName('Stanley "Artgerm" Lau')).toBe("Artgerm");
  expect(typeHref("comic", { editorial: "DC", artista: "Lee & Sons" })).toBe("/tipo/comic?editorial=DC&artista=Lee+%26+Sons");
});

it("junta la misma consola escrita de varias formas", () => {
  const games = ["PS5", "PlayStation 5", "Sony PlayStation 5"].map((grouping) => item({ grouping }));
  expect(groupBy(games, DIMENSIONS.videogame[0]!)).toMatchObject([{ name: "PlayStation 5", count: 3 }]);
});
