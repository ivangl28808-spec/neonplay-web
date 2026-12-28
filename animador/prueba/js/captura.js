// Captura de movimiento desde un vídeo.
// Usa MediaPipe Pose Landmarker y Hand Landmarker (Google, licencia Apache 2.0) incluidos en la app:
// funciona sin internet y el vídeo no sale del móvil (la app bloquea además las estadísticas que MediaPipe
// intenta enviar). Devuelve, por cada fotograma, 33 puntos del cuerpo en metros (origen entre las caderas),
// su posición en la imagen y, si se ven, los 21 puntos de cada mano.

import { plausible, nivelPlausible, sinAmbiguedad, nuevaPista, coste, asignar, actualizar, sinRepetidos, colorTorso, centroCaderas as centroC, cajaDe as cajaC, MAX_PERSONAS } from './personas.js';

let detector = null, detectorVarias = null, detectorManos = null, detectorCara = null, ultimoTs = 0;
// detector de cuerpo para recortes (una persona por recorte, sin memoria entre fotogramas): solo se crea con varias personas
let detectorRecorte = null;
async function crearDetectorRecorte() {
  if (detectorRecorte) return detectorRecorte;
  const { FilesetResolver, PoseLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const base = new URL('./vendor/mediapipe/', import.meta.url).href;
  const fs = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' };
  const opc = (delegate) => ({ baseOptions: { modelAssetPath: base + 'pose_landmarker_full.task', delegate }, runningMode: 'IMAGE', numPoses: 2, minPoseDetectionConfidence: 0.3, minPosePresenceConfidence: 0.3 });
  try { detectorRecorte = await PoseLandmarker.createFromOptions(fs, opc('GPU')); }
  catch { detectorRecorte = await PoseLandmarker.createFromOptions(fs, opc('CPU')); }
  return detectorRecorte;
}
export function liberarRecortes() { try { detectorRecorte?.close(); } catch { /* ya cerrado */ } detectorRecorte = null; }
let lienzoRecorte = null, lienzoPeque = null;
// un recorte cuadrado (en píxeles del vídeo) → candidatos con las coordenadas de la imagen entera
function detectarRecorte(video, cx, cy, lado) {
  const W = video.videoWidth, H = video.videoHeight, L = 384;
  lienzoRecorte ||= Object.assign(document.createElement('canvas'), { width: L, height: L });
  const sx = cx - lado / 2, sy = cy - lado / 2, ctx = lienzoRecorte.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, L, L);
  ctx.drawImage(video, sx, sy, lado, lado, 0, 0, L, L);
  const r = detectorRecorte.detect(lienzoRecorte);
  return (r.landmarks || []).map((lm, i) => ({
    lm: lm.map((p) => ({ x: (sx + p.x * lado) / W, y: (sy + p.y * lado) / H, v: p.visibility ?? 1 })),
    mundo: r.worldLandmarks[i].map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 })), color: null, deRecorte: true,
  }));
}
const aCandidatos = (r) => (r.landmarks || []).map((lm, i) => ({
  lm: lm.map((p) => ({ x: p.x, y: p.y, v: p.visibility ?? 1 })),
  mundo: (r.worldLandmarks?.[i] || []).map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 })), color: null,
})).filter((c) => c.mundo.length === 33);
// imagen pequeña del fotograma para el color de la ropa
function colorear(video, cands) {
  lienzoPeque ||= Object.assign(document.createElement('canvas'), { width: 192, height: 108 });
  const ctx = lienzoPeque.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(video, 0, 0, 192, 108);
  const d = ctx.getImageData(0, 0, 192, 108).data;
  for (const c of cands) c.color = colorTorso(c.lm, d, 192, 108);
}

