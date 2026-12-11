import { TestBed } from '@angular/core/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { ActualizacionService } from './actualizacion.service';

/** Un service worker de mentira: los eventos se disparan a mano. */
function swFalso(habilitado = true) {
  return {
    isEnabled: habilitado,
    versionUpdates: new Subject<VersionEvent>(),
    unrecoverable: new Subject<{ type: 'UNRECOVERABLE_STATE'; reason: string }>(),
    activateUpdate: vi.fn(async () => true),
    checkForUpdate: vi.fn(async () => false),
  };
}

const lista = (): VersionEvent => ({
  type: 'VERSION_READY',
  currentVersion: { hash: 'vieja' },
  latestVersion: { hash: 'nueva' },
});

describe('ActualizacionService', () => {
  let sw: ReturnType<typeof swFalso>;
  let act: ActualizacionService;
  let recargar: ReturnType<typeof vi.fn<() => void>>;

  function crear(habilitado = true): void {
    sw = swFalso(habilitado);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: SwUpdate, useValue: sw }] });
    act = TestBed.inject(ActualizacionService);
    recargar = vi.fn<() => void>();
    act.recargar = recargar;
    act.iniciar();
  }

  afterEach(() => vi.useRealTimers());

  it('si la versión nueva llega nada más abrir, la activa y recarga sola', async () => {
    crear();
    sw.versionUpdates.next(lista());
    await vi.waitFor(() => expect(recargar).toHaveBeenCalledTimes(1));
    expect(sw.activateUpdate).toHaveBeenCalled();
    expect(act.lista()).toBe(false);
  });

  it('si llega con la app ya en uso, solo avisa; recarga al pulsar Actualizar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    crear();
    vi.setSystemTime(Date.now() + 60_000);
    sw.versionUpdates.next(lista());
    expect(act.lista()).toBe(true);
    expect(recargar).not.toHaveBeenCalled();
    await act.aplicar();
    expect(recargar).toHaveBeenCalledTimes(1);
  });

  it('ignora los demás eventos del service worker', () => {
    crear();
    sw.versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'nueva' } });
    expect(recargar).not.toHaveBeenCalled();
    expect(act.lista()).toBe(false);
  });

  it('con la caché rota recarga, y al volver a primer plano busca versión nueva', () => {
    crear();
    sw.unrecoverable.next({ type: 'UNRECOVERABLE_STATE', reason: 'prueba' });
    expect(recargar).toHaveBeenCalledTimes(1);
    // Al arrancar ya pregunta una vez; lo que se prueba aquí es la vuelta a primer plano.
    expect(sw.checkForUpdate).toHaveBeenCalledTimes(1);
    sw.checkForUpdate.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sw.checkForUpdate).toHaveBeenCalled();
  });

  it('sin service worker (desarrollo, tests) no hace nada', () => {
    crear(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(sw.checkForUpdate).not.toHaveBeenCalled();
  });
});
