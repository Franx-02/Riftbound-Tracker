import { Injectable, computed, inject, signal } from '@angular/core';
import { collection, deleteDoc, doc, getDocsFromServer, setDoc } from 'firebase/firestore';
import { AuthService } from './auth.service';
import { DEMO, escribirDemo, leerDemo } from './demo';
import { db } from './firebase';
import { MAX_DESEO, MAX_NOTA, WishEntry, WishlistMap } from './wishlist.service';

/**
 * Listas de deseos aparte de la principal ("Para el mazo de Jinx", "Regalos"…). La
 * principal sigue en `users/{uid}/wishlist/{cardId}`, la que leen Intercambios y el resto
 * de pantallas; cada lista extra es un documento `users/{uid}/listas/{id}` =
 * { nombre, cartas: {cardId: {qty, nota?}}, actualizado }. Una lectura al entrar y una
 * escritura por cambio.
 */

/** La lista principal de deseos: la de siempre, la que ven Intercambios y el resto. */
export const PRINCIPAL = 'principal';
const CLAVE_LISTA = 'riftbound-lista-deseos';

/** La lista que se abre en Deseos (la última que se usó, aquí o desde un mazo). */
export function leerListaActiva(): string {
  try {
    return localStorage.getItem(CLAVE_LISTA) || PRINCIPAL;
  } catch {
    return PRINCIPAL;
  }
}

export function guardarListaActiva(id: string): void {
  try {
    localStorage.setItem(CLAVE_LISTA, id);
  } catch {
    // Sin almacenamiento, solo no se recuerda.
  }
}

/** Los mismos límites que firestore.rules. */
export const MAX_LISTAS = 20;
export const MAX_NOMBRE_LISTA = 60;
export const MAX_CARTAS_LISTA = 500;

export interface ListaDeseos {
  id: string;
  nombre: string;
  cartas: WishlistMap;
}

/**
 * Lo que una pantalla necesita de una lista de deseos, sea la principal o una extra.
 * WishlistService (la principal) ya lo cumple tal cual.
 */
export interface ListaActiva {
  entries(): WishlistMap;
  error(): string | null;
  loading(): boolean;
  get(cardId: string): WishEntry | undefined;
  add(cardId: string): void;
  adjust(cardId: string, delta: number): void;
  setNota(cardId: string, nota: string): void;
  remove(cardId: string): void;
}

interface Documento {
  nombre: string;
  cartas: Record<string, WishEntry>;
  actualizado: string;
}

@Injectable({ providedIn: 'root' })
export class ListasDeseosService {
  private readonly auth = inject(AuthService);

  readonly listas = signal<readonly ListaDeseos[]>([]);
  readonly error = signal<string | null>(null);
  readonly cargando = signal(false);
  private readonly uid = signal<string | null>(null);
  readonly lista = computed(() => this.uid() !== null);

  private carga: Promise<void> | null = null;
  private sesion: string | null = null;
  /** Guardados en cadena: el último cambio siempre llega el último. */
  private cola: Promise<unknown> = Promise.resolve();

  private comprobarSesion(): void {
    const uid = this.auth.user()?.uid ?? null;
    if (uid === this.sesion) return;
    this.sesion = uid;
    this.carga = null;
    this.listas.set([]);
    this.uid.set(null);
    this.error.set(null);
  }

  load(): Promise<void> {
    this.comprobarSesion();
    this.carga ??= this.cargar();
    return this.carga;
  }

