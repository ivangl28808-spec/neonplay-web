// Ajustes de la app (apariencia, uso y valores por defecto de cada modo) y temas de color.
// Se guardan en localStorage y se aplican como variables CSS y clases en <html>.

export const TEMAS = {
  mesaDeLuz: { nombre: 'Mesa de luz', descripcion: 'El de la app: la mesa con luz azulada donde se calcan los dibujos para animar.', oscuro: true,
    v: { bg: '#0b1018', zona: '#0f1622', panel: '#141c2a', panel2: '#1b2536', panel3: '#243048', linea: '#26324a', linea2: '#33425f', fg: '#eef3fb', dim: '#93a3bd', dim2: '#62728d', acento: '#ff8a4c', acento2: '#5cc8ff' } },
  grafito: { nombre: 'Grafito', descripcion: 'Oscuro neutro, sin distracciones.', oscuro: true,
    v: { bg: '#0d0d10', zona: '#141418', panel: '#1a1a20', panel2: '#23232b', panel3: '#2c2c36', linea: '#2f2f39', linea2: '#3a3a46', fg: '#f2f2f5', dim: '#9a9aa8', dim2: '#6d6d7a', acento: '#ff6b3d', acento2: '#4cb8f5' } },
  storyboard: { nombre: 'Storyboard', descripcion: 'Claro y cálido, como papel de bocetos.', oscuro: false,
    v: { bg: '#efe9df', zona: '#e4ddd0', panel: '#fbf8f2', panel2: '#f1ebe0', panel3: '#e6dfd2', linea: '#ddd4c4', linea2: '#cfc4b0', fg: '#2b2620', dim: '#776c5c', dim2: '#a39885', acento: '#d9542b', acento2: '#2f7fb5' } },
  claro: { nombre: 'Claro', descripcion: 'Blanco limpio para usar de día.', oscuro: false,
    v: { bg: '#f3f4f7', zona: '#e7e9ee', panel: '#ffffff', panel2: '#f2f3f6', panel3: '#e6e8ee', linea: '#e1e4ea', linea2: '#d2d6df', fg: '#16181d', dim: '#646b78', dim2: '#9aa1ad', acento: '#ff5a2e', acento2: '#1e88e5' } },
  sakura: { nombre: 'Sakura', descripcion: 'Rosa y violeta, estilo anime.', oscuro: true,
    v: { bg: '#140d16', zona: '#1b121e', panel: '#221726', panel2: '#2d1f33', panel3: '#3a2942', linea: '#3a2a42', linea2: '#4a3654', fg: '#fbeef6', dim: '#c2a3b8', dim2: '#8c6f84', acento: '#ff7eb6', acento2: '#b28cff' } },
  neon: { nombre: 'Neón', descripcion: 'Retro synthwave para noches de animación.', oscuro: true,
    v: { bg: '#0a0618', zona: '#110a24', panel: '#160e2e', panel2: '#21163f', panel3: '#2c1e52', linea: '#2e2154', linea2: '#3e2d6e', fg: '#f4f0ff', dim: '#a59cd3', dim2: '#6f66a0', acento: '#ff3d9a', acento2: '#35e3f0' } },
  pixel: { nombre: 'Pixel retro', descripcion: 'Verde de consola portátil clásica.', oscuro: true,
    v: { bg: '#0f1a12', zona: '#14211a', panel: '#182a1f', panel2: '#203627', panel3: '#294431', linea: '#2a4432', linea2: '#36573f', fg: '#e3f4d7', dim: '#9cc28a', dim2: '#6b8e5d', acento: '#ffd23f', acento2: '#7fe36b' } },
  contraste: { nombre: 'Alto contraste', descripcion: 'Máxima legibilidad.', oscuro: true,
    v: { bg: '#000000', zona: '#000000', panel: '#0a0a0a', panel2: '#161616', panel3: '#242424', linea: '#5a5a5a', linea2: '#8a8a8a', fg: '#ffffff', dim: '#e0e0e0', dim2: '#bdbdbd', acento: '#ffcc00', acento2: '#00e5ff' } },
};

export const AJUSTES_BASE = {
  tema: 'mesaDeLuz',
  tamanoInterfaz: 1,        // 0.9 compacto, 1 normal, 1.1 grande
  etiquetas: false,         // nombres debajo de los botones de herramientas
  mano: 'diestro',          // 'zurdo' cambia de lado barras y columnas
  animaciones: true,
  vibrar: true,
  consejos: true,
  confirmarBorrar: true,
  gestoDeshacer: true,      // tocar con 2 dedos deshace, con 3 rehace
  // valores por defecto de cada modo
  cuadros: { fps: 12, lienzo: '1080x1080', cebolla: true, fondoTransparente: false },
  pixel: { tam: 32, fps: 8, cuadricula: true, paleta: 'sweetie16' },
  marioneta: { fps: 12 },
  tresd: { fps: 24, sensibilidad: 1 },
};

const CLAVE = 'animador.preferencias';
let actuales = null;

export function leerAjustes() {
  if (actuales) return actuales;
  let g = {};
  try { g = JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch { g = {}; }
  // compatibilidad con los interruptores sueltos de versiones anteriores
  if (localStorage.getItem('animador.vibrar') === 'no') g.vibrar ??= false;
  if (localStorage.getItem('animador.consejos') === 'no') g.consejos ??= false;
  const r = structuredClone(AJUSTES_BASE);
  for (const [k, v] of Object.entries(g)) {
    if (!(k in r)) continue;
    if (r[k] && typeof r[k] === 'object') { if (v && typeof v === 'object') for (const [k2, v2] of Object.entries(v)) if (k2 in r[k] && typeof v2 === typeof r[k][k2]) r[k][k2] = v2; }
    else if (typeof v === typeof r[k]) r[k] = v;
  }
  if (!TEMAS[r.tema]) r.tema = 'mesaDeLuz';
  actuales = r;
  return r;
}

export function guardarAjustesApp(cambios) {
  const a = leerAjustes();
  for (const [k, v] of Object.entries(cambios)) { if (a[k] && typeof a[k] === 'object' && typeof v === 'object') Object.assign(a[k], v); else a[k] = v; }
  localStorage.setItem(CLAVE, JSON.stringify(a));
  // los módulos que aún leen estos interruptores sueltos
  localStorage.setItem('animador.vibrar', a.vibrar ? 'si' : 'no');
  localStorage.setItem('animador.consejos', a.consejos ? 'si' : 'no');
  aplicarAjustes();
  return a;
}

export function aplicarAjustes() {
  const a = leerAjustes();
  const t = TEMAS[a.tema];
  const raiz = document.documentElement;
  for (const [k, v] of Object.entries(t.v)) raiz.style.setProperty('--' + k, v);
  raiz.style.setProperty('--acento-suave', t.v.acento + '26');
  raiz.style.setProperty('--acento2-suave', t.v.acento2 + '22');
  raiz.style.setProperty('--escala', a.tamanoInterfaz);
  raiz.dataset.tema = a.tema;
  raiz.classList.toggle('claro', !t.oscuro);
  raiz.classList.toggle('zurdo', a.mano === 'zurdo');
  raiz.classList.toggle('con-etiquetas', a.etiquetas);
  raiz.classList.toggle('sin-animaciones', !a.animaciones);
  raiz.style.colorScheme = t.oscuro ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.v.panel);
}
