"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Affiche } from "@/components/listing/Affiche";
import { BanniereAccueil, type Panneau } from "@/components/listing/BanniereAccueil";
import { usePosition } from "@/components/listing/PositionFil";
import { StoryRaccourci } from "@/components/listing/StoryRaccourci";
import { appartientAmbiance, cartesAmbiance, defAmbiance, type AmbianceResume } from "@/lib/listing/ambiances";
import { flyerAllege } from "@/lib/listing/image-url";
import { cleJour, grouperParJour, libelleGroupeJour, type JourEvenements } from "@/lib/listing/jours";
import {
  RACCOURCIS,
  SEUIL_STORY,
  appartientAuRaccourci,
  cartesStory,
  type RaccourciPeriode,
} from "@/lib/listing/raccourcis";
import { etiquettePosition, pointDeReference, trierParDistance, zoneDePosition } from "@/lib/listing/proximite";
import type { EvenementPublic } from "@/lib/listing/types";

type Mode = "proche" | "tout";

/** Morceaux du fil infini : le fil révèle les événements par paquets de 18, au fil du défilement. */
const TAILLE_MORCEAU = 18;

const SEG_ON = "flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--nuit-texte)] px-4 text-sm font-bold text-[var(--encre)] lg:min-h-11";
const SEG_OFF = "flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold text-[var(--nuit-muet)] lg:min-h-11";

