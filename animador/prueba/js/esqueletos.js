// Esqueletos listos para animar (humanos, animales, monstruos, criaturas) con piezas de muestra,
// límites de giro naturales y movimientos automáticos para cada tipo.
// Todas las medidas van en "unidades" que se escalan al tamaño del lienzo.

import { cadenaDesde, matrices, punto, poseEn, ponerClave } from './marioneta.js';

// ---------------------------------------------------------------- dibujo de piezas
const BORDE = '#2a2433';
const oscurecer = (hex, k = 0.28) => {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.round(v * (1 - k));
  return '#' + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
};
function lienzo(w, h) { const c = document.createElement('canvas'); c.width = Math.max(2, Math.ceil(w)); c.height = Math.max(2, Math.ceil(h)); return c; }

function capsula(x, X, Y, w, h, color, g) {
  x.fillStyle = color; x.strokeStyle = BORDE; x.lineWidth = g;
  x.beginPath(); x.roundRect(X + g / 2, Y + g / 2, w - g, h - g, Math.min(w, h) / 2); x.fill(); x.stroke();
}

// Cada forma devuelve { canvas, pivote, punta } (punta en coordenadas locales: desde el pivote)
const FORMAS = {
  hueso(d, k) { // cápsula que cuelga del punto de giro (brazos, piernas, colas…)
    const w = d.w * k, L = d.L * k, g = Math.max(2, w * 0.08);
    const ancho2 = (d.w2 ?? d.w) * k;
    const c = lienzo(Math.max(w, ancho2), L + w), x = c.getContext('2d');
    if (ancho2 !== w) { // cónica
      x.fillStyle = d.color; x.strokeStyle = BORDE; x.lineWidth = g;
      const cx = c.width / 2;
      x.beginPath(); x.arc(cx, w / 2, w / 2 - g / 2, Math.PI, 0); x.lineTo(cx + ancho2 / 2 - g / 2, L + w / 2); x.arc(cx, L + w / 2, ancho2 / 2 - g / 2, 0, Math.PI); x.closePath(); x.fill(); x.stroke();
    } else capsula(x, 0, 0, w, L + w, d.color, g);
    return { canvas: c, pivote: { x: c.width / 2, y: w / 2 }, punta: { x: 0, y: L } };
  },
  huesoArriba(d, k) {
    const r = FORMAS.hueso(d, k), c = lienzo(r.canvas.width, r.canvas.height), x = c.getContext('2d');
    x.translate(0, c.height); x.scale(1, -1); x.drawImage(r.canvas, 0, 0);
    return { canvas: c, pivote: { x: c.width / 2, y: c.height - r.pivote.y }, punta: { x: 0, y: -d.L * k } };
  },
  pelvis(d, k) {
    const w = d.w * k, h = d.h * k, c = lienzo(w, h);
    capsula(c.getContext('2d'), 0, 0, w, h, d.color, Math.max(2, h * 0.08));
    return { canvas: c, pivote: { x: w / 2, y: h / 2 }, punta: { x: 0, y: -h / 2 } };
  },
  cuerpoH(d, k) { // cuerpo horizontal (animales)
    const w = d.w * k, h = d.h * k, g = Math.max(2, h * 0.06), c = lienzo(w, h), x = c.getContext('2d');
    x.fillStyle = d.color; x.strokeStyle = BORDE; x.lineWidth = g;
    x.beginPath(); x.ellipse(w / 2, h / 2, w / 2 - g, h / 2 - g, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    if (d.panza) { x.fillStyle = d.panza; x.beginPath(); x.ellipse(w * 0.55, h * 0.68, w * 0.3, h * 0.2, 0, 0, Math.PI * 2); x.fill(); }
    return { canvas: c, pivote: { x: w / 2, y: h / 2 }, punta: { x: w / 2, y: 0 } };
  },
  pie(d, k) { // zapato o pata mirando a la derecha (dir -1: a la izquierda)
    const w = d.w * k, h = d.h * k, c = lienzo(w, h), x = c.getContext('2d');
    if (d.dir === -1) { x.translate(w, 0); x.scale(-1, 1); }
    capsula(x, 0, 0, w, h, d.color, Math.max(2, h * 0.12));
    const px = d.dir === -1 ? w - h / 2 : h / 2;
    return { canvas: c, pivote: { x: px, y: h * 0.35 }, punta: { x: (w - h) * (d.dir === -1 ? -1 : 1), y: h * 0.15 } };
  },
  mano(d, k) {
    const s = d.d * k, c = lienzo(s, s), x = c.getContext('2d'), g = Math.max(2, s * 0.1);
    x.fillStyle = d.color; x.strokeStyle = BORDE; x.lineWidth = g;
    x.beginPath(); x.arc(s / 2, s / 2, s / 2 - g / 2, 0, Math.PI * 2); x.fill(); x.stroke();
    return { canvas: c, pivote: { x: s / 2, y: s * 0.22 }, punta: { x: 0, y: s * 0.55 } };
  },
  cabeza(d, k) { // tipos: frente, lado, perro, ave, serpiente, monstruo
    const w = d.w * k, h = d.h * k, g = Math.max(2, w * 0.045), c = lienzo(w, h), x = c.getContext('2d');
    x.strokeStyle = BORDE; x.lineWidth = g; x.fillStyle = d.color;
    const ojo = (ox, oy, r = 0.055) => { x.fillStyle = BORDE; x.beginPath(); x.arc(ox, oy, w * r, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(ox + w * r * 0.35, oy - w * r * 0.35, w * r * 0.35, 0, Math.PI * 2); x.fill(); };
    let pivote, punta;
    if (d.tipo === 'lado') {
      x.beginPath(); x.ellipse(w * 0.45, h * 0.5, w * 0.42, h * 0.46, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = d.color; x.beginPath(); x.ellipse(w * 0.86, h * 0.56, w * 0.1, h * 0.08, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      ojo(w * 0.66, h * 0.44);
      x.beginPath(); x.ellipse(w * 0.3, h * 0.5, w * 0.08, h * 0.11, 0, 0, Math.PI * 2); x.stroke();
      if (d.pelo) { x.fillStyle = d.pelo; x.beginPath(); x.ellipse(w * 0.4, h * 0.2, w * 0.4, h * 0.18, -0.2, Math.PI, 0); x.fill(); }
      pivote = { x: w * 0.42, y: h * 0.94 }; punta = { x: 0, y: -h * 0.85 };
    } else if (d.tipo === 'perro') {
      x.beginPath(); x.ellipse(w * 0.36, h * 0.5, w * 0.32, h * 0.42, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = d.color; x.beginPath(); x.roundRect(w * 0.45, h * 0.42, w * 0.52, h * 0.38, h * 0.18); x.fill(); x.stroke();
      x.fillStyle = BORDE; x.beginPath(); x.arc(w * 0.94, h * 0.5, w * 0.05, 0, Math.PI * 2); x.fill();
      x.fillStyle = oscurecer(d.color, 0.25); x.beginPath(); x.ellipse(w * 0.2, h * 0.32, w * 0.11, h * 0.3, 0.5, 0, Math.PI * 2); x.fill(); x.stroke();
      ojo(w * 0.48, h * 0.36);
      pivote = { x: w * 0.25, y: h * 0.7 }; punta = { x: w * 0.7, y: -h * 0.1 };
    } else if (d.tipo === 'ave') {
      x.beginPath(); x.arc(w * 0.42, h * 0.5, Math.min(w, h) * 0.4, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = '#f5b83d'; x.beginPath(); x.moveTo(w * 0.72, h * 0.38); x.lineTo(w * 0.99, h * 0.52); x.lineTo(w * 0.72, h * 0.64); x.closePath(); x.fill(); x.stroke();
      ojo(w * 0.55, h * 0.42, 0.06);
      pivote = { x: w * 0.36, y: h * 0.82 }; punta = { x: w * 0.6, y: -h * 0.3 };
    } else if (d.tipo === 'serpiente') {
      x.beginPath(); x.ellipse(w * 0.5, h * 0.5, w * 0.48, h * 0.42, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      ojo(w * 0.68, h * 0.36, 0.05);
      x.strokeStyle = '#e8414f'; x.lineWidth = g * 0.8; x.beginPath(); x.moveTo(w * 0.95, h * 0.55); x.lineTo(w, h * 0.62); x.stroke();
      pivote = { x: w * 0.25, y: h * 0.5 }; punta = { x: w * 0.7, y: 0 };
    } else if (d.tipo === 'monstruo') {
      x.fillStyle = '#efe6d2';
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(w * (0.5 + s * 0.22), h * 0.25); x.quadraticCurveTo(w * (0.5 + s * 0.48), h * 0.05, w * (0.5 + s * 0.42), 0); x.lineTo(w * (0.5 + s * 0.32), h * 0.24); x.closePath(); x.fill(); x.stroke(); }
      x.fillStyle = d.color; x.beginPath(); x.roundRect(g, h * 0.18, w - 2 * g, h * 0.8, w * 0.3); x.fill(); x.stroke();
      ojo(w * 0.35, h * 0.45, 0.07); ojo(w * 0.65, h * 0.45, 0.07);
      x.fillStyle = '#3a1020'; x.beginPath(); x.roundRect(w * 0.25, h * 0.66, w * 0.5, h * 0.16, h * 0.06); x.fill();
      x.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(w * (0.28 + i * 0.12), h * 0.66); x.lineTo(w * (0.34 + i * 0.12), h * 0.74); x.lineTo(w * (0.4 + i * 0.12), h * 0.66); x.fill(); }
      pivote = { x: w / 2, y: h * 0.95 }; punta = { x: 0, y: -h * 0.8 };
    } else { // frente
      x.beginPath(); x.ellipse(w / 2, h / 2, w / 2 - g, h / 2 - g, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      ojo(w * 0.36, h * 0.46); ojo(w * 0.64, h * 0.46);
      x.strokeStyle = BORDE; x.lineWidth = g * 0.9; x.beginPath(); x.arc(w / 2, h * 0.6, w * 0.14, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
      if (d.pelo) { x.fillStyle = d.pelo; x.beginPath(); x.ellipse(w / 2, h * 0.2, w * 0.45, h * 0.2, 0, Math.PI, 0); x.fill(); }
      pivote = { x: w / 2, y: h * 0.95 }; punta = { x: 0, y: -h * 0.85 };
    }
    return { canvas: c, pivote, punta };
  },
  ala(d, k) { // ala que cuelga del hombro, con plumas
    const w = d.w * k, L = d.L * k, g = Math.max(2, w * 0.06), c = lienzo(w, L + w * 0.4), x = c.getContext('2d');
    x.fillStyle = d.color; x.strokeStyle = BORDE; x.lineWidth = g;
    x.beginPath(); x.moveTo(w * 0.3, g); x.lineTo(w * 0.75, g);
    x.quadraticCurveTo(w, L * 0.5, w * 0.55, L + w * 0.3);
    for (let i = 0; i < 3; i++) x.quadraticCurveTo(w * (0.45 - i * 0.12), L * (0.92 - i * 0.12), w * (0.38 - i * 0.1), L * (0.95 - i * 0.18));
    x.quadraticCurveTo(0, L * 0.3, w * 0.3, g); x.closePath(); x.fill(); x.stroke();
    return { canvas: c, pivote: { x: w * 0.5, y: w * 0.2 }, punta: { x: 0, y: L } };
  },
  aleta(d, k) {
    const w = d.w * k, L = d.L * k, g = Math.max(2, w * 0.08), c = lienzo(w, L), x = c.getContext('2d');
    x.fillStyle = d.color; x.strokeStyle = BORDE; x.lineWidth = g;
    x.beginPath(); x.moveTo(w * 0.35, g); x.lineTo(w * 0.65, g); x.lineTo(w - g, L - g); x.quadraticCurveTo(w / 2, L * 0.8, g, L - g); x.closePath(); x.fill(); x.stroke();
    return { canvas: c, pivote: { x: w / 2, y: g * 2 }, punta: { x: 0, y: L * 0.9 } };
  },
  cuerpoPez(d, k) {
    const w = d.w * k, h = d.h * k, g = Math.max(2, h * 0.06), c = lienzo(w, h), x = c.getContext('2d');
    x.fillStyle = d.color; x.strokeStyle = BORDE; x.lineWidth = g;
    x.beginPath(); x.moveTo(w * 0.5, h * 0.12); x.lineTo(w * 0.62, g); x.lineTo(w * 0.66, h * 0.15); x.fill(); x.stroke();
    x.beginPath(); x.ellipse(w * 0.52, h / 2, w * 0.46, h * 0.38, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = BORDE; x.beginPath(); x.arc(w * 0.8, h * 0.44, h * 0.06, 0, Math.PI * 2); x.fill();
    x.strokeStyle = oscurecer(d.color, 0.3); x.beginPath(); x.arc(w * 0.66, h / 2, h * 0.24, -1, 1); x.stroke();
    return { canvas: c, pivote: { x: w / 2, y: h / 2 }, punta: { x: -w * 0.45, y: 0 } };
  },
  abanico(d, k) { // aleta de cola / plumas de cola, abriéndose desde el pivote
    const w = d.w * k, L = d.L * k, g = Math.max(2, w * 0.06), c = lienzo(w, L), x = c.getContext('2d');
    x.fillStyle = d.color; x.strokeStyle = BORDE; x.lineWidth = g;
    x.beginPath(); x.moveTo(w / 2 - w * 0.12, g); x.lineTo(w / 2 + w * 0.12, g); x.lineTo(w - g, L - g); x.quadraticCurveTo(w / 2, L * 0.7, g, L - g); x.closePath(); x.fill(); x.stroke();
    return { canvas: c, pivote: { x: w / 2, y: g * 2 }, punta: { x: 0, y: L } };
  },
  arana(d, k) {
    const w = d.w * k, h = d.h * k, g = Math.max(2, w * 0.05), c = lienzo(w, h), x = c.getContext('2d');
    x.fillStyle = oscurecer(d.color, 0.15); x.strokeStyle = BORDE; x.lineWidth = g;
    x.beginPath(); x.ellipse(w / 2, h * 0.68, w * 0.46, h * 0.3, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = d.color; x.beginPath(); x.ellipse(w / 2, h * 0.3, w * 0.34, h * 0.22, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = '#ffde59'; for (const s of [-1, 1]) for (const yy of [0.18, 0.24]) { x.beginPath(); x.arc(w / 2 + s * w * (yy === 0.18 ? 0.08 : 0.16), h * yy, w * 0.035, 0, Math.PI * 2); x.fill(); }
    return { canvas: c, pivote: { x: w / 2, y: h * 0.4 }, punta: { x: 0, y: -h * 0.35 } };
  },
};

// Convierte la lista de huesos en piezas listas para la marioneta
function armar(defs, k, W, H) {
  return defs.map((d) => {
    const color = d.lejos ? oscurecer(d.color) : d.color;
    const r = FORMAS[d.forma]({ ...d, color }, k);
    const pos = d.padre ? { x: (d.pos?.[0] || 0) * k, y: (d.pos?.[1] || 0) * k } : { x: d.pos[0] * W, y: d.pos[1] * H };
    return {
      id: d.id, nombre: d.nombre, rol: d.rol || '', indice: d.indice ?? null, canvas: r.canvas, pivote: r.pivote, punta: r.punta,
      padre: d.padre || null, base: { x: pos.x, y: pos.y, rot: d.rot || 0, esc: 1 }, limite: d.lim || null, claves: [],
    };
  });
}

// ---------------------------------------------------------------- esqueletos
const PIEL = '#f5c6a5', CAMISA = '#4c8ef7', PANTALON = '#3b4a6b', ZAPATO = '#2f2a38';

function humanoLado() {
  const pierna = (s, lejos) => [
    { id: 'muslo' + s, nombre: `Muslo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaSup' + s, forma: 'hueso', w: 30, L: 84, color: PANTALON, lejos, padre: 'cadera', pos: [0, 6], lim: [-110, 50] },
    { id: 'pierna' + s, nombre: `Pierna ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaInf' + s, forma: 'hueso', w: 25, L: 82, color: PANTALON, lejos, padre: 'muslo' + s, pos: [0, 84], lim: [0, 150] },
    { id: 'pie' + s, nombre: `Pie ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'pie' + s, forma: 'pie', w: 46, h: 20, color: ZAPATO, lejos, padre: 'pierna' + s, pos: [0, 82], lim: [-40, 50] },
  ];
  const brazo = (s, lejos) => [
    { id: 'brazo' + s, nombre: `Brazo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'brazoSup' + s, forma: 'hueso', w: 22, L: 72, color: '#7fb2ff', lejos, padre: 'torso', pos: [0, -110], lim: [-200, 200] },
    { id: 'antebrazo' + s, nombre: `Antebrazo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'brazoInf' + s, forma: 'hueso', w: 19, L: 64, color: PIEL, lejos, padre: 'brazo' + s, pos: [0, 72], lim: [-150, 0] },
    { id: 'mano' + s, nombre: `Mano ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'mano' + s, forma: 'mano', d: 24, color: PIEL, lejos, padre: 'antebrazo' + s, pos: [0, 64], lim: [-70, 70] },
  ];
  return [
    ...pierna('I', true), ...brazo('I', true),
    { id: 'cadera', nombre: 'Cadera', rol: 'cadera', forma: 'pelvis', w: 58, h: 36, color: PANTALON, pos: [0.5, 0.53] },
    { id: 'torso', nombre: 'Torso', rol: 'torso', forma: 'huesoArriba', w: 60, L: 112, color: CAMISA, padre: 'cadera', pos: [0, -6], lim: [-30, 45] },
    { id: 'cuello', nombre: 'Cuello', rol: 'cuello', forma: 'huesoArriba', w: 20, L: 14, color: PIEL, padre: 'torso', pos: [3, -114], lim: [-30, 30] },
    { id: 'cabeza', nombre: 'Cabeza', rol: 'cabeza', forma: 'cabeza', tipo: 'lado', w: 82, h: 90, color: PIEL, pelo: '#4a3426', padre: 'cuello', pos: [0, -12], lim: [-45, 45] },
    ...pierna('D', false), ...brazo('D', false),
  ];
}

function humanoFrente() {
  const pierna = (s) => {
    const x = s === 'D' ? -20 : 20;
    return [
      { id: 'muslo' + s, nombre: `Muslo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaSup' + s, forma: 'hueso', w: 32, L: 84, color: PANTALON, padre: 'cadera', pos: [x, 8], lim: [-35, 35] },
      { id: 'pierna' + s, nombre: `Pierna ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaInf' + s, forma: 'hueso', w: 27, L: 82, color: PANTALON, padre: 'muslo' + s, pos: [0, 84], lim: [-25, 25] },
      { id: 'pie' + s, nombre: `Pie ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'pie' + s, forma: 'pie', w: 40, h: 20, dir: s === 'D' ? -1 : 1, color: ZAPATO, padre: 'pierna' + s, pos: [0, 82], lim: [-25, 25] },
    ];
  };
  const brazo = (s) => {
    const x = s === 'D' ? -58 : 58, r = s === 'D' ? 8 : -8;
    return [
      { id: 'brazo' + s, nombre: `Brazo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'brazoSup' + s, forma: 'hueso', w: 26, L: 76, color: s === 'D' ? '#3a78e0' : '#2f62b8', padre: 'torso', pos: [x, -108], rot: r, lim: [-200, 200] },
      { id: 'antebrazo' + s, nombre: `Antebrazo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'brazoInf' + s, forma: 'hueso', w: 21, L: 66, color: PIEL, padre: 'brazo' + s, pos: [0, 76], lim: [-150, 150] },
      { id: 'mano' + s, nombre: `Mano ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'mano' + s, forma: 'mano', d: 26, color: PIEL, padre: 'antebrazo' + s, pos: [0, 66], lim: [-60, 60] },
    ];
  };
  return [
    ...pierna('I'), ...pierna('D'),
    { id: 'cadera', nombre: 'Cadera', rol: 'cadera', forma: 'pelvis', w: 76, h: 40, color: PANTALON, pos: [0.5, 0.54] },
    { id: 'torso', nombre: 'Torso', rol: 'torso', forma: 'huesoArriba', w: 98, L: 112, color: CAMISA, padre: 'cadera', pos: [0, -10], lim: [-25, 25] },
    { id: 'cuello', nombre: 'Cuello', rol: 'cuello', forma: 'huesoArriba', w: 26, L: 12, color: PIEL, padre: 'torso', pos: [0, -118], lim: [-25, 25] },
    { id: 'cabeza', nombre: 'Cabeza', rol: 'cabeza', forma: 'cabeza', tipo: 'frente', w: 94, h: 106, color: PIEL, pelo: '#4a3426', padre: 'cuello', pos: [0, -10], lim: [-30, 30] },
    ...brazo('I'), ...brazo('D'),
  ];
}

function cuadrupedo() {
  const PELO = '#c98b4f';
  const pata = (lado, del, lejos) => {
    const s = lado + (del ? 'Del' : 'Tra');
    const n = (t) => `${t} ${del ? 'delant.' : 'trasera'} ${lado === 'D' ? 'der.' : 'izq.'}`;
    const x = del ? 64 : -62;
    return [
      { id: 'muslo' + s, nombre: n('Muslo'), rol: 'muslo' + (del ? 'Del' : 'Tra') + lado, forma: 'hueso', w: del ? 28 : 34, L: 46, color: PELO, lejos, padre: 'torso', pos: [x + (lejos ? 6 : 0), 16], lim: [-65, 65] },
      { id: 'pierna' + s, nombre: n('Pierna'), rol: 'pierna' + (del ? 'Del' : 'Tra') + lado, forma: 'hueso', w: 19, L: 44, color: PELO, lejos, padre: 'muslo' + s, pos: [0, 46], lim: del ? [-15, 120] : [-120, 15] },
      { id: 'pata' + s, nombre: n('Pata'), rol: 'pata' + (del ? 'Del' : 'Tra') + lado, forma: 'pie', w: 30, h: 16, color: oscurecer(PELO, 0.2), lejos, padre: 'pierna' + s, pos: [0, 44], lim: [-35, 45] },
    ];
  };
  const cola = [];
  for (let i = 0; i < 5; i++) cola.push({ id: 'cola' + i, nombre: `Cola ${i + 1}`, rol: 'cola', indice: i, forma: 'hueso', w: 18 - i * 2.5, w2: 15 - i * 2.5, L: 24, color: PELO, padre: i ? 'cola' + (i - 1) : 'torso', pos: i ? [0, 24] : [-96, -16], rot: i ? -10 : 125, lim: [-55, 55] });
  return [
    ...pata('I', false, true), ...pata('I', true, true), ...cola,
    { id: 'torso', nombre: 'Cuerpo', rol: 'torso', forma: 'cuerpoH', w: 205, h: 86, color: PELO, panza: '#f0d2a8', pos: [0.5, 0.5] },
    { id: 'cuello', nombre: 'Cuello', rol: 'cuello', forma: 'huesoArriba', w: 42, L: 44, color: PELO, padre: 'torso', pos: [80, -22], rot: 40, lim: [-45, 50] },
    { id: 'cabeza', nombre: 'Cabeza', rol: 'cabeza', forma: 'cabeza', tipo: 'perro', w: 98, h: 68, color: PELO, padre: 'cuello', pos: [0, -44], rot: -40, lim: [-50, 50] },
    ...pata('D', false, false), ...pata('D', true, false),
  ];
}

function ave() {
  const PLUMA = '#5aa9e6';
  const ala = (s, lejos) => [
    { id: 'ala' + s, nombre: `Ala ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'alaSup' + s, forma: 'ala', w: 40, L: 58, color: PLUMA, lejos, padre: 'cuerpo', pos: [6, -16], rot: 105, lim: [-100, 130] },
    { id: 'punta' + s, nombre: `Punta del ala ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'alaInf' + s, forma: 'ala', w: 34, L: 58, color: oscurecer(PLUMA, 0.12), lejos, padre: 'ala' + s, pos: [0, 54], lim: [-70, 70] },
  ];
  const pata = (s, lejos) => [
    { id: 'muslo' + s, nombre: `Muslo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaSup' + s, forma: 'hueso', w: 13, L: 26, color: '#e8a33d', lejos, padre: 'cuerpo', pos: [lejos ? 8 : 0, 32], lim: [-60, 60] },
    { id: 'tarso' + s, nombre: `Tarso ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaInf' + s, forma: 'hueso', w: 9, L: 28, color: '#e8a33d', lejos, padre: 'muslo' + s, pos: [0, 26], lim: [-80, 30] },
    { id: 'pie' + s, nombre: `Pie ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'pie' + s, forma: 'pie', w: 26, h: 10, color: '#e8a33d', lejos, padre: 'tarso' + s, pos: [0, 28], lim: [-40, 40] },
  ];
  return [
    ...ala('I', true), ...pata('I', true),
    { id: 'cola', nombre: 'Cola', rol: 'colaAve', forma: 'abanico', w: 46, L: 54, color: oscurecer(PLUMA, 0.2), padre: 'cuerpo', pos: [-50, -4], rot: 75, lim: [-35, 35] },
    { id: 'cuerpo', nombre: 'Cuerpo', rol: 'torso', forma: 'cuerpoH', w: 124, h: 86, color: PLUMA, panza: '#f4f1e8', pos: [0.5, 0.48] },
    { id: 'cuello1', nombre: 'Cuello', rol: 'cuello', indice: 0, forma: 'huesoArriba', w: 32, L: 22, color: PLUMA, padre: 'cuerpo', pos: [46, -24], rot: 25, lim: [-45, 45] },
    { id: 'cuello2', nombre: 'Cuello alto', rol: 'cuello', indice: 1, forma: 'huesoArriba', w: 28, L: 18, color: PLUMA, padre: 'cuello1', pos: [0, -22], lim: [-45, 45] },
    { id: 'cabeza', nombre: 'Cabeza', rol: 'cabeza', forma: 'cabeza', tipo: 'ave', w: 62, h: 54, color: PLUMA, padre: 'cuello2', pos: [0, -16], rot: -25, lim: [-60, 60] },
    ...pata('D', false), ...ala('D', false),
  ];
}

function pez() {
  const C = '#f28c38';
  return [
    { id: 'aletaI', nombre: 'Aleta izq.', rol: 'aletaI', forma: 'aleta', w: 26, L: 40, color: C, lejos: true, padre: 'cuerpo', pos: [22, 14], rot: 50, lim: [-45, 45] },
    { id: 'cola1', nombre: 'Cola 1', rol: 'cola', indice: 0, forma: 'hueso', w: 46, w2: 34, L: 26, color: C, padre: 'cuerpo', pos: [-62, 0], rot: 90, lim: [-40, 40] },
    { id: 'cola2', nombre: 'Cola 2', rol: 'cola', indice: 1, forma: 'hueso', w: 34, w2: 22, L: 24, color: C, padre: 'cola1', pos: [0, 26], lim: [-40, 40] },
    { id: 'aletaCola', nombre: 'Aleta de la cola', rol: 'cola', indice: 2, forma: 'abanico', w: 70, L: 52, color: oscurecer(C, 0.15), padre: 'cola2', pos: [0, 22], lim: [-40, 40] },
    { id: 'cuerpo', nombre: 'Cuerpo', rol: 'torso', forma: 'cuerpoPez', w: 160, h: 96, color: C, pos: [0.52, 0.5] },
    { id: 'aletaD', nombre: 'Aleta der.', rol: 'aletaD', forma: 'aleta', w: 26, L: 42, color: oscurecer(C, 0.08), padre: 'cuerpo', pos: [16, 18], rot: 55, lim: [-45, 45] },
  ];
}

function serpiente() {
  const C = '#4caf6a', lista = [];
  const n = 12;
  for (let i = n - 1; i >= 0; i--) lista.push({ id: 's' + i, nombre: `Segmento ${i + 1}`, rol: 'segmento', indice: i, forma: 'hueso', w: 34 - i * 2, w2: 32 - i * 2, L: 26, color: i % 2 ? C : oscurecer(C, 0.12), padre: i ? 's' + (i - 1) : 'cabeza', pos: i ? [0, 26] : [-12, 0], rot: i ? 0 : 90, lim: [-45, 45] });
  lista.push({ id: 'cabeza', nombre: 'Cabeza', rol: 'cabeza', forma: 'cabeza', tipo: 'serpiente', w: 70, h: 46, color: C, pos: [0.72, 0.5] });
  return lista;
}

function bicho() {
  const C = '#6b4fa0', lista = [];
  for (const lado of ['I', 'D']) {
    const s = lado === 'D' ? 1 : -1;
    for (let j = 0; j < 4; j++) {
      lista.push({ id: `p${lado}${j}a`, nombre: `Pata ${j + 1} ${lado === 'D' ? 'der.' : 'izq.'}`, rol: 'pata1' + lado, indice: j, forma: 'hueso', w: 13, L: 52, color: oscurecer(C, 0.1), padre: 'cuerpo', pos: [s * 26, -46 + j * 15], rot: -s * (90 + (1.5 - j) * 24), lim: [-35, 35] });
      lista.push({ id: `p${lado}${j}b`, nombre: `Pata ${j + 1} ${lado === 'D' ? 'der.' : 'izq.'} (punta)`, rol: 'pata2' + lado, indice: j, forma: 'hueso', w: 10, w2: 5, L: 54, color: oscurecer(C, 0.2), padre: `p${lado}${j}a`, pos: [0, 52], rot: s * (j < 2 ? -38 : 38), lim: [-50, 50] });
    }
  }
  lista.push({ id: 'cuerpo', nombre: 'Cuerpo', rol: 'torso', forma: 'arana', w: 92, h: 150, color: C, pos: [0.5, 0.5] });
  return lista;
}

function monstruo() {
  const C = '#5cb85c', D = '#3f8a46';
  const brazo = (s, n) => {
    const x = s === 'D' ? -76 : 76, y = n === 2 ? -54 : -122, r = (s === 'D' ? 1 : -1) * (n === 2 ? 30 : 12);
    const id = (t) => `${t}${n === 2 ? '2' : ''}${s}`;
    const nom = (t) => `${t}${n === 2 ? ' bajo' : ''} ${s === 'D' ? 'der.' : 'izq.'}`;
    return [
      { id: id('brazo'), nombre: nom('Brazo'), rol: (n === 2 ? 'brazo2Sup' : 'brazoSup') + s, forma: 'hueso', w: 34, L: 70, color: n === 2 ? D : C, padre: 'torso', pos: [x, y], rot: r, lim: [-200, 200] },
      { id: id('antebrazo'), nombre: nom('Antebrazo'), rol: (n === 2 ? 'brazo2Inf' : 'brazoInf') + s, forma: 'hueso', w: 30, w2: 24, L: 62, color: n === 2 ? D : C, padre: id('brazo'), pos: [0, 70], lim: [-150, 150] },
      { id: id('garra'), nombre: nom('Garra'), rol: (n === 2 ? 'mano2' : 'mano') + s, forma: 'mano', d: 36, color: '#efe6d2', padre: id('antebrazo'), pos: [0, 62], lim: [-60, 60] },
    ];
  };
  const pierna = (s) => {
    const x = s === 'D' ? -34 : 34;
    return [
      { id: 'muslo' + s, nombre: `Muslo ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaSup' + s, forma: 'hueso', w: 48, L: 60, color: D, padre: 'cadera', pos: [x, 6], lim: [-35, 35] },
      { id: 'pierna' + s, nombre: `Pierna ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'piernaInf' + s, forma: 'hueso', w: 40, L: 54, color: D, padre: 'muslo' + s, pos: [0, 60], lim: [-25, 25] },
      { id: 'pie' + s, nombre: `Pie ${s === 'D' ? 'der.' : 'izq.'}`, rol: 'pie' + s, forma: 'pie', w: 62, h: 28, dir: s === 'D' ? -1 : 1, color: '#2f5a33', padre: 'pierna' + s, pos: [0, 54], lim: [-25, 25] },
    ];
  };
  const cola = [];
  for (let i = 0; i < 4; i++) cola.push({ id: 'cola' + i, nombre: `Cola ${i + 1}`, rol: 'cola', indice: i, forma: 'hueso', w: 34 - i * 7, w2: 28 - i * 7, L: 40, color: D, padre: i ? 'cola' + (i - 1) : 'cadera', pos: i ? [0, 40] : [36, -4], rot: i ? -18 : -55, lim: [-50, 50] });
  return [
    ...cola, ...brazo('I', 2), ...brazo('D', 2), ...pierna('I'), ...pierna('D'),
    { id: 'cadera', nombre: 'Cadera', rol: 'cadera', forma: 'pelvis', w: 104, h: 44, color: D, pos: [0.5, 0.6] },
    { id: 'torso', nombre: 'Torso', rol: 'torso', forma: 'huesoArriba', w: 140, L: 112, color: C, padre: 'cadera', pos: [0, -12], lim: [-25, 25] },
    { id: 'cabeza', nombre: 'Cabeza', rol: 'cabeza', forma: 'cabeza', tipo: 'monstruo', w: 116, h: 104, color: C, padre: 'torso', pos: [0, -118], lim: [-35, 35] },
    ...brazo('I', 1), ...brazo('D', 1),
  ];
}

function tentaculo() {
  const C = '#d0587e', lista = [];
  lista.push({ id: 'base', nombre: 'Base', rol: 'torso', forma: 'pelvis', w: 70, h: 30, color: oscurecer(C, 0.2), pos: [0.5, 0.86] });
  for (let i = 0; i < 10; i++) lista.push({ id: 't' + i, nombre: `Tramo ${i + 1}`, rol: 'segmento', indice: i, forma: 'huesoArriba', w: 44 - i * 3.6, w2: 40 - i * 3.6, L: 34, color: i % 2 ? C : oscurecer(C, 0.1), padre: i ? 't' + (i - 1) : 'base', pos: i ? [0, -34] : [0, -8], lim: [-40, 40] });
  return lista;
}

export const ESQUELETOS = {
  humanoLado: { nombre: 'Humano de perfil', descripcion: 'Para caminar, correr y saltar de lado. Rodillas y codos que se doblan bien.', vista: 'lado', crear: humanoLado },
  humanoFrente: { nombre: 'Humano de frente', descripcion: 'Para hablar, saludar, bailar o marchar mirando a cámara.', vista: 'frente', crear: humanoFrente },
  cuadrupedo: { nombre: 'Perro o gato', descripcion: 'Cuatro patas de tres partes, cuello, cabeza y cola de 5 tramos.', vista: 'lado', crear: cuadrupedo },
  ave: { nombre: 'Ave', descripcion: 'Alas de dos partes, cuello flexible, cola y patas.', vista: 'lado', crear: ave },
  pez: { nombre: 'Pez', descripcion: 'Cuerpo, cola de tres tramos y aletas.', vista: 'lado', crear: pez },
  serpiente: { nombre: 'Serpiente', descripcion: 'Cabeza y 12 segmentos para reptar en onda.', vista: 'lado', crear: serpiente },
  bicho: { nombre: 'Bicho de 8 patas', descripcion: 'Araña o insecto visto desde arriba, con patas de dos partes.', vista: 'arriba', crear: bicho },
  monstruo: { nombre: 'Monstruo', descripcion: 'Cuatro brazos con garras, cuernos y cola. Patas cortas y fuertes.', vista: 'frente', crear: monstruo },
  tentaculo: { nombre: 'Tentáculo', descripcion: 'Cadena de 10 tramos: tentáculo, planta, cuello largo o pelo.', vista: 'lado', crear: tentaculo },
};

// Piezas del esqueleto con ids nuevos (para poder meter varios en la misma marioneta)
export function crearEsqueleto(clave, W, H, nuevoId) {
  const k = Math.min(W, H) / 720;
  const piezas = armar(ESQUELETOS[clave].crear(), k, W, H);
  const mapa = new Map(piezas.map((p) => [p.id, nuevoId()]));
  return piezas.map((p) => ({ ...p, id: mapa.get(p.id), padre: p.padre ? mapa.get(p.padre) : null }));
}

// Hueso nuevo dibujado por el usuario: cápsula de A a B
const COLORES_HUESO = ['#ff8a5b', '#5aa9e6', '#7bd389', '#f7c948', '#c38bf7', '#f78bb5', '#5ad1c8'];
export function huesoNuevo(largoPx, k, n) {
  const w = Math.max(10, Math.min(60 * k, largoPx * 0.26)) / k;
  return FORMAS.hueso({ w, L: largoPx / k, color: COLORES_HUESO[n % COLORES_HUESO.length] }, k);
}

// ---------------------------------------------------------------- movimientos
const sen = (t) => Math.sin(2 * Math.PI * t);
const cos = (t) => Math.cos(2 * Math.PI * t);
const pos = (v) => Math.max(0, v);
const suave = (t) => t * t * (3 - 2 * t);
const tramo = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const L = (rol) => rol.slice(-1); // lado: 'D' o 'I'

const MOV = {};
// Humano de perfil
MOV.caminarLado = { nombre: 'Caminar', para: ['humanoLado'], fotogramas: 16, f(p, t) {
  const fase = p.rol.endsWith('D') ? 0 : 0.5, ph = t + fase;
  switch (p.rol.slice(0, -1)) {
    case 'piernaSup': return { rot: -26 * sen(ph) };
    case 'piernaInf': return { rot: 6 + 58 * pos(cos(ph)) ** 1.4 };
    case 'pie': return { rot: 12 * sen(ph) - 10 * pos(cos(ph)) };
    case 'brazoSup': return { rot: 22 * sen(ph) };
    case 'brazoInf': return { rot: -14 - 14 * pos(-sen(ph)) };
  }
  if (p.rol === 'cadera') return { dy: -5 * cos(2 * t) };
  if (p.rol === 'torso') return { rot: 4 + 1.5 * cos(2 * t) };
  if (p.rol === 'cabeza') return { rot: -2 * cos(2 * t) };
} };
MOV.correrLado = { nombre: 'Correr', para: ['humanoLado'], fotogramas: 12, f(p, t) {
  const fase = p.rol.endsWith('D') ? 0 : 0.5, ph = t + fase;
  switch (p.rol.slice(0, -1)) {
    case 'piernaSup': return { rot: -45 * sen(ph) - 10 };
    case 'piernaInf': return { rot: 20 + 95 * pos(cos(ph)) ** 1.2 };
    case 'pie': return { rot: 20 * sen(ph) };
    case 'brazoSup': return { rot: 45 * sen(ph) };
    case 'brazoInf': return { rot: -85 };
    case 'mano': return { rot: -10 };
  }
  if (p.rol === 'cadera') return { dy: -12 * cos(2 * t) };
  if (p.rol === 'torso') return { rot: 14 };
  if (p.rol === 'cabeza') return { rot: -6 };
} };
MOV.saltarLado = { nombre: 'Saltar', para: ['humanoLado', 'humanoFrente', 'monstruo'], fotogramas: 22, f(p, t) {
  const agache = suave(tramo(t, 0, 0.2)) * (1 - suave(tramo(t, 0.22, 0.32))) + suave(tramo(t, 0.78, 0.88)) * (1 - suave(tramo(t, 0.9, 1)));
  const aire = Math.sin(Math.PI * tramo(t, 0.3, 0.82));
  const lado = this.vista === 'lado';
  const s = p.rol.endsWith('D') ? 1 : -1;
  switch (p.rol.slice(0, -1)) {
    case 'piernaSup': return lado ? { rot: -70 * agache - 35 * aire } : { rot: s * (18 * agache + 8 * aire) };
    case 'piernaInf': return lado ? { rot: 100 * agache + 60 * aire } : { rot: -s * (14 * agache) };
    case 'pie': return lado ? { rot: -25 * agache + 25 * aire } : null;
    case 'brazoSup': case 'brazo2Sup': return lado ? { rot: 40 * agache - 160 * aire } : { rot: s * (30 * agache + 140 * aire) };
    case 'brazoInf': case 'brazo2Inf': return { rot: (lado ? -1 : s) * 20 * agache };
  }
  if (p.rol === 'cadera') return { dy: 45 * agache - 170 * aire };
  if (p.rol === 'torso') return { rot: lado ? 25 * agache : 0 };
  if (p.rol === 'cabeza') return { rot: (lado ? -10 : 0) * agache };
} };
MOV.respirar = { nombre: 'Respirar (quieto)', para: ['humanoLado', 'humanoFrente', 'monstruo'], fotogramas: 32, f(p, t) {
  const s = p.rol.endsWith('D') ? 1 : -1;
  if (p.rol === 'cadera') return { dy: -2 * (0.5 - 0.5 * cos(t)) };
  if (p.rol === 'torso') return { rot: 1.2 * sen(t) };
  if (p.rol === 'cabeza') return { rot: 2.5 * sen(t + 0.15) };
  if (p.rol.startsWith('brazoSup') || p.rol.startsWith('brazo2Sup')) return { rot: s * 3 * sen(t) };
  if (p.rol.startsWith('brazoInf') || p.rol.startsWith('brazo2Inf')) return { rot: -s * 2 * sen(t - 0.1) };
  if (p.rol === 'cola') return { rot: 8 * sen(t - (p.indice || 0) * 0.12) };
} };
MOV.saludar = { nombre: 'Saludar', para: ['humanoLado', 'humanoFrente', 'monstruo'], fotogramas: 28, f(p, t) {
  const subir = suave(Math.min(1, t / 0.22)) * (t > 0.84 ? suave((1 - t) / 0.16) : 1);
  const frente = this.vista !== 'lado';
  if (p.rol === 'brazoSupD') return { rot: (frente ? 150 : -165) * subir };
  if (p.rol === 'brazoInfD') return { rot: subir * (frente ? 25 + 30 * sen(t * 3.5) : -20 - 30 * pos(sen(t * 3.5))) };
  if (p.rol === 'manoD') return { rot: subir * 15 * sen(t * 3.5) };
  if (p.rol === 'cabeza') return { rot: -6 * subir };
  if (p.rol === 'torso') return { rot: (frente ? -3 : 0) * subir };
} };
// Humano de frente / monstruo
MOV.marchar = { nombre: 'Marchar en el sitio', para: ['humanoFrente', 'monstruo'], fotogramas: 16, f(p, t) {
  const der = p.rol.endsWith('D'), ph = der ? t : t + 0.5, s = der ? 1 : -1;
  switch (p.rol.slice(0, -1)) {
    case 'piernaSup': return { dy: -22 * pos(sen(ph)), rot: -s * 4 * pos(sen(ph)) };
    case 'piernaInf': return { rot: s * 6 * pos(sen(ph)) };
    case 'brazoSup': case 'brazo2Sup': return { rot: 10 * sen(t) * (p.rol.includes('2') ? -1 : 1) };
    case 'brazoInf': case 'brazo2Inf': return { rot: -s * (8 + 6 * pos(-sen(ph))) };
  }
  if (p.rol === 'cadera') return { dy: -5 * Math.abs(cos(t)) + 2 };
  if (p.rol === 'torso') return { rot: 1.5 * sen(t) };
  if (p.rol === 'cabeza') return { rot: -2 * sen(t) };
  if (p.rol === 'cola') return { rot: 10 * sen(t - (p.indice || 0) * 0.15) };
} };
MOV.bailar = { nombre: 'Bailar', para: ['humanoFrente', 'monstruo'], fotogramas: 24, f(p, t) {
  const s = p.rol.endsWith('D') ? 1 : -1;
  switch (p.rol.slice(0, -1)) {
    case 'brazoSup': return { rot: s * (100 + 40 * sen(2 * t)) };
    case 'brazoInf': return { rot: s * (40 + 30 * sen(2 * t + 0.25)) };
    case 'brazo2Sup': return { rot: s * (40 + 30 * sen(2 * t + 0.5)) };
    case 'piernaSup': return { rot: s * 8 * pos(s * sen(t)) };
    case 'piernaInf': return { rot: -s * 10 * pos(s * sen(t)) };
  }
  if (p.rol === 'cadera') return { dx: 14 * sen(t), dy: -6 * Math.abs(sen(2 * t)) };
  if (p.rol === 'torso') return { rot: -6 * sen(t) };
  if (p.rol === 'cabeza') return { rot: 10 * sen(2 * t) };
  if (p.rol === 'cola') return { rot: 20 * sen(t - (p.indice || 0) * 0.15) };
} };
MOV.rugir = { nombre: 'Rugir', para: ['monstruo'], fotogramas: 30, f(p, t) {
  const carga = suave(tramo(t, 0, 0.3)), grito = suave(tramo(t, 0.3, 0.42)) * (1 - suave(tramo(t, 0.8, 1)));
  const s = p.rol.endsWith('D') ? 1 : -1, temblor = grito * 3 * sen(t * 12);
  if (p.rol === 'cabeza') return { rot: 12 * carga * (1 - grito) - 14 * grito + temblor };
  if (p.rol === 'torso') return { rot: 6 * carga * (1 - grito) - 6 * grito };
  if (p.rol.startsWith('brazoSup')) return { rot: s * (20 * carga + 90 * grito) };
  if (p.rol.startsWith('brazo2Sup')) return { rot: s * (10 * carga + 60 * grito) };
  if (p.rol.startsWith('brazoInf') || p.rol.startsWith('brazo2Inf')) return { rot: s * (50 * grito) };
  if (p.rol === 'cadera') return { dy: 8 * carga * (1 - grito) };
  if (p.rol === 'cola') return { rot: 25 * grito * sen(t * 3 - (p.indice || 0) * 0.2) };
} };
// Cuadrúpedo
const patas = (fases, amp, rodilla, bote) => function (p, t) {
  const m = p.rol.match(/^(muslo|pierna|pata)(Del|Tra)([DI])$/);
  if (m) {
    const ph = t + fases[m[2] + m[3]], del = m[2] === 'Del';
    if (m[1] === 'muslo') return { rot: -amp * sen(ph) };
    if (m[1] === 'pierna') return { rot: (del ? 1 : -1) * rodilla * pos(cos(ph)) ** 1.4 };
    return { rot: 18 * pos(cos(ph)) - 6 * sen(ph) };
  }
  if (p.rol === 'torso') return { dy: -bote * Math.abs(cos(2 * t)), rot: 1.2 * sen(2 * t) };
  if (p.rol === 'cuello') return { rot: 4 * sen(2 * t) };
  if (p.rol === 'cabeza') return { rot: -3 * sen(2 * t) };
  if (p.rol === 'cola') return { rot: 10 * sen(t * 2 - (p.indice || 0) * 0.18) };
};
MOV.caminarCuad = { nombre: 'Caminar', para: ['cuadrupedo'], fotogramas: 20, f: patas({ TraD: 0, DelD: 0.25, TraI: 0.5, DelI: 0.75 }, 22, 50, 3) };
MOV.trotar = { nombre: 'Trotar', para: ['cuadrupedo'], fotogramas: 12, f: patas({ DelD: 0, TraI: 0, DelI: 0.5, TraD: 0.5 }, 32, 70, 7) };
MOV.galopar = { nombre: 'Galopar', para: ['cuadrupedo'], fotogramas: 10, f: patas({ TraD: 0, TraI: 0.08, DelD: 0.45, DelI: 0.53 }, 40, 85, 12) };
MOV.colaFeliz = { nombre: 'Mover la cola', para: ['cuadrupedo', 'monstruo'], fotogramas: 12, f(p, t) {
  if (p.rol === 'cola') return { rot: 22 * sen(t * 2 - (p.indice || 0) * 0.22) };
  if (p.rol === 'cabeza') return { rot: 4 * sen(t * 2) };
} };
MOV.respirarCuad = { nombre: 'Respirar (quieto)', para: ['cuadrupedo', 'ave'], fotogramas: 32, f(p, t) {
  if (p.rol === 'torso') return { dy: -2 * (0.5 - 0.5 * cos(t)) };
  if (p.rol === 'cuello') return { rot: 2 * sen(t) };
  if (p.rol === 'cabeza') return { rot: 4 * sen(t + 0.1) };
  if (p.rol === 'cola' || p.rol === 'colaAve') return { rot: 6 * sen(t - (p.indice || 0) * 0.15) };
} };
// Ave
MOV.aletear = { nombre: 'Aletear', para: ['ave'], fotogramas: 10, f(p, t) {
  if (p.rol.startsWith('alaSup')) return { rot: -70 * (0.5 + 0.5 * cos(t)) + 20 };
  if (p.rol.startsWith('alaInf')) return { rot: 35 * sen(t - 0.15) };
  if (p.rol === 'torso') return { dy: -10 * sen(t + 0.25) };
  if (p.rol === 'colaAve') return { rot: 8 * sen(t) };
  if (p.rol.startsWith('piernaSup')) return { rot: 35 };
  if (p.rol.startsWith('piernaInf')) return { rot: -50 };
  if (p.rol === 'cabeza') return { rot: -4 * sen(t) };
} };
MOV.planear = { nombre: 'Planear', para: ['ave'], fotogramas: 32, f(p, t) {
  if (p.rol.startsWith('alaSup')) return { rot: -55 + 6 * sen(t) };
  if (p.rol.startsWith('alaInf')) return { rot: 10 * sen(t - 0.1) };
  if (p.rol === 'torso') return { dy: -12 * sen(t), rot: 3 * sen(t) };
  if (p.rol.startsWith('piernaSup')) return { rot: 40 };
  if (p.rol.startsWith('piernaInf')) return { rot: -55 };
} };
MOV.caminarAve = { nombre: 'Caminar y picotear', para: ['ave'], fotogramas: 16, f(p, t) {
  const ph = t + (p.rol.endsWith('D') ? 0 : 0.5);
  if (p.rol.startsWith('piernaSup')) return { rot: -25 * sen(ph) };
  if (p.rol.startsWith('piernaInf')) return { rot: -40 * pos(cos(ph)) };
  if (p.rol === 'cuello') return { rot: 14 * sen(2 * t) * (p.indice ? 1 : 0.6) };
  if (p.rol === 'cabeza') return { rot: -10 * sen(2 * t) };
  if (p.rol === 'torso') return { dy: -3 * Math.abs(cos(t)) };
  if (p.rol === 'colaAve') return { rot: 6 * sen(2 * t) };
} };
// Pez, serpiente, tentáculo, bicho
MOV.nadar = { nombre: 'Nadar', para: ['pez'], fotogramas: 16, f(p, t) {
  if (p.rol === 'cola') return { rot: 22 * sen(t - (p.indice || 0) * 0.16) };
  if (p.rol === 'aletaD' || p.rol === 'aletaI') return { rot: 22 * sen(t + (p.rol === 'aletaD' ? 0 : 0.5)) };
  if (p.rol === 'torso') return { rot: 3 * sen(t + 0.25), dy: 6 * sen(t / 2) };
} };
MOV.reptar = { nombre: 'Reptar en onda', para: ['serpiente'], fotogramas: 24, f(p, t) {
  if (p.rol === 'segmento') return { rot: 24 * sen(t - (p.indice || 0) * 0.09) * Math.min(1, 0.4 + (p.indice || 0) * 0.15) };
  if (p.rol === 'cabeza') return { rot: -6 * sen(t + 0.1), dy: 4 * sen(t) };
} };
MOV.ondear = { nombre: 'Ondear', para: ['tentaculo'], fotogramas: 24, f(p, t) {
  if (p.rol === 'segmento') return { rot: 14 * sen(t - (p.indice || 0) * 0.1) };
} };
MOV.caminarBicho = { nombre: 'Caminar', para: ['bicho'], fotogramas: 10, f(p, t) {
  const m = p.rol.match(/^pata([12])([DI])$/);
  if (!m) return p.rol === 'torso' ? { rot: 2 * sen(t) } : null;
  const s = m[2] === 'D' ? 1 : -1, grupoA = (p.indice % 2 === 0) === (s > 0), ph = t + (grupoA ? 0 : 0.5);
  return m[1] === '1' ? { rot: s * 18 * sen(ph) } : { rot: -s * 14 * pos(cos(ph)) };
} };

export function movimientosPara(clave) {
  return Object.entries(MOV).filter(([, m]) => !clave || m.para.includes(clave));
}

// Crea las claves del movimiento desde el fotograma "desde". Devuelve cuántas piezas se animaron.
export function aplicarMovimiento(M, id, desde = 0, paso = 2) {
  const mov = MOV[id];
  const ctx = { vista: ESQUELETOS[M.esqueleto]?.vista || 'lado' };
  let n = 0;
  for (const p of M.piezas) {
    if (!p.rol) continue;
    let tocada = false;
    for (let k = 0; k <= mov.fotogramas; k += paso) {
      const d = mov.f.call(ctx, p, k / mov.fotogramas);
      if (!d) continue;
      tocada = true;
      const b = p.base;
      ponerClave(p, desde + k, { x: b.x + (d.dx || 0), y: b.y + (d.dy || 0), rot: b.rot + (d.rot || 0), esc: b.esc }, 'lineal');
    }
    if (tocada) n++;
  }
  M.duracion = Math.max(M.duracion, desde + mov.fotogramas);
  return n;
}

// ---------------------------------------------------------------- herramientas automáticas
// Onda a lo largo de la cadena que cuelga de la pieza (colas, pelo, tentáculos)
export function ondaEnCadena(M, id, desde, fotogramas, amplitud = 20, ciclos = 1) {
  const cadena = cadenaDesde(M, id);
  cadena.forEach((p, i) => {
    for (let k = 0; k <= fotogramas; k += 2) {
      const t = k / fotogramas;
      const crece = Math.min(1, 0.45 + i * 0.18);
      ponerClave(p, desde + k, { ...p.base, rot: p.base.rot + amplitud * crece * Math.sin(2 * Math.PI * (t * ciclos) - i * 0.6) }, 'lineal');
    }
  });
  M.duracion = Math.max(M.duracion, desde + fotogramas);
  return cadena.length;
}

// Balanceo secundario: la cadena que cuelga de la pieza se queda atrás cuando su padre se mueve
// (como una cola, una capa o el pelo). Usa la animación que ya existe del padre.
export function balanceoSecundario(M, id, fuerza = 1) {
  const cadena = cadenaDesde(M, id);
  const ancla = cadena[0] && M.piezas.find((p) => p.id === cadena[0].padre);
  if (!ancla) return 0;
  const angulo = [], posx = [], posy = [];
  for (let f = 0; f <= M.duracion; f++) {
    const ms = matrices(M, f, true);
    const m = ms.get(ancla.id);
    angulo.push(Math.atan2(m[1], m[0]) * 180 / Math.PI);
    const q = punto(m, 0, 0); posx.push(q.x); posy.push(q.y);
  }
  const vel = (arr, f) => (f <= 0 ? 0 : arr[Math.min(f, arr.length - 1)] - arr[Math.min(f - 1, arr.length - 1)]);
  cadena.forEach((p, i) => {
    const retraso = 1 + i;
    for (let f = 0; f <= M.duracion; f++) {
      const g = f - retraso;
      const giro = -(vel(angulo, g) * 2.2 + vel(posx, g) * 0.6) * fuerza * (1 - i * 0.08);
      ponerClave(p, f, { ...poseEn(p, f), rot: p.base.rot + Math.max(-45, Math.min(45, giro)) }, 'lineal');
    }
  });
  return cadena.length;
}

// Pareja izquierda/derecha de una pieza (mismo rol cambiando la última letra D↔I y mismo índice)
export function pareja(M, p) {
  if (!p.rol || !/[DI]$/.test(p.rol)) return null;
  const otro = p.rol.slice(0, -1) + (L(p.rol) === 'D' ? 'I' : 'D');
  return M.piezas.find((q) => q.rol === otro && (q.indice ?? null) === (p.indice ?? null)) || null;
}

// Intercambia las poses de izquierda y derecha en el fotograma f (en vista de frente, en espejo)
export function poseEspejo(M, f) {
  const frente = (ESQUELETOS[M.esqueleto]?.vista || 'lado') !== 'lado';
  const hechas = new Set();
  let n = 0;
  for (const p of M.piezas) {
    const q = pareja(M, p);
    if (!q || hechas.has(p.id)) continue;
    hechas.add(p.id); hechas.add(q.id);
    const a = { ...poseEn(p, f) }, b = { ...poseEn(q, f) };
    const da = a.rot - p.base.rot, db = b.rot - q.base.rot;
    ponerClave(p, f, { ...a, rot: p.base.rot + (frente ? -db : db) });
    ponerClave(q, f, { ...b, rot: q.base.rot + (frente ? -da : da) });
    n++;
  }
  // las piezas del centro se reflejan en vista de frente
  if (frente) for (const p of M.piezas) if (!hechas.has(p.id) && p.padre) { const a = { ...poseEn(p, f) }; ponerClave(p, f, { ...a, rot: p.base.rot - (a.rot - p.base.rot) }); }
  return n;
}
