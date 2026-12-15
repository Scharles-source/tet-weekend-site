"use client";

import { useEffect, useState } from "react";
import { COULEUR_REFLET_DEFAUT, couleurDominanteDepuisPixels, rgba, type CouleurRgb } from "@/lib/listing/couleur-flyer";
import { flyerAllege, flyerMiniature } from "@/lib/listing/image-url";

/**
 * Reflets assortis au flyer regardé (demande de Smith, 15 déc. 2026) : la
 * couleur dominante du flyer est extraite côté client, depuis sa miniature
 * (canvas), une fois l'image chargée — le premier affichage n'attend rien.
 * Le stockage public Supabase sert `Access-Control-Allow-Origin: *` : le
 * canvas est lisible. Tout échec (image en erreur, canvas illisible) garde
 * en silence l'orange du site. Les résultats sont mis en cache par URL :
 * le carrousel vedette revisite les mêmes flyers sans les réanalyser.
 */
const cache = new Map<string, CouleurRgb>();

export function useCouleurFlyer(url: string | null | undefined): CouleurRgb {
  // Dernière extraction terminée (pour l'URL qu'elle nomme) ; la couleur
  // affichée se dérive au rendu — cache d'abord, extraction ensuite,
  // orange du site tant que rien n'est prêt.
  const [extraction, setExtraction] = useState<{ url: string; couleur: CouleurRgb } | null>(null);

  useEffect(() => {
    if (!url || cache.has(url)) return;
    let annule = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (annule) return;
      try {
        const canvas = document.createElement("canvas");
        const taille = 32;
        canvas.width = taille;
        canvas.height = taille;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, taille, taille);
        const pixels = ctx.getImageData(0, 0, taille, taille).data;
        const dominante = couleurDominanteDepuisPixels(pixels);
        if (dominante) {
          cache.set(url, dominante);
          setExtraction({ url, couleur: dominante });
        }
      } catch {
        /* canvas illisible (CORS, format) : on garde la couleur par défaut */
      }
    };
    img.src = flyerMiniature(url) ?? flyerAllege(url, 64) ?? url;
    return () => {
      annule = true;
    };
  }, [url]);

  if (!url) return COULEUR_REFLET_DEFAUT;
  return cache.get(url) ?? (extraction?.url === url ? extraction.couleur : COULEUR_REFLET_DEFAUT);
}

/**
 * Halo du haut de la page événement : un dégradé radial très doux, teinté
 * de la couleur du flyer de l'événement, qui s'estompe vers le fond noir.
 * À placer en premier enfant d'un conteneur `relative` ; le contenu qui
 * suit doit être en `relative` pour passer au-dessus.
 */
export function HaloFlyer({ url }: { url: string | null | undefined }) {
  const couleur = useCouleurFlyer(url);
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-[430px]"
      style={{
        background: `radial-gradient(65% 100% at 50% 0%, ${rgba(couleur, 0.22)} 0%, ${rgba(couleur, 0.07)} 55%, transparent 78%)`,
        transition: "background 600ms ease",
      }}
    />
  );
}
