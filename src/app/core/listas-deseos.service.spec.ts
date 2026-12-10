import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { DEMO } from './demo';
import { ListasDeseosService, MAX_LISTAS } from './listas-deseos.service';

/** Sobre el almacén del modo demo, como los demás servicios con datos del usuario. */
describe('ListasDeseosService (modo demo)', () => {
  let listas: ListasDeseosService;

  async function nuevaInstancia(): Promise<ListasDeseosService> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    await TestBed.inject(AuthService).signIn();
    const s = TestBed.inject(ListasDeseosService);
    await s.load();
    return s;
  }

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    listas = await nuevaInstancia();
  });

  it('el modo demo está activo (si no, estos tests no prueban nada)', () => {
    expect(DEMO).toBe(true);
  });

  it('crea listas, les añade cartas y lo guarda de verdad', async () => {
    const id = listas.crear('  Mazo de Jinx  ')!;
    expect(id).toBeTruthy();
    const v = listas.vista(id);
    v.add('ogn-202');
    v.adjust('OGN-202', 2);
    v.setNota('OGN-202', 'foil');
    v.add('SFD-010');
    v.remove('SFD-010');
    await listas.flush();

    const otra = await nuevaInstancia();
    expect(otra.listas().map((l) => l.nombre)).toEqual(['Mazo de Jinx']);
    expect(otra.vista(id).get('OGN-202')).toEqual({ qty: 3, nota: 'foil' });
    expect(otra.vista(id).entries().size).toBe(1);
  });

  it('borra una lista sin tocar las demás', async () => {
    const a = listas.crear('A')!;
    const b = listas.crear('B')!;
    listas.vista(b).add('OGN-001');
    listas.borrar(a);
    await listas.flush();
    const otra = await nuevaInstancia();
    expect(otra.listas().map((l) => l.id)).toEqual([b]);
    expect(otra.vista(b).get('OGN-001')?.qty).toBe(1);
  });

  it('pide nombre y respeta el máximo de listas', () => {
    expect(listas.crear('   ')).toBeNull();
    expect(listas.error()).toContain('nombre');
    for (let i = 0; i < MAX_LISTAS; i++) expect(listas.crear(`L${i}`)).toBeTruthy();
    expect(listas.crear('Una más')).toBeNull();
  });

  it('pide varias cartas de una vez sin bajar lo que ya se pedía', async () => {
    const id = listas.crear('Mazo')!;
    listas.vista(id).add('OGN-001');
    listas.vista(id).adjust('OGN-001', 3); // ya pedía 4
    listas.pedirVarias(
      id,
      new Map([
        ['OGN-001', 2],
        ['ogn-002', 3],
      ]),
    );
    await listas.flush();
    const otra = await nuevaInstancia();
    expect(otra.vista(id).get('OGN-001')?.qty).toBe(4);
    expect(otra.vista(id).get('OGN-002')?.qty).toBe(3);
  });

  it('bajar las copias a 0 quita la carta de la lista', () => {
    const id = listas.crear('X')!;
    const v = listas.vista(id);
    v.add('OGN-001');
    v.adjust('OGN-001', -1);
    expect(v.get('OGN-001')).toBeUndefined();
  });
});
