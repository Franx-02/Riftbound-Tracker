import { CatalogCard } from './catalog.service';
import { CollectionMap } from './collection.service';
import { esCampo, esLeyenda, esRuna, nombreBase } from './mazos';

/**
 * Repetidas: lo que te sobra para jugar. Los umbrales son los límites de construcción de
 * un mazo: como mucho 3 copias de cada carta del mazo principal, y una sola Leyenda y un
 * solo campo de batalla de cada. Una copia más que eso ya es repetida.
 *
 * Las runas no cuentan: un mazo lleva hasta 12 de la misma, así que "sobrar" no aplica.
 * Los tokens tampoco, que no se juegan desde el mazo.
 */
export type TipoRepetida = 'carta' | 'leyenda' | 'campo';

/** Copias a partir de las cuales una carta es repetida. */
export const MINIMO_REPETIDA: Record<TipoRepetida, number> = { carta: 4, leyenda: 2, campo: 2 };

export const NOMBRE_TIPO_REPETIDA: Record<TipoRepetida, string> = {
  carta: 'Cartas',
  leyenda: 'Leyendas',
  campo: 'Campos de batalla',
};

const ORDEN_TIPO: Record<TipoRepetida, number> = { leyenda: 0, campo: 1, carta: 2 };

export interface VersionRepetida {
  card: CatalogCard;
  normal: number;
  foil: number;
}

export interface Repetida {
  /** Tipo y nombre (o cardId si se cuenta por versión): identifica la fila. */
  clave: string;
  nombre: string;
  tipo: TipoRepetida;
  /** Copias entre todas las versiones. */
  copias: number;
  /** Las que sobran: lo que pasa del máximo de un mazo (3, o 1 en Leyendas y campos). */
  sobran: number;
  /** De la que más copias tienes a la que menos. */
  versiones: VersionRepetida[];
}

/** De qué tipo es una carta para las repetidas, o null si no cuenta (runas, tokens). */
export function tipoRepetida(card: CatalogCard): TipoRepetida | null {
  if (esRuna(card) || card.supertype === 'Token') return null;
  if (esLeyenda(card)) return 'leyenda';
  if (card.type === 'Battlefield') return esCampo(card) ? 'campo' : null;
  return 'carta';
}

/**
 * Las cartas repetidas de una colección. Por defecto se cuenta por nombre, sumando las
 * versiones (normal, promo, alt art, firmada…): para jugar son la misma carta y el límite
 * de un mazo es por nombre. Con `porVersion`, cada código va por separado.
 */
export function repetidas(
  coleccion: CollectionMap,
  carta: (cardId: string) => CatalogCard | undefined,
  porVersion = false,
): Repetida[] {
  const grupos = new Map<string, Repetida>();
  for (const [cardId, q] of coleccion) {
    const copias = q.normal + q.foil;
    if (copias <= 0) continue;
    const card = carta(cardId);
    const tipo = card ? tipoRepetida(card) : null;
    if (!card || !tipo) continue;
    const nombre = nombreBase(card.name);
    const clave = `${tipo}|${porVersion ? card.cardId : nombre}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { clave, nombre: porVersion ? card.name : nombre, tipo, copias: 0, sobran: 0, versiones: [] };
      grupos.set(clave, g);
    }
    g.copias += copias;
    g.versiones.push({ card, normal: q.normal, foil: q.foil });
  }
  const salida: Repetida[] = [];
  for (const g of grupos.values()) {
    const minimo = MINIMO_REPETIDA[g.tipo];
    if (g.copias < minimo) continue;
    g.sobran = g.copias - (minimo - 1);
    g.versiones.sort(
      (a, b) => b.normal + b.foil - (a.normal + a.foil) || a.card.cardId.localeCompare(b.card.cardId),
    );
    salida.push(g);
  }
  return salida.sort(
    (a, b) =>
      ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo] ||
      b.sobran - a.sobran ||
      a.nombre.localeCompare(b.nombre),
  );
}

/**
 * Lo que valen las copias que sobran. Te quedas con las mejores, así que las que sobran
 * son las más baratas: se suman las `sobran` copias de menor precio entre todas las
 * versiones. Las copias sin precio no suman (nunca valen 0 €) y se cuentan aparte.
 */
export function valorSobrante(
  r: Repetida,
  precio: (cardId: string, foil: boolean) => number | null,
): { valor: number; sinPrecio: number } {
  const copias: (number | null)[] = [];
  for (const v of r.versiones) {
    for (let i = 0; i < v.normal; i++) copias.push(precio(v.card.cardId, false));
    for (let i = 0; i < v.foil; i++) copias.push(precio(v.card.cardId, true));
  }
  // Las de precio conocido, de más barata a más cara; las desconocidas al final: si
  // alguna de las que sobran es de esas, no se le inventa valor.
  copias.sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  let valor = 0;
  let sinPrecio = 0;
  for (const p of copias.slice(0, r.sobran)) {
    if (p === null) sinPrecio++;
    else valor += p;
  }
  return { valor: Math.round(valor * 100) / 100, sinPrecio };
}
