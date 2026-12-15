import { intervalleWeekend } from "./dates.ts";
import { cleJour, cleJourActuel } from "./jours.ts";
import { FUSEAU_DEFAUT } from "./schema.ts";

/**
 * Raccourcis de dates de l'accueil mobile (demande de Smith, 15 déc. 2026) :
 * « Ce soir », « Demain », « Ce week-end » remplacent les pastilles de jours
 * sur téléphone. Un raccourci désigne un ensemble de jours calendaires —
 * les mêmes clés « AAAA-MM-JJ » que le regroupement du fil (jours.ts) :
 * le jour d'un événement est son jour local, dans son propre fuseau, et
 * « aujourd'hui » est le jour actuel dans le fuseau par défaut du site,
 * exactement comme le drapeau `aujourdhui` du bandeau de dates.
 */
export type RaccourciPeriode = "ce-soir" | "demain" | "ce-weekend";

/** En dessous de ce nombre d'événements, pas de story : le tap affiche directement la liste filtrée. */
export const SEUIL_STORY = 3;

/** Nombre maximal de cartes événement dans la story (la carte de sortie vient en plus). */
export const MAX_CARTES_STORY = 12;

/** Durée d'affichage d'une carte de story, en millisecondes. */
export const DUREE_CARTE_STORY = 5000;

export const RACCOURCIS: {
  id: RaccourciPeriode;
  /** Libellé du bouton. */
  bouton: string;
  /** En-tête de la story (« CE WEEK-END · 5 événements »). */
  entete: string;
  /** Libellé de la carte de sortie, qui dépose l'utilisateur dans la liste filtrée. */
  sortie: string;
}[] = [
  { id: "ce-soir", bouton: "Ce soir", entete: "CE SOIR", sortie: "Voir tout ce soir →" },
  { id: "demain", bouton: "Demain", entete: "DEMAIN", sortie: "Voir tous les événements de demain →" },
  { id: "ce-weekend", bouton: "Ce week-end", entete: "CE WEEK-END", sortie: "Voir tout le week-end →" },
];

/** Décale une clé « AAAA-MM-JJ » de `jours` jours (arithmétique calendaire pure, sans fuseau). */
export function decalageCle(cle: string, jours: number): string {
  const [annee, mois, numero] = cle.split("-").map(Number);
  const d = new Date(Date.UTC(annee ?? 1970, (mois ?? 1) - 1, (numero ?? 1) + jours));
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const jj = String(d.getUTCDate()).padStart(2, "0");
  return `${d.getUTCFullYear()}-${mm}-${jj}`;
}

/**
 * Les clés des jours couverts par un raccourci.
 * « Ce week-end » suit `intervalleWeekend` (dates.ts) : vendredi 00:00 →
 * dimanche 23:59 dans le fuseau par défaut — du lundi au jeudi, le week-end
 * qui vient ; du vendredi au dimanche, le week-end en cours (aujourd'hui
 * inclus quand on est vendredi, samedi ou dimanche).
 */
export function clesDuRaccourci(raccourci: RaccourciPeriode, maintenant = new Date()): string[] {
  const aujourdhui = cleJourActuel(maintenant);
  if (raccourci === "ce-soir") return [aujourdhui];
  if (raccourci === "demain") return [decalageCle(aujourdhui, 1)];
  const { debut } = intervalleWeekend(maintenant, FUSEAU_DEFAUT);
  const vendredi = cleJour(debut.toISOString(), FUSEAU_DEFAUT);
  return [vendredi, decalageCle(vendredi, 1), decalageCle(vendredi, 2)];
}

/** L'événement tombe-t-il dans le raccourci ? Son jour est calculé dans son propre fuseau (comme le fil). */
export function appartientAuRaccourci(
  evenement: { date_debut: string; fuseau?: string },
  raccourci: RaccourciPeriode,
  maintenant = new Date(),
): boolean {
  const cle = cleJour(evenement.date_debut, evenement.fuseau ?? FUSEAU_DEFAUT);
  return clesDuRaccourci(raccourci, maintenant).includes(cle);
}

/**
 * Ordre de la story : le « trending » du site (même règle que la bannière,
 * banniere.ts) — d'abord les plus partagés (« Invite friends »), puis les
 * plus ouverts (vues des fiches) ; à égalité, le plus proche dans le temps
 * d'abord. Sans aucun signal, l'ordre retombe sur le chronologique.
 */
export function trierPourStory<T extends { date_debut: string; vues?: number | null; partages?: number | null }>(
  evenements: T[],
): T[] {
  return [...evenements].sort((a, b) => {
    const ecartPartages = (b.partages ?? 0) - (a.partages ?? 0);
    if (ecartPartages !== 0) return ecartPartages;
    const ecartVues = (b.vues ?? 0) - (a.vues ?? 0);
    if (ecartVues !== 0) return ecartVues;
    return Date.parse(a.date_debut) - Date.parse(b.date_debut);
  });
}

/**
 * Les cartes de la story d'un raccourci : événements du raccourci, triés
 * « trending », plafonnés à MAX_CARTES_STORY. Liste vide ou courte
 * (< SEUIL_STORY) : l'appelant affiche la liste filtrée à la place.
 */
export function cartesStory<T extends { date_debut: string; fuseau?: string; vues?: number | null; partages?: number | null }>(
  evenements: T[],
  raccourci: RaccourciPeriode,
  maintenant = new Date(),
): T[] {
  return trierPourStory(evenements.filter((e) => appartientAuRaccourci(e, raccourci, maintenant))).slice(
    0,
    MAX_CARTES_STORY,
  );
}
