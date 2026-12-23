// Importar una animación de otro programa (BVH, FBX o GLB con esqueleto) y ponérsela al personaje abierto.
//
// Se lee el esqueleto de la animación, fotograma a fotograma, y se convierte en los mismos «puntos del cuerpo» que da
// la captura de vídeo (hombros, codos, muñecas, caderas, rodillas, tobillos, cabeza…, ya con la profundidad exacta).
// Después se usa el mismo retarget de la captura (apoyo de pies, límites de articulación, huesos del modelo): así
// funciona con cualquier personaje humanoide, aunque su esqueleto y su postura de reposo sean distintos.
import * as THREE from 'three';
import { leerArchivos } from './importarModelo.js';

export const EXT_ANIMACION = ['bvh', 'fbx', 'glb', 'gltf'];
export const ACEPTA_ANIMACION = '.bvh,.fbx,.glb,.gltf,application/octet-stream,*/*';
const ext = (n) => (n.split('.').pop() || '').toLowerCase();

// ---------- qué papel hace cada hueso del esqueleto de origen ----------
const CMU = { root: 'cadera', lowerback: 'columna', upperback: 'pecho', thorax: 'pecho', lowerneck: 'cuello', upperneck: 'cuello', head: 'cabeza',
  lclavicle: 'hombroI', lhumerus: 'brazoI', lradius: 'antebrazoI', lwrist: 'manoI', lfingers: 'indI', lthumb: 'pulgarI', lfemur: 'musloI', ltibia: 'piernaI', lfoot: 'pieI', ltoes: 'puntaI',
  rclavicle: 'hombroD', rhumerus: 'brazoD', rradius: 'antebrazoD', rwrist: 'manoD', rfingers: 'indD', rthumb: 'pulgarD', rfemur: 'musloD', rtibia: 'piernaD', rfoot: 'pieD', rtoes: 'puntaD' };
export function rolOrigen(nombre) {
  // esqueletos de Daz / Poser (lShldr, rThigh, lHand…): la l o la r pegada con mayúscula siguiente es el lado
  const daz = /^([lr])([A-Z].*)$/.exec(nombre.replace(/mixamorig\d*[:_]?/, ''));
  if (daz && !/^(root|right|left)/i.test(nombre)) nombre = (daz[1] === 'l' ? 'left' : 'right') + daz[2];
  const crudo = nombre.toLowerCase().replace(/mixamorig\d*[:_]?/, '');
  const plano = crudo.replace(/[^a-z0-9]/g, '');
  if (CMU[plano]) return CMU[plano];
  const lado = /left|izq|(^|[^a-z])l([^a-z]|$)|\.l$|_l$|(arm|leg|hand|fist|foot|shoulder|clavicle|thigh|calf|shin|toe|toes|base)l$/.test(crudo) ? 'I'
    : /right|der|(^|[^a-z])r([^a-z]|$)|\.r$|_r$|(arm|leg|hand|fist|foot|shoulder|clavicle|thigh|calf|shin|toe|toes|base)r$/.test(crudo) ? 'D' : '';
  if (/(^|[^a-z])ik([^a-z]|$)|ik[lr]?$|control|slot|roll|pole|target|helper/.test(crudo)) return '';
  if (/^hip$|hips|pelvis|cadera|^root$/.test(crudo)) return 'cadera';
  if (/thumb/.test(crudo)) return /1|base/.test(crudo) && lado ? 'pulgar' + lado : '';
  if (/index/.test(crudo)) return /1/.test(crudo) && lado ? 'ind' + lado : '';
  if (/pinky|little/.test(crudo)) return /1/.test(crudo) && lado ? 'men' + lado : '';
  if (/middle|ring|finger|end|top|tip/.test(crudo)) return '';
  if (/toe/.test(crudo)) return /end|top|tip|2/.test(crudo) || !lado ? '' : 'punta' + lado;
  if (/head|cabeza/.test(crudo)) return 'cabeza';
  if (/neck|cuello/.test(crudo)) return 'cuello';
  if (/spine2|chest|pecho|torso/.test(crudo)) return 'pecho';
  if (/spine|columna|abdomen/.test(crudo)) return 'columna';
  if (/shoulder|clavicle|collar|hombro/.test(crudo)) return lado ? 'hombro' + lado : '';
  if (/forearm|lowerarm|antebrazo/.test(crudo)) return lado ? 'antebrazo' + lado : '';
  if (/hand|mano|wrist/.test(crudo) || /^fist[lr]?$/.test(crudo)) return lado ? 'mano' + lado : '';
  if (/upleg|thigh|upperleg|muslo|femur/.test(crudo)) return lado ? 'muslo' + lado : '';
  if (/foot|pie|ankle/.test(crudo)) return lado ? 'pie' + lado : '';
  if (/leg|shin|calf|pierna|tibia/.test(crudo)) return lado ? 'pierna' + lado : '';
  if (/arm|brazo|humerus|shldr/.test(crudo)) return lado ? 'brazo' + lado : '';
  return '';
}

