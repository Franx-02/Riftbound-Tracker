import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogService } from '../core/catalog.service';
import { CollectionService } from '../core/collection.service';
import { DOMINIOS, colorDominio } from '../core/dominios';
import { IntercambiablesService } from '../core/intercambiables.service';
import {
  MINIMO_REPETIDA,
  NOMBRE_TIPO_REPETIDA,
  Repetida,
  TipoRepetida,
  repetidas,
  valorSobrante,
} from '../core/repetidas';
import { TraduccionService } from '../core/traduccion.service';
import { ValuationService } from '../core/valuation.service';
import { CabeceraComponent } from '../ui/cabecera.component';
import { EurPipe, ThumbPipe } from '../ui/pipes';

type Filtro = 'todas' | TipoRepetida;

/** Los seis dominios y las incoloras (campos de batalla, algún equipo), en el orden del juego. */
const COLORES = [...DOMINIOS, 'Colorless'] as const;

interface Fila extends Repetida {
  valor: number;
  sinPrecio: number;
  /** Todas sus versiones están marcadas "Para cambiar". */
  marcada: boolean;
}

/**
 * Repetidas: las cartas de las que tienes más de lo que cabe en un mazo (4 o más de una
 * carta, 2 o más de una Leyenda o de un campo de batalla), cuántas sobran y lo que valen.
 * Desde aquí se pueden marcar "Para cambiar" para que salgan en Intercambios.
 */
