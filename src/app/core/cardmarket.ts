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
 * Una línea para pegar en Cardmarket: copias, nombre de la carta tal y como lo tiene
 * Cardmarket (sin coletillas nuestras como "(Alternate Art)") y su código a la derecha,
 * como piden en otros juegos con varias impresiones del mismo nombre.
 * Ejemplo: "2 Consult the Past OGN-083".
 */
export function lineaCardmarket(card: CatalogCard, copias: number): string {
  return `${copias} ${nombreBase(card.name)} ${card.cardId}`;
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
