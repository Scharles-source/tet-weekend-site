import { appartientAuRaccourci } from "./raccourcis.ts";

/**
 * Les ambiances RÉELLES du catalogue — les catégories en base, plus
 * « Gouyad » (qui n'est pas une catégorie : on le repère dans les titres)
 * et « Ce soir » (le raccourci du même nom). Elles alimentent la rangée
 * « Catégories » de l'accueil (compteurs recalculés à chaque lecture
 * depuis les événements publiés à venir, jamais écrits en dur) et le
 * filtre par catégorie du fil : toucher une catégorie restreint la liste
 * aux événements de l'ambiance. (La section d'anneaux « Explorer par
 * ambiance » a été retirée par Smith le 15 déc. 2026 ; il ne reste que
 * la rangée des catégories et le filtre.)
 */
export interface AmbianceDef {
  id: string;
  /** Nom court (« Kompa »). */
  nom: string;
  /** Nom complet, dans la rangée des catégories (« Soirées Kompa »). */
  nomLong: string;
}

export const AMBIANCES: AmbianceDef[] = [
  { id: "ce-soir", nom: "Ce soir", nomLong: "Ce soir" },
  { id: "concerts", nom: "Concerts", nomLong: "Concerts" },
  { id: "soirees-kompa", nom: "Kompa", nomLong: "Soirées Kompa" },
  { id: "gouyad", nom: "Gouyad", nomLong: "Gouyad" },
  { id: "bals", nom: "Bals", nomLong: "Bals" },
  { id: "festivals", nom: "Festivals", nomLong: "Festivals" },
];

export function defAmbiance(id: string): AmbianceDef | undefined {
  return AMBIANCES.find((a) => a.id === id);
}

type EvenementAmbiance = {
  titre: string;
  date_debut: string;
  fuseau?: string;
  categorie?: string | null;
};

/** L'événement appartient-il à l'ambiance ? (catégorie en base, titre pour Gouyad, jour pour Ce soir) */
export function appartientAmbiance(evenement: EvenementAmbiance, id: string, maintenant = new Date()): boolean {
  if (id === "ce-soir") return appartientAuRaccourci(evenement, "ce-soir", maintenant);
  if (id === "gouyad") return evenement.titre.toLocaleLowerCase("fr").includes("gouyad");
  return evenement.categorie === id;
}

export interface AmbianceResume {
  id: string;
  nom: string;
  nomLong: string;
  /** Événements publiés à venir de l'ambiance. */
  compte: number;
}

/**
 * Les ambiances à montrer, dans l'ordre établi : seulement celles qui ont
 * au moins un événement à venir. Calculé côté serveur sur la liste
 * complète (compteurs exacts dès le premier rendu).
 */
export function calculerAmbiances(evenements: EvenementAmbiance[], maintenant = new Date()): AmbianceResume[] {
  const resumes: AmbianceResume[] = [];
  for (const def of AMBIANCES) {
    const membres = evenements.filter((e) => appartientAmbiance(e, def.id, maintenant));
    if (membres.length === 0) continue;
    resumes.push({
      id: def.id,
      nom: def.nom,
      nomLong: def.nomLong,
      compte: membres.length,
    });
  }
  return resumes;
}
