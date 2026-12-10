import { Component, computed, inject, input, output } from '@angular/core';
import { CatalogService } from '../core/catalog.service';
import {
  EMBLEMA_TODOS,
  IMAGEN_SET,
  colorSet,
  emblemaSet,
  esSetPrincipal,
  nombreCortoSet,
} from '../core/sets';

/** Cuántas cartas de un set tienes de cuántas (en Colección). */
export interface ProgresoSet {
  tengo: number;
  total: number;
}

interface TarjetaSet {
  id: string;
  nombre: string;
  color: string;
  emblema: string;
  /** Icono oficial del set, si lo hay. */
  imagen: string | null;
  texto: string;
  /** Porcentaje completado, solo en Colección. */
  pct: number | null;
  principal: boolean;
}

/**
 * Selector de sets: una sola fila de tarjetas compactas, una por set, con su emblema en el
 * color del set. Primero "Todos", luego los sets principales del más antiguo al más nuevo
 * y, tras una raya, los de promos y especiales. En escritorio caben todas sin
 * desplazamiento; en el móvil la fila se desliza con el dedo, sin barra. Con `progreso`
 * (Colección) cada tarjeta dice cuántas tienes y lleva barra; sin él (Catálogo), cuántas
 * cartas tiene el set. Pulsar el set elegido lo quita.
 */
@Component({
  selector: 'app-selector-sets',
  template: `
    <div class="fila" role="group" aria-label="Filtrar por set">
      <button
        type="button"
        class="set todos"
        [class.elegido]="!elegido()"
        [attr.aria-pressed]="!elegido()"
        title="Todos los sets"
        (click)="elegir.emit('')"
      >
        <svg class="emblema" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="emblemaTodos" /></svg>
        <span class="codigo">Todos</span>
        <span class="cuenta">{{ textoTodos() }}</span>
        @if (pctTodos() !== null) {
          <span class="barra"><span [style.width.%]="pctTodos()"></span></span>
        }
      </button>
      @for (s of tarjetas(); track s.id; let i = $index) {
        @if (!s.principal && (i === 0 || tarjetas()[i - 1].principal)) {
          <span class="raya" aria-hidden="true"></span>
        }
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
          @if (s.imagen) {
            <img class="icono" [src]="s.imagen" alt="" width="40" height="40" decoding="async" />
          } @else {
            <svg class="emblema" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="s.emblema" /></svg>
          }
          <span class="codigo">{{ s.id }}</span>
          <span class="cuenta">{{ s.texto }}</span>
          @if (s.pct !== null) {
            <span class="barra"><span [style.width.%]="s.pct"></span></span>
          }
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .fila {
      display: flex;
      align-items: stretch;
      gap: 6px;
      padding: 3px 2px;
    }
    .set {
      --c: var(--accent);
      position: relative;
      flex: 1 1 0;
      min-width: 0;
      display: grid;
      justify-items: center;
      align-content: center;
      gap: 2px;
      padding: 8px 4px 7px;
      border-radius: var(--radio-s);
      border: 1px solid color-mix(in srgb, var(--c) 45%, transparent);
      background:
        radial-gradient(
          70px 50px at 50% 0%,
          color-mix(in srgb, var(--c) 40%, transparent),
          transparent 75%
        ),
        linear-gradient(180deg, color-mix(in srgb, var(--c) 14%, var(--surface)), var(--surface));
      color: var(--text);
      box-shadow: none;
      font-weight: 400;
      text-align: center;
      transition:
        transform 0.15s ease,
        box-shadow 0.2s ease,
        border-color 0.2s ease;
    }
    .set:hover:not(:disabled) {
      filter: none;
      transform: translateY(-2px);
      box-shadow: 0 6px 18px color-mix(in srgb, var(--c) 35%, transparent);
    }
    .set.elegido {
      border-color: var(--c);
      box-shadow:
        0 0 0 2px var(--c),
        0 6px 20px color-mix(in srgb, var(--c) 45%, transparent);
    }
    .emblema {
      width: 26px;
      height: 26px;
      fill: none;
      stroke: color-mix(in srgb, var(--c) 55%, #fff);
      stroke-width: 1.6;
      stroke-linecap: round;
      stroke-linejoin: round;
      filter: drop-shadow(0 0 6px color-mix(in srgb, var(--c) 70%, transparent));
    }
    /* Icono oficial del set: su arte en un círculo con el color del set alrededor. */
    .icono {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid color-mix(in srgb, var(--c) 70%, #fff);
      box-shadow: 0 0 10px color-mix(in srgb, var(--c) 60%, transparent);
      background: var(--surface-2);
    }
    .codigo {
      font-family: var(--fuente-marca);
      font-size: 0.95rem;
      letter-spacing: 0.08em;
      line-height: 1.1;
    }
    .cuenta {
      max-width: 100%;
      font-size: 0.66rem;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .barra {
      width: 80%;
      height: 3px;
      margin-top: 2px;
      border-radius: 999px;
      background: rgb(255 255 255 / 12%);
      overflow: hidden;
    }
    .barra span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: color-mix(in srgb, var(--c) 60%, #fff);
      transition: width 0.4s ease;
    }
    .set.todos {
      --c: var(--accent);
    }
    .set.todos .codigo {
      color: var(--accent);
    }
    /* Promos y especiales: algo más estrechas y apagadas, que no compitan con los sets. */
    .set.especial {
      flex-grow: 0.75;
      opacity: 0.9;
    }
    .set.especial .emblema {
      width: 20px;
      height: 20px;
    }
    .raya {
      flex: 0 0 1px;
      margin: 8px 2px;
      background: var(--border-claro);
    }

    /* Móvil: las trece no caben, así que la fila se desliza con el dedo, sin barra. */
    @media (max-width: 700px) {
      .fila {
        overflow-x: auto;
        scroll-snap-type: x proximity;
        scrollbar-width: none;
      }
      .fila::-webkit-scrollbar {
        display: none;
      }
      .set {
        flex: 0 0 76px;
        scroll-snap-align: start;
      }
      .set.especial {
        flex: 0 0 68px;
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

  protected readonly emblemaTodos = EMBLEMA_TODOS;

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
        emblema: emblemaSet(s.id),
        imagen: IMAGEN_SET[s.id] ?? null,
        texto: p ? `${p.tengo}/${p.total}` : `${total}`,
        pct: p ? pct(p) : null,
        principal: esSetPrincipal(s),
      };
    });
    return [...tarjetas.filter((t) => t.principal), ...tarjetas.filter((t) => !t.principal)];
  });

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
    if (p) return `${p.tengo}/${p.total}`;
    return `${this.catalog.filter({}).length}`;
  });

  protected readonly pctTodos = computed(() => {
    const p = this.sumaProgreso();
    return p ? pct(p) : null;
  });
}

function pct(p: ProgresoSet): number {
  return p.total ? Math.floor((p.tengo / p.total) * 100) : 0;
}
