// Motor de pinceles por sellos: cada pincel estampa una "punta" (círculo duro o suave, grano,
// carbón, cerdas, puntos, estrella, plano…) a lo largo de curvas suavizadas. Los parámetros son
// los mismos para los pinceles de serie y los que crea el usuario, y se pueden exportar como archivo.

export const CATEGORIAS = ['Dibujo', 'Tinta', 'Pintura', 'Marcadores', 'Efectos', 'Pixel', 'Míos'];

export const FORMAS = [
  ['circulo', 'Círculo'], ['cuadrado', 'Cuadrado'], ['plano', 'Plano'], ['grano', 'Grano'],
  ['carbon', 'Carbón'], ['cerdas', 'Cerdas'], ['puntos', 'Puntos'], ['estrella', 'Estrella'],
];

const BASE = {
  tamano: 8, opacidad: 1, flujo: 1, dureza: 1, espaciado: 0.1, dispersion: 0,
  jitTamano: 0, jitOpacidad: 0, jitAngulo: 0, forma: 'circulo', angulo: 0, seguirTrazo: false, redondez: 1,
  estabilizador: 30, velocidad: 0, afinar: 0, presionTamano: true, presionOpacidad: false,
  mezcla: 'normal', pixel: false,
};
const P = (o) => ({ ...BASE, ...o });

export const PINCELES_BASE = [
  P({ id: 'lapiz-hb', nombre: 'Lápiz HB', categoria: 'Dibujo', tamano: 4, opacidad: 0.9, flujo: 0.6, forma: 'grano', dureza: 0.85, espaciado: 0.12, afinar: 0.3, presionOpacidad: true }),
  P({ id: 'lapiz-2b', nombre: 'Lápiz 2B', categoria: 'Dibujo', tamano: 8, opacidad: 0.9, flujo: 0.5, forma: 'grano', dureza: 0.6, espaciado: 0.1, jitAngulo: 1, estabilizador: 25, afinar: 0.3, presionOpacidad: true }),
  P({ id: 'portaminas', nombre: 'Portaminas', categoria: 'Dibujo', tamano: 2.5, estabilizador: 40 }),
  P({ id: 'carboncillo', nombre: 'Carboncillo', categoria: 'Dibujo', tamano: 18, opacidad: 0.9, flujo: 0.45, forma: 'carbon', dureza: 0.7, espaciado: 0.08, jitAngulo: 1, dispersion: 0.06, estabilizador: 20 }),
  P({ id: 'tinta', nombre: 'Tinta', categoria: 'Tinta', tamano: 8, estabilizador: 50, velocidad: 0.65, afinar: 0.6 }),
  P({ id: 'plumilla', nombre: 'Plumilla', categoria: 'Tinta', tamano: 7, estabilizador: 55, velocidad: 0.9, afinar: 0.9 }),
  P({ id: 'rotulador', nombre: 'Rotulador', categoria: 'Tinta', tamano: 22, estabilizador: 25 }),
  P({ id: 'caligrafia', nombre: 'Caligrafía', categoria: 'Tinta', tamano: 20, forma: 'plano', redondez: 0.22, angulo: 45, espaciado: 0.03, estabilizador: 45 }),
  P({ id: 'pincel-redondo', nombre: 'Pincel redondo', categoria: 'Pintura', tamano: 26, flujo: 0.85, dureza: 0.6, espaciado: 0.06, afinar: 0.4, presionOpacidad: true }),
  P({ id: 'acuarela', nombre: 'Acuarela', categoria: 'Pintura', tamano: 44, opacidad: 0.75, flujo: 0.1, dureza: 0.15, espaciado: 0.05, jitTamano: 0.2, mezcla: 'multiplicar' }),
  P({ id: 'pincel-seco', nombre: 'Pincel seco', categoria: 'Pintura', tamano: 32, flujo: 0.7, forma: 'cerdas', espaciado: 0.04, seguirTrazo: true, estabilizador: 25 }),
  P({ id: 'aerografo', nombre: 'Aerógrafo', categoria: 'Pintura', tamano: 90, opacidad: 0.8, flujo: 0.05, dureza: 0, espaciado: 0.05, estabilizador: 20 }),
  P({ id: 'marcador', nombre: 'Marcador', categoria: 'Marcadores', tamano: 22, opacidad: 0.6, forma: 'plano', redondez: 0.65, angulo: 30, espaciado: 0.04, mezcla: 'multiplicar' }),
  P({ id: 'resaltador', nombre: 'Resaltador', categoria: 'Marcadores', tamano: 38, opacidad: 0.4, forma: 'cuadrado', redondez: 0.35, espaciado: 0.03, mezcla: 'multiplicar', estabilizador: 40 }),
  P({ id: 'spray', nombre: 'Spray', categoria: 'Efectos', tamano: 60, flujo: 0.9, forma: 'puntos', espaciado: 0.15, jitAngulo: 1, estabilizador: 10, presionTamano: false }),
  P({ id: 'brillos', nombre: 'Brillos', categoria: 'Efectos', tamano: 26, forma: 'estrella', espaciado: 1.4, dispersion: 1.2, jitTamano: 0.7, jitAngulo: 0.15, jitOpacidad: 0.4, estabilizador: 0 }),
  P({ id: 'nube', nombre: 'Nube', categoria: 'Efectos', tamano: 70, flujo: 0.22, dureza: 0.1, espaciado: 0.3, dispersion: 0.5, jitTamano: 0.5, estabilizador: 15 }),
  P({ id: 'pixel', nombre: 'Pixel', categoria: 'Pixel', tamano: 1, pixel: true, estabilizador: 0, presionTamano: false }),
  P({ id: 'pixel-grande', nombre: 'Pixel cuadrado', categoria: 'Pixel', tamano: 4, pixel: true, estabilizador: 0, presionTamano: false }),
];

