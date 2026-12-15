import Link from "next/link";
import { dansLeWeekend, dateLocale } from "@/lib/listing/dates";
import { evenementDuMarche, marcheParSlug } from "@/lib/listing/marches";
import type { ArtistePublic, EvenementPublic } from "@/lib/listing/types";
import { nomVilleCanonique, slugVille, villesDe } from "@/lib/listing/villes";

/**
 * Page d'accueil SEO de Tèt Weekend (décision de Smith, 14 déc. 2026) —
 * l'équivalent du homeSeo de NAP DJOB : une couche de contenu rendue côté
 * serveur, présente dans le HTML initial de « / » pour les moteurs de
 * recherche (mots clés en anglais, français et créole), que l'application
 * remplace dès le montage pour les visiteurs (voir RetraitApresMontage).
 * L'accueil habituel ne change pas. Tous les événements affichés sont
 * réels et calculés à la lecture — aucune date écrite en dur.
 */

const ARTISTES_POPULAIRES = [
  "Nu Look",
  "T-Vice",
  "Djakout",
  "Klass",
  "Zafem",
  "Harmonik",
  "Kreyòl-La",
  "Vayb",
  "Tropicana d'Haïti",
  "Tabou Combo",
  "Arly Larivière",
  "Rutshelle Guillaume",
  "Wyclef Jean",
  "Anie Alerte",
  "TonyMix",
  "Baky",
  "Roody Roodboy",
  "Joe Dwet Filé",
  "Alan Cavé",
  "Koudjay",
  "Kadilac",
  "Bedgine",
];

const REGIONS: { nom: string; villes: string[]; marches: { slug: string; libelle: string }[] }[] = [
  {
    nom: "États-Unis",
    villes: ["Miami", "Fort Lauderdale", "Orlando", "New York", "Boston", "Atlanta"],
    marches: [
      { slug: "florida", libelle: "Événements haïtiens en Floride" },
      { slug: "new-york", libelle: "Événements haïtiens à New York" },
      { slug: "massachusetts", libelle: "Événements haïtiens au Massachusetts" },
    ],
  },
  {
    nom: "Haïti",
    villes: ["Port-au-Prince", "Pétion-Ville", "Cap-Haïtien", "Jacmel", "Les Cayes", "Gonaïves"],
    marches: [{ slug: "haiti", libelle: "Événements haïtiens en Haïti" }],
  },
  {
    nom: "Canada",
    villes: ["Montréal", "Toronto", "Ottawa", "Québec"],
    marches: [{ slug: "montreal", libelle: "Événements haïtiens à Montréal" }],
  },
];

const CATEGORIES_FR: Record<string, string> = {
  bals: "Bal",
  concerts: "Concert",
  festivals: "Festival",
  "soirees-kompa": "Soirée Kompa",
  autre: "Événement",
};

function normaliser(valeur: string): string {
  return valeur
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function regionDe(e: EvenementPublic): string | null {
  const haiti = marcheParSlug("haiti");
  if (haiti && evenementDuMarche(e, haiti)) return "Haïti";
  const montreal = marcheParSlug("montreal");
  if (montreal && evenementDuMarche(e, montreal)) return "Canada";
  for (const slug of ["florida", "new-york", "massachusetts"]) {
    const marche = marcheParSlug(slug);
    if (marche && evenementDuMarche(e, marche)) return "États-Unis";
  }
  return null;
}

function formaterHeure(iso: string, fuseau: string): string {
  const texte = new Intl.DateTimeFormat("fr-FR", {
    timeZone: fuseau,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
  const [h, m] = texte.split(":");
  const heure = String(parseInt(h, 10) % 24);
  return m === "00" ? `${heure} h` : `${heure} h ${m}`;
}

function pastilleDate(iso: string, fuseau: string): { semaine: string; jour: string; mois: string } {
  const date = new Date(iso);
  const semaine = new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, weekday: "short" })
    .format(date)
    .replace(".", "")
    .slice(0, 3)
    .toUpperCase();
  const mois = new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, month: "short" })
    .format(date)
    .replace(".", "")
    .toUpperCase();
  return { semaine, jour: String(dateLocale(iso, fuseau).jour), mois };
}

