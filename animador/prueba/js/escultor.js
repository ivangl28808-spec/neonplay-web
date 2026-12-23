// © 2026 Iván. Todos los derechos reservados.
// Modo Esculpir: modelado 3D desde cero con pinceles de escultura (como la arcilla digital),
// máscaras, simetría, subdivisión, remallado por vóxeles para fusionar formas, pintura y exportación.

import * as THREE from 'three';
import { mergeVertices } from './vendor/three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from './vendor/three/addons/exporters/GLTFExporter.js';
import * as almacen from './almacen.js';
import { guardarArchivo, compartir, puedeCompartir, vibrar } from './nativo.js';
import { leerAjustes } from './ajustes.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const nuevoId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const emitir = (e) => document.dispatchEvent(new CustomEvent('tuto', { detail: e }));
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX_TRIS = 400000;

// ====================================================================== malla
// pos: Float32Array n*3 · col: color base n*3 (0..1) · mask: n (0 libre, 1 protegido) · idx: Uint32Array m*3
let M = null;
let vfIni, vfLista, vvIni, vvLista; // adyacencias (vértice→caras, vértice→vecinos) en formato compacto

function mallaDesdeGeometria(g, color = [0.8, 0.8, 0.8]) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g = mergeVertices(g, 1e-5);
  const pos = new Float32Array(g.attributes.position.array);
  const n = pos.length / 3;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set(color, i * 3);
  return { pos, col, mask: new Float32Array(n), idx: new Uint32Array(g.index.array) };
}
function unirMallas(lista) {
  let n = 0, m = 0;
  for (const x of lista) { n += x.pos.length / 3; m += x.idx.length; }
  const r = { pos: new Float32Array(n * 3), col: new Float32Array(n * 3), mask: new Float32Array(n), idx: new Uint32Array(m) };
  let ov = 0, oi = 0;
  for (const x of lista) {
    r.pos.set(x.pos, ov * 3); r.col.set(x.col, ov * 3); r.mask.set(x.mask, ov);
    for (let i = 0; i < x.idx.length; i++) r.idx[oi + i] = x.idx[i] + ov;
    ov += x.pos.length / 3; oi += x.idx.length;
  }
  return r;
}

function construirTopologia() {
  const n = M.pos.length / 3, m = M.idx.length / 3, idx = M.idx;
  // vértice → caras
  vfIni = new Uint32Array(n + 1);
  for (let i = 0; i < idx.length; i++) vfIni[idx[i] + 1]++;
  for (let i = 0; i < n; i++) vfIni[i + 1] += vfIni[i];
  vfLista = new Uint32Array(idx.length);
  const llen = vfIni.slice(0, n);
  for (let f = 0; f < m; f++) for (let k = 0; k < 3; k++) { const v = idx[f * 3 + k]; vfLista[llen[v]++] = f; }
  // vértice → vecinos (sin repetir)
  const tmp = new Uint32Array(idx.length * 2), cuenta = new Uint32Array(n + 1);
  for (let f = 0; f < m; f++) for (let k = 0; k < 3; k++) { const a = idx[f * 3 + k]; cuenta[a + 1] += 2; }
  for (let i = 0; i < n; i++) cuenta[i + 1] += cuenta[i];
  const p = cuenta.slice(0, n);
  for (let f = 0; f < m; f++) for (let k = 0; k < 3; k++) {
    const a = idx[f * 3 + k], b = idx[f * 3 + (k + 1) % 3], c = idx[f * 3 + (k + 2) % 3];
    tmp[p[a]++] = b; tmp[p[a]++] = c;
  }
  vvIni = new Uint32Array(n + 1);
  const listas = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const s = new Set(); for (let j = cuenta[i]; j < cuenta[i + 1]; j++) s.add(tmp[j]);
    listas.push(s); total += s.size; vvIni[i + 1] = total;
  }
  vvLista = new Uint32Array(total);
  let o = 0; for (const s of listas) for (const v of s) vvLista[o++] = v;
}

// normales por vértice (suma de normales de caras ponderadas por área); si se pasa una lista, solo esos vértices
let normales = null;
function recalcularNormales(verts = null) {
  const n = M.pos.length / 3, P = M.pos, I = M.idx;
  if (!normales || normales.length !== n * 3) normales = new Float32Array(n * 3);
  const cara = (f, out) => {
    const a = I[f * 3] * 3, b = I[f * 3 + 1] * 3, c = I[f * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
  };
  const t = [0, 0, 0];
  const uno = (v) => {
    let x = 0, y = 0, z = 0;
    for (let j = vfIni[v]; j < vfIni[v + 1]; j++) { cara(vfLista[j], t); x += t[0]; y += t[1]; z += t[2]; }
    const l = Math.hypot(x, y, z) || 1;
    normales[v * 3] = x / l; normales[v * 3 + 1] = y / l; normales[v * 3 + 2] = z / l;
  };
  if (verts) { for (const v of verts) uno(v); } else for (let v = 0; v < n; v++) uno(v);
}

// rejilla espacial para encontrar los vértices dentro del pincel
let rejilla = null;
function construirRejilla(celda) {
  const P = M.pos, n = P.length / 3, inv = 1 / celda, mapa = new Map();
  for (let i = 0; i < n; i++) {
    const k = clave3(Math.floor(P[i * 3] * inv), Math.floor(P[i * 3 + 1] * inv), Math.floor(P[i * 3 + 2] * inv));
    let l = mapa.get(k); if (!l) { l = []; mapa.set(k, l); } l.push(i);
  }
  rejilla = { celda, inv, mapa };
}
const clave3 = (x, y, z) => ((x + 1024) * 2048 + (y + 1024)) * 2048 + (z + 1024);
function cercanos(cx, cy, cz, r, out) {
  out.length = 0;
  const { inv, mapa } = rejilla, P = M.pos, r2 = r * r;
  const x0 = Math.floor((cx - r) * inv), x1 = Math.floor((cx + r) * inv), y0 = Math.floor((cy - r) * inv), y1 = Math.floor((cy + r) * inv), z0 = Math.floor((cz - r) * inv), z1 = Math.floor((cz + r) * inv);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    const l = mapa.get(clave3(x, y, z)); if (!l) continue;
    for (const i of l) { const dx = P[i * 3] - cx, dy = P[i * 3 + 1] - cy, dz = P[i * 3 + 2] - cz; if (dx * dx + dy * dy + dz * dz <= r2) out.push(i); }
  }
  return out;
}

// ====================================================================== formas base
function icoesfera(det = 5) { return new THREE.IcosahedronGeometry(1, det); }
export const FORMAS = {
  esfera: { nombre: 'Esfera', crear: (d = 1) => icoesfera(Math.round(28 * d)) },
  cubo: { nombre: 'Cubo', crear: (d = 1) => { const s = Math.round(24 * d); return new THREE.BoxGeometry(1.5, 1.5, 1.5, s, s, s); } },
  cilindro: { nombre: 'Cilindro', crear: (d = 1) => { const g = new THREE.CylinderGeometry(0.8, 0.8, 2, Math.round(64 * d), Math.round(40 * d), false); return conTapasDensas(g); } },
  capsula: { nombre: 'Cápsula', crear: (d = 1) => new THREE.CapsuleGeometry(0.6, 1.2, Math.round(16 * d), Math.round(48 * d)) },
  toro: { nombre: 'Toro (dona)', crear: (d = 1) => new THREE.TorusGeometry(0.8, 0.35, Math.round(36 * d), Math.round(96 * d)) },
  cono: { nombre: 'Cono', crear: (d = 1) => conTapasDensas(new THREE.ConeGeometry(0.9, 1.8, Math.round(64 * d), Math.round(40 * d), false)) },
  mano: { nombre: 'Mano (bloques)', malla: () => manoBloques([0.8, 0.8, 0.8]), escala: 0.4 },
};
// las tapas del cilindro/cono tienen triángulos largos: como base se remallan; como pieza añadida, al fundirlas
const conTapasDensas = (g) => g;

function cabezaBase() {
  const m = mallaDesdeGeometria(icoesfera(40), [0.86, 0.72, 0.62]);
  const P = m.pos, ss = (a, b, x) => { const t = limitar((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) ** 2) / sx + ((y - cy) ** 2) / sy));
  for (let i = 0; i < P.length; i += 3) {
    let x = P[i] * 0.8, y = P[i + 1] * 1.02, z = P[i + 2] * 0.95;
    const frente = z > 0 ? ss(0, 0.5, z) : 0;
    const t = ss(0.05, -0.95, y);                  // mandíbula: se estrecha hacia abajo
    x *= 1 - 0.34 * t;
    z = z > 0 ? z * (1 - 0.08 * t) + 0.06 * t * frente : z * (1 - 0.3 * t);
    z += 0.16 * g(x, y, 0, -0.12, 0.006, 0.04) * frente;                       // nariz
    z -= 0.06 * (g(x, y, 0.28, 0.12, 0.018, 0.01) + g(x, y, -0.28, 0.12, 0.018, 0.01)) * frente; // cuencas de los ojos
    z += 0.035 * g(x, y, 0, 0.27, 0.12, 0.004) * frente;                     // ceja
    z -= 0.02 * g(x, y, 0, -0.42, 0.02, 0.002) * frente;                     // boca
    x += Math.sign(x) * 0.07 * g(z, y, -0.05, 0.02, 0.012, 0.03) * ss(0.6, 0.75, Math.abs(x)); // orejas
    P[i] = x; P[i + 1] = y; P[i + 2] = z;
  }
  return m;
}
function capsulaEntre(a, b, r, color) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, L), 8, 24);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyQuaternion(q); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return mallaDesdeGeometria(g, color);
}
function esferaEn(c, r, color, esc = [1, 1, 1]) { const g = icoesfera(12); g.scale(r * esc[0], r * esc[1], r * esc[2]); g.translate(...c); return mallaDesdeGeometria(g, color); }
function cuerpoBase() {
  const piel = [0.86, 0.72, 0.62], p = [];
  p.push(esferaEn([0, 1.62, 0], 0.13, piel, [1, 1.15, 1.08]));          // cabeza
  p.push(capsulaEntre([0, 1.42, 0], [0, 1.5, 0], 0.05, piel));           // cuello
  p.push(capsulaEntre([0, 1.05, 0], [0, 1.3, 0], 0.16, piel));           // pecho
  p.push(capsulaEntre([0, 0.9, 0], [0, 1.02, 0], 0.14, piel));           // cadera
  for (const s of [-1, 1]) {
    p.push(capsulaEntre([s * 0.2, 1.36, 0], [s * 0.3, 1.08, 0], 0.045, piel));   // brazo
    p.push(capsulaEntre([s * 0.3, 1.08, 0], [s * 0.36, 0.84, 0.03], 0.038, piel)); // antebrazo
    p.push(esferaEn([s * 0.38, 0.78, 0.04], 0.045, piel, [0.8, 1.2, 0.5]));       // mano
    p.push(capsulaEntre([s * 0.09, 0.86, 0], [s * 0.1, 0.48, 0.01], 0.07, piel));  // muslo
    p.push(capsulaEntre([s * 0.1, 0.48, 0.01], [s * 0.1, 0.1, -0.01], 0.05, piel)); // pierna
    p.push(esferaEn([s * 0.1, 0.04, 0.05], 0.06, piel, [0.8, 0.5, 1.6]));         // pie
  }
  return remallar(unirMallas(p), 110);
}
function cuadrupedoBase() {
  const c = [0.72, 0.58, 0.45], p = [];
  p.push(capsulaEntre([-0.45, 0.75, 0], [0.45, 0.78, 0], 0.26, c));      // cuerpo
  p.push(capsulaEntre([0.55, 0.85, 0], [0.75, 1.1, 0], 0.1, c));          // cuello
  p.push(esferaEn([0.85, 1.15, 0], 0.15, c, [1.3, 0.9, 0.9]));            // cabeza
  p.push(capsulaEntre([0.95, 1.1, 0], [1.08, 1.06, 0], 0.07, c));         // hocico
  for (const s of [-1, 1]) {
    p.push(capsulaEntre([0.78, 1.25, s * 0.08], [0.76, 1.38, s * 0.1], 0.03, c));  // orejas
    for (const x of [-0.4, 0.38]) p.push(capsulaEntre([x, 0.65, s * 0.15], [x, 0.08, s * 0.15], 0.07, c)); // patas
  }
  p.push(capsulaEntre([-0.65, 0.85, 0], [-1.0, 1.05, 0], 0.04, c));      // cola
  return remallar(unirMallas(p), 110);
}
// Mano por bloques: palma, cuatro dedos de tres falanges (de más gruesa a más fina) y el pulgar (mira a +Z)
function manoBloques(color = [0.86, 0.72, 0.62]) {
  const p = [esferaEn([0, 0, 0], 0.42, color, [1, 1.1, 0.34])];                 // palma
  const dedos = [[-0.28, 0.62, 0.075], [-0.095, 0.75, 0.082], [0.095, 0.7, 0.078], [0.27, 0.55, 0.068]]; // x, largo, grosor
  for (const [x, largo, g] of dedos) {
    let a = new THREE.Vector3(x, 0.4, 0), ang = 0;
    for (const [frac, rg] of [[0.43, 1], [0.32, 0.88], [0.25, 0.76]]) {   // falanges con un poco de curva
      ang += 0.12;
      const b = a.clone().add(new THREE.Vector3(0, Math.cos(ang), Math.sin(ang)).multiplyScalar(largo * frac));
      p.push(capsulaEntre(a.toArray(), b.toArray(), g * rg, color)); a = b;
    }
  }
  // pulgar: sale del lado, hacia fuera y algo hacia delante
  p.push(esferaEn([-0.32, -0.12, 0.06], 0.17, color, [0.9, 1.3, 0.75]));       // base del pulgar
  p.push(capsulaEntre([-0.4, -0.05, 0.08], [-0.6, 0.18, 0.16], 0.085, color));
  p.push(capsulaEntre([-0.6, 0.18, 0.16], [-0.72, 0.38, 0.22], 0.075, color));
  return unirMallas(p);
}
// Maniquí de bloques: las masas del cuerpo SIN fundir (cabeza, tórax, pelvis, hombros, pectorales, brazos,
// muslos, gemelos…) con proporciones de 8 cabezas, para ajustarlas antes de fundir y tallar
function maniquiBloques(mujer = false) {
  const c = [0.86, 0.72, 0.62], p = [], k = mujer ? 0.94 : 1;
  const E = (cen, r, esc) => p.push(esferaEn(cen.map((v) => v * k), r * k, c, esc));
  const C = (a, b, r) => p.push(capsulaEntre(a.map((v) => v * k), b.map((v) => v * k), r * k, c));
  const hom = mujer ? 0.18 : 0.205, cad = mujer ? 1.18 : 1;
  E([0, 1.68, 0], 0.11, [0.85, 1.08, 1]);                       // cabeza
  C([0, 1.5, -0.01], [0, 1.58, 0], 0.052);                      // cuello
  E([0, 1.33, 0], 0.165, [mujer ? 0.95 : 1.06, 1.2, 0.75]);     // tórax
  E([0, 1.08, 0.025], 0.12, [mujer ? 0.92 : 1, 1.05, 0.7]);     // abdomen
  E([0, 0.95, 0], 0.15, [1.05 * cad, 0.7, 0.8]);                // pelvis
  for (const s of [-1, 1]) {
    if (mujer) E([s * 0.07, 1.32, 0.1], 0.068, [1, 1, 0.9]);    // pecho
    else E([s * 0.075, 1.37, 0.085], 0.075, [1.1, 0.75, 0.45]); // pectoral
    E([s * hom, 1.47, 0], 0.062, [1, 1.15, 1]);                 // deltoides
    E([s * 0.075 * cad, 0.92, -0.07], 0.085, [1, 1, 0.8]);     // glúteo
    C([s * (hom + 0.01), 1.42, 0], [s * (hom + 0.045), 1.15, -0.01], 0.046);   // brazo
    C([s * (hom + 0.05), 1.13, 0], [s * (hom + 0.075), 0.88, 0.03], 0.038);    // antebrazo
    E([s * (hom + 0.085), 0.8, 0.04], 0.045, [0.6, 1.25, 0.35]);              // mano
    C([s * 0.095 * cad, 0.9, 0], [s * 0.1, 0.52, 0.01], 0.072);                // muslo
    E([s * 0.1, 0.5, 0.03], 0.045, [1, 1, 1]);                                 // rodilla
    C([s * 0.1, 0.47, 0], [s * 0.1, 0.1, -0.02], 0.048);                       // pierna
    E([s * 0.1, 0.37, -0.035], 0.05, [0.9, 1.6, 0.8]);                         // gemelo
    E([s * 0.1, 0.04, 0.05], 0.055, [0.8, 0.45, 1.75]);                        // pie
  }
  return unirMallas(p);
}
export const BASES = {
  esfera: { nombre: 'Esfera', nota: 'El punto de partida clásico para esculpir', crear: () => mallaDesdeGeometria(icoesfera(40)) },
  cubo: { nombre: 'Cubo', nota: 'Para objetos duros y edificios', crear: () => mallaDesdeGeometria(FORMAS.cubo.crear(1.6)) },
  cilindro: { nombre: 'Cilindro', nota: 'Troncos, columnas, extremidades', crear: () => remallar(mallaDesdeGeometria(FORMAS.cilindro.crear(1)), 100) },
  capsula: { nombre: 'Cápsula', nota: 'Cuerpos de criaturas y personajes', crear: () => mallaDesdeGeometria(FORMAS.capsula.crear(1.5)) },
  toro: { nombre: 'Toro', nota: 'Anillos, donas, flotadores', crear: () => mallaDesdeGeometria(FORMAS.toro.crear(1.3)) },
  cabeza: { nombre: 'Cabeza base', nota: 'Proporciones de una cabeza humana', crear: cabezaBase, complejo: true },
  cuerpo: { nombre: 'Cuerpo humano base', nota: 'Maniquí de 8 cabezas fusionado', crear: cuerpoBase, complejo: true },
  cuadrupedo: { nombre: 'Cuadrúpedo base', nota: 'Perro, gato o caballo para esculpir', crear: cuadrupedoBase, complejo: true },
  bloques: { nombre: 'Maniquí de bloques (hombre)', nota: 'Masas del cuerpo sin fundir: ajústalas, funde con Remallar y talla', crear: () => maniquiBloques(false), complejo: true },
  bloquesM: { nombre: 'Maniquí de bloques (mujer)', nota: 'Hombros más estrechos y cadera más ancha', crear: () => maniquiBloques(true), complejo: true },
  mano: { nombre: 'Mano por bloques', nota: 'Palma, dedos de tres falanges y pulgar, para fundir y tallar', crear: () => manoBloques(), complejo: true },
};