async function crearDetector() {
  const { FilesetResolver, PoseLandmarker, HandLandmarker, FaceLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const base = new URL('./vendor/mediapipe/', import.meta.url).href;
  const fs = {
    wasmLoaderPath: base + 'vision_wasm_internal.js',
    wasmBinaryPath: base + 'vision_wasm_internal.wasm',
  };
  const opciones = (delegate, numPoses = 1) => ({
    baseOptions: { modelAssetPath: base + 'pose_landmarker_full.task', delegate },
    runningMode: 'VIDEO', numPoses,
    minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4,
  });
  const opcManos = (delegate) => ({
    baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate },
    runningMode: 'VIDEO', numHands: 1,
    minHandDetectionConfidence: 0.3, minHandPresenceConfidence: 0.3,
  });
  // dos detectores de cuerpo: el de una persona (sigue mejor a una sola, más preciso) y el de hasta 4 personas
  // (solo para buscarlas y para copiar a una elegida en vídeos de grupo)
  const crearPose = async (n) => { try { return await PoseLandmarker.createFromOptions(fs, opciones('GPU', n)); } catch (e) { console.warn('MediaPipe sin GPU, uso CPU', e); return PoseLandmarker.createFromOptions(fs, opciones('CPU', n)); } };
  const pose = await crearPose(1), varias = await crearPose(4);
  // un detector por mano, en modo vídeo: sigue la mano entre fotogramas sin volver a buscar la palma cada vez
  const crearMano = async () => {
    try { return await HandLandmarker.createFromOptions(fs, opcManos('GPU')); }
    catch { try { return await HandLandmarker.createFromOptions(fs, opcManos('CPU')); } catch (e) { console.warn('sin detector de manos', e); return null; } }
  };
  const mi = await crearMano(), md = mi && await crearMano();
  // cara: los 52 gestos estándar (los de ARKit: jawOpen, eyeBlinkLeft, mouthSmileLeft…)
  const opcCara = (delegate) => ({ baseOptions: { modelAssetPath: base + 'face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.3, minFacePresenceConfidence: 0.3 });
  let cara = null;
  try { cara = await FaceLandmarker.createFromOptions(fs, opcCara('GPU')); }
  catch { try { cara = await FaceLandmarker.createFromOptions(fs, opcCara('CPU')); } catch (e) { console.warn('sin detector de cara', e); } }
  return { pose, varias, manos: mi && md ? { I: mi, D: md } : null, cara };
}

// Las manos en un vídeo de cuerpo entero son pequeñas: se recorta un cuadrado alrededor de cada muñeca
// (a partir de los puntos del cuerpo), se amplía y ahí se buscan los 21 puntos de la mano.
const LIENZO = 256;
let lienzoMano = null;
// la cara también se busca en un recorte ampliado alrededor de la cabeza; devuelve { gesto: valor 0..1 }
let lienzoCara = null;
function buscarCara(video, img) {
  const W = video.videoWidth, H = video.videoHeight;
  const P = (i) => ({ x: img[i].x * W, y: img[i].y * H });
  const n = P(0), oi = P(7), od = P(8), b = P(9);
  const lado = Math.max(64, Math.hypot(oi.x - od.x, oi.y - od.y) * 2.6, Math.hypot(b.x - n.x, b.y - n.y) * 7);
  const sx = n.x - lado / 2, sy = n.y - lado * 0.55;
  lienzoCara ||= Object.assign(document.createElement('canvas'), { width: LIENZO, height: LIENZO });
  const ctx = lienzoCara.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, LIENZO, LIENZO);
  ctx.drawImage(video, sx, sy, lado, lado, 0, 0, LIENZO, LIENZO);
  ultimoTs += 1;
  const r = detectorCara.detectForVideo(lienzoCara, ultimoTs);
  const cats = r.faceBlendshapes?.[0]?.categories;
  if (!cats?.length) return null;
  const g = {};
  for (const c of cats) if (c.categoryName !== '_neutral') g[c.categoryName] = +c.score.toFixed(3);
  return g;
}

function buscarMano(video, img, muneca, indice, menique, det) {
  const W = video.videoWidth, H = video.videoHeight;
  const w = { x: img[muneca].x * W, y: img[muneca].y * H };
  const m = { x: (img[indice].x + img[menique].x) / 2 * W, y: (img[indice].y + img[menique].y) / 2 * H };
  const codo = { x: img[muneca - 2].x * W, y: img[muneca - 2].y * H };
  const largo = Math.hypot(m.x - w.x, m.y - w.y), ante = Math.hypot(codo.x - w.x, codo.y - w.y);
  // la mano mide ~1/4 del antebrazo en largo de palma: si los puntos de la mano del cuerpo fallan (pasa mucho), el antebrazo manda
  const ladoBase = Math.max(0.09 * H, largo * 4.2, ante * 1.1);
  lienzoMano ||= Object.assign(document.createElement('canvas'), { width: LIENZO, height: LIENZO });
  const ctx = lienzoMano.getContext('2d', { willReadFrequently: true });
  // la palma queda entre la muñeca y los nudillos; con el antebrazo se corrige hacia donde apunta
  const dx = (m.x - w.x), dy = (m.y - w.y), fx = w.x - codo.x, fy = w.y - codo.y, fn = Math.max(1, Math.hypot(fx, fy));
  const intentos = [
    { lado: ladoBase, cx: w.x + dx * 0.6, cy: w.y + dy * 0.6 },
    { lado: ladoBase * 1.7, cx: w.x + fx / fn * ladoBase * 0.3, cy: w.y + fy / fn * ladoBase * 0.3 }, // segundo intento: más amplio y hacia donde apunta el antebrazo
  ];
  for (const it of intentos) {
    const sx = it.cx - it.lado / 2, sy = it.cy - it.lado / 2;
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, LIENZO, LIENZO);
    ctx.drawImage(video, sx, sy, it.lado, it.lado, 0, 0, LIENZO, LIENZO);
    ultimoTs += 1;
    const r = det.detectForVideo(lienzoMano, ultimoTs);
    if (!r.landmarks?.length) continue;
    // la muñeca encontrada tiene que estar cerca de la que dice el cuerpo (si no, es la otra mano)
    const p0 = r.landmarks[0][0], esperado = { x: (w.x - sx) / it.lado, y: (w.y - sy) / it.lado };
    if (Math.hypot(p0.x - esperado.x, p0.y - esperado.y) > 0.3) continue;
    return r.worldLandmarks[0].map((p) => ({ x: p.x, y: p.y, z: p.z }));
  }
  return null;
}

function esperar(el, ev) {
  return new Promise((res, rej) => {
    const ok = () => { quitar(); res(); };
    const mal = () => { quitar(); rej(new Error('No se pudo leer el vídeo (formato no compatible)')); };
    const quitar = () => { el.removeEventListener(ev, ok); el.removeEventListener('error', mal); };
    el.addEventListener(ev, ok); el.addEventListener('error', mal);
  });
}

// Los vídeos grabados con MediaRecorder (el avatar en directo) no guardan su duración: el navegador dice
// «infinito» hasta que se salta al final. Se salta lejos, se espera a que la calcule y se vuelve al principio
export async function duracionReal(video) {
  if (isFinite(video.duration) && video.duration > 0) return video.duration;
  await new Promise((ok) => {
    const listo = () => { if (isFinite(video.duration)) { video.removeEventListener('durationchange', listo); video.removeEventListener('timeupdate', listo); ok(); } };
    video.addEventListener('durationchange', listo); video.addEventListener('timeupdate', listo);
    video.currentTime = 1e101;
    setTimeout(ok, 5000);
  });
  video.currentTime = 0;
  return isFinite(video.duration) ? video.duration : 0;
}

// archivo: File/Blob de vídeo · fps: fotogramas por segundo que se quieren · maxSeg: duración máxima
// progreso(v 0..1, texto) · cancelado(): true para parar
// centro de las caderas en la imagen y caja de una persona
const centroCaderas = (lm) => ({ x: (lm[23].x + lm[24].x) / 2, y: (lm[23].y + lm[24].y) / 2 });
const cajaDe = (lm) => { const xs = lm.map((p) => p.x), ys = lm.map((p) => p.y); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };
// en un vídeo con varias personas: cuál copiar. «seguir» es dónde estaba en el fotograma anterior (si no hay, la más grande)
function elegirIndice(lms, seguir) {
  if (lms.length < 2) return 0;
  if (seguir) {
    let mejor = 0, d = Infinity;
    lms.forEach((lm, i) => { const c = centroCaderas(lm), dd = Math.hypot(c.x - seguir.x, c.y - seguir.y); if (dd < d) { d = dd; mejor = i; } });
    return mejor;
  }
  let mejor = 0, a = -1;
  lms.forEach((lm, i) => { const b = cajaDe(lm), ar = (b.x1 - b.x0) * (b.y1 - b.y0); if (ar > a) { a = ar; mejor = i; } });
  return mejor;
}
// personas que se ven en el vídeo, con la imagen del momento en que se ven más (para elegir a quién copiar).
// El detector de varias personas a veces no ve a alguna (pequeña, tapada, en medio de las otras): se miran hasta 14 momentos
// de los primeros segundos del tramo y, si faltan, se busca también en tres recortes (izquierda, centro y derecha).
// Devuelve { imagen, aspecto, t, personas: [{caja, centro}] }; «t» es el segundo del vídeo de esa imagen.
export async function personasEn(archivo, inicio = 0, fin = Infinity, { maxPersonas = MAX_PERSONAS } = {}) {
  if (!detector) { const d = await crearDetector(); detector = d.pose; detectorVarias = d.varias; detectorManos = d.manos; detectorCara = d.cara; }
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  const url = URL.createObjectURL(archivo);
  try {
    video.src = url;
    await esperar(video, 'loadeddata');
    await duracionReal(video);
    const a = Math.max(0, inicio), b = Math.min(video.duration, fin) - 0.05;
    const W = video.videoWidth, H = video.videoHeight, asp = W / H;
    // 14 momentos: los primeros segundos (donde se toca a quién copiar) y el resto del tramo
    const tiempos = [];
    for (let k = 0; k < 10; k++) tiempos.push(a + Math.min(b - a, k * 0.3));
    for (let k = 0; k < 4; k++) tiempos.push(a + (b - a) * (0.25 + 0.2 * k));
    const momentos = [];
    for (const [i, t] of tiempos.entries()) {
      video.currentTime = t; await esperar(video, 'seeked');
      ultimoTs = Math.max(ultimoTs + 1000, Math.round(performance.now())); // salto de tiempo: el detector vuelve a buscar
      const crudos = aCandidatos(detectorVarias.detectForVideo(video, ultimoTs)).map((c) => ({ ...c, nivel: nivelPlausible(c.lm, asp) }));
      let cands = crudos.filter((c) => c.nivel);
      if (cands.filter((c) => c.nivel === 2).length < maxPersonas && i < 10) { // recortes: a más resolución se ven las pequeñas
        await crearDetectorRecorte();
        // recortes cuadrados a dos escalas, relativas al alto (una persona mide ~½ del alto del vídeo cerca, ~¼ lejos): en un vídeo vertical
        // los recortes de «ancho/3» eran más pequeños que una persona y no veían a nadie
        for (const frac of [0.62, 0.36]) {
          const L = Math.max(200, H * frac), nT = Math.max(2, Math.min(8, Math.ceil(W / (L * 0.5))));
          for (let k = 0; k < nT; k++) cands = cands.concat(detectarRecorte(video, W * (k + 0.5) / nT, H * 0.55, L).map((c) => ({ ...c, nivel: nivelPlausible(c.lm, asp) })).filter((c) => c.nivel));
        }
      }
      cands = sinRepetidos(cands, asp);
      const lienzo = document.createElement('canvas'), e = 360 / H;
      lienzo.width = Math.round(W * e); lienzo.height = 360;
      lienzo.getContext('2d').drawImage(video, 0, 0, lienzo.width, lienzo.height);
      momentos.push({ t, cands, lienzo, crudos });
    }
    if (typeof window !== 'undefined' && window.__depurarPersonas) window.__dpSel = momentos.map((m) => ({ t: +m.t.toFixed(2), crudos: m.crudos.map((c) => { const q = centroC(c.lm); return [+q.x.toFixed(2), +q.y.toFixed(2), c.nivel, +(c.lm.reduce((a, p) => a + p.v, 0) / 33).toFixed(2)]; }), c: m.cands.map((c) => { const q = centroC(c.lm), b = cajaC(c.lm); return [+q.x.toFixed(2), +q.y.toFixed(2), c.nivel, +(b.y1 - b.y0).toFixed(2), +(c.lm.reduce((a, p) => a + p.v, 0) / 33).toFixed(2)]; }) }));
    // Una persona de verdad sale en muchos momentos; una pared o un reflejo, en uno o dos. Se agrupan las candidatas por lugar
    // y solo cuentan los grupos que aparecen en al menos el 35 % de los momentos.
    const grupos = [];
    momentos.forEach((m, mi) => m.cands.forEach((c) => {
      const q = centroC(c.lm), Lt = Math.max(0.05, Math.hypot((c.lm[11].x + c.lm[12].x - c.lm[23].x - c.lm[24].x) / 2 * asp, (c.lm[11].y + c.lm[12].y - c.lm[23].y - c.lm[24].y) / 2));
      const g = grupos.find((g) => Math.hypot((q.x - g.x) * asp, q.y - g.y) < Math.max(g.Lt, Lt) * 1.1);
      if (g) { g.pts.push([q.x, q.y, mi]); g.ms.add(mi); if (c.nivel === 2) g.firme = (g.firme || 0) + 1; g.x = (g.x * g.n + q.x) / (g.n + 1); g.y = (g.y * g.n + q.y) / (g.n + 1); g.n++; }
      else grupos.push({ x: q.x, y: q.y, Lt, n: 1, ms: new Set([mi]), pts: [[q.x, q.y, mi]], firme: c.nivel === 2 ? 1 : 0 });
    }));
    // firme: sale en ≥3 momentos y alguna vez de cuerpo bien visible, o sale en ≥35 % de los momentos aunque siempre lejos o a medias tapada
    const firmes = grupos.filter((g) => (g.ms.size >= Math.max(2, Math.ceil(momentos.length * 0.2)) && g.firme >= 1) || g.ms.size >= Math.ceil(momentos.length * 0.35)).sort((p, q) => q.ms.size - p.ms.size).slice(0, 6);
    // por cada momento, una candidata por grupo firme (la mejor: de nivel firme y más alta); el momento con más grupos cubiertos gana
    const porGrupo = (m) => {
      const usadas = new Set(), r = [];
      for (const g of firmes) {
        const posibles = m.cands.filter((c) => { if (usadas.has(c)) return false; const q = centroC(c.lm); return g.pts.some(([x, y, mi]) => mi === momentos.indexOf(m) && Math.hypot((q.x - x) * asp, q.y - y) < 1e-6) || g.pts.some(([x, y]) => Math.hypot((q.x - x) * asp, q.y - y) < g.Lt * 0.6); });
        posibles.sort((a, b) => (b.nivel - a.nivel) || ((cajaC(b.lm).y1 - cajaC(b.lm).y0) - (cajaC(a.lm).y1 - cajaC(a.lm).y0)));
        if (posibles[0]) { usadas.add(posibles[0]); r.push(posibles[0]); }
      }
      return r;
    };
    let mejor = null;
    for (const m of momentos) {
      const dentro = porGrupo(m);
      const vis = dentro.reduce((s, c) => s + c.lm.reduce((a, p) => a + p.v, 0) / 33, 0);
      if (!mejor || dentro.length > mejor.n || (dentro.length === mejor.n && vis > mejor.vis)) mejor = { n: dentro.length, vis, m, dentro };
    }
    const m = mejor?.m || momentos[0];
    const personas = (mejor?.dentro || []).map((c) => ({ caja: cajaC(c.lm), centro: centroC(c.lm) }));
    const info = { firmes: firmes.length, grupos: grupos.length, momentos: momentos.length };
    const r = { imagen: m.lienzo.toDataURL('image/jpeg', 0.8), aspecto: asp, t: m.t, personas, info };
    liberarRecortes();
    return r;
  } finally { URL.revokeObjectURL(url); video.removeAttribute('src'); video.load(); }
}

// archivo: File/Blob de vídeo · fps: fotogramas por segundo · maxSeg: duración máxima · progreso(v 0..1, texto) · cancelado(): true para parar
// persona: punto de la imagen de una persona (con varias en el vídeo); personas: hasta 3 puntos para copiar a varias a la vez
//   (devuelve entonces la primera como siempre y las demás en «extras»)
// nFot: número exacto de fotogramas (para analizar por tramos) · estado: lo que devolvió el tramo anterior (a quién se seguía)
export async function analizarVideo(archivo, { fps = 24, maxSeg = 12, progreso, cancelado, cara = false, inicio = 0, fin = Infinity, persona = null, personas = null, nFot = null, estado = null, mantenerRecortes = false } = {}) {
  progreso?.(0, 'Preparando el detector de cuerpo…');
  if (!detector) { const d = await crearDetector(); detector = d.pose; detectorVarias = d.varias; detectorManos = d.manos; detectorCara = d.cara; }
  const semillas = personas && personas.length > 1 ? personas.slice(0, MAX_PERSONAS) : null;
  if (semillas) await crearDetectorRecorte();
  else if (personas?.length === 1) persona = personas[0];
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
  const url = URL.createObjectURL(archivo);
  try {
    video.src = url;
    await esperar(video, 'loadeddata');
    await duracionReal(video);
    if (!isFinite(video.duration) || !video.duration || !video.videoWidth) throw new Error('No se pudo leer el vídeo');
    const W = video.videoWidth, H = video.videoHeight, asp = W / H;
    const desde = Math.max(0, Math.min(inicio, video.duration - 0.2));
    const dur = Math.min(Math.min(video.duration, fin) - desde, maxSeg);
    const n = nFot ?? Math.max(2, Math.floor(dur * fps) + 1);
    const cuadros = [], extras = semillas ? semillas.slice(1).map(() => []) : [];
    let detectados = 0, seguir = estado?.seguir ?? persona; // a quién se copia (con varias personas en el vídeo)
    const pistas = semillas ? semillas.map((sd, i) => Object.assign(nuevaPista(sd), estado?.pistas?.[i] || {})) : null;
    const detectadosPista = semillas ? semillas.map(() => 0) : null;
    const tiempos = { buscar: 0, cuerpo: 0, manos: 0, cara: 0, recortes: 0 };
    const t0Analisis = performance.now();
    let t = performance.now();
    const armar = () => {
      const base = { tiempos, fps, aspecto: asp, recortado: Math.min(video.duration, fin) - desde > maxSeg + 0.05, estado: { seguir, pistas: pistas?.map((p) => ({ ...p })) } };
      const extrasDatos = extras.map((cs, i) => ({ ...base, cuadros: cs, detectados: detectadosPista[i + 1], estado: null }));
      return { ...base, cuadros, detectados: semillas ? detectadosPista[0] : detectados, ...(extrasDatos.length ? { extras: extrasDatos } : {}) };
    };
    const marca = (k) => { const a = performance.now(); tiempos[k] += a - t; t = a; };
    for (let k = 0; k < n; k++) {
      if (cancelado?.()) { const e = new Error('cancelado'); if (cuadros.length) e.parcial = armar(); throw e; } // lo hecho hasta aquí no se pierde
      const tv = Math.min(video.duration - 0.001, desde + (k + 0.5) / fps); // a mitad del fotograma: en el borde algunos navegadores dan el anterior
      t = performance.now();
      if (Math.abs(video.currentTime - tv) > 1e-4) { video.currentTime = tv; await esperar(video, 'seeked'); }
      marca('buscar');
      ultimoTs = Math.max(ultimoTs + 1, Math.round(performance.now()));
      if (semillas) {
        // ---- varias personas: esqueletos de la imagen entera + recortes para las que no se vean, y reparto por parecido
        // la imagen entera da pocas personas pequeñas (el detector las ve de 40 píxeles): se mira de cerca a cada una, en un
        // recorte alrededor de donde se esperaba. La imagen entera solo al empezar, cada segundo y si se pierde a alguien.
        let cands = [];
        const completa = k === 0 || k % Math.round(fps) === 0 || pistas.some((p) => p.perdidos > 2);
        if (completa) cands = aCandidatos(detectorVarias.detectForVideo(video, ultimoTs));
        marca('cuerpo');
        for (const p of pistas) {
          const c0 = p.ultimo ? centroC(p.ultimo) : p.seed, n1 = p.perdidos + 1;
          const cx = (c0.x + p.vel.x * n1) * W, cy = (c0.y + p.vel.y * n1) * H;
          const alto = Math.min(1.1, Math.max(0.2, p.torso * 3.6)) * H; // lo que mide la persona en píxeles
          const lado = Math.min(Math.max(W, H), Math.max(192, alto * 1.3));
          cands = cands.concat(detectarRecorte(video, cx, cy - alto * 0.1, lado));
        }
        colorear(video, cands);
        const brutos = cands;
        cands = sinRepetidos(cands.filter((c) => plausible(c.lm, asp, false)), asp);
        const costes = pistas.map((p) => cands.map((c) => coste(c, p, asp)));
        const reparto = sinAmbiguedad(asignar(costes, pistas.map((p) => (p.perdidos >= 3 ? 1.9 : 1.3))), costes, pistas); // una pista perdida acepta candidatos más lejanos (los reparte sinAmbiguedad)
        marca('recortes');
        if (typeof window !== 'undefined' && window.__depurarPersonas) (window.__dp ||= []).push({ k, cands: cands.map((c) => { const q = centroC(c.lm); return [+q.x.toFixed(3), +q.y.toFixed(3), !!c.deRecorte]; }), reparto, pistas: pistas.map((p) => p.ultimo ? (({ x, y }) => [+x.toFixed(3), +y.toFixed(3)])(centroC(p.ultimo)) : p.seed && [p.seed.x, p.seed.y]), costes: pistas.map((p) => cands.map((c) => +coste(c, p, asp).toFixed(2))) });
        if (typeof window !== 'undefined' && window.__depurarPersonas) (window.__perd ||= []).push({ k, p: pistas.map((p, i) => { if (reparto[i] >= 0) return null; const c0 = p.ultimo ? centroC(p.ultimo) : p.seed; const dist = (c) => { const q = centroC(c.lm); return Math.hypot((q.x - c0.x) * asp, q.y - c0.y) / p.torso; }; const cercano = brutos.map((c) => ({ d: dist(c), ok: plausible(c.lm, asp, false), co: +coste(c, p, asp).toFixed(2) })).sort((a, b) => a.d - b.d)[0]; return cercano ? [+cercano.d.toFixed(1), cercano.ok, cercano.co, p.perdidos] : [-1]; }) });
        for (const [i, p] of pistas.entries()) {
          const c = cands[reparto[i]];
          // el color solo se aprende cuando la persona está sola (con otra pegada se mezclarían las dos)
          const solo = !c || !cands.some((o) => o !== c && (() => { const a = centroC(o.lm), b = centroC(c.lm); return Math.hypot((a.x - b.x) * asp, a.y - b.y) < p.torso * 1.3; })());
          actualizar(p, c || null, asp, 0.5, solo);
          const lista = i === 0 ? cuadros : extras[i - 1];
          if (!c) { lista.push(null); continue; }
          detectadosPista[i]++;
          const lmV = c.lm.map((q) => ({ x: q.x, y: q.y, visibility: q.v }));
          const cu = { mundo: c.mundo, img: c.lm.map((q) => ({ x: q.x, y: q.y })), manoI: null, manoD: null };
          if (i === 0) { // manos y cara solo para la primera persona (sus detectores siguen a una sola)
            const tocaMano = !!detectorManos && (fps < 20 || k % 2 === 0);
            const ver = (j) => tocaMano && (lmV[j].visibility ?? 1) > 0.3 && lmV[j].x > -0.02 && lmV[j].x < 1.02 && lmV[j].y > -0.02 && lmV[j].y < 1.02;
            if (ver(15)) cu.manoI = buscarMano(video, lmV, 15, 19, 17, detectorManos.I);
            if (ver(16)) cu.manoD = buscarMano(video, lmV, 16, 20, 18, detectorManos.D);
            marca('manos');
            if (cara && detectorCara && (lmV[0].visibility ?? 1) > 0.5) cu.cara = buscarCara(video, lmV);
            marca('cara');
          }
          lista.push(cu);
        }
        if (cuadros[cuadros.length - 1]) detectados++;
      } else {
      const r = (persona ? detectorVarias : detector).detectForVideo(video, ultimoTs);
      marca('cuerpo');
      const ip = r.landmarks?.length ? elegirIndice(r.landmarks, seguir) : 0;
      // si la persona encontrada está lejos de la que se sigue, es otra (el detector a veces solo ve a una):
      // ese fotograma cuenta como no visto y se rellena con los vecinos
      const lejos = seguir && r.landmarks?.[ip] && (() => { const c = centroCaderas(r.landmarks[ip]); return Math.hypot(c.x - seguir.x, c.y - seguir.y) > 0.2; })();
      if (r.worldLandmarks?.[ip]?.length && !lejos) {
        detectados++;
        const lm = r.landmarks[ip];
        seguir = centroCaderas(lm);
        // las manos solo en fotogramas alternos (a 20 fps o más): se rellenan con los vecinos al suavizar.
        // Y solo si la muñeca está dentro de la imagen y se ve
        const tocaMano = !!detectorManos; // en todos los fotogramas (con una sola persona sobra tiempo; antes solo en los pares)
        const ver = (i) => tocaMano && (lm[i].visibility ?? 1) > 0.2 && lm[i].x > -0.02 && lm[i].x < 1.02 && lm[i].y > -0.02 && lm[i].y < 1.02;
        cuadros.push({
          mundo: r.worldLandmarks[ip].map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 })),
          img: lm.map((p) => ({ x: p.x, y: p.y })),
          manoI: ver(15) ? buscarMano(video, lm, 15, 19, 17, detectorManos.I) : null,
          manoD: ver(16) ? buscarMano(video, lm, 16, 20, 18, detectorManos.D) : null,
        });
        marca('manos');
        // la cara, solo si el modelo tiene formas faciales y la nariz se ve (de espaldas no)
        if (cara && detectorCara && (lm[0].visibility ?? 1) > 0.5) cuadros[cuadros.length - 1].cara = buscarCara(video, lm);
        marca('cara');
      } else cuadros.push(null);
      }
      // tiempo que falta, según lo que ha tardado hasta ahora (en el teléfono con GPU es mucho menos que en un ordenador sin ella)
      const falta = k >= 3 ? (performance.now() - t0Analisis) / (k + 1) * (n - k - 1) / 1000 : 0;
      const resto = falta > 20 ? ` · faltan unos ${falta >= 90 ? Math.round(falta / 60) + ' min' : Math.round(falta / 10) * 10 + ' s'}` : '';
      progreso?.((k + 1) / n, `Analizando el vídeo… ${k + 1}/${n}${resto}`);
    }
    console.info('captura: tiempos (s)', Object.fromEntries(Object.entries(tiempos).map(([k, v]) => [k, +(v / 1000).toFixed(1)])));
    return armar();
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute('src'); video.load();
    if (semillas && !mantenerRecortes) liberarRecortes();
  }
}

