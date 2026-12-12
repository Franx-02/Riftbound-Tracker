import { Injectable, inject } from '@angular/core';
import { CatalogService, Confianza } from './catalog.service';
import { CollectionMap, Finish } from './collection.service';
import { MappingOverridesService } from './mapping-overrides.service';
import { CardPrice, PricesService } from './prices.service';

/** Todo lo que hace falta para enseñar el precio de una carta. */
export interface CardPricing {
  idProduct: number | null;
  confianza: Confianza;
  motivo: string;
  /** Alguien del grupo eligió el producto a mano. */
  corregido: boolean;
  corregidoPor: string | null;
  /** Precio por copia (ver `precioDe`). null = sin datos: nunca es 0 €. */
  normal: number | null;
  foil: number | null;
  /** De dónde sale cada precio, para explicarlo en la ficha. */
  origen: { normal: OrigenPrecio; foil: OrigenPrecio };
  /** El resto de cifras de Cardmarket, para la ficha. */
  detalle: CardPrice | null;
}

/**
 * tendencia: la tendencia del día de Cardmarket, lo normal.
 * media7: la tendencia estaba muy por debajo de la oferta más barata (pasa con productos
 *   recién salidos, con pocas ventas) o de la media de 7 días, y se usa la media de los últimos 7 días.
 * foil: la carta solo existe en foil y la copia "normal" se valora a precio de foil.
 */
export type OrigenPrecio = 'tendencia' | 'media7' | 'foil' | null;

/**
 * Precio de una copia a partir de las cifras de Cardmarket. La tendencia manda, salvo
 * cuando es menos de la mitad de la oferta más barata: entonces no se puede comprar a ese
 * precio y la media de 7 días se acerca más a lo que vale (la Ahri de K/DA salía a 6,95 €
 * de tendencia con la más barata a 33 € y una media de 36,81 €). También cuando es menos
 * del 70 % de la media de 7 días: en cartas que bajan rápido la tendencia se queda muy por
 * debajo de lo que se vende (la misma Ahri, 16,90 € de tendencia con una media de 33,85 €).
 */
export function precioDe(
  tendencia: number | null | undefined,
  minimo: number | null | undefined,
  media7: number | null | undefined,
): { precio: number | null; origen: OrigenPrecio } {
  if (!tendencia) return { precio: null, origen: null };
  if (media7 && ((minimo && tendencia < minimo / 2) || tendencia < media7 * 0.7))
    return { precio: media7, origen: 'media7' };
  return { precio: tendencia, origen: 'tendencia' };
}

export interface CollectionValue {
  /** Suma de las copias que sí tienen precio. */
  total: number;
  /** Copias valoradas. */
  copiasValoradas: number;
  /** Cartas con al menos una copia sin precio, y cuántas copias son. No suman al total. */
  sinPrecio: { cardId: string; finish: Finish; copias: number }[];
  copiasSinPrecio: number;
  /** Guardadas pero ausentes del catálogo (ids de DotGG sin equivalente, tokens…). Aparte, para no mezclarlas. */
  fueraDeCatalogo: string[];
}

/**
 * Une el catálogo, el mapeo, las correcciones del grupo y los precios del día.
 * Los métodos leen signals, así que en una plantilla o un computed se recalculan solos.
 */
@Injectable({ providedIn: 'root' })
export class ValuationService {
  private readonly catalog = inject(CatalogService);
  private readonly prices = inject(PricesService);
  private readonly overrides = inject(MappingOverridesService);

  pricing(cardId: string): CardPricing {
    const mapeo = this.catalog.mapping(cardId);
    const manual = this.overrides.get(cardId);
    const idProduct = manual?.idProduct ?? mapeo.idProduct;
    const detalle = idProduct ? (this.prices.data()?.prices[idProduct] ?? null) : null;
    const foil = precioDe(detalle?.trendFoil, detalle?.lowFoil, detalle?.avg7Foil);
    let normal = precioDe(detalle?.trend, detalle?.low, detalle?.avg7);
    // Raras, épicas, showcase y promos solo existen en foil, pero el "+" las guarda como
    // normales y Cardmarket no da tendencia normal de casi ninguna: valen lo que la foil.
    if (normal.precio === null && foil.precio !== null && this.catalog.card(cardId)?.soloFoil) {
      normal = { precio: foil.precio, origen: 'foil' };
    }
    return {
      idProduct,
      // Una corrección manual la ha comprobado una persona: se trata como fiable.
      confianza: manual ? 'alta' : mapeo.confianza,
      motivo: manual ? `Corregido a mano por ${manual.by}` : mapeo.motivo,
      corregido: !!manual,
      corregidoPor: manual?.by ?? null,
      normal: normal.precio,
      foil: foil.precio,
      origen: { normal: normal.origen, foil: foil.origen },
      detalle,
    };
  }

  /** Precio de un producto concreto, para comparar candidatos al corregir. */
  productPrice(idProduct: number): CardPrice | null {
    return this.prices.data()?.prices[idProduct] ?? null;
  }

  value(cards: CollectionMap): CollectionValue {
    const salida: CollectionValue = {
      total: 0,
      copiasValoradas: 0,
      sinPrecio: [],
      copiasSinPrecio: 0,
      fueraDeCatalogo: [],
    };
    for (const [cardId, qty] of cards) {
      if (!this.catalog.card(cardId)) {
        salida.fueraDeCatalogo.push(cardId);
        continue;
      }
      const p = this.pricing(cardId);
      for (const finish of ['normal', 'foil'] as const) {
        const copias = qty[finish];
        if (!copias) continue;
        const precio = p[finish];
        if (precio === null) {
          salida.sinPrecio.push({ cardId, finish, copias });
          salida.copiasSinPrecio += copias;
        } else {
          salida.total += precio * copias;
          salida.copiasValoradas += copias;
        }
      }
    }
    return salida;
  }
}
