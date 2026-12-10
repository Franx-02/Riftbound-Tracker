import { CatalogCard } from './catalog.service';
import { MAX_LINEAS_CARDMARKET, lineaCardmarket, tandasCardmarket } from './cardmarket';

const carta = (cardId: string, name: string, set: string, setName: string, rarity = 'Common') =>
  ({ cardId, name, set, setName, rarity }) as CatalogCard;

describe('exportar a Cardmarket', () => {
  it('una línea por carta: copias, nombre y expansión entre paréntesis', () => {
    expect(lineaCardmarket(carta('OGN-083', 'Consult the Past', 'OGN', 'Origins'), 2)).toBe(
      '2 Consult the Past (Origins)',
    );
    expect(lineaCardmarket(carta('OGS-011', 'Flash', 'OGS', 'Proving Grounds'), 2)).toBe(
      '2 Flash (Proving Grounds)',
    );
  });

  it('quita nuestras coletillas del nombre, que Cardmarket no tiene', () => {
    expect(
      lineaCardmarket(carta('OGN-039A', "Kai'Sa, Survivor (Alternate Art)", 'OGN', 'Origins'), 1),
    ).toBe("1 Kai'Sa, Survivor (Origins)");
  });

  it('una promo de un set normal va a la expansión de promos de ese set', () => {
    const akali = carta(
      'VEN-139A',
      'Akali, Rogue Assassin (Gift of the Rift)',
      'VEN',
      'Vendetta',
      'Promo',
    );
    expect(lineaCardmarket(akali, 1)).toBe('1 Akali, Rogue Assassin (Vendetta: Promos)');
  });

  it('los sets que se llaman distinto en Cardmarket van sin expansión', () => {
    const opp = carta('OPP-083', 'Consult the Past', 'OPP', 'Riftbound Organized Play Promotional Cards', 'Promo');
    const kda = carta('KDA-001*', 'Ahri, Nine-Tailed Fox', 'KDA', 'Riftbound x K/DA: Couture Collection', 'Showcase');
    expect(lineaCardmarket(opp, 1)).toBe('1 Consult the Past');
    expect(lineaCardmarket(kda, 1)).toBe('1 Ahri, Nine-Tailed Fox');
  });

  it('parte en tandas de 100 y salta lo que ya no falta', () => {
    const peticiones = Array.from({ length: 230 }, (_, i) => ({
      card: carta(`OGN-${String(i).padStart(3, '0')}`, `Carta ${i}`, 'OGN', 'Origins'),
      copias: i === 5 ? 0 : 1,
    }));
    const tandas = tandasCardmarket(peticiones);
    expect(tandas.map((t) => t.length)).toEqual([MAX_LINEAS_CARDMARKET, MAX_LINEAS_CARDMARKET, 29]);
    expect(tandas.flat()).not.toContain('0 Carta 5 (Origins)');
    expect(tandasCardmarket([])).toEqual([]);
  });
});
