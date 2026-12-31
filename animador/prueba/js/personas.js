// Seguimiento de varias personas en un vídeo: quién es quién fotograma a fotograma, también cuando se cruzan.
// Sin dependencias (se puede probar en Node). El detector da, en cada fotograma, una lista de esqueletos sin nombre;
// aquí se reparten entre las personas elegidas («pistas») comparando
//   · el esqueleto entero con el del fotograma anterior (un cruce no cambia dónde estaba cada articulación hace 40 ms),
//   · el color de la ropa en el torso (para cuando dos esqueletos se solapan casi del todo).
// Cada pista guarda su último esqueleto, su velocidad y su color medio.

export const MAX_PERSONAS = 3;
const TORSO = [11, 12, 23, 24];

export const centroCaderas = (lm) => ({ x: (lm[23].x + lm[24].x) / 2, y: (lm[23].y + lm[24].y) / 2 });
export function cajaDe(lm) {
  const xs = lm.map((p) => p.x), ys = lm.map((p) => p.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
const largoTronco = (lm, asp) => {
  const m = (a, b) => ({ x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2 });
  const h = m(11, 12), c = m(23, 24);
  return Math.max(0.04, Math.hypot((h.x - c.x) * asp, h.y - c.y));
};

// ¿es una persona de verdad y no una pared, el suelo o un trozo de cuerpo? Se miran proporciones y qué se ve.
// Devuelve un nivel: 0 = no, 1 = plausible (cuerpo con torso y proporciones razonables, aunque lejos o a medias tapado),
// 2 = firme (cuerpo casi entero, bien visible). El seguimiento de alguien ya elegido usa plausible(…, false): acepta poses raras.
export function nivelPlausible(lm, asp) {
  const v = (i) => lm[i].v ?? 1, dentro = (i) => lm[i].x > -0.05 && lm[i].x < 1.05 && lm[i].y > -0.05 && lm[i].y < 1.05;
  const vm = lm.reduce((a, p) => a + (p.v ?? 1), 0) / lm.length;
  if (!TORSO.every((i) => v(i) >= 0.35) || vm < 0.3 || !TORSO.every(dentro)) return 0;
  const m = (a, b) => ({ x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2 });
  const h = m(11, 12), c = m(23, 24), Lt = Math.hypot((h.x - c.x) * asp, h.y - c.y);
  if (Lt < 0.03) return 0; // un «torso» de unos pocos píxeles es ruido
  const Ws = Math.hypot((lm[11].x - lm[12].x) * asp, lm[11].y - lm[12].y);
  if (Ws / Lt > 2.2) return 0; // hombros mucho más anchos que el tronco largo: no es un cuerpo
  const vis = lm.filter((p) => (p.v ?? 1) > 0.4);
  if (vis.length < 8) return 0;
  const xs = vis.map((p) => p.x), ys = vis.map((p) => p.y);
  const alto = Math.max(...ys) - Math.min(...ys), ancho = (Math.max(...xs) - Math.min(...xs)) * asp;
  if (alto < 0.10 || alto < 1.4 * Lt || ancho > 1.8 * alto) return 0; // diminuta, sin piernas o más ancha que alta: suelo, pared…
  const firme = TORSO.every((i) => v(i) >= 0.5) && vm >= 0.4 && alto >= 0.16 && alto >= 1.8 * Lt && ancho <= 1.6 * alto && TORSO.every((i) => lm[i].x > -0.02 && lm[i].x < 1.02 && lm[i].y > -0.02 && lm[i].y < 1.02);
  return firme ? 2 : 1;
}
export function plausible(lm, asp, estricto = true) {
  if (estricto) return nivelPlausible(lm, asp) >= 1;
  // seguimiento: solo lo mínimo (torso algo visible y no un punto)
  const v = (i) => lm[i].v ?? 1;
  if (!TORSO.every((i) => v(i) >= 0.25)) return false;
  const vm = lm.reduce((a, p) => a + (p.v ?? 1), 0) / lm.length;
  const Lt = Math.hypot(((lm[11].x + lm[12].x) - (lm[23].x + lm[24].x)) / 2 * asp, ((lm[11].y + lm[12].y) - (lm[23].y + lm[24].y)) / 2);
  return vm >= 0.25 && Lt >= 0.03;
}

// una pista nueva: «seed» es el punto (en la imagen, 0..1) donde se tocó a la persona
export function nuevaPista(seed) {
  return { seed, ultimo: null, vel: { x: 0, y: 0 }, color: null, perdidos: 0, vistos: 0, torso: 0.11 };
}

// cuánto «no se parece» un candidato a una pista (0 = igual; > MAX_COSTE = otra persona)
export const MAX_COSTE = 1.3;
export function coste(c, p, asp) {
  const col = c.color && p.color ? Math.hypot(c.color[0] - p.color[0], c.color[1] - p.color[1], c.color[2] - p.color[2]) / 441 : 0;
  if (!p.ultimo) { // aún sin ver: lo más cercano al punto tocado
    const q = centroCaderas(c.lm), d = Math.hypot((q.x - p.seed.x) * asp, q.y - p.seed.y);
    return d / 0.45; // el punto tocado es de otro instante del vídeo (la persona se mueve hasta ~medio ancho en unos segundos)
  }
  if (p.perdidos >= 3) { // lleva rato sin verse: la pose ya no sirve de referencia; se busca por lugar (cada vez más amplio) y color
    const q = centroCaderas(c.lm), o = centroCaderas(p.ultimo);
    // si se perdió pegada al borde, lo más probable es que salió de la imagen: no puede reaparecer en medio
    const borde = Math.min(o.x, 1 - o.x) < 0.12 ? 2.5 : 1;
    const d = Math.hypot((q.x - o.x) * asp, q.y - o.y) * borde;
    return d / (p.torso * 1.2 * (1 + 0.15 * Math.min(p.perdidos, 8))) + 2 * col + (col > 0.3 ? 1 : 0); // ropa muy distinta: casi seguro es otra persona
  }
  const dx = p.vel.x, dy = p.vel.y;
  let s = 0, w = 0;
  for (let j = 0; j < 33; j++) {
    const a = c.lm[j], b = p.ultimo[j];
    const vi = Math.min(a.v ?? 1, b.v ?? 1); if (vi < 0.3) continue;
    s += vi * Math.hypot((a.x - (b.x + dx)) * asp, a.y - (b.y + dy)); w += vi;
  }
  if (w < 1.5) return 9; // casi no se ven articulaciones comunes: no se puede decir que sea la misma
  return s / w / p.torso + 1.6 * col;
}

// reparto que minimiza el coste total (hasta 3 pistas y unos 8 candidatos: se prueban todos)
export function asignar(costes, maxCoste = MAX_COSTE) {
  const K = costes.length, M = K ? costes[0].length : 0;
  let mejor = Array(K).fill(-1), mejorC = Infinity;
  const usado = Array(M).fill(false), actual = Array(K).fill(-1);
  const rec = (k, acum, sinPareja) => {
    if (k === K) {
      const total = acum + sinPareja * (Array.isArray(maxCoste) ? Math.max(...maxCoste) : maxCoste); // no encontrar a nadie cuesta un poco menos que emparejar mal
      if (total < mejorC) { mejorC = total; mejor = actual.slice(); }
      return;
    }
    actual[k] = -1; rec(k + 1, acum, sinPareja + 1);
    for (let m = 0; m < M; m++) {
      if (usado[m] || costes[k][m] > (Array.isArray(maxCoste) ? maxCoste[k] : maxCoste)) continue;
      usado[m] = true; actual[k] = m; rec(k + 1, acum + costes[k][m], sinPareja); usado[m] = false; actual[k] = -1;
    }
  };
  rec(0, 0, 0);
  return mejor;
}

// Si dos pistas perdidas reaparecen y cambiar quién es quién apenas cambia el coste, no se sabe cuál es cuál:
// se deja a las dos sin asignar (se esperan más fotogramas, hasta que el color o el lugar lo aclaren).
export function sinAmbiguedad(reparto, costes, pistas, margen = 1.25) {
  const r = reparto.slice();
  // un candidato que otra pista activa (vista hace poco) explica mucho mejor no se le da a una pista perdida: sería robarle la persona
  for (let i = 0; i < r.length; i++) {
    if (r[i] < 0 || pistas[i].perdidos < 3) continue;
    if (pistas.some((q, j) => j !== i && q.perdidos < 3 && costes[j][r[i]] < 0.85 * costes[i][r[i]])) r[i] = -1;
  }
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    if (r[i] < 0 || r[j] < 0 || pistas[i].perdidos < 3 || pistas[j].perdidos < 3) continue;
    const a = costes[i][r[i]] + costes[j][r[j]], b = costes[i][r[j]] + costes[j][r[i]];
    if (b < a * margen) { r[i] = -1; r[j] = -1; }
  }
  return r;
}

// actualiza la pista con el candidato elegido (o con nada: no se vio)
export function actualizar(p, c, asp, suave = 0.5, aislado = true) {
  if (!c) {
    p.perdidos++; p.vel = { x: p.vel.x * 0.7, y: p.vel.y * 0.7 };
    return;
  }
  const q = centroCaderas(c.lm);
  if (p.ultimo) {
    const o = centroCaderas(p.ultimo), n = p.perdidos + 1;
    p.vel = { x: (q.x - o.x) / n * suave + p.vel.x * (1 - suave), y: (q.y - o.y) / n * suave + p.vel.y * (1 - suave) };
  }
  p.ultimo = c.lm; p.perdidos = 0; p.vistos++;
  p.torso = p.torso * 0.8 + largoTronco(c.lm, asp) * 0.2;
  if (c.color && aislado) p.color = p.color ? p.color.map((v, i) => v * 0.9 + c.color[i] * 0.1) : c.color.slice();
}

// quita los candidatos repetidos (el mismo cuerpo visto por la imagen entera y por un recorte)
export function sinRepetidos(cands, asp) {
  const r = [];
  for (const c of cands) {
    const q = centroCaderas(c.lm), t = largoTronco(c.lm, asp);
    if (r.some((o) => { const z = centroCaderas(o.lm); return Math.hypot((q.x - z.x) * asp, q.y - z.y) < t * 0.6; })) continue;
    r.push(c);
  }
  return r;
}

// color medio del torso en una imagen pequeña (datos RGBA, ancho w, alto h)
export function colorTorso(lm, datos, w, h) {
  const pts = [], m = (a, b, t) => ({ x: lm[a].x + (lm[b].x - lm[a].x) * t, y: lm[a].y + (lm[b].y - lm[a].y) * t });
  for (const t of [0.25, 0.5, 0.75]) {
    const hom = m(11, 12, t), cad = m(23, 24, t);
    for (const u of [0.25, 0.5, 0.75]) pts.push({ x: hom.x + (cad.x - hom.x) * u, y: hom.y + (cad.y - hom.y) * u });
  }
  let r = 0, g = 0, b = 0, n = 0;
  for (const p of pts) {
    const x = Math.round(p.x * (w - 1)), y = Math.round(p.y * (h - 1));
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = (y * w + x) * 4; r += datos[i]; g += datos[i + 1]; b += datos[i + 2]; n++;
  }
  return n >= 3 ? [r / n, g / n, b / n] : null;
}
export { TORSO };