// ---------------- pinceles propios (guardados en el teléfono) ----------------
const CLAVE_PROPIOS = 'animador.pincelesPropios';
export function pincelesPropios() {
  try { return JSON.parse(localStorage.getItem(CLAVE_PROPIOS) || '[]').map((p) => ({ ...BASE, ...p, categoria: 'Míos' })); } catch { return []; }
}
export function guardarPropios(lista) { localStorage.setItem(CLAVE_PROPIOS, JSON.stringify(lista)); }
export function todosLosPinceles() { return [...PINCELES_BASE, ...pincelesPropios()]; }
export function buscarPincel(id) { return todosLosPinceles().find((p) => p.id === id) || PINCELES_BASE[4]; }

// Un archivo .json con uno o varios pinceles. Solo se aceptan los campos conocidos.
export function exportarPinceles(lista) {
  const limpio = lista.map((p) => { const o = { nombre: p.nombre }; for (const k in BASE) o[k] = p[k]; return o; });
  return new Blob([JSON.stringify({ tipo: 'animador-pinceles', version: 1, pinceles: limpio }, null, 1)], { type: 'application/json' });
}
export function importarPinceles(texto) {
  const datos = JSON.parse(texto);
  const lista = Array.isArray(datos) ? datos : datos.pinceles;
  if (!Array.isArray(lista) || !lista.length) throw new Error('El archivo no tiene pinceles');
  return lista.map((p) => {
    const o = { id: 'mio-' + Math.random().toString(36).slice(2, 9), nombre: String(p.nombre || 'Pincel importado').slice(0, 30) };
    for (const k in BASE) {
      const v = p[k];
      if (typeof v === typeof BASE[k] && (typeof v !== 'number' || Number.isFinite(v))) o[k] = v;
      else o[k] = BASE[k];
    }
    if (!FORMAS.some(([f]) => f === o.forma)) o.forma = 'circulo';
    o.tamano = Math.min(300, Math.max(0.5, o.tamano));
    o.espaciado = Math.min(3, Math.max(0.01, o.espaciado));
    return o;
  });
}

