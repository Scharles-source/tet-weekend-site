import assert from "node:assert/strict";
import { test } from "node:test";
import { appartientAmbiance, calculerAmbiances, cartesAmbiance } from "./ambiances.ts";

// Mardi 15 décembre 2026, 17 h à Port-au-Prince (22 h UTC).
const MAINTENANT = new Date("2026-12-15T22:00:00Z");

function evenement(partiel: Partial<Parameters<typeof appartientAmbiance>[0]> & { titre: string }) {
  return {
    date_debut: "2026-12-19T01:00:00Z", // vendredi 18 déc. 20 h à Port-au-Prince
    fuseau: "America/Port-au-Prince",
    categorie: null,
    flyer: null,
    vues: null,
    partages: null,
    ...partiel,
  };
}

test("une ambiance catégorie suit la catégorie en base", () => {
  const concert = evenement({ titre: "Grand concert", categorie: "concerts" });
  assert.equal(appartientAmbiance(concert, "concerts", MAINTENANT), true);
  assert.equal(appartientAmbiance(concert, "bals", MAINTENANT), false);
});

test("Gouyad se repère dans le titre, quelle que soit la casse", () => {
  const gouyad = evenement({ titre: "One Last GOUYAD: Winter Edition", categorie: "soirees-kompa" });
  assert.equal(appartientAmbiance(gouyad, "gouyad", MAINTENANT), true);
  assert.equal(appartientAmbiance(gouyad, "soirees-kompa", MAINTENANT), true);
  assert.equal(appartientAmbiance(evenement({ titre: "Bal de Noël", categorie: "bals" }), "gouyad", MAINTENANT), false);
});

test("« Ce soir » suit le jour actuel dans le fuseau par défaut", () => {
  const ceSoir = evenement({ titre: "Soirée du mardi", date_debut: "2026-12-16T01:00:00Z" }); // 15 déc. 20 h à Port-au-Prince
  const demain = evenement({ titre: "Soirée du mercredi", date_debut: "2026-12-17T01:00:00Z" });
  assert.equal(appartientAmbiance(ceSoir, "ce-soir", MAINTENANT), true);
  assert.equal(appartientAmbiance(demain, "ce-soir", MAINTENANT), false);
});

test("calculerAmbiances : compteurs réels, ambiances vides exclues, ordre de la maquette", () => {
  const resumes = calculerAmbiances(
    [
      evenement({ titre: "Concert A", categorie: "concerts" }),
      evenement({ titre: "Concert B", categorie: "concerts" }),
      evenement({ titre: "Bal C", categorie: "bals" }),
      evenement({ titre: "Soirée du mardi", categorie: "autre", date_debut: "2026-12-16T01:00:00Z" }),
    ],
    MAINTENANT,
  );
  assert.deepEqual(
    resumes.map((r) => [r.id, r.compte]),
    [
      ["ce-soir", 1],
      ["concerts", 2],
      ["bals", 1],
    ],
  );
  assert.equal(resumes[0]?.live, true);
  assert.equal(resumes[1]?.live, false);
});

test("calculerAmbiances : le flyer représentatif est celui du plus « trending » avec flyer", () => {
  const resumes = calculerAmbiances(
    [
      evenement({ titre: "Concert sans flyer mais très vu", categorie: "concerts", vues: 900 }),
      evenement({ titre: "Concert partagé", categorie: "concerts", partages: 5, flyer: { publicUrl: "https://x/partage.jpg" } }),
      evenement({ titre: "Concert vu", categorie: "concerts", vues: 300, flyer: { publicUrl: "https://x/vu.jpg" } }),
    ],
    MAINTENANT,
  );
  assert.equal(resumes.find((r) => r.id === "concerts")?.flyer, "https://x/partage.jpg");
});

test("cartesAmbiance : filtrées, triées trending, plafonnées à 12", () => {
  const beaucoup = Array.from({ length: 15 }, (_, i) =>
    evenement({ titre: `Bal ${i}`, categorie: "bals", date_debut: `2026-12-${19 + (i % 3)}T01:00:00Z` }),
  );
  const cartes = cartesAmbiance(beaucoup, "bals", MAINTENANT);
  assert.equal(cartes.length, 12);
  assert.ok(cartes.every((c) => c.categorie === "bals"));
});
