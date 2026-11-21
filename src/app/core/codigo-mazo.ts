/**
 * Códigos de mazo de Riftbound (los que comparten Riftmana y compañía): un texto en
 * base32 como "CMAAAAAAAAAQCAAB…". Dentro van varints, al estilo de los códigos de Legends
 * of Runeterra:
 *
 *   [cabecera]                        versión: 0x13 o 0x14.
 *   Para cantidad = 12, 11, …, 1:     [nº de grupos] y por grupo [nº de cartas, set, variante,
 *                                     cartas…]. Aquí van Leyenda, Campeón, mazo principal,
 *                                     runas y campos de batalla, todo junto.
 *   Para cantidad = 3, 2, 1:          lo mismo, con el banquillo.
 *   [1, set, variante, carta]         el Campeón elegido.
 *
 * Cada carta es su número en la versión 0x13 y, en la 0x14, un par [numeración, número]:
 * numeración 0 es la normal (OGN-169) y 1 la de las runas (RAD-R03), que a partir de
 * Spiritforged van aparte. El set es un índice por orden de salida (0 Origins, 1 Proving
 * Grounds, 3 Spiritforged, 4 Unleashed, 5 Vendetta, 6 Radiance); la variante 1 es la
 * impresión alternativa (sufijo A, o B en las runas). Deducido de códigos reales
 * contrastados con su lista: lo que no cuadre saldrá en `noEncontradas` en vez de romper.
 */

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Índice de set dentro del código → prefijo de nuestros cardId. */
export const SETS_CODIGO: Record<number, string> = {
  0: 'OGN',
  1: 'OGS',
  3: 'SFD',
  4: 'UNL',
  5: 'VEN',
  6: 'RAD',
};

/** Variante dentro del código → sufijo del cardId (las runas alternativas llevan B). */
const VARIANTES: Record<number, string> = { 0: '', 1: 'A' };
const VARIANTES_RUNA: Record<number, string> = { 0: '', 1: 'B' };

/** Numeración de la carta (solo en la versión 0x14) → prefijo del número. */
const NUMERACIONES: Record<number, string> = { 0: '', 1: 'R' };

/** Versiones del formato que sabemos leer. */
const VERSIONES = [0x13, 0x14];

export interface EntradaCodigo {
  /** cardId tal como lo usa el catálogo (OGN-166A) o, si el set no se conoce, "set 2 #15". */
  cardId: string;
  copias: number;
  /** Lo que la app no conoce no se puede resolver, pero se dice cuál era. */
  conocida: boolean;
}

export interface CodigoMazo {
  /** Leyenda, Campeón, principal, runas y campos, sin separar (el tipo de carta los separa). */
  cartas: EntradaCodigo[];
  banquillo: EntradaCodigo[];
  /** El Campeón elegido, si el código lo trae. */
  campeon: EntradaCodigo | null;
}

/** ¿Tiene pinta de código de mazo? Solo letras y dígitos 2-7, sin espacios, y largo. */
export function pareceCodigoMazo(texto: string): boolean {
  const t = texto.trim().replace(/=+$/, '');
  return t.length >= 24 && /^[A-Z2-7]+$/i.test(t);
}