// ====================================================================== remallado por vóxeles (fusiona formas)
// Rellena cada pieza cerrada por paridad de rayos en Z, une las piezas, suaviza el volumen y saca la
// superficie con "surface nets". Así las piezas se funden y los triángulos quedan uniformes.
function componentes(m) {
  const n = m.pos.length / 3, padre = new Int32Array(n).map((_, i) => i);
  const raiz = (a) => { while (padre[a] !== a) { padre[a] = padre[padre[a]]; a = padre[a]; } return a; };
  for (let i = 0; i < m.idx.length; i += 3) { const a = raiz(m.idx[i]), b = raiz(m.idx[i + 1]), c = raiz(m.idx[i + 2]); padre[b] = a; padre[raiz(c)] = a; }
  const grupos = new Map();
  for (let f = 0; f < m.idx.length / 3; f++) { const r = raiz(m.idx[f * 3]); let g = grupos.get(r); if (!g) { g = []; grupos.set(r, g); } g.push(f); }
  return [...grupos.values()];
}
export function remallar(m, res = 96) {
  const P = m.pos, n = P.length / 3;
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i * 3 + k]); mx[k] = Math.max(mx[k], P[i * 3 + k]); }
  const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1;
  const h = ext / (res - 6);
  for (let k = 0; k < 3; k++) { mn[k] -= h * 3; mx[k] += h * 3; }
  const nx = Math.ceil((mx[0] - mn[0]) / h) + 1, ny = Math.ceil((mx[1] - mn[1]) / h) + 1, nz = Math.ceil((mx[2] - mn[2]) / h) + 1;
  const occ = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => (k * ny + j) * nx + i;
  for (const caras of componentes(m)) {
    // repartir triángulos por columnas XY
    const cols = new Map();
    for (const f of caras) {
      const a = m.idx[f * 3] * 3, b = m.idx[f * 3 + 1] * 3, c = m.idx[f * 3 + 2] * 3;
      const i0 = Math.floor((Math.min(P[a], P[b], P[c]) - mn[0]) / h), i1 = Math.ceil((Math.max(P[a], P[b], P[c]) - mn[0]) / h);
      const j0 = Math.floor((Math.min(P[a + 1], P[b + 1], P[c + 1]) - mn[1]) / h), j1 = Math.ceil((Math.max(P[a + 1], P[b + 1], P[c + 1]) - mn[1]) / h);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = j * nx + i; let l = cols.get(k); if (!l) { l = []; cols.set(k, l); } l.push(f); }
    }
    const zs = [];
    for (const [k, lista] of cols) {
      const i = k % nx, j = (k - i) / nx, x = mn[0] + i * h + 1e-7, y = mn[1] + j * h + 1.3e-7;
      zs.length = 0;
      for (const f of lista) {
        const a = m.idx[f * 3] * 3, b = m.idx[f * 3 + 1] * 3, c = m.idx[f * 3 + 2] * 3;
        const d = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]);
        if (Math.abs(d) < 1e-14) continue;
        const l1 = ((P[b + 1] - P[c + 1]) * (x - P[c]) + (P[c] - P[b]) * (y - P[c + 1])) / d;
        const l2 = ((P[c + 1] - P[a + 1]) * (x - P[c]) + (P[a] - P[c]) * (y - P[c + 1])) / d;
        const l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        zs.push(l1 * P[a + 2] + l2 * P[b + 2] + l3 * P[c + 2]);
      }
      if (zs.length < 2) continue;
      zs.sort((p, q) => p - q);
      for (let t = 0; t + 1 < zs.length; t += 2) {
        const k0 = Math.ceil((zs[t] - mn[2]) / h), k1 = Math.floor((zs[t + 1] - mn[2]) / h);
        for (let kk = Math.max(0, k0); kk <= Math.min(nz - 1, k1); kk++) occ[id(i, j, kk)] = 1;
      }
    }
  }
  // suavizar el volumen (caja 3×3×3, dos pasadas)
  let d = occ;
  for (let pasada = 0; pasada < 2; pasada++) {
    const o = new Float32Array(d.length);
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      let s = 0; for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += d[id(i + a, j + b, k + c)];
      o[id(i, j, k)] = s / 27;
    }
    d = o;
  }
  // surface nets
  const iso = 0.5, vid = new Int32Array(nx * ny * nz).fill(-1), pos = [];
  const esquinas = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const aristas = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let dentro = 0;
    for (let e = 0; e < 8; e++) { v[e] = d[id(i + esquinas[e][0], j + esquinas[e][1], k + esquinas[e][2])]; if (v[e] > iso) dentro++; }
    if (dentro === 0 || dentro === 8) continue;
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (const [a, b] of aristas) {
      if ((v[a] > iso) === (v[b] > iso)) continue;
      const t = (iso - v[a]) / (v[b] - v[a]);
      sx += esquinas[a][0] + t * (esquinas[b][0] - esquinas[a][0]);
      sy += esquinas[a][1] + t * (esquinas[b][1] - esquinas[a][1]);
      sz += esquinas[a][2] + t * (esquinas[b][2] - esquinas[a][2]);
      c++;
    }
    vid[id(i, j, k)] = pos.length / 3;
    pos.push(mn[0] + (i + sx / c) * h, mn[1] + (j + sy / c) * h, mn[2] + (k + sz / c) * h);
  }
  const tris = [];
  const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; if (flip) tris.push(a, c, b, a, e, c); else tris.push(a, b, c, a, c, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s0 = d[id(i, j, k)] > iso;
    if (s0 !== (d[id(i + 1, j, k)] > iso)) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], s0);
    if (s0 !== (d[id(i, j + 1, k)] > iso)) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], s0);
    if (s0 !== (d[id(i, j, k + 1)] > iso)) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], s0);
  }
  if (!tris.length) return m; // nada que remallar (pieza abierta o demasiado fina)
  const r = { pos: new Float32Array(pos), col: new Float32Array(pos.length), mask: new Float32Array(pos.length / 3), idx: new Uint32Array(tris) };
  // que las normales miren hacia fuera (volumen con signo positivo)
  let vol = 0;
  for (let f = 0; f < r.idx.length; f += 3) {
    const a = r.idx[f] * 3, b = r.idx[f + 1] * 3, c = r.idx[f + 2] * 3, Q = r.pos;
    vol += Q[a] * (Q[b + 1] * Q[c + 2] - Q[b + 2] * Q[c + 1]) - Q[a + 1] * (Q[b] * Q[c + 2] - Q[b + 2] * Q[c]) + Q[a + 2] * (Q[b] * Q[c + 1] - Q[b + 1] * Q[c]);
  }
  if (vol < 0) for (let f = 0; f < r.idx.length; f += 3) { const t = r.idx[f + 1]; r.idx[f + 1] = r.idx[f + 2]; r.idx[f + 2] = t; }
  // colores: del vértice original más cercano
  const viejo = M; M = m; construirRejilla(h * 3); const lista = [];
  for (let i = 0; i < r.pos.length / 3; i++) {
    const x = r.pos[i * 3], y = r.pos[i * 3 + 1], z = r.pos[i * 3 + 2];
    let mejor = -1, dm = Infinity;
    for (const o of cercanos(x, y, z, h * 3, lista)) { const dd = (m.pos[o * 3] - x) ** 2 + (m.pos[o * 3 + 1] - y) ** 2 + (m.pos[o * 3 + 2] - z) ** 2; if (dd < dm) { dm = dd; mejor = o; } }
    if (mejor < 0) r.col.set([0.8, 0.8, 0.8], i * 3); else r.col.set(m.col.subarray(mejor * 3, mejor * 3 + 3), i * 3);
  }
  M = r; construirTopologia(); taubin(6); M = viejo;
  return r;
}

// suavizado de toda la malla (opcionalmente respetando la máscara)
function relajar(pasadas = 1, fuerza = 0.5, conMascara = false) {
  const P = M.pos, n = P.length / 3;
  for (let p = 0; p < pasadas; p++) {
    const o = P.slice();
    for (let i = 0; i < n; i++) {
      const a = vvIni[i], b = vvIni[i + 1]; if (b === a) continue;
      let x = 0, y = 0, z = 0;
      for (let j = a; j < b; j++) { const v = vvLista[j] * 3; x += o[v]; y += o[v + 1]; z += o[v + 2]; }
      const k = (b - a), w = fuerza * (conMascara ? 1 - M.mask[i] : 1);
      P[i * 3] += (x / k - o[i * 3]) * w; P[i * 3 + 1] += (y / k - o[i * 3 + 1]) * w; P[i * 3 + 2] += (z / k - o[i * 3 + 2]) * w;
    }
  }
}

// suavizado Taubin: alterna encoger y expandir para quitar escalones sin que la malla adelgace
function taubin(pasadas = 4) { for (let i = 0; i < pasadas; i++) { relajar(1, 0.5); relajar(1, -0.53); } }

// subdivisión Loop: 4 triángulos por cada uno, suavizando la forma
function subdividir() {
  const P = M.pos, I = M.idx, n = P.length / 3, m = I.length / 3;
  const aristas = new Map(), lista = [];
  const arista = (a, b, opuesto) => {
    const k = a < b ? a * n + b : b * n + a;
    let e = aristas.get(k);
    if (!e) { e = { a, b, o: [opuesto], i: n + lista.length }; aristas.set(k, e); lista.push(e); } else e.o.push(opuesto);
    return e.i;
  };
  const nuevosIdx = new Uint32Array(m * 12);
  for (let f = 0; f < m; f++) {
    const a = I[f * 3], b = I[f * 3 + 1], c = I[f * 3 + 2];
    const ab = arista(a, b, c), bc = arista(b, c, a), ca = arista(c, a, b);
    nuevosIdx.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], f * 12);
  }
  const N = n + lista.length;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), mask = new Float32Array(N);
  // vértices viejos
  for (let i = 0; i < n; i++) {
    const a = vvIni[i], b = vvIni[i + 1], k = b - a;
    const beta = k > 3 ? 3 / (8 * k) : 3 / 16;
    let x = 0, y = 0, z = 0;
    for (let j = a; j < b; j++) { const v = vvLista[j] * 3; x += P[v]; y += P[v + 1]; z += P[v + 2]; }
    const w = 1 - k * beta;
    pos[i * 3] = P[i * 3] * w + x * beta; pos[i * 3 + 1] = P[i * 3 + 1] * w + y * beta; pos[i * 3 + 2] = P[i * 3 + 2] * w + z * beta;
    col.set(M.col.subarray(i * 3, i * 3 + 3), i * 3); mask[i] = M.mask[i];
  }
  for (const e of lista) {
    const A = e.a * 3, B = e.b * 3;
    for (let k = 0; k < 3; k++) {
      if (e.o.length === 2) pos[e.i * 3 + k] = 0.375 * (P[A + k] + P[B + k]) + 0.125 * (P[e.o[0] * 3 + k] + P[e.o[1] * 3 + k]);
      else pos[e.i * 3 + k] = 0.5 * (P[A + k] + P[B + k]);
      col[e.i * 3 + k] = 0.5 * (M.col[A + k] + M.col[B + k]);
    }
    mask[e.i] = 0.5 * (M.mask[e.a] + M.mask[e.b]);
  }
  M = { pos, col, mask, idx: nuevosIdx };
}

// ====================================================================== escena
let iniciado = false, renderer, escena, camara, malla, mallaAlambre, ui = null, P = null, nuevas = new Map();
const orb = { theta: 0.6, phi: 1.25, dist: 4.2, objetivo: new THREE.Vector3() };
let material = 'arcilla', planos = false, alambre = false, pedido = 0;

function texturaMatcap(base, brillo = 0.6, borde = 0.25) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(100, 90, 8, 128, 128, 128);
  const col = new THREE.Color(base);
  const tono = (k) => `rgb(${Math.round(limitar(col.r * k, 0, 1) * 255)},${Math.round(limitar(col.g * k, 0, 1) * 255)},${Math.round(limitar(col.b * k, 0, 1) * 255)})`;
  g.addColorStop(0, tono(1.2 + brillo * 0.5)); g.addColorStop(0.12 + brillo * 0.12, tono(1.15)); g.addColorStop(0.55, tono(1)); g.addColorStop(0.88, tono(0.6)); g.addColorStop(1, tono(borde));
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const MATERIALES = {
  arcilla: { nombre: 'Arcilla', crear: () => new THREE.MeshMatcapMaterial({ matcap: texturaMatcap('#c98b6a', 0.3, 0.3) }) },
  ceramica: { nombre: 'Cerámica', crear: () => new THREE.MeshMatcapMaterial({ matcap: texturaMatcap('#e8e8ec', 0.9, 0.35) }) },
  piel: { nombre: 'Piel', crear: () => new THREE.MeshMatcapMaterial({ matcap: texturaMatcap('#f0b9a0', 0.5, 0.4) }) },
  verde: { nombre: 'Plastilina verde', crear: () => new THREE.MeshMatcapMaterial({ matcap: texturaMatcap('#7fc28a', 0.4, 0.3) }) },
  pintura: { nombre: 'Colores pintados', crear: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0 }) },
};

