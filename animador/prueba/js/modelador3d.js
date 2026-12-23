// © 2026 Iván. Todos los derechos reservados.
// Creador de personajes 3D estilo anime: a partir de una "receta" (proporciones, cara, pelo, ropa,
// accesorios y piezas libres) se construye un modelo con esqueleto estándar, ya listo para animar.
// Sombreado toon, contorno y optimización para juegos.

import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/addons/utils/BufferGeometryUtils.js';

const RAD = Math.PI / 180;

// ---------------------------------------------------------------- receta
export const RECETA_BASE = {
  cuerpo: { cabezas: 6, altura: 1.6, cabeza: 1, hombros: 1, pecho: 0.3, cintura: 1, cadera: 1, brazos: 1, piernas: 1, piel: '#ffe1cf' },
  cara: { ojos: 'grandes', colorOjos: '#3b82f6', tamOjos: 1, separacion: 1, alturaOjos: 0, boca: 'sonrisa', cejas: true, rubor: true, nariz: true, expresion: 'normal' },
  pelo: { estilo: 'melena', color: '#3b2a4a', volumen: 1, largo: 1, flequillo: true },
  ropa: { arriba: 'camiseta', colorArriba: '#ffffff', colorDetalle: '#e8414f', abajo: 'falda', colorAbajo: '#2c3e7a', largoFalda: 1, zapatos: 'zapatillas', colorZapatos: '#3a3a46', cuello: 'ninguno' },
  extras: [],
  colorExtras: '#2a2433',
  piezas: [],
  estilo: { toon: true, tonos: 3, contorno: true, grosor: 1, calidad: 'media' },
};

export const OPCIONES = {
  ojos: [['grandes', 'Grandes'], ['redondos', 'Redondos'], ['serios', 'Serios'], ['chibi', 'Chibi'], ['finos', 'Finos']],
  boca: [['sonrisa', 'Sonrisa'], ['abierta', 'Abierta'], ['neutral', 'Neutral'], ['gato', 'Gato (ω)'], ['colmillo', 'Colmillo']],
  expresion: [['normal', 'Normal'], ['feliz', 'Feliz'], ['enojado', 'Enojado'], ['triste', 'Triste'], ['sorpresa', 'Sorpresa'], ['guino', 'Guiño']],
  pelo: [['corto', 'Corto'], ['puntas', 'Puntas'], ['melena', 'Melena'], ['largo', 'Largo'], ['coletas', 'Coletas'], ['cola', 'Cola'], ['calvo', 'Sin pelo']],
  arriba: [['camiseta', 'Camiseta'], ['sudadera', 'Sudadera'], ['chaqueta', 'Chaqueta'], ['vestido', 'Vestido'], ['tirantes', 'Tirantes']],
  abajo: [['pantalon', 'Pantalón'], ['falda', 'Falda'], ['shorts', 'Shorts']],
  zapatos: [['zapatillas', 'Zapatillas'], ['botas', 'Botas'], ['descalzo', 'Descalzo']],
  cuello: [['ninguno', 'Ninguno'], ['marinero', 'Marinero'], ['corbata', 'Corbata'], ['lazo', 'Lazo']],
  extras: [['orejasGato', 'Orejas de gato'], ['orejasConejo', 'Orejas de conejo'], ['cuernos', 'Cuernos'], ['gafas', 'Gafas'], ['sombreroBruja', 'Sombrero de bruja'],
    ['gorra', 'Gorra'], ['bufanda', 'Bufanda'], ['colaGato', 'Cola'], ['alas', 'Alas'], ['halo', 'Halo'], ['espada', 'Espada'], ['mochila', 'Mochila']],
  formas: [['esfera', 'Esfera'], ['capsula', 'Cápsula'], ['caja', 'Caja'], ['cilindro', 'Cilindro'], ['cono', 'Cono'], ['aro', 'Aro'], ['gota', 'Gota']],
  calidad: [['baja', 'Baja (juegos móviles)'], ['media', 'Media'], ['alta', 'Alta (renders)']],
};

export const PALETAS = {
  piel: ['#ffe9dc', '#ffe1cf', '#f5c6a5', '#e8b08a', '#c98e66', '#9a6646', '#6b4630'],
  pelo: ['#2a1f2d', '#3b2a4a', '#6b3f2a', '#c9772e', '#f2d16b', '#f5f0e6', '#e8414f', '#ff8fb8', '#9b6bff', '#3b82f6', '#36c48a', '#8a8a96'],
  ojos: ['#3b82f6', '#36c48a', '#9b6bff', '#e8414f', '#f5a623', '#6b3f2a', '#2a1f2d', '#22c4d6'],
  ropa: ['#ffffff', '#2a2433', '#2c3e7a', '#e8414f', '#3b82f6', '#36c48a', '#f5a623', '#ff8fb8', '#9b6bff', '#8a8a96', '#6b3f2a', '#f2d16b'],
};

