// Selector de color: paleta fija, últimos colores usados y un cuadro de tono/saturación/brillo.

const PALETA = [
  '#000000', '#3a3a3a', '#7a7a7a', '#bdbdbd', '#ffffff', '#1d5fe0',
  '#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1', '#8e24aa',
  '#ff8a80', '#ffcc80', '#fff59d', '#a5d6a7', '#80deea', '#ce93d8',
  '#6d4c41', '#a1887f', '#f5c6a5', '#d99873', '#8d5524', '#3e2723',
];

export const PALETAS = {
  'Piel': ['#ffe0c9', '#f5c6a5', '#e8a988', '#d99873', '#b9775a', '#8d5524', '#5c3a21', '#3b2416'],
  'Pastel': ['#ffd1dc', '#ffe5b4', '#fffacd', '#c1f0c1', '#b5e6f5', '#cdb4f5', '#f5c4e8', '#e0e0e0'],
  'Naturaleza': ['#2d4a22', '#4f7a34', '#8db255', '#d4c86a', '#8a6a3e', '#5a4029', '#7fb3d5', '#e8e3d0'],
  'Atardecer': ['#2b1d40', '#5b2a5e', '#a33c62', '#e0605e', '#f59e5c', '#fbd27a', '#fff1c1', '#1f1530'],
  'Retro 16': ['#101018', '#2a2d4a', '#5a3a6e', '#2f6b5a', '#a4553a', '#5f5852', '#c2c3c7', '#fff4e8',
    '#e84a5f', '#ff9a3c', '#ffe04d', '#3ed46a', '#36a6e8', '#8a7ccf', '#ff7fae', '#ffc9a8'],
  'Grises': ['#000000', '#242424', '#494949', '#6d6d6d', '#929292', '#b6b6b6', '#dbdbdb', '#ffffff'],
};

// Colores sugeridos a partir del color actual
export function armonias(hex) {
  const [h, s, v] = rgbAHsv(...deHex(hex));
  const c = (hh, ss, vv) => aHex(...hsvARgb(((hh % 360) + 360) % 360, Math.max(0, Math.min(1, ss)), Math.max(0, Math.min(1, vv))));
  // las sombras tiran hacia el azul/violeta y las luces hacia el amarillo: queda más natural que solo oscurecer
  const hacia = (destino, grados) => { let d = ((destino - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), grados); };
  return [
    ['Sombra y luz', [c(hacia(250, 25), s + 0.15, v * 0.45), c(hacia(250, 15), s + 0.1, v * 0.7), hex, c(hacia(55, 12), s - 0.15, v + 0.15), c(hacia(55, 20), s * 0.4, Math.min(1, v + 0.3))]],
    ['Complementario', [hex, c(h + 180, s, v), c(h + 180, s * 0.6, Math.min(1, v + 0.15))]],
    ['Análogos', [c(h - 40, s, v), c(h - 20, s, v), hex, c(h + 20, s, v), c(h + 40, s, v)]],
    ['Tríada', [hex, c(h + 120, s, v), c(h + 240, s, v)]],
    ['Tonos', [0.2, 0.4, 0.6, 0.8, 1].map((k) => c(h, s, k))],
  ];
}