  private async cargar(): Promise<void> {
    const uid = this.auth.user()?.uid;
    if (!uid) return;
    this.cargando.set(true);
    try {
      let brutas: [string, unknown][];
      if (DEMO) {
        brutas = Object.entries(leerDemo<Record<string, unknown>>(`listas-${uid}`, {}));
      } else {
        const snap = await getDocsFromServer(collection(db, 'users', uid, 'listas'));
        brutas = snap.docs.map((d) => [d.id, d.data()]);
      }
      if (this.sesion !== uid) return;
      const listas = brutas
        .map(([id, datos]) => normalizar(id, datos))
        .filter((l): l is ListaDeseos => !!l)
        .sort((a, b) => a.nombre.localeCompare(b.nombre));
      this.listas.set(listas);
      this.uid.set(uid);
      this.error.set(null);
    } catch (e) {
      this.carga = null;
      this.error.set(`No se pudieron cargar tus listas: ${mensaje(e)}`);
    } finally {
      this.cargando.set(false);
    }
  }

  /** Crea una lista vacía y devuelve su id, o null si no se puede. */
  crear(nombre: string): string | null {
    this.comprobarSesion();
    const uid = this.uid();
    const limpio = nombre.trim().slice(0, MAX_NOMBRE_LISTA);
    if (!uid) {
      this.error.set('Tus listas aún no se han cargado');
      return null;
    }
    if (!limpio) {
      this.error.set('Ponle un nombre a la lista');
      return null;
    }
    if (this.listas().length >= MAX_LISTAS) {
      this.error.set(`Como mucho ${MAX_LISTAS} listas`);
      return null;
    }
    const id = nuevoId();
    const nueva: ListaDeseos = { id, nombre: limpio, cartas: new Map() };
    this.cambiar(uid, id, nueva);
    return id;
  }

  borrar(id: string): void {
    this.comprobarSesion();
    const uid = this.uid();
    if (!uid || !this.porId(id)) return;
    this.cambiar(uid, id, null);
  }

  renombrar(id: string, nombre: string): void {
    const lista = this.porId(id);
    const limpio = nombre.trim().slice(0, MAX_NOMBRE_LISTA);
    const uid = this.uid();
    if (!uid || !lista || !limpio || limpio === lista.nombre) return;
    this.cambiar(uid, id, { ...lista, nombre: limpio });
  }

  private porId(id: string): ListaDeseos | undefined {
    return this.listas().find((l) => l.id === id);
  }

  /** Cambia una carta de una lista (null la quita). */
  private fijar(id: string, cardId: string, entry: WishEntry | null): void {
    const lista = this.porId(id);
    const uid = this.uid();
    if (!uid || !lista) {
      this.error.set('Esta lista aún no se ha cargado');
      return;
    }
    const clave = cardId.toUpperCase();
    const cartas = new Map(lista.cartas);
    if (entry) {
      if (!cartas.has(clave) && cartas.size >= MAX_CARTAS_LISTA) {
        this.error.set(`Una lista admite como mucho ${MAX_CARTAS_LISTA} cartas`);
        return;
      }
      cartas.set(clave, { ...entry, qty: Math.min(MAX_DESEO, Math.max(1, entry.qty)) });
    } else {
      cartas.delete(clave);
    }
    this.cambiar(uid, id, { ...lista, cartas });
  }

  /**
   * Pide en una lista varias cartas de una vez (lo que le falta a un mazo): sube cada una
   * a las copias pedidas sin bajar lo que ya se pedía. Un solo guardado.
   */
  pedirVarias(id: string, pedidos: ReadonlyMap<string, number>): void {
    const lista = this.porId(id);
    const uid = this.uid();
    if (!uid || !lista) {
      this.error.set('Esta lista aún no se ha cargado');
      return;
    }
    const cartas = new Map(lista.cartas);
    for (const [cardId, qty] of pedidos) {
      const clave = cardId.toUpperCase();
      const actual = cartas.get(clave);
      if (!actual && cartas.size >= MAX_CARTAS_LISTA) {
        this.error.set(`Una lista admite como mucho ${MAX_CARTAS_LISTA} cartas: no han cabido todas`);
        break;
      }
      cartas.set(clave, { ...actual, qty: Math.min(MAX_DESEO, Math.max(actual?.qty ?? 0, qty)) });
    }
    this.cambiar(uid, id, { ...lista, cartas });
  }

