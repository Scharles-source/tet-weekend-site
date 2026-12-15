"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { MapPin, X } from "lucide-react";
import { useCouleurFlyer } from "@/components/listing/RefletFlyer";
import { rgba } from "@/lib/listing/couleur-flyer";
import { formaterKicker } from "@/lib/listing/dates";
import { nomLieuAffiche } from "@/lib/listing/faits";
import { flyerAllege, flyerStory } from "@/lib/listing/image-url";
import type { EvenementPublic } from "@/lib/listing/types";

/**
 * Lecteur « story » plein écran des raccourcis de dates (demande de Smith,
 * 15 déc. 2026) : les événements de « Ce soir » / « Demain » / « Ce week-end »
 * défilent en plein écran, comme les stories que le public connaît déjà —
 * barres de progression, avance automatique (~5 s par carte), tap à droite
 * pour la suivante, tap à gauche pour la précédente, appui long pour figer.
 * La dernière carte est la carte de sortie : elle dépose l'utilisateur dans
 * la liste filtrée du raccourci. État d'interface seulement : aucune URL,
 * aucune donnée ne change.
 */
export function StoryRaccourci({
  entete,
  evenements,
  libelleSortie,
  onFermer,
  onSortie,
}: {
  /** En-tête du raccourci (« CE WEEK-END »). */
  entete: string;
  /** Cartes événement, déjà triées et plafonnées par l'appelant. */
  evenements: EvenementPublic[];
  /** Libellé de la carte de sortie (« Voir tout le week-end → »). */
  libelleSortie: string;
  /** ✕ : ferme la story (l'appelant applique le filtre du raccourci à la liste). */
  onFermer: () => void;
  /** Carte de sortie : ferme et montre la liste filtrée. */
  onSortie: () => void;
}) {
  // index === evenements.length → la carte de sortie.
  const [index, setIndex] = useState(0);
  const [pause, setPause] = useState(false);
  // Source d'image par événement : on tente la version redimensionnée par
  // Supabase, puis l'optimiseur du site, puis l'original.
  const [sources, setSources] = useState<Record<string, string>>({});
  const appuiLong = useRef<number | null>(null);
  const etaitLong = useRef(false);

  const total = evenements.length;
  const courant = index < total ? evenements[index] : undefined;
  // Reflet assorti au flyer de la carte en cours (15 déc. 2026) : une
  // teinte très douce de sa couleur dominante, par-dessus le fond flouté.
  const couleurReflet = useCouleurFlyer(courant?.flyer?.publicUrl);

  const sourceDe = useCallback(
    (e: EvenementPublic): string | undefined => {
      if (!e.flyer) return undefined;
      return sources[e.id] ?? flyerStory(e.flyer.publicUrl) ?? flyerAllege(e.flyer.publicUrl, 828) ?? e.flyer.publicUrl;
    },
    [sources],
  );

  const suivant = useCallback(() => {
    setPause(false);
    setIndex((i) => Math.min(i + 1, total));
  }, [total]);

  const precedent = useCallback(() => {
    setPause(false);
    setIndex((i) => Math.max(i - 1, 0));
  }, []);

  // Verrouiller le défilement de la page sous la story.
  useEffect(() => {
    const html = document.documentElement;
    const avant = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = avant;
    };
  }, []);

  // Précharger le flyer de la carte suivante : le défilement reste fluide.
  useEffect(() => {
    const prochain = evenements[index + 1];
    if (!prochain) return;
    const src = sourceDe(prochain);
    if (!src) return;
    const img = new Image();
    img.src = src;
  }, [index, evenements, sourceDe]);

  // Clavier : Échap ferme, flèches naviguent.
  useEffect(() => {
    const surTouche = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onFermer();
      if (ev.key === "ArrowRight") suivant();
      if (ev.key === "ArrowLeft") precedent();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [onFermer, suivant, precedent]);

  function debutAppui() {
    etaitLong.current = false;
    appuiLong.current = window.setTimeout(() => {
      etaitLong.current = true;
      setPause(true);
    }, 300);
  }

  function finAppui(ev: ReactPointerEvent<HTMLDivElement>) {
    if (appuiLong.current !== null) {
      window.clearTimeout(appuiLong.current);
      appuiLong.current = null;
    }
    if (etaitLong.current) {
      // L'appui long figeait la carte : relâcher reprend la lecture, sans naviguer.
      etaitLong.current = false;
      setPause(false);
      return;
    }
    const rect = ev.currentTarget.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    if (x < rect.width * 0.35) precedent();
    else suivant();
  }

  function appuiAnnule() {
    if (appuiLong.current !== null) {
      window.clearTimeout(appuiLong.current);
      appuiLong.current = null;
    }
    if (etaitLong.current) {
      etaitLong.current = false;
      setPause(false);
    }
  }

  function imageEnErreur(e: EvenementPublic) {
    if (!e.flyer) return;
    const actuelle = sourceDe(e);
    const repli = flyerAllege(e.flyer.publicUrl, 828) ?? e.flyer.publicUrl;
    if (actuelle === repli) {
      if (actuelle !== e.flyer.publicUrl) setSources((s) => ({ ...s, [e.id]: e.flyer!.publicUrl }));
      return;
    }
    setSources((s) => ({ ...s, [e.id]: repli }));
  }

  const lieu = courant ? [nomLieuAffiche(courant), courant.ville].filter(Boolean).join(" · ") || "Venue not listed" : "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Story ${entete}`}
      className="fixed inset-0 z-[80] flex flex-col bg-[#0C0A09] text-white select-none"
      onPointerDown={debutAppui}
      onPointerUp={finAppui}
      onPointerCancel={appuiAnnule}
      onPointerLeave={appuiAnnule}
      onContextMenu={(ev) => ev.preventDefault()}
    >
      {/* Fond : le flyer de la carte, flouté (même patron que la bannière) */}
      {courant?.flyer && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={flyerAllege(courant.flyer.publicUrl, 64)}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover brightness-[.4] blur-[30px]"
        />
      )}

      {/* Teinte du reflet : la couleur dominante du flyer en cours, à très
          faible opacité, qui suit les cartes en douceur (600 ms). */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ backgroundColor: rgba(couleurReflet, 0.14), transition: "background-color 600ms ease" }}
      />

      {/* Barres de progression : une par événement, la carte de sortie les montre toutes pleines */}
      <div className="relative flex gap-1.5 px-4 pt-4">
        {evenements.map((e, i) => (
          <div key={e.id} className="h-[3.5px] flex-1 overflow-hidden rounded-full bg-white/30">
            {i < index && <div className="h-full w-full bg-[var(--accent)]" />}
            {i === index && courant && (
              <div
                key={`${index}-${courant.id}`}
                className="story-progression h-full bg-[var(--accent)]"
                style={{ animationPlayState: pause ? "paused" : "running" }}
                onAnimationEnd={suivant}
              />
            )}
          </div>
        ))}
      </div>

      {/* En-tête : le raccourci, le compte, la fermeture */}
      <div className="relative flex items-center justify-between px-4 pt-3">
        <p className="text-[13px] font-bold tracking-[1.5px]">
          {entete} <span className="font-semibold text-white/60">· {total} événement{total > 1 ? "s" : ""}</span>
        </p>
        <button
          type="button"
          aria-label="Fermer la story"
          onClick={onFermer}
          onPointerDown={(ev) => ev.stopPropagation()}
          onPointerUp={(ev) => ev.stopPropagation()}
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white"
        >
          <X size={19} aria-hidden />
        </button>
      </div>

      {courant ? (
        <div className="relative flex flex-1 flex-col px-5 pt-2 pb-6">
          {/* Flyer en grand, jamais recadré */}
          <div className="flex flex-1 items-center justify-center py-3">
            {courant.flyer ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={courant.id}
                src={sourceDe(courant)}
                alt={courant.titre}
                draggable={false}
                onError={() => imageEnErreur(courant)}
                className="max-h-[46vh] w-auto max-w-full rounded-2xl object-contain shadow-[0_20px_44px_rgba(0,0,0,.55)]"
              />
            ) : (
              <div className="flex h-[38vh] w-[min(72vw,300px)] items-center justify-center rounded-2xl bg-white/10 px-5 text-center">
                <p className="font-[family-name:var(--font-display)] text-[24px] font-black">{courant.titre}</p>
              </div>
            )}
          </div>

          <p className="text-[12.5px] font-extrabold tracking-[2px] text-[#E9A13B] uppercase">
            {formaterKicker(courant.date_debut, courant.fuseau)}
          </p>
          <h2 className="mt-1.5 line-clamp-2 font-[family-name:var(--font-display)] text-[24px] leading-tight font-black">
            {courant.titre}
          </h2>
          <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[14.5px] text-[#E4E4EA]">
            <MapPin size={15} aria-hidden className="shrink-0" />
            <span className="truncate">{lieu}</span>
          </p>
          {courant.prix ? (
            <p className="mt-2 text-[14px] font-bold text-white">
              <span className="mr-2 text-[11px] font-bold tracking-[1.5px] text-white/60">ADMISSION</span>
              {courant.prix}
            </p>
          ) : null}
          <Link
            href={`/evenements/${courant.slug}`}
            onPointerDown={(ev) => ev.stopPropagation()}
            onPointerUp={(ev) => ev.stopPropagation()}
            className="mt-4 flex min-h-[52px] items-center justify-center rounded-2xl bg-[var(--accent)] text-[16px] font-bold text-[#1C1305] no-underline"
          >
            View event
          </Link>
          <div className="flex items-center justify-between pt-3 text-[11.5px] font-medium text-white/55">
            <span>‹ Précédent</span>
            <span>Appui long : pause</span>
            <span>Suivant ›</span>
          </div>
        </div>
      ) : (
        /* Carte de sortie : retour à la liste, filtrée sur le raccourci */
        <div className="relative flex flex-1 flex-col items-center justify-center px-8 pb-10 text-center">
          <p className="text-[13px] font-bold tracking-[2.5px] text-[#E9A13B]">{entete}</p>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-[28px] leading-tight font-black text-balance">
            C&apos;est tout pour {entete.toLowerCase()} — la suite est dans la liste.
          </h2>
          <button
            type="button"
            onClick={onSortie}
            onPointerDown={(ev) => ev.stopPropagation()}
            onPointerUp={(ev) => ev.stopPropagation()}
            className="mt-7 flex min-h-[54px] w-full max-w-[320px] cursor-pointer items-center justify-center rounded-2xl bg-[var(--accent)] px-5 text-[16px] font-bold text-[#1C1305]"
          >
            {libelleSortie}
          </button>
          <button
            type="button"
            onClick={precedent}
            onPointerDown={(ev) => ev.stopPropagation()}
            onPointerUp={(ev) => ev.stopPropagation()}
            className="mt-4 cursor-pointer text-[13.5px] font-semibold text-white/70"
          >
            ‹ Revoir la dernière carte
          </button>
        </div>
      )}
    </div>
  );
}