const mezclar = (base, cambios) => {
  const r = structuredClone(base);
  for (const [k, v] of Object.entries(cambios || {})) r[k] = Array.isArray(v) ? v : typeof v === 'object' && v ? { ...r[k], ...v } : v;
  return r;
};
export const PRESETS = {
  estudiante: { nombre: 'Estudiante', receta: mezclar(RECETA_BASE, { pelo: { estilo: 'coletas', color: '#3b82f6' }, cara: { colorOjos: '#3b82f6' }, ropa: { arriba: 'camiseta', abajo: 'falda', colorAbajo: '#2c3e7a', cuello: 'marinero', colorDetalle: '#e8414f', zapatos: 'zapatillas', colorZapatos: '#6b3f2a' } }) },
  heroe: { nombre: 'Héroe', receta: mezclar(RECETA_BASE, { cuerpo: { cabezas: 6.5, hombros: 1.2, pecho: 0, cadera: 0.9 }, pelo: { estilo: 'puntas', color: '#e8414f', volumen: 1.1 }, cara: { ojos: 'serios', colorOjos: '#f5a623', boca: 'neutral', rubor: false }, ropa: { arriba: 'chaqueta', colorArriba: '#2a2433', colorDetalle: '#f5a623', abajo: 'pantalon', colorAbajo: '#3b4a6b', zapatos: 'botas', colorZapatos: '#2a2433' }, extras: ['bufanda'], colorExtras: '#e8414f' }) },
  maga: { nombre: 'Maga', receta: mezclar(RECETA_BASE, { pelo: { estilo: 'largo', color: '#9b6bff', largo: 1.2 }, cara: { colorOjos: '#9b6bff', ojos: 'finos' }, ropa: { arriba: 'vestido', colorArriba: '#2a2433', colorDetalle: '#f2d16b', largoFalda: 1.5, zapatos: 'botas', colorZapatos: '#2a2433' }, extras: ['sombreroBruja'], colorExtras: '#2a2433' }) },
  chibi: { nombre: 'Chibi', receta: mezclar(RECETA_BASE, { cuerpo: { cabezas: 2.6, altura: 1.0, cabeza: 1.1 }, cara: { ojos: 'chibi', colorOjos: '#36c48a', tamOjos: 1.15, boca: 'gato' }, pelo: { estilo: 'corto', color: '#ff8fb8' }, ropa: { arriba: 'sudadera', colorArriba: '#f2d16b', abajo: 'shorts', colorAbajo: '#3b82f6' }, extras: ['orejasGato', 'colaGato'], colorExtras: '#ff8fb8' }) },
  ninja: { nombre: 'Ninja', receta: mezclar(RECETA_BASE, { cuerpo: { cabezas: 6.5, hombros: 1.1, pecho: 0 }, pelo: { estilo: 'cola', color: '#2a1f2d' }, cara: { ojos: 'serios', colorOjos: '#e8414f', boca: 'neutral', rubor: false }, ropa: { arriba: 'sudadera', colorArriba: '#2a2433', abajo: 'pantalon', colorAbajo: '#2a2433', zapatos: 'botas', colorZapatos: '#2a2433' }, extras: ['bufanda', 'espada'], colorExtras: '#e8414f' }) },
  deportista: { nombre: 'Deportista', receta: mezclar(RECETA_BASE, { cuerpo: { cabezas: 6, pecho: 0.1 }, pelo: { estilo: 'corto', color: '#c9772e' }, cara: { boca: 'abierta', colorOjos: '#6b3f2a' }, ropa: { arriba: 'tirantes', colorArriba: '#36c48a', abajo: 'shorts', colorAbajo: '#2a2433', zapatos: 'zapatillas', colorZapatos: '#ffffff' }, extras: ['gorra'], colorExtras: '#36c48a' }) },
};

const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];
export function recetaAlAzar() {
  const r = structuredClone(RECETA_BASE);
  r.cuerpo.cabezas = azar([2.6, 3.2, 5.5, 6, 6.5, 7]);
  r.cuerpo.altura = r.cuerpo.cabezas < 4 ? 1.0 : azar([1.5, 1.6, 1.7]);
  r.cuerpo.hombros = 0.85 + Math.random() * 0.35; r.cuerpo.pecho = Math.random() * 0.6; r.cuerpo.cadera = 0.85 + Math.random() * 0.3;
  r.cuerpo.piel = azar(PALETAS.piel);
  r.cara.ojos = azar(OPCIONES.ojos)[0]; r.cara.colorOjos = azar(PALETAS.ojos); r.cara.boca = azar(OPCIONES.boca)[0];
  r.pelo.estilo = azar(OPCIONES.pelo.slice(0, 6))[0]; r.pelo.color = azar(PALETAS.pelo); r.pelo.volumen = 0.9 + Math.random() * 0.3;
  r.ropa.arriba = azar(OPCIONES.arriba)[0]; r.ropa.abajo = azar(OPCIONES.abajo)[0]; r.ropa.zapatos = azar(['zapatillas', 'botas']);
  r.ropa.colorArriba = azar(PALETAS.ropa); r.ropa.colorAbajo = azar(PALETAS.ropa); r.ropa.colorDetalle = azar(PALETAS.ropa); r.ropa.colorZapatos = azar(PALETAS.ropa);
  r.ropa.cuello = azar(OPCIONES.cuello)[0];
  r.extras = Math.random() < 0.5 ? [azar(OPCIONES.extras)[0]] : [];
  r.colorExtras = azar(PALETAS.ropa);
  return r;
}

export function piezaNueva(forma, hueso, color = '#f2d16b') {
  return { id: Math.random().toString(36).slice(2, 9), forma, hueso, pos: [0, 0.1, 0.1], rot: [0, 0, 0], esc: [0.1, 0.1, 0.1], color, espejo: false };
}

// ---------------------------------------------------------------- materiales
let rampa2, rampa3;
function rampa(tonos) {
  const crear = (vals) => { const t = new THREE.DataTexture(new Uint8Array(vals), vals.length, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
  if (tonos === 2) return (rampa2 ||= crear([110, 255]));
  return (rampa3 ||= crear([70, 160, 255]));
}
function fabricaMateriales(estilo) {
  const cache = new Map();
  return (color, extra = {}) => {
    const clave = color + JSON.stringify(extra);
    if (cache.has(clave)) return cache.get(clave);
    const m = estilo.toon
      ? new THREE.MeshToonMaterial({ color, gradientMap: rampa(estilo.tonos), ...extra })
      : new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...extra });
    cache.set(clave, m);
    return m;
  };
}
const materialContorno = new THREE.MeshBasicMaterial({ color: 0x1d1622, side: THREE.BackSide });

// ---------------------------------------------------------------- geometrías
function segmentos(calidad) { return { baja: 0.5, media: 1, alta: 1.6 }[calidad] || 1; }

