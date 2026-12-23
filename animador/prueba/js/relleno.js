// Bote de pintura y colores base automáticos.
// El relleno mira el dibujo de referencia (todas las capas visibles o solo la actual) y pinta en la
// capa actual. "Cerrar huecos" engorda las líneas por dentro para que el color no se escape por
// aberturas pequeñas y luego devuelve el color hasta la línea. "Meter bajo la línea" lo mete unos
// píxeles por debajo para que no quede borde blanco.

function distancias(barrera, w, h, limite) {
  // distancia aproximada (chaflán 1 / 1.4) al píxel de barrera más cercano, cortada en "limite"
  const d = new Float32Array(w * h);
  const INF = limite + 2;
  for (let i = 0; i < d.length; i++) d[i] = barrera[i] ? 0 : INF;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let v = d[i]; if (!v) continue;
    if (x > 0) v = Math.min(v, d[i - 1] + 1);
    if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + 1.4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 1.4); }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let v = d[i]; if (!v) continue;
    if (x < w - 1) v = Math.min(v, d[i + 1] + 1);
    if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 1.4); if (x > 0) v = Math.min(v, d[i + w - 1] + 1.4); }
    d[i] = v;
  }
  return d;
}

// crece la región "marca" (valor > 0) hasta "pasos" píxeles; si "dentro" existe solo entra en esos píxeles
function crecer(marca, w, h, pasos, dentro) {
  let frente = [];
  for (let i = 0; i < marca.length; i++) if (marca[i]) {
    const x = i % w;
    if ((x > 0 && !marca[i - 1]) || (x < w - 1 && !marca[i + 1]) || (i >= w && !marca[i - w]) || (i < marca.length - w && !marca[i + w])) frente.push(i);
  }
  for (let n = 0; n < pasos && frente.length; n++) {
    const nuevo = [];
    for (const i of frente) {
      const x = i % w, v = marca[i];
      const vecinos = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of vecinos) {
        if (j < 0 || j >= marca.length || marca[j]) continue;
        if (dentro && !dentro[j]) continue;
        marca[j] = v; nuevo.push(j);
      }
    }
    frente = nuevo;
  }
}

function inundar(pasable, w, h, x, y, marca, valor) {
  const pila = [x, y];
  let area = 0, toca = false;
  while (pila.length) {
    const py = pila.pop(), px = pila.pop();
    let izq = px;
    while (izq >= 0 && !marca[py * w + izq] && pasable[py * w + izq]) izq--;
    izq++;
    let arriba = false, abajo = false;
    for (let cx = izq; cx < w; cx++) {
      const p = py * w + cx;
      if (marca[p] || !pasable[p]) break;
      marca[p] = valor; area++;
      if (cx === 0 || cx === w - 1 || py === 0 || py === h - 1) toca = true;
      if (py > 0) { const q = p - w, ok = !marca[q] && pasable[q]; if (ok && !arriba) { pila.push(cx, py - 1); arriba = true; } else if (!ok) arriba = false; }
      if (py < h - 1) { const q = p + w, ok = !marca[q] && pasable[q]; if (ok && !abajo) { pila.push(cx, py + 1); abajo = true; } else if (!ok) abajo = false; }
    }
  }
  return { area, toca };
}

