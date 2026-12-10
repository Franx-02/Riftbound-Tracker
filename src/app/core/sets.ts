import { CatalogSet } from './catalog.service';

/**
 * Lo que distingue a cada set a la vista: su color (el de sus sobres reales), un emblema
 * propio, si es un set principal o de promos y especiales, y un nombre corto. Lo usan
 * Sobres y el selector de sets de Catálogo y Colección.
 *
 * Los emblemas son dibujos nuestros inspirados en el tema de cada set, no sus logos: los
 * logos son marcas de Riot y la app no usa logos ni marcas suyas.
 */

/** Color de cada set, como sus sobres. Los que no están, gris. */
export const COLOR_SET: Record<string, string> = {
  OGN: '#1f3f8f',
  SFD: '#b9a070',
  UNL: '#7c2fa6',
  VEN: '#b3123a',
  RAD: '#6fa8dc',
  OGS: '#2f8f6a',
  KDA: '#d9468f',
  PR: '#c98a1b',
  OPP: '#8a6d2b',
  JDG: '#5b6b8c',
  RWB: '#3a8fb7',
  SGN: '#4f9a52',
};

export function colorSet(setId: string): string {
  return COLOR_SET[setId] ?? '#6b7280';
}

/** Estrella de las promos (también la de los sets que no tienen emblema propio). */
const ESTRELLA = 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z';

/**
 * Emblema de cada set: trazos para un viewBox de 24 × 24, sin relleno.
 * Origins una grieta, Spiritforged una llama sobre un yunque, Unleashed zarpazos,
 * Vendetta espadas cruzadas, Radiance un sol, Proving Grounds un escudo, K/DA notas
 * musicales, Worlds un trofeo, Secret Garden una flor y las promos una estrella.
 */
export const EMBLEMA_SET: Record<string, string> = {
  OGN: 'M12 2.5a9.5 9.5 0 1 0 0 19a9.5 9.5 0 1 0 0-19M12 5.5c-2.6 3.6-2.6 9.4 0 13c2.6-3.6 2.6-9.4 0-13',
  SFD: 'M12 3c2.5 3 4.5 5 4.5 8.2a4.5 4.5 0 0 1-9 0c0-1.8.9-3 1.9-3.9c0 1.6.8 2.6 1.9 2.9c-.3-2.6.1-4.8.7-7.2M5 18.5h14M8 21h8',
  UNL: 'M6.5 3.5c1.6 5 1.2 11-2 17M12 2.5c1.4 6 1 12.5-1.2 19M17.5 3.5c1.6 5 1.2 11-2 17',
  VEN: 'M5 5l14 14M19 5L5 19M3.5 8.5l5-5M15.5 20.5l5-5M20.5 8.5l-5-5M8.5 20.5l-5-5',
  RAD: 'M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M4.9 4.9l2.5 2.5M16.6 16.6l2.5 2.5M19.1 4.9l-2.5 2.5M7.4 16.6l-2.5 2.5M8.5 12a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0',
  OGS: 'M12 2.5l7.5 3v6.2c0 4.5-3.2 8-7.5 9.8c-4.3-1.8-7.5-5.3-7.5-9.8V5.5zM12 7v9M8.5 11.5h7',
  KDA: 'M9 18V5.5l11-2.5v13M9 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M20 16a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M9 9.5l11-2.5',
  RWB: 'M8 3.5h8v5.5a4 4 0 0 1-8 0zM8 5.5H5a3 3 0 0 0 3 4.5M16 5.5h3a3 3 0 0 1-3 4.5M12 13v4M8.5 21h7M10 17h4',
  SGN: 'M12 21.5V10M12 10c-4.5 0-7-3-7-6.5c4.5 0 7 3 7 6.5zM12 13.5c4.5 0 7-3 7-6.5c-4.5 0-7 3-7 6.5z',
  PR: ESTRELLA,
  OPP: ESTRELLA,
  JDG: ESTRELLA,
};

/**
 * Icono oficial de cada set: su arte de presentación, recortado en cuadrado y guardado en
 * public/sets por tools/iconos-sets.mts. Los sets sin él usan su emblema (EMBLEMA_SET).
 */
export const IMAGEN_SET: Record<string, string> = {
  OGN: '/sets/OGN.webp',
  SFD: '/sets/SFD.webp',
  UNL: '/sets/UNL.webp',
  VEN: '/sets/VEN.webp',
  RAD: '/sets/RAD.webp',
};

export function emblemaSet(setId: string): string {
  return EMBLEMA_SET[setId] ?? ESTRELLA;
}

/** Emblema de "Todos los sets": tres cartas en abanico. */
export const EMBLEMA_TODOS =
  'M9.5 4.5h7a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 8 17V6a1.5 1.5 0 0 1 1.5-1.5M5.5 7.5L8 7M5 8.5v9a1.5 1.5 0 0 0 1.5 1.5H8M18 7.5l1-.2a1.5 1.5 0 0 1 1.5 1.5v9';

/**
 * Set principal: una expansión de verdad (Origins, Spiritforged…). Los de promos, los
 * mazos de inicio y las colecciones especiales (K/DA) van aparte, después.
 */
export function esSetPrincipal(s: CatalogSet): boolean {
  return !/promo|bundle|judge/i.test(s.name) && s.count >= 100;
}

/** "Riftbound Organized Play Promotional Cards" -> "Organized Play Promos". */
export function nombreCortoSet(nombre: string): string {
  const corto = nombre
    .replace(/^Riftbound\s+(x\s+)?/i, '')
    .replace(/Promotional Cards/i, 'Promos')
    .trim();
  return corto || nombre;
}