function iniciarEscena() {
  const lienzo = $('#eLienzo');
  renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  escena = new THREE.Scene();
  camara = new THREE.PerspectiveCamera(40, 1, 0.01, 200);
  escena.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.4));
  const luz = new THREE.DirectionalLight(0xffffff, 1.6); luz.position.set(2, 4, 3); camara.add(luz); escena.add(camara);
  const suelo = new THREE.GridHelper(10, 20, 0x556070, 0x333a48); suelo.position.y = -1.3; suelo.material.transparent = true; suelo.material.opacity = 0.35; escena.add(suelo);
  addEventListener('resize', () => { if (esculpirAbierto()) redimensionar(); });
}
function redimensionar() {
  const z = $('#eZona'), w = z.clientWidth, h = z.clientHeight;
  renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix(); render();
}
function colocarCamara() {
  const s = Math.sin(orb.phi);
  camara.position.set(orb.objetivo.x + orb.dist * s * Math.sin(orb.theta), orb.objetivo.y + orb.dist * Math.cos(orb.phi), orb.objetivo.z + orb.dist * s * Math.cos(orb.theta));
  camara.lookAt(orb.objetivo);
}
function render() { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; colocarCamara(); renderer.render(escena, camara); }); }

function ponerMallaEnEscena() {
  if (malla) { escena.remove(malla); malla.geometry.dispose(); }
  if (mallaAlambre) { escena.remove(mallaAlambre); mallaAlambre = null; }
  construirTopologia();
  recalcularNormales();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(M.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normales, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(M.col.length), 3));
  g.setIndex(new THREE.BufferAttribute(M.idx, 1));
  g.computeBoundingSphere();
  malla = new THREE.Mesh(g, MATERIALES[material].crear());
  aplicarMaterial();
  escena.add(malla);
  actualizarColores();
  if (alambre) ponerAlambre(true);
  actualizarInfo();
  render();
}
function aplicarMaterial() {
  const viejo = malla.material;
  malla.material = MATERIALES[material].crear();
  malla.material.vertexColors = true;
  malla.material.flatShading = planos;
  viejo?.dispose?.();
  render();
}
// color mostrado = color base (o blanco con matcap) oscurecido donde hay máscara
function actualizarColores(verts = null) {
  const c = malla.geometry.attributes.color.array, pintar = material === 'pintura';
  const uno = (i) => { const k = 1 - 0.6 * M.mask[i]; for (let j = 0; j < 3; j++) c[i * 3 + j] = (pintar ? M.col[i * 3 + j] : 1) * k; };
  if (verts) for (const i of verts) uno(i); else for (let i = 0; i < M.mask.length; i++) uno(i);
  malla.geometry.attributes.color.needsUpdate = true;
}
function ponerAlambre(si) {
  alambre = si;
  if (mallaAlambre) { escena.remove(mallaAlambre); mallaAlambre = null; }
  if (si) {
    mallaAlambre = new THREE.Mesh(malla.geometry, new THREE.MeshBasicMaterial({ color: 0x000000, wireframe: true, transparent: true, opacity: 0.18, depthWrite: false }));
    escena.add(mallaAlambre);
  }
  render();
}
function encuadrar() {
  malla.geometry.computeBoundingSphere();
  const bs = malla.geometry.boundingSphere;
  // en pantalla vertical manda el ángulo horizontal (más estrecho)
  const v = (camara.fov * Math.PI) / 360, hz = Math.atan(Math.tan(v) * camara.aspect);
  orb.objetivo.copy(bs.center); orb.dist = (bs.radius / Math.sin(Math.min(v, hz))) * 1.12;
  render();
}
function actualizarInfo() {
  const t = M.idx.length / 3;
  $('#eInfo').textContent = `${t.toLocaleString('es')} triángulos`;
}

// ====================================================================== pinceles
export const PINCELES = {
  dibujar: { nombre: 'Dibujar', icono: 'pincel', nota: 'Levanta la superficie (con «Restar» la hunde)' },
  arcilla: { nombre: 'Arcilla', icono: 'capas', nota: 'Añade material en capas planas, como pegar arcilla' },
  inflar: { nombre: 'Inflar', icono: 'onda', nota: 'Hincha hacia fuera cada punto (mejillas, músculos)' },
  aplanar: { nombre: 'Aplanar', icono: 'linea', nota: 'Allana como una espátula' },
  plano: { nombre: 'Plano duro', icono: 'cubo', nota: 'Corta a un plano fijo con arista marcada: anatomía por planos, estilo facetado (con «Restar» rellena hasta el plano)' },
  suavizar: { nombre: 'Suavizar', icono: 'gota', nota: 'Quita bultos y relaja la superficie' },
  pellizcar: { nombre: 'Pellizcar', icono: 'unir', nota: 'Junta la superficie para crear bordes afilados' },
  agarrar: { nombre: 'Agarrar', icono: 'mano', nota: 'Estira y mueve una zona entera (narices, orejas)' },
  cincel: { nombre: 'Cincel', icono: 'editar', nota: 'Surcos finos: arrugas, cortes, pliegues' },
  capa: { nombre: 'Capa', icono: 'cuadricula', nota: 'Sube la superficie hasta una altura fija (escamas, placas)' },
  mascara: { nombre: 'Máscara', icono: 'candado', nota: 'Protege zonas: lo enmascarado no se deforma' },
  pintar: { nombre: 'Pintar', icono: 'paleta', nota: 'Pinta color en la malla (material «Colores pintados»)' },
};
let pincel = 'dibujar', radioPx = 46, fuerza = 0.5, restar = false, simetria = { x: true, y: false, z: false }, colorPintura = [0.85, 0.35, 0.3];
const ray = new THREE.Raycaster();

function golpe(sx, sy) {
  const r = $('#eLienzo').getBoundingClientRect();
  const v = new THREE.Vector2(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
  colocarCamara(); camara.updateMatrixWorld();
  ray.setFromCamera(v, camara);
  const h = ray.intersectObject(malla, false)[0];
  return h || null;
}
function radioMundo(punto) {
  const d = camara.position.distanceTo(punto);
  const alto = $('#eLienzo').getBoundingClientRect().height;
  return (radioPx * 2 * d * Math.tan((camara.fov * Math.PI) / 360)) / alto;
}
const caida = (t) => { const x = 1 - t; return x * x * (3 - 2 * x); }; // 1 en el centro, 0 en el borde

let trazo = null;
const tmpLista = [];
function empezarTrazo(h, sx, sy) {
  apuntar('vert');
  const r = radioMundo(h.point);
  construirRejilla(Math.max(r, malla.geometry.boundingSphere.radius / 300));
  trazo = { r, ultimo: h.point.clone(), sx, sy, tocados: new Set(), capaBase: pincel === 'capa' ? new Float32Array(M.pos) : null, alturaCapa: r * 0.25 };
  if (pincel === 'agarrar') {
    trazo.agarres = puntosSimetricos(h.point, h.face.normal).map(({ p, s }) => {
      const lista = cercanos(p.x, p.y, p.z, r, []);
      return { s, lista, pesos: lista.map((i) => caida(Math.hypot(M.pos[i * 3] - p.x, M.pos[i * 3 + 1] - p.y, M.pos[i * 3 + 2] - p.z) / r) * (1 - M.mask[i])), orig: lista.map((i) => [M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]]) };
    });
    trazo.plano = new THREE.Plane().setFromNormalAndCoplanarPoint(camara.getWorldDirection(new THREE.Vector3()).negate(), h.point);
    trazo.inicio = h.point.clone();
    return;
  }
  toque(h.point, h.face.normal);
  terminarDab();
}
// el punto del pincel y sus copias en espejo (s = signo de cada eje, para que «Agarrar» mueva en espejo)
function puntosSimetricos(p, nrm) {
  const r = [{ p: p.clone(), n: nrm.clone(), s: [1, 1, 1] }];
  for (const [eje, k] of [['x', 0], ['y', 1], ['z', 2]]) {
    if (!simetria[eje]) continue;
    for (const q of r.slice()) { const p2 = q.p.clone(), n2 = q.n.clone(), s2 = [...q.s]; p2.setComponent(k, -p2.getComponent(k)); n2.setComponent(k, -n2.getComponent(k)); s2[k] = -s2[k]; r.push({ p: p2, n: n2, s: s2 }); }
  }
  return r;
}
function moverTrazo(sx, sy) {
  if (!trazo) return;
  if (pincel === 'agarrar') {
    const r = $('#eLienzo').getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1), camara);
    const q = new THREE.Vector3();
    if (!ray.ray.intersectPlane(trazo.plano, q)) return;
    const delta = q.sub(trazo.inicio);
    trazo.agarres.forEach((g) => {
      const d = delta.clone().multiply(new THREE.Vector3(...g.s)); // la copia espejada se mueve en espejo
      g.lista.forEach((i, k) => { const w = g.pesos[k] * fuerza * 1.6; M.pos[i * 3] = g.orig[k][0] + d.x * w; M.pos[i * 3 + 1] = g.orig[k][1] + d.y * w; M.pos[i * 3 + 2] = g.orig[k][2] + d.z * w; trazo.tocados.add(i); });
    });
    terminarDab();
    return;
  }
  const h = golpe(sx, sy);
  if (!h) return;
  // toques espaciados a lo largo del recorrido
  const dist = h.point.distanceTo(trazo.ultimo), paso = trazo.r * 0.22;
  if (dist < paso) return;
  const pasos = Math.min(12, Math.floor(dist / paso));
  for (let k = 1; k <= pasos; k++) {
    const p = trazo.ultimo.clone().lerp(h.point, k / pasos);
    toque(p, h.face.normal);
  }
  trazo.ultimo.copy(h.point);
  terminarDab();
}
function toque(punto, nrmCara) {
  const r = trazo.r, P = M.pos, s = fuerza * (restar ? -1 : 1);
  for (const [si, { p, n }] of puntosSimetricos(punto, nrmCara).entries()) {
    const lista = cercanos(p.x, p.y, p.z, r, tmpLista);
    if (!lista.length) continue;
    // normal y centro del área
    let ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, sw = 0;
    const pesos = new Float32Array(lista.length);
    lista.forEach((i, k) => {
      const d = Math.hypot(P[i * 3] - p.x, P[i * 3 + 1] - p.y, P[i * 3 + 2] - p.z) / r;
      const w = caida(d) * (pincel === 'mascara' ? 1 : 1 - M.mask[i]);
      pesos[k] = w;
      ax += normales[i * 3] * w; ay += normales[i * 3 + 1] * w; az += normales[i * 3 + 2] * w;
      cx += P[i * 3] * w; cy += P[i * 3 + 1] * w; cz += P[i * 3 + 2] * w; sw += w;
    });
    if (sw < 1e-6) continue;
    const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al; cx /= sw; cy /= sw; cz /= sw;
    if (pincel === 'plano') { // el plano se fija en el primer toque del trazo (uno por cada copia en espejo)
      trazo.planos ||= [];
      if (!trazo.planos[si]) trazo.planos[si] = [cx, cy, cz, ax, ay, az];
      [cx, cy, cz, ax, ay, az] = trazo.planos[si];
    }
    const k0 = r * 0.06;
    lista.forEach((i, k) => {
      const w = pesos[k]; if (w <= 0) return;
      const o = i * 3;
      switch (pincel) {
        case 'dibujar': P[o] += ax * k0 * s * w; P[o + 1] += ay * k0 * s * w; P[o + 2] += az * k0 * s * w; break;
        case 'inflar': P[o] += normales[o] * k0 * s * w; P[o + 1] += normales[o + 1] * k0 * s * w; P[o + 2] += normales[o + 2] * k0 * s * w; break;
        case 'arcilla': {
          const h0 = r * 0.12 * (restar ? -1 : 1);
          const dd = (P[o] - (cx + ax * h0)) * ax + (P[o + 1] - (cy + ay * h0)) * ay + (P[o + 2] - (cz + az * h0)) * az;
          if (restar ? dd > 0 : dd < 0) { const m = dd * w * fuerza * 0.5; P[o] -= ax * m; P[o + 1] -= ay * m; P[o + 2] -= az * m; }
          break;
        }
        case 'plano': { // lo que sobresale del plano se corta (con «Restar», lo hundido se rellena); borde duro
          const dd = (P[o] - cx) * ax + (P[o + 1] - cy) * ay + (P[o + 2] - cz) * az;
          if (restar ? dd < 0 : dd > 0) { const m = dd * Math.min(1, w * 3) * Math.min(1, fuerza * 2); P[o] -= ax * m; P[o + 1] -= ay * m; P[o + 2] -= az * m; }
          break;
        }
        case 'aplanar': { const dd = (P[o] - cx) * ax + (P[o + 1] - cy) * ay + (P[o + 2] - cz) * az; const m = dd * w * fuerza * 0.5; P[o] -= ax * m; P[o + 1] -= ay * m; P[o + 2] -= az * m; break; }
        case 'suavizar': {
          const a = vvIni[i], b = vvIni[i + 1]; if (b === a) break;
          let x = 0, y = 0, z = 0; for (let j = a; j < b; j++) { const v = vvLista[j] * 3; x += P[v]; y += P[v + 1]; z += P[v + 2]; }
          const n2 = b - a, m = w * Math.min(1, fuerza * 1.2);
          P[o] += (x / n2 - P[o]) * m; P[o + 1] += (y / n2 - P[o + 1]) * m; P[o + 2] += (z / n2 - P[o + 2]) * m;
          break;
        }
        case 'pellizcar': { const m = w * fuerza * 0.12 * (restar ? -1 : 1); P[o] += (p.x - P[o]) * m; P[o + 1] += (p.y - P[o + 1]) * m; P[o + 2] += (p.z - P[o + 2]) * m; break; }
        case 'cincel': {
          const m = w * fuerza * 0.12, hund = k0 * 0.8 * (restar ? 1 : -1) * w * fuerza * 2;
          P[o] += (p.x - P[o]) * m + ax * hund; P[o + 1] += (p.y - P[o + 1]) * m + ay * hund; P[o + 2] += (p.z - P[o + 2]) * m + az * hund;
          break;
        }
        case 'capa': {
          const B = trazo.capaBase, objetivo = trazo.alturaCapa * (restar ? -1 : 1) * w;
          const actual = (P[o] - B[o]) * ax + (P[o + 1] - B[o + 1]) * ay + (P[o + 2] - B[o + 2]) * az;
          const m = (objetivo - actual) * fuerza * 0.5;
          if (restar ? m < 0 : m > 0) { P[o] += ax * m; P[o + 1] += ay * m; P[o + 2] += az * m; }
          break;
        }
        case 'mascara': M.mask[i] = limitar(M.mask[i] + (restar ? -1 : 1) * w * fuerza, 0, 1); break;
        case 'pintar': for (let j = 0; j < 3; j++) M.col[o + j] += (colorPintura[j] - M.col[o + j]) * Math.min(1, w * fuerza * 1.5); break;
      }
      trazo.tocados.add(i);
    });
  }
}
function terminarDab() {
  const t = trazo.tocados;
  if (pincel === 'mascara' || pincel === 'pintar') { actualizarColores(t); render(); return; }
  // normales de los tocados y sus vecinos
  const vecinos = new Set(t);
  for (const i of t) for (let j = vvIni[i]; j < vvIni[i + 1]; j++) vecinos.add(vvLista[j]);
  recalcularNormales(vecinos);
  malla.geometry.attributes.position.needsUpdate = true;
  malla.geometry.attributes.normal.needsUpdate = true;
  render();
}
function terminarTrazo() {
  if (!trazo) return;
  malla.geometry.computeBoundingSphere();
  trazo = null;
  programarGuardado();
  emitir('esculpir:' + pincel);
}

