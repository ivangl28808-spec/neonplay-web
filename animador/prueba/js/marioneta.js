// Marioneta con huesos: piezas (imágenes) unidas en jerarquía, cada una con su punto de giro.
// Cada pieza tiene una pose base (montaje) y una pista de claves {f, x, y, rot, esc, curva};
// entre claves se interpola. Las posiciones son del punto de giro en el espacio del padre
// (en el lienzo si no tiene padre). Los ángulos van en grados.
// Opcional por pieza: límite de giro [min, max] respecto a la pose base, dibujos alternativos
// (variantes) que cambian en ciertos fotogramas, y "punta" (extremo del hueso, en local).

const RAD = Math.PI / 180;

// ---------- matrices [a, b, c, d, e, f] ----------
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const inv = (m) => {
  const det = m[0] * m[3] - m[1] * m[2] || 1e-9;
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
};
export const punto = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
export const local = (p) => {
  const c = Math.cos(p.rot * RAD) * p.esc, s = Math.sin(p.rot * RAD) * p.esc;
  return [c, s, -s, c, p.x, p.y];
};
export function descomponer(m) {
  return { x: m[4], y: m[5], rot: Math.atan2(m[1], m[0]) / RAD, esc: Math.hypot(m[0], m[1]) };
}

// ---------- curvas de movimiento ----------
export const CURVAS = [
  ['suave', 'Suave (arranca y frena)'], ['lineal', 'Lineal (velocidad constante)'], ['entrada', 'Arranque lento'],
  ['salida', 'Frenado lento'], ['rebote', 'Se pasa y vuelve (rebote)'], ['paso', 'Mantener (salto brusco)'],
];
function curva(nombre, t) {
  switch (nombre) {
    case 'lineal': return t;
    case 'entrada': return t * t * t;
    case 'salida': return 1 - (1 - t) ** 3;
    case 'rebote': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; }
    case 'paso': return 0;
    default: return t * t * (3 - 2 * t);
  }
}

// ---------- claves ----------
export function poseEn(pieza, f, conClaves = true) {
  const pista = pieza.claves;
  if (!conClaves || !pista?.length) return pieza.base;
  if (f <= pista[0].f) return pista[0];
  const u = pista[pista.length - 1];
  if (f >= u.f) return u;
  let i = 0;
  while (pista[i + 1].f < f) i++;
  const a = pista[i], b = pista[i + 1];
  if (a.f === f) return a;
  const t = curva(a.curva, (f - a.f) / (b.f - a.f));
  const mezcla = (k) => a[k] + (b[k] - a[k]) * t;
  return { x: mezcla('x'), y: mezcla('y'), rot: mezcla('rot'), esc: mezcla('esc') };
}

export function claveEn(pieza, f) { return pieza.claves?.find((c) => c.f === f) || null; }

export function ponerClave(pieza, f, pose, curvaNueva) {
  pieza.claves ||= [];
  const previa = claveEn(pieza, f);
  const nueva = { f, x: pose.x, y: pose.y, rot: limitarGiro(pieza, pose.rot), esc: pose.esc, curva: curvaNueva || previa?.curva || 'suave' };
  if (previa) Object.assign(previa, nueva);
  else { pieza.claves.push(nueva); pieza.claves.sort((a, b) => a.f - b.f); }
}

export function quitarClave(pieza, f) {
  if (pieza.claves) pieza.claves = pieza.claves.filter((c) => c.f !== f);
}

export function limitarGiro(p, rot) {
  if (!p.limite) return rot;
  return Math.max(p.base.rot + p.limite[0], Math.min(p.base.rot + p.limite[1], rot));
}

// dibujo alternativo que toca en el fotograma f (0 = el principal)
export function varianteEn(p, f) {
  let v = 0;
  for (const c of p.cambios || []) { if (c.f <= f) v = c.v; else break; }
  return v > (p.variantes?.length || 0) ? 0 : v;
}
export const claveImagen = (p, v) => (v ? `${p.id}:${v}` : p.id);
export const pivoteDe = (p, v) => (v ? p.variantes[v - 1].pivote : p.pivote);
export const medidasDe = (p, v) => (v ? p.variantes[v - 1] : p);

// Matrices de mundo de todas las piezas en el fotograma f. "cambios" sustituye poses (arrastres, IK).
export function matrices(M, f, conClaves = true, cambios = null) {
  const porId = new Map(M.piezas.map((p) => [p.id, p]));
  const hechas = new Map();
  const calc = (p, guarda = 0) => {
    if (hechas.has(p.id)) return hechas.get(p.id);
    const pose = cambios?.get(p.id) || poseEn(p, f, conClaves);
    let m = local(pose);
    const padre = p.padre && porId.get(p.padre);
    if (padre && guarda < 60) m = mul(calc(padre, guarda + 1), m);
    hechas.set(p.id, m);
    return m;
  };
  M.piezas.forEach((p) => calc(p));
  return hechas;
}

