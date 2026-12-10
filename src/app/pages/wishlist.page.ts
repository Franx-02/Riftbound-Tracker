import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { CatalogCard, CatalogService } from '../core/catalog.service';
import { CollectionService } from '../core/collection.service';
import { UsersService } from '../core/users.service';
import { ValuationService } from '../core/valuation.service';
import {
  MAX_DESEO,
  MAX_NOTA,
  Poseedor,
  WishEntry,
  WishlistService,
  faltan,
  quienTiene,
} from '../core/wishlist.service';
import { URL_WANTS_CARDMARKET, tandasCardmarket } from '../core/cardmarket';
import {
  ListaActiva,
  ListasDeseosService,
  MAX_LISTAS,
  MAX_NOMBRE_LISTA,
} from '../core/listas-deseos.service';
import { EurPipe, ThumbPipe } from '../ui/pipes';
import { CabeceraComponent } from '../ui/cabecera.component';

/** La lista principal de deseos: la de siempre, la que ven Intercambios y el resto. */
const PRINCIPAL = 'principal';
const CLAVE_LISTA = 'riftbound-lista-deseos';

function leerListaActiva(): string {
  try {
    return localStorage.getItem(CLAVE_LISTA) || PRINCIPAL;
  } catch {
    return PRINCIPAL;
  }
}

function guardarListaActiva(id: string): void {
  try {
    localStorage.setItem(CLAVE_LISTA, id);
  } catch {
    // Sin almacenamiento, solo no se recuerda.
  }
}

interface Fila {
  cardId: string;
  /** undefined si la carta ya no está en el catálogo. */
  card: CatalogCard | undefined;
  entry: WishEntry;
  tienes: number;
  faltan: number;
  /** Tendencia normal; si no la hay, la foil. null = sin precio. */
  precio: number | null;
}