export function base32aBytes(texto: string): Uint8Array {
  const limpio = texto.trim().toUpperCase().replace(/=+$/, '');
  const bytes: number[] = [];
  let acumulado = 0;
  let bits = 0;
  for (const ch of limpio) {
    const v = ALFABETO.indexOf(ch);
    if (v < 0) throw new Error(`Carácter raro en el código: "${ch}"`);
    acumulado = (acumulado << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acumulado >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

/** Lee todos los varints (7 bits por byte, el alto marca "sigue"). */
export function leerVarints(bytes: Uint8Array): number[] {
  const out: number[] = [];
  let n = 0;
  let desplazamiento = 0;
  for (const b of bytes) {
    n |= (b & 0x7f) << desplazamiento;
    desplazamiento += 7;
    if (!(b & 0x80)) {
      out.push(n);
      n = 0;
      desplazamiento = 0;
    }
  }
  return out;
}

function cardId(set: number, variante: number, numeracion: number, numero: number): EntradaCodigo {
  const prefijo = SETS_CODIGO[set];
  const letra = NUMERACIONES[numeracion];
  const sufijo = (letra === 'R' ? VARIANTES_RUNA : VARIANTES)[variante];
  if (!prefijo || letra === undefined || sufijo === undefined) {
    const detalle = [numeracion ? `numeración ${numeracion}` : '', variante ? `variante ${variante}` : '']
      .filter(Boolean)
      .join(', ');
    return { cardId: `set ${set} #${numero}${detalle ? ` (${detalle})` : ''}`, copias: 0, conocida: false };
  }
  // Las runas van a dos cifras (RAD-R03); lo demás a tres (OGN-095).
  const n = String(numero).padStart(letra === 'R' ? 2 : 3, '0');
  return { cardId: `${prefijo}-${letra}${n}${sufijo}`, copias: 0, conocida: true };
}

/**
 * Descodifica un código. Lanza si no es base32 o se queda sin datos a medias; lo que no se
 * reconozca (sets o variantes nuevos) sale con `conocida: false`.
 */
export function descodificarCodigoMazo(codigo: string): CodigoMazo {
  const v = leerVarints(base32aBytes(codigo));
  const version = v[0];
  if (!VERSIONES.includes(version)) {
    throw new Error(`versión ${version} del formato, que esta app no conoce`);
  }
  const conNumeracion = version >= 0x14;
  let i = 1;
  const siguiente = (): number => {
    if (i >= v.length) throw new Error('el código está incompleto');
    return v[i++];
  };
  const carta = (set: number, variante: number): EntradaCodigo => {
    const numeracion = conNumeracion ? siguiente() : 0;
    return cardId(set, variante, numeracion, siguiente());
  };
  const leerSecciones = (desde: number): EntradaCodigo[] => {
    const entradas: EntradaCodigo[] = [];
    for (let copias = desde; copias >= 1; copias--) {
      const grupos = siguiente();
      for (let g = 0; g < grupos; g++) {
        const n = siguiente();
        const set = siguiente();
        const variante = siguiente();
        for (let k = 0; k < n; k++) entradas.push({ ...carta(set, variante), copias });
      }
    }
    return entradas;
  };
  const cartas = leerSecciones(12);
  // Lo que cierra el código: [1, set, variante, carta] del Campeón elegido.
  const largoCampeon = conNumeracion ? 5 : 4;
  // El banquillo solo admite hasta 3 copias. Un código sin banquillo puede acabar aquí.
  const banquillo = i < v.length - largoCampeon ? leerSecciones(3) : [];
  let campeon: EntradaCodigo | null = null;
  if (v.length - i >= largoCampeon) {
    siguiente(); // siempre 1
    const set = siguiente();
    const variante = siguiente();
    campeon = { ...carta(set, variante), copias: 1 };
  }
  return { cartas, banquillo, campeon };
}

/**
 * El código convertido a la lista en texto que entiende `importarMazo`, para que la zona de
 * cada carta (Leyenda, runas, campos…) se decida igual que al pegar una lista.
 */
export function codigoATexto(codigo: string): string {
  const d = descodificarCodigoMazo(codigo);
  const linea = (e: EntradaCodigo) => `${e.copias} ${e.cardId}`;
  const cartas = d.cartas.map((e) => ({ ...e }));
  if (d.campeon) {
    // La copia del Campeón va dentro del mazo principal: se saca de ahí para la sección propia.
    const dentro = cartas.find((e) => e.cardId === d.campeon!.cardId);
    if (dentro) dentro.copias -= 1;
  }
  return [
    ...cartas.filter((e) => e.copias > 0).map(linea),
    ...(d.banquillo.length ? ['Sideboard:', ...d.banquillo.map(linea)] : []),
    ...(d.campeon ? ['Champion:', linea(d.campeon)] : []),
  ].join('\n');
}
