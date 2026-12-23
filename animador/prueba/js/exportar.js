// Exportar la animación: GIF, vídeo, hoja de sprites (PNG + JSON para tus juegos) o un PNG suelto.
// "fotogramas" es una lista de canvas ya compuestos (todas las capas visibles), sin la plantilla.

import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc.esm.js';

function lienzo(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// nitido: escalar sin suavizar (pixel art: cada pixel se vuelve un cuadrado limpio)
function conFondo(src, w, h, fondo, nitido = false) {
  const c = lienzo(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (fondo) { ctx.fillStyle = fondo; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingEnabled = !nitido;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return c;
}

const pausa = () => new Promise((r) => setTimeout(r, 0));
const aBlob = (c, tipo = 'image/png') => new Promise((r) => c.toBlob(r, tipo));

// retrasos: duración de cada fotograma en ms (opcional; si no, todos duran 1/fps)
export async function exportarGif(fotogramas, { w, h, fps, fondo, nitido, retrasos }, progreso) {
  const gif = GIFEncoder();
  for (let i = 0; i < fotogramas.length; i++) {
    const retraso = Math.round(retrasos?.[i] ?? 1000 / fps);
    const c = conFondo(fotogramas[i], w, h, fondo, nitido);
    const { data } = c.getContext('2d').getImageData(0, 0, w, h);
    if (fondo) {
      const paleta = quantize(data, 256);
      gif.writeFrame(applyPalette(data, paleta), w, h, { palette: paleta, delay: retraso, repeat: 0 });
    } else {
      const paleta = quantize(data, 256, { format: 'rgba4444', oneBitAlpha: true });
      const indices = applyPalette(data, paleta, 'rgba4444');
      let ti = paleta.findIndex((p) => p[3] === 0);
      gif.writeFrame(indices, w, h, { palette: paleta, delay: retraso, repeat: 0, transparent: ti >= 0, transparentIndex: Math.max(0, ti), dispose: 2 });
    }
    progreso?.((i + 1) / fotogramas.length);
    await pausa();
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

export function formatoVideo() {
  const opciones = [['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']];
  for (const [tipo, ext] of opciones) if (window.MediaRecorder?.isTypeSupported?.(tipo)) return { tipo, ext };
  return null;
}

// Se graba en tiempo real: tarda lo que dura la animación × repeticiones.
export async function exportarVideo(fotogramas, { w, h, fps, fondo, repeticiones }, progreso) {
  const formato = formatoVideo();
  if (!formato) throw new Error('Este teléfono no puede grabar vídeo desde la app. Usa GIF.');
  // los códecs de vídeo piden medidas pares
  const vw = w - (w % 2), vh = h - (h % 2);
  const c = lienzo(vw, vh);
  const ctx = c.getContext('2d');
  const pista = c.captureStream(0).getVideoTracks()[0];
  const rec = new MediaRecorder(new MediaStream([pista]), { mimeType: formato.tipo, videoBitsPerSecond: 8_000_000 });
  const trozos = [];
  rec.ondataavailable = (e) => e.data.size && trozos.push(e.data);
  const listo = new Promise((r) => { rec.onstop = r; });
  const pintar = (f) => {
    ctx.fillStyle = fondo || '#ffffff';
    ctx.fillRect(0, 0, vw, vh);
    ctx.drawImage(f, 0, 0, vw, vh);
    pista.requestFrame?.();
  };
  pintar(fotogramas[0]);
  rec.start();
  const total = fotogramas.length * repeticiones;
  const dur = 1000 / fps;
  // Cada fotograma se pinta una sola vez, a su hora en un reloj absoluto (así el vídeo dura lo que dura la animación
  // aunque pintar tarde). Si se va con retraso, se recupera, pero nunca con menos de MIN_HUECO de su duración entre
  // un fotograma y el siguiente: pintar varios seguidos hace que el codificador descarte fotogramas (vídeo colapsado).
  const MIN_HUECO = 0.5;
  const inicio = performance.now();
  let ultimo = inicio;
  for (let k = 0; k < total; k++) {
    if (k > 0) { pintar(fotogramas[k % fotogramas.length]); ultimo = performance.now(); }
    progreso?.((k + 1) / total);
    // tras el último, se espera un fotograma entero: si se para el grabador enseguida, el codificador pierde el último
    const toca = k === total - 1 ? ultimo + dur : Math.max(inicio + (k + 1) * dur, ultimo + dur * MIN_HUECO);
    await new Promise((r) => setTimeout(r, Math.max(0, toca - performance.now())));
  }
  rec.stop();
  await listo;
  return { blob: new Blob(trozos, { type: formato.tipo.split(';')[0] }), ext: formato.ext };
}

export async function exportarSprites(fotogramas, { w, h, fps, fondo, columnas, nitido }) {
  const n = fotogramas.length;
  const cols = columnas || Math.ceil(Math.sqrt(n));
  const filas = Math.ceil(n / cols);
  const hoja = lienzo(cols * w, filas * h);
  const ctx = hoja.getContext('2d');
  ctx.imageSmoothingEnabled = !nitido;
  ctx.imageSmoothingQuality = 'high';
  fotogramas.forEach((f, i) => {
    const x = (i % cols) * w, y = Math.floor(i / cols) * h;
    if (fondo) { ctx.fillStyle = fondo; ctx.fillRect(x, y, w, h); }
    ctx.drawImage(f, x, y, w, h);
  });
  const datos = { anchoFotograma: w, altoFotograma: h, fotogramas: n, columnas: cols, filas, fps };
  return { png: await aBlob(hoja), json: new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }) };
}

export async function exportarPng(fotograma, { w, h, fondo, nitido }) {
  return aBlob(conFondo(fotograma, w, h, fondo, nitido));
}
