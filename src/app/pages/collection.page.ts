import { DatePipe } from '@angular/common';
import {
  Component,
  Injectable,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  ElementRef,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { CatalogCard, CatalogService } from '../core/catalog.service';
import { CardQty, CollectionMap, CollectionService, totalsOf } from '../core/collection.service';
import { DescartadasService } from '../core/descartadas.service';
import { IntercambiablesService } from '../core/intercambiables.service';
import { WishlistService } from '../core/wishlist.service';
import { TraduccionService } from '../core/traduccion.service';
import { PricesService } from '../core/prices.service';
import { UsersService } from '../core/users.service';
import { CardPricing, ValuationService } from '../core/valuation.service';
import { ConfidenceBadgeComponent } from '../ui/confidence-badge.component';
import { EurPipe, ThumbPipe } from '../ui/pipes';
import { AnadirRapidoComponent } from '../ui/anadir-rapido.component';
import { CabeceraComponent } from '../ui/cabecera.component';
import { CardTileComponent } from '../ui/card-tile.component';
import { LoadMoreComponent } from '../ui/load-more.component';
import { ProgresoSet, SelectorSetsComponent } from '../ui/selector-sets.component';
import { VolverArribaComponent } from '../ui/volver-arriba.component';
import { ValorColeccionComponent } from '../ui/valor-coleccion.component';
import { DOMINIOS, colorDominio } from '../core/dominios';
import { QtyControlComponent } from '../ui/qty-control.component';

type Orden = 'valor' | 'nombre' | 'set' | 'energia';
type Vista = 'carpeta' | 'lista';
type Mostrar = 'todas' | 'tengo' | 'faltan' | 'descartadas';

/** Cartas que se pintan al entrar: las que caben en un par de pantallas. Así la sección aparece al
 * instante; el resto llega solo al acercarse al final, de POR_PAGINA en POR_PAGINA. */
const PRIMERA_TANDA = 30;
const POR_PAGINA = 60;

/**
 * Estado de la vista fuera del componente: al abrir una ficha y volver, la carpeta
 * sigue con la misma vista, filtros y cartas pintadas (y el scroll se recupera).
 */
@Injectable({ providedIn: 'root' })
export class CollectionViewState {
  readonly vista = signal<Vista>('carpeta');
  readonly texto = signal('');
  readonly set = signal('');
  readonly mostrar = signal<Mostrar>('todas');
  readonly limite = signal(PRIMERA_TANDA);
  /** Filtros de "Más filtros". Cadena vacía = sin filtrar. Energía '7' = 7 o más. */
  readonly energia = signal('');
  readonly dominio = signal('');
  readonly tipo = signal('');
  readonly rareza = signal('');
  readonly acabado = signal<'' | 'foil' | 'normal'>('');
  readonly precioMinimo = signal('');
  /** Power: '' cualquiera, 'no' sin power, '1', '2', '3' (3 o más). */
  readonly power = signal('');
  /** Orden de la vista de carpeta (la lista tiene el suyo). */
  readonly ordenCarpeta = signal<Orden>('set');
  readonly filtrosAbiertos = signal(false);
  private ultimaColeccion: string | null | undefined = undefined;

  /** Al entrar en una colección distinta de la última, la búsqueda y la tanda empiezan de cero. */
  entrar(uid: string | null): void {
    if (uid === this.ultimaColeccion) return;
    this.ultimaColeccion = uid;
    this.texto.set('');
    this.limite.set(PRIMERA_TANDA);
  }
}

interface Fila {
  card: CatalogCard;
  pricing: CardPricing;
  /** El objeto de la colección tal cual: estable entre renders, para el input de +/−. */
  qty: CardQty;
  /** null = alguna copia no tiene precio y no se puede valorar la línea entera. */
  valor: number | null;
  /** Suma de las copias que sí tienen precio, aunque falten otras. */
  valorParcial: number;
}

@Component({
  selector: 'app-collection-page',
  imports: [
    RouterLink,
    DatePipe,
    EurPipe,
    ThumbPipe,
    QtyControlComponent,
    ConfidenceBadgeComponent,
    CabeceraComponent,
    AnadirRapidoComponent,
    CardTileComponent,
    LoadMoreComponent,
    SelectorSetsComponent,
    VolverArribaComponent,
    ValorColeccionComponent,
  ],
  template: `
    <main class="pagina">
      <app-cabecera
        [titulo]="propia() ? 'Mi colección' : 'Colección de ' + nombreDueno()"
        [subtitulo]="propia() ? '' : 'Solo lectura: lo oscurecido es lo que le falta.'"
      >
        @if (propia()) {
          <a class="enlace-accion" routerLink="/importar">Importar / exportar</a>
          <a class="enlace-accion" routerLink="/importar" fragment="empezar-de-cero">Borrar colección</a>
          <button type="button" class="enlace-accion" [attr.aria-expanded]="rapido()" (click)="rapido.set(!rapido())">
            {{ rapido() ? 'Cerrar añadir rápido' : 'Añadir rápido' }}
          </button>
        }
        @if (otros().length) {
          <label class="selector">
            <span class="muted">Ver</span>
            <!-- [selected] por opción y no [value] en el select: los perfiles llegan después
                 y un [value] aplicado antes de que exista la opción se pierde. -->
            <select aria-label="Ver la colección de" (change)="cambiarDueno($event)">
              <option value="" [selected]="propia()">Mi colección</option>
              @for (p of otros(); track p.uid) {
                <option [value]="p.uid" [selected]="p.uid === uid()">{{ p.displayName }}</option>
              }
            </select>
          </label>
        }
      </app-cabecera>

      <!-- Los fallos al guardar los enseña el marco de la app, flotando; aquí, el de lectura. -->
      @if (col.error() && !fuente()) {
        <p class="error" role="alert">
          No se pudo leer {{ propia() ? 'tu colección' : 'la colección' }}: {{ col.error() }}
        </p>
      } @else if (!catalog.loaded() || !fuente()) {
        <!-- Huecos con la forma de lo que viene: sin saltos al llegar los datos. -->
        <div class="cifras" aria-hidden="true">
          <div class="esqueleto alto-cifra"></div>
          <div class="esqueleto alto-cifra"></div>
          <div class="esqueleto alto-cifra"></div>
        </div>
        <ul class="rejilla" aria-hidden="true">
          @for (i of huecos; track i) {
            <li class="esqueleto hueco-carta"></li>
          }
        </ul>
        <p class="sr-only" role="status">
          Cargando {{ propia() ? 'tu colección' : 'la colección' }}…
        </p>
      } @else {
        <section class="cifras" aria-label="Resumen">
          <div class="cifra principal">
            <span class="cifra-etiqueta">Valor estimado</span>
            <span class="cifra-numero">
              @if (prices.data()) {
                {{ valor().total | eur }}
              } @else if (prices.error()) {
                sin precios
              } @else {
                …
              }
            </span>
            @if (prices.data(); as d) {
              <span class="cifra-pie"
                >Tendencia de Cardmarket del {{ d.updatedAt | date: 'dd/MM/yyyy' }}</span
              >
            }
          </div>
          <div class="cifra">
            <span class="cifra-etiqueta">Cartas distintas</span>
            <span class="cifra-numero">{{ totales().cards }}</span>
          </div>
          <div class="cifra">
            <span class="cifra-etiqueta">Copias</span>
            <span class="cifra-numero">{{ totales().copies }}</span>
            <span class="cifra-pie"
              >{{ totales().normal }} normales · {{ totales().foil }} foil</span
            >
          </div>
        </section>

        @if (propia() && totales().cards) {
          <section class="evolucion">
            <app-valor-coleccion />
          </section>
        }

        <section class="dominios" aria-label="Progreso por dominio">
          @for (d of porDominio(); track d.dominio) {
            <button
              type="button"
              class="dominio"
              [class.activo]="v.dominio() === d.dominio"
              [attr.aria-pressed]="v.dominio() === d.dominio"
              [style.--dom]="d.color"
              [title]="'Filtrar por ' + t.etiqueta(d.dominio)"
              (click)="v.dominio.set(v.dominio() === d.dominio ? '' : d.dominio)"
            >
              <span class="dominio-cabecera">
                <span class="dominio-nombre">{{ t.etiqueta(d.dominio) }}</span>
                <span class="dominio-cifra">{{ d.porcentaje }}&nbsp;%</span>
              </span>
              <span class="dominio-barra"><span [style.width.%]="d.porcentaje"></span></span>
              <span class="dominio-pie">{{ d.tengo }} / {{ d.total }}</span>
            </button>
          }
        </section>

        @if (prices.data() && valor().copiasSinPrecio > 0) {
          <details class="aviso">
            <summary>
              <strong
                >{{ valor().copiasSinPrecio }}
                {{ valor().copiasSinPrecio === 1 ? 'copia' : 'copias' }} sin precio</strong
              >
              no {{ valor().copiasSinPrecio === 1 ? 'cuenta' : 'cuentan' }} en el total: Cardmarket
              aún no tiene datos de
              {{ valor().sinPrecio.length === 1 ? 'esa carta' : 'esas cartas' }}. El valor real es
              mayor.
            </summary>
            <ul>
              @for (s of valor().sinPrecio; track s.cardId + s.finish) {
                <li>
                  <a [routerLink]="['/carta', s.cardId]">{{ nombre(s.cardId) }}</a>
                  <span class="muted">
                    · {{ s.cardId }} · {{ s.copias }}
                    {{ s.finish === 'foil' ? 'foil' : 'normal' }}</span
                  >
                </li>
              }
            </ul>
          </details>
        }

        @if (totales().cards === 0) {
          <section class="vacio">
            @if (propia()) {
              <h2>Aún no tienes cartas</h2>
              <p class="muted">
                Añádelas con el botón + de cada carta, aquí abajo o en el catálogo, o importa la
                colección que tengas en Riftbound.gg o Riftatlas.
              </p>
              <div class="botones-vacio">
                <a class="boton" routerLink="/importar">Importar CSV</a>
              </div>
            } @else {
              <h2>{{ nombreDueno() }} aún no tiene cartas</h2>
            }
          </section>
        }

        @if (v.vista() === 'carpeta') {
          <app-selector-sets
            [elegido]="v.set()"
            [progreso]="progresoSets()"
            (elegir)="elegirSet($event)"
          />
        }
        @if (propia() && rapido()) {
          <app-anadir-rapido />
        }
        <section class="controles" [class.lista-activa]="v.vista() === 'lista'">
          <input
            #buscador
            type="search"
            placeholder="Buscar por nombre o código"
            aria-label="Buscar en esta colección"
            [value]="v.texto()"
            (input)="cambiar(v.texto, $event)"
          />
          @if (v.vista() === 'carpeta') {
            <select
              aria-label="Mostrar"
              [value]="v.mostrar()"
              (change)="cambiar(v.mostrar, $event)"
            >
              <option value="todas">Todas las cartas</option>
              <option value="tengo">{{ propia() ? 'Las que tengo' : 'Las que tiene' }}</option>
              @if (propia()) {
                <option value="descartadas">Las que no quiero</option>
              }
              <option value="faltan">
                {{ propia() ? 'Las que me faltan' : 'Las que le faltan' }}
              </option>
            </select>
            <select
              aria-label="Ordenar"
              [value]="v.ordenCarpeta()"
              (change)="cambiar(v.ordenCarpeta, $event)"
            >
              <option value="set">Por set y número</option>
              <option value="energia" [selected]="v.ordenCarpeta() === 'energia'">
                Por energía
              </option>
              <option value="valor" [selected]="v.ordenCarpeta() === 'valor'">
                Más valiosas primero
              </option>
              <option value="nombre" [selected]="v.ordenCarpeta() === 'nombre'">Por nombre</option>
            </select>
          } @else {
            <select aria-label="Ordenar" [value]="orden()" (change)="cambiar(orden, $event)">
              <option value="valor">Más valiosas primero</option>
              <option value="nombre">Por nombre</option>
              <option value="set">Por set y número</option>
              <option value="energia">Por energía</option>
            </select>
          }
          <button
            type="button"
            class="secondary boton-filtros"
            [attr.aria-expanded]="v.filtrosAbiertos()"
            (click)="v.filtrosAbiertos.set(!v.filtrosAbiertos())"
          >
            Filtros
            @if (filtrosActivos()) {
              <span class="contador">{{ filtrosActivos() }}</span>
            }
          </button>
          @if (propia() && v.vista() === 'carpeta') {
            <button
              type="button"
              class="secondary"
              [class.activa-sel]="seleccionando()"
              [attr.aria-pressed]="seleccionando()"
              (click)="alternarSeleccionando()"
            >
              {{ seleccionando() ? 'Listo' : 'Seleccionar' }}
            </button>
          }
          <div class="vistas" role="group" aria-label="Vista">
            <button
              type="button"
              [class.activa]="v.vista() === 'carpeta'"
              [attr.aria-pressed]="v.vista() === 'carpeta'"
              (click)="cambiarVista('carpeta')"
            >
              Carpeta
            </button>
            <button
              type="button"
              [class.activa]="v.vista() === 'lista'"
              [attr.aria-pressed]="v.vista() === 'lista'"
              (click)="cambiarVista('lista')"
            >
              Lista
            </button>
          </div>
        </section>

        @if (chips().length) {
          <div class="chips entrada" aria-label="Filtros activos">
            @for (ch of chips(); track ch.texto) {
              <button
                type="button"
                class="chip"
                (click)="ch.quitar()"
                [attr.aria-label]="'Quitar filtro ' + ch.texto"
              >
                {{ ch.texto }} <span aria-hidden="true">×</span>
              </button>
            }
            <button type="button" class="chip limpiar-chip" (click)="limpiarFiltros()">
              Quitar todos
            </button>
          </div>
        }

        @if (v.filtrosAbiertos()) {
          <div class="fondo-cajon" (click)="v.filtrosAbiertos.set(false)"></div>
          <section class="filtros cajon" aria-label="Más filtros" role="dialog" aria-modal="true">
            <div class="cajon-cabecera">
              <h2>Filtros</h2>
              <button type="button" class="secondary" (click)="v.filtrosAbiertos.set(false)">
                Cerrar
              </button>
            </div>
            <label>
              Energía
              <select [value]="v.energia()" (change)="cambiar(v.energia, $event)">
                <option value="">Cualquiera</option>
                @for (e of energias; track e) {
                  <option [value]="e" [selected]="e === v.energia()">
                    {{ e === '7' ? '7 o más' : e }}
                  </option>
                }
              </select>
            </label>
            <label>
              Power
              <select [value]="v.power()" (change)="cambiar(v.power, $event)">
                <option value="">Cualquiera</option>
                <option value="no" [selected]="v.power() === 'no'">Sin power</option>
                <option value="1" [selected]="v.power() === '1'">1</option>
                <option value="2" [selected]="v.power() === '2'">2</option>
                <option value="3" [selected]="v.power() === '3'">3 o más</option>
              </select>
            </label>
            <label>
              Dominio
              <select [value]="v.dominio()" (change)="cambiar(v.dominio, $event)">
                <option value="">Todos</option>
                @for (d of catalog.domains(); track d) {
                  <option [value]="d" [selected]="d === v.dominio()">{{ t.etiqueta(d) }}</option>
                }
              </select>
            </label>
            <label>
              Tipo
              <select [value]="v.tipo()" (change)="cambiar(v.tipo, $event)">
                <option value="">Todos</option>
                @for (x of catalog.types(); track x) {
                  <option [value]="x" [selected]="x === v.tipo()">{{ t.etiqueta(x) }}</option>
                }
              </select>
            </label>
            <label>
              Rareza
              <select [value]="v.rareza()" (change)="cambiar(v.rareza, $event)">
                <option value="">Todas</option>
                @for (x of catalog.rarities(); track x) {
                  <option [value]="x" [selected]="x === v.rareza()">{{ t.etiqueta(x) }}</option>
                }
              </select>
            </label>
            <label>
              Acabado
              <select [value]="v.acabado()" (change)="cambiar(v.acabado, $event)">
                <option value="">Cualquiera</option>
                <option value="foil" [selected]="v.acabado() === 'foil'">
                  Las que tengo en foil
                </option>
                <option value="normal" [selected]="v.acabado() === 'normal'">
                  Solo en normal (sin foil)
                </option>
              </select>
            </label>
            <label>
              Precio
              <select [value]="v.precioMinimo()" (change)="cambiar(v.precioMinimo, $event)">
                <option value="">Cualquiera</option>
                @for (p of precios; track p) {
                  <option [value]="p" [selected]="p === v.precioMinimo()">Más de {{ p }} €</option>
                }
              </select>
            </label>
            <div class="cajon-pie">
              <span class="muted">{{ carpeta().length }} cartas</span>
              @if (filtrosActivos()) {
                <button type="button" class="secondary limpiar" (click)="limpiarFiltros()">
                  Quitar filtros
                </button>
              }
            </div>
          </section>
        }

        @if (v.vista() === 'carpeta') {
          @if (completado(); as c) {
            <div class="completado" [attr.aria-label]="'Completado del set: ' + c.porcentaje + '%'">
              <span>
                <strong>{{ c.tengo }}</strong> de {{ c.total }} cartas de {{ c.nombre }} ·
                <strong>{{ c.porcentaje }}&nbsp;%</strong>
                @if (c.sinContar) {
                  <span class="muted"> · sin contar {{ c.sinContar }} que no quieres </span>
                }
              </span>
              <span class="barra-progreso"><span [style.width.%]="c.porcentaje"></span></span>
            </div>
          }
          <p class="muted cuenta">
            {{ carpeta().length }} {{ carpeta().length === 1 ? 'carta' : 'cartas' }}
          </p>
          <ul class="rejilla entrada">
            @for (c of carpetaVisible(); track c.cardId) {
              <li>
                <app-card-tile
                  [card]="c"
                  [owned]="fuente()!.get(c.cardId) ?? vacio"
                  [promos]="copiasPromo(c.cardId)"
                  [readonly]="!propia()"
                  [dim]="true"
                  [seleccion]="seleccionando()"
                  [seleccionada]="seleccionadas().has(c.cardId)"
                  (alternarSeleccion)="alternarCarta(c.cardId)"
                />
              </li>
            } @empty {
              <li class="muted sin-resultados">Ninguna carta coincide con el filtro.</li>
            }
          </ul>
          @if (seleccionando()) {
            <div class="barra-seleccion" role="toolbar" aria-label="Acciones sobre la selección">
              <strong>{{ seleccionadas().size }}</strong>
              <span class="muted">{{ seleccionadas().size === 1 ? 'carta' : 'cartas' }}</span>
              <button type="button" class="secondary" (click)="seleccionarVisibles()">
                {{ todasVisiblesSeleccionadas() ? 'Ninguna' : 'Todas las visibles' }}
              </button>
              <span class="separador"></span>
              <button type="button" [disabled]="!seleccionadas().size" (click)="lote('deseos')">
                ♡ A deseos
              </button>
              <button
                type="button"
                class="secondary"
                [disabled]="!seleccionadas().size"
                (click)="lote('cambiar')"
              >
                ⇄ Para cambiar
              </button>
              <button
                type="button"
                class="secondary"
                [disabled]="!seleccionadas().size"
                (click)="lote('descartar')"
              >
                No las quiero
              </button>
              @if (hecho(); as h) {
                <span class="hecho">{{ h }}</span>
              }
            </div>
          }
          @if (carpetaVisible().length < carpeta().length) {
            <app-load-more
              [remaining]="carpeta().length - carpetaVisible().length"
              (more)="v.limite.update((n) => n + porPagina)"
            />
          }
        } @else {
          <ul class="lista">
            @for (f of filasVisibles(); track f.card.cardId) {
              <li class="fila">
                <a [routerLink]="['/carta', f.card.cardId]" class="miniatura">
                  <img
                    [src]="f.card.imgUrl | thumb: 120"
                    [alt]="f.card.name"
                    loading="lazy"
                    decoding="async"
                    width="60"
                    height="84"
                  />
                </a>
                <div class="info">
                  <a [routerLink]="['/carta', f.card.cardId]" class="nombre">{{ f.card.name }}</a>
                  <span class="muted meta">{{ f.card.cardId }} · {{ f.card.setName }}</span>
                  <app-confidence-badge [pricing]="f.pricing" />
                </div>
                <app-qty-control
                  class="qty"
                  [cardId]="f.card.cardId"
                  [fixed]="propia() ? null : f.qty"
                />
                <div class="valor">
                  @if (f.valor !== null) {
                    {{ f.valor | eur }}
                  } @else if (f.valorParcial > 0) {
                    <span [title]="'Faltan precios de alguna copia: es un mínimo'"
                      >≥ {{ f.valorParcial | eur }}</span
                    >
                  } @else {
                    <span class="muted">sin precio</span>
                  }
                </div>
              </li>
            } @empty {
              <li class="muted">
                @if (totales().cards === 0) {
                  No hay cartas en esta colección.
                } @else {
                  Ninguna carta de esta colección coincide con «{{ v.texto() }}».
                }
              </li>
            }
          </ul>
          @if (filasVisibles().length < filas().length) {
            <app-load-more
              [remaining]="filas().length - filasVisibles().length"
              (more)="v.limite.update((n) => n + porPagina)"
            />
          }
        }

        @if (huerfanas().length) {
          <p class="muted nota">
            {{ huerfanas().length }}
            {{
              huerfanas().length === 1
                ? 'carta guardada no aparece'
                : 'cartas guardadas no aparecen'
            }}
            en el catálogo y no {{ huerfanas().length === 1 ? 'se muestra' : 'se muestran' }}:
            {{ huerfanas().join(', ') }}.
          </p>
        }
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
      /* Sin esto la columna implícita no encoge por debajo del contenido de sus hijos
         y en móvil la página se salía por la derecha. */
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    .enlace-accion {
      font-size: 0.9rem;
    }
    .selector {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.9rem;
    }
    .botones-vacio {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
    }
    .boton.secundario {
      background: transparent;
      color: var(--text);
      border: 1px solid var(--border);
    }
    .evolucion {
      padding: 16px;
      border-radius: var(--radio-s);
      background: var(--surface);
      border: 1px solid var(--border);
    }
    .alto-cifra {
      height: 92px;
    }
    .hueco-carta {
      aspect-ratio: 744 / 1250;
    }

    /* Progreso por dominio: una tarjeta por color, que además filtra la carpeta. */
    .dominios {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 10px;
    }
    .dominio {
      --dom: var(--colorless);
      display: grid;
      gap: 8px;
      padding: 12px 14px;
      text-align: left;
      font-weight: 500;
      color: var(--text);
      border-radius: var(--radio);
      border: 1px solid color-mix(in srgb, var(--dom) 30%, transparent);
      background:
        radial-gradient(
          circle at 100% 0%,
          color-mix(in srgb, var(--dom) 22%, transparent),
          transparent 70%
        ),
        var(--surface);
      box-shadow: none;
    }
    .dominio:hover:not(:disabled) {
      filter: none;
      border-color: var(--dom);
    }
    .dominio.activo {
      border-color: var(--dom);
      box-shadow:
        0 0 0 1px var(--dom),
        0 0 22px color-mix(in srgb, var(--dom) 35%, transparent);
    }
    .dominio-cabecera {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
    }
    .dominio-nombre {
      font-family: var(--fuente-titulos);
      font-weight: 600;
      color: color-mix(in srgb, var(--dom) 75%, white);
    }
    .dominio-cifra {
      font-family: var(--fuente-titulos);
      font-weight: 700;
      font-size: 1.1rem;
      font-variant-numeric: tabular-nums;
    }
    .dominio-barra {
      height: 6px;
      border-radius: 999px;
      background: rgb(255 255 255 / 8%);
      overflow: hidden;
    }
    .dominio-barra > span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--dom);
      box-shadow: 0 0 10px var(--dom);
    }
    .dominio-pie {
      font-size: 0.75rem;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    @media (max-width: 900px) {
      .dominios {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    .aviso {
      padding: 12px 16px;
      border: 1px dashed var(--accent);
      border-radius: var(--radio-s);
      font-size: 0.9rem;
    }
    .aviso summary {
      cursor: pointer;
    }
    .aviso ul {
      margin: 8px 0 0;
      padding-left: 18px;
    }
    .vacio {
      text-align: center;
      padding: 48px 16px;
      display: grid;
      gap: 8px;
      justify-items: center;
    }
    .boton {
      display: inline-block;
      padding: 10px 18px;
      border-radius: var(--radio-s);
      background: var(--accent);
      color: #15120a;
      font-weight: 600;
      text-decoration: none;
    }
    .controles {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .boton-filtros {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .contador {
      min-width: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--accent);
      color: var(--bg);
      font-size: 0.7rem;
      line-height: 18px;
      text-align: center;
    }
    .fondo-cajon {
      position: fixed;
      inset: 0;
      z-index: 40;
      background: rgb(0 0 0 / 0.45);
      backdrop-filter: blur(2px);
      animation: aparecer 0.2s ease both;
    }
    @keyframes aparecer {
      from {
        opacity: 0;
      }
    }
    @keyframes deslizar {
      from {
        transform: translateX(40px);
        opacity: 0;
      }
    }
    .filtros.cajon {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 41;
      width: min(360px, 92vw);
      display: grid;
      grid-template-columns: 1fr;
      grid-auto-rows: max-content;
      gap: 12px;
      padding: 16px;
      overflow-y: auto;
      background: var(--surface);
      border-left: 1px solid var(--border);
      box-shadow: -20px 0 50px rgb(0 0 0 / 0.5);
      animation: deslizar 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    .cajon-cabecera {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .cajon-cabecera h2 {
      margin: 0;
    }
    .cajon-pie {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 8px;
      border-top: 1px solid var(--border);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip {
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.8rem;
      background: color-mix(in srgb, var(--accent) 14%, transparent);
      color: var(--text);
      border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
      transition:
        background 0.15s ease,
        transform 0.15s ease;
    }
    .chip:hover {
      background: color-mix(in srgb, var(--accent) 28%, transparent);
      transform: translateY(-1px);
    }
    .chip span {
      margin-left: 4px;
      opacity: 0.7;
    }
    .limpiar-chip {
      background: transparent;
      border-color: var(--border);
      color: var(--muted);
    }
    .activa-sel {
      border-color: var(--accent);
      color: var(--accent);
    }
    .barra-seleccion {
      position: sticky;
      bottom: calc(var(--alto-nav) + 12px);
      z-index: 25;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-top: 12px;
      padding: 10px 14px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--surface) 94%, transparent);
      backdrop-filter: blur(10px);
      border: 1px solid var(--accent);
      box-shadow: 0 16px 40px rgb(0 0 0 / 0.55);
      animation: deslizar-arriba 0.3s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    @keyframes deslizar-arriba {
      from {
        transform: translateY(20px);
        opacity: 0;
      }
    }
    .barra-seleccion strong {
      font-size: 1.2rem;
      color: var(--accent);
    }
    .separador {
      flex: 1;
    }
    .hecho {
      font-size: 0.85rem;
      color: var(--ok, #4ade80);
    }
    .filtros label {
      display: grid;
      gap: 4px;
      font-size: 0.8rem;
      color: var(--muted);
    }
    .filtros select {
      width: 100%;
    }
    .controles input {
      flex: 1 1 220px;
    }
    .vistas {
      display: flex;
      border: 1px solid var(--border);
      border-radius: var(--radio-s);
      overflow: hidden;
    }
    .vistas button {
      border: 0;
      border-radius: 0;
      padding: 8px 14px;
      background: transparent;
      color: var(--muted);
      font-weight: 600;
    }
    .vistas button.activa {
      background: var(--surface-2);
      color: var(--text);
    }
    .completado {
      display: grid;
      gap: 6px;
      font-size: 0.9rem;
    }
    .barra-progreso {
      display: block;
      height: 6px;
      border-radius: 999px;
      background: var(--surface-2);
      overflow: hidden;
    }
    .barra-progreso > span {
      display: block;
      height: 100%;
      background: var(--accent);
    }
    .cuenta {
      margin: 0;
      font-size: 0.9rem;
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
    .sin-resultados {
      grid-column: 1 / -1;
      text-align: center;
      padding: 32px;
    }
    .lista {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 8px;
      /* Filas tan anchas como la carpeta se leerían mal: la lista se queda a 900. */
      width: 100%;
      max-width: 900px;
    }
    .fila {
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr) 190px 90px;
      gap: 12px;
      align-items: center;
      padding: 8px 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radio-s);
    }
    .miniatura img {
      display: block;
      width: 60px;
      height: auto;
      aspect-ratio: 744 / 1039;
      object-fit: contain;
      border-radius: var(--radio-s);
      background: var(--surface-2);
    }
    .info {
      display: grid;
      gap: 2px;
      justify-items: start;
      min-width: 0;
    }
    .nombre {
      color: var(--text);
      font-weight: 600;
      text-decoration: none;
    }
    .meta {
      font-size: 0.8rem;
    }
    .valor {
      text-align: right;
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }

    @media (max-width: 640px) {
      .controles select {
        flex: 1 1 140px;
      }
      .rejilla {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .fila {
        grid-template-columns: 48px minmax(0, 1fr) auto;
        grid-template-areas: 'img info valor' 'img qty qty';
        row-gap: 6px;
      }
      .miniatura {
        grid-area: img;
        align-self: start;
      }
      .miniatura img {
        width: 48px;
      }
      .info {
        grid-area: info;
      }
      .qty {
        grid-area: qty;
      }
      .valor {
        grid-area: valor;
        align-self: start;
      }
    }
  `,
  host: {
    '(document:keydown.escape)': 'v.filtrosAbiertos.set(false)',
    '(document:keydown)': 'teclearEnBuscador($event)',
  },
})
export class CollectionPage implements OnInit {
  protected readonly catalog = inject(CatalogService);
  protected readonly col = inject(CollectionService);
  protected readonly prices = inject(PricesService);
  private readonly valuation = inject(ValuationService);
  private readonly descartadas = inject(DescartadasService);
  private readonly wish = inject(WishlistService);
  private readonly intercambiables = inject(IntercambiablesService);
  /** Bloque de añadir rápido abierto. */
  protected readonly rapido = signal(false);
  private readonly buscador = viewChild<ElementRef<HTMLInputElement>>('buscador');

  /**
   * Escribir sin haber pulsado en el buscador también busca: una tecla de texto (o borrar)
   * con el foco fuera de cualquier campo lo lleva al buscador, y la letra cae ahí.
   */
  protected teclearEnBuscador(ev: KeyboardEvent): void {
    const campo = this.buscador()?.nativeElement;
    if (!campo || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return;
    if (ev.key.length !== 1 && ev.key !== 'Backspace') return;
    const foco = document.activeElement as HTMLElement | null;
    if (foco === campo) return;
    // El espacio sobre un botón o un enlace es pulsarlo, no escribir.
    if (ev.key === ' ' && foco?.closest('button, a, [role="button"], label')) return;
    if (foco?.closest('input, textarea, select, [contenteditable="true"], dialog[open], [role="dialog"]')) return;
    // Al final del texto que ya hubiera, y sin moverse la página hasta el campo.
    campo.focus({ preventScroll: true });
    campo.setSelectionRange(campo.value.length, campo.value.length);
  }

  // ── Selección múltiple ────────────────────────────────────────────────────────────
  protected readonly seleccionando = signal(false);
  protected readonly seleccionadas = signal<ReadonlySet<string>>(new Set());
  protected readonly hecho = signal<string | null>(null);

  protected alternarSeleccionando(): void {
    this.seleccionando.set(!this.seleccionando());
    this.seleccionadas.set(new Set());
    this.hecho.set(null);
  }

  protected alternarCarta(id: string): void {
    const s = new Set(this.seleccionadas());
    if (s.has(id)) s.delete(id);
    else s.add(id);
    this.seleccionadas.set(s);
  }

  protected readonly todasVisiblesSeleccionadas = computed(() => {
    const vis = this.carpetaVisible();
    return vis.length > 0 && vis.every((c) => this.seleccionadas().has(c.cardId));
  });

  protected seleccionarVisibles(): void {
    if (this.todasVisiblesSeleccionadas()) this.seleccionadas.set(new Set());
    else this.seleccionadas.set(new Set(this.carpetaVisible().map((c) => c.cardId)));
  }

  /** Aplica una acción a todas las seleccionadas. */
  protected lote(que: 'deseos' | 'cambiar' | 'descartar'): void {
    const ids = [...this.seleccionadas()];
    void this.wish.load();
    for (const id of ids) {
      if (que === 'deseos') this.wish.add(id);
      else if (que === 'cambiar') {
        if (!this.intercambiables.tiene(id)) this.intercambiables.alternar(id);
      } else if (!this.descartadas.tiene(id)) this.descartadas.alternar(id);
    }
    const n = ids.length;
    this.hecho.set(
      que === 'deseos'
        ? `${n} añadidas a la lista de deseos`
        : que === 'cambiar'
          ? `${n} marcadas para cambiar`
          : `${n} marcadas como "no la quiero"`,
    );
    setTimeout(() => this.hecho.set(null), 2500);
  }

  /** Filtros activos como chips, cada uno con su forma de quitarse. */
  protected readonly chips = computed(() => {
    const v = this.v;
    const lista: { texto: string; quitar: () => void }[] = [];
    const add = (texto: string, s: { set: (x: never) => void }) =>
      lista.push({ texto, quitar: () => (s as { set: (x: string) => void }).set('') });
    if (v.energia()) add(`Energía ${v.energia() === '7' ? '7+' : v.energia()}`, v.energia);
    if (v.power())
      add(
        v.power() === 'no' ? 'Sin power' : `Power ${v.power() === '3' ? '3+' : v.power()}`,
        v.power,
      );
    if (v.dominio()) add(this.t.etiqueta(v.dominio()), v.dominio);
    if (v.tipo()) add(this.t.etiqueta(v.tipo()), v.tipo);
    if (v.rareza()) add(this.t.etiqueta(v.rareza()), v.rareza);
    if (v.acabado()) add(v.acabado() === 'foil' ? 'En foil' : 'Solo normal', v.acabado);
    if (v.precioMinimo()) add(`Más de ${v.precioMinimo()} €`, v.precioMinimo);
    return lista;
  });
  protected readonly t = inject(TraduccionService);
  private readonly users = inject(UsersService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly v = inject(CollectionViewState);
  protected readonly vacio: CardQty = { normal: 0, foil: 0 };
  protected readonly porPagina = POR_PAGINA;
  /** Huecos de la rejilla mientras carga. */
  protected readonly huecos = Array.from({ length: 12 }, (_, i) => i);

  /** De la ruta `/coleccion/:uid`. Sin él, o si es el tuyo, es tu colección. */
  readonly uid = input<string>();

  protected readonly orden = signal<Orden>('valor');

  protected readonly propia = computed(() => {
    const uid = this.uid();
    return !uid || uid === this.auth.user()?.uid;
  });

  /** La colección que se pinta. null mientras se lee. */
  protected readonly fuente = computed<CollectionMap | null>(() => {
    if (this.propia()) return this.col.uid() ? this.col.cards() : null;
    return this.col.other(this.uid()!) ?? null;
  });

  /** Los demás miembros del grupo, para el selector. */
  protected readonly otros = computed(() =>
    this.users.profiles().filter((p) => p.uid !== this.auth.user()?.uid),
  );

  protected readonly nombreDueno = computed(
    () => this.users.profile(this.uid() ?? '')?.displayName ?? 'otro miembro',
  );

  protected readonly totales = computed(() => totalsOf(this.fuente() ?? new Map()));
  protected readonly valor = computed(() => this.valuation.value(this.fuente() ?? new Map()));

  /**
   * Vista de carpeta: todas las cartas del catálogo que pasan el filtro, tenga o no
   * copias. Las que faltan se pintan oscurecidas.
   */
  protected readonly carpeta = computed(() => {
    const fuente = this.fuente() ?? new Map<string, CardQty>();
    // Tener solo la promo (OPP-083) cuenta como tener la carta (OGN-083): van juntas.
    const tiene = (id: string) => {
      const q = fuente.get(id);
      return (!!q && q.normal + q.foil > 0) || this.copiasPromo(id) > 0;
    };
    const cartas = this.catalog.filter({
      texto: this.v.texto(),
      sets: this.v.set() ? [this.v.set()] : [],
      domains: this.v.dominio() ? [this.v.dominio()] : [],
      types: this.v.tipo() ? [this.v.tipo()] : [],
      rarities: this.v.rareza() ? [this.v.rareza()] : [],
    });
    // "No la quiero" solo cuenta en la colección propia: es una preferencia personal.
    const descartadas = this.propia() ? this.descartadas.ids() : new Set<string>();
    const pasa = this.filtroExtra();
    return this.ordenarCarpeta(this.filtrarCarpeta(cartas, tiene, descartadas, pasa));
  });

  /** Copias (de la colección que se está viendo) de las versiones promo de una carta. */
  protected copiasPromo(cardId: string): number {
    const fuente = this.fuente();
    if (!fuente) return 0;
    let n = 0;
    for (const p of this.catalog.promos(cardId)) {
      const q = fuente.get(p.cardId);
      if (q) n += q.normal + q.foil;
    }
    return n;
  }

  private filtrarCarpeta(
    cartas: CatalogCard[],
    tiene: (id: string) => boolean,
    descartadas: ReadonlySet<string>,
    pasa: (c: CatalogCard) => boolean,
  ): CatalogCard[] {
    switch (this.v.mostrar()) {
      case 'tengo':
        return cartas.filter((c) => tiene(c.cardId) && pasa(c));
      case 'faltan':
        return cartas.filter((c) => !tiene(c.cardId) && !descartadas.has(c.cardId) && pasa(c));
      case 'descartadas':
        return cartas.filter((c) => descartadas.has(c.cardId) && pasa(c));
      default:
        return cartas.filter(pasa);
    }
  }

  /** Las sin coste de energía (campos de batalla, runas…) van al final al ordenar por energía. */
  private ordenarCarpeta(cartas: CatalogCard[]): CatalogCard[] {
    const precio = (c: CatalogCard) => {
      const p = this.valuation.pricing(c.cardId);
      return Math.max(p.normal ?? 0, p.foil ?? 0);
    };
    switch (this.v.ordenCarpeta()) {
      case 'energia':
        return [...cartas].sort(
          (a, b) => (a.energy ?? 99) - (b.energy ?? 99) || a.name.localeCompare(b.name),
        );
      case 'valor':
        return [...cartas].sort((a, b) => precio(b) - precio(a));
      case 'nombre':
        return [...cartas].sort((a, b) => a.name.localeCompare(b.name));
      default:
        return cartas;
    }
  }

  protected readonly carpetaVisible = computed(() => this.carpeta().slice(0, this.v.limite()));

  /** Con un set elegido: cuántas cartas distintas de ese set hay en la colección. */
  protected readonly completado = computed(() => {
    const set = this.v.set();
    if (!set) return null;
    const fuente = this.fuente() ?? new Map<string, CardQty>();
    const tiene = (id: string) => {
      const q = fuente.get(id);
      return (!!q && q.normal + q.foil > 0) || this.copiasPromo(id) > 0;
    };
    // Las que no quieres no cuentan para completar el set (salvo que las tengas igualmente).
    const descartadas = this.propia() ? this.descartadas.ids() : new Set<string>();
    const todas = this.catalog.filter({ sets: [set] });
    const delSet = todas.filter((c) => tiene(c.cardId) || !descartadas.has(c.cardId));
    const tengo = delSet.filter((c) => tiene(c.cardId)).length;
    return {
      nombre: this.catalog.setName(set),
      tengo,
      total: delSet.length,
      sinContar: todas.length - delSet.length,
      porcentaje: delSet.length ? Math.floor((tengo / delSet.length) * 100) : 0,
    };
  });

  /**
   * Cuántas cartas distintas de cada dominio tiene (del set elegido, o de todos). Las de dos
   * dominios cuentan en los dos. Las que no quieres no cuentan, salvo que las tengas.
   */
  protected readonly porDominio = computed(() => {
    const fuente = this.fuente() ?? new Map<string, CardQty>();
    const tiene = (id: string) => {
      const q = fuente.get(id);
      return (!!q && q.normal + q.foil > 0) || this.copiasPromo(id) > 0;
    };
    const descartadas = this.propia() ? this.descartadas.ids() : new Set<string>();
    const cartas = this.catalog
      .filter({ sets: this.v.set() ? [this.v.set()] : [] })
      .filter((c) => tiene(c.cardId) || !descartadas.has(c.cardId));
    return DOMINIOS.map((dominio) => {
      const del = cartas.filter((c) => c.domains.includes(dominio));
      const tengo = del.filter((c) => tiene(c.cardId)).length;
      return {
        dominio,
        color: colorDominio(dominio),
        tengo,
        total: del.length,
        porcentaje: del.length ? Math.floor((tengo / del.length) * 100) : 0,
      };
    });
  });

  constructor() {
    // Al cambiar de miembro en el selector cambia :uid sin destruir la página.
    // Solo depende de :uid. loadOther lee signals antes de su primer await; sin untracked
    // el efecto se volvería a lanzar al llegar los datos.
    effect(() => {
      const uid = this.uid();
      const ajena = !this.propia();
      untracked(() => {
        if (uid && ajena) void this.col.loadOther(uid);
        // La búsqueda se conserva al volver de una ficha, pero no al cambiar de colección.
        this.v.entrar(uid ?? null);
      });
    });
  }

  protected readonly energias = ['0', '1', '2', '3', '4', '5', '6', '7'];
  protected readonly precios = ['1', '5', '20', '50'];

  /** Cuántos de "Más filtros" están puestos (para el número del botón). */
  protected readonly filtrosActivos = computed(
    () =>
      [
        this.v.energia(),
        this.v.dominio(),
        this.v.tipo(),
        this.v.rareza(),
        this.v.acabado(),
        this.v.precioMinimo(),
        this.v.power(),
      ].filter(Boolean).length,
  );

  protected limpiarFiltros(): void {
    for (const s of [
      this.v.energia,
      this.v.dominio,
      this.v.tipo,
      this.v.rareza,
      this.v.precioMinimo,
      this.v.power,
    ])
      s.set('');
    this.v.acabado.set('');
    this.v.limite.set(PRIMERA_TANDA);
  }

  /**
   * Los filtros que no hace el catálogo: energía, acabado (mira las copias de la colección
   * que se está viendo) y precio mínimo (el mayor entre normal y foil).
   */
  private readonly filtroExtra = computed(() => {
    const energia = this.v.energia();
    const acabado = this.v.acabado();
    const minimo = Number(this.v.precioMinimo()) || 0;
    const power = this.v.power();
    const fuente = this.fuente() ?? new Map<string, CardQty>();
    return (c: CatalogCard): boolean => {
      if (energia) {
        const e = Number(energia);
        if (c.energy === null || (e === 7 ? c.energy < 7 : c.energy !== e)) return false;
      }
      if (power) {
        if (power === 'no' ? c.power !== null : c.power === null) return false;
        if (power === '3' ? (c.power ?? 0) < 3 : power !== 'no' && c.power !== Number(power))
          return false;
      }
      if (acabado) {
        const q = fuente.get(c.cardId);
        if (acabado === 'foil' && !(q && q.foil > 0)) return false;
        if (acabado === 'normal' && !(q && q.normal > 0 && q.foil === 0)) return false;
      }
      if (minimo) {
        const p = this.valuation.pricing(c.cardId);
        if (Math.max(p.normal ?? 0, p.foil ?? 0) < minimo) return false;
      }
      return true;
    };
  });

  protected cambiarVista(vista: Vista): void {
    this.v.vista.set(vista);
    this.v.limite.set(PRIMERA_TANDA);
    // La selección múltiple solo existe en la carpeta.
    if (vista === 'lista' && this.seleccionando()) this.alternarSeleccionando();
  }

  protected elegirSet(id: string): void {
    this.v.set.set(id);
    this.v.limite.set(PRIMERA_TANDA);
  }

  /**
   * Cuántas tienes de cada set, para el selector de sets. Mismo criterio que el progreso
   * del set elegido: tener la promo cuenta como tener la carta y las que no quieres no
   * cuentan, salvo que las tengas.
   */
  protected readonly progresoSets = computed(() => {
    const fuente = this.fuente() ?? new Map<string, CardQty>();
    const tiene = (id: string) => {
      const q = fuente.get(id);
      return (!!q && q.normal + q.foil > 0) || this.copiasPromo(id) > 0;
    };
    const descartadas = this.propia() ? this.descartadas.ids() : new Set<string>();
    const progreso = new Map<string, ProgresoSet>();
    for (const s of this.catalog.sets()) {
      const delSet = this.catalog
        .filter({ sets: [s.id] })
        .filter((c) => tiene(c.cardId) || !descartadas.has(c.cardId));
      progreso.set(s.id, {
        tengo: delSet.filter((c) => tiene(c.cardId)).length,
        total: delSet.length,
      });
    }
    return progreso;
  });

  protected cambiar(destino: { set(v: never): void }, ev: Event): void {
    destino.set((ev.target as HTMLInputElement | HTMLSelectElement).value as never);
    this.v.limite.set(PRIMERA_TANDA);
  }

  ngOnInit(): void {
    void this.users.loadProfiles();
  }

  protected cambiarDueno(ev: Event): void {
    const uid = (ev.target as HTMLSelectElement).value;
    void this.router.navigate(uid ? ['/coleccion', uid] : ['/coleccion']);
  }

  private readonly todas = computed<Fila[]>(() => {
    const filas: Fila[] = [];
    for (const [cardId, q] of this.fuente() ?? new Map<string, CardQty>()) {
      const card = this.catalog.card(cardId);
      // Una carta guardada que ya no está en el catálogo (o un id mal importado) no se pierde de vista.
      if (!card) continue;
      const pricing = this.valuation.pricing(cardId);
      const parte = (precio: number | null, n: number) =>
        n === 0 ? 0 : precio === null ? null : precio * n;
      const vn = parte(pricing.normal, q.normal);
      const vf = parte(pricing.foil, q.foil);
      filas.push({
        card,
        pricing,
        qty: q,
        valor: vn === null || vf === null ? null : vn + vf,
        valorParcial: (vn ?? 0) + (vf ?? 0),
      });
    }
    return filas;
  });

  /** Cartas guardadas que no aparecen en el catálogo. */
  protected readonly huerfanas = computed(() => this.valor().fueraDeCatalogo);

  protected readonly filas = computed(() => {
    const pasa = this.filtroExtra();
    const v = this.v;
    // Mismo filtro que la carpeta (set, texto, dominio, tipo, rareza), para que las dos
    // vistas enseñen las mismas cartas. Una promo pasa si pasa su carta original.
    const validas = new Set(
      this.catalog
        .filter({
          texto: v.texto(),
          sets: v.set() ? [v.set()] : [],
          domains: v.dominio() ? [v.dominio()] : [],
          types: v.tipo() ? [v.tipo()] : [],
          rarities: v.rareza() ? [v.rareza()] : [],
        })
        .map((c) => c.cardId),
    );
    const filtradas = this.todas().filter(
      (f) =>
        (validas.has(f.card.cardId) || (!!f.card.promoDe && validas.has(f.card.promoDe))) &&
        pasa(f.card),
    );
    const ordenadas = [...filtradas];
    switch (this.orden()) {
      case 'valor':
        ordenadas.sort(
          (a, b) => b.valorParcial - a.valorParcial || a.card.name.localeCompare(b.card.name),
        );
        break;
      case 'nombre':
        ordenadas.sort((a, b) => a.card.name.localeCompare(b.card.name));
        break;
      case 'energia':
        ordenadas.sort(
          (a, b) =>
            (a.card.energy ?? 99) - (b.card.energy ?? 99) || a.card.name.localeCompare(b.card.name),
        );
        break;
      case 'set':
        ordenadas.sort(
          (a, b) =>
            a.card.set.localeCompare(b.card.set) || a.card.cardId.localeCompare(b.card.cardId),
        );
        break;
    }
    return ordenadas;
  });

  /** La lista también va por tandas: una colección grande son cientos de filas con sus +/−. */
  protected readonly filasVisibles = computed(() => this.filas().slice(0, this.v.limite()));

  protected nombre(cardId: string): string {
    return this.catalog.card(cardId)?.name ?? cardId;
  }
}