// cápsula cónica que cuelga hacia -Y desde el origen (r1 arriba, r2 abajo)
function capsulaConica(r1, r2, largo, q) {
  const pts = [], n = Math.max(3, Math.round(5 * q));
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r2 * Math.cos(a)), -largo + r2 * Math.sin(a))); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(a)), r1 * Math.sin(a))); }
  return new THREE.LatheGeometry(pts, Math.max(8, Math.round(16 * q)));
}
function torsoPerfil(perfil, q) {
  const pts = perfil.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y));
  return new THREE.LatheGeometry(pts, Math.max(10, Math.round(20 * q)));
}
function geometriaForma(forma, q) {
  const s = Math.max(8, Math.round(18 * q));
  switch (forma) {
    case 'caja': return new THREE.BoxGeometry(1, 1, 1);
    case 'cilindro': return new THREE.CylinderGeometry(0.5, 0.5, 1, s);
    case 'cono': return new THREE.ConeGeometry(0.5, 1, s);
    case 'aro': return new THREE.TorusGeometry(0.4, 0.12, Math.max(6, s / 2), s * 1.5);
    case 'capsula': return new THREE.CapsuleGeometry(0.3, 0.5, Math.max(3, s / 4), s);
    case 'gota': { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = t * Math.PI; pts.push(new THREE.Vector2(Math.max(1e-4, Math.sin(a) * 0.45 * (1 - t * 0.55)), -Math.cos(a) * 0.5 + t * t * 0.3)); } return new THREE.LatheGeometry(pts, s); }
    default: return new THREE.SphereGeometry(0.5, s, Math.max(6, Math.round(s * 0.7)));
  }
}

// ---------------------------------------------------------------- texturas de la cara
const cacheTex = new Map();
function textura(clave, w, h, dibujar) {
  if (cacheTex.has(clave)) return cacheTex.get(clave);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  dibujar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  cacheTex.set(clave, t);
  return t;
}
const LINEA = '#231a29';

