// Descarga la base gratuita de países de DB-IP (se publica una vez al mes). La página la lee en el navegador.
import { writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { Paises } from "./frontend/paises.js";

const hoy = new Date();
const meses = [0, 1].map(atras =>
  new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - atras, 1)).toISOString().slice(0, 7));

let guardada = false;
for (const mes of meses) {
  const respuesta = await fetch(`https://download.db-ip.com/free/dbip-country-lite-${mes}.mmdb.gz`);
  if (respuesta.status === 404) continue;
  if (!respuesta.ok) throw new Error(`DB-IP respondió ${respuesta.status}`);
  const comprimida = new Uint8Array(await respuesta.arrayBuffer());
  // Si la base viene dañada, falla aquí y Netlify conserva la versión publicada.
  const base = new Paises(new Uint8Array(gunzipSync(comprimida)));
  if (base.buscar(0x08080808n, 4) !== "US") throw new Error("La base descargada no funciona.");
  await writeFile(new URL("frontend/paises.mmdb.gz", import.meta.url), comprimida);
  console.log(`Base de ${mes} guardada (${(comprimida.length / 1e6).toFixed(1)} MB)`);
  guardada = true;
  break;
}
if (!guardada) throw new Error("No se encontró la base de este mes ni la del anterior.");