export function AccueilPublic({
  evenements: evenementsInitiaux,
  jours,
  panneaux,
  ambiances,
  email,
}: {
  evenements: EvenementPublic[];
  /** Jours qui ont au moins un événement à venir, comptes exacts sur la liste complète (calculés côté serveur). */
  jours: JourEvenements[];
  /** Panneaux du carrousel vedette en haut de l'accueil (sponsorisés, puis trending). */
  panneaux: Panneau[];
  /** Ambiances réelles du catalogue (compteurs et flyers représentatifs, calculés côté serveur). */
  ambiances: AmbianceResume[];
  email: string;
}) {
  // Le fil montre TOUT, groupé par jour (fil infini, demande de Smith,
  // 15 nov. 2026). Le premier jeu vient du serveur ; la liste complète
  // arrive par /api/annuaire dès le montage — même mécanique que l'ancien
  // correctif de poids (audit 13 nov. 2026) : l'HTML initial reste léger,
  // et /api/annuaire sert déjà la liste complète en version allégée.
  const [tous, setTous] = useState<EvenementPublic[] | null>(null);
  const [chargement, setChargement] = useState(true);
  const listeBase = tous ?? evenementsInitiaux;
  const { position } = usePosition(listeBase);
  const point = useMemo(() => pointDeReference(position), [position]);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const r = await fetch("/api/annuaire");
        if (!r.ok) throw new Error("annuaire indisponible");
        const d = (await r.json()) as { evenements: EvenementPublic[] };
        if (!annule) setTous(d.evenements);
      } catch {
        /* le premier jeu reste affiché, au mieux */
      } finally {
        if (!annule) setChargement(false);
      }
    })();
    return () => {
      annule = true;
    };
  }, []);

  // « Near me » par défaut, comme la maquette validée ; « All » = tout le
  // catalogue, en ordre chronologique.
  const [mode, setMode] = useState<Mode>("proche");

  // Mode « Near me » : le tri radial existant (distance croissante depuis
  // le point du visiteur). Mode « All » : ordre chronologique. Le
  // regroupement par jour conserve ensuite l'ordre du tri dans chaque jour.
  const evenements = useMemo(() => {
    if (mode === "proche") return trierParDistance(listeBase, point);
    return [...listeBase].sort((a, b) => Date.parse(a.date_debut) - Date.parse(b.date_debut));
  }, [listeBase, mode, point]);

  // Filtre des raccourcis de dates (mobile, demande de Smith, 15 déc. 2026) :
  // un raccourci (« Ce soir », « Demain », « Ce week-end ») ou une date
  // choisie restreint le fil aux jours concernés ; sans filtre, le fil
  // montre tout, comme avant. La story ouverte par un raccourci dépose
  // l'utilisateur ici, avec le filtre du raccourci appliqué.
  type Filtre =
    | { type: "periode"; periode: RaccourciPeriode }
    | { type: "jour"; cle: string }
    | { type: "categorie"; ambiance: string };
  const [filtre, setFiltre] = useState<Filtre | null>(null);
  // La story est générique : un raccourci de dates ou une ambiance, avec le
  // filtre à appliquer à la liste quand elle se ferme.
  const [story, setStory] = useState<{ entete: string; sortie: string; cartes: EvenementPublic[]; filtre: Filtre } | null>(null);
  const listeRef = useRef<HTMLElement | null>(null);
  const champDate = useRef<HTMLInputElement | null>(null);

  const evenementsFiltres = useMemo(() => {
    if (!filtre) return evenements;
    if (filtre.type === "jour") return evenements.filter((e) => cleJour(e.date_debut, e.fuseau) === filtre.cle);
    if (filtre.type === "categorie") return evenements.filter((e) => appartientAmbiance(e, filtre.ambiance));
    return evenements.filter((e) => appartientAuRaccourci(e, filtre.periode));
  }, [evenements, filtre]);

  const groupes = useMemo(() => grouperParJour(evenementsFiltres), [evenementsFiltres]);

  // Révélation progressive : un premier morceau rendu tout de suite, les
  // suivants s'ajoutent quand la sentinelle de fin de fil entre à l'écran.
  // Changer de mode repart du premier morceau (dans le clic, pas un effet).
  const [nombreAffiches, setNombreAffiches] = useState(TAILLE_MORCEAU);
  function changerMode(m: Mode) {
    setMode(m);
    setNombreAffiches(TAILLE_MORCEAU);
  }

  const groupesVisibles = useMemo(() => {
    let restant = nombreAffiches;
    const resultat: { jour: JourEvenements; evenements: EvenementPublic[] }[] = [];
    for (const g of groupes) {
      if (restant <= 0) break;
      const pris = g.evenements.slice(0, restant);
      if (pris.length > 0) resultat.push({ jour: g.jour, evenements: pris });
      restant -= pris.length;
    }
    return resultat;
  }, [groupes, nombreAffiches]);

  const total = evenementsFiltres.length;
  const affiches = groupesVisibles.reduce((n, g) => n + g.evenements.length, 0);
  const reste = total - affiches;

  // Retour d'une fiche événement : retrouver le fil où on l'avait laissé.
  // Pendant la consultation, le nombre de morceaux révélés et la position
  // de défilement sont persistés (sessionStorage). Au remontage du fil, si
  // la page précédente de la session est une fiche (le marqueur de parcours
  // « tw_trajet », posé par le Gabarit, n'a pas encore été mis à jour pour
  // cette page), on restaure les deux. Une visite fraîche de l'accueil —
  // arrivée d'ailleurs que d'une fiche — repart du haut, comme avant.
  const scrollARestaurer = useRef<number | null>(null);
  const nombreARestaurer = useRef(0);

  // Déclaré AVANT l'effet de persistance : au montage, la lecture des
  // valeurs sauvegardées doit précéder leur réécriture par l'état initial.
  useEffect(() => {
    let trajet: { actuel?: string | null } | null = null;
    try {
      trajet = JSON.parse(sessionStorage.getItem("tw_trajet") ?? "null") as { actuel?: string | null } | null;
    } catch {
      /* marqueur illisible : pas de restauration */
    }
    if (!trajet?.actuel?.startsWith("/evenements/")) return;
    let n = 0;
    let y = 0;
    try {
      n = Number(sessionStorage.getItem("tw_fil_nombre"));
      y = Number(sessionStorage.getItem("tw_fil_scroll"));
    } catch {
      /* stockage indisponible */
    }
    const raf = requestAnimationFrame(() => {
      if (Number.isFinite(n) && n > TAILLE_MORCEAU) {
        nombreARestaurer.current = n;
        setNombreAffiches(n);
      }
      if (Number.isFinite(y) && y > 0) scrollARestaurer.current = y;
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem("tw_fil_nombre", String(nombreAffiches));
    } catch {
      /* stockage indisponible : pas de restauration, le fil repart du haut */
    }
  }, [nombreAffiches]);

  useEffect(() => {
    let enAttente = false;
    const surDefilement = () => {
      if (enAttente) return;
      enAttente = true;
      requestAnimationFrame(() => {
        enAttente = false;
        try {
          sessionStorage.setItem("tw_fil_scroll", String(window.scrollY));
        } catch {
          /* stockage indisponible */
        }
      });
    };
    window.addEventListener("scroll", surDefilement, { passive: true });
    return () => window.removeEventListener("scroll", surDefilement);
  }, []);

  // Le défilement n'est appliqué que lorsque les morceaux restaurés sont
  // effectivement rendus (les cartes ont une hauteur fixe, flyer ou non :
  // la position retombe juste dès que le contenu est là).
  useEffect(() => {
    const y = scrollARestaurer.current;
    if (y === null) return;
    if (affiches >= Math.min(nombreARestaurer.current, total)) {
      scrollARestaurer.current = null;
      window.scrollTo(0, y);
    }
  }, [groupesVisibles, affiches, total]);

  const sentinelle = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = sentinelle.current;
    if (!el || reste <= 0) return;
    const obs = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting)) setNombreAffiches((n) => n + TAILLE_MORCEAU);
      },
      { rootMargin: "800px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [reste, groupesVisibles]);

  // Bandeau de dates = navigateur de jours : la case active suit le groupe
  // visible à l'écran (scrollspy), et toucher une case fait défiler le fil
  // jusqu'au groupe du jour.
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const jourActif = jourChoisi ?? jours.find((j) => j.aujourdhui)?.cle ?? jours[0]?.cle ?? null;
  const sections = useRef(new Map<string, HTMLElement>());
  const cibleDefilement = useRef<string | null>(null);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entrees) => {
        for (const e of entrees) {
          if (e.isIntersecting) {
            const cle = (e.target as HTMLElement).dataset.jour;
            if (cle) setJourChoisi(cle);
          }
        }
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    for (const el of sections.current.values()) obs.observe(el);
    return () => obs.disconnect();
  }, [groupesVisibles]);

  // Après un toucher de case dont le groupe n'était pas encore rendu, le
  // défilement a lieu dès que le groupe apparaît.
  useEffect(() => {
    const cle = cibleDefilement.current;
    if (!cle) return;
    const el = sections.current.get(cle);
    if (el) {
      cibleDefilement.current = null;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [groupesVisibles]);

  function allerAuJour(cle: string) {
    setJourChoisi(cle);
    cibleDefilement.current = cle;
    // Révéler le groupe entier s'il est au-delà du morceau déjà affiché.
    let cumul = 0;
    for (const g of groupes) {
      cumul += g.evenements.length;
      if (g.jour.cle === cle) break;
    }
    if (nombreAffiches < cumul) {
      setNombreAffiches(cumul);
    } else {
      const el = sections.current.get(cle);
      if (el) {
        cibleDefilement.current = null;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  // Raccourcis de dates (mobile) : au tap, la story s'ouvre si le raccourci
  // compte au moins SEUIL_STORY événements ; sinon — ou à la sortie de la
  // story — la liste filtrée s'affiche. Retoucher le raccourci actif retire
  // le filtre et ramène le fil complet.
  function allerALaListe() {
    window.setTimeout(() => listeRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }

  function appliquerFiltre(nouveau: Filtre | null, defiler = false) {
    setFiltre(nouveau);
    setNombreAffiches(TAILLE_MORCEAU);
    if (defiler) allerALaListe();
  }

  function toucherRaccourci(periode: RaccourciPeriode) {
    if (filtre?.type === "periode" && filtre.periode === periode) {
      appliquerFiltre(null);
      return;
    }
    const cartes = cartesStory(listeBase, periode);
    if (cartes.length >= SEUIL_STORY) {
      const meta = metaRaccourci(periode);
      setStory({ entete: meta.entete, sortie: meta.sortie, cartes, filtre: { type: "periode", periode } });
    } else {
      appliquerFiltre({ type: "periode", periode }, true);
    }
  }

  // Anneaux d'ambiance : même mécanique que les raccourcis — la story de
  // l'ambiance si elle a assez d'événements, sinon la liste filtrée.
  // Retoucher l'anneau de l'ambiance active retire le filtre.
  function toucherAmbiance(id: string) {
    if (filtre?.type === "categorie" && filtre.ambiance === id) {
      appliquerFiltre(null);
      return;
    }
    const def = defAmbiance(id);
    if (!def) return;
    const cartes = cartesAmbiance(listeBase, id);
    if (cartes.length >= SEUIL_STORY) {
      setStory({ entete: def.entete, sortie: def.sortie, cartes, filtre: { type: "categorie", ambiance: id } });
    } else {
      appliquerFiltre({ type: "categorie", ambiance: id }, true);
    }
  }

  // Rangée des catégories : pas de story, le tap filtre directement la liste.
  function toucherCategorie(id: string) {
    if (filtre?.type === "categorie" && filtre.ambiance === id) {
      appliquerFiltre(null);
      return;
    }
    appliquerFiltre({ type: "categorie", ambiance: id }, true);
  }

  function fermerStory(defiler = false) {
    if (story) appliquerFiltre(story.filtre, defiler);
    setStory(null);
  }

  function choisirDate(valeur: string) {
    if (!valeur) return;
    appliquerFiltre({ type: "jour", cle: valeur }, true);
  }

  // Libellé du jour choisi au calendrier, quand le filtre vient de là
  // (« Sat, Dec 26 »), repris du bandeau de dates calculé côté serveur.
  const jourFiltre = filtre?.type === "jour" ? jours.find((j) => j.cle === filtre.cle) : undefined;
  const libelleDateChoisie = jourFiltre ? libelleGroupeJour(jourFiltre) : filtre?.type === "jour" ? filtre.cle : null;
  const metaRaccourci = (p: RaccourciPeriode) => RACCOURCIS.find((r) => r.id === p)!;
  const libelleFiltre =
    filtre?.type === "periode"
      ? metaRaccourci(filtre.periode).bouton
      : filtre?.type === "categorie"
        ? (defAmbiance(filtre.ambiance)?.nomLong ?? null)
        : filtre?.type === "jour"
          ? libelleDateChoisie
          : null;

  // Le deuxième segment dit « All of Haiti » tant que le visiteur est en
  // Haïti (ou pas encore situé : le site y est ancré par défaut) ; ailleurs,
  // il dit simplement « All events ».
  const enHaiti = !position || position.pays === "HT" || zoneDePosition(position) === "haiti";
  const libelleTout = enHaiti ? "All of Haiti" : "All events";
  // Le segment « près de moi » nomme le lieu de référence (etiquettePosition).
  const nomLieu = position ? etiquettePosition(position) : null;
  const libelleProche = nomLieu ? `Near me · ${nomLieu}` : "Near me";

  return (
    <div className="flex flex-col">
      {/* Ordre visuel mobile (demande de Smith, 15 déc. 2026) : le carrousel
          vedette d'abord, puis le titre, puis dates et portée, puis le fil.
          Sur bureau, l'ordre historique reste : titre, dates/portée,
          carrousel, fil. L'ordre du DOM ne change pas ; seul l'ordre
          d'affichage flex suit la taille d'écran. */}
      <header className="order-2 max-w-[640px] lg:order-1">
        <h1
          style={{ fontFamily: '"Arial Black", Arial, Helvetica, sans-serif', letterSpacing: "-0.02em" }}
          className="mt-5 text-[33px] leading-[1.02] font-black text-balance text-[var(--nuit-texte)] lg:mt-2 lg:text-[60px]"
        >
          Partying <span className="text-[var(--accent-texte)]">in Haiti</span>
        </h1>
        <p className="mt-1.5 text-sm leading-snug text-[var(--nuit-muet)] lg:mt-2 lg:text-[17px]">What&apos;s on, and what&apos;s close to you.</p>
      </header>

      {/* Dates + portée, collées sous l'en-tête dès que la page défile (l'en-tête
          global, fixe, mesure 57 px bordure comprise en mobile, 65 px dès
          768 px) : le visiteur navigue dans le fil par jour, sans remonter
          en haut de la page. */}
      <div className="sticky top-[57px] z-30 order-3 -mx-[var(--page-px)] mt-3 border-b border-[var(--nuit-ligne)] bg-[rgba(13,11,9,0.92)] px-[var(--page-px)] pt-2.5 pb-2.5 backdrop-blur-lg md:top-[65px] lg:order-2 lg:mt-5 lg:pt-3 lg:pb-3">
      {/* Raccourcis de dates (mobile seulement) : « Ce soir », « Demain »,
          « Ce week-end » ouvrent la story (ou la liste filtrée quand le
          raccourci compte peu d'événements) ; « Une date… » ouvre le
          calendrier. Le bureau garde les pastilles de jours ci-dessous. */}
      {jours.length > 0 && (
        <div className="no-scrollbar -mx-[var(--page-px)] flex gap-2 overflow-x-auto px-[var(--page-px)] lg:hidden" role="group" aria-label="Raccourcis de dates">
          {RACCOURCIS.map((r) => {
            const actif = filtre?.type === "periode" && filtre.periode === r.id;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={actif}
                onClick={() => toucherRaccourci(r.id)}
                className={`shrink-0 cursor-pointer rounded-full px-4 py-2.5 text-sm whitespace-nowrap ${
                  actif
                    ? "bg-[var(--nuit-texte)] font-bold text-[var(--encre)]"
                    : "border border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] font-semibold text-[var(--nuit-texte)]"
                }`}
              >
                {r.bouton}
              </button>
            );
          })}
          {/* « Une date… » : le champ date natif couvre le bouton — le tap de
              l'utilisateur tombe directement dessus et ouvre le sélecteur du
              téléphone. Quand une date est active, le champ disparaît et le
              tap sur le bouton retire le filtre. */}
          <div className="relative shrink-0">
            <button
              type="button"
              aria-pressed={filtre?.type === "jour"}
              onClick={() => {
                if (filtre?.type === "jour") appliquerFiltre(null);
              }}
              className={`cursor-pointer rounded-full px-4 py-2.5 text-sm whitespace-nowrap ${
                filtre?.type === "jour"
                  ? "bg-[var(--nuit-texte)] font-bold text-[var(--encre)]"
                  : "border border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] font-semibold text-[var(--nuit-texte)]"
              }`}
            >
              {filtre?.type === "jour" ? `📅 ${libelleDateChoisie} ✕` : "📅 Une date…"}
            </button>
            {filtre?.type !== "jour" && (
              <input
                ref={champDate}
                type="date"
                aria-label="Choisir une date"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                onChange={(ev) => choisirDate(ev.target.value)}
              />
            )}
          </div>
        </div>
      )}

      {/* Bandeau de dates (bureau) : seuls les jours qui ont des événements. Chaque
          case fait défiler le fil jusqu'au groupe de ce jour. */}
      {jours.length > 0 && (
        <div className="no-scrollbar -mx-[var(--page-px)] hidden gap-2 overflow-x-auto px-[var(--page-px)] lg:flex" role="group" aria-label="Choose a day">
          {jours.map((j) => {
            const actif = j.cle === jourActif;
            return (
              <button
                key={j.cle}
                type="button"
                aria-pressed={actif}
                onClick={() => allerAuJour(j.cle)}
                className={`flex min-w-[56px] shrink-0 flex-col items-center rounded-2xl px-2.5 py-2 lg:min-w-[64px] lg:px-3 lg:py-2.5 ${
                  actif
                    ? "bg-[var(--nuit-texte)] text-[var(--encre)]"
                    : "cursor-pointer border border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] text-[var(--nuit-texte)]"
                }`}
              >
                <span className={`text-[10px] font-bold tracking-[0.12em] uppercase ${actif ? "text-[var(--encre2)]" : "text-[var(--nuit-muet)]"}`}>
                  {j.aujourdhui ? "Tonight" : j.nom}
                </span>
                <span className="mt-0.5 text-[17px] leading-none font-extrabold lg:mt-1 lg:text-[19px]">{j.numero}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Près de moi, ou tout le catalogue. */}
      <div className={`${jours.length > 0 ? "mt-2.5 lg:mt-3" : ""} flex rounded-full border border-[var(--nuit-ligne)] bg-[var(--nuit-carte2)] p-1`} role="group" aria-label="Near me or everywhere">
        <button type="button" aria-pressed={mode === "proche"} onClick={() => changerMode("proche")} className={mode === "proche" ? SEG_ON : SEG_OFF}>
          {mode === "proche" && (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 12.5l5 5L20 6.5" />
            </svg>
          )}
          {libelleProche}
        </button>
        <button type="button" aria-pressed={mode === "tout"} onClick={() => changerMode("tout")} className={mode === "tout" ? SEG_ON : SEG_OFF}>
          {mode === "tout" && (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 12.5l5 5L20 6.5" />
            </svg>
          )}
          {libelleTout}
        </button>
      </div>
      </div>

      {/* Carrousel vedette : sponsorisés et trending, en grand format (la
          bannière porte ses propres étiquettes FEATURED / TRENDING).
          Sur mobile, c'est la première chose que le visiteur voit. */}
      <section className="order-1 mt-4 lg:order-3 lg:mt-12">
        <BanniereAccueil panneaux={panneaux} email={email} />
      </section>

      {/* « Explorer par ambiance » (maquette fusion validée par Smith,
          15 déc. 2026) : anneaux façon stories, un par ambiance réelle du
          catalogue — compteurs et flyers représentatifs calculés côté
          serveur. Le tap ouvre la story de l'ambiance (ou la liste filtrée
          sous le seuil de story). */}
      {ambiances.length > 0 && (
        <section className="order-4 mt-8 lg:mt-11" aria-label="Explorer par ambiance">
          <h2 className="text-[13px] font-extrabold tracking-[2.2px] text-[var(--nuit-texte)] uppercase">Explorer par ambiance</h2>
          <div className="no-scrollbar -mx-[var(--page-px)] mt-4 flex gap-4 overflow-x-auto px-[var(--page-px)] pb-2">
            {ambiances.map((a) => {
              const actif =
                (filtre?.type === "categorie" && filtre.ambiance === a.id) ||
                (a.id === "ce-soir" && filtre?.type === "periode" && filtre.periode === "ce-soir");
              return (
                <button key={a.id} type="button" aria-pressed={actif} onClick={() => toucherAmbiance(a.id)} className="w-[70px] shrink-0 cursor-pointer text-center">
                  <span
                    className="relative mx-auto block h-[62px] w-[62px] rounded-full p-[3px]"
                    style={{ background: "conic-gradient(from 210deg, #F5A623, #FF5A3C, #F5A623)" }}
                  >
                    {a.flyer ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={flyerAllege(a.flyer, 128)} alt="" aria-hidden loading="lazy" decoding="async" className="h-full w-full rounded-full border-2 border-[var(--nuit-fond)] object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-[var(--nuit-fond)] bg-[var(--nuit-carte2)] font-[family-name:var(--font-display)] text-lg font-black text-[var(--accent)]">
                        {a.nom.charAt(0)}
                      </span>
                    )}
                    {a.live && (
                      <span className="absolute -bottom-[7px] left-1/2 -translate-x-1/2 rounded-md border-2 border-[var(--nuit-fond)] bg-[#FF3B30] px-1.5 py-px text-[8.5px] font-extrabold tracking-[1px] whitespace-nowrap text-white">
                        ● LIVE
                      </span>
                    )}
                  </span>
                  <span className={`mt-2.5 block text-[11.5px] font-bold ${actif ? "text-[var(--accent-texte)]" : "text-[var(--nuit-texte)]"}`}>{a.nom}</span>
                  <span className="block text-[10.5px] text-[var(--nuit-muet)]">
                    {a.id === "ce-soir" ? `${a.compte} événement${a.compte > 1 ? "s" : ""}` : `${a.compte} à venir`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Rangée des catégories, compteurs réels : le tap filtre la liste. */}
      {ambiances.some((a) => a.id !== "ce-soir") && (
        <section className="order-5 mt-6 lg:mt-8" aria-label="Catégories">
          <h2 className="text-[13px] font-extrabold tracking-[2.2px] text-[var(--nuit-texte)] uppercase">Catégories</h2>
          <div className="no-scrollbar -mx-[var(--page-px)] mt-3.5 flex gap-2 overflow-x-auto px-[var(--page-px)] pb-1">
            {ambiances
              .filter((a) => a.id !== "ce-soir")
              .map((a) => {
                const actif = filtre?.type === "categorie" && filtre.ambiance === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => toucherCategorie(a.id)}
                    className={`shrink-0 cursor-pointer rounded-full px-4 py-2.5 text-sm whitespace-nowrap ${
                      actif
                        ? "bg-[var(--nuit-texte)] font-bold text-[var(--encre)]"
                        : "border border-[var(--nuit-ligne)] bg-[var(--nuit-carte)] font-semibold text-[var(--nuit-texte)]"
                    }`}
                  >
                    {a.nomLong} · <span className={actif ? "text-[var(--encre)]" : "text-[var(--accent)]"}>{a.compte}</span>
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Le fil infini : tous les événements à venir, groupés par jour —
          ou seulement les jours du raccourci/date choisi sur mobile. */}
      <section ref={listeRef} className="order-6 mt-9 scroll-mt-[184px] lg:mt-12 lg:scroll-mt-[218px]">
        <div className="mb-3.5 flex items-baseline justify-between gap-3 lg:mb-5">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-black tracking-tight text-[var(--nuit-texte)] lg:text-[30px]">
            {libelleFiltre ?? (mode === "proche" ? "Near you" : libelleTout)}
          </h2>
          <span className="shrink-0 text-[13px] font-semibold text-[var(--nuit-muet)]">
            {total} event{total > 1 ? "s" : ""}
            {chargement ? " · loading…" : ""}
          </span>
        </div>
        {groupes.length === 0 ? (
          <p className="text-sm text-[var(--nuit-muet)]">No upcoming events for the moment.</p>
        ) : (
          <>
            {groupesVisibles.map((g) => (
              <section
                key={g.jour.cle}
                id={`jour-${g.jour.cle}`}
                data-jour={g.jour.cle}
                ref={(el) => {
                  if (el) sections.current.set(g.jour.cle, el);
                  else sections.current.delete(g.jour.cle);
                }}
                className="mt-8 scroll-mt-[184px] first:mt-0 lg:scroll-mt-[218px]"
                aria-label={libelleGroupeJour(g.jour)}
              >
                <div className="mb-3.5 flex items-baseline justify-between gap-3">
                  <h3 className="font-[family-name:var(--font-display)] text-[19px] font-black tracking-tight text-[var(--nuit-texte)] lg:text-[22px]">
                    {libelleGroupeJour(g.jour)}
                  </h3>
                  <span className="shrink-0 text-[13px] font-semibold text-[var(--nuit-muet)]">
                    {g.jour.compte} event{g.jour.compte > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
                  {g.evenements.map((e) => (
                    <Affiche key={e.id} evenement={e} large />
                  ))}
                </div>
              </section>
            ))}
            <div ref={sentinelle} aria-hidden="true" />
            {reste > 0 && (
              <p className="mt-6 text-center text-[13px] font-semibold text-[var(--nuit-muet)]">Loading more events…</p>
            )}
          </>
        )}
      </section>

      {/* Story plein écran d'un raccourci ou d'une ambiance : état
          d'interface par-dessus l'accueil. La fermer (✕ ou carte de
          sortie) applique son filtre à la liste ; la carte de sortie fait
          aussi défiler jusqu'à la liste. */}
      {story && (
        <StoryRaccourci
          entete={story.entete}
          evenements={story.cartes}
          libelleSortie={story.sortie}
          onFermer={() => fermerStory()}
          onSortie={() => fermerStory(true)}
        />
      )}
    </div>
  );
}
