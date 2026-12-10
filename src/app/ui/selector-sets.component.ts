import { Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { CatalogService } from '../core/catalog.service';
import { colorSet, esSetPrincipal, nombreCortoSet, portadasDeSets } from '../core/sets';
import { ThumbPipe } from './pipes';

/** Cuántas cartas de un set tienes de cuántas (en Colección). */
export interface ProgresoSet {
  tengo: number;
  total: number;
}

interface TarjetaSet {
  id: string;
  nombre: string;
  color: string;
  portada: string | null;
  texto: string;
  /** Porcentaje completado, solo en Colección. */
  pct: number | null;
  principal: boolean;
}

/**
 * Selector de sets: tarjetas con el arte de la carta estrella de cada set, teñidas con su
 * color, en vez de un desplegable. Primero "Todos" y los sets principales, del más antiguo
 * al más nuevo; debajo, más pequeños, los de promos y especiales. En escritorio se reparten
 * en filas sin desplazamiento; en el móvil, una fila que se desliza sin barra. Con
 * `progreso` (Colección) cada tarjeta dice cuántas tienes y lleva barra; sin él
 * (Catálogo), cuántas cartas tiene el set. Pulsar el set elegido lo quita.
 */
@Component({
  selector: 'app-selector-sets',
  imports: [NgTemplateOutlet, ThumbPipe],
  template: `
    <div class="carril" role="group" aria-label="Filtrar por set">
      <div class="grupo principales">
        <button
          type="button"
          class="set todos"
          [class.elegido]="!elegido()"
          [attr.aria-pressed]="!elegido()"
          (click)="elegir.emit('')"
        >
          <span class="codigo">Todos</span>
          <span class="nombre">Todos los sets</span>
          <span class="cuenta">{{ textoTodos() }}</span>
          @if (pctTodos() !== null) {
            <span class="barra"><span [style.width.%]="pctTodos()"></span></span>
          }
        </button>
        @for (s of principales(); track s.id) {
          <ng-container *ngTemplateOutlet="tarjeta; context: { $implicit: s }" />
        }
      </div>
      @if (especiales().length) {
        <div class="grupo especiales">
          <span class="separador" aria-hidden="true">Promos y especiales</span>
          @for (s of especiales(); track s.id) {
            <ng-container *ngTemplateOutlet="tarjeta; context: { $implicit: s }" />
          }
        </div>
      }
    </div>

    <ng-template #tarjeta let-s>
      <button
        type="button"
        class="set"
        [class.especial]="!s.principal"
        [class.elegido]="elegido() === s.id"
        [style.--c]="s.color"
        [attr.aria-pressed]="elegido() === s.id"
        [attr.aria-label]="s.nombre + ', ' + s.texto"
        [title]="s.nombre"
        (click)="elegir.emit(elegido() === s.id ? '' : s.id)"
      >
        @if (s.portada) {
          <img class="fondo" [src]="s.portada | thumb: 300" alt="" loading="lazy" decoding="async" />
        }
        <span class="codigo">{{ s.id }}</span>
        <span class="nombre">{{ s.nombre }}</span>
        <span class="cuenta">{{ s.texto }}</span>
        @if (s.pct !== null) {
          <span class="barra"><span [style.width.%]="s.pct"></span></span>
        }
      </button>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    /* Escritorio: sin desplazamiento. Arriba "Todos" y los sets principales repartiéndose
       el ancho; debajo, más pequeñas, las promos y especiales. */
    .carril {
      display: grid;
      gap: 10px;
      padding: 4px 2px;
    }
    .grupo {
      display: flex;
      flex-wrap: wrap;
      align-items: stretch;
      gap: 10px;
    }
    .principales .set {
      flex: 1 1 140px;
      width: auto;
    }
    .set {
      --c: var(--accent);
      position: relative;
      flex: 0 0 auto;
      width: 156px;
      min-height: 108px;
      display: grid;
      align-content: end;
      justify-items: start;
      gap: 1px;
      padding: 10px 12px;
      border-radius: var(--radio);
      border: 1px solid color-mix(in srgb, var(--c) 55%, transparent);
      background:
        linear-gradient(
          180deg,
          color-mix(in srgb, var(--c) 25%, transparent) 0%,
          rgb(10 12 16 / 92%) 78%
        ),
        var(--surface);
      color: var(--text);
      text-align: left;
      overflow: hidden;
      isolation: isolate;
      scroll-snap-align: start;
      box-shadow: none;
      font-weight: 400;
      transition:
        transform 0.15s ease,
        box-shadow 0.2s ease,
        border-color 0.2s ease;
    }
    .set:hover:not(:disabled) {
      filter: none;
      transform: translateY(-2px);
      box-shadow: 0 8px 22px color-mix(in srgb, var(--c) 30%, transparent);
    }
    .set.elegido {
      border-color: var(--c);
      box-shadow:
        0 0 0 2px var(--c),
        0 8px 26px color-mix(in srgb, var(--c) 45%, transparent);
    }
    /* El arte de la portada, recortado por arriba y fundido con el color del set. */
    .fondo {
      position: absolute;
      inset: 0;
      z-index: -1;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 18%;
      opacity: 0.55;
      mask-image: linear-gradient(180deg, #000 0%, #000 35%, transparent 92%);
      transition: opacity 0.2s ease;
    }
    .set:hover .fondo,
    .set.elegido .fondo {
      opacity: 0.8;
    }
    .codigo {
      font-family: var(--fuente-marca);
      font-size: 1.35rem;
      letter-spacing: 0.08em;
      line-height: 1;
      color: #fff;
      text-shadow: 0 2px 10px rgb(0 0 0 / 80%);
    }
    .nombre {
      max-width: 100%;
      font-size: 0.8rem;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-shadow: 0 1px 6px rgb(0 0 0 / 90%);
    }
    .cuenta {
      font-size: 0.72rem;
      color: rgb(255 255 255 / 75%);
      font-variant-numeric: tabular-nums;
    }
    .barra {
      width: 100%;
      height: 4px;
      margin-top: 5px;
      border-radius: 999px;
      background: rgb(255 255 255 / 15%);
      overflow: hidden;
    }
    .barra span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--c), color-mix(in srgb, var(--c) 40%, #fff));
      transition: width 0.4s ease;
    }
    /* "Todos": dorado, sin arte, con los seis dominios asomando. */
    .set.todos {
      --c: var(--accent);
      flex: 0 1 128px;
      background:
        radial-gradient(80px 60px at 15% 0%, rgb(239 68 68 / 35%), transparent 70%),
        radial-gradient(80px 60px at 55% 0%, rgb(59 130 246 / 35%), transparent 70%),
        radial-gradient(80px 60px at 95% 0%, rgb(34 197 94 / 30%), transparent 70%),
        linear-gradient(180deg, rgb(251 211 77 / 12%), rgb(10 12 16 / 92%) 80%),
        var(--surface);
    }
    .set.todos .codigo {
      font-size: 1.15rem;
      color: var(--accent);
    }
    /* Promos y especiales: más pequeñas, que no compitan con los sets principales. */
    .set.especial {
      width: 124px;
      min-height: 88px;
      padding: 8px 10px;
    }
    .set.especial .codigo {
      font-size: 1rem;
    }
    .separador {
      flex: 0 0 auto;
      align-self: center;
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      font-size: 0.65rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
      padding: 0 2px;
      border-left: 1px solid var(--border-claro);
    }

    /* Móvil: no caben, así que van todas en una fila que se desliza con el dedo, sin
       barra de desplazamiento a la vista. */
    @media (max-width: 700px) {
      .carril {
        display: flex;
        align-items: stretch;
        gap: 10px;
        overflow-x: auto;
        padding: 4px 2px;
        scroll-snap-type: x proximity;
        scrollbar-width: none;
      }
      .carril::-webkit-scrollbar {
        display: none;
      }
      .grupo {
        display: contents;
      }
      .principales .set {
        flex: 0 0 auto;
        width: 132px;
      }
      .set {
        width: 132px;
        min-height: 96px;
      }
      .set.todos {
        flex: 0 0 auto;
        width: 108px;
      }
      /* En el móvil "Todos" ya lo dice todo: fuera el subtítulo, que no cabe. */
      .set.todos .nombre {
        display: none;
      }
      .set.especial {
        width: 112px;
        min-height: 84px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .set,
      .barra span {
        transition: none;
      }
    }
  `,
})
export class SelectorSetsComponent {
  private readonly catalog = inject(CatalogService);

  /** Set elegido ('' = todos). */
  readonly elegido = input('');
  /** Colección: cuántas tienes de cada set. Sin él, se enseña cuántas cartas tiene. */
  readonly progreso = input<ReadonlyMap<string, ProgresoSet> | null>(null);
  readonly elegir = output<string>();

  private readonly portadas = computed(() => portadasDeSets(this.catalog.cards()));

  /** Cartas de cada set tal como se ven en el catálogo (las promos unificadas aparte). */
  private readonly cuentas = computed(() => {
    const m = new Map<string, number>();
    for (const s of this.catalog.sets()) m.set(s.id, this.catalog.filter({ sets: [s.id] }).length);
    return m;
  });

  protected readonly tarjetas = computed<TarjetaSet[]>(() => {
    const progreso = this.progreso();
    // De izquierda a derecha, del más antiguo al más nuevo (a igual fecha, el más grande).
    const sets = [...this.catalog.sets()].sort(
      (a, b) => a.released.localeCompare(b.released) || b.count - a.count,
    );
    const tarjetas = sets.map((s) => {
      const p = progreso?.get(s.id);
      const total = this.cuentas().get(s.id) ?? s.count;
      return {
        id: s.id,
        nombre: nombreCortoSet(s.name),
        color: colorSet(s.id),
        portada: this.portadas().get(s.id)?.imgUrl || null,
        texto: p ? `${p.tengo}/${p.total} · ${pct(p)} %` : `${total} cartas`,
        pct: p ? pct(p) : null,
        principal: esSetPrincipal(s),
      };
    });
    return tarjetas;
  });

  protected readonly principales = computed(() => this.tarjetas().filter((t) => t.principal));
  protected readonly especiales = computed(() => this.tarjetas().filter((t) => !t.principal));

  private readonly sumaProgreso = computed(() => {
    const progreso = this.progreso();
    if (!progreso) return null;
    let tengo = 0;
    let total = 0;
    for (const s of this.catalog.sets()) {
      if (!esSetPrincipal(s)) continue;
      const p = progreso.get(s.id);
      if (p) {
        tengo += p.tengo;
        total += p.total;
      }
    }
    return { tengo, total };
  });

  protected readonly textoTodos = computed(() => {
    const p = this.sumaProgreso();
    if (p) return `${p.tengo}/${p.total} · ${pct(p)} %`;
    return `${this.catalog.filter({}).length} cartas`;
  });

  protected readonly pctTodos = computed(() => {
    const p = this.sumaProgreso();
    return p ? pct(p) : null;
  });
}

function pct(p: ProgresoSet): number {
  return p.total ? Math.floor((p.tengo / p.total) * 100) : 0;
}