/** Lista de deseos: lo que quieres, cuánto cuesta lo que falta y quién del grupo lo tiene. */
@Component({
  selector: 'app-wishlist-page',
  imports: [CabeceraComponent, RouterLink, EurPipe, ThumbPipe],
  template: `
    <main class="pagina">
      <app-cabecera
        titulo="Lista de deseos"
        subtitulo="Lo que quieres, cuánto cuesta lo que falta y quién del grupo lo tiene."
      />

      <!-- Listas de deseos: la principal (la que ven Intercambios y el resto) y las tuyas. -->
      <nav class="listas" aria-label="Listas de deseos">
        <button
          type="button"
          class="pestana"
          [class.activa]="activa() === PRINCIPAL"
          [attr.aria-pressed]="activa() === PRINCIPAL"
          (click)="activa.set(PRINCIPAL)"
        >
          Principal <span class="n">{{ wish.entries().size }}</span>
        </button>
        @for (l of listas.listas(); track l.id) {
          <button
            type="button"
            class="pestana"
            [class.activa]="activa() === l.id"
            [attr.aria-pressed]="activa() === l.id"
            (click)="activa.set(l.id)"
          >
            {{ l.nombre }} <span class="n">{{ l.cartas.size }}</span>
          </button>
        }
        @if (creando()) {
          <form class="nueva" (submit)="crearLista($event)">
            <input
              #nombreLista
              type="text"
              [maxLength]="maxNombreLista"
              placeholder="Nombre de la lista"
              aria-label="Nombre de la nueva lista"
              (input)="nombreNueva.set($any($event.target).value)"
              (keydown.escape)="creando.set(false)"
            />
            <button type="submit" [disabled]="!nombreNueva().trim()">Crear</button>
            <button type="button" class="secondary" (click)="creando.set(false)">Cancelar</button>
          </form>
        } @else {
          <button
            type="button"
            class="secondary nueva-lista"
            [disabled]="!listas.lista() || listas.listas().length >= maxListas"
            (click)="empezarLista()"
          >
            + Nueva lista
          </button>
        }
        @if (activa() !== PRINCIPAL) {
          <button type="button" class="secondary borrar-lista" (click)="borrarLista()">
            Borrar esta lista
          </button>
        }
      </nav>
      @if (listas.error()) {
        <p class="error" role="alert">{{ listas.error() }}</p>
      }

      @if (lista().error()) {
        <p class="error" role="alert">{{ lista().error() }}</p>
      }

      <section class="cifras" aria-label="Resumen">
        <div class="cifra principal">
          <span class="cifra-etiqueta">Coste de lo que falta</span>
          <span class="cifra-numero">{{ resumen().coste | eur: '—' }}</span>
          @if (resumen().sinPrecio) {
            <span class="cifra-pie">
              Sin contar {{ resumen().sinPrecio }}
              {{ resumen().sinPrecio === 1 ? 'carta sin precio' : 'cartas sin precio' }}
            </span>
          }
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta">Cartas en la lista</span>
          <span class="cifra-numero">{{ filas().length }}</span>
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta">Copias que faltan</span>
          <span class="cifra-numero">{{ resumen().copias }}</span>
        </div>
      </section>

      @if (tandas().length) {
        <!-- Cardmarket no deja sincronizar (API cerrada, nada de scraping): se copia y se pega. -->
        <section class="cardmarket" aria-label="Llevar a Cardmarket">
          <div class="cardmarket-texto">
            <strong>Llevar a Cardmarket</strong>
            <span class="muted">
              Copia lo que te falta y pégalo en "Mis wants" de Cardmarket, con el botón verde
              "Add".
              @if (tandas().length > 1) {
                Cardmarket acepta 100 cartas de una vez: pégalas por tandas.
              }
            </span>
            <!-- El pegado de Cardmarket no admite estado ni idioma por línea: se fijan después. -->
            <span class="muted">
              Después marca todas las cartas y, en <strong>Modificación masiva</strong>, pon
              estado mínimo <strong>Near Mint</strong> e idioma <strong>inglés</strong>: al
              pegarlas entran con cualquier estado (PO) y cualquier idioma.
            </span>
          </div>
          <div class="cardmarket-botones">
            @for (tanda of tandas(); track $index) {
              <button type="button" (click)="copiarTanda($index)">
                @if (copiada() === $index) {
                  Copiada
                } @else if (tandas().length > 1) {
                  Copiar tanda {{ $index + 1 }} ({{ tanda.length }})
                } @else {
                  Copiar para Cardmarket
                }
              </button>
            }
            <a
              class="boton-enlace"
              [href]="urlWants"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir mis wants ↗
            </a>
          </div>
        </section>
      }

      <section class="anadir">
        <label for="buscar-deseo">Añadir una carta</label>
        <input
          id="buscar-deseo"
          type="search"
          placeholder="Nombre o código (OGN-001)"
          autocomplete="off"
          [value]="texto()"
          (input)="texto.set($any($event.target).value)"
        />
        @if (resultados().length) {
          <ul class="resultados">
            @for (c of resultados(); track c.cardId) {
              <li>
                <img
                  [src]="c.imgUrl | thumb: 80"
                  alt=""
                  width="28"
                  height="39"
                  loading="lazy"
                  decoding="async"
                />
                <span class="resultado-nombre">
                  {{ c.name }} <span class="muted">· {{ c.cardId }} · {{ c.setName }}</span>
                </span>
                @if (lista().get(c.cardId)) {
                  <span class="en-lista">En la lista ✓</span>
                } @else {
                  <button type="button" class="secondary" (click)="anadir(c.cardId)">Añadir</button>
                }
              </li>
            }
          </ul>
        } @else if (texto().trim().length >= 2) {
          <p class="muted">No hay cartas con ese nombre o código.</p>
        }
      </section>

      @if (filas().length) {
        <section class="grupo">
          <button
            type="button"
            class="secondary"
            [disabled]="buscando() || !filas().length"
            (click)="buscarQuienTiene()"
          >
            {{
              buscando()
                ? 'Buscando…'
                : buscado()
                  ? 'Volver a buscar quién las tiene'
                  : 'Buscar quién las tiene'
            }}
          </button>
          @if (buscado() && !buscando()) {
            <span class="muted"
              >{{ otros().length }}
              {{ otros().length === 1 ? 'colección revisada' : 'colecciones revisadas' }}</span
            >
          } @else if (!buscado()) {
            <span class="muted nota-grupo"
              >Mira en las colecciones de los demás quién tiene copias.</span
            >
          }
        </section>
      }

      @if (lista().loading()) {
        <p class="muted">Cargando tu lista…</p>
      } @else if (!filas().length) {
        <div class="vacio">
          <p>Tu lista de deseos está vacía.</p>
          <p class="muted">
            Añade cartas con el buscador de arriba o desde su ficha en el
            <a routerLink="/catalogo">catálogo</a>.
          </p>
        </div>
      } @else {
        <ul class="lista">
          @for (f of filas(); track f.cardId) {
            <li class="fila" [class.conseguida]="f.faltan === 0">
              @if (f.card) {
                <a [routerLink]="['/carta', f.cardId]" class="miniatura">
                  <img
                    [src]="f.card.imgUrl | thumb: 120"
                    [alt]="f.card.name"
                    width="60"
                    height="84"
                    loading="lazy"
                  />
                </a>
              }
              <div class="info">
                <a [routerLink]="['/carta', f.cardId]" class="nombre">
                  {{ f.card?.name ?? f.cardId }}
                </a>
                <span class="muted">
                  {{ f.cardId }}
                  @if (f.card) {
                    · {{ f.card.setName }}
                  }
                </span>
                <span class="estado">
                  @if (f.faltan === 0) {
                    Ya la tienes ({{ f.tienes }}/{{ f.entry.qty }})
                  } @else {
                    Te faltan {{ f.faltan }} · tienes {{ f.tienes }} · {{ f.precio | eur }}
                    @if (f.precio !== null && f.faltan > 1) {
                      <span class="muted">(total {{ f.precio * f.faltan | eur }})</span>
                    }
                  }
                </span>
                <input
                  class="nota"
                  type="text"
                  [maxLength]="maxNota"
                  placeholder="Nota (foil, idioma, para qué mazo…)"
                  [value]="f.entry.nota ?? ''"
                  (change)="lista().setNota(f.cardId, $any($event.target).value)"
                />
                @if (buscado()) {
                  <div class="poseedores">
                    @for (p of poseedores().get(f.cardId) ?? []; track p.uid) {
                      <a class="chip" [routerLink]="['/coleccion', p.uid]">
                        {{ p.nombre }} · {{ copias(p) }}
                      </a>
                    } @empty {
                      <span class="muted">Nadie más del grupo la tiene.</span>
                    }
                  </div>
                }
              </div>
              <div class="cantidad">
                <span class="etiqueta">Quiero</span>
                <div class="pasos">
                  <button
                    type="button"
                    class="paso"
                    [attr.aria-label]="'Querer una copia menos de ' + (f.card?.name ?? f.cardId)"
                    (click)="lista().adjust(f.cardId, -1)"
                  >
                    −
                  </button>
                  <span class="n" aria-live="polite">{{ f.entry.qty }}</span>
                  <button
                    type="button"
                    class="paso"
                    [disabled]="f.entry.qty >= maxDeseo"
                    [attr.aria-label]="'Querer una copia más de ' + (f.card?.name ?? f.cardId)"
                    (click)="lista().adjust(f.cardId, 1)"
                  >
                    +
                  </button>
                </div>
                <button type="button" class="secondary quitar" (click)="lista().remove(f.cardId)">
                  Quitar
                </button>
              </div>
            </li>
          }
        </ul>
      }
    </main>
  `,
  styles: `
    .pagina {
      padding: var(--pad-pagina);
      max-width: 1000px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    .etiqueta {
      font-size: 0.8rem;
      color: var(--muted);
    }
    /* Pestañas de listas: una píldora por lista, la activa en dorado. */
    .listas {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .pestana {
      padding: 6px 14px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border-claro);
      color: var(--muted);
      box-shadow: none;
      font-size: 0.85rem;
    }
    .pestana.activa {
      background: var(--accent-suave);
      border-color: var(--accent);
      color: var(--accent);
    }
    .pestana .n {
      margin-left: 2px;
      opacity: 0.8;
      font-variant-numeric: tabular-nums;
    }
    .nueva-lista,
    .borrar-lista {
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 0.85rem;
    }
    .borrar-lista {
      margin-left: auto;
      color: var(--error);
    }
    .nueva {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .nueva input {
      width: 220px;
      max-width: 100%;
      padding: 6px 10px;
      font-size: 0.85rem;
    }
    .nueva button {
      padding: 6px 12px;
      font-size: 0.85rem;
    }
    .cardmarket {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 16px;
      padding: 12px 16px;
      border-radius: var(--radio);
      background: var(--surface);
      border: 1px solid var(--border);
    }
    .cardmarket-texto {
      display: grid;
      gap: 2px;
      flex: 1 1 280px;
      font-size: 0.9rem;
    }
    .cardmarket-texto .muted {
      font-size: 0.85rem;
    }
    .cardmarket-botones {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .boton-enlace {
      padding: 9px 14px;
      border-radius: var(--radio-s);
      border: 1px solid var(--border-claro);
      background: var(--surface-2);
      color: var(--text);
      font-size: 0.9rem;
      font-weight: 600;
      text-decoration: none;
    }
    .boton-enlace:hover {
      border-color: var(--accent);
      color: var(--text);
    }
    .anadir {
      display: grid;
      gap: 6px;
    }
    .anadir label {
      font-size: 0.9rem;
      color: var(--muted);
    }
    .resultados {
      list-style: none;
      margin: 0;
      padding: 0;
      border: 1px solid var(--border);
      border-radius: var(--radio-s);
      overflow: hidden;
    }
    .resultados li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 10px;
      border-top: 1px solid var(--border);
    }
    .resultados img {
      flex: none;
      width: 28px;
      height: auto;
      border-radius: 3px;
      background: var(--surface-2);
    }
    .resultado-nombre {
      flex: 1;
      min-width: 0;
    }
    .en-lista {
      flex: none;
      font-size: 0.85rem;
      color: var(--ok);
    }
    .nota-grupo {
      font-size: 0.85rem;
    }
    .resultados li:first-child {
      border-top: 0;
    }
    .resultados button {
      padding: 4px 12px;
    }
    .grupo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
    }
    .grupo p {
      flex-basis: 100%;
      margin: 0;
      font-size: 0.85rem;
    }
    .vacio {
      text-align: center;
      padding: 32px 16px;
    }
    .lista {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 8px;
    }
    .fila {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 12px;
      align-items: start;
      padding: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radio);
    }
    .fila.conseguida {
      opacity: 0.65;
    }
    .miniatura img {
      display: block;
      width: 60px;
      height: auto;
      border-radius: var(--radio-s);
    }
    .info {
      display: grid;
      gap: 4px;
      min-width: 0;
    }
    .nombre {
      font-weight: 600;
      color: var(--text);
      text-decoration: none;
    }
    .info > .muted {
      font-size: 0.8rem;
    }
    .estado {
      font-size: 0.9rem;
    }
    .nota {
      font-size: 0.85rem;
      padding: 4px 8px;
      max-width: 100%;
    }
    .poseedores {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 0.85rem;
    }
    .chip {
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--surface-2);
      color: var(--text);
      text-decoration: none;
    }
    .cantidad {
      display: grid;
      justify-items: center;
      gap: 4px;
    }
    .pasos {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .paso {
      width: 32px;
      height: 32px;
      padding: 0;
      display: grid;
      place-items: center;
      font-size: 1.1rem;
      line-height: 1;
      background: var(--surface-2);
      color: var(--text);
      border-color: var(--border-claro);
      box-shadow: none;
    }
    .paso:hover:not(:disabled) {
      filter: none;
      border-color: var(--accent);
    }
    .n {
      min-width: 2ch;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .quitar {
      padding: 4px 10px;
      font-size: 0.8rem;
    }

    @media (max-width: 600px) {
      .fila {
        grid-template-columns: auto minmax(0, 1fr);
      }
      .cantidad {
        grid-column: 1 / -1;
        grid-auto-flow: column;
        justify-content: start;
        align-items: center;
      }
    }
  `,
})
export class WishlistPage implements OnInit {
  protected readonly wish = inject(WishlistService);
  private readonly catalog = inject(CatalogService);
  private readonly col = inject(CollectionService);
  private readonly users = inject(UsersService);
  private readonly auth = inject(AuthService);
  private readonly valuation = inject(ValuationService);