// ---------- BVH ----------
export function leerBVH(texto) {
  const lineas = texto.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const juntas = []; // { nombre, padre, offset, canales:[{tipo, eje}], iCanal }
  let i = 0, pila = [], total = 0;
  if (!/^HIERARCHY/i.test(lineas[i++] || '')) throw new Error('No parece un archivo BVH');
  while (i < lineas.length && !/^MOTION/i.test(lineas[i])) {
    const l = lineas[i++], p = l.split(/\s+/);
    if (/^(ROOT|JOINT)$/i.test(p[0])) { juntas.push({ nombre: p.slice(1).join('_'), padre: pila.length ? pila[pila.length - 1] : -1, offset: [0, 0, 0], canales: [], iCanal: 0 }); pila.push(juntas.length - 1); }
    else if (/^End$/i.test(p[0])) { juntas.push({ nombre: '_fin_' + juntas.length, padre: pila[pila.length - 1], offset: [0, 0, 0], canales: [], iCanal: 0, fin: true }); pila.push(juntas.length - 1); }
    else if (/^OFFSET$/i.test(p[0])) juntas[pila[pila.length - 1]].offset = [+p[1], +p[2], +p[3]];
    else if (/^CHANNELS$/i.test(p[0])) { const j = juntas[pila[pila.length - 1]]; j.iCanal = total; j.canales = p.slice(2, 2 + +p[1]).map((c) => c.toLowerCase()); total += j.canales.length; }
    else if (l === '}') pila.pop();
  }
  i++; // la línea MOTION
  const n = +(lineas[i++].split(':')[1]), dt = +(lineas[i++].split(':')[1]);
  if (!(n > 0) || !(dt > 0)) throw new Error('El BVH no tiene fotogramas');
  const datos = new Float32Array(n * total);
  for (let k = 0; k < n; k++) { const v = (lineas[i + k] || '').split(/\s+/).map(Number); for (let c = 0; c < total; c++) datos[k * total + c] = v[c] || 0; }
  // cinemática directa: posición y giro en el mundo de cada junta en cada fotograma
  const nj = juntas.length, pos = new Float32Array(n * nj * 3), rot = new Float32Array(n * nj * 4), restoRot = new Float32Array(nj * 4), restoP = new Float32Array(nj * 3);
  const e = new THREE.Euler(), q = new THREE.Quaternion(), qp = new THREE.Quaternion(), v = new THREE.Vector3(), vp = new THREE.Vector3();
  const orden = (j) => j.canales.filter((c) => c.endsWith('rotation')).map((c) => c[0].toUpperCase()).join('');
  for (let k = -1; k < n; k++) { // k = -1: la postura de reposo (todos los giros a cero)
    for (let ji = 0; ji < nj; ji++) {
      const j = juntas[ji]; let px = j.offset[0], py = j.offset[1], pz = j.offset[2]; const r = [0, 0, 0];
      if (k >= 0) j.canales.forEach((c, ci) => {
        const x = datos[k * total + j.iCanal + ci];
        if (c === 'xposition') px += x; else if (c === 'yposition') py += x; else if (c === 'zposition') pz += x;
        else if (c === 'xrotation') r[0] = x * Math.PI / 180; else if (c === 'yrotation') r[1] = x * Math.PI / 180; else if (c === 'zrotation') r[2] = x * Math.PI / 180;
      });
      const o = orden(j);
      if (o.length === 3) { e.set(r[0], r[1], r[2], o); q.setFromEuler(e); } else q.identity();
      if (j.padre >= 0) {
        const b = k * nj + j.padre;
        if (k < 0) { qp.fromArray(restoRot, j.padre * 4); vp.set(restoP[j.padre * 3], restoP[j.padre * 3 + 1], restoP[j.padre * 3 + 2]); }
        else { qp.fromArray(rot, b * 4); vp.fromArray(pos, b * 3); }
        v.set(px, py, pz).applyQuaternion(qp).add(vp); q.premultiply(qp);
      } else v.set(px, py, pz);
      if (k < 0) { restoRot[ji * 4] = q.x; restoRot[ji * 4 + 1] = q.y; restoRot[ji * 4 + 2] = q.z; restoRot[ji * 4 + 3] = q.w; restoP[ji * 3] = v.x; restoP[ji * 3 + 1] = v.y; restoP[ji * 3 + 2] = v.z; }
      else { q.toArray(rot, (k * nj + ji) * 4); v.toArray(pos, (k * nj + ji) * 3); }
    }
  }
  // los BVH de la CMU empiezan con un fotograma en T (todos los giros a cero): no es parte del movimiento
  let inicio = 0, giroMax = 0;
  for (const j of juntas) j.canales.forEach((c, ci) => { if (c.endsWith('rotation') && j.padre >= 0) giroMax = Math.max(giroMax, Math.abs(datos[j.iCanal + ci])); });
  if (n > 8 && giroMax < 1) inicio = 1;
  return { tipo: 'bvh', nombre: '', fps: 1 / dt, n, inicio, juntas, pos, rot, restoP, restoRot, nj };
}

