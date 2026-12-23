// Tramos de captura ya analizados, guardados en el teléfono (IndexedDB) para poder seguir un vídeo largo donde se quedó.
// Se identifican por el vídeo (nombre, tamaño y fecha) y los ajustes del análisis; se conservan una semana (así se puede volver a aplicar sin analizar de nuevo).
const BD = 'animador-captura', ALM = 'tramos', SEMANA = 7 * 24 * 3600 * 1000;
function abrir() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ALM);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const pedir = (db, modo, fn) => new Promise((res, rej) => { const t = db.transaction(ALM, modo), r = fn(t.objectStore(ALM)); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
export const claveDe = (archivo, aj) => `${archivo.name || 'video'}|${archivo.size}|${archivo.lastModified || 0}|${JSON.stringify(aj)}`;
export async function leerTramo(clave, i) { try { const db = await abrir(); const v = await pedir(db, 'readonly', (a) => a.get(`${clave}#${i}`)); db.close(); return v?.datos || null; } catch { return null; } }
export async function guardarTramo(clave, i, datos) {
  try { const db = await abrir(); await pedir(db, 'readwrite', (a) => a.put({ clave, t: Date.now(), datos }, `${clave}#${i}`)); db.close(); return true; }
  catch (e) { console.warn('no se pudo guardar el tramo', e); return false; } // sin sitio: se sigue sin poder retomar
}
export async function borrarClave(clave) {
  try { const db = await abrir(); await pedir(db, 'readwrite', (a) => { const r = a.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (c.value.clave === clave) c.delete(); c.continue(); }; return r; }); db.close(); } catch { /* nada */ }
}
export async function purgarViejos() {
  try { const db = await abrir(); await pedir(db, 'readwrite', (a) => { const r = a.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (Date.now() - c.value.t > SEMANA) c.delete(); c.continue(); }; return r; }); db.close(); } catch { /* nada */ }
}
export async function hayGuardado(clave) { return !!(await leerTramo(clave, 0)); }
