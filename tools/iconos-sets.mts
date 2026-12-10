/**
 * Descarga el arte oficial de presentación de cada set (el "Promo 01" de la wiki de League
 * of Legends, que es el que publicó Riot) y lo deja como icono cuadrado en
 * public/sets/<SET>.webp, para el selector de sets de Catálogo y Colección.
 *
 *   npx tsx tools/iconos-sets.mts
 *
 * Al salir un set nuevo: añadirlo a SETS (código del catálogo -> nombre en la wiki), lanzar
 * esto y añadir su ruta a IMAGEN_SET en src/app/core/sets.ts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = join(RAIZ, 'public', 'sets');
const LADO = 160;

const SETS: Record<string, string> = {
  OGN: 'Origins',
  SFD: 'Spiritforged',
  UNL: 'Unleashed',
  VEN: 'Vendetta',
  RAD: 'Radiance',
};

async function main(): Promise<void> {
  mkdirSync(SALIDA, { recursive: true });
  for (const [id, nombre] of Object.entries(SETS)) {
    const url = `https://wiki.leagueoflegends.com/en-us/images/Riftbound_${nombre}_Promo_01.jpg`;
    const r = await fetch(url, { headers: { 'User-Agent': 'riftbound-tracker (iconos de sets)' } });
    if (!r.ok) throw new Error(`${id}: HTTP ${r.status} en ${url}`);
    // Cuadrado del centro de la imagen, reducido: en el selector se ve a unos 40 px.
    const webp = await sharp(Buffer.from(await r.arrayBuffer()))
      .resize(LADO, LADO, { fit: 'cover', position: 'centre' })
      .webp({ quality: 80 })
      .toBuffer();
    writeFileSync(join(SALIDA, `${id}.webp`), webp);
    console.log(`${id}: ${(webp.length / 1024).toFixed(1)} KB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
