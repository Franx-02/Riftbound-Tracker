import { Directive, ElementRef, NgZone, OnDestroy, OnInit, inject, input } from '@angular/core';

/** Cuánto se acerca la inclinación a su objetivo en cada fotograma (0-1, más es más rápido). */
const SEGUIR = 0.14;
/** Al salir el puntero la carta vuelve más despacio a su sitio. */
const VOLVER = 0.06;
/** Píxeles de margen alrededor de la carta antes de soltarla (evita el parpadeo en el borde). */
const MARGEN = 10;

interface Estado {
  rx: number;
  ry: number;
  mx: number;
  my: number;
  brillo: number;
}

/**
 * Inclina en 3D lo que lleve `appInclinar` según dónde esté el puntero, con un brillo
 * que lo sigue (más fuerte con `[holo]="true"`, para las foil). Escribe solo variables
 * CSS (--rx, --ry, --mx, --my, --brillo) y el estilo vive en styles.scss (`.inclinable`).
 *
 * Sin parpadeo:
 * - Al entrar el puntero, la carta lo sigue por la ventana y lo suelta al salir de su
 *   rectángulo más un margen. Antes se soltaba con el `pointerleave` de la propia carta,
 *   que al inclinarse cambia de silueta: con el puntero en el borde, la carta lo "perdía",
 *   volvía recta, lo recuperaba y vuelta a empezar.
 * - Nada salta: cada fotograma la inclinación se acerca un poco a su objetivo (rápido al
 *   seguir al puntero, despacio al volver a su sitio), en vez de transiciones CSS que se
 *   cortaban a medias en cada movimiento.
 *
 * Fuera de la zona de Angular: mover el ratón no dispara detección de cambios. Con
 * "reducir movimiento" o puntero táctil no hace nada.
 */
@Directive({
  selector: '[appInclinar]',
  host: { class: 'inclinable', '[class.holo]': 'holo()' },
})
export class InclinarDirective implements OnInit, OnDestroy {
  /** Grados máximos de giro. */
  readonly appInclinar = input<number | ''>(10);
  readonly holo = input(false);

  private readonly el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private readonly zone = inject(NgZone);
  private frame = 0;
  private quitar: (() => void) | null = null;

  private actual: Estado = { rx: 0, ry: 0, mx: 50, my: 50, brillo: 0 };
  private objetivo: Estado = { rx: 0, ry: 0, mx: 50, my: 50, brillo: 0 };
  private dentro = false;

  ngOnInit(): void {
    if (
      typeof matchMedia === 'undefined' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !matchMedia('(hover: hover)').matches
    )
      return;
    this.zone.runOutsideAngular(() => {
      const mover = (e: PointerEvent) => {
        const r = this.el.getBoundingClientRect();
        // Fuera del rectángulo más un margen: se suelta. El margen absorbe lo que cambia la
        // silueta al inclinarse, así que en el borde ya no entra y sale sin parar.
        if (
          e.clientX < r.left - MARGEN ||
          e.clientX > r.right + MARGEN ||
          e.clientY < r.top - MARGEN ||
          e.clientY > r.bottom + MARGEN
        ) {
          salir();
          return;
        }
        const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
        const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
        const max = Number(this.appInclinar()) || 10;
        this.objetivo = {
          ry: (x - 0.5) * 2 * max,
          rx: (0.5 - y) * 2 * max,
          mx: x * 100,
          my: y * 100,
          brillo: 1,
        };
        this.animar();
      };
      const salir = () => {
        if (!this.dentro) return;
        this.dentro = false;
        window.removeEventListener('pointermove', mover);
        this.objetivo = { ...this.objetivo, rx: 0, ry: 0, brillo: 0 };
        this.animar();
      };
      // Al entrar en la carta se empieza a seguir el puntero por toda la ventana (solo
      // esta carta: las demás no escuchan nada hasta que el puntero entra en ellas).
      const entrar = (e: PointerEvent) => {
        if (this.dentro) return;
        this.dentro = true;
        window.addEventListener('pointermove', mover, { passive: true });
        mover(e);
      };
      this.el.addEventListener('pointerenter', entrar);
      // El puntero sale de la ventana o se cambia de pestaña: se suelta.
      document.documentElement.addEventListener('pointerleave', salir);
      window.addEventListener('blur', salir);
      this.quitar = () => {
        this.el.removeEventListener('pointerenter', entrar);
        window.removeEventListener('pointermove', mover);
        document.documentElement.removeEventListener('pointerleave', salir);
        window.removeEventListener('blur', salir);
      };
    });
  }

  /** Arranca el bucle de fotogramas si no está en marcha; se para solo al llegar. */
  private animar(): void {
    if (this.frame) return;
    const paso = () => {
      const k = this.dentro ? SEGUIR : VOLVER;
      const a = this.actual;
      const o = this.objetivo;
      let falta = 0;
      for (const clave of ['rx', 'ry', 'mx', 'my', 'brillo'] as const) {
        const d = o[clave] - a[clave];
        a[clave] += d * k;
        falta = Math.max(falta, Math.abs(d));
      }
      const s = this.el.style;
      s.setProperty('--rx', `${a.rx.toFixed(2)}deg`);
      s.setProperty('--ry', `${a.ry.toFixed(2)}deg`);
      s.setProperty('--mx', `${a.mx.toFixed(1)}%`);
      s.setProperty('--my', `${a.my.toFixed(1)}%`);
      s.setProperty('--brillo', a.brillo.toFixed(3));
      if (falta > 0.02) {
        this.frame = requestAnimationFrame(paso);
      } else {
        this.frame = 0;
      }
    };
    this.frame = requestAnimationFrame(paso);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.quitar?.();
  }
}