// ---------- FBX / GLB: se muestrea el clip con un AnimationMixer ----------
export async function leerEsqueletoAnimado(archivo) {
  const r = await leerArchivos([archivo]);
  return r; // { raiz, animaciones }
}

// Devuelve un «reloj» uniforme para los dos orígenes: n fotogramas a fps, y por fotograma/junta posición y giro (mundo)
function muestrearClip(raiz, clip, tFin) {
  const nombres = new Set(clip.tracks.map((t) => t.name.split('.')[0]));
  const nodos = [];
  raiz.updateMatrixWorld(true);
  raiz.traverse((o) => { if (o.isBone || nombres.has(o.name)) if (!nodos.includes(o)) nodos.push(o); });
  const nj = nodos.length;
  const reposoQ = new Float32Array(nj * 4), reposoP = new Float32Array(nj * 3);
  const q = new THREE.Quaternion(), p = new THREE.Vector3();
  nodos.forEach((o, i) => { o.getWorldQuaternion(q).toArray(reposoQ, i * 4); o.getWorldPosition(p).toArray(reposoP, i * 3); });
  const mixer = new THREE.AnimationMixer(raiz), accion = mixer.clipAction(clip); accion.play();
  return {
    nj, nombres: nodos.map((o) => o.name), reposoQ, reposoP,
    padres: nodos.map((o) => { for (let a = o.parent; a; a = a.parent) { const k = nodos.indexOf(a); if (k >= 0) return k; } return -1; }),
    en(t, posOut, rotOut) {
      mixer.setTime(Math.min(t, clip.duration)); raiz.updateMatrixWorld(true);
      nodos.forEach((o, i) => { o.getWorldPosition(p).toArray(posOut, i * 3); o.getWorldQuaternion(q).toArray(rotOut, i * 4); });
    },
  };
}

// ---------- de esqueleto a puntos del cuerpo (como los que da el detector) ----------
const IDX = { nariz: 0, ojoI: 2, ojoD: 5, orejaI: 7, orejaD: 8, bocaI: 9, bocaD: 10, hombroI: 11, hombroD: 12, codoI: 13, codoD: 14, munecaI: 15, munecaD: 16,
  menI: 17, menD: 18, indI: 19, indD: 20, pulgI: 21, pulgD: 22, caderaI: 23, caderaD: 24, rodillaI: 25, rodillaD: 26, tobilloI: 27, tobilloD: 28, talonI: 29, talonD: 30, puntaI: 31, puntaD: 32 };

