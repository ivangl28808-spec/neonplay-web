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
    return d / 0.22;
  }
  if (p.perdidos >= 3) { // lleva rato sin verse: la pose ya no sirve de referencia; se busca por lugar (cada vez más amplio) y color
    const q = centroCaderas(c.lm), o = centroCaderas(p.ultimo);
    const d = Math.hypot((q.x - o.x) * asp, q.y - o.y);
    return d / (p.torso * 1.2 * (1 + 0.35 * Math.min(p.perdidos, 12))) + 1.2 * col;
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
      const total = acum + sinPareja * maxCoste; // no encontrar a nadie cuesta un poco menos que emparejar mal
      if (total < mejorC) { mejorC = total; mejor = actual.slice(); }
      return;
    }
    actual[k] = -1; rec(k + 1, acum, sinPareja + 1);
    for (let m = 0; m < M; m++) {
      if (usado[m] || costes[k][m] > maxCoste) continue;
      usado[m] = true; actual[k] = m; rec(k + 1, acum + costes[k][m], sinPareja); usado[m] = false; actual[k] = -1;
    }
  };
  rec(0, 0, 0);
  return mejor;
}

// actualiza la pista con el candidato elegido (o con nada: no se vio)
export function actualizar(p, c, asp, suave = 0.5) {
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
  if (c.color) p.color = p.color ? p.color.map((v, i) => v * 0.9 + c.color[i] * 0.1) : c.color.slice();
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
