"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Mécanisme repris de NAP DJOB (couche homeSeo, décision de Smith) :
 * le contenu enfant est rendu côté serveur — il fait donc partie du HTML
 * initial que lisent les moteurs de recherche et les robots — puis il est
 * retiré du DOM dès le montage, quand l'application prend la page. Un
 * visiteur humain voit exactement l'accueil habituel, sans aucun
 * changement ; sans JavaScript, le contenu reste lisible en bas de page,
 * comme le shell enrichi de NAP DJOB sans JS.
 */
export function RetraitApresMontage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.remove();
  }, []);
  return <div ref={ref}>{children}</div>;
}
