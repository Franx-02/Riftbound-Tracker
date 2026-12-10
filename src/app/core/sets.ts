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

/** Orden de preferencia de la carta de portada: lo más vistoso primero. */
const RAREZA_PORTADA = ['Showcase', 'Epic', 'Rare', 'Promo', 'Uncommon', 'Common'];

/**
 * La carta que hace de portada de cada set: la primera showcase vertical (sin firmar), o
 * si no hay, la de mayor rareza. Siempre la misma, para que el selector no cambie solo.
 */
export function portadasDeSets(cartas: readonly CatalogCard[]): Map<string, CatalogCard> {
  const portadas = new Map<string, CatalogCard>();
  const puntos = (c: CatalogCard) => {
    const r = RAREZA_PORTADA.indexOf(c.rarity);
    return (
      (r < 0 ? RAREZA_PORTADA.length : r) * 10 +
      (c.orientation === 'portrait' ? 0 : 5) +
      (c.signature || c.overnumbered ? 3 : 0) +
      (c.imgUrl ? 0 : 100)
    );
  };
  for (const c of cartas) {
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
