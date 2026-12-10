import { CatalogSet } from './catalog.service';
import { EMBLEMA_SET, colorSet, emblemaSet, esSetPrincipal, nombreCortoSet } from './sets';

const set = (id: string, name: string, count: number): CatalogSet =>
  ({ id, name, count, released: '2026-01-01' }) as CatalogSet;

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

  it('cada set tiene su color y su emblema; los desconocidos, gris y la estrella', () => {
    expect(colorSet('OGN')).toBe('#1f3f8f');
    expect(colorSet('XXX')).toBe('#6b7280');
    for (const id of ['OGN', 'SFD', 'UNL', 'VEN', 'RAD']) {
      expect(emblemaSet(id)).toBe(EMBLEMA_SET[id]);
    }
    expect(emblemaSet('XXX')).toBe(EMBLEMA_SET['PR']);
  });
});