// ====================================================================== deshacer
let pilaD = [], pilaR = [];
function foto(tipo) { return { tipo, pos: M.pos.slice(), col: M.col.slice(), mask: M.mask.slice(), idx: tipo === 'topo' ? M.idx.slice() : null }; }
function apuntar(tipo) { pilaD.push(foto(tipo)); if (pilaD.length > 20) pilaD.shift(); pilaR = []; botones(); }
function restaurar(e) {
  if (e.tipo === 'topo') { M = { pos: e.pos, col: e.col, mask: e.mask, idx: e.idx }; ponerMallaEnEscena(); }
  else { M.pos.set(e.pos); M.col.set(e.col); M.mask.set(e.mask); recalcularNormales(); malla.geometry.attributes.position.needsUpdate = true; malla.geometry.attributes.normal.needsUpdate = true; actualizarColores(); malla.geometry.computeBoundingSphere(); render(); }
  programarGuardado();
}
function deshacer() { const e = pilaD.pop(); if (!e) return; pilaR.push(foto(e.tipo)); restaurar(e); botones(); vibrar(); avisar('Deshecho', 700); }
function rehacer() { const e = pilaR.pop(); if (!e) return; pilaD.push(foto(e.tipo)); restaurar(e); botones(); vibrar(); avisar('Rehecho', 700); }
function botones() { $('#eDeshacer').disabled = !pilaD.length; $('#eRehacer').disabled = !pilaR.length; }

// ====================================================================== operaciones de malla
function operacion(nombre, fn, aviso) {
  $('#cargando').hidden = false;
  setTimeout(() => {
    try {
      apuntar('topo');
      fn();
      ponerMallaEnEscena();
      programarGuardado();
      if (aviso) avisar(aviso(), 3000);
      emitir('esculpir:' + nombre);
    } catch (e) { console.error(e); pilaD.pop(); avisar('No se pudo: ' + e.message, 4000); }
    finally { $('#cargando').hidden = true; }
  }, 30);
}
function hacerSubdividir() {
  if (M.idx.length / 3 * 4 > MAX_TRIS) { avisar(`Quedaría con más de ${MAX_TRIS.toLocaleString('es')} triángulos: el teléfono iría lento. Usa Remallar con detalle bajo o medio.`, 4500); return; }
  operacion('subdividir', () => { construirTopologia(); subdividir(); }, () => `Subdividido: ${(M.idx.length / 3).toLocaleString('es')} triángulos. Ya puedes esculpir detalles más finos.`);
}
// Facetar: el simplificador (meshoptimizer) quita triángulos donde la superficie es lisa y conserva las aristas
async function hacerFacetar(objetivo) {
  const tris = M.idx.length / 3;
  if (tris <= objetivo * 1.1) { avisar(`Ya tiene ${tris.toLocaleString('es')} triángulos: elige un facetado más fuerte.`, 3500); return; }
  const { MeshoptSimplifier } = await import('./vendor/three/addons/libs/meshopt_simplifier.module.js');
  await MeshoptSimplifier.ready;
  operacion('facetar', () => {
    const [nuevo] = MeshoptSimplifier.simplify(M.idx, M.pos, 3, objetivo * 3, 1, []);
    const mapa = new Int32Array(M.pos.length / 3).fill(-1);
    let n = 0; for (const i of nuevo) if (mapa[i] < 0) mapa[i] = n++;
    const r = { pos: new Float32Array(n * 3), col: new Float32Array(n * 3), mask: new Float32Array(n), idx: new Uint32Array(nuevo.length) };
    for (let i = 0; i < mapa.length; i++) { const j = mapa[i]; if (j < 0) continue; for (let k = 0; k < 3; k++) { r.pos[j * 3 + k] = M.pos[i * 3 + k]; r.col[j * 3 + k] = M.col[i * 3 + k]; } r.mask[j] = M.mask[i]; }
    for (let k = 0; k < nuevo.length; k++) r.idx[k] = mapa[nuevo[k]];
    M = r; planos = true;
  }, () => `Facetado: ${(M.idx.length / 3).toLocaleString('es')} triángulos con caras planas.`);
}
function hacerRemallar(res) {
  operacion('remallar', () => { M = remallar(M, res); }, () => `Remallado: las piezas se fundieron y los triángulos quedaron uniformes (${(M.idx.length / 3).toLocaleString('es')}).`);
}

// ---- añadir forma: se coloca con el dedo y se funde con «Remallar»
// colocando: { verts, base, esp: { verts, base } | null, centro, centroBase, escala, giro }
// «esp» es la copia en espejo (simetría X): recibe la misma transformación reflejada
let colocando = null, eligiendoPieza = false;
const rangoVerts = (a, b) => Uint32Array.from({ length: b - a }, (_, k) => a + k);
function posicionesDe(verts) { const b = new Float32Array(verts.length * 3); verts.forEach((i, k) => { b[k * 3] = M.pos[i * 3]; b[k * 3 + 1] = M.pos[i * 3 + 1]; b[k * 3 + 2] = M.pos[i * 3 + 2]; }); return b; }
function empezarColocar(verts, centro, esp) {
  colocando = { verts, base: posicionesDe(verts), esp: esp?.length ? { verts: esp, base: posicionesDe(esp) } : null, centro: centro.clone(), centroBase: centro.clone(), escala: 1, giro: 0 };
  $('#eBarraForma').hidden = false;
}
// copia reflejada en X (con los triángulos al revés para que su cara de fuera siga hacia fuera)
function espejoDe(m) {
  const r = { pos: m.pos.slice(), col: m.col.slice(), mask: m.mask.slice(), idx: m.idx.slice() };
  for (let i = 0; i < r.pos.length; i += 3) r.pos[i] = -r.pos[i];
  for (let t = 0; t < r.idx.length; t += 3) { const a = r.idx[t + 1]; r.idx[t + 1] = r.idx[t + 2]; r.idx[t + 2] = a; }
  return r;
}
function anadirForma(clave) {
  cerrarHoja();
  apuntar('topo');
  const bs = malla.geometry.boundingSphere;
  const f = FORMAS[clave];
  const nueva = f.malla ? f.malla() : mallaDesdeGeometria(f.crear(0.7), [0.8, 0.8, 0.8]);
  const escala = bs.radius * 0.35 * (f.escala || 1); // la mano por bloques mide más que una forma simple
  for (let i = 0; i < nueva.pos.length; i += 3) { nueva.pos[i] *= escala; nueva.pos[i + 1] *= escala; nueva.pos[i + 2] *= escala; }
  // aparece delante, en la superficie más cercana a la cámara (con simetría, un poco a un lado para que se vean las dos)
  const dir = camara.position.clone().sub(bs.center).normalize();
  const c = bs.center.clone().add(dir.multiplyScalar(bs.radius * 0.8));
  if (simetria.x && Math.abs(c.x) < bs.radius * 0.15) c.x += bs.radius * 0.35;
  for (let i = 0; i < nueva.pos.length; i += 3) { nueva.pos[i] += c.x; nueva.pos[i + 1] += c.y; nueva.pos[i + 2] += c.z; }
  const inicio = M.pos.length / 3, fin = inicio + nueva.pos.length / 3;
  M = unirMallas(simetria.x ? [M, nueva, espejoDe(nueva)] : [M, nueva]);
  ponerMallaEnEscena();
  empezarColocar(rangoVerts(inicio, fin), c, simetria.x ? rangoVerts(fin, M.pos.length / 3) : null);
  avisar(`Arrastra para moverla${simetria.x ? ' (la del otro lado se mueve en espejo)' : ''}. Con los botones cambias tamaño y giro. ✓ para dejarla y «Remallar» para fundirla.`, 4500);
  emitir('esculpir:forma');
}
// mover un bloque que ya está puesto (por ejemplo del maniquí de bloques): se toca y se mueve como una forma nueva
function piezaDe(v0) {
  if (!vvIni || vvIni.length !== M.pos.length / 3 + 1) construirTopologia();
  const visto = new Uint8Array(M.pos.length / 3), cola = [v0], lista = [];
  visto[v0] = 1;
  while (cola.length) { const v = cola.pop(); lista.push(v); for (let j = vvIni[v]; j < vvIni[v + 1]; j++) { const w = vvLista[j]; if (!visto[w]) { visto[w] = 1; cola.push(w); } } }
  return Uint32Array.from(lista.sort((a, b) => a - b));
}
const centroDe = (verts) => { const c = new THREE.Vector3(); verts.forEach((i) => c.add(new THREE.Vector3(M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]))); return c.multiplyScalar(1 / verts.length); };
function elegirPieza(h) {
  const verts = piezaDe(M.idx[h.faceIndex * 3]);
  const n = M.pos.length / 3;
  if (verts.length > n * 0.85) { avisar('La escultura ya está fundida en una sola pieza: para mover una zona usa el pincel «Agarrar».', 4500); return; }
  apuntar('vert');
  const c = centroDe(verts), r = malla.geometry.boundingSphere.radius;
  let esp = null;
  if (simetria.x && Math.abs(c.x) > r * 0.03) { // la pieza gemela del otro lado
    // se reflejan puntos de la superficie de la pieza y se vota a qué pieza pertenece el vértice más cercano
    // (el centro reflejado cae dentro de otros bloques solapados y engañaba)
    construirRejilla(r / 40);
    const votos = new Map(), paso = Math.max(1, Math.floor(verts.length / 40)), enPieza = new Set(verts), tmp = [];
    for (let k = 0; k < verts.length; k += paso) {
      const i = verts[k], x = -M.pos[i * 3], y = M.pos[i * 3 + 1], z = M.pos[i * 3 + 2];
      let mejor = -1, d2 = Infinity;
      for (const j of cercanos(x, y, z, r / 20, tmp)) { if (enPieza.has(j)) continue; const d = (M.pos[j * 3] - x) ** 2 + (M.pos[j * 3 + 1] - y) ** 2 + (M.pos[j * 3 + 2] - z) ** 2; if (d < d2) { d2 = d; mejor = j; } }
      if (mejor >= 0) votos.set(mejor, (votos.get(mejor) || 0) + 1);
    }
    // agrupar los votos por pieza
    const porPieza = new Map(); let ganadora = null, max = 0;
    for (const [v, nv] of votos) {
      let pz = [...porPieza.keys()].find((pp) => pp.has(v));
      if (!pz) { pz = new Set(piezaDe(v)); porPieza.set(pz, 0); }
      porPieza.set(pz, porPieza.get(pz) + nv);
      if (porPieza.get(pz) > max) { max = porPieza.get(pz); ganadora = pz; }
    }
    if (ganadora && ganadora.size < n * 0.85) {
      const e = Uint32Array.from([...ganadora].sort((a2, b2) => a2 - b2)), ce = centroDe(e);
      if (Math.hypot(ce.x + c.x, ce.y - c.y, ce.z - c.z) < r * 0.08) esp = e;
    }
  }
  empezarColocar(verts, c, esp);
  avisar(`Pieza elegida${esp ? ' (y su gemela, en espejo)' : ''}: arrástrala, cambia su tamaño o gírala, y toca ✓.`, 4000);
  emitir('esculpir:moverPieza');
}
function transformarForma() {
  const f = colocando, q = new THREE.Quaternion().setFromAxisAngle(camara.getWorldDirection(new THREE.Vector3()), f.giro);
  const v = new THREE.Vector3();
  const T = (x, y, z) => v.set(x - f.centroBase.x, y - f.centroBase.y, z - f.centroBase.z).multiplyScalar(f.escala).applyQuaternion(q).add(f.centro);
  f.verts.forEach((i, k) => { T(f.base[k * 3], f.base[k * 3 + 1], f.base[k * 3 + 2]); M.pos[i * 3] = v.x; M.pos[i * 3 + 1] = v.y; M.pos[i * 3 + 2] = v.z; });
  // la gemela: se refleja, se transforma igual y se vuelve a reflejar
  if (f.esp) f.esp.verts.forEach((i, k) => { T(-f.esp.base[k * 3], f.esp.base[k * 3 + 1], f.esp.base[k * 3 + 2]); M.pos[i * 3] = -v.x; M.pos[i * 3 + 1] = v.y; M.pos[i * 3 + 2] = v.z; });
  recalcularNormales();
  malla.geometry.attributes.position.needsUpdate = true; malla.geometry.attributes.normal.needsUpdate = true;
  render();
}
function terminarForma(dejar) {
  if (!colocando) return;
  if (!dejar) { const e = pilaD.pop(); if (e) restaurar(e); botones(); }
  colocando = null;
  $('#eBarraForma').hidden = true;
  malla.geometry.computeBoundingSphere();
  programarGuardado();
}

// ====================================================================== gestos
const punteros = new Map();
let gesto = null, modo = null, toqueInfo = null;
function conectarGestos() {
  const z = $('#eZona');
  z.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.flotante, .deslizador')) return;
    z.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.size === 1) toqueInfo = { t: performance.now(), max: 1, mov: 0, x: e.clientX, y: e.clientY };
    else if (toqueInfo) toqueInfo.max = Math.max(toqueInfo.max, punteros.size);
    if (punteros.size === 1 && enRig) {
      if (probando) { pararPrueba(); modo = null; return; }
      const j = articulacionEn(e.clientX, e.clientY);
      if (j >= 0) {
        rig.sel = j; const par = pareja(j);
        let ejePar = 0, centroPar = 0;
        if (par >= 0) { const a = rig.huesos[j].pos, b = rig.huesos[par].pos; const dif = a.map((x, k) => Math.abs(x - b[k])); ejePar = dif.indexOf(Math.max(...dif)); centroPar = (a[ejePar] + b[ejePar]) / 2; }
        modo = 'articulacion'; gesto = { i: j, x: e.clientX, y: e.clientY, orig: [...rig.huesos[j].pos], par, ejePar, centroPar };
        pintarRig(); mostrarPesos(); emitir('rig:elegir');
        return;
      }
      const h = rig?.pintar ? golpe(e.clientX, e.clientY) : null;
      if (h) { modo = 'pesos'; construirRejilla(Math.max(radioMundo(h.point), malla.geometry.boundingSphere.radius / 300)); pintarPeso(h.point); rig.pintados = true; return; }
      modo = 'orbitar'; gesto = { x: e.clientX, y: e.clientY, theta: orb.theta, phi: orb.phi };
      return;
    }
    if (punteros.size === 1) {
      if (colocando) { modo = 'colocar'; gesto = { x: e.clientX, y: e.clientY, c: colocando.centro.clone() }; return; }
      if (eligiendoPieza) { eligiendoPieza = false; const h = golpe(e.clientX, e.clientY); if (h) elegirPieza(h); else avisar('No tocaste ninguna pieza.', 2000); modo = null; return; }
      const h = golpe(e.clientX, e.clientY);
      if (h) { modo = 'esculpir'; empezarTrazo(h, e.clientX, e.clientY); }
      else { modo = 'orbitar'; gesto = { x: e.clientX, y: e.clientY, theta: orb.theta, phi: orb.phi }; }
    } else if (punteros.size === 2) {
      if (modo === 'articulacion' && gesto?.orig) { rig.huesos[gesto.i].pos = gesto.orig; pintarRig(); }
      if (modo === 'esculpir' && trazo) { // el segundo dedo cancela el trazo recién empezado
        const ev = pilaD.pop(); if (ev) restaurar(ev); trazo = null; botones();
      }
      modo = 'camara';
      const [a, b] = [...punteros.values()];
      gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, dist: orb.dist, obj: orb.objetivo.clone() };
    }
  });
  z.addEventListener('pointermove', (e) => {
    const p = punteros.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (toqueInfo) toqueInfo.mov = Math.max(toqueInfo.mov, Math.hypot(e.clientX - toqueInfo.x, e.clientY - toqueInfo.y));
    if (modo === 'esculpir') moverTrazo(e.clientX, e.clientY);
    else if (modo === 'articulacion') { gesto.movido = true; moverArticulacion(gesto, e.clientX, e.clientY); }
    else if (modo === 'pesos') { const h = golpe(e.clientX, e.clientY); if (h) pintarPeso(h.point); }
    else if (modo === 'orbitar') {
      const sens = 0.008 * (leerAjustes().tresd.sensibilidad || 1);
      orb.theta = gesto.theta - (e.clientX - gesto.x) * sens; orb.phi = limitar(gesto.phi - (e.clientY - gesto.y) * sens, 0.05, Math.PI - 0.05); render();
    } else if (modo === 'colocar') {
      const r = $('#eLienzo').getBoundingClientRect(), k = (2 * orb.dist * Math.tan((camara.fov * Math.PI) / 360)) / r.height;
      const der = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0), arr = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
      colocando.centro.copy(gesto.c).addScaledVector(der, (e.clientX - gesto.x) * k).addScaledVector(arr, -(e.clientY - gesto.y) * k);
      transformarForma();
    } else if (modo === 'camara' && punteros.size >= 2) {
      const [a, b] = [...punteros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      orb.dist = limitar(gesto.dist * (gesto.d / Math.max(10, d)), 0.05, 100);
      const r = $('#eLienzo').getBoundingClientRect(), k = (2 * orb.dist * Math.tan((camara.fov * Math.PI) / 360)) / r.height;
      const der = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0), arr = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
      orb.objetivo.copy(gesto.obj).addScaledVector(der, -(mx - gesto.cx) * k).addScaledVector(arr, (my - gesto.cy) * k);
      render();
    }
  });
  const fin = (e) => {
    if (!punteros.has(e.pointerId)) return;
    punteros.delete(e.pointerId);
    if (punteros.size) return;
    if (modo === 'esculpir') terminarTrazo();
    if (modo === 'articulacion' && gesto?.movido) {
      if (!rig.pintados) { calcularPesos(); mostrarPesos(); } else avisar('Moviste una articulación: toca «Auto pesos» si quieres recalcularlos (se pierde lo pintado)', 3500);
      programarGuardado(); emitir('rig:mover');
    }
    if (modo === 'pesos') { programarGuardado(); emitir('rig:pintar'); }
    modo = null; gesto = null;
    if (toqueInfo && toqueInfo.max >= 2 && toqueInfo.mov < 12 && performance.now() - toqueInfo.t < 320 && leerAjustes().gestoDeshacer) (toqueInfo.max === 2 ? deshacer : rehacer)();
    toqueInfo = null;
  };
  z.addEventListener('pointerup', fin);
  z.addEventListener('pointercancel', fin);
  z.addEventListener('wheel', (e) => { e.preventDefault(); orb.dist = limitar(orb.dist * (e.deltaY > 0 ? 1.1 : 0.9), 0.05, 100); render(); }, { passive: false });
}

