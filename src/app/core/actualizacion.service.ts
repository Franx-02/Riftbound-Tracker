import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/** Si la versión nueva llega antes de esto desde que se abrió la app, se recarga sola. */
const RECARGA_AUTOMATICA_MS = 20_000;

/**
 * Pasa a la versión nueva de la app cuando el service worker la tiene lista.
 *
 * Sin esto, la primera visita tras cada despliegue enseña la versión cacheada (catálogo,
 * precios y código viejos) y la nueva solo aparece al recargar: tras subir las cartas
 * K/DA, al entrar no salían en la colección. Si la versión nueva llega nada más abrir,
 * se recarga sola, antes de que dé tiempo a tocar nada; si llega más tarde (la app lleva
 * rato abierta o vuelve del segundo plano en el móvil), se avisa y recarga quien quiera.
 */
@Injectable({ providedIn: 'root' })
export class ActualizacionService {
  private readonly sw = inject(SwUpdate);
  private readonly destroy = inject(DestroyRef);
  private readonly abierta = Date.now();

  /** Hay versión nueva descargada y esperando a que se recargue. */
  readonly lista = signal(false);

  /** Aparte para poder sustituirlo en los tests: jsdom no deja tocar location.reload. */
  recargar: () => void = () => location.reload();

  iniciar(): void {
    if (!this.sw.isEnabled) return;
    const sub = this.sw.versionUpdates.subscribe((e) => {
      if (e.type !== 'VERSION_READY') return;
      if (Date.now() - this.abierta < RECARGA_AUTOMATICA_MS) void this.aplicar();
      else this.lista.set(true);
    });
    // La caché quedó a medias (borrado de datos, espacio): solo se arregla recargando.
    const roto = this.sw.unrecoverable.subscribe(() => this.recargar());
    // Una PWA puede pasar días abierta en el móvil: se comprueba al volver a primer plano.
    const alVolver = () => {
      if (document.visibilityState === 'visible') this.sw.checkForUpdate().catch(() => {});
    };
    document.addEventListener('visibilitychange', alVolver);
    // El aviso VERSION_READY puede llegar antes de suscribirse y perderse: se pregunta ya.
    this.sw.checkForUpdate().catch(() => {});
    this.destroy.onDestroy(() => {
      sub.unsubscribe();
      roto.unsubscribe();
      document.removeEventListener('visibilitychange', alVolver);
    });
  }

  async aplicar(): Promise<void> {
    try {
      await this.sw.activateUpdate();
    } catch {
      // Si no se puede activar, recargar ya trae la versión nueva igualmente.
    }
    this.recargar();
  }
}
