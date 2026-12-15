import { appartientAuRaccourci, trierParTendance } from "./raccourcis.ts";

/**
 * « Explorer par ambiance » de l'accueil (demande de Smith, 15 déc. 2026,
 * d'après la maquette fusion validée) : des anneaux façon stories, un par
 * ambiance RÉELLE du catalogue — les catégories en base, plus « Gouyad »
 * (qui n'est pas une catégorie : on le repère dans les titres) et
 * « Ce soir » (le raccourci du même nom). Les compteurs et le flyer
 * représentatif sont recalculés à chaque lecture depuis les événements
 * publiés à venir, jamais écrits en dur. Toucher un anneau filtre
 * simplement la liste sur l'ambiance et fait défiler jusqu'à elle
 * (correction de Smith, 15 déc. 2026 : pas de lecteur plein écran, les
 * événements s'affichent en rangées dans la liste).
 */
export interface AmbianceDef {
  id: string;
  /** Nom court, sous l'anneau (« Kompa »). */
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
  flyer?: { publicUrl: string } | null;
  vues?: number | null;
  partages?: number | null;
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
  /** Flyer représentatif : le premier événement « trending » de l'ambiance qui a un flyer. */
  flyer: string | null;
  /** Badge « LIVE » : l'ambiance « Ce soir » seulement. */
  live: boolean;
}

/**
 * Les ambiances à montrer, dans l'ordre de la maquette : seulement celles
 * qui ont au moins un événement à venir. Calculé côté serveur sur la liste
 * complète (compteurs exacts dès le premier rendu).
 */
export function calculerAmbiances(evenements: EvenementAmbiance[], maintenant = new Date()): AmbianceResume[] {
  const resumes: AmbianceResume[] = [];
  for (const def of AMBIANCES) {
    const membres = evenements.filter((e) => appartientAmbiance(e, def.id, maintenant));
    if (membres.length === 0) continue;
    const representant = trierParTendance(membres).find((e) => e.flyer?.publicUrl);
    resumes.push({
      id: def.id,
      nom: def.nom,
      nomLong: def.nomLong,
      compte: membres.length,
      flyer: representant?.flyer?.publicUrl ?? null,
      live: def.id === "ce-soir",
    });
  }
  return resumes;
}