// deslizadores verticales de radio y fuerza
function deslizador(el, leer, poner, texto) {
  const pintar = () => { el.querySelector('.relleno').style.height = leer() * 100 + '%'; el.querySelector('.valor').textContent = texto(); };
  const mover = (e) => { const r = el.getBoundingClientRect(); poner(limitar(1 - (e.clientY - r.top) / r.height, 0.02, 1)); pintar(); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); mover(e); });
  el.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') if (el.hasPointerCapture(e.pointerId)) mover(e); });
  pintar();
  return pintar;
}

// ====================================================================== interfaz
const HTML = `
<header class="barra">
  <button id="eVolver" class="icono" title="Volver"><svg><use href="#i-volver"/></svg></button>
  <button id="eTitulo" class="titulo"><span id="eNombre"></span><small id="eInfo"></small></button>
  <button id="eDeshacer" class="icono" title="Deshacer (o toca con 2 dedos)"><svg><use href="#i-deshacer"/></svg></button>
  <button id="eRehacer" class="icono" title="Rehacer (o toca con 3 dedos)"><svg><use href="#i-rehacer"/></svg></button>
  <button id="eExportar" class="boton-exportar" title="Exportar"><svg><use href="#i-exportar"/></svg><span>Exportar</span></button>
</header>
<div id="eZona" class="zona e-zona">
  <canvas id="eLienzo"></canvas>
  <div class="deslizador flotante" id="eRadio" title="Tamaño del pincel"><div class="relleno"></div><span class="valor"></span><span class="etq"><svg><use href="#i-punto"/></svg></span></div>
  <div class="deslizador flotante" id="eFuerza" title="Fuerza"><div class="relleno"></div><span class="valor"></span><span class="etq"><svg><use href="#i-gota"/></svg></span></div>
  <div class="ayudas flotante e-ayudas">
    <button id="eRestar" class="herr" title="Restar: el pincel hace lo contrario"><b class="e-signo">+</b></button>
    <button id="eSimetria" class="herr encendida" title="Simetría"><svg><use href="#i-espejo"/></svg></button>
    <button id="eEncuadrar" class="herr" title="Encuadrar"><svg><use href="#i-ajustar"/></svg></button>
    <button id="eAlambre" class="herr" title="Ver los triángulos"><svg><use href="#i-cuadricula"/></svg></button>
    <button id="eMaterial" class="herr" title="Material y vista"><svg><use href="#i-paleta"/></svg></button>
  </div>
  <div id="eBarraForma" class="barra-seleccion flotante" hidden>
    <button id="eFormaMenos" class="icono chico" title="Más pequeña"><b>−</b></button>
    <button id="eFormaMas" class="icono chico" title="Más grande"><b>+</b></button>
    <button id="eFormaGirar" class="icono chico" title="Girar 30°"><svg><use href="#i-ciclo"/></svg></button>
    <span class="sep"></span>
    <button id="eFormaCancelar" class="icono chico" title="Quitar"><svg><use href="#i-cerrar"/></svg></button>
    <button id="eFormaListo" class="icono chico ok" title="Dejarla"><svg><use href="#i-ok"/></svg></button>
  </div>
  <div id="eRigInfo" class="t-info flotante e-riginfo" hidden></div>
  <div id="eAviso" class="aviso flotante" hidden></div>
</div>
<nav id="ePinceles" class="herramientas e-pinceles"></nav>
<div class="linea-tiempo e-acciones">
  <button id="eFormas" class="boton"><svg><use href="#i-formas"/></svg> Añadir forma</button>
  <button id="eMalla" class="boton"><svg><use href="#i-cubo"/></svg> Malla</button>
  <button id="eMascaraOps" class="boton"><svg><use href="#i-candado"/></svg> Máscara</button>
  <button id="eRig" class="boton principal"><svg><use href="#i-hueso"/></svg> Huesos</button>
</div>
<nav id="eRigBarra" class="herramientas e-pinceles e-rig" hidden>
  <button id="eRigPlantilla" class="herr" title="Plantilla de esqueleto"><svg><use href="#i-plantilla"/></svg><i>Plantilla</i></button>
  <button id="eRigAnadir" class="herr" title="Añadir hueso al final del elegido"><svg><use href="#i-mas"/></svg><i>Añadir</i></button>
  <button id="eRigBorrar" class="herr" title="Borrar el hueso elegido"><svg><use href="#i-papelera"/></svg><i>Borrar</i></button>
  <button id="eRigNombre" class="herr" title="Renombrar hueso"><svg><use href="#i-etiqueta"/></svg><i>Nombre</i></button>
  <button id="eRigVer" class="herr" title="Ver pesos del hueso elegido"><svg><use href="#i-ojo"/></svg><i>Ver pesos</i></button>
  <button id="eRigPintar" class="herr" title="Pintar pesos del hueso elegido"><svg><use href="#i-pincel"/></svg><i>Pintar peso</i></button>
  <button id="eRigRecalc" class="herr" title="Recalcular pesos automáticos"><svg><use href="#i-varita"/></svg><i>Auto pesos</i></button>
  <button id="eRigProbar" class="herr" title="Probar cómo se deforma"><svg><use href="#i-play"/></svg><i>Probar</i></button>
  <button id="eRigSalir" class="herr" title="Volver a esculpir"><svg><use href="#i-mano"/></svg><i>Esculpir</i></button>
  <button id="eRigAnimar" class="herr e-animar" title="Animar"><svg><use href="#i-clave"/></svg><i>Animar</i></button>
</nav>
<div id="eHoja" class="hoja alta" hidden>
  <div class="hoja-cab"><h2 id="eHojaTitulo"></h2><div class="cab-acciones"><button class="icono cerrar"><svg><use href="#i-cerrar"/></svg></button></div></div>
  <div id="eHojaCuerpo" class="hoja-cuerpo"></div>
</div>
<input id="eColor" type="color" hidden>
<input id="eImportar" type="file" multiple accept=".obj,.mtl,.glb,.gltf,.fbx,.bin,.png,.jpg,.jpeg,.webp,image/*,model/*,application/octet-stream,text/plain,*/*" hidden>`;

export const esculpirAbierto = () => !!P && !$('#esculpir')?.hidden;

function construirUI() {
  if (iniciado) return;
  iniciado = true;
  const s = document.createElement('section');
  s.id = 'esculpir'; s.className = 'pantalla'; s.hidden = true; s.innerHTML = HTML;
  document.body.insertBefore(s, $('#guia'));
  iniciarEscena();
  const cont = $('#ePinceles');
  for (const [k, p] of Object.entries(PINCELES)) {
    const b = document.createElement('button');
    b.className = 'herr' + (k === pincel ? ' activa' : ''); b.dataset.pincel = k; b.title = p.nombre;
    b.innerHTML = `<svg><use href="#i-${p.icono}"/></svg><i>${esc(p.nombre)}</i>`;
    b.addEventListener('click', () => elegirPincel(k));
    cont.appendChild(b);
  }
  deslizador($('#eRadio'), () => (radioPx - 8) / 152, (v) => { radioPx = 8 + v * 152; }, () => Math.round(radioPx));
  deslizador($('#eFuerza'), () => fuerza, (v) => { fuerza = v; }, () => Math.round(fuerza * 100) + '%');
  $('#eVolver').addEventListener('click', salirEsculpir);
  $('#eDeshacer').addEventListener('click', deshacer);
  $('#eRehacer').addEventListener('click', rehacer);
  $('#eExportar').addEventListener('click', abrirExportar);
  $('#eTitulo').addEventListener('click', async () => { const n = await ui.pedirTexto('Nombre', P.nombre); if (n) { P.nombre = n; $('#eNombre').textContent = n; programarGuardado(); } });
  $('#eRestar').addEventListener('click', () => { restar = !restar; $('#eRestar').classList.toggle('encendida', restar); $('#eRestar b').textContent = restar ? '−' : '+'; avisar(restar ? 'Restar: los pinceles hunden, la máscara borra' : 'Sumar: los pinceles levantan'); });
  $('#eSimetria').addEventListener('click', abrirSimetria);
  $('#eEncuadrar').addEventListener('click', encuadrar);
  $('#eAlambre').addEventListener('click', () => { ponerAlambre(!alambre); $('#eAlambre').classList.toggle('encendida', alambre); });
  $('#eMaterial').addEventListener('click', abrirMaterial);
  $('#eFormas').addEventListener('click', abrirFormas);
  $('#eMalla').addEventListener('click', abrirMalla);
  $('#eMascaraOps').addEventListener('click', abrirMascara);
  $('#eHoja .cerrar').addEventListener('click', cerrarHoja);
  $('#eFormaMas').addEventListener('click', () => { colocando.escala *= 1.15; transformarForma(); });
  $('#eFormaMenos').addEventListener('click', () => { colocando.escala /= 1.15; transformarForma(); });
  $('#eFormaGirar').addEventListener('click', () => { colocando.giro += Math.PI / 6; transformarForma(); });
  $('#eFormaListo').addEventListener('click', () => { terminarForma(true); avisar('Forma colocada. Toca «Malla → Remallar» para fundirla con el resto.', 3500); });
  $('#eFormaCancelar').addEventListener('click', () => terminarForma(false));
  $('#eImportar').addEventListener('change', (e) => { const a = [...e.target.files]; e.target.value = ''; if (a.length) importarComoPieza(a); });
  $('#eRig').addEventListener('click', () => ponerEnRig(true));
  $('#eRigSalir').addEventListener('click', () => ponerEnRig(false));
  $('#eRigPlantilla').addEventListener('click', abrirPlantillasRig);
  $('#eRigAnadir').addEventListener('click', anadirHueso);
  $('#eRigBorrar').addEventListener('click', borrarHueso);
  $('#eRigNombre').addEventListener('click', () => rig && renombrarHueso());
  $('#eRigVer').addEventListener('click', () => { if (!rig) return; rig.ver = !rig.ver; $('#eRigVer').classList.toggle('encendida', rig.ver); aplicarMaterialRig(); emitir('rig:ver'); });
  $('#eRigPintar').addEventListener('click', () => {
    if (!rig) return; rig.pintar = !rig.pintar; $('#eRigPintar').classList.toggle('encendida', rig.pintar);
    if (rig.pintar && !rig.ver) $('#eRigVer').click();
    avisar(rig.pintar ? 'Pinta sobre el modelo para dar más peso al hueso elegido (con «−» le quitas). Las articulaciones se siguen pudiendo arrastrar.' : 'Pintar pesos apagado', 3500);
  });
  $('#eRigRecalc').addEventListener('click', () => { if (!rig) return; calcularPesos(); rig.pintados = false; mostrarPesos(); programarGuardado(); avisar('Pesos automáticos recalculados'); });
  $('#eRigProbar').addEventListener('click', () => rig && probarMovimiento());
  $('#eRigAnimar').addEventListener('click', animarConHuesos);
  conectarGestos();
  addEventListener('keydown', (e) => { if (!esculpirAbierto() || e.target.tagName === 'INPUT') return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? rehacer() : deshacer(); } });
}
function elegirPincel(k) {
  if (pincel === k && k === 'pintar') { elegirColor(); return; }
  pincel = k;
  $$('#ePinceles .herr').forEach((b) => b.classList.toggle('activa', b.dataset.pincel === k));
  if (k === 'pintar' && material !== 'pintura') { material = 'pintura'; aplicarMaterial(); actualizarColores(); }
  avisar(`${PINCELES[k].nombre}: ${PINCELES[k].nota}${k === 'pintar' ? ' · toca otra vez para elegir color' : ''}`, 2600);
  emitir('pincel3d:' + k);
}
function elegirColor() {
  const inp = $('#eColor');
  inp.value = '#' + new THREE.Color(...colorPintura).getHexString();
  inp.onchange = () => { const c = new THREE.Color(inp.value); colorPintura = [c.r, c.g, c.b]; avisar('Color ' + inp.value); };
  inp.click();
}

// ---- hojas
let hoja = null;
function abrirHoja(titulo, controles) { $('#eHojaTitulo').textContent = titulo; const c = $('#eHojaCuerpo'); c.innerHTML = ''; controles.forEach((x) => x && c.appendChild(x)); $('#eHoja').hidden = false; hoja = titulo; emitir('eHoja:' + titulo); }
function cerrarHoja() { if (iniciado) $('#eHoja').hidden = true; hoja = null; }
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function ayuda(t) { const p = el('p', 'ayuda'); p.textContent = t; return p; }
function boton(t, fn, cls = '', icono) { const b = el('button', 'boton ancho ' + cls, icono ? `<svg><use href="#i-${icono}"/></svg> ` : ''); b.append(t); b.addEventListener('click', fn); return b; }
function grid(items) { const g = el('div', 'px-grid'); for (const [ic, t, nota, fn] of items) { const b = el('button', 'px-carta', `<svg><use href="#i-${ic}"/></svg><b>${esc(t)}</b><small>${esc(nota)}</small>`); b.addEventListener('click', fn); g.appendChild(b); } return g; }
function seg(etq, ops, actual, fn) {
  const w = el('div', 'grupo'); w.appendChild(el('div', 'campo', esc(etq)));
  const s = el('div', 'segmentos');
  ops.forEach(([t, v]) => { const b = el('button', v === actual ? 'activo' : ''); b.textContent = t; b.addEventListener('click', () => { [...s.children].forEach((x) => x.classList.toggle('activo', x === b)); fn(v); }); s.appendChild(b); });
  w.appendChild(s); return w;
}
function inter(etq, v, fn) { const l = el('label', 'interruptor'); const i = el('input'); i.type = 'checkbox'; i.checked = v; i.addEventListener('change', () => fn(i.checked)); l.append(i, document.createTextNode(' ' + etq)); return l; }