export function renderizar(ctx, M, f, imagenes, o = {}) {
  const conClaves = o.conClaves !== false;
  const ms = matrices(M, f, conClaves, o.cambios);
  ctx.save();
  for (const p of M.piezas) {
    if (p.oculta) continue;
    const v = conClaves ? varianteEn(p, f) : 0;
    const img = imagenes.get(claveImagen(p, v)) || imagenes.get(p.id);
    if (!img) continue;
    const pv = img === imagenes.get(p.id) ? p.pivote : pivoteDe(p, v);
    ctx.setTransform(...(o.base ? mul(o.base, ms.get(p.id)) : ms.get(p.id)));
    ctx.drawImage(img, -pv.x, -pv.y);
  }
  ctx.restore();
  return ms;
}

// ¿Qué pieza hay en (x, y)? La de más arriba que tenga píxeles ahí (las bloqueadas no cuentan).
export function piezaEn(M, ms, alfas, x, y, f = 0, conClaves = false) {
  for (let i = M.piezas.length - 1; i >= 0; i--) {
    const p = M.piezas[i];
    if (p.oculta || p.bloqueada) continue;
    const v = conClaves ? varianteEn(p, f) : 0;
    const pv = pivoteDe(p, v), md = medidasDe(p, v);
    const q = punto(inv(ms.get(p.id)), x, y);
    const lx = Math.floor(q.x + pv.x), ly = Math.floor(q.y + pv.y);
    if (lx < 0 || ly < 0 || lx >= md.w || ly >= md.h) continue;
    const a = alfas.get(claveImagen(p, v)) || alfas.get(p.id);
    if (!a || a[ly * md.w + lx] > 20) return p;
  }
  return null;
}

export function descendientes(M, id) {
  const s = new Set([id]);
  let cambio = true;
  while (cambio) { cambio = false; for (const p of M.piezas) if (p.padre && s.has(p.padre) && !s.has(p.id)) { s.add(p.id); cambio = true; } }
  s.delete(id);
  return s;
}

// La cadena que cuelga de una pieza siguiendo siempre a su primera hija (colas, tentáculos, pelo)
export function cadenaDesde(M, id) {
  const lista = [];
  let p = M.piezas.find((x) => x.id === id);
  while (p && lista.length < 40) { lista.push(p); p = M.piezas.find((x) => x.padre === p.id); }
  return lista;
}

// IK por CCD: gira la pieza y hasta "niveles" antepasados para que el punto agarrado (en coordenadas
// locales de la pieza) llegue al objetivo. Respeta los límites de giro. Devuelve las poses nuevas.
export function resolverIK(M, f, pieza, agarre, objetivo, niveles = 2) {
  const porId = new Map(M.piezas.map((p) => [p.id, p]));
  const cadena = [];
  let p = pieza;
  while (p && cadena.length <= niveles) { cadena.push(p); p = p.padre ? porId.get(p.padre) : null; }
  if (cadena.length > 1 && !cadena[cadena.length - 1].padre) cadena.pop(); // la raíz no gira con IK
  const cambios = new Map(cadena.map((q) => [q.id, { ...poseEn(q, f) }]));
  for (let it = 0; it < 14; it++) {
    for (const q of cadena) {
      const ms = matrices(M, f, true, cambios);
      const e = punto(ms.get(pieza.id), agarre.x, agarre.y);
      const j = punto(ms.get(q.id), 0, 0);
      if (Math.hypot(e.x - objetivo.x, e.y - objetivo.y) < 0.5) return cambios;
      let giro = (Math.atan2(objetivo.y - j.y, objetivo.x - j.x) - Math.atan2(e.y - j.y, e.x - j.x)) / RAD;
      giro = ((giro + 540) % 360) - 180;
      const mm = ms.get(q.id);
      if (mm[0] * mm[3] - mm[1] * mm[2] < 0) giro = -giro;
      const pose = cambios.get(q.id);
      pose.rot = limitarGiro(q, pose.rot + giro * 0.8);
    }
  }
  return cambios;
}

// Punto del extremo de una pieza (su "punta") en el mundo
export function puntaEnMundo(p, ms) {
  const t = p.punta || { x: 0, y: (p.h - p.pivote.y) * 0.85 };
  return punto(ms.get(p.id), t.x, t.y);
}
