import assert from "node:assert/strict";
import { test } from "node:test";
import { COULEUR_REFLET_DEFAUT, couleurDominanteDepuisPixels, rgba } from "./couleur-flyer.ts";

/** Construit un tampon RGBA rempli de blocs de couleurs [r, g, b, nombre de pixels]. */
function tampon(blocs: [number, number, number, number][]): Uint8ClampedArray {
  const total = blocs.reduce((n, [, , , compte]) => n + compte, 0);
  const data = new Uint8ClampedArray(total * 4);
  let curseur = 0;
  for (const [r, g, b, compte] of blocs) {
    for (let i = 0; i < compte; i++) {
      data[curseur] = r;
      data[curseur + 1] = g;
      data[curseur + 2] = b;
      data[curseur + 3] = 255;
      curseur += 4;
    }
  }
  return data;
}

test("la couleur dominante ressort d'un flyer mauve", () => {
  const couleur = couleurDominanteDepuisPixels(
    tampon([
      [128, 64, 180, 800], // mauve soutenu, majoritaire
      [20, 20, 20, 200], // fond quasi noir, ignoré
    ]),
  );
  assert.ok(couleur);
  assert.ok(Math.abs(couleur.r - 128) <= 16, `r=${couleur.r}`);
  assert.ok(Math.abs(couleur.g - 64) <= 16, `g=${couleur.g}`);
  assert.ok(Math.abs(couleur.b - 180) <= 16, `b=${couleur.b}`);
});

test("un flyer noir et blanc ne donne aucune couleur (repli par défaut)", () => {
  const couleur = couleurDominanteDepuisPixels(
    tampon([
      [0, 0, 0, 500],
      [255, 255, 255, 500],
      [120, 120, 120, 500], // gris : saturation nulle
    ]),
  );
  assert.equal(couleur, null);
});

test("la couleur la plus saturée gagne sur une couleur terne plus fréquente", () => {
  const couleur = couleurDominanteDepuisPixels(
    tampon([
      [150, 130, 110, 900], // brun terne, fréquent mais peu saturé
      [210, 30, 40, 300], // rouge vif
    ]),
  );
  assert.ok(couleur);
  assert.ok(couleur.r > 170 && couleur.g < 80 && couleur.b < 90, JSON.stringify(couleur));
});

test("les pixels transparents sont ignorés", () => {
  const data = tampon([[230, 40, 120, 100]]);
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  assert.equal(couleurDominanteDepuisPixels(data), null);
});

test("rgba formate la couleur avec son opacité", () => {
  assert.equal(rgba(COULEUR_REFLET_DEFAUT, 0.2), "rgba(245, 166, 35, 0.2)");
  assert.equal(rgba({ r: 128, g: 64, b: 180 }, 0.16), "rgba(128, 64, 180, 0.16)");
});