// ---------------- puntas ----------------
function aleatorio(semilla) {
  return () => { semilla |= 0; semilla = (semilla + 0x6d2b79f5) | 0; let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const cachePuntas = new Map();
function punta(forma, dureza, res) {
  const clave = `${forma}|${dureza.toFixed(2)}|${res}`;
  if (cachePuntas.has(clave)) return cachePuntas.get(clave);
  const c = document.createElement('canvas');
  c.width = c.height = res;
  const x = c.getContext('2d');
  const m = res / 2;
  const rnd = aleatorio(res * 7 + forma.length * 131);
  const circuloSuave = (r = m) => {
    const g = x.createRadialGradient(m, m, 0, m, m, r);
    const h = Math.min(0.97, Math.max(0, dureza));
    g.addColorStop(0, '#fff'); g.addColorStop(h, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill();
  };
  const grano = (min) => {
    const d = x.getImageData(0, 0, res, res);
    for (let i = 3; i < d.data.length; i += 4) d.data[i] *= min + (1 - min) * rnd();
    x.putImageData(d, 0, 0);
  };
  if (forma === 'cuadrado') { x.fillStyle = '#fff'; x.fillRect(1, 1, res - 2, res - 2); }
  else if (forma === 'grano') { circuloSuave(); grano(0.1); }
  else if (forma === 'carbon') {
    x.fillStyle = '#fff';
    for (let i = 0; i < 120; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * m * 0.85;
      x.globalAlpha = 0.25 + rnd() * 0.5;
      x.beginPath(); x.arc(m + Math.cos(a) * r, m + Math.sin(a) * r, res * (0.03 + rnd() * 0.07), 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1; grano(0.3);
  } else if (forma === 'cerdas') {
    x.fillStyle = '#fff';
    for (let i = 0; i < 16; i++) {
      const y = res * (0.08 + 0.84 * (i / 15)) + (rnd() - 0.5) * res * 0.04;
      x.globalAlpha = 0.35 + rnd() * 0.65;
      x.beginPath(); x.arc(m + (rnd() - 0.5) * res * 0.2, y, res * (0.025 + rnd() * 0.03), 0, Math.PI * 2); x.fill();
    }
  } else if (forma === 'puntos') {
    x.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * m * 0.95;
      x.globalAlpha = 0.5 + rnd() * 0.5;
      x.beginPath(); x.arc(m + Math.cos(a) * r, m + Math.sin(a) * r, Math.max(0.6, res * 0.012), 0, Math.PI * 2); x.fill();
    }
  } else if (forma === 'estrella') {
    const g = x.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, '#fff'); g.addColorStop(0.18, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? m * 0.16 : m, a = (i * Math.PI) / 4 - Math.PI / 2;
      x.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r);
    }
    x.closePath(); x.fill();
  } else circuloSuave();
  x.globalAlpha = 1;
  cachePuntas.set(clave, c);
  return c;
}

function puntaTenida(forma, dureza, res, color) {
  const base = punta(forma, dureza, res);
  const c = document.createElement('canvas');
  c.width = c.height = res;
  const x = c.getContext('2d');
  x.drawImage(base, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, res, res);
  return c;
}

// ---------------- simetría ----------------
// Cada transformación es una matriz [a, b, c, d, e, f] (como en canvas): x' = a·x + c·y + e, y' = b·x + d·y + f
export function transformacionesSimetria(guias, w, h) {
  const id = [1, 0, 0, 1, 0, 0];
  const cx = w / 2, cy = h / 2;
  const espejoV = [-1, 0, 0, 1, 2 * cx, 0], espejoH = [1, 0, 0, -1, 0, 2 * cy], punto = [-1, 0, 0, -1, 2 * cx, 2 * cy];
  switch (guias?.simetria) {
    case 'vertical': return [id, espejoV];
    case 'horizontal': return [id, espejoH];
    case 'cuadrante': return [id, espejoV, espejoH, punto];
    case 'radial': {
      const n = Math.max(2, guias.radial || 6), lista = [];
      for (let k = 0; k < n; k++) {
        const a = (2 * Math.PI * k) / n, co = Math.cos(a), si = Math.sin(a);
        lista.push([co, si, -si, co, cx - co * cx + si * cy, cy - si * cx - co * cy]);
      }
      if (guias.radialEspejo) for (const t of [...lista]) lista.push(multiplicar(t, espejoV));
      return lista;
    }
    default: return [id];
  }
}
function multiplicar(m, n) {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

// ---------------- trazo ----------------
export class Trazo {
  // ctx: donde se pinta. p: parámetros del pincel ya resueltos (con tamaño/opacidad del usuario).
  // o: { color, borrar, escalaVista, simetria (lista de matrices), alfaSello (multiplica el flujo) }
  constructor(ctx, p, o) {
    this.ctx = ctx;
    this.p = p;
    this.o = o;
    this.sim = o.simetria || [[1, 0, 0, 1, 0, 0]];
    this.puntos = [];
    this.suave = null;
    this.radio = null;
    this.recorrido = 0;
    this.resto = 0;
    this.ultimoSello = null;
    this.caja = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    this.dibujadoHasta = 0;
    this.rnd = aleatorio(Math.floor(Math.random() * 1e9));
    const rapido = p.forma === 'circulo' && p.dureza >= 0.98 && p.redondez >= 0.99 && !p.jitTamano && !p.jitOpacidad && !p.dispersion;
    this.modo = p.pixel ? 'pixel' : rapido ? 'circulo' : 'punta';
    const color = o.borrar ? '#000' : o.color;
    if (this.modo === 'punta') {
      const res = p.tamano > 120 ? 256 : p.tamano > 40 ? 128 : 64;
      this.tinte = puntaTenida(p.forma, p.dureza, res, color);
    }
    ctx.save();
    ctx.fillStyle = color;
    if (o.borrar) ctx.globalCompositeOperation = 'destination-out';
    else if (o.composicion) ctx.globalCompositeOperation = o.composicion;
    this.alfaBase = (o.alfaSello ?? 1) * (this.modo === 'punta' || this.modo === 'circulo' ? p.flujo : 1);
  }

  agregar(x, y, presion, tipo, t) {
    const k = Math.min(0.92, (this.p.estabilizador / 100) * 0.92);
    if (!this.suave) this.suave = { x, y };
    else this.suave = { x: this.suave.x + (x - this.suave.x) * (1 - k), y: this.suave.y + (y - this.suave.y) * (1 - k) };
    this._empujar(this.suave.x, this.suave.y, presion, tipo, t);
  }

  _empujar(x, y, presion, tipo, t) {
    const p = this.p;
    const ultimo = this.puntos[this.puntos.length - 1];
    const d = ultimo ? Math.hypot(x - ultimo.x, y - ultimo.y) : 0;
    if (ultimo && d < 0.3) return;
    let r = p.tamano / 2, a = 1;
    const conPresion = tipo === 'pen' && presion > 0;
    if (conPresion && p.presionTamano) r *= 0.15 + 0.85 * presion;
    if (conPresion && p.presionOpacidad) a *= 0.2 + 0.8 * presion;
    if (p.velocidad > 0 && ultimo) {
      const dt = Math.max(1, t - ultimo.t);
      const vel = (d * this.o.escalaVista) / dt;
      r *= Math.max(0.3, 1.15 - p.velocidad * Math.min(1.2, vel * 0.45));
    }
    this.radio = this.radio == null ? r : this.radio + (r - this.radio) * 0.3;
    this.recorrido += d;
    let rr = this.radio;
    if (p.afinar > 0) {
      const largo = Math.max(6, p.tamano * 3);
      if (this.recorrido < largo) rr *= 1 - p.afinar * (1 - this.recorrido / largo);
    }
    this.puntos.push({ x, y, r: Math.max(p.pixel ? 0.5 : 0.35, rr), a, t });
    this._pintar(false);
  }

  _sello(x, y, r, a, dir) {
    const p = this.p, c = this.ctx, rnd = this.rnd;
    // variaciones aleatorias (iguales en todas las copias de simetría)
    if (p.jitTamano) r *= 1 - p.jitTamano * rnd();
    let alfa = this.alfaBase * a;
    if (p.jitOpacidad) alfa *= 1 - p.jitOpacidad * rnd();
    let ang = p.seguirTrazo ? dir + (p.angulo * Math.PI) / 180 : (p.angulo * Math.PI) / 180;
    if (p.jitAngulo) ang += (rnd() - 0.5) * 2 * Math.PI * p.jitAngulo;
    if (p.dispersion) {
      const aa = rnd() * Math.PI * 2, dd = rnd() * p.dispersion * p.tamano;
      x += Math.cos(aa) * dd; y += Math.sin(aa) * dd;
    }
    for (const m of this.sim) {
      const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5];
      const R = this.modo === 'pixel' ? Math.max(1, Math.round(r * 2)) / 2 : r;
      if (this.modo === 'pixel') {
        const s = R * 2;
        c.globalAlpha = alfa;
        c.fillRect(Math.round(X - R), Math.round(Y - R), s, s);
      } else if (this.modo === 'circulo') {
        c.globalAlpha = alfa;
        c.beginPath(); c.arc(X, Y, R, 0, Math.PI * 2); c.fill();
      } else {
        const espejo = m[0] * m[3] - m[1] * m[2] < 0;
        const angM = Math.atan2(m[1] * Math.cos(ang) + m[3] * Math.sin(ang), m[0] * Math.cos(ang) + m[2] * Math.sin(ang));
        c.globalAlpha = alfa;
        c.save();
        c.translate(X, Y);
        c.rotate(angM);
        if (espejo) c.scale(1, -1);
        const dW = R * 2, dH = R * 2 * p.redondez;
        c.drawImage(this.tinte, -dW / 2, -dH / 2, dW, dH);
        c.restore();
      }
      const b = this.caja, e = R + 1;
      if (X - e < b.x0) b.x0 = X - e; if (Y - e < b.y0) b.y0 = Y - e;
      if (X + e > b.x1) b.x1 = X + e; if (Y + e > b.y1) b.y1 = Y + e;
    }
  }

  // curvas entre puntos medios; los sellos van a distancia fija aunque los tramos sean cortos
  _pintar(final) {
    const p = this.puntos, n = p.length;
    const medio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: (a.r + b.r) / 2, a: (a.a + b.a) / 2 });
    if (n === 0) return;
    if (this.dibujadoHasta === 0 && n >= 2) {
      const m = medio(p[0], p[1]);
      this._sello(p[0].x, p[0].y, p[0].r, p[0].a, Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x));
      this.ultimoSello = p[0];
      this._curva(p[0], medio(p[0], m), m);
      this.dibujadoHasta = 1;
    }
    for (let i = Math.max(1, this.dibujadoHasta); i <= n - 2; i++) {
      this._curva(medio(p[i - 1], p[i]), p[i], medio(p[i], p[i + 1]));
      this.dibujadoHasta = i + 1;
    }
    if (final) {
      if (n === 1) this._sello(p[0].x, p[0].y, p[0].r, p[0].a, 0);
      else { const m = medio(p[n - 2], p[n - 1]); this._curva(m, medio(m, p[n - 1]), p[n - 1]); }
    }
  }

  _curva(p0, c, p1) {
    const largo = Math.hypot(c.x - p0.x, c.y - p0.y) + Math.hypot(p1.x - c.x, p1.y - c.y);
    const sub = Math.max(1, Math.ceil(largo / 0.75));
    let px = p0.x, py = p0.y;
    for (let j = 1; j <= sub; j++) {
      const t = j / sub, u = 1 - t;
      const x = u * u * p0.x + 2 * u * t * c.x + t * t * p1.x;
      const y = u * u * p0.y + 2 * u * t * c.y + t * t * p1.y;
      const d = Math.hypot(x - px, y - py);
      const r = p0.r + (p1.r - p0.r) * t, a = p0.a + (p1.a - p0.a) * t;
      const paso = this.modo === 'pixel' ? 0.5 : Math.max(0.4, 2 * r * this.p.espaciado);
      this.resto += d;
      if (this.resto >= paso) {
        this.resto = 0;
        this._sello(x, y, r, a, Math.atan2(y - py, x - px));
      }
      px = x; py = y;
    }
  }

  terminar(xFinal, yFinal) {
    if (this.suave && xFinal != null && this.p.estabilizador > 0) {
      for (let i = 0; i < 6; i++) {
        const t = (this.puntos[this.puntos.length - 1]?.t ?? 0) + 8;
        this.suave = { x: this.suave.x + (xFinal - this.suave.x) * 0.5, y: this.suave.y + (yFinal - this.suave.y) * 0.5 };
        this._empujar(this.suave.x, this.suave.y, 0, 'touch', t);
      }
    }
    this._pintar(true);
    this.ctx.restore();
    return this.caja;
  }
}