// Reconoce un esqueleto humano por su forma, sin mirar los nombres: la cadera es la junta de la que salen dos
// piernas (que bajan) y la columna (que sube); en la columna se abren los dos brazos (que se alejan de lado) y el cuello.
// Se supone la postura de reposo de pie con Y hacia arriba (o Z) y el personaje mirando a +Z (o -Y); la izquierda es +X.
export function rolesPorForma(fuente) {
  const n = fuente.nj, hijos = Array.from({ length: n }, () => []);
  fuente.padres.forEach((p, i) => { if (p >= 0) hijos[p].push(i); });
  const P = (i) => new THREE.Vector3(fuente.reposoP[i * 3], fuente.reposoP[i * 3 + 1], fuente.reposoP[i * 3 + 2]);
  const sub = (i) => { const l = [i]; for (let k = 0; k < l.length; k++) l.push(...hijos[l[k]]); return l; };
  // eje vertical: el que más separa la cabeza de los pies. Se prueba Y y Z.
  const todos = [...Array(n).keys()];
  const rango = (eje) => { const v = todos.map((i) => P(i).getComponent(eje)); return Math.max(...v) - Math.min(...v); };
  const arriba = rango(2) > rango(1) * 1.2 ? 2 : 1;
  const alto = (i) => P(i).getComponent(arriba);
  const altoTotal = rango(arriba) || 1;
  // la cadera: la primera junta (desde la raíz) con tres o más ramas que no sean solo dedos
  const raices = todos.filter((i) => fuente.padres[i] < 0);
  let cadera = -1;
  const buscar = [...raices];
  while (buscar.length && cadera < 0) {
    const i = buscar.shift(), h = hijos[i].filter((c) => sub(c).length > 2);
    if (h.length >= 3) cadera = i; else buscar.push(...h);
  }
  if (cadera < 0) { rolesPorForma.motivo = 'sin cadera'; return null; }
  const ramas = hijos[cadera].filter((c) => sub(c).length > 2);
  const bajan = (c) => Math.min(...sub(c).map(alto));
  const ordenadas = [...ramas].sort((a, b) => bajan(a) - bajan(b)); // las que llegan más abajo primero: las piernas
  const piernas = ordenadas.slice(0, 2), columna = ordenadas[ordenadas.length - 1];
  if (bajan(piernas[0]) > alto(cadera) - 0.15 * altoTotal) { rolesPorForma.motivo = 'las piernas no bajan'; return null; }
  // hacia dónde mira: de los pies a los dedos de los pies; sin ellos, +Z (con Y arriba) o -Y (con Z arriba)
  const cad0 = (i, max) => { const c = [i]; while (c.length < max) { const h = hijos[c[c.length - 1]]; if (!h.length) break; c.push(h.sort((x, y) => sub(y).length - sub(x).length)[0]); } return c; };
  const vArriba = new THREE.Vector3(); vArriba.setComponent(arriba, 1);
  // cadena de una pierna: muslo, pierna, pie, dedos (un primer hueso corto pegado a la cadera, como el glúteo de Daz, no cuenta)
  const cadenaPierna = (p) => { let c = cad0(p, 5); if (c.length >= 5 && P(c[0]).distanceTo(P(c[1])) < 0.45 * P(c[1]).distanceTo(P(c[2]))) c = c.slice(1); return c; };
  const cadenasP = piernas.map(cadenaPierna);
  let adelante = new THREE.Vector3();
  for (const c of cadenasP) if (c.length >= 4) adelante.add(P(c[3]).sub(P(c[2])));
  adelante.addScaledVector(vArriba, -adelante.dot(vArriba)); // solo la parte horizontal
  if (adelante.lengthSq() < 1e-8) adelante = arriba === 1 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, -1, 0);
  const izqV = new THREE.Vector3().crossVectors(vArriba, adelante.normalize()); // la izquierda del personaje
  const esIzq = (i) => P(i).sub(P(cadera)).dot(izqV) > 0;
  const lateral = [0, 1, 2].filter((e) => e !== arriba).sort((a, b) => Math.abs(izqV.getComponent(b)) - Math.abs(izqV.getComponent(a)))[0];
  const cadena = (i, max) => { const c = [i]; while (c.length < max) { const h = hijos[c[c.length - 1]].filter((k) => sub(k).length >= 1); if (!h.length) break; c.push(h.sort((a, b) => sub(b).length - sub(a).length)[0]); } return c; };
  const roles = { cadera };
  cadenasP.forEach((c) => { const L = esIzq(c[0]) ? 'I' : 'D'; roles['muslo' + L] = c[0]; roles['pierna' + L] = c[1]; roles['pie' + L] = c[2]; if (c[3] !== undefined) roles['punta' + L] = c[3]; });
  // columna: se sigue hasta la junta que abre dos brazos y el cuello
  let i = columna, pecho = -1;
  for (let paso = 0; paso < 12 && pecho < 0; paso++) {
    const h = hijos[i].filter((c) => sub(c).length > 2);
    if (h.length >= 3) pecho = i; else if (h.length === 1) i = h[0]; else break;
  }
  if (pecho < 0) { rolesPorForma.motivo = 'sin pecho'; return null; }
  const ramasP = hijos[pecho].filter((c) => sub(c).length > 2);
  const lat = (c) => Math.abs(Math.max(...sub(c).map((k) => P(k).getComponent(lateral))) - P(pecho).getComponent(lateral)) + Math.abs(Math.min(...sub(c).map((k) => P(k).getComponent(lateral))) - P(pecho).getComponent(lateral));
  const porLado = [...ramasP].sort((a, b) => lat(b) - lat(a)), brazos = porLado.slice(0, 2), cuello = porLado[2];
  for (const br of brazos) {
    const L = esIzq(br) ? 'I' : 'D'; let c = cadena(br, 5);
    // un primer hueso corto, pegado al pecho, es la clavícula
    if (c.length >= 4 && P(c[0]).distanceTo(P(c[1])) < 0.45 * P(c[1]).distanceTo(P(c[2]))) c = c.slice(1);
    roles['brazo' + L] = c[0]; roles['antebrazo' + L] = c[1]; roles['mano' + L] = c[2];
  }
  if (cuello !== undefined) { const c = cadena(cuello, 3); roles.cabeza = c.length >= 2 ? c[1] : c[0]; roles.cuello = c[0]; }
  return roles;
}

