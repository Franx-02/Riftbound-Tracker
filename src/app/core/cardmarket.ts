import { CatalogCard } from './catalog.service';
import { nombreBase } from './mazos';

/**
 * Exportar a Cardmarket. Su API no da acceso nuevo y no se puede automatizar su web (ver
 * CLAUDE.md: nada de scraping), así que la lista de deseos se lleva a mano: en "Mis wants"
 * de Cardmarket se pega una lista, una carta por línea, y se añade con el botón "Add".
 */

/** Página de listas de deseos de Riftbound en Cardmarket, donde se pega la lista. */
export const URL_WANTS_CARDMARKET = 'https://www.cardmarket.com/es/Riftbound/Wants';

/** Cardmarket solo acepta 100 cartas de una vez en su formulario. */
export const MAX_LINEAS_CARDMARKET = 100;

/**
 * Sets cuyo nombre en el catálogo es el mismo que el de su expansión en Cardmarket.
 * Los de promos (OPP, PR, JDG…) y colecciones especiales (K/DA) se llaman distinto allí.
 */
const SETS_CON_NOMBRE_CARDMARKET = new Set(['OGN', 'OGS', 'SFD', 'UNL', 'VEN', 'RAD']);

/**
 * La expansión de Cardmarket entre paréntesis, o '' si no se sabe cómo se llama allí:
 * - Carta normal de un set normal: "(Origins)".
 * - Promo de un set normal (VEN-139A): "(Vendetta: Promos)", que es como Cardmarket llama a
 *   las expansiones de promos de cada set.
 * - Lo demás va sin set: mejor que Cardmarket elija la versión que meter una equivocada.
 */
function expansionCardmarket(card: CatalogCard): string {
  if (!SETS_CON_NOMBRE_CARDMARKET.has(card.set)) return '';
  return card.rarity === 'Promo' ? ` (${card.setName}: Promos)` : ` (${card.setName})`;
}

/**
 * Una línea en el formato de pegar de Cardmarket: copias, nombre de la carta tal y como
 * lo tiene Cardmarket (sin coletillas nuestras como "(Alternate Art)") y su expansión
 * entre paréntesis. Ejemplo: "2 Consult the Past (Origins)".
 */
export function lineaCardmarket(card: CatalogCard, copias: number): string {
  return `${copias} ${nombreBase(card.name)}${expansionCardmarket(card)}`;
}

/** Las líneas partidas en tandas de como mucho `MAX_LINEAS_CARDMARKET`. */
export function tandasCardmarket(
  peticiones: readonly { card: CatalogCard; copias: number }[],
): string[][] {
  const lineas = peticiones.filter((p) => p.copias > 0).map((p) => lineaCardmarket(p.card, p.copias));
  const tandas: string[][] = [];
  for (let i = 0; i < lineas.length; i += MAX_LINEAS_CARDMARKET) {
    tandas.push(lineas.slice(i, i + MAX_LINEAS_CARDMARKET));
  }
  return tandas;
}