/**
 * Cible d'un nom d'artiste : sa page artiste si elle existe, sinon le
 * premier événement à venir qui le mentionne, sinon l'annuaire des artistes.
 */
function lienArtiste(nom: string, artistes: ArtistePublic[], evenements: EvenementPublic[]): string {
  const cible = normaliser(nom);
  const artiste = artistes.find((a) => normaliser(a.nom) === cible);
  if (artiste) return `/artistes/${artiste.slug}`;
  const premierMot = cible.split(" ").filter((mot) => mot.length >= 4)[0];
  const mentionne = (e: EvenementPublic, motif: string) =>
    normaliser(`${e.titre} ${e.description ?? ""} ${e.lieu_nom ?? ""}`).includes(motif);
  const evenement =
    evenements.find((e) => mentionne(e, cible)) ??
    (premierMot ? evenements.find((e) => mentionne(e, premierMot)) : undefined);
  return evenement ? `/evenements/${evenement.slug}` : "/artistes";
}

const CLASSE_TITRE = "font-[family-name:var(--font-display)] text-xl font-black";
const CLASSE_PUCE =
  "rounded-full border-[1.5px] border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] px-3 py-1.5 text-[13px] font-semibold no-underline";

export function AccueilSeo({
  evenements,
  artistes,
}: {
  /** Événements publiés à venir, liste complète (le tri est refait ici). */
  evenements: EvenementPublic[];
  artistes: ArtistePublic[];
}) {
  const aVenir = [...evenements].sort((a, b) => a.date_debut.localeCompare(b.date_debut));
  const weekend = aVenir.filter((e) => dansLeWeekend(e.date_debut));
  const idsWeekend = new Set(weekend.map((e) => e.id));
  const selection = [...weekend, ...aVenir.filter((e) => !idsWeekend.has(e.id))].slice(0, 8);
  const slugsVilles = new Set(villesDe({ lieux: [], evenements: aVenir }).map((v) => v.slug));

  return (
    <section aria-label="Événements haïtiens — Haitian events — Evènman ayisyen" className="mt-12">
      {/* Hero */}
      <div
        className="rounded-[20px] p-6 text-white"
        style={{ background: "linear-gradient(135deg, #0b2545, #7a1f2b)" }}
      >
        <p className="text-xs font-bold tracking-[0.2em] opacity-85">TÈT WEEKEND</p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-[26px] font-black leading-tight">
          Tous les événements haïtiens — États-Unis, Haïti, Canada
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed opacity-90">
          Bals, concerts, festivals et soirées kompa — ce week-end et à venir, près de chez toi.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-white/20 px-3 py-1.5 text-[13px] font-semibold">
            {weekend.length > 0
              ? `Ce week-end : ${weekend.length} événement${weekend.length > 1 ? "s" : ""}`
              : `À venir : ${aVenir.length} événement${aVenir.length > 1 ? "s" : ""}`}
          </span>
          <Link href="/reveillon" className="rounded-full bg-white/20 px-3 py-1.5 text-[13px] font-semibold text-white no-underline">
            Réveillon : 31 déc.
          </Link>
        </div>
      </div>

      {/* Choisis ton coin */}
      <h2 className={`${CLASSE_TITRE} mt-10`}>Choisis ton coin</h2>
      <div className="mt-4 flex flex-col gap-3">
        {REGIONS.map((region) => (
          <div
            key={region.nom}
            className="rounded-[20px] border-[1.5px] border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] p-5"
          >
            <h3 className="font-[family-name:var(--font-display)] text-lg font-black">{region.nom}</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {region.villes.map((ville) => {
                const slug = slugVille(ville);
                return slugsVilles.has(slug) ? (
                  <Link key={ville} href={`/villes/${slug}`} className={CLASSE_PUCE}>
                    {nomVilleCanonique(ville)}
                  </Link>
                ) : (
                  <span key={ville} className={CLASSE_PUCE}>
                    {nomVilleCanonique(ville)}
                  </span>
                );
              })}
            </div>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
              {region.marches.map((marche) => (
                <Link key={marche.slug} href={`/haitian-events/${marche.slug}`} className="underline">
                  {marche.libelle}
                </Link>
              ))}
            </p>
          </div>
        ))}
      </div>

      {/* Ce week-end, partout */}
      <h2 className={`${CLASSE_TITRE} mt-10`}>Ce week-end, partout</h2>
      <p className="mt-1 text-sm text-[var(--nuit-texte2)]">
        Les événements du moment, toutes régions mélangées.
      </p>
      <div className="mt-4 flex flex-col gap-3">
        {selection.map((e) => {
          const pastille = pastilleDate(e.date_debut, e.fuseau);
          const villeBrute = e.ville ?? e.lieu?.ville ?? null;
          const lieu = [e.lieu_nom ?? e.lieu?.nom, villeBrute ? nomVilleCanonique(villeBrute) : null]
            .filter(Boolean)
            .join(", ");
          const region = regionDe(e);
          const categorie = CATEGORIES_FR[e.categorie ?? "autre"] ?? "Événement";
          return (
            <Link
              key={e.id}
              href={`/evenements/${e.slug}`}
              className="flex items-center gap-3 rounded-[16px] border-[1.5px] border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] p-3 no-underline"
            >
              <span className="min-w-12 text-center">
                <span className="block text-[11px] font-bold text-[var(--nuit-muet)]">{pastille.semaine}</span>
                <span className="block font-[family-name:var(--font-display)] text-xl font-black">{pastille.jour}</span>
                <span className="block text-[11px] font-bold text-[var(--nuit-muet)]">{pastille.mois}</span>
              </span>
              <span>
                <span className="block text-[15px] font-bold">{e.titre}</span>
                <span className="block text-[13px] text-[var(--nuit-texte2)]">
                  {[lieu, region].filter(Boolean).join(", ")} · {categorie} · {formaterHeure(e.date_debut, e.fuseau)}
                </span>
              </span>
            </Link>
          );
        })}
      </div>

      {/* Artistes populaires */}
      <h2 className={`${CLASSE_TITRE} mt-10`}>Artistes populaires</h2>
      <p className="mt-1 text-sm text-[var(--nuit-texte2)]">
        Retrouve leurs prochains événements sur Tèt Weekend.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {ARTISTES_POPULAIRES.map((nom) => (
          <Link key={nom} href={lienArtiste(nom, artistes, aVenir)} className={CLASSE_PUCE}>
            {nom}
          </Link>
        ))}
      </div>

      {/* Réveillon & Jour de l'An */}
      <div className="mt-10 rounded-[20px] border-[1.5px] border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] p-5">
        <h2 className="font-[family-name:var(--font-display)] text-lg font-black">Réveillon &amp; Jour de l&apos;An</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--nuit-texte2)]">
          Les bals du 31 décembre et la Soup Joumou du 1er janvier, aux États-Unis, en Haïti et au Canada.
        </p>
        <p className="mt-3 flex flex-wrap gap-x-4 text-sm font-semibold">
          <Link href="/reveillon" className="underline">
            Réveillon &amp; Jour de l&apos;An
          </Link>
          <Link href="/decembre" className="underline">
            Tous les événements de décembre
          </Link>
        </p>
      </div>

      {/* Par catégorie */}
      <h2 className={`${CLASSE_TITRE} mt-10`}>Par catégorie</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/categories/bals" className={CLASSE_PUCE}>
          Bals
        </Link>
        <Link href="/categories/concerts" className={CLASSE_PUCE}>
          Concerts
        </Link>
        <Link href="/categories/festivals" className={CLASSE_PUCE}>
          Festivals
        </Link>
        <Link href="/categories/soirees-kompa" className={CLASSE_PUCE}>
          Soirées Kompa
        </Link>
      </div>

      {/* Paragraphe SEO trilingue */}
      <p className="mt-10 border-t border-[var(--nuit-ligne)] pt-5 text-sm leading-relaxed text-[var(--nuit-texte2)]">
        Tèt Weekend rassemble tous les événements haïtiens — Haitian events, evènman ayisyen : bals,
        concerts, festivals et soirées kompa aux États-Unis, en Haïti et au Canada — de Miami à
        Montréal, de New York à Port-au-Prince et Cap-Haïtien. Retrouve les prochains événements de
        Nu Look, T-Vice, Klass, Zafem, Rutshelle Guillaume, Wyclef Jean, Kadilac, Bedgine et bien
        d&apos;autres, chaque week-end, près de chez toi.
      </p>
    </section>
  );
}