// fuente: { nj, nombres, reposoP, reposoQ (mundo), muestra(t) -> { pos, rot } }
function aPuntos(fuente, { fps, maxF, inicio = 0 }) {
  const roles = {}; // rol -> índice de la junta (la primera que lo tenga; los dedos y los dedos de los pies, la primera)
  fuente.nombres.forEach((nom, i) => { const r = rolOrigen(nom); if (r && roles[r] === undefined) roles[r] = i; });
  const NECESARIOS = ['cadera', 'cabeza', 'brazoI', 'brazoD', 'antebrazoI', 'antebrazoD', 'manoI', 'manoD', 'musloI', 'musloD', 'piernaI', 'piernaD', 'pieI', 'pieD'];
  let falta = NECESARIOS.filter((r) => roles[r] === undefined);
  if (falta.length && fuente.padres) { // nombres raros: se reconocen por la forma del esqueleto (tronco con dos piernas y dos brazos)
    const t = rolesPorForma(fuente);
    if (t) for (const [r, i] of Object.entries(t)) if (roles[r] === undefined || falta.length > 3) roles[r] = i;
    falta = NECESARIOS.filter((r) => roles[r] === undefined);
  }
  if (falta.length) {
    const huesos = fuente.nombres.filter((n) => !/^_fin_/.test(n)).slice(0, 14).join(', ');
    throw new Error(`No reconozco el esqueleto de la animación (faltan: ${falta.join(', ')}). Huesos que trae: ${huesos}${fuente.nombres.length > 14 ? '…' : ''}. Necesita un esqueleto humano con cadera, brazos y piernas.`);
  }
  const R = (r) => fuente.reposoP.subarray(roles[r] * 3, roles[r] * 3 + 3);
  const rp = (r) => new THREE.Vector3(...R(r));
  const centroReposo = rp('musloI').add(rp('musloD')).multiplyScalar(0.5);
  // ejes del personaje en reposo: izquierda, arriba y adelante (en las coordenadas del esqueleto de origen)
  const izq = rp('musloI').sub(rp('musloD')).normalize();
  let arriba = rp('cabeza').sub(centroReposo); arriba.sub(izq.clone().multiplyScalar(arriba.dot(izq))).normalize();
  const adelante = new THREE.Vector3().crossVectors(izq, arriba).normalize();
  // tamaño: de la cadera al tobillo mide 0,9 m en el modelo de referencia del detector
  const escala = 0.9 / Math.max(1e-6, (rp('pieI').distanceTo(rp('musloI')) + rp('pieD').distanceTo(rp('musloD'))) / 2);
  const aCanon = (v) => new THREE.Vector3(v.dot(izq), v.dot(arriba), v.dot(adelante));
  const deCanon = (v) => izq.clone().multiplyScalar(v.x).add(arriba.clone().multiplyScalar(v.y)).add(adelante.clone().multiplyScalar(v.z));
  const qReposo = (r) => new THREE.Quaternion().fromArray(fuente.reposoQ, roles[r] * 4);
  const cuadros = [];
  const total = Math.min(maxF, Math.max(2, Math.floor((fuente.duracion - inicio) * fps) + 1)); // «inicio»: segundo de la animación donde se empieza
  const pos = new Float32Array(fuente.nj * 3), rot = new Float32Array(fuente.nj * 4);
  const qa = new THREE.Quaternion(), qd = new THREE.Quaternion(), v = new THREE.Vector3();
  for (let k = 0; k < total; k++) {
    fuente.muestra(inicio + k / fps, pos, rot);
    const P = (r) => new THREE.Vector3(pos[roles[r] * 3], pos[roles[r] * 3 + 1], pos[roles[r] * 3 + 2]);
    const centro = P('musloI').add(P('musloD')).multiplyScalar(0.5);
    const C = (vec) => aCanon(vec.clone().sub(centro)).multiplyScalar(escala); // metros, con el centro de las caderas en el origen
    // giro de una junta respecto a su reposo, aplicado a un vector en coordenadas del personaje
    const girado = (r, vecCanon) => { qa.fromArray(rot, roles[r] * 4); qd.copy(qa).multiply(qReposo(r).invert()); return aCanon(v.copy(deCanon(vecCanon)).applyQuaternion(qd)); };
    const pt = {};
    for (const L of ['I', 'D']) {
      const lado = L === 'I' ? 1 : -1;
      pt['hombro' + L] = C(P('brazo' + L)); pt['codo' + L] = C(P('antebrazo' + L)); pt['muneca' + L] = C(P('mano' + L));
      pt['cadera' + L] = C(P('muslo' + L)); pt['rodilla' + L] = C(P('pierna' + L)); pt['tobillo' + L] = C(P('pie' + L));
      // nudillos: con huesos de dedos, los reales; si no, a partir del giro de la mano (el índice hacia delante con la palma abajo)
      const muneca = pt['muneca' + L], giroMano = (vv) => girado('mano' + L, vv);
      const largo = 0.085, ind = roles['ind' + L] !== undefined ? C(P('ind' + L)) : null, men = roles['men' + L] !== undefined ? C(P('men' + L)) : null;
      if (ind && men && ind.distanceTo(men) > 0.01) { pt['ind' + L] = ind; pt['men' + L] = men; }
      else {
        const dir = pt['muneca' + L].clone().sub(pt['codo' + L]).normalize(); // la mano sigue la dirección del antebrazo
        const lat = giroMano(new THREE.Vector3(0, 0, 1)); // hacia delante de la mano en reposo
        pt['ind' + L] = muneca.clone().addScaledVector(dir, largo).addScaledVector(lat, 0.022);
        pt['men' + L] = muneca.clone().addScaledVector(dir, largo * 0.85).addScaledVector(lat, -0.022);
      }
      pt['pulg' + L] = muneca.clone().lerp(pt['ind' + L], 0.5);
      // pie: de un talón (justo debajo y detrás del tobillo) a la punta (los dedos o, sin ellos, hacia delante según el giro del pie)
      const tob = pt['tobillo' + L], punta = roles['punta' + L] !== undefined ? C(P('punta' + L)) : tob.clone().add(girado('pie' + L, new THREE.Vector3(0, -0.04, 0.13)));
      const horiz = new THREE.Vector3(punta.x - tob.x, 0, punta.z - tob.z);
      pt['punta' + L] = punta;
      pt['talon' + L] = new THREE.Vector3(tob.x - horiz.x * 0.4, tob.y - 0.07, tob.z - horiz.z * 0.4);
    }
    // cabeza: orejas, ojos, boca y nariz alrededor de la cabeza, giradas como ella
    const H = C(P('cabeza')), cara = { orejaI: [0.075, 0.1, 0], orejaD: [-0.075, 0.1, 0], ojoI: [0.032, 0.115, 0.085], ojoD: [-0.032, 0.115, 0.085],
      bocaI: [0.02, 0.055, 0.085], bocaD: [-0.02, 0.055, 0.085], nariz: [0, 0.09, 0.105] };
    for (const [nom, o] of Object.entries(cara)) pt[nom] = H.clone().add(girado('cabeza', new THREE.Vector3(...o)));
    // al formato del detector: x a la derecha de la imagen, y hacia abajo, z alejándose (mediapipe)
    const mundo = [], img = [];
    const relleno = pt.nariz;
    for (let j = 0; j < 33; j++) {
      const nom = Object.keys(IDX).find((n) => IDX[n] === j), c = (nom && pt[nom]) || relleno;
      mundo.push({ x: c.x, y: -c.y, z: -c.z, v: 1 });
      img.push({ x: 0.5 + c.x * 0.3, y: 0.62 - c.y * 0.3 });
    }
    cuadros.push({ mundo, img, manoI: null, manoD: null });
  }
  return { cuadros, fps, aspecto: 1, detectados: cuadros.length, recortado: Math.floor((fuente.duracion - inicio) * fps) + 1 > maxF, exacto: true, huesosUsados: Object.fromEntries(Object.entries(roles).map(([r, i]) => [r, fuente.nombres[i]])) };
}