function abrirSimetria() {
  abrirHoja('Simetría', [
    ayuda('Lo que esculpes en un lado se copia en espejo. X = izquierda/derecha (caras y cuerpos).'),
    inter('Eje X (izquierda ↔ derecha)', simetria.x, (v) => { simetria.x = v; marcarSim(); }),
    inter('Eje Y (arriba ↕ abajo)', simetria.y, (v) => { simetria.y = v; marcarSim(); }),
    inter('Eje Z (delante ↔ detrás)', simetria.z, (v) => { simetria.z = v; marcarSim(); }),
    boton('Hacer simétrica la malla (copia la mitad derecha en la izquierda)', () => { cerrarHoja(); simetrizar(); }),
  ]);
}
function marcarSim() { $('#eSimetria').classList.toggle('encendida', simetria.x || simetria.y || simetria.z); }
function simetrizar() {
  apuntar('vert');
  construirRejilla(malla.geometry.boundingSphere.radius / 40);
  const P = M.pos, n = P.length / 3, lista = [], r = malla.geometry.boundingSphere.radius / 30;
  for (let i = 0; i < n; i++) {
    if (P[i * 3] >= 0) continue; // los de la izquierda copian a su gemelo de la derecha
    let mejor = -1, dm = Infinity;
    for (const o of cercanos(-P[i * 3], P[i * 3 + 1], P[i * 3 + 2], r, lista)) { const d = (P[o * 3] + P[i * 3]) ** 2 + (P[o * 3 + 1] - P[i * 3 + 1]) ** 2 + (P[o * 3 + 2] - P[i * 3 + 2]) ** 2; if (d < dm && P[o * 3] >= 0) { dm = d; mejor = o; } }
    if (mejor >= 0) { P[i * 3] = -P[mejor * 3]; P[i * 3 + 1] = P[mejor * 3 + 1]; P[i * 3 + 2] = P[mejor * 3 + 2]; }
  }
  recalcularNormales(); malla.geometry.attributes.position.needsUpdate = true; malla.geometry.attributes.normal.needsUpdate = true; render(); programarGuardado();
  avisar('Malla simetrizada (funciona mejor si la malla es simétrica de base)');
}
function abrirMaterial() {
  abrirHoja('Material y vista', [
    seg('Material', Object.entries(MATERIALES).map(([k, m]) => [m.nombre, k]), material, (v) => { material = v; aplicarMaterial(); actualizarColores(); programarGuardado(); }),
    inter('Caras planas (estilo low poly)', planos, (v) => { planos = v; aplicarMaterial(); actualizarColores(); }),
    inter('Ver los triángulos', alambre, (v) => { ponerAlambre(v); $('#eAlambre').classList.toggle('encendida', v); }),
    boton('Elegir color para el pincel Pintar', elegirColor, '', 'paleta'),
    boton('Pintar todo con ese color', () => { apuntar('vert'); for (let i = 0; i < M.mask.length; i++) { const w = 1 - M.mask[i]; for (let j = 0; j < 3; j++) M.col[i * 3 + j] += (colorPintura[j] - M.col[i * 3 + j]) * w; } if (material !== 'pintura') { material = 'pintura'; aplicarMaterial(); } actualizarColores(); render(); programarGuardado(); cerrarHoja(); }),
  ]);
}
function abrirFormas() {
  abrirHoja('Añadir forma', [
    ayuda('Agrega una pieza (brazo, oreja, cuerno…). Muévela con el dedo y luego «Malla → Remallar» la funde con la escultura.'),
    grid(Object.entries(FORMAS).map(([k, f]) => ['formas', f.nombre, 'Pieza nueva', () => anadirForma(k)])),
    ayuda('Con la simetría X activada, las piezas salen en pareja (una a cada lado) y se mueven en espejo.'),
    boton('Mover un bloque o pieza ya puesta (tócala)', () => { cerrarHoja(); eligiendoPieza = true; avisar('Toca el bloque que quieres mover (antes de fundir con «Remallar»).', 3500); }, '', 'mano'),
  ]);
}
function abrirMalla() {
  const t = M.idx.length / 3;
  abrirHoja('Malla', [
    ayuda(`Ahora: ${t.toLocaleString('es')} triángulos y ${(M.pos.length / 3).toLocaleString('es')} vértices.`),
    boton('Subdividir (×4 triángulos, más detalle)', () => { cerrarHoja(); hacerSubdividir(); }, 'principal', 'cuadricula'),
    seg('Remallar (funde piezas y reparte los triángulos)', [['Bajo', 64], ['Medio', 96], ['Alto', 140], ['Muy alto', 190]], 0, (v) => { cerrarHoja(); hacerRemallar(v); }),
    ayuda('Remalla cuando estires mucho una zona (triángulos alargados) o después de añadir formas. Pierde algo de detalle fino: hazlo antes de los detalles.'),
    seg('Facetar (pocos polígonos, caras planas)', [['Suave', 12000], ['Medio', 5000], ['Fuerte', 2000]], 0, (v) => { cerrarHoja(); hacerFacetar(v); }),
    ayuda('Facetar deja la escultura con pocos polígonos y caras planas (estilo low poly o anatomía por planos). Retócala con «Plano duro»; Subdividir o Remallar la vuelven a suavizar.'),
    boton('Importar un modelo como pieza (OBJ, GLB o FBX)', () => $('#eImportar').click(), '', 'importar'),
    boton('Relajar toda la malla', () => { cerrarHoja(); operacion('relajar', () => { construirTopologia(); for (let i = 0; i < 3; i++) { relajar(1, 0.5, true); relajar(1, -0.53, true); } }); }),
  ]);
}
function abrirMascara() {
  abrirHoja('Máscara', [
    ayuda('Pinta la máscara con el pincel «Máscara» (con «Restar» la borras). Lo enmascarado se ve más oscuro y no se deforma.'),
    boton('Invertir máscara', () => { apuntar('vert'); for (let i = 0; i < M.mask.length; i++) M.mask[i] = 1 - M.mask[i]; actualizarColores(); render(); cerrarHoja(); }),
    boton('Quitar máscara', () => { apuntar('vert'); M.mask.fill(0); actualizarColores(); render(); cerrarHoja(); }),
    boton('Suavizar el borde de la máscara', () => { apuntar('vert'); const o = M.mask.slice(); for (let i = 0; i < o.length; i++) { let s = o[i], c = 1; for (let j = vvIni[i]; j < vvIni[i + 1]; j++) { s += o[vvLista[j]]; c++; } M.mask[i] = s / c; } actualizarColores(); render(); cerrarHoja(); }),
    boton('Extruir lo NO enmascarado (sacar volumen)', () => {
      apuntar('vert'); const r = malla.geometry.boundingSphere.radius * 0.05;
      for (let i = 0; i < M.mask.length; i++) { const w = 1 - M.mask[i]; for (let j = 0; j < 3; j++) M.pos[i * 3 + j] += normales[i * 3 + j] * r * w; }
      recalcularNormales(); malla.geometry.attributes.position.needsUpdate = true; malla.geometry.attributes.normal.needsUpdate = true; malla.geometry.computeBoundingSphere(); render(); programarGuardado(); cerrarHoja();
    }),
  ]);
}

// ====================================================================== exportar
function geometriaExport() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(M.pos.slice(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normales.slice(), 3));
  g.setAttribute('color', new THREE.BufferAttribute(M.col.slice(), 3));
  g.setIndex(new THREE.BufferAttribute(M.idx.slice(), 1));
  return g;
}
export async function glbDeEscultura() {
  const m = new THREE.Mesh(geometriaExport(), new THREE.MeshStandardMaterial({ vertexColors: material === 'pintura', color: material === 'pintura' ? 0xffffff : 0xd9a080, roughness: 0.7 }));
  m.name = P?.nombre || 'Escultura';
  const r = await new GLTFExporter().parseAsync(m, { binary: true });
  return new Blob([r], { type: 'model/gltf-binary' });
}
function objDeEscultura() {
  const l = ['# Animador · escultura', 'o ' + (P.nombre || 'escultura').replace(/\s+/g, '_')];
  for (let i = 0; i < M.pos.length; i += 3) l.push(`v ${M.pos[i].toFixed(5)} ${M.pos[i + 1].toFixed(5)} ${M.pos[i + 2].toFixed(5)} ${M.col[i].toFixed(3)} ${M.col[i + 1].toFixed(3)} ${M.col[i + 2].toFixed(3)}`);
  for (let i = 0; i < M.idx.length; i += 3) l.push(`f ${M.idx[i] + 1} ${M.idx[i + 1] + 1} ${M.idx[i + 2] + 1}`);
  return new Blob([l.join('\n')], { type: 'text/plain' });
}
function stlDeEscultura() {
  const m = M.idx.length / 3, buf = new ArrayBuffer(84 + m * 50), dv = new DataView(buf);
  dv.setUint32(80, m, true);
  for (let f = 0; f < m; f++) {
    const o = 84 + f * 50, a = M.idx[f * 3] * 3, b = M.idx[f * 3 + 1] * 3, c = M.idx[f * 3 + 2] * 3, Q = M.pos;
    const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
    [a, b, c].forEach((v, k) => { dv.setFloat32(o + 12 + k * 12, Q[v], true); dv.setFloat32(o + 16 + k * 12, Q[v + 1], true); dv.setFloat32(o + 20 + k * 12, Q[v + 2], true); });
  }
  return new Blob([buf], { type: 'model/stl' });
}
function abrirExportar() {
  abrirHoja('Exportar', [
    ayuda('GLB: para juegos y Three.js (con colores pintados). OBJ: para Blender y otros programas. STL: para impresoras 3D.'),
    boton('GLB (juegos, Blender, Three.js)', () => exportar('glb'), 'principal', 'cubo'),
    boton('OBJ con colores', () => exportar('obj')),
    boton('STL para imprimir en 3D', () => exportar('stl')),
    boton(rig ? 'Animar con huesos (editor de animación 3D)' : 'Ponerle huesos para animar', () => { cerrarHoja(); if (rig) animarConHuesos(); else ponerEnRig(true); }, '', 'hueso'),
    rig ? boton('GLB con esqueleto y pesos', () => exportar('glbHuesos'), '', 'cubo') : null,
    boton('Usar sin huesos (se mueve el modelo entero)', () => usarParaAnimar()),
  ]);
}
async function exportar(tipo) {
  cerrarHoja(); $('#cargando').hidden = false;
  try {
    const nombre = (P.nombre || 'escultura').replace(/[^\w\-áéíóúñ ]+/gi, '').trim().replace(/\s+/g, '_') || 'escultura';
    const blob = tipo === 'glbHuesos' ? await glbArmado() : tipo === 'glb' ? await glbDeEscultura() : tipo === 'obj' ? objDeEscultura() : stlDeEscultura();
    const g = await guardarArchivo(blob, `${nombre}${tipo === 'glbHuesos' ? '_huesos' : ''}.${tipo === 'glbHuesos' ? 'glb' : tipo}`);
    avisar(g.donde ? `Guardado en ${g.donde}` : 'Guardado dentro de la app', 3000);
    emitir('esculpir:exportar');
    if (puedeCompartir()) ui.menu('Exportado', [['Compartir', 'exportar', () => compartir(g).catch(() => {})]]);
  } catch (e) { console.error(e); avisar('No se pudo exportar: ' + e.message, 4000); }
  finally { $('#cargando').hidden = true; }
}
async function usarParaAnimar() {
  cerrarHoja(); $('#cargando').hidden = false;
  try {
    const blob = await glbDeEscultura();
    const archivoId = 'modelo-' + nuevoId();
    const t = { id: nuevoId(), tipo: '3d', nombre: P.nombre + ' (animación)', ancho: 1080, alto: 1080, fps: leerAjustes().tresd.fps, fondo: '#ffffff',
      duracion: 48, bucle: true, pistas: {}, modelo: { tipo: 'archivo', archivoId, nombre: P.nombre + '.glb' }, creado: Date.now(), modificado: Date.now(), miniatura: null };
    await almacen.guardarProyecto(t, new Map([[archivoId, blob]]), new Set([archivoId]));
    await salirEsculpir(false);
    ui.abrir3D(t.id);
    setTimeout(() => ui.avisar('La escultura no tiene huesos: se anima moviendo y girando el modelo entero.', 4500), 1500);
  } catch (e) { console.error(e); avisar('No se pudo: ' + e.message, 4000); }
  finally { $('#cargando').hidden = true; }
}

// ====================================================================== abrir, guardar, salir
let tGuardar = 0, guardando = Promise.resolve();
function programarGuardado(ms = 2000) { clearTimeout(tGuardar); tGuardar = setTimeout(() => { guardando = guardando.then(guardar); }, ms); }
async function guardar() {
  if (!P || !M) return;
  clearTimeout(tGuardar);
  const ids = { pos: 'esc-' + nuevoId(), col: 'esc-' + nuevoId(), mask: 'esc-' + nuevoId(), idx: 'esc-' + nuevoId() };
  const celdas = new Map([[ids.pos, new Blob([M.pos])], [ids.col, new Blob([M.col])], [ids.mask, new Blob([M.mask])], [ids.idx, new Blob([M.idx])]]);
  P.malla = ids; P.material = material; P.planos = planos;
  if (rig) {
    const idP = 'esc-' + nuevoId(); celdas.set(idP, new Blob([rig.pesos])); ids.pesos = idP;
    P.rig = { huesos: rig.huesos, sel: rig.sel, nVert: rig.nVert, pintados: !!rig.pintados, pesos: idP };
  } else delete P.rig;
  P.camara = { theta: orb.theta, phi: orb.phi, dist: orb.dist, objetivo: orb.objetivo.toArray() };
  // miniatura
  colocarCamara(); renderer.render(escena, camara);
  const src = renderer.domElement, s = Math.min(src.width, src.height), c = document.createElement('canvas'); c.width = c.height = 240;
  const x = c.getContext('2d'); x.fillStyle = '#1b2536'; x.fillRect(0, 0, 240, 240); x.drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, 240, 240);
  P.miniatura = c.toDataURL('image/png');
  P.triangulos = M.idx.length / 3;
  P.modificado = Date.now();
  await almacen.guardarProyecto(P, celdas, new Set(Object.values(ids)));
}

// proyecto nuevo con una base de la biblioteca
export function proyectoEscultura(nombre, base = 'esfera') {
  return { id: nuevoId(), tipo: 'escultura', nombre, ancho: 1080, alto: 1080, base, material: 'arcilla', creado: Date.now(), modificado: Date.now(), miniatura: null };
}

