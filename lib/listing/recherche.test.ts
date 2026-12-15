import assert from "node:assert/strict";
import { test } from "node:test";
import { CRITERES_VIDES, estGratuit, normaliser, prixAffichable, rechercher } from "./recherche.ts";
import type { EvenementPublic } from "./types.ts";

function evenement(partiel: Partial<EvenementPublic>): EvenementPublic {
  return {
    id: "e", slug: "e", titre: "Soirée", date_debut: "2026-11-14T02:00:00.000Z", date_fin: null, ville: null, description: null,
    prix: null, source: null, source_url: null, source_account: null, categorie: null, fuseau: "America/Port-au-Prince",
    lieu: null, artistes: [], flyer: null, sponsored_from: null, sponsored_to: null, vues: null, ...partiel,
  };
}

const maintenant = new Date("2026-11-12T22:00:00.000Z");

test("normaliser enlève accents, tirets et majuscules", () => {
  assert.equal(normaliser("Pétion-Ville"), "petion ville");
});

test("gratuit : « Entrée libre » compte, « 15 $ US » non", () => {
  assert.equal(estGratuit("Entrée libre"), true);
  assert.equal(estGratuit("15 $ US"), false);
  assert.equal(estGratuit(null), false);
});

test("prixAffichable garde les prix courts et « Gratuit »", () => {
  assert.equal(prixAffichable("Gratuit"), "Gratuit");
  assert.equal(prixAffichable("Entrée libre"), "Entrée libre");
  assert.equal(prixAffichable("1 000 HTG"), "1 000 HTG");
  assert.equal(prixAffichable("$35"), "$35");
  assert.equal(prixAffichable("30 $ avance / 40 $ porte"), "30 $ avance / 40 $ porte");
  assert.equal(prixAffichable("750 gourdes / 1 000 gourdes à la porte"), "750 gourdes / 1 000 gourdes à la porte");
  assert.equal(prixAffichable("  25 USD  "), "25 USD");
  assert.equal(prixAffichable(null), null);
  assert.equal(prixAffichable("   "), null);
});

test("prixAffichable rejette les liens de billetterie", () => {
  assert.equal(prixAffichable("https://www.eventbrite.com/e/2006632326305"), null);
  assert.equal(prixAffichable("Billets sur Eventbrite : https://www.eventbrite.com/e/2006632326305"), null);
  assert.equal(prixAffichable("Billets : eventbrite.com/e/12345"), null);
  assert.equal(prixAffichable("Billets : www.mountoutkote.com"), null);
  assert.equal(prixAffichable("Early bird 50 $ (Eventbrite)"), null);
});

test("prixAffichable rejette les renvois sans montant et les numéros de téléphone", () => {
  assert.equal(prixAffichable("Billets sur Posh"), null);
  assert.equal(prixAffichable("Billets via le lien en bio de l'artiste"), null);
  assert.equal(prixAffichable("RSVP : +509 3814 5422"), null);
  assert.equal(prixAffichable("Infos: +509 4838 6745 / 4811 4335"), null);
});

test("prixAffichable rejette les longs textes (plus de 40 caractères)", () => {
  assert.equal(prixAffichable("Prix à confirmer auprès de l'organisateur sur place"), null);
  assert.equal(prixAffichable("1234567890123456789012345678901234567890"), "1234567890123456789012345678901234567890");
  assert.equal(prixAffichable("12345678901234567890123456789012345678901"), null);
});

test("la recherche trouve par titre, ville sans accent et filtre le prix", () => {
  const donnees = {
    evenements: [
      evenement({ id: "1", titre: "Nuit Kompa", ville: "Pétion-Ville", prix: "15 $ US", categorie: "soirees-kompa" }),
      evenement({ id: "2", titre: "Gran Bal", ville: "Port-au-Prince", prix: "Entrée libre", categorie: "bals" }),
    ],
    artistes: [],
    lieux: [],
  };
  assert.deepEqual(rechercher(donnees, { ...CRITERES_VIDES, q: "kompa petion" }, maintenant).evenements.map((e) => e.id), ["1"]);
  assert.deepEqual(rechercher(donnees, { ...CRITERES_VIDES, gratuit: true }, maintenant).evenements.map((e) => e.id), ["2"]);
  assert.deepEqual(rechercher(donnees, { ...CRITERES_VIDES, categorie: "bals" }, maintenant).evenements.map((e) => e.id), ["2"]);
  assert.equal(rechercher(donnees, { ...CRITERES_VIDES, q: "zzz" }, maintenant).evenements.length, 0);
});