function pintarMascara(marca, w, h, colorDe, destino, composicion) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < marca.length; i++) if (marca[i]) {
    const x = i % w, y = (i / w) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const tmp = document.createElement('canvas');
  tmp.width = bw; tmp.height = bh;
  const tctx = tmp.getContext('2d');
  const img = tctx.createImageData(bw, bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const v = marca[(y + y0) * w + x + x0];
    if (!v) continue;
    const [r, g, b] = colorDe(v), i = (y * bw + x) * 4;
    img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  tctx.putImageData(img, 0, 0);
  destino.save();
  if (composicion) destino.globalCompositeOperation = composicion;
  destino.drawImage(tmp, x0, y0);
  destino.restore();
  return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

export function rellenar(referencia, destino, x, y, color, o = {}) {
  const { tolerancia = 30, expandir = 2, cerrarHuecos = 0, composicion = null } = o;
  const w = referencia.width, h = referencia.height;
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  const datos = referencia.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const i0 = (y * w + x) * 4;
  const sr = datos[i0], sg = datos[i0 + 1], sb = datos[i0 + 2], sa = datos[i0 + 3];
  const tol = (tolerancia / 100) * 255;
  const libre = new Uint8Array(w * h);
  for (let p = 0, i = 0; p < libre.length; p++, i += 4) {
    const a = datos[i + 3];
    libre[p] = (sa < 8 && a < 8) || (Math.abs(datos[i] - sr) <= tol && Math.abs(datos[i + 1] - sg) <= tol && Math.abs(datos[i + 2] - sb) <= tol && Math.abs(a - sa) <= tol) ? 1 : 0;
  }
  let pasable = libre;
  if (cerrarHuecos > 0) {
    const barrera = new Uint8Array(w * h);
    for (let p = 0; p < barrera.length; p++) barrera[p] = libre[p] ? 0 : 1;
    const d = distancias(barrera, w, h, cerrarHuecos);
    const cerrado = new Uint8Array(w * h);
    for (let p = 0; p < cerrado.length; p++) cerrado[p] = libre[p] && d[p] > cerrarHuecos ? 1 : 0;
    if (cerrado[y * w + x]) pasable = cerrado; // si tocaste muy pegado a la línea se rellena sin cerrar huecos
  }
  const marca = new Uint8Array(w * h);
  const { area, toca } = inundar(pasable, w, h, x, y, marca, 1);
  if (pasable !== libre) crecer(marca, w, h, Math.ceil(cerrarHuecos) + 1, libre);
  if (expandir > 0) crecer(marca, w, h, expandir);
  const rgb = hexARgb(color);
  const caja = pintarMascara(marca, w, h, () => rgb, destino, composicion);
  if (caja) caja.seSalio = toca && area > w * h * 0.85;
  return caja;
}

// Rellena de golpe todas las zonas cerradas del dibujo (sin el fondo) con colores planos.
export function coloresBase(referencia, o = {}) {
  const { cerrarHuecos = 3, expandir = 2, paleta = PASTEL } = o;
  const w = referencia.width, h = referencia.height;
  const datos = referencia.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const libre = new Uint8Array(w * h);
  for (let p = 0; p < libre.length; p++) libre[p] = datos[p * 4 + 3] < 60 ? 1 : 0;
  let pasable = libre;
  if (cerrarHuecos > 0) {
    const barrera = libre.map((v) => (v ? 0 : 1));
    const d = distancias(barrera, w, h, cerrarHuecos);
    pasable = libre.map((v, p) => (v && d[p] > cerrarHuecos ? 1 : 0));
  }
  const marca = new Uint16Array(w * h);
  const zonas = [];
  const minimo = w * h * 0.0004;
  let etiqueta = 1;
  for (let p = 0; p < pasable.length; p++) {
    if (!pasable[p] || marca[p]) continue;
    const r = inundar(pasable, w, h, p % w, (p / w) | 0, marca, etiqueta);
    zonas.push({ etiqueta, ...r });
    etiqueta++;
    if (etiqueta > 60000) break;
  }
  // fuera el fondo y las motas
  const valida = new Uint8Array(etiqueta + 1);
  let n = 0;
  for (const z of zonas) if (!z.toca && z.area >= minimo) { valida[z.etiqueta] = ++n; }
  for (let p = 0; p < marca.length; p++) marca[p] = marca[p] ? valida[marca[p]] : 0;
  crecer(marca, w, h, Math.ceil(cerrarHuecos) + 1 + expandir);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const colores = paleta.map(hexARgb);
  const caja = pintarMascara(marca, w, h, (v) => colores[(v - 1) % colores.length], c.getContext('2d'));
  return { lienzo: c, zonas: n, caja };
}

export const PASTEL = ['#f6c6a8', '#a8d8f0', '#c9e4a5', '#f7e09a', '#d9b8f0', '#f5a9b8', '#a8e6d8', '#e8c9a0', '#b8c4f5', '#f0b8d8'];

export function hexARgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