export async function abrirEsculpir(id, ayudas) {
  ui = ayudas;
  construirUI();
  if (P) { clearTimeout(tGuardar); await (guardando = guardando.then(guardar)); }
  P = await almacen.leerProyecto(id);
  if (!P || P.tipo !== 'escultura') throw new Error('No es una escultura');
  material = MATERIALES[P.material] ? P.material : 'arcilla'; planos = !!P.planos;
  if (P.malla) {
    const celdas = await almacen.leerCeldas(id);
    const leer = async (k, T) => { const b = celdas.get(P.malla[k]); if (!b) throw new Error('falta ' + k); return new T(await b.arrayBuffer()); };
    M = { pos: await leer('pos', Float32Array), col: await leer('col', Float32Array), mask: await leer('mask', Float32Array), idx: await leer('idx', Uint32Array) };
    const n = M.pos.length / 3;
    if (M.col.length !== n * 3 || M.mask.length !== n || M.idx.length % 3 || M.idx.some((v) => v >= n)) throw new Error('la malla guardada está dañada');
  } else {
    M = (BASES[P.base] || BASES.esfera).crear();
  }
  pilaD = []; pilaR = []; colocando = null; trazo = null; punteros.clear(); enRig = false; pararPrueba(); rig = null;
  if (P.rig && P.malla) {
    try {
      const b = (await almacen.leerCeldas(id)).get(P.rig.pesos);
      const W = new Float32Array(await b.arrayBuffer());
      const valido = Array.isArray(P.rig.huesos) && P.rig.huesos.every((h) => typeof h.nombre === 'string' && Array.isArray(h.pos) && h.pos.length === 3 && h.pos.every(Number.isFinite));
      if (valido && W.length === (M.pos.length / 3) * P.rig.huesos.length) rig = { huesos: P.rig.huesos, sel: Math.min(P.rig.sel || 0, P.rig.huesos.length - 1), pesos: W, nVert: M.pos.length / 3, pintados: !!P.rig.pintados, ver: false, pintar: false };
      else if (valido) rig = { huesos: P.rig.huesos, sel: 0, pesos: null, nVert: -1, ver: false, pintar: false };
    } catch (e) { console.warn('Esqueleto no leído', e); }
  }
  $('#ePinceles').hidden = false; $('#eRigBarra').hidden = true; $('.e-acciones').hidden = false;
  for (const s of ['inicio', 'editor', 'marioneta', 'tresd', 'guia', 'pixel']) { const e = $('#' + s); if (e) e.hidden = true; }
  $('#esculpir').hidden = false;
  $('#eNombre').textContent = P.nombre;
  $('#eBarraForma').hidden = true;
  botones();
  redimensionar();
  ponerMallaEnEscena();
  if (P.camara) Object.assign(orb, { ...P.camara, objetivo: new THREE.Vector3().fromArray(P.camara.objetivo) }); else encuadrar();
  render();
  if (!P.malla) programarGuardado(300);
  if (P.base === 'importado' && !P.miniatura) {
    avisar((P.notaImport ? P.notaImport + ' ' : '') + 'Modelo importado. Esculpe encima o toca «Huesos» para animarlo. Si los triángulos son muy largos, usa Malla → Remallar.', 6000);
    programarGuardado(500);
  }
  emitir('abrirEsculpir');
}
export async function salirEsculpir(alInicio = true) {
  cerrarHoja(); terminarForma(true); pararPrueba();
  clearTimeout(tGuardar);
  await (guardando = guardando.then(guardar));
  P = null;
  if (alInicio) ui.mostrarInicio();
}
export function atrasEsculpir() {
  if (!esculpirAbierto()) return false;
  if (hoja) { cerrarHoja(); return true; }
  if (colocando) { terminarForma(false); return true; }
  if (probando) { pararPrueba(); return true; }
  if (enRig) { ponerEnRig(false); return true; }
  salirEsculpir();
  return true;
}

let tAviso = 0;
function avisar(t, ms = 1800) { const a = $('#eAviso'); if (!a) return; a.textContent = t; a.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => { a.hidden = true; }, ms); }

// para pruebas automáticas
export const pruebasEsculpir = {
  get P() { return P; }, get M() { return M; }, get pincel() { return pincel; },
  pantalla: (x, y, z) => { colocarCamara(); camara.updateMatrixWorld(); const v = new THREE.Vector3(x, y, z).project(camara); const r = $('#eLienzo').getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; },
  get rig() { return rig; }, ponerEnRig, ponerPlantillaRig, anadirHueso, animarConHuesos, glbArmado, articulacion: (i) => pruebasEsculpir.pantalla(...rig.huesos[i].pos),
  elegirPincel, guardar: () => (guardando = guardando.then(guardar)), subdividir: hacerSubdividir, remallar: hacerRemallar, facetar: hacerFacetar, anadirForma, terminarForma, deshacer, rehacer,
  get nPila() { return pilaD.length; }, simetria, set fuerza(v) { fuerza = v; }, set radioPx(v) { radioPx = v; }, set restar(v) { restar = v; },
};

// ====================================================================== esqueleto (rig) y pesos
// Cada articulación es un hueso. El segmento de un hueso va de su articulación a la de cada hijo
// (o a su «fin» si no tiene hijos). Los nombres siguen el estándar de Mixamo para que el editor 3D
// reconozca los roles y funcionen los movimientos automáticos.
const PLANTILLAS_RIG = {
  humano: { nombre: 'Humano', nota: 'Cadera, columna, cabeza, brazos y piernas (mira hacia delante)', huesos: [
    ['Hips', null, 0.5, 0.52, 0.5], ['Spine', 'Hips', 0.5, 0.6, 0.5], ['Chest', 'Spine', 0.5, 0.7, 0.5], ['Neck', 'Chest', 0.5, 0.82, 0.5],
    ['Head', 'Neck', 0.5, 0.87, 0.5, [0, 0.1, 0]],
    ...['Left', 'Right'].flatMap((l) => { const u = (v) => (l === 'Left' ? v : 1 - v); return [
      [l + 'Shoulder', 'Chest', u(0.56), 0.79, 0.5], [l + 'Arm', l + 'Shoulder', u(0.7), 0.78, 0.5], [l + 'ForeArm', l + 'Arm', u(0.83), 0.62, 0.5],
      [l + 'Hand', l + 'ForeArm', u(0.92), 0.47, 0.5, [0, -0.06, 0]],
      [l + 'UpLeg', 'Hips', u(0.59), 0.5, 0.5], [l + 'Leg', l + 'UpLeg', u(0.6), 0.28, 0.5], [l + 'Foot', l + 'Leg', u(0.6), 0.05, 0.45, [0, 0, 0.06]],
    ]; }),
  ] },
  cuadrupedo: { nombre: 'Cuadrúpedo', nota: 'Cuatro patas, cuello, cabeza y cola (mira hacia +X)', huesos: [
    ['Hips', null, 0.3, 0.68, 0.5], ['Spine', 'Hips', 0.5, 0.7, 0.5], ['Chest', 'Spine', 0.68, 0.7, 0.5], ['Neck', 'Chest', 0.8, 0.8, 0.5],
    ['Head', 'Neck', 0.88, 0.9, 0.5, [0.08, 0, 0]], ['Tail1', 'Hips', 0.18, 0.75, 0.5], ['Tail2', 'Tail1', 0.08, 0.85, 0.5, [-0.06, 0.04, 0]],
    ...['Left', 'Right'].flatMap((l) => { const w = l === 'Left' ? 0.25 : 0.75; return [
      [l + 'UpLeg', 'Hips', 0.3, 0.6, w], [l + 'Leg', l + 'UpLeg', 0.3, 0.33, w], [l + 'Foot', l + 'Leg', 0.3, 0.05, w, [0.04, 0, 0]],
      [l + 'Arm', 'Chest', 0.7, 0.6, w], [l + 'ForeArm', l + 'Arm', 0.7, 0.33, w], [l + 'Hand', l + 'ForeArm', 0.7, 0.05, w, [0.04, 0, 0]],
    ]; }),
  ] },
  cadena: { nombre: 'Cadena', nota: 'Cola, tentáculo, serpiente o planta: 6 huesos a lo largo', huesos: [] },
  libre: { nombre: 'Uno solo', nota: 'Un hueso raíz; añade los que quieras desde ahí', huesos: [['Raiz', null, 0.5, 0.05, 0.5, [0, 0.3, 0]]] },
};

let rig = null; // { huesos: [{nombre, padre, pos:[x,y,z], fin?:[dx,dy,dz]}], sel, pesos: Float32Array n*B, pintar, ver }
let enRig = false, grupoRig = null, probando = 0;

function cajaMalla() {
  const P = M.pos, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
  return { mn, mx, t: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] };
}
function ponerPlantillaRig(clave) {
  const c = cajaMalla(), alto = Math.max(...c.t);
  let lista = PLANTILLAS_RIG[clave].huesos;
  if (clave === 'cadena') { // a lo largo del eje más largo
    const eje = c.t.indexOf(Math.max(...c.t));
    lista = Array.from({ length: 6 }, (_, i) => { const u = [0.5, 0.5, 0.5]; u[eje] = 0.06 + i * 0.17; return ['Cadena' + (i + 1), i ? 'Cadena' + i : null, ...u, i === 5 ? (() => { const f = [0, 0, 0]; f[eje] = 0.06; return f; })() : undefined]; });
  }
  rig = { huesos: lista.map(([nombre, padre, u, v, w, fin]) => ({ nombre, padre, pos: [c.mn[0] + u * c.t[0], c.mn[1] + v * c.t[1], c.mn[2] + w * c.t[2]], fin: fin ? fin.map((x) => x * alto) : null })), sel: 0, pesos: null, pintar: false, ver: false };
  calcularPesos();
  pintarRig(); guardarRigEnProyecto();
  avisar(`Esqueleto «${PLANTILLAS_RIG[clave].nombre}» colocado. Arrastra las articulaciones para que encajen dentro del modelo.`, 4000);
  emitir('rig:plantilla');
}
const indiceHueso = (nombre) => rig.huesos.findIndex((h) => h.nombre === nombre);
const hijosDe = (i) => rig.huesos.map((h, k) => [h, k]).filter(([h]) => h.padre === rig.huesos[i].nombre).map(([, k]) => k);
function finDe(i) {
  const h = rig.huesos[i];
  if (h.fin) return h.pos.map((x, k) => x + h.fin[k]);
  const p = h.padre != null ? rig.huesos[indiceHueso(h.padre)] : null;
  if (p) return h.pos.map((x, k) => x + (x - p.pos[k]) * 0.5);
  return [h.pos[0], h.pos[1] + 0.1, h.pos[2]];
}
// segmentos que mueve cada hueso
function segmentosRig() {
  const s = [];
  rig.huesos.forEach((h, i) => { const hs = hijosDe(i); if (hs.length) for (const k of hs) s.push([i, h.pos, rig.huesos[k].pos]); else s.push([i, h.pos, finDe(i)]); });
  return s;
}
function distSeg(px, py, pz, a, b) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], l2 = abx * abx + aby * aby + abz * abz || 1e-12;
  const t = limitar(((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / l2, 0, 1);
  return Math.hypot(px - a[0] - abx * t, py - a[1] - aby * t, pz - a[2] - abz * t);
}
// pesos automáticos: el hueso más cercano manda, se mezclan cerca de las articulaciones y se suavizan por la malla
function calcularPesos() {
  const n = M.pos.length / 3, B = rig.huesos.length, segs = segmentosRig(), W = new Float32Array(n * B), P = M.pos, d = new Float32Array(B);
  for (let v = 0; v < n; v++) {
    d.fill(Infinity);
    for (const [b, a, c] of segs) d[b] = Math.min(d[b], distSeg(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], a, c));
    let dm = Infinity; for (let b = 0; b < B; b++) dm = Math.min(dm, d[b]);
    let s = 0; for (let b = 0; b < B; b++) { const w = d[b] === Infinity ? 0 : (dm / Math.max(d[b], 1e-9)) ** 8; W[v * B + b] = w; s += w; }
    for (let b = 0; b < B; b++) W[v * B + b] /= s || 1;
  }
  rig.pesos = W;
  suavizarPesos(3);
  rig.nVert = n;
}
function suavizarPesos(pasadas) {
  const n = M.pos.length / 3, B = rig.huesos.length;
  for (let p = 0; p < pasadas; p++) {
    const o = rig.pesos.slice();
    for (let v = 0; v < n; v++) {
      const a = vvIni[v], b = vvIni[v + 1]; if (b === a) continue;
      for (let k = 0; k < B; k++) { let s = o[v * B + k]; for (let j = a; j < b; j++) s += o[vvLista[j] * B + k]; rig.pesos[v * B + k] = s / (b - a + 1); }
    }
  }
}
// los 4 pesos más grandes de cada vértice (lo que usan los juegos)
function pesosTop4() {
  const n = M.pos.length / 3, B = rig.huesos.length, idx = new Uint16Array(n * 4), pes = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    const orden = [...Array(B).keys()].sort((x, y) => rig.pesos[v * B + y] - rig.pesos[v * B + x]).slice(0, 4);
    let s = 0; orden.forEach((b) => { s += rig.pesos[v * B + b]; });
    orden.forEach((b, k) => { idx[v * 4 + k] = b; pes[v * 4 + k] = s ? rig.pesos[v * B + b] / s : (k ? 0 : 1); });
  }
  return { idx, pes };
}

