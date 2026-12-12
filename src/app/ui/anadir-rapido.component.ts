import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { CatalogCard, CatalogService } from '../core/catalog.service';
import { CollectionService, Finish } from '../core/collection.service';
import { ThumbPipe } from './pipes';

interface Anadida {
  card: CatalogCard;
  finish: Finish;
  /** Copias de ese acabado después de añadirla. */
  total: number;
}

/**
 * Añadir rápido: se escribe el nombre o el código, Intro suma una copia normal (Mayús+Intro,
 * foil) a la primera coincidencia, o a la elegida con las flechas, y el campo se vacía para
 * la siguiente. Debajo, las últimas añadidas, cada una con su deshacer.
 */
@Component({
  selector: 'app-anadir-rapido',
  imports: [ThumbPipe],
  template: `
    <section class="rapido" aria-label="Añadir cartas rápido">
      <input
        #campo
        type="search"
        placeholder="Nombre o código, p. ej. OGN-042 o Annie"
        aria-label="Carta a añadir"
        autocomplete="off"
        enterkeyhint="done"
        [value]="texto()"
        (input)="escribir($event)"
        (keydown)="tecla($event)"
      />
      <p class="ayuda muted">
        <kbd>Intro</kbd> normal · <kbd>Mayús</kbd>+<kbd>Intro</kbd> foil · <kbd>↑</kbd><kbd>↓</kbd>
        elegir
      </p>
      @if (resultados().length) {
        <ul class="resultados" role="listbox">
          @for (c of resultados(); track c.cardId; let i = $index) {
            <li role="option" [attr.aria-selected]="i === elegida()" [class.activa]="i === elegida()">
              @if (c.imgUrl) {
                <img [src]="c.imgUrl | thumb: 80" alt="" loading="lazy" />
              } @else {
                <span class="sin-img"></span>
              }
              <span class="nombre">
                {{ c.name }}
                <small class="muted">{{ c.cardId }} · {{ c.rarity }}</small>
              </span>
              <span class="tengo muted">{{ copias(c.cardId) }}</span>
              <button type="button" (click)="anadir(c, 'normal')">+ normal</button>
              <button type="button" class="foil" (click)="anadir(c, 'foil')">+ foil</button>
            </li>
          }
        </ul>
      } @else if (texto().trim()) {
        <p class="muted">Ninguna carta con «{{ texto() }}».</p>
      }
      @if (recientes().length) {
        <ul class="recientes">
          @for (a of recientes(); track $index) {
            <li>
              <span>
                + {{ a.card.name }} <small class="muted">{{ a.card.cardId }}</small>
                {{ a.finish === 'foil' ? '(foil)' : '' }} → {{ a.total }}
              </span>
              <button type="button" class="deshacer" (click)="deshacer($index)">Deshacer</button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .rapido {
      display: grid;
      gap: 0.5rem;
      padding: 0.75rem;
      border: 1px solid var(--border-claro);
      border-radius: 12px;
      background: var(--surface);
      margin-bottom: 0.75rem;
    }
    input {
      width: 100%;
      font-size: 1rem;
    }
    .ayuda {
      margin: 0;
      font-size: 0.8rem;
    }
    kbd {
      border: 1px solid var(--border-claro);
      border-radius: 4px;
      padding: 0 0.3em;
      font-size: 0.75rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 0.25rem;
    }
    .resultados li {
      display: grid;
      grid-template-columns: 32px 1fr auto auto auto;
      align-items: center;
      gap: 0.5rem;
      padding: 0.25rem 0.4rem;
      border-radius: 8px;
    }
    .resultados li.activa {
      background: var(--accent-suave);
      outline: 1px solid var(--accent);
    }
    img,
    .sin-img {
      width: 32px;
      height: 45px;
      object-fit: cover;
      border-radius: 3px;
      background: var(--surface-2);
    }
    .nombre {
      display: grid;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .tengo {
      font-size: 0.8rem;
    }
    button {
      padding: 0.3rem 0.5rem;
      font-size: 0.8rem;
      white-space: nowrap;
    }
    button.foil {
      color: var(--accent);
    }
    .recientes li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.85rem;
    }
    @media (max-width: 420px) {
      .resultados li {
        grid-template-columns: 32px 1fr auto auto;
      }
      .tengo {
        display: none;
      }
    }
  `,
})
export class AnadirRapidoComponent {
  private readonly catalog = inject(CatalogService);
  private readonly col = inject(CollectionService);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  protected readonly texto = signal('');
  protected readonly elegida = signal(0);
  protected readonly recientes = signal<Anadida[]>([]);
  protected readonly resultados = computed(() => this.catalog.search(this.texto(), 6));

  protected copias(cardId: string): string {
    const q = this.col.qty(cardId);
    if (!q.normal && !q.foil) return 'no la tienes';
    return q.foil ? `${q.normal} + ${q.foil} foil` : `tienes ${q.normal}`;
  }

  protected escribir(ev: Event): void {
    this.texto.set((ev.target as HTMLInputElement).value);
    this.elegida.set(0);
  }

  protected tecla(ev: KeyboardEvent): void {
    const n = this.resultados().length;
    if (ev.key === 'ArrowDown' && n) {
      ev.preventDefault();
      this.elegida.update((i) => (i + 1) % n);
    } else if (ev.key === 'ArrowUp' && n) {
      ev.preventDefault();
      this.elegida.update((i) => (i - 1 + n) % n);
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const c = this.resultados()[this.elegida()];
      if (c) this.anadir(c, ev.shiftKey ? 'foil' : 'normal');
    } else if (ev.key === 'Escape') {
      this.texto.set('');
    }
  }

  protected anadir(card: CatalogCard, finish: Finish): void {
    this.col.adjust(card.cardId, finish, 1);
    const total = this.col.qty(card.cardId)[finish];
    this.recientes.update((r) => [{ card, finish, total }, ...r].slice(0, 8));
    this.texto.set('');
    this.elegida.set(0);
    this.campo().nativeElement.focus();
  }

  protected deshacer(i: number): void {
    const a = this.recientes()[i];
    if (!a) return;
    if (this.col.qty(a.card.cardId)[a.finish] > 0) this.col.adjust(a.card.cardId, a.finish, -1);
    this.recientes.update((r) => r.filter((_, j) => j !== i));
  }
}
