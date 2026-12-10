import { Component, Injectable, computed, inject, signal } from '@angular/core';
import { CatalogCard, CatalogService } from '../core/catalog.service';
import { CollectionService } from '../core/collection.service';
import { TraduccionService } from '../core/traduccion.service';
import { CabeceraComponent } from '../ui/cabecera.component';
import { CardTileComponent } from '../ui/card-tile.component';
import { LoadMoreComponent } from '../ui/load-more.component';
import { SelectorSetsComponent } from '../ui/selector-sets.component';
import { VolverArribaComponent } from '../ui/volver-arriba.component';

/** Cartas que se pintan al entrar: las que caben en un par de pantallas. Así la sección aparece al
 * instante; el resto llega solo al acercarse al final, de POR_PAGINA en POR_PAGINA. */
const PRIMERA_TANDA = 30;
const POR_PAGINA = 60;

/**
 * Estado de los filtros fuera del componente: al abrir una ficha y volver, el
 * catálogo sigue con la misma búsqueda, los mismos filtros y las mismas cartas pintadas.
 */
@Injectable({ providedIn: 'root' })
export class CatalogFiltersState {
  readonly texto = signal('');
  readonly set = signal('');
  readonly rarity = signal('');
  readonly domain = signal('');
  readonly type = signal('');
  readonly soloMias = signal(false);
  readonly limite = signal(PRIMERA_TANDA);

  limpiar(): void {
    this.texto.set('');
    this.set.set('');
    this.rarity.set('');
    this.domain.set('');
    this.type.set('');
    this.soloMias.set(false);
    this.limite.set(PRIMERA_TANDA);
  }
}

@Component({
  selector: 'app-catalog-page',
  imports: [
    CabeceraComponent,
    CardTileComponent,
    LoadMoreComponent,
    SelectorSetsComponent,
    VolverArribaComponent,
  ],
  template: `
    <main class="pagina">
      <app-cabecera
        titulo="Catálogo"
        [subtitulo]="
          catalog.cards().length +
          ' cartas de todos los sets. Pulsa + en una carta para añadirla a tu colección.'
        "
      />
      <app-selector-sets [elegido]="f.set()" (elegir)="elegirSet($event)" />
      <section class="filtros" aria-label="Filtros">
        <label class="busqueda">
          <span class="sr-only">Buscar</span>
          <input
            type="search"
            placeholder="Nombre o código (p. ej. Jinx o OGN-202)"
            [value]="f.texto()"
            (input)="cambiar(f.texto, $event)"
            autocomplete="off"
          />
        </label>
        <select aria-label="Rareza" [value]="f.rarity()" (change)="cambiar(f.rarity, $event)">
          <option value="">Cualquier rareza</option>
          @for (r of catalog.rarities(); track r) {
            <option [value]="r">{{ t.etiqueta(r) }}</option>
          }
        </select>
        <select aria-label="Dominio" [value]="f.domain()" (change)="cambiar(f.domain, $event)">
          <option value="">Cualquier dominio</option>
          @for (d of catalog.domains(); track d) {
            <option [value]="d">{{ t.etiqueta(d) }}</option>
          }
        </select>
        <select aria-label="Tipo" [value]="f.type()" (change)="cambiar(f.type, $event)">
          <option value="">Cualquier tipo</option>
          @for (tipo of catalog.types(); track tipo) {
            <option [value]="tipo">{{ t.etiqueta(tipo) }}</option>
          }
        </select>
        <label class="check">
          <input type="checkbox" [checked]="f.soloMias()" (change)="alternarMias($event)" />
          Solo las que tengo
        </label>
      </section>

      @if (!catalog.loaded()) {
        <p class="muted">Cargando catálogo…</p>
      } @else {
        <p class="resumen muted">
          {{ resultados().length }} {{ resultados().length === 1 ? 'carta' : 'cartas' }}
          @if (hayFiltros()) {
            · <button class="enlace" type="button" (click)="f.limpiar()">Quitar filtros</button>
          }
        </p>

        <ul class="rejilla entrada">
          @for (c of visibles(); track c.cardId) {
            <li>
              <app-card-tile [card]="c" [owned]="col.qty(c.cardId)" [promos]="copiasPromo(c)" />
            </li>
          }
        </ul>

        @if (visibles().length < resultados().length) {
          <app-load-more
            [remaining]="resultados().length - visibles().length"
            (more)="mostrarMas()"
          />
        } @else if (resultados().length === 0) {
          <p class="muted vacio">Ninguna carta coincide con la búsqueda.</p>
        }
      }

      @if (col.error()) {
        <p class="error" role="alert">No se pudo guardar: {{ col.error() }}</p>
      }
    </main>
    <app-volver-arriba />
  `,
  styles: `
    .pagina {
      padding: var(--pad-pagina);
      max-width: 1400px;
      margin: 0 auto;
      display: grid;
      gap: 14px;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .busqueda {
      flex: 1 1 260px;
    }
    .filtros select {
      flex: 0 1 170px;
      min-width: 140px;
    }
    .busqueda input {
      width: 100%;
    }
    .check {
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      font-size: 0.9rem;
    }
    .resumen {
      margin: 12px 0;
      font-size: 0.9rem;
    }
    .enlace {
      background: none;
      border: 0;
      padding: 0;
      color: var(--accent);
      font-weight: inherit;
      text-decoration: underline;
    }
    .rejilla {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      /* Como en Riftbound.gg: cartas grandes (unas 6 columnas a 1440 px). En móvil, dos. */
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 12px;
    }
    .rejilla > li {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      min-width: 0;
    }
    .vacio {
      text-align: center;
      padding: 32px;
    }

    @media (max-width: 900px) {
      .filtros {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .busqueda {
        grid-column: 1 / -1;
      }
    }
    @media (max-width: 420px) {
      .rejilla {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
    }
  `,
})
export class CatalogPage {
  protected readonly catalog = inject(CatalogService);
  protected readonly col = inject(CollectionService);
  protected readonly f = inject(CatalogFiltersState);
  protected readonly t = inject(TraduccionService);

