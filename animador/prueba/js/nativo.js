// Lo que depende de Android (Capacitor): guardar archivos, compartir y el botón "atrás".
// En el navegador del PC (para probar) se descarga el archivo y ya.

const cap = window.capacitorExports;
export const esNativo = !!cap?.Capacitor?.isNativePlatform?.();

const Filesystem = esNativo ? cap.registerPlugin('Filesystem') : null;
const Share = esNativo ? cap.registerPlugin('Share') : null;
const App = esNativo ? cap.registerPlugin('App') : null;
const Haptics = esNativo ? cap.registerPlugin('Haptics') : null;
const Compartido = esNativo ? cap.registerPlugin('Compartido') : null;

// ¿La instaló Google Play? Entonces las actualizaciones las gestiona la tienda y la app no ofrece descargas externas.
let desdePlay = null;
export async function instaladaDesdePlay() {
  if (desdePlay !== null) return desdePlay;
  if (!Compartido) return (desdePlay = false);
  try { desdePlay = (await Compartido.origen())?.instalador === 'com.android.vending'; } catch { desdePlay = false; }
  return desdePlay;
}

// Vídeo recibido con «Compartir → Animador» (lo copia MainActivity a la caché). Devuelve un File o null.
export async function tomarVideoCompartido() {
  if (!Compartido) return null;
  try {
    const r = await Compartido.tomar();
    if (!r?.ruta) return null;
    const resp = await fetch(cap.Capacitor.convertFileSrc('file://' + r.ruta));
    const blob = await resp.blob();
    return new File([blob], r.nombre || 'video.mp4', { type: r.tipo || blob.type || 'video/mp4' });
  } catch (e) { console.warn('no se pudo leer el vídeo compartido', e); return null; }
}

function aBase64(blob) {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => mal(r.error);
    r.readAsDataURL(blob);
  });
}

// Guarda en Documentos/Animador. Si Android no deja, lo guarda dentro de la app (y se puede compartir).
export async function guardarArchivo(blob, nombre) {
  if (!esNativo) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return { donde: 'Descargas', uri: null, blob, nombre };
  }
  const data = await aBase64(blob);
  try {
    const r = await Filesystem.writeFile({ path: 'Animador/' + nombre, data, directory: 'DOCUMENTS', recursive: true });
    return { donde: 'Documentos/Animador', uri: r.uri, blob, nombre };
  } catch (e) {
    const r = await Filesystem.writeFile({ path: nombre, data, directory: 'CACHE', recursive: true });
    return { donde: null, uri: r.uri, blob, nombre };
  }
}

export async function compartir(guardado) {
  if (esNativo) {
    await Share.share({ title: guardado.nombre, files: [guardado.uri] });
    return;
  }
  const archivo = new File([guardado.blob], guardado.nombre, { type: guardado.blob.type });
  if (navigator.canShare?.({ files: [archivo] })) await navigator.share({ files: [archivo] });
}

export const puedeCompartir = () => esNativo || !!navigator.canShare;

export function alPulsarAtras(funcion) {
  if (App) App.addListener('backButton', funcion);
}

export function salirDeLaApp() {
  if (App) App.exitApp();
}

// Vibración corta al tocar (deshacer, cambiar de herramienta…). 'ligera' | 'media' | 'aviso'
export function vibrar(tipo = 'ligera') {
  if (localStorage.getItem('animador.vibrar') === 'no') return;
  try {
    if (Haptics) {
      const p = tipo === 'aviso' ? Haptics.notification({ type: 'WARNING' }) : Haptics.impact({ style: tipo === 'media' ? 'MEDIUM' : 'LIGHT' });
      p?.catch?.(() => {});
    } else navigator.vibrate?.(tipo === 'media' ? 18 : 8);
  } catch { /* sin vibración no pasa nada */ }
}

// versión instalada: { version: '1.11.29358123', build: 29358123 } (build = número de compilación; 0 en la web)
export async function infoApp() {
  if (!App) return { version: 'web', build: 0 };
  try { const i = await App.getInfo(); return { version: i.version, build: parseInt(i.build, 10) || 0 }; } catch { return { version: '', build: 0 }; }
}

export async function versionApp() {
  if (!App) return 'web';
  try { const i = await App.getInfo(); return `${i.version} (${i.build})`; } catch { return ''; }
}
