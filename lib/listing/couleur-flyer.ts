/**
 * Couleur dominante d'un flyer (demande de Smith, 15 déc. 2026) : le site,
 * passé en noir, prend « quelque petit reflet » de la couleur du flyer que
 * l'utilisateur regarde — halo derrière la carte vedette, ambiance de la
 * story, haut de la page événement. L'extraction se fait côté client, sur
 * la miniature du flyer (jamais l'original), après son chargement : aucun
 * impact sur le premier affichage. Tout échec (canvas illisible, image en
 * erreur) retombe en silence sur l'orange du site.
 */

export interface CouleurRgb {
  r: number;
  g: number;
  b: number;
}

/** Orange du site : le reflet par défaut, quand aucun flyer ne donne sa couleur. */
export const COULEUR_REFLET_DEFAUT: CouleurRgb = { r: 245, g: 166, b: 35 };

/** Une couleur en `rgba()` CSS, pour les dégradés et halos à faible opacité. */
export function rgba(couleur: CouleurRgb, alpha: number): string {
  return `rgba(${couleur.r}, ${couleur.g}, ${couleur.b}, ${alpha})`;
}

/**
 * Couleur dominante « vivante » d'un tampon RGBA (celui d'un canvas) : les
 * pixels sont regroupés en cubes de 32×32×32 ; chaque pixel pèse selon sa
 * saturation et sa proximité d'une luminosité moyenne — un fond noir, un
 * blanc éclatant ou un gris terne ne font pas un reflet. Le cube gagnant
 * donne sa moyenne pondérée. Aucun pixel candidat → null (l'appelant
 * garde la couleur par défaut).
 */
export function couleurDominanteDepuisPixels(data: Uint8ClampedArray): CouleurRgb | null {
  interface Cube {
    poids: number;
    r: number;
    g: number;
    b: number;
  }
  const cubes = new Map<number, Cube>();
  for (let i = 0; i + 3 < data.length; i += 4) {
    const alpha = data[i + 3] ?? 0;
    if (alpha < 125) continue;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === 0) continue;
    const saturation = (max - min) / max;
    const luminosite = (max + min) / 2 / 255;
    // Ni les quasi-noirs, ni les quasi-blancs, ni les gris : un reflet se voit.
    if (saturation < 0.25 || luminosite < 0.07 || luminosite > 0.93) continue;
    const poids = saturation * (1 - Math.abs(luminosite - 0.45));
    const cle = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const cube = cubes.get(cle) ?? { poids: 0, r: 0, g: 0, b: 0 };
    cube.poids += poids;
    cube.r += r * poids;
    cube.g += g * poids;
    cube.b += b * poids;
    cubes.set(cle, cube);
  }
  let gagnant: Cube | null = null;
  for (const cube of cubes.values()) {
    if (!gagnant || cube.poids > gagnant.poids) gagnant = cube;
  }
  if (!gagnant || gagnant.poids <= 0) return null;
  return {
    r: Math.round(gagnant.r / gagnant.poids),
    g: Math.round(gagnant.g / gagnant.poids),
    b: Math.round(gagnant.b / gagnant.poids),
  };
}
