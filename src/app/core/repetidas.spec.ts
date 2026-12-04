import { CatalogCard } from './catalog.service';
import { CardQty } from './collection.service';
import { repetidas, tipoRepetida, valorSobrante } from './repetidas';

function carta(parcial: Partial<CatalogCard> & { cardId: string }): CatalogCard {
  return {
    riftboundId: parcial.cardId.toLowerCase(),
    name: parcial.cardId,
    num: 1,
    set: 'OGN',
    setName: 'Origins',
    type: 'Unit',
    supertype: null,
    rarity: 'Common',
    domains: ['Fury'],
    energy: 2,
    might: 2,
    power: null,
    text: '',
    flavour: null,
    tags: [],
    artist: null,
    imgUrl: '',
    orientation: 'portrait',
    alt: false,
    signature: false,
    overnumbered: false,
    ...parcial,
  };
}

const CARTAS = new Map(
  [
    carta({ cardId: 'OGN-003', name: 'Brawl', type: 'Spell' }),
    carta({ cardId: 'OGN-003A', name: 'Brawl (Alternate Art)', type: 'Spell', alt: true }),
    carta({ cardId: 'OPP-003', name: 'Brawl', type: 'Spell', set: 'OPP' }),
    carta({ cardId: 'OGN-010', name: 'Noxus Hopeful' }),
    carta({ cardId: 'OGN-247', name: "Kai'Sa, Daughter of the Void", type: 'Legend' }),
    carta({ cardId: 'KDA-003*', name: "Kai'Sa, Daughter of the Void", type: 'Legend', set: 'KDA' }),
    carta({ cardId: 'OGN-298', name: 'Zaun Warrens', type: 'Battlefield' }),
    carta({ cardId: 'OGN-007', name: 'Fury Rune', type: 'Rune' }),
    carta({ cardId: 'RAD-T01', name: 'Recruit', type: 'Unit', supertype: 'Token' }),
  ].map((c) => [c.cardId, c]),
);

const col = (entradas: [string, number, number?][]) =>
  new Map<string, CardQty>(entradas.map(([id, normal, foil = 0]) => [id, { normal, foil }]));

const buscar = (id: string) => CARTAS.get(id);

describe('repetidas', () => {
  it('umbrales: 4 copias en cartas, 2 en Leyendas y 2 en campos de batalla', () => {
    const r = repetidas(
      col([
        ['OGN-010', 3], // 3 copias de carta: no es repetida
        ['OGN-003', 4], // 4: repetida, sobra 1
        ['OGN-247', 2], // Leyenda ×2: sobra 1
        ['OGN-298', 1, 1], // campo ×2 sumando normal y foil: sobra 1
      ]),
      buscar,
    );
    expect(r.map((x) => [x.nombre, x.tipo, x.copias, x.sobran])).toEqual([
      ["Kai'Sa, Daughter of the Void", 'leyenda', 2, 1],
      ['Zaun Warrens', 'campo', 2, 1],
      ['Brawl', 'carta', 4, 1],
    ]);
  });

  it('por defecto suma las versiones de una misma carta', () => {
    const r = repetidas(
      col([
        ['OGN-003', 2],
        ['OGN-003A', 1],
        ['OPP-003', 0, 2],
        ['OGN-247', 1],
        ['KDA-003*', 1],
      ]),
      buscar,
    );
    const brawl = r.find((x) => x.nombre === 'Brawl')!;
    expect(brawl.copias).toBe(5);
    expect(brawl.sobran).toBe(2);
    // De la que más copias tienes a la que menos.
    expect(brawl.versiones.map((v) => v.card.cardId)).toEqual(['OGN-003', 'OPP-003', 'OGN-003A']);
    expect(r.find((x) => x.tipo === 'leyenda')?.copias).toBe(2);
  });

  it('contando cada versión por separado, solo salen las que pasan el umbral solas', () => {
    const r = repetidas(
      col([
        ['OGN-003', 4],
        ['OGN-003A', 1],
        ['OGN-247', 1],
        ['KDA-003*', 1],
      ]),
      buscar,
      true,
    );
    expect(r.map((x) => x.clave)).toEqual(['carta|OGN-003']);
  });

  it('las runas, los tokens y las cartas fuera del catálogo no cuentan', () => {
    const r = repetidas(
      col([
        ['OGN-007', 12],
        ['RAD-T01', 9],
        ['XXX-999', 9],
      ]),
      buscar,
    );
    expect(r).toEqual([]);
    expect(tipoRepetida(CARTAS.get('OGN-007')!)).toBeNull();
  });

  it('lo que sobra vale lo de las copias más baratas, sin inventar las que no tienen precio', () => {
    const [brawl] = repetidas(
      col([
        ['OGN-003', 3], // 0,10 € cada una
        ['OGN-003A', 1], // 5 €
        ['OPP-003', 0, 2], // sin precio
      ]),
      buscar,
    );
    expect(brawl.sobran).toBe(3);
    const precios: Record<string, number | null> = { 'OGN-003': 0.1, 'OGN-003A': 5, 'OPP-003': null };
    // Sobran las tres más baratas de precio conocido: 0,10 × 3. Las que no tienen precio
    // van al final y no entran.
    expect(valorSobrante(brawl, (id) => precios[id])).toEqual({ valor: 0.3, sinPrecio: 0 });

    const [solo] = repetidas(col([['OPP-003', 0, 4]]), buscar);
    expect(valorSobrante(solo, (id) => precios[id])).toEqual({ valor: 0, sinPrecio: 1 });
  });
});
