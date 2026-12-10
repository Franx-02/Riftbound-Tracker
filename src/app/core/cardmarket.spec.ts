import { CatalogCard } from './catalog.service';
import { MAX_LINEAS_CARDMARKET, lineaCardmarket, tandasCardmarket } from './cardmarket';

const carta = (cardId: string, name: string) => ({ cardId, name }) as CatalogCard;

describe('exportar a Cardmarket', () => {
  it('una línea por carta: copias, nombre y código', () => {
    expect(lineaCardmarket(carta('OGN-083', 'Consult the Past'), 2)).toBe('2 Consult the Past OGN-083');
  });

  it('quita nuestras coletillas del nombre, que Cardmarket no tiene', () => {
    expect(lineaCardmarket(carta('OGN-039A', "Kai'Sa, Survivor (Alternate Art)"), 1)).toBe(
      "1 Kai'Sa, Survivor OGN-039A",
    );
  });

  it('parte en tandas de 100 y salta lo que ya no falta', () => {
    const peticiones = Array.from({ length: 230 }, (_, i) => ({
      card: carta(`OGN-${String(i).padStart(3, '0')}`, `Carta ${i}`),
      copias: i === 5 ? 0 : 1,
    }));
    const tandas = tandasCardmarket(peticiones);
    expect(tandas.map((t) => t.length)).toEqual([MAX_LINEAS_CARDMARKET, MAX_LINEAS_CARDMARKET, 29]);
    expect(tandas.flat()).not.toContain('0 Carta 5 OGN-005');
    expect(tandasCardmarket([])).toEqual([]);
  });
});
