// Importar modelos 3D de otros programas: OBJ (con su .mtl y sus texturas si se eligen a la vez), GLB/GLTF y FBX.
// El OBJ se convierte a GLB para guardarlo dentro del proyecto en un solo archivo (con las texturas dentro).

import * as THREE from 'three';
import { OBJLoader } from './vendor/three/addons/loaders/OBJLoader.js';
import { MTLLoader } from './vendor/three/addons/loaders/MTLLoader.js';
import { GLTFLoader } from './vendor/three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from './vendor/three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from './vendor/three/addons/exporters/GLTFExporter.js';

export const EXTENSIONES = ['glb', 'gltf', 'vrm', 'fbx', 'obj'];
export const ACEPTA = '.glb,.gltf,.vrm,.fbx,.obj,.mtl,.png,.jpg,.jpeg,.webp,model/gltf-binary,model/obj,image/*,application/octet-stream,text/plain,*/*';
const MAX_MB = 200;
const ext = (n) => (n.split('.').pop() || '').toLowerCase();
const base = (n) => n.split(/[\\/]/).pop().toLowerCase();

// elige, de los archivos seleccionados, el modelo principal
export function modeloPrincipal(archivos) {
  const lista = [...archivos];
  return lista.find((a) => EXTENSIONES.includes(ext(a.name))) || null;
}

// Lee los archivos y devuelve { raiz, animaciones, aviso }
export async function leerArchivos(archivos) {
  const lista = [...archivos];
  const principal = modeloPrincipal(lista);
  if (!principal) throw new Error('Elige un archivo .obj, .glb o .fbx');
  if (principal.size > MAX_MB * 1048576) throw new Error(`El archivo pesa más de ${MAX_MB} MB`);
  const e = ext(principal.name);
  if (e === 'obj') return leerOBJ(principal, lista);
  const buffer = await principal.arrayBuffer();
  if (e === 'fbx') { const o = new FBXLoader().parse(buffer, ''); return { raiz: o, animaciones: o.animations || [] }; }
  if (e === 'gltf') {
    // un .gltf de texto con archivos aparte: se resuelven con los que se eligieron a la vez
    const { gestor, liberar } = gestorConArchivos(lista);
    try { const g = await new GLTFLoader(gestor).parseAsync(new TextDecoder().decode(buffer), ''); return { raiz: g.scene, animaciones: g.animations || [] }; }
    finally { liberar(); }
  }
  const g = await new GLTFLoader().parseAsync(buffer, '');
  fusionarPesos(g.scene);
  return { raiz: g.scene, animaciones: g.animations || [], gltf: g }; // gltf: para leer extensiones (VRM)
}

// los nombres de archivo que pide un .mtl o un .gltf se cambian por los archivos elegidos (si están)
function gestorConArchivos(lista) {
  const urls = new Map();
  for (const a of lista) urls.set(base(a.name), URL.createObjectURL(a));
  const gestor = new THREE.LoadingManager();
  const faltan = new Set();
  gestor.setURLModifier((url) => {
    if (/^(blob:|data:)/.test(url)) return url;
    const b = base(decodeURIComponent(url));
    if (urls.has(b)) return urls.get(b);
    faltan.add(b);
    return 'data:,'; // nada que cargar: se queda sin esa textura en vez de pedir algo fuera
  });
  return { gestor, faltan, liberar: () => setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 30000) };
}