export function hsvARgb(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)].map((x) => Math.round(x * 255));
}
export function rgbAHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
const aHex = (r, g, b) => '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
const deHex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export class SelectorColor {
  constructor(contenedor, alCambiar) {
    this.alCambiar = alCambiar;
    this.recientes = JSON.parse(localStorage.getItem('animador.recientes') || '[]');
    contenedor.innerHTML = `
      <div class="color-fila"><div class="color-muestra"></div><input class="color-hex" maxlength="7" spellcheck="false" autocomplete="off"></div>
      <canvas class="color-sv" width="300" height="170"></canvas>
      <canvas class="color-tono" width="300" height="26"></canvas>
      <div class="color-titulo">Recientes</div><div class="color-paleta recientes"></div>
      <div class="color-titulo">Sugeridos para este color</div><div class="color-armonias"></div>
      <div class="color-titulo">Paleta</div><div class="color-chips"></div><div class="color-paleta fija"></div>`;
    this.muestra = contenedor.querySelector('.color-muestra');
    this.hex = contenedor.querySelector('.color-hex');
    this.sv = contenedor.querySelector('.color-sv');
    this.tono = contenedor.querySelector('.color-tono');
    this.cajaRecientes = contenedor.querySelector('.recientes');
    this.fija = contenedor.querySelector('.fija');
    this.cajaArmonias = contenedor.querySelector('.color-armonias');
    const chips = contenedor.querySelector('.color-chips');
    this.paletaActual = localStorage.getItem('animador.paleta') || 'Básica';
    for (const nombre of ['Básica', ...Object.keys(PALETAS)]) {
      const b = document.createElement('button');
      b.textContent = nombre;
      b.addEventListener('click', () => { this.paletaActual = nombre; localStorage.setItem('animador.paleta', nombre); this._pintarPaleta(); });
      chips.appendChild(b);
    }
    this.chips = chips;
    this._pintarPaleta();
    this._pintarTono();
    this._arrastre(this.sv, (fx, fy) => { this.s = fx; this.v = 1 - fy; this._actualizar(true); });
    this._arrastre(this.tono, (fx) => { this.h = Math.min(359.9, fx * 360); this._actualizar(true); });
    this.hex.addEventListener('change', () => {
      const v = this.hex.value.trim();
      if (/^#?[0-9a-f]{6}$/i.test(v)) this.poner(v.startsWith('#') ? v : '#' + v, true);
    });
  }

  _pintarPaleta() {
    this.fija.innerHTML = '';
    (this.paletaActual === 'Básica' ? PALETA : PALETAS[this.paletaActual] || PALETA).forEach((c) => this.fija.appendChild(this._boton(c)));
    [...this.chips.children].forEach((b) => b.classList.toggle('activo', b.textContent === this.paletaActual));
  }

  _pintarArmonias() {
    clearTimeout(this._tArm);
    this._tArm = setTimeout(() => {
      this.cajaArmonias.innerHTML = '';
      for (const [nombre, colores] of armonias(this.color)) {
        const fila = document.createElement('div');
        fila.className = 'armonia';
        fila.innerHTML = `<span>${nombre}</span>`;
        colores.forEach((c) => { const b = this._boton(c); fila.appendChild(b); });
        this.cajaArmonias.appendChild(fila);
      }
    }, 120);
  }

  _boton(c) {
    const b = document.createElement('button');
    b.className = 'color-boton';
    b.style.background = c;
    b.addEventListener('click', () => this.poner(c, true));
    return b;
  }

  _arrastre(canvas, fn) {
    const mover = (e) => {
      const r = canvas.getBoundingClientRect();
      fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)));
    };
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); mover(e); });
    canvas.addEventListener('pointermove', (e) => { if (canvas.hasPointerCapture(e.pointerId)) mover(e); });
  }

  _pintarTono() {
    const c = this.tono.getContext('2d');
    const g = c.createLinearGradient(0, 0, this.tono.width, 0);
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${i * 60},100%,50%)`);
    c.fillStyle = g;
    c.fillRect(0, 0, this.tono.width, this.tono.height);
  }

  _pintarSV() {
    const c = this.sv.getContext('2d'), w = this.sv.width, h = this.sv.height;
    c.fillStyle = `hsl(${this.h},100%,50%)`; c.fillRect(0, 0, w, h);
    let g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = this.v > 0.5 ? '#000' : '#fff'; c.lineWidth = 2;
    c.beginPath(); c.arc(this.s * w, (1 - this.v) * h, 8, 0, Math.PI * 2); c.stroke();
    const t = this.tono.getContext('2d');
    this._pintarTono();
    t.strokeStyle = '#fff'; t.lineWidth = 3; t.strokeRect((this.h / 360) * this.tono.width - 3, 1, 6, this.tono.height - 2);
  }

  _actualizar(avisar) {
    this.color = aHex(...hsvARgb(this.h, this.s, this.v));
    this.muestra.style.background = this.color;
    this.hex.value = this.color;
    this._pintarSV();
    this._pintarArmonias();
    if (avisar) this.alCambiar(this.color);
  }

  poner(color, avisar = false) {
    [this.h, this.s, this.v] = rgbAHsv(...deHex(color));
    this._actualizar(avisar);
    this.color = color;
    this.hex.value = color;
    this.muestra.style.background = color;
    this._pintarArmonias();
  }

  // se llama al cerrar el selector: el color usado pasa a "recientes"
  recordar(color) {
    this.recientes = [color, ...this.recientes.filter((c) => c !== color)].slice(0, 12);
    localStorage.setItem('animador.recientes', JSON.stringify(this.recientes));
    this.cajaRecientes.innerHTML = '';
    this.recientes.forEach((c) => this.cajaRecientes.appendChild(this._boton(c)));
  }
}
