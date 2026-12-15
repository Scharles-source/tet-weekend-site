import assert from "node:assert/strict";
import { test } from "node:test";
import { appartientAuRaccourci, cartesStory, clesDuRaccourci, decalageCle, trierPourStory } from "./raccourcis.ts";

// Mardi 15 décembre 2026, midi à Port-au-Prince (UTC-5).
const MARDI = new Date("2026-12-15T17:00:00.000Z");

test("décalage de clé : franchit les fins de mois et d'année", () => {
  assert.equal(decalageCle("2026-12-15", 1), "2026-12-16");
  assert.equal(decalageCle("2026-12-31", 1), "2027-01-01");
  assert.equal(decalageCle("2026-12-15", -1), "2026-12-14");
});

test("ce soir et demain : le jour actuel et le lendemain, fuseau par défaut", () => {
  assert.deepEqual(clesDuRaccourci("ce-soir", MARDI), ["2026-12-15"]);
  assert.deepEqual(clesDuRaccourci("demain", MARDI), ["2026-12-16"]);
});

test("ce week-end, un mardi : le week-end qui vient (vendredi 18 → dimanche 20 déc.)", () => {
  assert.deepEqual(clesDuRaccourci("ce-weekend", MARDI), ["2026-12-18", "2026-12-19", "2026-12-20"]);
});

test("ce week-end, un samedi : le week-end en cours, aujourd'hui inclus", () => {
  const samedi = new Date("2026-12-19T17:00:00.000Z");
  assert.deepEqual(clesDuRaccourci("ce-weekend", samedi), ["2026-12-18", "2026-12-19", "2026-12-20"]);
});

test("ce week-end, un dimanche : toujours le même week-end", () => {
  const dimanche = new Date("2026-12-20T17:00:00.000Z");
  assert.deepEqual(clesDuRaccourci("ce-weekend", dimanche), ["2026-12-18", "2026-12-19", "2026-12-20"]);
});

test("ce week-end, un lundi : le week-end suivant", () => {
  const lundi = new Date("2026-12-21T17:00:00.000Z");
  assert.deepEqual(clesDuRaccourci("ce-weekend", lundi), ["2026-12-25", "2026-12-26", "2026-12-27"]);
});

test("appartenance : le jour de l'événement est lu dans son propre fuseau", () => {
  // Samedi 19 déc. 01:00 UTC = vendredi 18 déc. 20:00 à New York : dans le week-end, côté vendredi.
  const aNewYork = { date_debut: "2026-12-19T01:00:00.000Z", fuseau: "America/New_York" };
  assert.equal(appartientAuRaccourci(aNewYork, "ce-weekend", MARDI), true);
  // Le même instant lu à Port-au-Prince tombe aussi le vendredi 18 au soir.
  const aPortAuPrince = { date_debut: "2026-12-19T01:00:00.000Z", fuseau: "America/Port-au-Prince" };
  assert.equal(appartientAuRaccourci(aPortAuPrince, "ce-weekend", MARDI), true);
  // Lundi 21 déc. au soir : hors week-end.
  const lundi = { date_debut: "2026-12-22T01:00:00.000Z", fuseau: "America/Port-au-Prince" };
  assert.equal(appartientAuRaccourci(lundi, "ce-weekend", MARDI), false);
  // Ce soir : un événement du 15 au soir à Port-au-Prince oui, du 16 non.
  assert.equal(appartientAuRaccourci({ date_debut: "2026-12-16T02:00:00.000Z", fuseau: "America/Port-au-Prince" }, "ce-soir", MARDI), true);
  assert.equal(appartientAuRaccourci({ date_debut: "2026-12-16T02:00:00.000Z", fuseau: "America/Port-au-Prince" }, "demain", MARDI), false);
  assert.equal(appartientAuRaccourci({ date_debut: "2026-12-17T02:00:00.000Z", fuseau: "America/Port-au-Prince" }, "demain", MARDI), true);
});

test("tri story : partages d'abord, puis vues, puis le plus proche", () => {
  const base = { fuseau: "America/Port-au-Prince" };
  const a = { ...base, id: "a", date_debut: "2026-12-19T23:00:00.000Z", vues: 10, partages: 0 };
  const b = { ...base, id: "b", date_debut: "2026-12-20T23:00:00.000Z", vues: 5, partages: 3 };
  const c = { ...base, id: "c", date_debut: "2026-12-19T20:00:00.000Z", vues: 10, partages: 0 };
  assert.deepEqual(trierPourStory([a, b, c]).map((e) => e.id), ["b", "c", "a"]);
});

test("cartes story : filtre le raccourci, trie et plafonne à 12", () => {
  const evenements = Array.from({ length: 15 }, (_, i) => ({
    id: `e${i}`,
    date_debut: `2026-12-19T${String(10 + i).padStart(2, "0")}:00:00.000Z`,
    fuseau: "America/Port-au-Prince",
    vues: i,
    partages: 0,
  }));
  evenements.push({ id: "hors", date_debut: "2026-12-25T20:00:00.000Z", fuseau: "America/Port-au-Prince", vues: 999, partages: 99 });
  const cartes = cartesStory(evenements, "ce-weekend", MARDI);
  assert.equal(cartes.length, 12);
  assert.equal(cartes.some((e) => e.id === "hors"), false);
  // Le plus vu du week-end passe en premier.
  assert.equal(cartes[0]?.id, "e14");
});
