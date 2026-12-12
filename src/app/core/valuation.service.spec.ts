import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { CatalogService } from './catalog.service';
import { MappingOverridesService } from './mapping-overrides.service';
import { PricesService } from './prices.service';
import { ValuationService, precioDe } from './valuation.service';

/** Una carta con precio, una sin precio normal, un token sin producto y una solo foil. */
const CATALOGO = {
  generado: '2026-10-24',
  fuente: 'test',
  sets: [{ id: 'RAD', name: 'Radiance', count: 3, released: '2026-10-23' }],
  cards: [
    {
      cardId: 'RAD-001',
      name: 'Con Precio',
      set: 'RAD',
      rarity: 'Common',
      type: 'Unit',
      domains: [],
    },
    {
      cardId: 'RAD-002',
      name: 'Sin Normal',
      set: 'RAD',
      rarity: 'Rare',
      type: 'Unit',
      domains: [],
    },
    { cardId: 'RAD-T01', name: 'Token', set: 'RAD', rarity: 'Common', type: 'Unit', domains: [] },
    // Como la Ahri de K/DA: solo foil, sin tendencia normal y con la foil rota.
    {
      cardId: 'KDA-001*',
      name: 'Solo Foil',
      set: 'RAD',
      rarity: 'Showcase',
      type: 'Legend',
      domains: [],
      soloFoil: true,
    },
    // Promo de RAD-001: sale dentro de la original, no como carta aparte.
    {
      cardId: 'OPP-001',
      name: 'Con Precio (Champion)',
      set: 'OPP',
      rarity: 'Promo',
      type: 'Unit',
      domains: [],
      promoDe: 'RAD-001',
    },
  ],
};

const MAPEO = {
  generado: '2026-10-24',
  cardmarketCreatedAt: '2026-10-24',
  mapping: {
    'RAD-001': { idProduct: 1, confianza: 'alta', motivo: '', candidatos: [1, 9] },
    'RAD-002': { idProduct: 2, confianza: 'baja', motivo: '', candidatos: [2] },
    'RAD-T01': { idProduct: null, confianza: 'sin-mapear', motivo: '', candidatos: [] },
    'KDA-001*': { idProduct: 3, confianza: 'alta', motivo: '', candidatos: [3] },
  },
  productos: { 1: 6659, 2: 6659, 3: 6938, 9: 6921 },
  expansiones: { 6659: 'RAD', 6921: null },
};

const PRECIOS = {
  updatedAt: '2026-10-24',
  prices: {
    1: { trend: 2, low: 1, avg7: 2, trendFoil: 10, lowFoil: 8 },
    2: { trend: null, low: null, avg7: null, trendFoil: 5, lowFoil: 4 },
    // Las cifras reales de la Ahri de K/DA el 2 de diciembre de 2026.
    3: { trend: null, low: 33, avg7: null, trendFoil: 6.95, lowFoil: 33, avg7Foil: 36.81 },
    9: { trend: 50, low: 40, avg7: 50, trendFoil: 100, lowFoil: 90 },
  },
};

function simularFetch(): void {
  const respuestas: Record<string, unknown> = {
    '/data/catalog.json': CATALOGO,
    '/data/mapping.json': MAPEO,
    '/api/prices': PRECIOS,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: url in respuestas,
      status: 200,
      json: async () => respuestas[url],
    })),
  );
}

describe('CatalogService', () => {
  beforeEach(() => {
    simularFetch();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
  });
  afterEach(() => vi.unstubAllGlobals());

  // Regresión: filter() y card() leían campos normales y un computed creado antes de
  // la carga se quedaba vacío para siempre (el catálogo enseñaba "0 cartas").
  it('un computed creado antes de cargar se actualiza cuando llegan los datos', async () => {
    const catalog = TestBed.inject(CatalogService);
    const filtradas = computed(() => catalog.filter({}).length);
    const carta = computed(() => catalog.card('rad-001')?.name);
    expect(filtradas()).toBe(0);
    expect(carta()).toBeUndefined();

    await catalog.load();

    expect(filtradas()).toBe(4);
    expect(carta()).toBe('Con Precio');
  });

  it('una promo con original no sale aparte: va dentro de la original', async () => {
    const catalog = TestBed.inject(CatalogService);
    await catalog.load();
    expect(catalog.filter({}).map((c) => c.cardId)).not.toContain('OPP-001');
    expect(catalog.filter({ texto: 'con precio' }).map((c) => c.cardId)).toEqual(['RAD-001']);
    // Pidiendo su set de promos expresamente, sí sale.
    expect(catalog.filter({ sets: ['OPP'] }).map((c) => c.cardId)).toEqual(['OPP-001']);
    expect(catalog.promos('rad-001').map((c) => c.cardId)).toEqual(['OPP-001']);
    expect(catalog.promos('OPP-001')).toEqual([]);
    // Sigue existiendo como carta: su ficha y sus copias van por su cardId.
    expect(catalog.card('OPP-001')?.promoDe).toBe('RAD-001');
  });

  it('etiqueta los candidatos con su set, o promos si la expansión no es de ninguno', async () => {
    const catalog = TestBed.inject(CatalogService);
    await catalog.load();
    expect(catalog.candidates('RAD-001')).toEqual([
      { idProduct: 1, idExpansion: 6659, set: 'RAD' },
      { idProduct: 9, idExpansion: 6921, set: null },
    ]);
    expect(catalog.setName(null)).toBe('Promos y extras');
  });
});