// Pinta una lista de puntos {x, y} de una vez (formas, autoformas, vistas previas). Devuelve la caja.
export function pintarPuntos(ctx, p, o, puntos) {
  const t = new Trazo(ctx, { ...p, estabilizador: 0 }, o);
  puntos.forEach((q, i) => t.agregar(q.x, q.y, q.presion ?? 0.6, q.tipo || 'touch', i * 40));
  return t.terminar();
}

// Vista previa de un pincel en una tarjeta (onda en S)
export function vistaPrevia(canvas, p, color = '#f2f2f5') {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const tam = p.pixel ? Math.max(2, Math.round(h / 10)) : Math.min(h * 0.42, Math.max(3, p.tamano * (h / 70)));
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    pts.push({ x: w * 0.08 + t * w * 0.84, y: h / 2 + Math.sin(t * Math.PI * 2) * h * 0.22, presion: 0.25 + 0.75 * Math.sin(t * Math.PI), tipo: 'pen' });
  }
  const tmp = document.createElement('canvas');
  tmp.width = w; tmp.height = h;
  pintarPuntos(tmp.getContext('2d'), { ...p, tamano: tam, dispersion: p.dispersion }, { color, escalaVista: 1 }, pts);
  ctx.globalAlpha = p.opacidad;
  ctx.drawImage(tmp, 0, 0);
  ctx.globalAlpha = 1;
}

