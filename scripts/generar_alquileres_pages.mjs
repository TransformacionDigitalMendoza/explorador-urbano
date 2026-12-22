import { mkdir, writeFile, rename } from 'node:fs/promises';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const url = process.env.ALQUILERES_FEED_URL;
const token = process.env.ALQUILERES_FEED_TOKEN;
if (!url || !token) {
  console.log('Alquileres: faltan los secretos; se compilará sin la instantánea de ofertas.');
  process.exit(0);
}
try {
  await mkdir('.cache', { recursive: true });
  const bundle = resolve('.cache/alquileres-capital.mjs');
  await build({
    entryPoints: ['server/alquileresCapital.ts'],
    outfile: bundle,
    platform: 'node',
    format: 'esm',
    bundle: true,
    packages: 'external',
    logLevel: 'silent',
  });
  const { leerAlquileresCapital } = await import(pathToFileURL(bundle).href);
  const { rows, limite } = await leerAlquileresCapital(url, token);
  await mkdir('public/api', { recursive: true });
  await writeFile('public/api/alquileres.tmp', JSON.stringify({ rows, limite, actualizado: new Date().toISOString() }));
  await rename('public/api/alquileres.tmp', 'public/api/alquileres.json');
  console.log('Instantánea de alquileres: ' + rows.length + ' ofertas dentro de Capital.');
} catch {
  // Evitar que los errores de red impriman URLs de servicios o credenciales.
  console.error('No se pudo generar la instantánea de Capital. Revisar los secretos y la disponibilidad de los servicios.');
  process.exitCode = 1;
}
