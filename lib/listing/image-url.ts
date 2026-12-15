/**
 * Flyers allégés : les flyers sont stockés tels qu'envoyés (jusqu'à 10 Mo). Pour l'affichage, on les fait passer
 * par l'optimiseur d'images du site (/_next/image) qui les réduit à la bonne largeur et les sert en WebP/AVIF.
 * Les largeurs doivent faire partie de la liste de Next : 64, 128, 256, 384, 640, 828, 1080.
 */
export type LargeurFlyer = 64 | 128 | 256 | 384 | 640 | 828 | 1080;

/** Seules les images du stockage public Supabase passent par l'optimiseur ; tout autre lien reste intact. */
export function flyerAllege(url: string | null | undefined, largeur: LargeurFlyer, qualite = 70): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith(".supabase.co") || !u.pathname.startsWith("/storage/v1/object/public/")) return url;
  } catch {
    return url;
  }
  return `/_next/image?url=${encodeURIComponent(url)}&w=${largeur}&q=${qualite}`;
}

/**
 * Version redimensionnée par la transformation d'images de Supabase Storage
 * (largeur 900, jamais agrandie), pour la story plein écran : le flyer y est
 * montré en grand, et l'original peut peser plusieurs Mo. Vérifié le
 * 15 déc. 2026 : le projet sert bien `/storage/v1/render/image/public/…`.
 * Renvoie undefined hors stockage Supabase public — l'appelant retombe alors
 * sur `flyerAllege` puis sur l'original (et sur erreur de chargement aussi).
 */
/**
 * Miniature du flyer pour l'extraction de sa couleur dominante (reflets
 * assortis au flyer, 15 déc. 2026) : la transformation Supabase en largeur
 * 64 — quelques Ko, chargée après le premier affichage, lue par un canvas
 * (le stockage public sert `Access-Control-Allow-Origin: *`, vérifié le
 * 15 déc. 2026). Même repli que `flyerStory` hors stockage Supabase public.
 */
export function flyerMiniature(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    const prefixe = "/storage/v1/object/public/";
    if (!u.hostname.endsWith(".supabase.co") || !u.pathname.startsWith(prefixe)) return undefined;
    const chemin = u.pathname.slice(prefixe.length);
    return `${u.origin}/storage/v1/render/image/public/${chemin}?width=64&quality=60`;
  } catch {
    return undefined;
  }
}

export function flyerStory(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    const prefixe = "/storage/v1/object/public/";
    if (!u.hostname.endsWith(".supabase.co") || !u.pathname.startsWith(prefixe)) return undefined;
    const chemin = u.pathname.slice(prefixe.length);
    return `${u.origin}/storage/v1/render/image/public/${chemin}?width=900&resize=contain&quality=80`;
  } catch {
    return undefined;
  }
}