// ---------- API ----------
// Lista los clips de un FBX/GLB (un BVH tiene uno solo). Devuelve { raiz, clips } o { bvh }
export async function abrirAnimacion(archivo) {
  const e = ext(archivo.name);
  if (!EXT_ANIMACION.includes(e)) throw new Error('Elige un archivo .bvh, .fbx o .glb con una animación');
  if (e === 'bvh') { const b = leerBVH(await archivo.text()); b.nombre = archivo.name.replace(/\.bvh$/i, ''); return { bvh: b, clips: [{ name: b.nombre, duration: b.n / b.fps }] }; }
  const { raiz, animaciones } = await leerArchivos([archivo]);
  const clips = (animaciones || []).filter((c) => c.duration > 0.1 && c.tracks.length);
  if (!clips.length) throw new Error('Ese archivo no trae ninguna animación');
  return { raiz, clips, todos: animaciones };
}

// Convierte la animación elegida en puntos del cuerpo listos para aplicarCaptura
export function animacionAPuntos(abierta, indice, { fps, maxF, inicio = 0 }) {
  if (abierta.bvh) {
    const b = abierta.bvh, nj = b.nj;
    const reposoP = b.restoP.slice(0, nj * 3), reposoQ = b.restoRot.slice(0, nj * 4);
    const ini = b.inicio || 0;
    const fuente = { nj, nombres: b.juntas.map((j) => j.nombre), padres: b.juntas.map((j) => j.padre), reposoP, reposoQ, duracion: (b.n - ini) / b.fps,
      muestra(t, posOut, rotOut) { const k = Math.min(b.n - 1, ini + Math.round(t * b.fps)); posOut.set(b.pos.subarray(k * nj * 3, (k + 1) * nj * 3)); rotOut.set(b.rot.subarray(k * nj * 4, (k + 1) * nj * 4)); } };
    return aPuntos(fuente, { fps, maxF, inicio });
  }
  const clip = abierta.clips[indice];
  const m = muestrearClip(abierta.raiz, clip);
  const fuente = { nj: m.nj, nombres: m.nombres, padres: m.padres, reposoP: m.reposoP, reposoQ: m.reposoQ, duracion: clip.duration, muestra: (t, p, r) => m.en(t, p, r) };
  return aPuntos(fuente, { fps, maxF, inicio });
}