  protected readonly listas = inject(ListasDeseosService);

  protected readonly maxDeseo = MAX_DESEO;
  protected readonly maxNota = MAX_NOTA;
  protected readonly maxNombreLista = MAX_NOMBRE_LISTA;
  protected readonly maxListas = MAX_LISTAS;
  protected readonly PRINCIPAL = PRINCIPAL;

  /** Lista que se está viendo: la principal o el id de una extra. Se recuerda. */
  protected readonly activa = signal(leerListaActiva());
  protected readonly creando = signal(false);
  protected readonly nombreNueva = signal('');

  /** La lista activa, sea la principal o una extra: la página trabaja siempre con esta. */
  protected readonly lista = computed<ListaActiva>(() => {
    const id = this.activa();
    // Si la lista recordada ya no existe (borrada en otro dispositivo), la principal.
    if (id === PRINCIPAL || !this.listas.listas().some((l) => l.id === id)) return this.wish;
    return this.listas.vista(id);
  });

  constructor() {
    effect(() => guardarListaActiva(this.activa()));
  }

  protected empezarLista(): void {
    this.nombreNueva.set('');
    this.creando.set(true);
    // El campo aparece en el siguiente ciclo: se le da el foco cuando ya existe.
    setTimeout(() => (document.querySelector('.nueva input') as HTMLInputElement | null)?.focus());
  }