// Vídeos largos: se analizan por tramos de unos segundos. Cada tramo terminado se guarda en el teléfono (IndexedDB):
// si se cancela, se cierra la app o se cae, al volver a elegir el mismo vídeo con los mismos ajustes se sigue desde el último tramo.
// Devuelve lo mismo que analizarVideo con todos los tramos unidos (y, con varias personas, sus «extras»).
export async function analizarPorTramos(archivo, opciones = {}) {
  const { fps = 24, inicio = 0, fin = Infinity, tramoSeg = 10, progreso, cancelado, personas = null, persona = null } = opciones;
  const guardado = await import('./capturaGuardada.js');
  // duración real, para saber cuántos fotogramas son
  const v = document.createElement('video'), url = URL.createObjectURL(archivo);
  let durVideo;
  try { v.muted = true; v.preload = 'metadata'; v.src = url; await esperar(v, 'loadedmetadata'); durVideo = await duracionReal(v); } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
  const desde = Math.max(0, Math.min(inicio, durVideo - 0.2));
  const dur = Math.min(durVideo, fin) - desde;
  const total = Math.max(2, Math.floor(dur * fps) + 1), porTramo = Math.max(2, Math.round(tramoSeg * fps));
  const nT = Math.ceil(total / porTramo);
  const clave = guardado.claveDe(archivo, { fps, desde: +desde.toFixed(3), total, personas: personas || persona, cara: !!opciones.cara });
  await guardado.purgarViejos();
  let estado = null;
  const partes = [];
  const SOLAPE = 4; // fotogramas de «calentamiento» antes de cada tramo (salvo el primero): el detector y las manos ya vienen enganchados al cruzar la frontera
  const cortar = (d, n) => { // quita los n primeros fotogramas (el calentamiento)
    if (!n) return d;
    const c = { ...d, cuadros: d.cuadros.slice(n), detectados: d.cuadros.slice(n).filter(Boolean).length };
    if (d.extras) c.extras = d.extras.map((x) => ({ ...x, cuadros: x.cuadros.slice(n), detectados: x.cuadros.slice(n).filter(Boolean).length }));
    return c;
  };
  try {
    for (let i = 0; i < nT; i++) {
      if (cancelado?.()) throw Object.assign(new Error('cancelado'), { tramosHechos: partes.length, tramosTotal: nT, parcial: unirTramos(partes) });
      const nFot = Math.min(porTramo, total - i * porTramo);
      const calent = i > 0 && estado ? SOLAPE : 0;
      let datos = await guardado.leerTramo(clave, i);
      const analizar = (primero, cuantos, est, warm) => analizarVideo(archivo, { ...opciones, inicio: desde + (i * porTramo + primero - warm) / fps, nFot: cuantos + warm, estado: est, mantenerRecortes: true, persona: est?.seguir ?? persona,
        progreso: (vv, txt) => progreso?.((i + (primero + vv * cuantos) / nFot) / nT, nT > 1 ? `Parte ${i + 1} de ${nT} · ${txt}` : txt), cancelado }).then((d) => cortar(d, warm));
      if (datos && !datos.parcial) { progreso?.((i + 1) / nT, `Parte ${i + 1} de ${nT} ya analizada antes`); }
      else {
        let previo = datos?.parcial ? datos : null; // quedó a medias: se sigue desde donde paró
        const ya = previo ? previo.cuadros.length : 0;
        try {
          const nuevo = await analizar(ya, nFot - ya, previo ? previo.estado : estado, ya ? 0 : calent);
          datos = previo ? unirTramos([previo, nuevo]) : nuevo;
        } catch (e) {
          if (e?.message === 'cancelado' && e.parcial) { // se guarda lo hecho de esta parte
            const par = e.parcial.cuadros.length ? cortar(e.parcial, 0) : null;
            if (par) { const dd = previo ? unirTramos([previo, par]) : par; await guardado.guardarTramo(clave, i, { ...dd, parcial: true }); partes.push(dd); }
          }
          throw e;
        }
        await guardado.guardarTramo(clave, i, datos);
      }
      estado = datos.estado;
      partes.push(datos);
    }
  } catch (e) { liberarRecortes(); if (e?.message === 'cancelado') { e.tramosHechos = partes.length; e.tramosTotal = nT; e.parcial = unirTramos(partes); } throw e; }
  liberarRecortes();
  const r = unirTramos(partes);
  r.recortado = false; r.tramos = nT; r.claveGuardado = clave;
  return r;
}
function unirTramos(partes) {
  if (!partes.length) return null;
  const un = (f) => partes.flatMap(f);
  const base = { ...partes[0], parcial: undefined, cuadros: un((d) => d.cuadros), detectados: partes.reduce((s, d) => s + d.detectados, 0), estado: partes.at(-1).estado,
    tiempos: Object.fromEntries(Object.keys(partes[0].tiempos).map((k) => [k, partes.reduce((s, d) => s + d.tiempos[k], 0)])) };
  const nx = partes[0].extras?.length || 0;
  if (nx) base.extras = Array.from({ length: nx }, (_, i) => ({ ...partes[0].extras[i], cuadros: un((d) => d.extras[i].cuadros), detectados: partes.reduce((s, d) => s + d.extras[i].detectados, 0) }));
  return base;
}
export async function borrarGuardado(clave) { (await import('./capturaGuardada.js')).borrarClave(clave); }

