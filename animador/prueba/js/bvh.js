// Exportar la animación del esqueleto a BVH (Biovision Hierarchy), el formato estándar de captura de movimiento:
// lo abren Blender, MotionBuilder, Cascadeur, Unity (con conversor), iClone, etc.
//
// En BVH la pose de reposo es la de todos los giros a cero y cada articulación mide sus giros en ejes alineados
// con el mundo. Por eso: los desplazamientos (OFFSET) son las distancias en reposo medidas en el mundo y cada
// giro es el giro del hueso respecto a su reposo, quitándole el de su padre.
import * as THREE from 'three';

const n3 = (v) => v.toFixed(4);
const n2 = (v) => v.toFixed(3);

// huesos: [{ obj, esRaiz, restoMundo }] en orden de padre a hijo · pose(fr) coloca el esqueleto en ese fotograma
export function crearBVH({ huesos, pose, reposo, fotogramas, fps, escala = 100 }) {
  const lista = huesos.filter((h) => h.obj.isBone || h.obj.isObject3D);
  const porObj = new Map(lista.map((h) => [h.obj, h]));
  const padreDe = (h) => { let o = h.obj.parent; while (o && !porObj.has(o)) o = o.parent; return o ? porObj.get(o) : null; };
  const hijos = new Map(lista.map((h) => [h, []]));
  const raices = [];
  for (const h of lista) { const p = padreDe(h); if (p) hijos.get(p).push(h); else raices.push(h); }
  // con varias raíces se queda la que tiene más descendientes (el esqueleto principal)
  const cuenta = (h) => 1 + hijos.get(h).reduce((s, c) => s + cuenta(c), 0);
  const raiz = raices.sort((a, b) => cuenta(b) - cuenta(a))[0];
  if (!raiz) throw new Error('El modelo no tiene esqueleto');

  reposo();
  const W = (h) => h.obj.getWorldPosition(new THREE.Vector3());
  const posReposo = new Map(lista.map((h) => [h, W(h)]));
  const qReposo = new Map(lista.map((h) => [h, h.obj.getWorldQuaternion(new THREE.Quaternion())]));
  const nombres = new Map(), usados = new Set();
  for (const h of lista) {
    let n = (h.nombre || h.obj.name || 'hueso').replace(/^mixamorig\d*[:_]/, '').replace(/[^\w]/g, '_') || 'hueso';
    let m = n, i = 2; while (usados.has(m)) m = n + '_' + i++;
    usados.add(m); nombres.set(h, m);
  }
  // jerarquía
  const orden = [];
  let txt = 'HIERARCHY\n';
  const escribir = (h, nivel) => {
    const t = '\t'.repeat(nivel), p = padreDe(h);
    const off = p ? posReposo.get(h).clone().sub(posReposo.get(p)).multiplyScalar(escala) : new THREE.Vector3();
    txt += `${t}${h === raiz ? 'ROOT' : 'JOINT'} ${nombres.get(h)}\n${t}{\n${t}\tOFFSET ${n3(off.x)} ${n3(off.y)} ${n3(off.z)}\n`;
    txt += h === raiz ? `${t}\tCHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation\n` : `${t}\tCHANNELS 3 Zrotation Xrotation Yrotation\n`;
    orden.push(h);
    const hs = hijos.get(h);
    if (hs.length) for (const c of hs) escribir(c, nivel + 1);
    else { // punta: medio hueso más en la dirección del anterior
      const d = p ? posReposo.get(h).clone().sub(posReposo.get(p)).multiplyScalar(escala * 0.5) : new THREE.Vector3(0, 5, 0);
      txt += `${t}\tEnd Site\n${t}\t{\n${t}\t\tOFFSET ${n3(d.x)} ${n3(d.y)} ${n3(d.z)}\n${t}\t}\n`;
    }
    txt += `${t}}\n`;
  };
  escribir(raiz, 0);
  // movimiento
  txt += `MOTION\nFrames: ${fotogramas}\nFrame Time: ${(1 / fps).toFixed(6)}\n`;
  const e = new THREE.Euler(), q = new THREE.Quaternion(), delta = new Map();
  for (let fr = 0; fr < fotogramas; fr++) {
    pose(fr);
    for (const h of orden) delta.set(h, h.obj.getWorldQuaternion(new THREE.Quaternion()).multiply(qReposo.get(h).clone().invert()));
    const fila = [];
    for (const h of orden) {
      const p = padreDe(h);
      q.copy(delta.get(h));
      if (p) q.premultiply(delta.get(p).clone().invert());
      e.setFromQuaternion(q, 'ZXY');
      if (h === raiz) { const w = W(h).multiplyScalar(escala); fila.push(n3(w.x), n3(w.y), n3(w.z)); }
      fila.push(n2(e.z * 180 / Math.PI), n2(e.x * 180 / Math.PI), n2(e.y * 180 / Math.PI));
    }
    txt += fila.join(' ') + '\n';
  }
  reposo();
  return { texto: txt, huesos: orden.length };
}
