// Proyectos guardados en el teléfono (IndexedDB, dentro de la app: no se borran al cerrarla).
// "proyectos": la estructura de cada proyecto (capas, fotogramas, plantilla…) y su miniatura.
// "celdas": el dibujo de cada capa en cada fotograma, como PNG. La clave es "proyectoId/celdaId"
// y una celda nunca se modifica: al cambiar el dibujo se guarda otra y la vieja se borra después.

const BD = 'animador';
let bdPromesa = null;

function abrir() {
  if (!bdPromesa) {
    bdPromesa = new Promise((ok, mal) => {
      const pet = indexedDB.open(BD, 1);
      pet.onupgradeneeded = () => {
        const bd = pet.result;
        bd.createObjectStore('proyectos', { keyPath: 'id' });
        bd.createObjectStore('celdas');
      };
      pet.onsuccess = () => ok(pet.result);
      pet.onerror = () => mal(pet.error);
    });
  }
  return bdPromesa;
}

function esperar(pet) {
  return new Promise((ok, mal) => { pet.onsuccess = () => ok(pet.result); pet.onerror = () => mal(pet.error); });
}

function fin(tx) {
  return new Promise((ok, mal) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => mal(tx.error); });
}

export async function listarProyectos() {
  const bd = await abrir();
  const todos = await esperar(bd.transaction('proyectos').objectStore('proyectos').getAll());
  return todos.sort((a, b) => b.modificado - a.modificado);
}

export async function leerProyecto(id) {
  const bd = await abrir();
  return esperar(bd.transaction('proyectos').objectStore('proyectos').get(id));
}

export async function leerCeldas(proyectoId) {
  const bd = await abrir();
  const rango = IDBKeyRange.bound(proyectoId + '/', proyectoId + '/￿');
  const tienda = bd.transaction('celdas').objectStore('celdas');
  const [claves, valores] = await Promise.all([esperar(tienda.getAllKeys(rango)), esperar(tienda.getAll(rango))]);
  const mapa = new Map();
  claves.forEach((c, i) => mapa.set(c.slice(proyectoId.length + 1), valores[i]));
  return mapa;
}

// Guarda la estructura, las celdas nuevas y borra las que ya nadie usa (ni el proyecto ni el deshacer).
export async function guardarProyecto(proyecto, celdasNuevas, enUso) {
  const bd = await abrir();
  const tx = bd.transaction(['proyectos', 'celdas'], 'readwrite');
  tx.objectStore('proyectos').put(proyecto);
  // «sesión abierta»: si la app se cierra sin volver al inicio, al abrirla se ofrece seguir con este proyecto
  try { localStorage.setItem('animador.sesion', JSON.stringify({ id: proyecto.id, tipo: proyecto.tipo || proyecto.modo || '', nombre: proyecto.nombre || '', t: Date.now() })); } catch { /* sin almacenamiento */ }
  const celdas = tx.objectStore('celdas');
  for (const [id, blob] of celdasNuevas) celdas.put(blob, proyecto.id + '/' + id);
  const rango = IDBKeyRange.bound(proyecto.id + '/', proyecto.id + '/￿');
  const claves = await esperar(celdas.getAllKeys(rango));
  for (const c of claves) if (!enUso.has(c.slice(proyecto.id.length + 1))) celdas.delete(c);
  await fin(tx);
}

export async function borrarProyecto(id) {
  const bd = await abrir();
  const tx = bd.transaction(['proyectos', 'celdas'], 'readwrite');
  tx.objectStore('proyectos').delete(id);
  tx.objectStore('celdas').delete(IDBKeyRange.bound(id + '/', id + '/￿'));
  await fin(tx);
}

export async function copiarProyecto(id, nuevoId, nombre) {
  const p = await leerProyecto(id);
  const celdas = await leerCeldas(id);
  const copia = { ...structuredClone(p), id: nuevoId, nombre, creado: Date.now(), modificado: Date.now() };
  const bd = await abrir();
  const tx = bd.transaction(['proyectos', 'celdas'], 'readwrite');
  tx.objectStore('proyectos').put(copia);
  for (const [c, blob] of celdas) tx.objectStore('celdas').put(blob, nuevoId + '/' + c);
  await fin(tx);
}