// ---- dibujo del esqueleto sobre el modelo
function pintarRig() {
  if (grupoRig) { escena.remove(grupoRig); grupoRig.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  grupoRig = new THREE.Group();
  if (enRig && rig) {
    const r = malla.geometry.boundingSphere.radius * 0.025;
    const pts = [];
    rig.huesos.forEach((h, i) => {
      const esf = new THREE.Mesh(new THREE.SphereGeometry(r * (i === rig.sel ? 1.5 : 1), 14, 10), new THREE.MeshBasicMaterial({ color: i === rig.sel ? 0xff8a4c : 0xffffff, depthTest: false, transparent: true }));
      esf.position.fromArray(h.pos); esf.renderOrder = 1000; grupoRig.add(esf);
    });
    for (const [, a, b] of segmentosRig()) pts.push(new THREE.Vector3(...a), new THREE.Vector3(...b));
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x5cc8ff, depthTest: false, transparent: true }));
    l.renderOrder = 999; grupoRig.add(l);
  }
  escena.add(grupoRig);
  $('#eRigInfo').hidden = !enRig;
  $('#eRigInfo').textContent = rig ? `${rig.huesos.length} huesos · ${rig.huesos[rig.sel]?.nombre || ''}` : 'Sin esqueleto: elige una plantilla';
  render();
}
// colores de la malla: mapa de calor del peso del hueso elegido
function mostrarPesos() {
  const c = malla.geometry.attributes.color.array, B = rig?.huesos.length || 0, s = rig?.sel ?? 0;
  if (!rig?.ver) { actualizarColores(); render(); return; }
  for (let v = 0; v < c.length / 3; v++) {
    const w = rig.pesos[v * B + s];
    c[v * 3] = limitar(w * 2, 0, 1); c[v * 3 + 1] = limitar(w < 0.5 ? w * 2 : 2 - w * 2, 0, 1) * 0.8; c[v * 3 + 2] = limitar(1 - w * 2, 0, 1);
  }
  malla.geometry.attributes.color.needsUpdate = true; render();
}
function ponerEnRig(si) {
  enRig = si;
  $('#ePinceles').hidden = si; $('#eRigBarra').hidden = !si;
  $('.e-acciones').hidden = si;
  if (si) {
    construirTopologia();
    if (rig && rig.nVert !== M.pos.length / 3) { calcularPesos(); avisar('La malla cambió: pesos recalculados', 2500); }
    if (!rig) abrirPlantillasRig();
  } else if (rig) { rig.ver = false; rig.pintar = false; pararPrueba(); }
  if (rig) { $('#eRigVer').classList.toggle('encendida', rig.ver); $('#eRigPintar').classList.toggle('encendida', rig.pintar); }
  aplicarMaterialRig();
  pintarRig();
  emitir(si ? 'rig:entrar' : 'rig:salir');
}
function aplicarMaterialRig() {
  if (enRig && rig?.ver) { const m = new THREE.MeshBasicMaterial({ vertexColors: true }); malla.material.dispose(); malla.material = m; mostrarPesos(); }
  else { aplicarMaterial(); actualizarColores(); }
}
function abrirPlantillasRig() {
  abrirHoja('Esqueleto', [
    ayuda('Elige una plantilla: se ajusta al tamaño de tu escultura. Después arrastra cada articulación (bolita) al centro de su zona: codo, rodilla, cuello…'),
    grid(Object.entries(PLANTILLAS_RIG).map(([k, p]) => ['hueso', p.nombre, p.nota, () => { cerrarHoja(); ponerPlantillaRig(k); }])),
    ayuda('Consejo: esculpe con los brazos algo separados del cuerpo y las piernas separadas entre sí; así los pesos automáticos salen limpios.'),
  ]);
}
function anadirHueso() {
  if (!rig) return;
  const p = rig.huesos[rig.sel], f = finDe(rig.sel);
  let nombre = 'Hueso' + (rig.huesos.length + 1); while (indiceHueso(nombre) >= 0) nombre += '_';
  rig.huesos.push({ nombre, padre: p.nombre, pos: f, fin: p.fin ? [...p.fin] : null });
  p.fin = null;
  rig.sel = rig.huesos.length - 1;
  calcularPesos(); pintarRig(); mostrarPesos(); guardarRigEnProyecto();
  avisar('Hueso añadido al final del elegido. Arrástralo a su sitio.', 2500);
  emitir('rig:anadir');
}
function borrarHueso() {
  if (!rig || rig.huesos.length <= 1) { avisar('Tiene que quedar al menos un hueso'); return; }
  const h = rig.huesos[rig.sel];
  for (const x of rig.huesos) if (x.padre === h.nombre) x.padre = h.padre ?? null;
  if (h.padre == null && !rig.huesos.some((x, i) => i !== rig.sel && x.padre == null)) { avisar('No se puede borrar la raíz si tiene hijos'); return; }
  rig.huesos.splice(rig.sel, 1);
  // los que quedaron sin padre cuelgan de la primera raíz
  const raizN = rig.huesos.find((x) => x.padre == null)?.nombre;
  for (const x of rig.huesos) if (x.padre != null && indiceHueso(x.padre) < 0) x.padre = raizN;
  rig.sel = 0;
  calcularPesos(); pintarRig(); mostrarPesos(); guardarRigEnProyecto();
}
function renombrarHueso() {
  const h = rig.huesos[rig.sel];
  ui.pedirTexto('Nombre del hueso (en inglés estilo Mixamo, p. ej. LeftArm, para los movimientos automáticos)', h.nombre).then((n) => {
    if (!n || n === h.nombre) return;
    if (indiceHueso(n) >= 0) { avisar('Ya hay un hueso con ese nombre'); return; }
    for (const x of rig.huesos) if (x.padre === h.nombre) x.padre = n;
    h.nombre = n; pintarRig(); guardarRigEnProyecto();
  });
}
// pareja izquierda/derecha para mover en espejo
const pareja = (i) => { const n = rig.huesos[i].nombre; const o = n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : null; return o ? indiceHueso(o) : -1; };
function articulacionEn(sx, sy) {
  if (!rig) return -1;
  let mejor = -1, dm = 26;
  rig.huesos.forEach((h, i) => { const [x, y] = pruebasEsculpir.pantalla(...h.pos); const d = Math.hypot(x - sx, y - sy); if (d < dm) { dm = d; mejor = i; } });
  return mejor;
}
function moverArticulacion(gestoRig, sx, sy) {
  const r = $('#eLienzo').getBoundingClientRect(), k = (2 * camara.position.distanceTo(new THREE.Vector3(...gestoRig.orig)) * Math.tan((camara.fov * Math.PI) / 360)) / r.height;
  const der = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0), arr = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
  const p = new THREE.Vector3(...gestoRig.orig).addScaledVector(der, (sx - gestoRig.x) * k).addScaledVector(arr, -(sy - gestoRig.y) * k);
  rig.huesos[gestoRig.i].pos = p.toArray();
  if (gestoRig.par >= 0 && (simetria.x || simetria.z)) {
    const q = p.toArray(), ej = gestoRig.ejePar;
    q[ej] = 2 * gestoRig.centroPar - q[ej];
    rig.huesos[gestoRig.par].pos = q;
  }
  pintarRig();
}
// pintar pesos del hueso elegido con el pincel
function pintarPeso(punto) {
  const r = radioMundo(punto), B = rig.huesos.length, s = rig.sel, lista = cercanos(punto.x, punto.y, punto.z, r, tmpLista);
  for (const v of lista) {
    const w = caida(Math.hypot(M.pos[v * 3] - punto.x, M.pos[v * 3 + 1] - punto.y, M.pos[v * 3 + 2] - punto.z) / r) * fuerza * 0.4 * (restar ? -1 : 1);
    const o = v * B, nuevo = limitar(rig.pesos[o + s] + w, 0, 1), resto = 1 - rig.pesos[o + s], nuevoResto = 1 - nuevo;
    for (let b = 0; b < B; b++) { if (b === s) continue; rig.pesos[o + b] = resto > 1e-6 ? rig.pesos[o + b] * (nuevoResto / resto) : (b === 0 && s !== 0 ? nuevoResto : rig.pesos[o + b]); }
    rig.pesos[o + s] = nuevo;
  }
  mostrarPesos();
}

// ---- armar el modelo con huesos (para probar y para exportar)
function construirArmado(materialFinal) {
  const g = geometriaExport();
  const { idx, pes } = pesosTop4();
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pes, 4));
  const huesos = rig.huesos.map((h) => { const b = new THREE.Bone(); b.name = h.nombre; return b; });
  const grupo = new THREE.Group(); grupo.name = P?.nombre || 'Escultura';
  rig.huesos.forEach((h, i) => {
    const pi = h.padre != null ? indiceHueso(h.padre) : -1;
    if (pi >= 0) { huesos[pi].add(huesos[i]); huesos[i].position.set(h.pos[0] - rig.huesos[pi].pos[0], h.pos[1] - rig.huesos[pi].pos[1], h.pos[2] - rig.huesos[pi].pos[2]); }
    else { grupo.add(huesos[i]); huesos[i].position.fromArray(h.pos); }
  });
  const malla2 = new THREE.SkinnedMesh(g, materialFinal);
  malla2.name = 'Cuerpo';
  grupo.add(malla2);
  grupo.updateMatrixWorld(true);
  malla2.bind(new THREE.Skeleton(huesos));
  return { grupo, huesos, malla: malla2 };
}
export async function glbArmado() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: material === 'pintura', color: material === 'pintura' ? 0xffffff : 0xd9a080, roughness: 0.7 });
  const { grupo } = construirArmado(mat);
  const r = await new GLTFExporter().parseAsync(grupo, { binary: true });
  return new Blob([r], { type: 'model/gltf-binary' });
}
let armadoPrueba = null;
function probarMovimiento() {
  if (probando) { pararPrueba(); return; }
  const mp = MATERIALES[material].crear(); mp.vertexColors = material === 'pintura'; mp.flatShading = planos;
  const { grupo, huesos } = construirArmado(mp);
  armadoPrueba = grupo; escena.add(grupo); malla.visible = false; if (mallaAlambre) mallaAlambre.visible = false; grupoRig.visible = false;
  const b = huesos[rig.sel], eje = camara.getWorldDirection(new THREE.Vector3()), t0 = performance.now();
  const resto = b.quaternion.clone(), padreInv = new THREE.Quaternion();
  b.parent.getWorldQuaternion(padreInv); padreInv.invert();
  const ejeLocal = eje.clone().applyQuaternion(padreInv).normalize();
  const paso = () => {
    const a = Math.sin((performance.now() - t0) / 400) * 0.6;
    b.quaternion.copy(resto).premultiply(new THREE.Quaternion().setFromAxisAngle(ejeLocal, a));
    render();
    probando = requestAnimationFrame(paso);
  };
  paso();
  $('#eRigProbar').classList.add('encendida');
  avisar('Así se deforma al girar «' + rig.huesos[rig.sel].nombre + '». Toca otra vez para parar.', 3000);
  emitir('rig:probar');
}
function pararPrueba() {
  if (!probando) return;
  cancelAnimationFrame(probando); probando = 0;
  if (armadoPrueba) { escena.remove(armadoPrueba); armadoPrueba.traverse((o) => o.geometry?.dispose?.()); armadoPrueba = null; }
  malla.visible = true; if (mallaAlambre) mallaAlambre.visible = true; if (grupoRig) grupoRig.visible = true;
  $('#eRigProbar')?.classList.remove('encendida');
  render();
}
// llevar al editor de animación 3D (actualiza el proyecto vinculado si ya existe: las claves se conservan)
async function animarConHuesos() {
  if (!rig) { abrirPlantillasRig(); return; }
  pararPrueba();
  $('#cargando').hidden = false;
  try {
    const blob = await glbArmado(), archivoId = 'modelo-' + nuevoId();
    let t = P.animacionId ? await almacen.leerProyecto(P.animacionId).catch(() => null) : null;
    if (t) { t.modelo = { tipo: 'archivo', archivoId, nombre: P.nombre + '.glb' }; t.modificado = Date.now(); }
    else t = { id: nuevoId(), tipo: '3d', nombre: P.nombre + ' (animación)', ancho: 1080, alto: 1080, fps: leerAjustes().tresd.fps, fondo: '#ffffff',
      duracion: 48, bucle: true, pistas: {}, modelo: { tipo: 'archivo', archivoId, nombre: P.nombre + '.glb' }, escultura: P.id, creado: Date.now(), modificado: Date.now(), miniatura: null };
    await almacen.guardarProyecto(t, new Map([[archivoId, blob]]), new Set([archivoId]));
    P.animacionId = t.id;
    await salirEsculpir(false);
    ui.abrir3D(t.id);
    emitir('rig:animar');
  } catch (e) { console.error(e); avisar('No se pudo preparar la animación: ' + e.message, 4500); }
  finally { $('#cargando').hidden = true; }
}
function guardarRigEnProyecto() { programarGuardado(); }

// ====================================================================== importar modelos (OBJ, GLB, GLTF, FBX)
// Todas las mallas se juntan en una sola, se sueldan los vértices que coinciden (para que no se abran
// grietas al esculpir) y las texturas se pasan a color por vértice.
function muestreadorTextura(mapa) {
  const img = mapa?.image;
  if (!img || !(img.width || img.videoWidth)) return null;
  const w = Math.min(1024, img.width), h = Math.min(1024, img.height);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  try { x.drawImage(img, 0, 0, w, h); } catch { return null; }
  const d = x.getImageData(0, 0, w, h).data;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return (u, v) => {
    u = ((u % 1) + 1) % 1; v = ((v % 1) + 1) % 1;
    const px = Math.min(w - 1, Math.floor(u * w)), py = Math.min(h - 1, Math.floor((mapa.flipY === false ? v : 1 - v) * h));
    const k = (py * w + px) * 4;
    return [lin(d[k]), lin(d[k + 1]), lin(d[k + 2])];
  };
}
export function mallaDesdeObjeto(raiz, tamano = 2) {
  raiz.updateMatrixWorld(true);
  const pos = [], col = [], idx = [];
  const mapa = new Map(); let n = 0;
  const caja = new THREE.Box3().setFromObject(raiz), ext = Math.max(...caja.getSize(new THREE.Vector3()).toArray()) || 1;
  const eps = ext * 1e-5;
  const v = new THREE.Vector3();
  raiz.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    const g = o.geometry, P = g.attributes.position, C = g.attributes.color, U = g.attributes.uv;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const grupos = g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : P.count, materialIndex: 0 }];
    for (const gr of grupos) {
      const m = mats[gr.materialIndex] || mats[0];
      const base = m?.color ? [m.color.r, m.color.g, m.color.b] : [0.8, 0.8, 0.8];
      const muestra = U && m?.map ? muestreadorTextura(m.map) : null;
      const nuevo = [];
      for (let k = gr.start; k < gr.start + gr.count; k++) {
        const i = g.index ? g.index.getX(k) : k;
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
        const clave = Math.round(v.x / eps) + ',' + Math.round(v.y / eps) + ',' + Math.round(v.z / eps);
        let j = mapa.get(clave);
        if (j === undefined) {
          j = n++; mapa.set(clave, j); pos.push(v.x, v.y, v.z);
          let c = base;
          if (muestra) { const t = muestra(U.getX(i), U.getY(i)); c = [t[0] * base[0], t[1] * base[1], t[2] * base[2]]; }
          else if (C) c = [C.getX(i) * base[0], C.getY(i) * base[1], C.getZ(i) * base[2]];
          col.push(...c);
        }
        nuevo.push(j);
      }
      for (let t = 0; t + 2 < nuevo.length; t += 3) if (nuevo[t] !== nuevo[t + 1] && nuevo[t + 1] !== nuevo[t + 2] && nuevo[t] !== nuevo[t + 2]) idx.push(nuevo[t], nuevo[t + 1], nuevo[t + 2]);
    }
  });
  if (!idx.length) throw new Error('El modelo no tiene caras que se puedan esculpir');
  // centrado y a escala de trabajo
  const r = { pos: new Float32Array(pos), col: new Float32Array(col), mask: new Float32Array(n), idx: new Uint32Array(idx) };
  const c = caja.getCenter(new THREE.Vector3()), k = tamano / ext;
  for (let i = 0; i < r.pos.length; i += 3) { r.pos[i] = (r.pos[i] - c.x) * k; r.pos[i + 1] = (r.pos[i + 1] - c.y) * k; r.pos[i + 2] = (r.pos[i + 2] - c.z) * k; }
  return r;
}
const conColores = (m) => { for (let i = 3; i < m.col.length; i += 3) if (Math.abs(m.col[i] - m.col[0]) + Math.abs(m.col[i + 1] - m.col[1]) + Math.abs(m.col[i + 2] - m.col[2]) > 0.02) return true; return false; };

// escultura nueva desde archivos: devuelve el id del proyecto guardado
export async function crearDesdeArchivos(archivos) {
  const imp = await import('./importarModelo.js');
  const principal = imp.modeloPrincipal(archivos);
  const { raiz, aviso } = await imp.leerArchivos(archivos);
  let m = mallaDesdeObjeto(raiz), nota = aviso || '';
  if (m.idx.length / 3 > MAX_TRIS) { m = remallar(m, 150); nota = `Tenía demasiados triángulos para esculpir con fluidez: se remalló a ${(m.idx.length / 3).toLocaleString('es')}. ` + nota; }
  const id = nuevoId(), ids = { pos: 'esc-' + nuevoId(), col: 'esc-' + nuevoId(), mask: 'esc-' + nuevoId(), idx: 'esc-' + nuevoId() };
  const p = { id, tipo: 'escultura', nombre: principal.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Modelo importado', ancho: 1080, alto: 1080, base: 'importado',
    material: conColores(m) ? 'pintura' : 'arcilla', malla: ids, notaImport: nota || null, triangulos: m.idx.length / 3, creado: Date.now(), modificado: Date.now(), miniatura: null };
  await almacen.guardarProyecto(p, new Map([[ids.pos, new Blob([m.pos])], [ids.col, new Blob([m.col])], [ids.mask, new Blob([m.mask])], [ids.idx, new Blob([m.idx])]]), new Set(Object.values(ids)));
  return id;
}

// dentro de una escultura: el modelo importado entra como pieza que se coloca con el dedo
async function importarComoPieza(archivos) {
  $('#cargando').hidden = false;
  try {
    const imp = await import('./importarModelo.js');
    const { raiz, aviso } = await imp.leerArchivos(archivos);
    const bs = malla.geometry.boundingSphere;
    const nueva = mallaDesdeObjeto(raiz, bs.radius);
    if ((M.idx.length + nueva.idx.length) / 3 > MAX_TRIS) throw new Error('la escultura quedaría con demasiados triángulos; remalla antes con detalle bajo');
    cerrarHoja(); apuntar('topo');
    const inicio = M.pos.length / 3;
    const dir = camara.position.clone().sub(bs.center).normalize();
    const c = bs.center.clone().add(dir.multiplyScalar(bs.radius * 0.8));
    M = unirMallas([M, nueva]);
    for (let i = inicio * 3; i < M.pos.length; i += 3) { M.pos[i] += c.x; M.pos[i + 1] += c.y; M.pos[i + 2] += c.z; }
    if (conColores(nueva) && material !== 'pintura') material = 'pintura';
    ponerMallaEnEscena();
    empezarColocar(rangoVerts(inicio, M.pos.length / 3), c, null);
    avisar((aviso ? aviso + ' ' : '') + 'Coloca la pieza importada con el dedo y toca ✓. «Remallar» la funde con la escultura.', 5000);
    emitir('esculpir:importar');
  } catch (e) { console.error(e); avisar('No se pudo importar: ' + (e?.message || e), 5000); }
  finally { $('#cargando').hidden = true; }
}