  protected crearLista(ev: Event): void {
    ev.preventDefault();
    const id = this.listas.crear(this.nombreNueva());
    if (!id) return;
    this.creando.set(false);
    this.activa.set(id);
  }

  protected borrarLista(): void {
    const id = this.activa();
    const lista = this.listas.listas().find((l) => l.id === id);
    if (!lista) return;
    const n = lista.cartas.size;
    if (
      !confirm(
        `¿Borrar la lista "${lista.nombre}"${n === 1 ? ' y su carta' : n ? ` y sus ${n} cartas` : ''}? No se puede deshacer.`,
      )
    )
      return;
    this.listas.borrar(id);
    this.activa.set(PRINCIPAL);
  }
  protected readonly texto = signal('');
  protected readonly buscando = signal(false);
  protected readonly buscado = signal(false);

  protected readonly resultados = computed(() => {
    const t = this.texto().trim();
    return t.length < 2 ? [] : this.catalog.search(t, 8);
  });

  protected readonly filas = computed<Fila[]>(() => {
    const filas: Fila[] = [];
    for (const [cardId, entry] of this.lista().entries()) {
      const tienes = this.col.qty(cardId);
      const p = this.valuation.pricing(cardId);
      filas.push({
        cardId,
        card: this.catalog.card(cardId),
        entry,
        tienes: tienes.normal + tienes.foil,
        faltan: faltan(entry, tienes),
        precio: p.normal ?? p.foil,
      });
    }
    // Primero lo que falta, después lo conseguido; dentro, por nombre.
    return filas.sort(
      (a, b) =>
        Number(a.faltan === 0) - Number(b.faltan === 0) ||
        (a.card?.name ?? a.cardId).localeCompare(b.card?.name ?? b.cardId),
    );
  });