function texOjo(estilo, color, expresion, cerrado) {
  return textura(`ojo|${estilo}|${color}|${expresion}|${cerrado}`, 256, 320, (x, w, h) => {
    x.lineCap = 'round'; x.lineJoin = 'round';
    if (cerrado || expresion === 'feliz') { // ojo cerrado sonriente ^
      x.strokeStyle = LINEA; x.lineWidth = 22;
      x.beginPath(); x.moveTo(w * 0.12, h * 0.62); x.quadraticCurveTo(w * 0.5, h * 0.22, w * 0.9, h * 0.6); x.stroke();
      return;
    }
    const sq = estilo === 'serios' || estilo === 'finos' ? 0.72 : 1;
    const cy = h * 0.55, ry = h * 0.4 * sq, rx = w * (estilo === 'chibi' ? 0.44 : 0.4);
    x.save(); x.beginPath(); x.ellipse(w / 2, cy, rx, ry, 0, 0, Math.PI * 2); x.clip();
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    const ir = estilo === 'chibi' ? 0.95 : estilo === 'redondos' ? 0.8 : 0.72;
    const pupila = expresion === 'sorpresa' ? 0.35 : 1;
    const g = x.createLinearGradient(0, cy - ry, 0, cy + ry);
    g.addColorStop(0, '#11101a'); g.addColorStop(0.35, color); g.addColorStop(1, '#ffffffcc');
    x.fillStyle = g; x.beginPath(); x.ellipse(w / 2, cy + ry * 0.05, rx * ir * pupila + (1 - pupila) * rx * 0.3, ry * ir * 0.98 * (pupila < 1 ? 0.7 : 1), 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#120d18'; x.beginPath(); x.ellipse(w / 2, cy + ry * 0.05, rx * 0.32 * ir * pupila, ry * 0.42 * ir * pupila, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff';
    x.beginPath(); x.ellipse(w * 0.62, cy - ry * 0.35, rx * 0.2, ry * 0.18, -0.3, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(w * 0.38, cy + ry * 0.38, rx * 0.08, 0, Math.PI * 2); x.fill();
    x.restore();
    // párpado superior grueso, con pestaña en la esquina exterior (derecha de la textura)
    x.strokeStyle = LINEA; x.lineWidth = estilo === 'redondos' ? 14 : 22;
    let inclin = 0;
    if (expresion === 'enojado') inclin = 0.22; else if (expresion === 'triste') inclin = -0.18;
    x.beginPath();
    x.moveTo(w / 2 - rx * 1.02, cy - ry * 0.25 + inclin * h * 0.5);
    x.quadraticCurveTo(w / 2, cy - ry * 1.12 - inclin * h * 0.1, w / 2 + rx * 1.02, cy - ry * 0.55 - inclin * h * 0.5);
    x.lineTo(w / 2 + rx * 1.18, cy - ry * 0.7 - inclin * h * 0.5);
    x.stroke();
    x.lineWidth = 6; x.beginPath(); x.ellipse(w / 2, cy, rx * 0.95, ry * 0.98, 0, Math.PI * 0.25, Math.PI * 0.75); x.stroke();
    if (expresion === 'triste') { x.fillStyle = '#8ecbff'; x.beginPath(); x.ellipse(w * 0.25, cy + ry * 1.1, 10, 16, 0, 0, Math.PI * 2); x.fill(); }
  });
}
function texCeja(expresion) {
  return textura('ceja|' + expresion, 256, 96, (x, w, h) => {
    x.strokeStyle = LINEA; x.lineWidth = 16; x.lineCap = 'round';
    const inc = { enojado: 0.32, triste: -0.28, sorpresa: -0.1 }[expresion] || 0;
    x.beginPath(); x.moveTo(w * 0.12, h * (0.6 + inc)); x.quadraticCurveTo(w * 0.5, h * (0.25 - (expresion === 'sorpresa' ? 0.1 : 0)), w * 0.88, h * (0.55 - inc)); x.stroke();
  });
}
function texBoca(boca, expresion) {
  const forma = { feliz: 'abierta', enojado: 'enojada', triste: 'triste', sorpresa: 'o' }[expresion] || boca;
  return textura('boca|' + forma, 256, 160, (x, w, h) => {
    x.strokeStyle = LINEA; x.fillStyle = '#7a2a3a'; x.lineWidth = 12; x.lineCap = 'round'; x.lineJoin = 'round';
    if (forma === 'abierta') { x.beginPath(); x.moveTo(w * 0.28, h * 0.35); x.quadraticCurveTo(w * 0.5, h * 1.0, w * 0.72, h * 0.35); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#e8737f'; x.beginPath(); x.ellipse(w * 0.5, h * 0.62, w * 0.1, h * 0.08, 0, 0, Math.PI * 2); x.fill(); }
    else if (forma === 'gato') { x.beginPath(); x.moveTo(w * 0.25, h * 0.4); x.quadraticCurveTo(w * 0.37, h * 0.7, w * 0.5, h * 0.42); x.quadraticCurveTo(w * 0.63, h * 0.7, w * 0.75, h * 0.4); x.stroke(); }
    else if (forma === 'neutral') { x.beginPath(); x.moveTo(w * 0.36, h * 0.5); x.lineTo(w * 0.64, h * 0.5); x.stroke(); }
    else if (forma === 'triste') { x.beginPath(); x.moveTo(w * 0.32, h * 0.62); x.quadraticCurveTo(w * 0.5, h * 0.3, w * 0.68, h * 0.62); x.stroke(); }
    else if (forma === 'enojada') { x.beginPath(); x.moveTo(w * 0.3, h * 0.6); x.lineTo(w * 0.42, h * 0.45); x.lineTo(w * 0.58, h * 0.55); x.lineTo(w * 0.7, h * 0.42); x.stroke(); }
    else if (forma === 'o') { x.beginPath(); x.ellipse(w * 0.5, h * 0.5, w * 0.07, h * 0.15, 0, 0, Math.PI * 2); x.fill(); x.stroke(); }
    else { x.beginPath(); x.moveTo(w * 0.3, h * 0.4); x.quadraticCurveTo(w * 0.5, h * 0.75, w * 0.7, h * 0.4); x.stroke();
      if (forma === 'colmillo') { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w * 0.58, h * 0.52); x.lineTo(w * 0.64, h * 0.52); x.lineTo(w * 0.61, h * 0.7); x.closePath(); x.fill(); x.lineWidth = 4; x.stroke(); } }
  });
}
function texRubor() {
  return textura('rubor', 128, 64, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#ff6f8f99'); g.addColorStop(1, '#ff6f8f00');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#e8577899'; x.lineWidth = 4;
    for (const dx of [-14, 0, 14]) { x.beginPath(); x.moveTo(w / 2 + dx - 5, h * 0.65); x.lineTo(w / 2 + dx + 5, h * 0.35); x.stroke(); }
  });
}

// ---------------------------------------------------------------- construir
export function construir(receta, opciones = {}) {
  const R = mezclar(RECETA_BASE, receta);
  const c = R.cuerpo, q = segmentos(R.estilo.calidad);
  const mat = fabricaMateriales(R.estilo);
  const raiz = new THREE.Group(); raiz.name = 'Personaje';
  const huesos = {};
  const hueso = (nombre, padre, x, y, z) => { const b = new THREE.Bone(); b.name = nombre; b.position.set(x, y, z); (padre ? huesos[padre] : raiz).add(b); huesos[nombre] = b; return b; };

  // proporciones: la altura total se reparte según cuántas "cabezas" mide el personaje
  const H = c.altura, cab = Math.max(2.2, c.cabezas);
  const hH = (H / cab) * c.cabeza;
  const rCab = hH * 0.5;
  const yCadera = H * Math.min(0.53, 0.24 + 0.045 * cab);
  const yCuello = H - hH * 1.02;
  const T = Math.max(0.05, yCuello - yCadera);
  const anchoBase = Math.min(hH * 0.95, H * 0.17) ;
  const rHombro = anchoBase * 0.55 * c.hombros, rCadera = anchoBase * 0.5 * c.cadera, rCintura = anchoBase * 0.4 * c.cintura;
  const largoBrazo = T * 0.62 * c.brazos + (cab < 4 ? hH * 0.05 : 0), largoAnte = T * 0.56 * c.brazos;
  const largoMuslo = yCadera * 0.49 * c.piernas, largoPierna = yCadera * 0.45 * c.piernas;
  const grosor = anchoBase * (cab < 4 ? 0.26 : 0.2);

  hueso('Hips', null, 0, yCadera, 0);
  hueso('Spine', 'Hips', 0, T * 0.3, 0);
  hueso('Chest', 'Spine', 0, T * 0.32, 0);
  hueso('Neck', 'Chest', 0, T * 0.38, 0);
  hueso('Head', 'Neck', 0, hH * 0.08, 0);
  for (const [L, s] of [['Left', 1], ['Right', -1]]) {
    hueso(L + 'Shoulder', 'Chest', s * rHombro * 0.35, T * 0.3, 0);
    hueso(L + 'Arm', L + 'Shoulder', s * rHombro * 0.65, 0, 0).rotation.z = s * 0.12;
    hueso(L + 'ForeArm', L + 'Arm', 0, -largoBrazo, 0);
    hueso(L + 'Hand', L + 'ForeArm', 0, -largoAnte, 0);
    hueso(L + 'UpLeg', 'Hips', s * rCadera * 0.5, -anchoBase * 0.05, 0);
    hueso(L + 'Leg', L + 'UpLeg', 0, -largoMuslo, 0);
    hueso(L + 'Foot', L + 'Leg', 0, -largoPierna, 0);
  }

  const contorno = R.estilo.contorno ? 0.006 * H * R.estilo.grosor : 0;
  const malla = (geo, material, padre, seccion, conContorno = true) => {
    const m = new THREE.Mesh(geo, material);
    m.userData.seccion = seccion;
    (typeof padre === 'string' ? huesos[padre] : padre).add(m);
    if (contorno && conContorno) {
      geo.computeBoundingSphere();
      const o = new THREE.Mesh(geo, materialContorno);
      o.userData.esContorno = true; o.userData.seccion = seccion;
      o.scale.setScalar(1 + contorno / Math.max(0.01, geo.boundingSphere.radius));
      o.position.copy(geo.boundingSphere.center).multiplyScalar(-(o.scale.x - 1));
      m.add(o);
    }
    return m;
  };
  const piel = mat(c.piel);
  const ropa = R.ropa;
  const colArriba = mat(ropa.colorArriba), colAbajo = mat(ropa.colorAbajo), colDetalle = mat(ropa.colorDetalle), colZapatos = mat(ropa.colorZapatos);
  const conMangas = ropa.arriba !== 'tirantes';
  const mangasLargas = ropa.arriba === 'sudadera' || ropa.arriba === 'chaqueta';

  // ---- torso (tres tramos que se doblan con la columna)
  const pecho = rHombro * (0.95 + 0.25 * c.pecho);
  const tramo = (padre, r0, r1, alto, material, seccion) => {
    const g = torsoPerfil([[r0 * 0.6, -alto * 0.08], [r0, 0], [(r0 + r1) / 2 * 1.02, alto * 0.5], [r1, alto], [r1 * 0.6, alto * 1.06]], q);
    const m = malla(g, material, padre, seccion); m.scale.z = 0.72; return m;
  };
  const matCadera = ropa.arriba === 'vestido' ? colArriba : colAbajo;
  tramo('Hips', rCadera * 0.95, rCintura * 1.05, T * 0.32, matCadera, 'ropa');
  tramo('Spine', rCintura, pecho * 0.98, T * 0.34, colArriba, 'ropa');
  tramo('Chest', pecho, rHombro * 0.55, T * 0.4, colArriba, 'ropa');
  if (c.pecho > 0.15) for (const s of [-1, 1]) { const b = malla(new THREE.SphereGeometry(rHombro * 0.3 * c.pecho + rHombro * 0.12, 14 * q + 6, 10 * q + 4), colArriba, 'Chest', 'cuerpo'); b.position.set(s * rHombro * 0.36, T * 0.1, rHombro * 0.42); b.scale.set(1, 0.85, 0.8); }
  if (ropa.arriba === 'tirantes') for (const s of [-1, 1]) { const h = malla(new THREE.SphereGeometry(rHombro * 0.32, 12, 8), piel, 'Chest', 'cuerpo'); h.position.set(s * rHombro * 0.82, T * 0.32, 0); }
  // cuello y cabeza
  malla(capsulaConica(grosor * 0.6, grosor * 0.62, hH * 0.18, q), piel, 'Neck', 'cuerpo').position.y = hH * 0.16;
  const cy = rCab * 0.98;
  const craneo = malla(new THREE.SphereGeometry(rCab, Math.round(28 * q) + 8, Math.round(20 * q) + 6), piel, 'Head', 'cara');
  craneo.position.y = cy; craneo.scale.set(0.96, 1, 0.98);
  const barbilla = malla(new THREE.SphereGeometry(rCab * 0.74, Math.round(20 * q) + 6, Math.round(14 * q) + 4), piel, 'Head', 'cara');
  barbilla.position.set(0, cy - rCab * 0.3, rCab * 0.1); barbilla.scale.set(0.82, 0.78, 0.85);
  for (const s of [-1, 1]) { const o = malla(new THREE.SphereGeometry(rCab * 0.16, 10, 8), piel, 'Head', 'cara'); o.position.set(s * rCab * 0.93, cy - rCab * 0.05, -rCab * 0.05); o.scale.set(0.5, 1, 0.8); }

  // ---- cara (planos con textura: ojos, cejas, boca, rubor)
  const cara = R.cara;
  const plano = (tex, ancho, alto, x, y, espejo, extra = {}) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: extra.alpha ? 0 : 0.4, depthWrite: !extra.alpha }));
    const r = rCab * 0.985;
    const z = Math.sqrt(Math.max(0.001, r * r - x * x - (y) * (y)));
    m.position.set(x, cy + y, z * 0.98 + rCab * 0.02);
    m.lookAt(new THREE.Vector3(x * 2.2, cy + y * 1.4, z * 3));
    if (espejo) m.scale.x = -1;
    m.userData.seccion = 'cara'; m.renderOrder = 2;
    huesos.Head.add(m);
    return m;
  };
  const tamO = rCab * 0.42 * cara.tamOjos * (cara.ojos === 'chibi' ? 1.18 : 1), sep = rCab * 0.37 * cara.separacion;
  const yO = -rCab * 0.08 + cara.alturaOjos * rCab * 0.2;
  plano(texOjo(cara.ojos, cara.colorOjos, cara.expresion, false), tamO, tamO * 1.25, sep, yO, false);
  plano(texOjo(cara.ojos, cara.colorOjos, cara.expresion, cara.expresion === 'guino'), tamO, tamO * 1.25, -sep, yO, true);
  if (cara.cejas) for (const s of [1, -1]) plano(texCeja(cara.expresion), tamO * 0.9, tamO * 0.34, s * sep * 1.02, yO + tamO * 0.78, s < 0);
  plano(texBoca(cara.boca, cara.expresion), rCab * 0.42, rCab * 0.26, 0, -rCab * 0.52, false);
  if (cara.rubor) for (const s of [1, -1]) plano(texRubor(), rCab * 0.36, rCab * 0.18, s * sep * 1.15, yO - tamO * 0.62, false, { alpha: true });
  if (cara.nariz) { const n = new THREE.Mesh(new THREE.SphereGeometry(rCab * 0.035, 8, 6), mat(c.piel)); n.position.set(0, cy - rCab * 0.3, rCab * 0.93); n.userData.seccion = 'cara'; huesos.Head.add(n); }

  // ---- brazos y piernas
  for (const [L, s] of [['Left', 1], ['Right', -1]]) {
    malla(capsulaConica(grosor * 1.05, grosor * 0.9, largoBrazo, q), conMangas ? colArriba : piel, L + 'Arm', 'ropa');
    malla(capsulaConica(grosor * 0.88, grosor * 0.72, largoAnte, q), mangasLargas ? colArriba : piel, L + 'ForeArm', 'cuerpo');
    const mano = malla(new THREE.SphereGeometry(grosor * 1.05, 12 * q + 4, 10 * q + 3), piel, L + 'Hand', 'cuerpo');
    mano.position.y = -grosor * 0.9; mano.scale.set(0.8, 1.15, 0.55);
    const pantLargo = ropa.abajo === 'pantalon';
    const falda = ropa.abajo === 'falda' || ropa.arriba === 'vestido';
    malla(capsulaConica(grosor * 1.45, grosor * 1.1, largoMuslo, q), falda ? piel : colAbajo, L + 'UpLeg', 'ropa');
    malla(capsulaConica(grosor * 1.08, grosor * 0.8, largoPierna, q), pantLargo ? colAbajo : piel, L + 'Leg', 'ropa');
    if (ropa.zapatos === 'botas') { const b = malla(capsulaConica(grosor * 1.05, grosor * 0.95, largoPierna * 0.45, q), colZapatos, L + 'Leg', 'ropa'); b.position.y = -largoPierna * 0.55; }
    if (ropa.zapatos !== 'descalzo') {
      const z = malla(new THREE.CapsuleGeometry(grosor * 0.9, grosor * 1.6, 4, 12 * q + 4), colZapatos, L + 'Foot', 'ropa');
      z.rotation.x = Math.PI / 2; z.position.set(0, -grosor * 0.55, grosor * 0.8); z.scale.set(1.1, 1, 0.75);
      if (ropa.zapatos === 'zapatillas') { const sole = malla(new THREE.BoxGeometry(grosor * 2, grosor * 0.35, grosor * 3.6), mat('#f5f0e6'), L + 'Foot', 'ropa', false); sole.position.set(0, -grosor * 1.2, grosor * 0.8); }
    } else { const p = malla(new THREE.CapsuleGeometry(grosor * 0.7, grosor * 1.2, 4, 10), piel, L + 'Foot', 'cuerpo'); p.rotation.x = Math.PI / 2; p.position.set(0, -grosor * 0.5, grosor * 0.6); }
  }
  // falda / vestido
  if (ropa.abajo === 'falda' || ropa.arriba === 'vestido') {
    const largo = largoMuslo * 0.62 * ropa.largoFalda;
    const g = new THREE.CylinderGeometry(rCintura * 1.05, rCadera * 1.55 + largo * 0.25, largo, Math.round(20 * q) + 8, 1, true);
    const f = malla(g, ropa.arriba === 'vestido' ? colArriba : colAbajo, 'Hips', 'ropa');
    f.material = f.material.clone(); f.material.side = THREE.DoubleSide;
    f.position.y = T * 0.1 - largo / 2; f.scale.z = 0.8;
  }
  if (ropa.abajo === 'shorts') for (const [L] of [['Left'], ['Right']]) { const sh = malla(capsulaConica(grosor * 1.55, grosor * 1.4, largoMuslo * 0.45, q), colAbajo, L + 'UpLeg', 'ropa'); sh.position.y = 0; }
  // detalles de ropa
  if (ropa.arriba === 'chaqueta') { const fr = malla(new THREE.BoxGeometry(rHombro * 0.32, T * 0.72, rHombro * 0.05), colDetalle, 'Spine', 'ropa', false); fr.position.set(0, T * 0.34, pecho * 0.72); }
  if (ropa.cuello === 'marinero') {
    const cl = malla(new THREE.BoxGeometry(rHombro * 1.3, T * 0.3, rHombro * 0.05), colDetalle, 'Chest', 'ropa'); cl.position.set(0, T * 0.32, -pecho * 0.68); cl.rotation.x = 0.25;
    const lz = malla(new THREE.ConeGeometry(rHombro * 0.18, T * 0.25, 4), colDetalle, 'Chest', 'ropa'); lz.position.set(0, T * 0.14, pecho * 0.72); lz.rotation.x = Math.PI;
  } else if (ropa.cuello === 'corbata') {
    const cb = malla(new THREE.BoxGeometry(rHombro * 0.14, T * 0.5, rHombro * 0.04), colDetalle, 'Chest', 'ropa', false); cb.position.set(0, T * 0.1, pecho * 0.74);
  } else if (ropa.cuello === 'lazo') {
    for (const s of [-1, 1]) { const lz = malla(new THREE.ConeGeometry(rHombro * 0.12, rHombro * 0.3, 8), colDetalle, 'Chest', 'ropa'); lz.position.set(s * rHombro * 0.14, T * 0.34, pecho * 0.66); lz.rotation.z = s * Math.PI / 2; }
  }

  // ---- pelo (todo cuelga del hueso de la cabeza)
  const pelo = R.pelo;
  if (pelo.estilo !== 'calvo') {
    const cp = mat(pelo.color), Rp = rCab * pelo.volumen;
    const gorro = malla(new THREE.SphereGeometry(Rp * 1.07, Math.round(28 * q) + 8, Math.round(16 * q) + 4, 0, Math.PI * 2, 0, Math.PI * (pelo.estilo === 'puntas' ? 0.5 : 0.58)), cp, 'Head', 'pelo');
    gorro.position.y = cy + rCab * 0.03; gorro.rotation.x = -0.32;
    const mechon = (x, y, z, rx, rz, radio, alto, aplanar = 0.45, conContorno = true) => {
      const m = malla(new THREE.ConeGeometry(radio, alto, Math.max(5, Math.round(8 * q))), cp, 'Head', 'pelo', conContorno);
      m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.scale.z = aplanar; return m;
    };
    if (pelo.flequillo) {
      const n = pelo.estilo === 'puntas' ? 6 : 7;
      for (let i = 0; i < n; i++) {
        const a = (-0.5 + i / (n - 1)) * 1.9;
        const m = mechon(Math.sin(a) * Rp * 0.9, cy + rCab * 0.42, Math.cos(a) * Rp * 0.86, Math.PI - 0.35, -Math.sin(a) * 0.45, Rp * 0.24, Rp * (0.62 + 0.12 * Math.cos(i * 1.7)), 0.4, false);
        m.rotation.y = a;
      }
    }
    if (pelo.estilo === 'puntas') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, el = 0.35 + (i % 3) * 0.25;
        const d = new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el) - 0.35).normalize();
        const m = malla(new THREE.ConeGeometry(Rp * 0.3, Rp * 0.9 * pelo.largo, 6), cp, 'Head', 'pelo');
        m.position.set(d.x * Rp * 0.95, cy + d.y * Rp * 0.95, d.z * Rp * 0.95);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      }
    }
    const cortina = (alto, abajo) => {
      const g = new THREE.CylinderGeometry(Rp * 1.03, Rp * (1.08 + abajo), alto, Math.round(24 * q) + 8, 1, true, Math.PI * 0.25, Math.PI * 1.5);
      const m = malla(g, cp, 'Head', 'pelo'); m.material = m.material.clone(); m.material.side = THREE.DoubleSide;
      m.position.set(0, cy - alto / 2 + rCab * 0.15, -rCab * 0.05); return m; // el hueco queda delante (la cara)
    };
    const laterales = (largo) => { for (const s of [-1, 1]) mechon(s * Rp * 0.88, cy - largo * 0.35, Rp * 0.35, Math.PI, s * 0.1, Rp * 0.22, largo, 0.5); };
    if (pelo.estilo === 'melena') { cortina(rCab * 1.35 * pelo.largo, 0.08); laterales(rCab * 1.1 * pelo.largo); }
    if (pelo.estilo === 'largo') { cortina(rCab * 3.2 * pelo.largo, 0.25); laterales(rCab * 1.9 * pelo.largo); }
    if (pelo.estilo === 'coletas') {
      laterales(rCab * 0.8);
      for (const s of [-1, 1]) {
        const nudo = malla(new THREE.SphereGeometry(Rp * 0.2, 10, 8), mat(R.ropa.colorDetalle), 'Head', 'pelo'); nudo.position.set(s * Rp * 0.95, cy + rCab * 0.35, -rCab * 0.25);
        const cola = malla(new THREE.ConeGeometry(Rp * 0.42, rCab * 2.4 * pelo.largo, Math.round(10 * q) + 4), cp, 'Head', 'pelo');
        cola.position.set(s * Rp * 1.3, cy - rCab * 0.75 * pelo.largo, -rCab * 0.35); cola.rotation.set(0, 0, Math.PI + s * 0.32);
      }
    }
    if (pelo.estilo === 'cola') {
      const nudo = malla(new THREE.SphereGeometry(Rp * 0.22, 10, 8), cp, 'Head', 'pelo'); nudo.position.set(0, cy + rCab * 0.45, -Rp * 0.95);
      const cola = malla(new THREE.ConeGeometry(Rp * 0.4, rCab * 2.6 * pelo.largo, Math.round(10 * q) + 4), cp, 'Head', 'pelo');
      cola.position.set(0, cy - rCab * 0.8 * pelo.largo, -Rp * 1.25); cola.rotation.set(Math.PI - 0.25, 0, 0);
    }
  }

  // ---- extras
  const ce = mat(R.colorExtras);
  const tiene = (e) => R.extras.includes(e);
  if (tiene('orejasGato')) for (const s of [-1, 1]) { const o = malla(new THREE.ConeGeometry(rCab * 0.3, rCab * 0.55, 4), ce, 'Head', 'extras'); o.position.set(s * rCab * 0.58, cy + rCab * 0.85, -rCab * 0.05); o.rotation.set(0, Math.PI / 4, -s * 0.35); o.scale.z = 0.5; }
  if (tiene('orejasConejo')) for (const s of [-1, 1]) { const o = malla(new THREE.CapsuleGeometry(rCab * 0.13, rCab * 0.9, 4, 10), ce, 'Head', 'extras'); o.position.set(s * rCab * 0.35, cy + rCab * 1.35, -rCab * 0.1); o.rotation.z = -s * 0.2; o.scale.z = 0.5; }
  if (tiene('cuernos')) for (const s of [-1, 1]) { const o = malla(new THREE.ConeGeometry(rCab * 0.12, rCab * 0.6, 8), mat('#efe6d2'), 'Head', 'extras'); o.position.set(s * rCab * 0.5, cy + rCab * 0.9, rCab * 0.1); o.rotation.z = -s * 0.45; }
  if (tiene('gafas')) { for (const s of [-1, 1]) { const a = malla(new THREE.TorusGeometry(tamO * 0.55, rCab * 0.03, 6, 20), ce, 'Head', 'extras', false); a.position.set(s * sep, cy + yO, rCab * 1.0); } const pu = malla(new THREE.BoxGeometry(sep * 0.8, rCab * 0.03, rCab * 0.03), ce, 'Head', 'extras', false); pu.position.set(0, cy + yO + tamO * 0.1, rCab * 1.0); }
  if (tiene('sombreroBruja')) { const ala = malla(new THREE.CylinderGeometry(rCab * 1.7, rCab * 1.7, rCab * 0.06, 28), ce, 'Head', 'extras'); ala.position.y = cy + rCab * 0.72; const copa = malla(new THREE.ConeGeometry(rCab * 0.85, rCab * 1.9, 20), ce, 'Head', 'extras'); copa.position.set(0, cy + rCab * 1.65, -rCab * 0.1); copa.rotation.x = -0.25; }
  if (tiene('gorra')) { const g = malla(new THREE.SphereGeometry(rCab * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), ce, 'Head', 'extras'); g.position.y = cy + rCab * 0.08; const v = malla(new THREE.CylinderGeometry(rCab * 0.7, rCab * 0.7, rCab * 0.06, 20, 1, false, -Math.PI / 2, Math.PI), ce, 'Head', 'extras'); v.position.set(0, cy + rCab * 0.42, rCab * 0.75); v.scale.z = 1.4; }
  if (tiene('bufanda')) { const b = malla(new THREE.TorusGeometry(grosor * 1.25, grosor * 0.55, 8, 20), ce, 'Neck', 'extras'); b.rotation.x = Math.PI / 2; b.position.y = hH * 0.05; const p = malla(new THREE.BoxGeometry(grosor * 1.2, T * 0.45, grosor * 0.35), ce, 'Neck', 'extras'); p.position.set(grosor * 0.8, -T * 0.18, -grosor * 1.2); p.rotation.z = 0.2; }
  if (tiene('colaGato')) { const cola = malla(capsulaConica(grosor * 0.55, grosor * 0.4, T * 1.1, q), ce, 'Hips', 'extras'); cola.position.set(0, 0, -rCadera * 0.7); cola.rotation.x = -2.3; }
  if (tiene('alas')) for (const s of [-1, 1]) { const a = malla(new THREE.SphereGeometry(T * 0.5, 16, 10), mat('#f5f0e6'), 'Chest', 'extras'); a.position.set(s * T * 0.42, T * 0.25, -pecho * 0.9); a.scale.set(1, 0.6, 0.12); a.rotation.z = s * 0.5; }
  if (tiene('halo')) { const h = malla(new THREE.TorusGeometry(rCab * 0.55, rCab * 0.05, 8, 28), mat('#f2d16b'), 'Head', 'extras', false); h.rotation.x = Math.PI / 2; h.position.y = cy + rCab * 1.35; }
  if (tiene('espada')) { const hoja = malla(new THREE.BoxGeometry(grosor * 0.6, largoBrazo * 1.6, grosor * 0.18), mat('#dfe6ee'), 'RightHand', 'extras'); hoja.position.set(0, -grosor * 1.2 - largoBrazo * 0.8, grosor * 0.3); const guarda = malla(new THREE.BoxGeometry(grosor * 2.2, grosor * 0.35, grosor * 0.4), ce, 'RightHand', 'extras'); guarda.position.set(0, -grosor * 1.1, grosor * 0.3); }
  if (tiene('mochila')) { const m = malla(new THREE.BoxGeometry(rHombro * 1.1, T * 0.6, rHombro * 0.45), ce, 'Chest', 'extras'); m.position.set(0, T * 0.05, -pecho * 0.95); }

  // ---- piezas libres (pegadas a un hueso; las de espejo se copian al otro lado)
  const piezasMallas = [];
  for (const p of R.piezas) {
    const lados = [[p.hueso, 1]];
    if (p.espejo) {
      const otro = p.hueso.startsWith('Left') ? p.hueso.replace('Left', 'Right') : p.hueso.startsWith('Right') ? p.hueso.replace('Right', 'Left') : p.hueso;
      lados.push([otro, -1]);
    }
    for (const [nombreHueso, s] of lados) {
      if (!huesos[nombreHueso]) continue;
      const m = malla(geometriaForma(p.forma, q), mat(p.color), nombreHueso, 'piezas');
      m.position.set(p.pos[0] * s, p.pos[1], p.pos[2]);
      m.rotation.set(p.rot[0] * RAD, p.rot[1] * RAD * s, p.rot[2] * RAD * s);
      m.scale.set(...p.esc);
      m.userData.piezaId = p.id; m.userData.espejo = s < 0;
      piezasMallas.push(m);
    }
  }

  let triangulos = 0;
  raiz.traverse((o) => { if (o.isMesh && !o.userData.esContorno) { const g = o.geometry; triangulos += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return { raiz, animaciones: [], triangulos: Math.round(triangulos), alto: H, piezasMallas };
}

// Une las mallas de cada hueso que comparten material (menos piezas = el juego dibuja más rápido)
export function optimizar(raiz) {
  let antes = 0, despues = 0;
  const huesos = [];
  raiz.traverse((o) => { if (o.isBone || o === raiz) huesos.push(o); });
  for (const h of huesos) {
    const grupos = new Map();
    for (const m of [...h.children]) {
      if (!m.isMesh || m.userData.esContorno || m.material.map || m.material.transparent) continue;
      antes++;
      const k = m.material.uuid + (m.material.side || 0);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(m);
    }
    for (const lista of grupos.values()) {
      if (lista.length < 2) { despues += lista.length; continue; }
      const geos = lista.map((m) => { m.updateMatrix(); const g = m.geometry.index ? m.geometry.clone() : m.geometry.clone(); g.applyMatrix4(m.matrix); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); return g.index ? g : null; });
      if (geos.some((g) => !g)) { despues += lista.length; continue; }
      const unida = mergeGeometries(geos, false);
      if (!unida) { despues += lista.length; continue; }
      const nueva = new THREE.Mesh(unida, lista[0].material);
      nueva.name = h.name + '_malla';
      lista.forEach((m) => h.remove(m));
      h.add(nueva);
      despues++;
    }
  }
  return { antes, despues };
}