// ---------------- dedo (difuminar) ----------------
// Arrastra el color que hay debajo: en cada paso pinta la "carga" y la mezcla con lo nuevo.
export class Difumino {
  constructor(lienzo, tamano, fuerza) {
    this.lz = lienzo;
    this.ctx = lienzo.getContext('2d');
    this.d = Math.max(4, Math.round(tamano));
    this.fuerza = fuerza;
    this.carga = document.createElement('canvas');
    this.carga.width = this.carga.height = this.d;
    this.cc = this.carga.getContext('2d');
    this.mascara = punta('circulo', 0.3, 64);
    this.tmp = document.createElement('canvas');
    this.tmp.width = this.tmp.height = this.d;
    this.tc = this.tmp.getContext('2d');
    this.ultimo = null;
    this.resto = 0;
    this.caja = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  }
  _tomar(x, y, mezcla) {
    const d = this.d, cc = this.cc;
    cc.save();
    cc.globalAlpha = mezcla;
    cc.drawImage(this.lz, Math.round(x - d / 2), Math.round(y - d / 2), d, d, 0, 0, d, d);
    cc.restore();
  }
  agregar(x, y) {
    if (!this.ultimo) { this._tomar(x, y, 1); this.ultimo = { x, y }; return; }
    const dist = Math.hypot(x - this.ultimo.x, y - this.ultimo.y);
    const paso = Math.max(1, this.d * 0.12);
    const n = Math.floor((dist + this.resto) / paso);
    const d = this.d, c = this.ctx;
    for (let i = 1; i <= n; i++) {
      const t = (i * paso - this.resto) / dist;
      const px = this.ultimo.x + (x - this.ultimo.x) * t, py = this.ultimo.y + (y - this.ultimo.y) * t;
      // carga con borde suave
      const tc = this.tc;
      tc.globalCompositeOperation = 'copy';
      tc.drawImage(this.carga, 0, 0);
      tc.globalCompositeOperation = 'destination-in';
      tc.drawImage(this.mascara, 0, 0, d, d);
      c.save(); c.globalAlpha = this.fuerza; c.drawImage(this.tmp, Math.round(px - d / 2), Math.round(py - d / 2)); c.restore();
      this._tomar(px, py, 1 - this.fuerza * 0.85);
      const b = this.caja;
      b.x0 = Math.min(b.x0, px - d / 2); b.y0 = Math.min(b.y0, py - d / 2); b.x1 = Math.max(b.x1, px + d / 2); b.y1 = Math.max(b.y1, py + d / 2);
    }
    this.resto = (dist + this.resto) - n * paso;
    this.ultimo = { x, y };
  }
  terminar() { return this.caja; }
}