describe('ValuationService', () => {
  let valuation: ValuationService;

  beforeEach(async () => {
    simularFetch();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    await TestBed.inject(AuthService).signIn();
    await TestBed.inject(CatalogService).load();
    await TestBed.inject(PricesService).load();
    await TestBed.inject(MappingOverridesService).load();
    valuation = TestBed.inject(ValuationService);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('suma solo lo que tiene precio y aparta lo demás sin contarlo como 0 €', () => {
    const v = valuation.value(
      new Map([
        ['RAD-001', { normal: 2, foil: 1 }], // 2·2 + 1·10 = 14
        ['RAD-002', { normal: 3, foil: 1 }], // normal sin precio; foil 5
        ['RAD-T01', { normal: 4, foil: 0 }], // sin producto
        ['OGS-004-P', { normal: 1, foil: 0 }], // no está en el catálogo
      ]),
    );
    expect(v.total).toBe(19);
    expect(v.copiasValoradas).toBe(4);
    expect(v.sinPrecio).toEqual([
      { cardId: 'RAD-002', finish: 'normal', copias: 3 },
      { cardId: 'RAD-T01', finish: 'normal', copias: 4 },
    ]);
    expect(v.copiasSinPrecio).toBe(7);
    expect(v.fueraDeCatalogo).toEqual(['OGS-004-P']);
  });

  it('una carta solo foil guardada como normal vale lo que la foil', () => {
    const p = valuation.pricing('KDA-001*');
    expect(p.normal).toBe(36.81);
    expect(p.origen.normal).toBe('foil');
    // Una carta que también existe en normal no toma el precio foil: sigue sin precio.
    expect(valuation.pricing('RAD-002').normal).toBeNull();
    const v = valuation.value(new Map([['KDA-001*', { normal: 1, foil: 0 }]]));
    expect(v.total).toBe(36.81);
    expect(v.sinPrecio).toEqual([]);
  });

  it('una tendencia por debajo de la mitad de la oferta más barata se cambia por la media de 7 días', () => {
    const p = valuation.pricing('KDA-001*');
    expect(p.foil).toBe(36.81);
    expect(p.origen.foil).toBe('media7');
    // Una tendencia normal se respeta.
    expect(valuation.pricing('RAD-001').foil).toBe(10);
    expect(valuation.pricing('RAD-001').origen.foil).toBe('tendencia');
  });

  it('una corrección manual manda sobre el mapeo y cuenta como fiable', async () => {
    expect(valuation.pricing('RAD-001').normal).toBe(2);

    await TestBed.inject(MappingOverridesService).set('rad-001', 9);

    const p = valuation.pricing('RAD-001');
    expect(p.idProduct).toBe(9);
    expect(p.normal).toBe(50);
    expect(p.corregido).toBe(true);
    expect(p.confianza).toBe('alta');
    expect(p.motivo).toBe('Corregido a mano por Fran (demo)');

    await TestBed.inject(MappingOverridesService).clear('RAD-001');
    expect(valuation.pricing('RAD-001').idProduct).toBe(1);
  });
});

describe('precioDe', () => {
  it('usa la tendencia cuando cuadra con la media', () => {
    expect(precioDe(30, 28, 33)).toEqual({ precio: 30, origen: 'tendencia' });
  });

  it('usa la media de 7 días si la tendencia es menos del 70 % de ella', () => {
    // La Ahri de K/DA: 16,90 € de tendencia, 30 € la más barata y 33,85 € de media.
    expect(precioDe(16.9, 30, 33.85)).toEqual({ precio: 33.85, origen: 'media7' });
  });

  it('sin media de 7 días se queda con la tendencia', () => {
    expect(precioDe(5, 30, null)).toEqual({ precio: 5, origen: 'tendencia' });
  });
});
