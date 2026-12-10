import { CatalogCard, CatalogSet } from './catalog.service';
import { colorSet, esSetPrincipal, nombreCortoSet, portadasDeSets } from './sets';

const set = (id: string, name: string, count: number): CatalogSet =>
  ({ id, name, count, released: '2026-01-01' }) as CatalogSet;

const carta = (p: Partial<CatalogCard> & { cardId: string }) =>
  ({
    set: p.cardId.slice(0, 3),
    rarity: 'Common',
    orientation: 'portrait',
    signature: false,
    overnumbered: false,
    imgUrl: `https://img/${p.cardId}.png`,
    ...p,
  }) as CatalogCard;

describe('sets', () => {
  it('los sets principales son expansiones; promos, mazos de inicio y especiales van aparte', () => {
    expect(esSetPrincipal(set('OGN', 'Origins', 358))).toBe(true);
    expect(esSetPrincipal(set('OPP', 'Riftbound Organized Play Promotional Cards', 221))).toBe(false);
    expect(esSetPrincipal(set('OGS', 'Proving Grounds', 24))).toBe(false);
    expect(esSetPrincipal(set('KDA', 'Riftbound x K/DA: Couture Collection', 5))).toBe(false);
  });

  it('acorta los nombres largos de Riftbound', () => {
    expect(nombreCortoSet('Riftbound Organized Play Promotional Cards')).toBe('Organized Play Promos');
    expect(nombreCortoSet('Riftbound x K/DA: Couture Collection')).toBe('K/DA: Couture Collection');
    expect(nombreCortoSet('Origins')).toBe('Origins');
  });

  it('cada set tiene su color, y los desconocidos gris', () => {
    expect(colorSet('OGN')).toBe('#1f3f8f');
    expect(colorSet('XXX')).toBe('#6b7280');
  });

  it('la portada es la showcase vertical sin firmar, o la de mayor rareza', () => {
    const portadas = portadasDeSets([
      carta({ cardId: 'OGN-001', rarity: 'Common' }),
      carta({ cardId: 'OGN-299*', rarity: 'Showcase', signature: true }),
      carta({ cardId: 'OGN-310', rarity: 'Showcase', orientation: 'landscape' }),
      carta({ cardId: 'OGN-300', rarity: 'Showcase' }),
      carta({ cardId: 'SFD-010', rarity: 'Rare' }),
      carta({ cardId: 'SFD-002', rarity: 'Epic', imgUrl: '' }),
    ]);
    expect(portadas.get('OGN')?.cardId).toBe('OGN-300');
    // La épica no tiene imagen: gana la rara.
    expect(portadas.get('SFD')?.cardId).toBe('SFD-010');
  });
});