@Component({
  selector: 'app-repetidas-page',
  imports: [CabeceraComponent, RouterLink, EurPipe, ThumbPipe],
  template: `
    <main class="pagina">
      <app-cabecera
        titulo="Repetidas"
        subtitulo="Lo que te sobra para jugar: 4 o más copias de una carta, o 2 o más de una Leyenda o de un campo de batalla."
      >
        <button type="button" class="secondary" [disabled]="!filas().length" (click)="copiar()">
          {{ copiado() ? 'Copiada' : 'Copiar lista' }}
        </button>
      </app-cabecera>

      @if (col.error()) {
        <p class="error" role="alert">{{ col.error() }}</p>
      }
      @if (intercambiables.error()) {
        <p class="error" role="alert">{{ intercambiables.error() }}</p>
      }

      <section class="cifras">
        <div class="cifra principal">
          <span class="cifra-etiqueta">Lo que vale lo que sobra</span>
          <span class="cifra-numero">{{ resumen().valor | eur: '—' }}</span>
          @if (resumen().sinPrecio) {
            <span class="cifra-pie">
              Sin contar {{ resumen().sinPrecio }}
              {{ resumen().sinPrecio === 1 ? 'copia sin precio' : 'copias sin precio' }}
            </span>
          } @else {
            <span class="cifra-pie">Las copias más baratas de cada una: te quedas las mejores</span>
          }
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta">Cartas repetidas</span>
          <span class="cifra-numero">{{ todas().length }}</span>
        </div>
        <div class="cifra">
          <span class="cifra-etiqueta">Copias que sobran</span>
          <span class="cifra-numero">{{ resumen().sobran }}</span>
        </div>
      </section>

      <section class="controles">
        <div class="filtros" role="group" aria-label="Tipo de carta">
          @for (f of filtros(); track f.id) {
            <button
              type="button"
              [class.activo]="filtro() === f.id"
              [attr.aria-pressed]="filtro() === f.id"
              (click)="filtro.set(f.id)"
            >
              {{ f.nombre }} <span class="n">{{ f.n }}</span>
            </button>
          }
        </div>
        <div class="colores" role="group" aria-label="Color">
          @for (d of colores(); track d.id) {
            <button
              type="button"
              class="chip-dominio"
              [style.--dom]="d.color"
              [class.activo]="dominio() === d.id"
              [class.sin-cartas]="!d.n"
              [attr.aria-pressed]="dominio() === d.id"
              [disabled]="!d.n && dominio() !== d.id"
              (click)="dominio.set(dominio() === d.id ? '' : d.id)"
            >
              {{ d.nombre }} <span class="n">{{ d.n }}</span>
            </button>
          }
        </div>
        <label class="casilla">
          <input
            type="checkbox"
            [checked]="porVersion()"
            (change)="porVersion.set($any($event.target).checked)"
          />
          <span>
            Contar cada versión por separado
            <small class="muted">(promo, alt art, firmada…)</small>
          </span>
        </label>
      </section>

      @if (col.loading() && !col.cards().size) {
        <div class="rejilla" aria-hidden="true">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="esqueleto hueco-carta"></div>
          }
        </div>
      } @else if (!filas().length) {
        <div class="vacio">
          @if (todas().length) {
            <p>No tienes repetidas con estos filtros.</p>
            <button type="button" class="secondary" (click)="quitarFiltros()">Quitar filtros</button>
          } @else {
            <p>No tienes cartas repetidas.</p>
            <p class="muted">
              Aquí saldrán las cartas de las que tengas {{ minimo.carta }} o más copias, y las
              Leyendas y campos de batalla de los que tengas {{ minimo.leyenda }} o más. Las
              runas no cuentan: un mazo lleva hasta 12 de la misma.
            </p>
          }
        </div>
      } @else {
        <ul class="rejilla">
          @for (f of filas(); track f.clave) {
            <li class="ficha" [class.marcada]="f.marcada">
              <a [routerLink]="['/carta', f.versiones[0].card.cardId]" class="ficha-img">
                <img
                  [src]="f.versiones[0].card.imgUrl | thumb: 300"
                  [alt]="f.nombre"
                  loading="lazy"
                  decoding="async"
                  [width]="f.tipo === 'campo' ? 335 : 240"
                  [height]="f.tipo === 'campo' ? 240 : 335"
                  [class.apaisada]="f.versiones[0].card.orientation === 'landscape'"
                />
                <span class="sobran">Sobran {{ f.sobran }}</span>
              </a>
              <div class="info">
                <a [routerLink]="['/carta', f.versiones[0].card.cardId]" class="nombre">
                  {{ f.nombre }}
                </a>
                <span class="muted detalle">
                  Tienes {{ f.copias }} ·
                  @if (f.sinPrecio === f.sobran) {
                    sin precio
                  } @else {
                    {{ f.valor | eur }}
                  }
                </span>
                @if (f.versiones.length > 1 || porVersion()) {
                  <ul class="versiones">
                    @for (v of f.versiones; track v.card.cardId) {
                      <li>
                        <a [routerLink]="['/carta', v.card.cardId]">{{ v.card.cardId }}</a>
                        ×{{ v.normal + v.foil }}
                        @if (v.foil) {
                          <span class="foil">({{ v.foil }} foil)</span>
                        }
                      </li>
                    }
                  </ul>
                }
                <button
                  type="button"
                  class="secondary cambiar"
                  [class.activo]="f.marcada"
                  [attr.aria-pressed]="f.marcada"
                  [disabled]="!intercambiables.lista()"
                  (click)="alternarCambio(f)"
                >
                  {{ f.marcada ? '✓ Para cambiar' : 'Para cambiar' }}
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
      max-width: 1200px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    .controles {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 16px;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .filtros button {
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border-claro);
      color: var(--muted);
      box-shadow: none;
      font-size: 0.85rem;
    }
    .filtros button.activo {
      background: var(--accent-suave);
      border-color: var(--accent);
      color: var(--accent);
    }
    .filtros .n,
    .colores .n {
      margin-left: 2px;
      font-variant-numeric: tabular-nums;
      opacity: 0.8;
    }
    /* Filtro de color: las píldoras de dominio de toda la app, pulsables. */
    .colores {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      flex-basis: 100%;
    }
    .colores button {
      box-shadow: none;
      cursor: pointer;
      opacity: 0.75;
      transition:
        opacity 0.15s ease,
        box-shadow 0.15s ease;
    }
    .colores button:hover:not(:disabled) {
      filter: none;
      opacity: 1;
    }
    .colores button.activo {
      opacity: 1;
      box-shadow: 0 0 0 2px var(--dom), 0 0 12px color-mix(in srgb, var(--dom) 45%, transparent);
    }
    .colores button.sin-cartas {
      opacity: 0.35;
    }
    .casilla {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.9rem;
      cursor: pointer;
    }
    .vacio {
      text-align: center;
      padding: 32px 16px;
    }
    .vacio p {
      margin: 0 0 6px;
    }
    .rejilla {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 16px 12px;
    }
    .hueco-carta {
      aspect-ratio: 744 / 1039;
    }
    .ficha {
      display: grid;
      align-content: start;
      gap: 8px;
    }
    .ficha-img {
      position: relative;
      display: block;
      border-radius: 10px;
      overflow: hidden;
      box-shadow: 0 6px 16px rgb(0 0 0 / 0.45);
      transition: transform 0.15s ease;
    }
    .ficha-img:hover {
      transform: translateY(-2px);
    }
    .ficha-img img {
      display: block;
      width: 100%;
      height: auto;
      aspect-ratio: 744 / 1039;
      object-fit: cover;
      background: var(--surface-2);
    }
    .ficha-img img.apaisada {
      object-fit: contain;
    }
    .marcada .ficha-img {
      outline: 2px solid var(--ok);
      outline-offset: 2px;
    }
    .sobran {
      position: absolute;
      top: 8px;
      left: 8px;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 700;
      background: var(--accent);
      color: #1a1305;
      box-shadow: 0 2px 8px rgb(0 0 0 / 0.4);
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
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .detalle {
      font-size: 0.85rem;
    }
    .versiones {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 2px 10px;
      font-size: 0.78rem;
      color: var(--muted);
    }
    .versiones a {
      color: var(--text);
      text-decoration: none;
    }
    .foil {
      color: var(--hextech);
    }
    .cambiar {
      justify-self: start;
      padding: 5px 12px;
      font-size: 0.8rem;
    }
    .cambiar.activo {
      border-color: var(--ok);
      color: var(--ok);
    }

    @media (max-width: 700px) {
      .rejilla {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px 10px;
      }
    }
  `,
})
export class RepetidasPage implements OnInit {
  protected readonly col = inject(CollectionService);
  protected readonly intercambiables = inject(IntercambiablesService);
  private readonly catalog = inject(CatalogService);
  private readonly valuation = inject(ValuationService);