async function leerOBJ(principal, lista) {
  const texto = await principal.text();
  const loader = new OBJLoader();
  let aviso = '';
  const mtls = lista.filter((a) => ext(a.name) === 'mtl');
  const { gestor, faltan, liberar } = gestorConArchivos(lista);
  try {
    if (mtls.length) {
      // el .mtl que nombra el OBJ (mtllib), o el primero elegido
      const pedido = (texto.match(/^mtllib\s+(.+)$/m)?.[1] || '').trim().toLowerCase();
      const mtl = mtls.find((a) => base(a.name) === base(pedido)) || mtls[0];
      const materiales = new MTLLoader(gestor).parse(await mtl.text(), '');
      materiales.preload();
      loader.setMaterials(materiales);
    } else if (/^mtllib\s/m.test(texto)) aviso = 'El OBJ usa un archivo de materiales (.mtl) que no elegiste: se verá en gris. Para ver colores y texturas, elige a la vez el .obj, el .mtl y las imágenes.';
    const raiz = loader.parse(texto);
    raiz.name = principal.name.replace(/\.obj$/i, '');
    // esperar a que terminen de cargar las texturas que pide el material
    await new Promise((ok) => { let hecho = false; gestor.onLoad = () => { hecho = true; ok(); }; setTimeout(() => { if (!hecho) ok(); }, 4000); setTimeout(() => { if (!gestor.itemsTotal) ok(); }, 50); });
    let n = 0;
    raiz.traverse((o) => {
      if (!o.isMesh) return;
      n++;
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      // MeshPhong (lo que crea el OBJ) se pasa a estándar: se ve igual que el resto de la app y se exporta bien
      const pasar = (m) => {
        if (!m || m.isMeshStandardMaterial) return m;
        const s = new THREE.MeshStandardMaterial({ color: m.color ?? 0xcccccc, map: m.map || null, roughness: 0.7, metalness: 0, side: m.side, transparent: m.transparent, opacity: m.opacity ?? 1, vertexColors: !!o.geometry.attributes.color, name: m.name });
        if (s.map) s.map.colorSpace = THREE.SRGBColorSpace;
        return s;
      };
      o.material = Array.isArray(o.material) ? o.material.map(pasar) : pasar(o.material);
    });
    if (!n) throw new Error('El OBJ no tiene caras (solo líneas o puntos)');
    if (faltan.size) aviso = `Faltan ${faltan.size} archivo(s) que pide el material (${[...faltan].slice(0, 3).join(', ')}${faltan.size > 3 ? '…' : ''}). Elígelos junto al .obj para verlos.`;
    return { raiz, animaciones: [], aviso };
  } finally { liberar(); }
}

// Convierte lo importado en un GLB (texturas incluidas) para guardarlo en el proyecto
export async function aGLB(raiz, animaciones = []) {
  const r = await new GLTFExporter().parseAsync(raiz, { binary: true, animations: animaciones, onlyVisible: true });
  return new Blob([r], { type: 'model/gltf-binary' });
}

// three.js mueve cada vértice con 4 huesos como mucho. Blender (y otros) pueden exportar 8 o 12 influencias
// (JOINTS_1, JOINTS_2…): sin esto se ignorarían y el modelo se deformaría mal. Se quedan las 4 más fuertes
// de cada vértice y se reparten para que sumen 1. Devuelve cuántas mallas se corrigieron.
export function fusionarPesos(raiz) {
  let corregidas = 0;
  raiz.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry, J = [g.attributes.skinIndex], W = [g.attributes.skinWeight];
    for (let k = 1; g.attributes['joints_' + k] && g.attributes['weights_' + k]; k++) { J.push(g.attributes['joints_' + k]); W.push(g.attributes['weights_' + k]); }
    if (J.length < 2 || !J[0] || !W[0]) return;
    const n = J[0].count, ji = new Uint16Array(n * 4), wi = new Float32Array(n * 4);
    const pares = [];
    for (let v = 0; v < n; v++) {
      pares.length = 0;
      for (let s = 0; s < J.length; s++) for (let c = 0; c < 4; c++) {
        const w = W[s].getComponent(v, c);
        if (w > 0) pares.push([J[s].getComponent(v, c), w]);
      }
      pares.sort((a, b) => b[1] - a[1]);
      let suma = 0; for (let c = 0; c < 4 && c < pares.length; c++) suma += pares[c][1];
      for (let c = 0; c < 4; c++) { const p = pares[c]; ji[v * 4 + c] = p ? p[0] : 0; wi[v * 4 + c] = p && suma ? p[1] / suma : (c === 0 ? 1 : 0); }
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wi, 4));
    for (let k = 1; g.attributes['joints_' + k]; k++) { g.deleteAttribute('joints_' + k); g.deleteAttribute('weights_' + k); }
    corregidas++;
  });
  return corregidas;
}

