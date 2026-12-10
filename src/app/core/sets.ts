import { CatalogCard, CatalogSet } from './catalog.service';

/**
 * Lo que distingue a cada set a la vista: su color (el de sus sobres reales), si es un set
 * principal o de promos y especiales, un nombre corto y una carta de portada. Lo usan
 * Sobres y el selector de sets de Catálogo y Colección.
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

/**
 * Set principal: una expansión de verdad (Origins, Spiritforged…). Los de promos, los
 * mazos de inicio y las colecciones especiales (K/DA) van aparte, más pequeños.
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

/**
 * Portada elegida a mano de cada set: su carta estrella, casi siempre la Leyenda o la
 * unidad de arte completo más cotizada (diciembre de 2026). Si una desaparece del
 * catálogo, se elige sola con `puntosPortada`.
 */
export const PORTADA_SET: Record<string, string> = {
  OGN: 'OGN-303', // Ahri, Nine-Tailed Fox (overnumbered)
  SFD: 'SFD-225', // Irelia, Fervent (overnumbered)
  UNL: 'UNL-147A', // Baron Nashor (arte alternativo)
  VEN: 'VEN-189', // Akali, Rogue Assassin (overnumbered)
  RAD: 'RAD-175', // Evelynn, Agony's Embrace (overnumbered)
  OGS: 'OGS-019', // Master Yi, Wuju Bladesman
  KDA: 'KDA-003*', // Kai'Sa, Daughter of the Void
  PR: 'PR-202B', // Jinx, Rebel
  OPP: 'OPP-178A', // Poppy, Defender of the Meek (arte alternativo)
  JDG: 'JDG-111', // Heimerdinger, Inventor
  RWB: 'RWB-263A', // Teemo, Swift Scout
  SGN: 'SGN-001', // Lillia, Bashful Bloom
};

/** Orden de preferencia de la carta de portada: lo más vistoso primero. */
const RAREZA_PORTADA = ['Showcase', 'Epic', 'Rare', 'Promo', 'Uncommon', 'Common'];

/**
 * Cuánto se parece una carta a una buena portada (menos es mejor): una Leyenda o unidad
 * vertical de arte completo, de la rareza más alta. Runas y campos de batalla no: su arte
 * no dice nada del set.
 */
function puntosPortada(c: CatalogCard): number {
  const r = RAREZA_PORTADA.indexOf(c.rarity);
  return (
    (r < 0 ? RAREZA_PORTADA.length : r) * 10 +
    (c.type === 'Legend' ? 0 : 2) +
    (c.overnumbered ? 0 : 1) +
    (c.orientation === 'portrait' ? 0 : 5) +
    (c.signature ? 3 : 0) +
    (c.type === 'Rune' || c.type === 'Battlefield' ? 100 : 0) +
    (c.imgUrl ? 0 : 1000)
  );
}

/**
 * La carta que hace de portada de cada set: la de PORTADA_SET o, si falta, la que mejor
 * puntúa en `puntosPortada`. Siempre la misma, para que el selector no cambie solo.
 */
export function portadasDeSets(cartas: readonly CatalogCard[]): Map<string, CatalogCard> {
  const portadas = new Map<string, CatalogCard>();
  const puntos = puntosPortada;
  for (const c of cartas) {
    const elegida = PORTADA_SET[c.set];
    if (elegida === c.cardId && c.imgUrl) {
      portadas.set(c.set, c);
      continue;
    }
    // La elegida a mano ya está puesta: ninguna otra la quita.
    if (elegida && portadas.get(c.set)?.cardId === elegida) continue;
    const actual = portadas.get(c.set);
    if (
      !actual ||
      puntos(c) < puntos(actual) ||
      (puntos(c) === puntos(actual) && c.cardId < actual.cardId)
    ) {
      portadas.set(c.set, c);
    }
  }
  return portadas;
}