  /** Cambio optimista de una lista entera (null la borra): se deshace si falla. */
  private cambiar(uid: string, id: string, nueva: ListaDeseos | null): void {
    const anteriores = this.listas();
    const resto = anteriores.filter((l) => l.id !== id);
    this.listas.set(
      nueva ? [...resto, nueva].sort((a, b) => a.nombre.localeCompare(b.nombre)) : resto,
    );
    this.cola = this.cola
      .catch(() => {})
      .then(async () => {
        if (DEMO) {
          const todas = leerDemo<Record<string, Documento>>(`listas-${uid}`, {});
          if (nueva) todas[id] = documento(nueva);
          else delete todas[id];
          escribirDemo(`listas-${uid}`, todas);
        } else {
          const ref = doc(db, 'users', uid, 'listas', id);
          await (nueva ? setDoc(ref, documento(nueva)) : deleteDoc(ref));
        }
      })
      .then(() => this.error.set(null))
      .catch((e: unknown) => {
        if (this.uid() === uid) this.listas.set(anteriores);
        this.error.set(`No se pudo guardar la lista: ${mensaje(e)}`);
      });
  }

  /** La lista vista como ListaActiva, para la página de deseos. */
  vista(id: string): ListaActiva {
    const entries = () => this.porId(id)?.cartas ?? new Map<string, WishEntry>();
    const get = (cardId: string) => entries().get(cardId.toUpperCase());
    return {
      entries,
      error: () => this.error(),
      loading: () => this.cargando(),
      get,
      add: (cardId) => {
        if (!get(cardId)) this.fijar(id, cardId, { qty: 1 });
      },
      adjust: (cardId, delta) => {
        const actual = get(cardId);
        const qty = (actual?.qty ?? 0) + delta;
        this.fijar(id, cardId, qty > 0 ? { ...actual, qty } : null);
      },
      setNota: (cardId, nota) => {
        const actual = get(cardId);
        if (!actual) return;
        const limpia = nota.trim().slice(0, MAX_NOTA);
        if ((actual.nota ?? '') === limpia) return;
        this.fijar(id, cardId, { qty: actual.qty, ...(limpia ? { nota: limpia } : {}) });
      },
      remove: (cardId) => this.fijar(id, cardId, null),
    };
  }

  /** Para los tests: espera a que acaben los guardados. */
  flush(): Promise<unknown> {
    return this.cola.catch(() => {});
  }
}

function documento(l: ListaDeseos): Documento {
  const cartas: Record<string, WishEntry> = {};
  for (const [id, e] of l.cartas) cartas[id] = e.nota ? { qty: e.qty, nota: e.nota } : { qty: e.qty };
  return { nombre: l.nombre, cartas, actualizado: new Date().toISOString() };
}

/** Un documento escrito a mano o de otra versión podría traer basura: se descarta. */
function normalizar(id: string, datos: unknown): ListaDeseos | null {
  const d = (datos ?? {}) as Partial<Record<keyof Documento, unknown>>;
  if (typeof d.nombre !== 'string' || !d.nombre.trim()) return null;
  const cartas = new Map<string, WishEntry>();
  if (d.cartas && typeof d.cartas === 'object') {
    for (const [cardId, e] of Object.entries(d.cartas as Record<string, unknown>)) {
      const entrada = (e ?? {}) as Partial<Record<keyof WishEntry, unknown>>;
      const qty = Math.trunc(Number(entrada.qty));
      if (!Number.isFinite(qty) || qty < 1) continue;
      const w: WishEntry = { qty: Math.min(MAX_DESEO, qty) };
      if (typeof entrada.nota === 'string' && entrada.nota) w.nota = entrada.nota.slice(0, MAX_NOTA);
      cartas.set(cardId.toUpperCase(), w);
    }
  }
  return { id, nombre: d.nombre.slice(0, MAX_NOMBRE_LISTA), cartas };
}

function nuevoId(): string {
  return Date.now().toString(36) + Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, '0');
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));