// cuenta triángulos de lo cargado (para avisar si es pesado para el teléfono)
export function contarTriangulos(raiz) {
  let t = 0;
  raiz.traverse((o) => { if (o.isMesh && o.geometry) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return Math.round(t);
}

// ---------------------------------------------------------------- optimizar (menos triángulos)
// meshoptimizer quita triángulos donde menos se nota. Los vértices que quedan son los originales, así que
// se conservan huesos, pesos, UV, normales y colores tal cual. proporcion: 0.5 = la mitad de triángulos.
export async function optimizarModelo(raiz, proporcion, progreso, errorMax = 0.01) {
  const { MeshoptSimplifier } = await import('./vendor/three/addons/libs/meshopt_simplifier.module.js');
  await MeshoptSimplifier.ready;
  let antes = 0, despues = 0;
  const mallas = [];
  raiz.traverse((o) => { if (o.isMesh && o.geometry?.attributes.position) mallas.push(o); });
  for (const [k, o] of mallas.entries()) {
    const g = o.geometry, P = g.attributes.position, n = P.count;
    const idx = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
    antes += idx.length / 3;
    if (idx.length < 300) { despues += idx.length / 3; continue; } // piezas pequeñas (ojos, botones): se quedan
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
    // las normales cuentan un poco para no aplanar detalles; las UV para no romper costuras de textura
    const N = g.attributes.normal, U = g.attributes.uv, ancho = (N ? 3 : 0) + (U ? 2 : 0);
    let at = null; const pesos = [];
    if (ancho) {
      at = new Float32Array(n * ancho);
      if (N) pesos.push(1, 1, 1); if (U) pesos.push(2, 2);
      for (let i = 0; i < n; i++) { let c = i * ancho; if (N) { at[c++] = N.getX(i); at[c++] = N.getY(i); at[c++] = N.getZ(i); } if (U) { at[c++] = U.getX(i); at[c++] = U.getY(i); } }
    }
    // cada material (grupo) se simplifica por separado para no mezclar zonas
    const grupos = g.groups.length ? g.groups : [{ start: 0, count: idx.length, materialIndex: 0 }];
    const partes = [], nuevosGrupos = []; let total = 0;
    for (const gr of grupos) {
      const sub = idx.slice(gr.start, gr.start + gr.count - (gr.count % 3));
      const meta = Math.max(3, Math.floor((sub.length * proporcion) / 3) * 3);
      const r = sub.length < 300 ? [sub] : ancho
        ? MeshoptSimplifier.simplifyWithAttributes(sub, pos, 3, at, ancho, pesos, null, meta, errorMax, [])
        : MeshoptSimplifier.simplify(sub, pos, 3, meta, errorMax, []);
      partes.push(r[0]); nuevosGrupos.push({ start: total, count: r[0].length, materialIndex: gr.materialIndex }); total += r[0].length;
    }
    const nuevos = new Uint32Array(total); { let o2 = 0; for (const x of partes) { nuevos.set(x, o2); o2 += x.length; } }
    // quedarse solo con los vértices usados
    const mapa = new Int32Array(n).fill(-1); let m = 0;
    for (let i = 0; i < nuevos.length; i++) { const v = nuevos[i]; if (mapa[v] < 0) mapa[v] = m++; nuevos[i] = mapa[v]; }
    const orden = new Uint32Array(m); for (let v = 0; v < n; v++) if (mapa[v] >= 0) orden[mapa[v]] = v;
    const ng = new THREE.BufferGeometry();
    for (const [nombre, a] of Object.entries(g.attributes)) {
      const T = a.array.constructor, s = a.itemSize, d = new T(m * s);
      if (a.isInterleavedBufferAttribute) { for (let i = 0; i < m; i++) for (let c = 0; c < s; c++) d[i * s + c] = a.getComponent(orden[i], c); }
      else for (let i = 0; i < m; i++) for (let c = 0; c < s; c++) d[i * s + c] = a.array[orden[i] * s + c];
      ng.setAttribute(nombre, new THREE.BufferAttribute(d, s, a.normalized));
    }
    // formas de la cara (morph targets): se quedan con los mismos vértices
    for (const [nombre, lista] of Object.entries(g.morphAttributes || {})) {
      ng.morphAttributes[nombre] = lista.map((a) => {
        const sz = a.itemSize, d = new Float32Array(m * sz);
        for (let i = 0; i < m; i++) for (let c = 0; c < sz; c++) d[i * sz + c] = a.getComponent(orden[i], c);
        const na = new THREE.BufferAttribute(d, sz); na.name = a.name; return na;
      });
    }
    ng.morphTargetsRelative = g.morphTargetsRelative;
    ng.setIndex(new THREE.BufferAttribute(m > 65535 ? nuevos : new Uint16Array(nuevos), 1));
    if (g.groups.length) for (const gr of nuevosGrupos) ng.addGroup(gr.start, gr.count, gr.materialIndex);
    ng.computeBoundingBox(); ng.computeBoundingSphere();
    const dic = o.morphTargetDictionary, infl = o.morphTargetInfluences;
    o.geometry = ng; g.dispose();
    if (dic) { o.updateMorphTargets(); o.morphTargetDictionary = dic; o.morphTargetInfluences = infl; }
    despues += nuevos.length / 3;
    progreso?.((k + 1) / mallas.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  return { antes: Math.round(antes), despues: Math.round(despues) };
}

// ---------------------------------------------------------------- exportar la malla (pose actual) a OBJ / STL
// Cada vértice se calcula con la pose del momento (huesos aplicados), como una figura congelada.
function recorrerVertices(raiz, fn) {
  raiz.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  raiz.traverse((o) => {
    if (!o.isMesh || !o.visible || o.userData.esContorno) return;
    const g = o.geometry, n = g.attributes.position.count;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    const idx = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i);
    fn(o, pos, idx);
  });
}
export function objDePose(raiz, nombre = 'modelo') {
  const partes = [`# Animador · ${nombre}\n`]; let base = 1, bloque = [];
  const vaciar = () => { if (bloque.length) { partes.push(bloque.join('\n') + '\n'); bloque = []; } };
  recorrerVertices(raiz, (o, pos, idx) => {
    bloque.push('o ' + (o.name || 'malla').replace(/\s+/g, '_'));
    const U = o.geometry.attributes.uv;
    for (let i = 0; i < pos.length; i += 3) { bloque.push(`v ${pos[i].toFixed(5)} ${pos[i + 1].toFixed(5)} ${pos[i + 2].toFixed(5)}`); if (bloque.length > 50000) vaciar(); }
    if (U) for (let i = 0; i < U.count; i++) { bloque.push(`vt ${U.getX(i).toFixed(5)} ${(1 - U.getY(i)).toFixed(5)}`); if (bloque.length > 50000) vaciar(); }
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] + base, b = idx[i + 1] + base, c = idx[i + 2] + base;
      bloque.push(U ? `f ${a}/${a} ${b}/${b} ${c}/${c}` : `f ${a} ${b} ${c}`);
      if (bloque.length > 50000) vaciar();
    }
    base += pos.length / 3;
  });
  vaciar();
  return new Blob(partes, { type: 'text/plain' });
}
export function stlDePose(raiz) {
  const trozos = []; let total = 0;
  recorrerVertices(raiz, (o, pos, idx) => { trozos.push([pos, idx]); total += idx.length / 3; });
  const buf = new ArrayBuffer(84 + total * 50), dv = new DataView(buf);
  dv.setUint32(80, total, true);
  let o = 84;
  for (const [pos, idx] of trozos) for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
    for (const [k, v] of [a, b, c].entries()) { dv.setFloat32(o + 12 + k * 12, pos[v], true); dv.setFloat32(o + 16 + k * 12, pos[v + 1], true); dv.setFloat32(o + 20 + k * 12, pos[v + 2], true); }
    o += 50;
  }
  return new Blob([buf], { type: 'model/stl' });
}