// ======================================================================
// Dos cámaras: el mismo movimiento grabado desde dos sitios (por ejemplo de frente y de lado).
// 1) se sincronizan buscando el desfase en el que más se parecen los ángulos de las articulaciones;
// 2) se calcula el giro entre las dos cámaras comparando los esqueletos (método de Horn);
// 3) se combinan punto a punto: de cada cámara se cree más lo que ve de lado y arriba-abajo
//    y menos la profundidad (lo que va hacia ella), que es lo que peor estima.
// ======================================================================
const ARTIC = [0, 2, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

// Ángulos de las articulaciones (codos, rodillas, hombros, caderas): no dependen de dónde esté la cámara,
// así que se parecen en los dos vídeos (las velocidades no: cada cámara ve distinta la profundidad)
const TRIOS = [[11, 13, 15], [12, 14, 16], [23, 25, 27], [24, 26, 28], [13, 11, 23], [14, 12, 24], [11, 23, 25], [12, 24, 26]];
function angulos(cs) {
  const ang = (c, [i, j, k]) => {
    const A = c.mundo[i], B = c.mundo[j], C = c.mundo[k];
    const u = [A.x - B.x, A.y - B.y, A.z - B.z], v = [C.x - B.x, C.y - B.y, C.z - B.z];
    return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1))));
  };
  return cs.map((c) => c && TRIOS.map((t) => ang(c, t)));
}
// desfase (en fotogramas) tal que B[k + desfase] ≈ A[k]: el de mayor correlación media de los ángulos
export function sincronizar(a, b, maxDesfase) {
  const sa = angulos(a.cuadros), sb = angulos(b.cuadros);
  let mejor = 0, max = -Infinity;
  for (let d = -maxDesfase; d <= maxDesfase; d++) {
    let tot = 0, ok = true;
    for (let t = 0; t < TRIOS.length && ok; t++) {
      let x = 0, y = 0, xx = 0, yy = 0, xy = 0, n = 0;
      for (let k = 0; k < sa.length; k++) { const p = sa[k], q = sb[k + d]; if (!p || !q) continue; x += p[t]; y += q[t]; xx += p[t] * p[t]; yy += q[t] * q[t]; xy += p[t] * q[t]; n++; }
      if (n < Math.max(12, sa.length * 0.4)) { ok = false; break; }
      tot += (xy - x * y / n) / Math.sqrt(Math.max(1e-12, (xx - x * x / n) * (yy - y * y / n))) / TRIOS.length;
    }
    if (ok && tot > max) { max = tot; mejor = d; }
  }
  return { desfase: mejor, parecido: max };
}
// autovector del mayor autovalor de una matriz simétrica 4x4 (Jacobi)
function autovectorMayor(M) {
  const A = M.map((f) => f.slice()), V = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let it = 0; it < 60; it++) {
    let p = 0, q = 1, max = 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (Math.abs(A[i][j]) > max) { max = Math.abs(A[i][j]); p = i; q = j; }
    if (max < 1e-12) break;
    const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < 4; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
    for (let k = 0; k < 4; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
    for (let k = 0; k < 4; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
  }
  let m = 0; for (let i = 1; i < 4; i++) if (A[i][i] > A[m][m]) m = i;
  return [V[0][m], V[1][m], V[2][m], V[3][m]]; // [w, x, y, z]
}
const rotar = ([w, x, y, z], p) => { // cuaternión unitario aplicado a un punto
  const ix = w * p.x + y * p.z - z * p.y, iy = w * p.y + z * p.x - x * p.z, iz = w * p.z + x * p.y - y * p.x, iw = -x * p.x - y * p.y - z * p.z;
  return { x: ix * w + iw * -x + iy * -z - iz * -y, y: iy * w + iw * -y + iz * -x - ix * -z, z: iz * w + iw * -z + ix * -y - iy * -x };
};
// giro que lleva los puntos de B a los de A (Horn, con pesos por visibilidad)
function giroEntre(pares) {
  let Sxx = 0, Sxy = 0, Sxz = 0, Syx = 0, Syy = 0, Syz = 0, Szx = 0, Szy = 0, Szz = 0;
  for (const [a, b, w] of pares) {
    Sxx += w * b.x * a.x; Sxy += w * b.x * a.y; Sxz += w * b.x * a.z;
    Syx += w * b.y * a.x; Syy += w * b.y * a.y; Syz += w * b.y * a.z;
    Szx += w * b.z * a.x; Szy += w * b.z * a.y; Szz += w * b.z * a.z;
  }
  return autovectorMayor([
    [Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx],
    [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
    [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy],
    [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz],
  ]);
}
// combina un punto visto por las dos cámaras: cada una pesa poco en su eje de profundidad
function combinar(pa, va, pb, vb, profB) {
  const DEP = window.__dep ?? 1 / 4; // la profundidad pesa 4 veces menos (unas 2 veces más error)
  const prec = (d, w) => { const k = (DEP - 1) * w; return [[w + k * d.x * d.x, k * d.x * d.y, k * d.x * d.z], [k * d.y * d.x, w + k * d.y * d.y, k * d.y * d.z], [k * d.z * d.x, k * d.z * d.y, w + k * d.z * d.z]]; };
  const wa = 0.1 + va, wb = 0.1 + vb;
  const A = prec({ x: 0, y: 0, z: 1 }, wa), B = prec(profB, wb);
  const S = A.map((f, i) => f.map((v, j) => v + B[i][j]));
  const r = [0, 1, 2].map((i) => A[i][0] * pa.x + A[i][1] * pa.y + A[i][2] * pa.z + B[i][0] * pb.x + B[i][1] * pb.y + B[i][2] * pb.z);
  // inversa 3x3
  const [[a, b, c], [d, e, f], [g, h, i]] = S;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const inv = [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]].map((fl) => fl.map((v) => v / det));
  return { x: inv[0][0] * r[0] + inv[0][1] * r[1] + inv[0][2] * r[2], y: inv[1][0] * r[0] + inv[1][1] * r[1] + inv[1][2] * r[2], z: inv[2][0] * r[0] + inv[2][1] * r[1] + inv[2][2] * r[2] };
}
// ¿qué vídeo es el de frente? el que ve más ancha la línea de las caderas
function frontalidad(d) {
  const v = d.cuadros.filter(Boolean).map((c) => { const a = c.mundo[23], b = c.mundo[24]; return Math.abs(a.x - b.x) / Math.max(1e-6, Math.hypot(a.x - b.x, a.z - b.z)); }).sort((x, y) => x - y);
  return v[v.length >> 1] || 0;
}
export function combinarCamaras(d1, d2, fps) {
  const [a, b] = frontalidad(d1) >= frontalidad(d2) ? [d1, d2] : [d2, d1];
  const { desfase, parecido } = sincronizar(a, b, Math.round(fps * 4));
  // giro entre cámaras con los fotogramas en los que las dos ven al cuerpo
  const pares = [];
  a.cuadros.forEach((ca, k) => {
    const cb = b.cuadros[k + desfase];
    if (!ca || !cb) return;
    for (const i of ARTIC) pares.push([ca.mundo[i], cb.mundo[i], Math.min(ca.mundo[i].v, cb.mundo[i].v)]);
  });
  const q = giroEntre(pares);
  const profB = rotar(q, { x: 0, y: 0, z: 1 });
  const cuadros = a.cuadros.map((ca, k) => {
    const cb = b.cuadros[k + desfase];
    if (!ca && !cb) return null;
    const rb = cb && { mundo: cb.mundo.map((p) => ({ ...rotar(q, p), v: p.v })) };
    let despl = { x: 0, y: 0, z: 0 };
    if (ca && rb) { // cuánto se mueve el centro de los hombros al combinar
      const h = [11, 12].map((i) => combinar(ca.mundo[i], ca.mundo[i].v, rb.mundo[i], rb.mundo[i].v, profB));
      const m = { x: (h[0].x + h[1].x) / 2, y: (h[0].y + h[1].y) / 2, z: (h[0].z + h[1].z) / 2 };
      despl = { x: m.x - (ca.mundo[11].x + ca.mundo[12].x) / 2, y: m.y - (ca.mundo[11].y + ca.mundo[12].y) / 2, z: m.z - (ca.mundo[11].z + ca.mundo[12].z) / 2 };
    }
    const mundo = (ca || rb).mundo.map((_, i) => {
      if (!ca) return rb.mundo[i];
      if (!rb) return ca.mundo[i];
      // la cara (nariz, ojos, orejas, boca) de la cámara principal: de lado sus puntos no casan con los de frente.
      // Se desplaza lo mismo que se movieron los hombros al combinar, para que cuello y cabeza no se descuadren
      if (i <= 10 && ca.mundo[i].v > 0.5) { const p = ca.mundo[i]; return { x: p.x + despl.x, y: p.y + despl.y, z: p.z + despl.z, v: p.v }; }
      const pa = ca.mundo[i], pb = rb.mundo[i];
      return { ...combinar(pa, pa.v, pb, pb.v, profB), v: Math.max(pa.v, pb.v) };
    });
    const girarMano = (m) => m && m.map((p) => rotar(q, p));
    return {
      mundo, img: (ca || cb).img,
      manoI: ca?.manoI || girarMano(cb?.manoI), manoD: ca?.manoD || girarMano(cb?.manoD),
      cara: ca?.cara || cb?.cara,
    };
  });
  // ángulo entre cámaras (para avisar si están casi en el mismo sitio: entonces no ayuda)
  const angulo = Math.acos(Math.max(-1, Math.min(1, profB.z))) * 180 / Math.PI;
  return { ...a, cuadros, dosCamaras: { desfase, parecido: +parecido.toFixed(2), angulo: Math.round(angulo) }, detectados: cuadros.filter(Boolean).length };
}

// ======================================================================
// En directo (como un VTuber): solo el cuerpo, para que vaya fluido. Al grabar se guarda el vídeo de la cámara
// y al terminar se analiza con el proceso completo (manos, cara, pies…).
// ======================================================================
export async function detectorVivo(modelo = 'full') {
  const { PoseLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const base = new URL('./vendor/mediapipe/', import.meta.url).href;
  const fs = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' };
  const opc = (delegate) => ({ baseOptions: { modelAssetPath: base + (modelo === 'lite' ? 'pose_landmarker_lite.task' : 'pose_landmarker_full.task'), delegate }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { return await PoseLandmarker.createFromOptions(fs, opc('GPU')); }
  catch { return PoseLandmarker.createFromOptions(fs, opc('CPU')); }
}
// Las manos en directo: un detector por mano (como en el análisis de un vídeo) y la búsqueda en un recorte alrededor de la muñeca
export async function detectoresManosVivo() {
  const { HandLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const base = new URL('./vendor/mediapipe/', import.meta.url).href;
  const fs = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' };
  const opc = (delegate) => ({ baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.3, minHandPresenceConfidence: 0.3 });
  const uno = async () => { try { return await HandLandmarker.createFromOptions(fs, opc('GPU')); } catch { return HandLandmarker.createFromOptions(fs, opc('CPU')); } };
  return { I: await uno(), D: await uno() };
}
export function manoVivo(video, img, lado, det) {
  const [m, i, p] = lado === 'I' ? [15, 19, 17] : [16, 20, 18];
  return buscarMano(video, img, m, i, p, det);
}
// La cara en directo: los 52 gestos del detector, sobre el fotograma entero de la cámara (de cerca la cara es grande)
export async function detectorCaraVivo() {
  const { FaceLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const base = new URL('./vendor/mediapipe/', import.meta.url).href;
  const fs = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' };
  const opc = (delegate) => ({ baseOptions: { modelAssetPath: base + 'face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
  try { return await FaceLandmarker.createFromOptions(fs, opc('GPU')); }
  catch { return FaceLandmarker.createFromOptions(fs, opc('CPU')); }
}
// { g: gestos 0..1, matriz: giro de la cabeza (16 números) o null, conGestos } o null si no hay cara.
// Si el detector no da los gestos (algunos móviles), se calculan a partir de los puntos de la cara.
export function gestosDeCara(det, video, ts) {
  const r = det.detectForVideo(video, ts);
  const lm = r.faceLandmarks?.[0];
  const cats = r.faceBlendshapes?.[0]?.categories;
  if (!lm?.length && !cats?.length) return null;
  let g = null;
  if (cats?.length) { g = {}; for (const c of cats) if (c.categoryName !== '_neutral') g[c.categoryName] = c.score; }
  else if (lm?.length > 400) g = gestosDePuntos(lm);
  const m = r.facialTransformationMatrixes?.[0]?.data;
  return { g, matriz: m ? Array.from(m) : null, conGestos: !!cats?.length };
}
// respaldo: boca, ojos y sonrisa a partir de los 478 puntos de la cara (proporciones, sin modelo de gestos)
function gestosDePuntos(lm) {
  const d = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
  const alto = d(10, 152) || 1, ancho = d(234, 454) || 1;
  const abre = Math.max(0, Math.min(1, (d(13, 14) / alto - 0.012) / 0.17));
  const ojo = (arriba, abajo, a, b) => Math.max(0, Math.min(1, (0.27 - d(arriba, abajo) / (d(a, b) || 1)) / 0.2));
  const sonrisa = Math.max(0, Math.min(1, (d(61, 291) / ancho - 0.36) / 0.14));
  const ceja = Math.max(0, Math.min(1, (d(105, 159) / alto - 0.06) / 0.05));
  return { jawOpen: abre, eyeBlinkLeft: ojo(159, 145, 33, 133), eyeBlinkRight: ojo(386, 374, 362, 263), mouthSmileLeft: sonrisa, mouthSmileRight: sonrisa,
    browInnerUp: ceja, mouthFunnel: 0, mouthPucker: 0, mouthFrownLeft: 0, mouthFrownRight: 0, browDownLeft: 0, browDownRight: 0, browOuterUpLeft: ceja * 0.5, browOuterUpRight: ceja * 0.5, eyeSquintLeft: 0, eyeSquintRight: 0 };
}
// el formato que sepa grabar este móvil
export function formatoGrabacion() {
  for (const t of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']) if (window.MediaRecorder?.isTypeSupported?.(t)) return t;
  return '';
}