  protected readonly hayFiltros = computed(
    () =>
      !!(this.f.texto() || this.f.set() || this.f.rarity() || this.f.domain() || this.f.type()) ||
      this.f.soloMias(),
  );

  protected readonly resultados = computed(() => {
    const solo = (v: string) => (v ? [v] : []);
    const cartas = this.catalog.filter({
      texto: this.f.texto(),
      sets: solo(this.f.set()),
      rarities: solo(this.f.rarity()),
      domains: solo(this.f.domain()),
      types: solo(this.f.type()),
    });
    if (!this.f.soloMias()) return cartas;
    const mias = this.col.cards();
    return cartas.filter((c) => mias.has(c.cardId) || this.copiasPromo(c) > 0);
  });

  /** Copias tuyas de las versiones promo de una carta: se enseñan dentro de la original. */
  protected copiasPromo(c: CatalogCard): number {
    let n = 0;
    for (const p of this.catalog.promos(c.cardId)) {
      const q = this.col.qty(p.cardId);
      n += q.normal + q.foil;
    }
    return n;
  }

  protected readonly visibles = computed(() => this.resultados().slice(0, this.f.limite()));

  protected cambiar(destino: { set(v: string): void }, ev: Event): void {
    destino.set((ev.target as HTMLInputElement | HTMLSelectElement).value);
    this.f.limite.set(PRIMERA_TANDA);
  }

  protected elegirSet(id: string): void {
    this.f.set.set(id);
    this.f.limite.set(PRIMERA_TANDA);
  }

  protected alternarMias(ev: Event): void {
    this.f.soloMias.set((ev.target as HTMLInputElement).checked);
    this.f.limite.set(PRIMERA_TANDA);
  }

  protected mostrarMas(): void {
    if (this.visibles().length >= this.resultados().length) return;
    this.f.limite.update((n) => n + POR_PAGINA);
  }
}