  private readonly t = inject(TraduccionService);

  protected readonly minimo = MINIMO_REPETIDA;
  protected readonly filtro = signal<Filtro>('todas');
  /** Dominio elegido ('' = todos). Las cartas de dos dominios salen en los dos. */
  protected readonly dominio = signal('');
  protected readonly porVersion = signal(false);
  protected readonly copiado = signal(false);

  /** Todas las repetidas, sin filtrar por tipo, con su valor y si están para cambiar. */
  protected readonly todas = computed<Fila[]>(() => {
    const marcadas = this.intercambiables.ids();
    return repetidas(this.col.cards(), (id) => this.catalog.card(id), this.porVersion()).map(
      (r) => {
        const { valor, sinPrecio } = valorSobrante(r, (id, foil) => {
          const p = this.valuation.pricing(id);
          return foil ? (p.foil ?? p.normal) : (p.normal ?? p.foil);
        });
        const marcada = r.versiones.every((v) => marcadas.has(v.card.cardId.toUpperCase()));
        return { ...r, valor, sinPrecio, marcada };
      },
    );
  });

  private delTipo(lista: Fila[]): Fila[] {
    const f = this.filtro();
    return f === 'todas' ? lista : lista.filter((r) => r.tipo === f);
  }

  private delColor(lista: Fila[]): Fila[] {
    const d = this.dominio();
    return d ? lista.filter((r) => dominiosDe(r).includes(d)) : lista;
  }

  protected readonly filas = computed(() => this.delColor(this.delTipo(this.todas())));

  /** Píldoras de color: cuántas hay de cada uno con el filtro de tipo puesto. */
  protected readonly colores = computed(() => {
    const lista = this.delTipo(this.todas());
    return COLORES.map((id) => ({
      id: id as string,
      nombre: this.t.etiqueta(id),
      color: colorDominio(id),
      n: lista.filter((r) => dominiosDe(r).includes(id)).length,
    }));
  });

  /** Píldoras de tipo: cuántas hay de cada uno con el filtro de color puesto. */
  protected readonly filtros = computed(() => {
    const todas = this.delColor(this.todas());
    const n = (t: TipoRepetida) => todas.filter((r) => r.tipo === t).length;
    return [
      { id: 'todas' as Filtro, nombre: 'Todas', n: todas.length },
      ...(['carta', 'leyenda', 'campo'] as const).map((t) => ({
        id: t as Filtro,
        nombre: NOMBRE_TIPO_REPETIDA[t],
        n: n(t),
      })),
    ];
  });

  protected readonly resumen = computed(() => {
    let valor = 0;
    let sobran = 0;
    let sinPrecio = 0;
    for (const r of this.todas()) {
      valor += r.valor;
      sobran += r.sobran;
      sinPrecio += r.sinPrecio;
    }
    // Si nada de lo que sobra tiene precio, no se enseña 0 €.
    return { valor: sobran > sinPrecio ? valor : null, sobran, sinPrecio };
  });

  ngOnInit(): void {
    void this.col.loadMine();
    void this.intercambiables.load();
  }

  protected quitarFiltros(): void {
    this.filtro.set('todas');
    this.dominio.set('');
  }

  /** Marca o desmarca "Para cambiar" en todas las versiones de la fila a la vez. */
  protected alternarCambio(f: Fila): void {
    for (const v of f.versiones) {
      const tiene = this.intercambiables.tiene(v.card.cardId);
      if (tiene === f.marcada) this.intercambiables.alternar(v.card.cardId);
    }
  }

  /** La lista en texto para pegarla en un chat: "2x Brawl" por cada carta, lo que sobra. */
  protected async copiar(): Promise<void> {
    const lineas = this.filas().map((f) => `${f.sobran}x ${f.nombre}`);
    try {
      await navigator.clipboard.writeText(`Me sobran:\n${lineas.join('\n')}`);
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2000);
    } catch {
      this.copiado.set(false);
    }
  }
}

/** Dominios de una repetida: los de su carta, o "Colorless" si no tiene ninguno. */
function dominiosDe(r: Repetida): readonly string[] {
  const d = r.versiones[0].card.domains;
  return d.length ? d : ['Colorless'];
}