  protected readonly resumen = computed(() => {
    let coste = 0;
    let copias = 0;
    let conPrecio = 0;
    let sinPrecio = 0;
    for (const f of this.filas()) {
      if (!f.faltan) continue;
      copias += f.faltan;
      if (f.precio === null) {
        sinPrecio++;
      } else {
        coste += f.precio * f.faltan;
        conPrecio++;
      }
    }
    // Si nada de lo que falta tiene precio, no se enseña 0 €: sería mentir.
    return { coste: conPrecio || !copias ? coste : null, copias, sinPrecio };
  });

  protected readonly urlWants = URL_WANTS_CARDMARKET;
  /** Índice de la tanda recién copiada, para el "Copiada" del botón. */
  protected readonly copiada = signal<number | null>(null);

  /** Lo que falta, en el formato de pegar de Cardmarket y en tandas de 100. */
  protected readonly tandas = computed(() =>
    tandasCardmarket(
      this.filas().flatMap((f) => (f.card && f.faltan ? [{ card: f.card, copias: f.faltan }] : [])),
    ),
  );

  protected async copiarTanda(i: number): Promise<void> {
    const tanda = this.tandas()[i];
    if (!tanda) return;
    try {
      await navigator.clipboard.writeText(tanda.join('\n'));
      this.copiada.set(i);
      setTimeout(() => {
        if (this.copiada() === i) this.copiada.set(null);
      }, 2000);
    } catch {
      this.copiada.set(null);
    }
  }

  /** Los demás usuarios, sin uno mismo. */
  protected readonly otros = computed(() =>
    this.users.profiles().filter((p) => p.uid !== this.auth.user()?.uid),
  );

  protected readonly poseedores = computed<Map<string, Poseedor[]>>(() => {
    if (!this.buscado()) return new Map();
    const colecciones = this.otros()
      .map((p) => ({ uid: p.uid, nombre: p.displayName, cards: this.col.other(p.uid) }))
      .filter(
        (c): c is { uid: string; nombre: string; cards: NonNullable<typeof c.cards> } => !!c.cards,
      );
    return quienTiene(this.lista().entries().keys(), colecciones);
  });

  ngOnInit(): void {
    void this.wish.load();
    void this.listas.load();
    void this.users.loadProfiles();
  }

  protected anadir(cardId: string): void {
    // La búsqueda se queda abierta: es normal añadir varias versiones de la misma carta.
    this.lista().add(cardId);
  }

  protected copias(p: Poseedor): string {
    if (p.foil && p.normal) return `${p.normal} + ${p.foil} foil`;
    return p.foil ? `${p.foil} foil` : String(p.normal);
  }

  /** Lee la colección de cada miembro (la primera vez; "volver a buscar" las relee). */
  protected async buscarQuienTiene(): Promise<void> {
    this.buscando.set(true);
    try {
      await this.users.loadProfiles(true);
      const recargar = this.buscado();
      await Promise.all(this.otros().map((p) => this.col.loadOther(p.uid, recargar)));
      this.buscado.set(true);
    } finally {
      this.buscando.set(false);
    }
  }
}
