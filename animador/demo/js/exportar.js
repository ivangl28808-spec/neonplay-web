import { GIFEncoder, quantize, applyPalette } from "./vendor/gifenc.esm.js";

// Copia para la demo web: las exportaciones visuales llevan marca de agua.
// La app completa exporta sin esta marca.
const MARCA_DEMO = "Hecho con Animador";

function crearCanvas(ancho, alto) {
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  return canvas;
}

function rectRedondeado(ctx, x, y, ancho, alto, radio) {
  const r = Math.min(radio, ancho / 2, alto / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + ancho - r, y);
  ctx.quadraticCurveTo(x + ancho, y, x + ancho, y + r);
  ctx.lineTo(x + ancho, y + alto - r);
  ctx.quadraticCurveTo(x + ancho, y + alto, x + ancho - r, y + alto);
  ctx.lineTo(x + r, y + alto);
  ctx.quadraticCurveTo(x, y + alto, x, y + alto - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function ponerMarca(ctx, x, y, ancho, alto) {
  if (!ancho || !alto) return;
  const margen = Math.max(4, Math.min(18, Math.min(ancho, alto) * 0.025));
  let fuente = Math.max(10, Math.min(30, Math.min(ancho, alto) * 0.05));
  const fijarFuente = () => {
    ctx.font = `700 ${fuente}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  };
  fijarFuente();
  let textoAncho = ctx.measureText(MARCA_DEMO).width;
  const maxAncho = Math.max(24, ancho - margen * 2);
  const maxAlto = Math.max(16, alto - margen * 2);
  // En sprites muy pequeños se reduce la letra para que la marca siga
  // completa y visible sin tapar todo el fotograma.
  while ((textoAncho + fuente * 1.5 > maxAncho || fuente * 1.7 > maxAlto) && fuente > 6) {
    fuente -= 0.5;
    fijarFuente();
    textoAncho = ctx.measureText(MARCA_DEMO).width;
  }
  const padX = Math.max(5, fuente * 0.55);
  const cajaAncho = Math.min(maxAncho, textoAncho + padX * 2);
  const cajaAlto = Math.min(maxAlto, Math.max(15, fuente * 1.65));
  const cajaX = x + ancho - margen - cajaAncho;
  const cajaY = y + alto - margen - cajaAlto;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.28)";
  ctx.shadowBlur = Math.max(2, fuente * 0.22);
  ctx.shadowOffsetY = 1;
  rectRedondeado(ctx, cajaX, cajaY, cajaAncho, cajaAlto, cajaAlto / 2);
  ctx.fillStyle = "rgba(10,16,28,.62)";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(255,255,255,.38)";
  ctx.lineWidth = Math.max(1, fuente * 0.055);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.94)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(MARCA_DEMO, cajaX + cajaAncho / 2, cajaY + cajaAlto / 2 + fuente * 0.03, cajaAncho - padX);
  ctx.restore();
}

function prepararFotograma(origen, ancho, alto, fondo, nitido = false) {
  const canvas = crearCanvas(ancho, alto);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (fondo) {
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, ancho, alto);
  }
  ctx.imageSmoothingEnabled = !nitido;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(origen, 0, 0, ancho, alto);
  ponerMarca(ctx, 0, 0, ancho, alto);
  return canvas;
}

const esperarTurno = () => new Promise((resolve) => setTimeout(resolve, 0));
const canvasABlob = (canvas, tipo = "image/png") =>
  new Promise((resolve) => canvas.toBlob(resolve, tipo));

export async function exportarGif(fotogramas, { w, h, fps, fondo, nitido, retrasos }, progreso) {
  const gif = GIFEncoder();
  for (let i = 0; i < fotogramas.length; i++) {
    const delay = Math.round(retrasos?.[i] ?? 1000 / fps);
    const canvas = prepararFotograma(fotogramas[i], w, h, fondo, nitido);
    const { data } = canvas.getContext("2d").getImageData(0, 0, w, h);
    if (fondo) {
      const palette = quantize(data, 256);
      gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay, repeat: 0 });
    } else {
      const palette = quantize(data, 256, { format: "rgba4444", oneBitAlpha: true });
      const index = applyPalette(data, palette, "rgba4444");
      const transparentIndex = palette.findIndex((color) => color[3] === 0);
      gif.writeFrame(index, w, h, {
        palette,
        delay,
        repeat: 0,
        transparent: transparentIndex >= 0,
        transparentIndex: Math.max(0, transparentIndex),
        dispose: 2,
      });
    }
    progreso?.((i + 1) / fotogramas.length);
    await esperarTurno();
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}

export function formatoVideo() {
  const formatos = [
    ["video/mp4;codecs=avc1", "mp4"],
    ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9", "webm"],
    ["video/webm", "webm"],
  ];
  for (const [tipo, ext] of formatos) {
    if (window.MediaRecorder?.isTypeSupported?.(tipo)) return { tipo, ext };
  }
  return null;
}

export async function exportarVideo(fotogramas, { w, h, fps, fondo, repeticiones }, progreso) {
  const formato = formatoVideo();
  if (!formato) throw new Error("Este teléfono no puede grabar vídeo desde la app. Usa GIF.");
  const ancho = w - (w % 2);
  const alto = h - (h % 2);
  const canvas = crearCanvas(ancho, alto);
  const ctx = canvas.getContext("2d");
  const pista = canvas.captureStream(0).getVideoTracks()[0];
  const grabadora = new MediaRecorder(new MediaStream([pista]), {
    mimeType: formato.tipo,
    videoBitsPerSecond: 8e6,
  });
  const partes = [];
  grabadora.ondataavailable = (evento) => evento.data.size && partes.push(evento.data);
  const terminada = new Promise((resolve) => { grabadora.onstop = resolve; });
  const dibujar = (fotograma) => {
    ctx.fillStyle = fondo || "#ffffff";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.drawImage(fotograma, 0, 0, ancho, alto);
    ponerMarca(ctx, 0, 0, ancho, alto);
    pista.requestFrame?.();
  };

  dibujar(fotogramas[0]);
  grabadora.start();
  const total = fotogramas.length * repeticiones;
  const duracionFotograma = 1000 / fps;
  // Cada fotograma se pinta una sola vez y se deja pasar su duración completa:
  // sin ponerse al día contra el reloj, porque si se pintan varios seguidos
  // el codificador descarta fotogramas (vídeo colapsado).
  for (let i = 0; i < total; i++) {
    if (i > 0) dibujar(fotogramas[i % fotogramas.length]);
    progreso?.((i + 1) / total);
    await new Promise((resolve) => setTimeout(resolve, duracionFotograma));
  }
  grabadora.stop();
  await terminada;
  return { blob: new Blob(partes, { type: formato.tipo.split(";")[0] }), ext: formato.ext };
}

export async function exportarSprites(fotogramas, { w, h, fps, fondo, columnas, nitido }) {
  const total = fotogramas.length;
  const cols = columnas || Math.ceil(Math.sqrt(total));
  const filas = Math.ceil(total / cols);
  const canvas = crearCanvas(cols * w, filas * h);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = !nitido;
  ctx.imageSmoothingQuality = "high";
  fotogramas.forEach((fotograma, i) => {
    const x = (i % cols) * w;
    const y = Math.floor(i / cols) * h;
    if (fondo) {
      ctx.fillStyle = fondo;
      ctx.fillRect(x, y, w, h);
    }
    ctx.drawImage(fotograma, x, y, w, h);
    ponerMarca(ctx, x, y, w, h);
  });
  const datos = {
    anchoFotograma: w,
    altoFotograma: h,
    fotogramas: total,
    columnas: cols,
    filas,
    fps,
  };
  return {
    png: await canvasABlob(canvas),
    json: new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" }),
  };
}

export async function exportarPng(fotograma, { w, h, fondo, nitido }) {
  return canvasABlob(prepararFotograma(fotograma, w, h, fondo, nitido));
}
