// Buscar actualizaciones: la app lee la ficha de la última versión publicada en la web de descargas
// (neonplay-web, en GitHub Pages) y la compara con la instalada. Si hay una nueva, abre la página de descarga.

import { esNativo, infoApp } from './nativo.js';

export const WEB = 'https://ivangl28808-spec.github.io/neonplay-web/';
export const PAGINA = WEB + 'animador/';
const FICHA = WEB + 'descargas/animador.json';
const CLAVE = 'animador.ultimaComprobacion';

// { estado: 'nueva' | 'al-dia' | 'web' | 'error', instalada, ultima, mensaje }
export async function buscarActualizacion() {
  const instalada = await infoApp();
  let ficha;
  try {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), 10000);
    const r = await fetch(FICHA + '?t=' + Date.now(), { cache: 'no-store', signal: c.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    ficha = await r.json();
  } catch (e) {
    return { estado: 'error', instalada, mensaje: 'No se pudo consultar la web (¿sin internet?).' };
  }
  // validar lo que llega de fuera antes de usarlo
  const ultima = {
    versionCode: Number.isInteger(ficha?.versionCode) ? ficha.versionCode : 0,
    version: typeof ficha?.version === 'string' ? ficha.version.slice(0, 30) : '',
    fecha: typeof ficha?.fecha === 'string' ? ficha.fecha.slice(0, 10) : '',
    bytes: Number.isFinite(ficha?.bytes) ? ficha.bytes : 0,
    notas: Array.isArray(ficha?.notas) ? ficha.notas.filter((x) => typeof x === 'string').slice(0, 8).map((x) => x.slice(0, 200)) : [],
  };
  try { localStorage.setItem(CLAVE, String(Date.now())); } catch { /* sin almacenamiento no pasa nada */ }
  if (!instalada.build) return { estado: 'web', instalada, ultima };
  return { estado: ultima.versionCode > instalada.build ? 'nueva' : 'al-dia', instalada, ultima };
}

// comprobación automática: como mucho una vez al día y solo en la app instalada
export function tocaComprobar() {
  if (!esNativo) return false;
  try { return Date.now() - Number(localStorage.getItem(CLAVE) || 0) > 24 * 3600 * 1000; } catch { return false; }
}

// abre la página de descarga en el navegador del teléfono (Capacitor manda fuera los enlaces externos)
export function abrirPaginaDescarga() {
  if (esNativo) window.location.href = PAGINA;
  else window.open(PAGINA, '_blank', 'noopener');
}
