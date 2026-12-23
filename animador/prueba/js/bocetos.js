// Biblioteca de bocetos de cada modo: vacíos (para empezar de cero), básicos (guías y plantillas
// sencillas) y complejos (bases CC0 descargadas: hojas de personajes, sprites y modelos 3D animados).
// Cada boceto crea un proyecto nuevo listo para dibujar encima o animar.

import * as almacen from './almacen.js';
import { PLANTILLAS } from './plantillas.js';
import { ESQUELETOS } from './esqueletos.js';
import { PRESETS } from './modelador3d.js';

const nuevoId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const aBlob = (c) => new Promise((r) => c.toBlob(r, 'image/png'));
const cargarImagen = (src) => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo cargar ' + src)); i.src = src; });

// ---------------------------------------------------------------- recursos CC0
export const HOJAS_CC0 = {
  'hombre-lado': { nombre: 'Hombre caminando de lado', n: 4, w: 98, h: 268 },
  'hombre-frente': { nombre: 'Hombre caminando de frente', n: 4, w: 124, h: 268 },
  'hombre-espalda': { nombre: 'Hombre caminando de espaldas', n: 4, w: 119, h: 268 },
  'hombre-giro': { nombre: 'Hombre: giro (turnaround)', n: 5, w: 102, h: 268 },
  'mujer-lado': { nombre: 'Mujer caminando de lado', n: 4, w: 98, h: 271 },
  'mujer-frente': { nombre: 'Mujer caminando de frente', n: 4, w: 124, h: 271 },
  'mujer-espalda': { nombre: 'Mujer caminando de espaldas', n: 4, w: 119, h: 271 },
  'mujer-giro': { nombre: 'Mujer: giro (turnaround)', n: 5, w: 102, h: 271 },
};

export const SPRITES_CC0 = [
  { id: 'hombre-frente', nombre: 'Base hombre · de frente', archivo: 'base-hombre.png', fw: 18, fh: 36, fila: 0, n: 7, lienzo: [32, 48] },
  { id: 'hombre-espalda', nombre: 'Base hombre · de espaldas', archivo: 'base-hombre.png', fw: 18, fh: 36, fila: 1, n: 7, lienzo: [32, 48] },
  { id: 'hombre-lado', nombre: 'Base hombre · de lado', archivo: 'base-hombre.png', fw: 18, fh: 36, fila: 3, n: 7, lienzo: [32, 48] },
  { id: 'mujer-frente', nombre: 'Base mujer · de frente', archivo: 'base-mujer.png', fw: 18, fh: 36, fila: 0, n: 7, lienzo: [32, 48] },
  { id: 'mujer-espalda', nombre: 'Base mujer · de espaldas', archivo: 'base-mujer.png', fw: 18, fh: 36, fila: 1, n: 7, lienzo: [32, 48] },
  { id: 'mujer-lado', nombre: 'Base mujer · de lado', archivo: 'base-mujer.png', fw: 18, fh: 36, fila: 3, n: 7, lienzo: [32, 48] },
  { id: 'gorra-abajo', nombre: 'Chico con gorra · bajando', archivo: 'gorra-verde.png', fw: 16, fh: 18, fila: 0, n: 3, lienzo: [24, 24], ida: true },
  { id: 'gorra-arriba', nombre: 'Chico con gorra · subiendo', archivo: 'gorra-verde.png', fw: 16, fh: 18, fila: 1, n: 3, lienzo: [24, 24], ida: true },
  { id: 'gorra-lado', nombre: 'Chico con gorra · de lado', archivo: 'gorra-verde.png', fw: 16, fh: 18, fila: 3, n: 3, lienzo: [24, 24], ida: true },
];

export const MODELOS_CC0 = [
  { archivo: "RobotExpressive", ext: "glb", nombre: "Robot expresivo", grupo: "Personajes", nota: "Humanoide · 14 animaciones propias · cara animable · captura y biblioteca", autor: "Tomás Laulhé (Quaternius)" },
  { archivo: "AnimatedHuman", ext: "glb", nombre: "Humano low poly", grupo: "Personajes", nota: "Humanoide · 9 animaciones propias · captura y biblioteca", autor: "Quaternius" },
  { archivo: "Warrior", ext: "glb", nombre: "Guerrero", grupo: "Personajes", nota: "Humanoide · 14 animaciones propias · captura y biblioteca", autor: "Quaternius" },
  { archivo: "Wizard", ext: "glb", nombre: "Mago", grupo: "Personajes", nota: "Humanoide · 15 animaciones propias · captura y biblioteca", autor: "Quaternius" },
  { archivo: "Rogue", ext: "glb", nombre: "Pícaro", grupo: "Personajes", nota: "Humanoide · 12 animaciones propias · captura y biblioteca", autor: "Quaternius" },
  { archivo: "Ranger", ext: "glb", nombre: "Arquero", grupo: "Personajes", nota: "Humanoide · 14 animaciones propias · captura y biblioteca", autor: "Quaternius" },
  { archivo: "Erika", ext: "vrm", nombre: "Erika", grupo: "Personajes", nota: "Humanoide con expresiones de la cara · captura y biblioteca", autor: "Polygonal Mind (100Avatars)" },
  { archivo: "Olivia", ext: "vrm", nombre: "Olivia", grupo: "Personajes", nota: "Humanoide con expresiones de la cara · captura y biblioteca", autor: "Polygonal Mind (100Avatars)" },
  { archivo: "Rose", ext: "vrm", nombre: "Rose", grupo: "Personajes", nota: "Humanoide con expresiones de la cara · captura y biblioteca", autor: "Polygonal Mind (100Avatars)" },
  { archivo: "KenneyCharacter", ext: "glb", nombre: "Personaje de plataformas", grupo: "Criaturas", nota: "4 animaciones propias", autor: "Kenney" },
  { archivo: "Alien", ext: "glb", nombre: "Alien", grupo: "Criaturas", nota: "10 animaciones propias", autor: "Quaternius" },
  { archivo: "Bat", ext: "glb", nombre: "Murciélago", grupo: "Criaturas", nota: "3 animaciones propias", autor: "Quaternius" },
  { archivo: "Cactus", ext: "glb", nombre: "Cactus", grupo: "Criaturas", nota: "10 animaciones propias", autor: "Quaternius" },
  { archivo: "Cyclops", ext: "glb", nombre: "Cíclope", grupo: "Criaturas", nota: "10 animaciones propias", autor: "Quaternius" },
  { archivo: "Demon", ext: "glb", nombre: "Demonio", grupo: "Criaturas", nota: "10 animaciones propias", autor: "Quaternius" },
  { archivo: "Ghost", ext: "glb", nombre: "Fantasma", grupo: "Criaturas", nota: "10 animaciones propias", autor: "Quaternius" },
  { archivo: "Skull", ext: "glb", nombre: "Calavera", grupo: "Criaturas", nota: "10 animaciones propias", autor: "Quaternius" },
  { archivo: "YellowDragon", ext: "glb", nombre: "Dragón", grupo: "Criaturas", nota: "8 animaciones propias", autor: "Quaternius" },
  { archivo: "Yeti", ext: "glb", nombre: "Yeti", grupo: "Criaturas", nota: "10 animaciones propias", autor: "Quaternius" },
];

// ---------------------------------------------------------------- dibujos de los bocetos vacíos
function guiaStoryboard(c, filas, cols) {
  const x = c.getContext('2d'), W = c.width, H = c.height, m = W * 0.04, gx = W * 0.03, gy = H * 0.06;
  const cw = (W - 2 * m - (cols - 1) * gx) / cols, ch = (H - 2 * m - (filas - 1) * gy) / filas - H * 0.04;
  x.strokeStyle = '#3b6fb6'; x.lineWidth = Math.max(2, W / 400); x.fillStyle = '#3b6fb6'; x.font = `${Math.round(W / 48)}px system-ui`;
  let n = 1;
  for (let f = 0; f < filas; f++) for (let k = 0; k < cols; k++) {
    const px = m + k * (cw + gx), py = m + f * (ch + gy + H * 0.04);
    x.strokeRect(px, py, cw, ch);
    x.fillText(String(n++), px, py + ch + W / 40);
    x.globalAlpha = 0.35; x.beginPath(); x.moveTo(px + cw * 0.3, py + ch + W / 48); x.lineTo(px + cw, py + ch + W / 48); x.stroke(); x.globalAlpha = 1;
  }
}
function guiaGiro(c) {
  const x = c.getContext('2d'), W = c.width, H = c.height, alto = H * 0.8, y0 = H * 0.1;
  x.strokeStyle = '#3b6fb6'; x.lineWidth = Math.max(2, W / 500);
  for (let i = 0; i <= 8; i++) { const y = y0 + (alto * i) / 8; x.globalAlpha = i % 4 ? 0.3 : 0.7; x.beginPath(); x.moveTo(W * 0.03, y); x.lineTo(W * 0.97, y); x.stroke(); }
  x.globalAlpha = 1; x.fillStyle = '#3b6fb6'; x.font = `${Math.round(W / 50)}px system-ui`;
  ['Frente', '3/4', 'Perfil', 'Espalda'].forEach((t, i) => { const cx = W * (0.14 + i * 0.24); x.globalAlpha = 0.4; x.setLineDash([8, 8]); x.beginPath(); x.moveTo(cx, y0); x.lineTo(cx, y0 + alto); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; x.fillText(t, cx - W * 0.03, H * 0.96); });
}
function guiaExpresiones(c) {
  const x = c.getContext('2d'), W = c.width, H = c.height, r = Math.min(W, H) * 0.12;
  x.strokeStyle = '#3b6fb6'; x.lineWidth = Math.max(2, W / 450);
  for (let f = 0; f < 3; f++) for (let k = 0; k < 3; k++) {
    const cx = W * (0.2 + k * 0.3), cy = H * (0.2 + f * 0.3);
    x.globalAlpha = 0.8; x.beginPath(); x.ellipse(cx, cy, r * 0.85, r, 0, 0, Math.PI * 2); x.stroke();
    x.globalAlpha = 0.35; x.beginPath(); x.moveTo(cx - r * 0.85, cy); x.lineTo(cx + r * 0.85, cy); x.moveTo(cx, cy - r); x.lineTo(cx, cy + r); x.stroke();
  }
  x.globalAlpha = 1;
}
function guiaPerspectivaSuelo(c) {
  const x = c.getContext('2d'), W = c.width, H = c.height, hz = H * 0.45;
  x.strokeStyle = '#3b6fb6'; x.lineWidth = Math.max(2, W / 600);
  x.beginPath(); x.moveTo(0, hz); x.lineTo(W, hz); x.stroke();
  x.globalAlpha = 0.35;
  for (let i = -12; i <= 12; i++) { x.beginPath(); x.moveTo(W / 2, hz); x.lineTo(W / 2 + i * W * 0.12, H); x.stroke(); }
  for (let k = 1; k < 10; k++) { const y = hz + (H - hz) * (k / 10) ** 1.8; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  x.globalAlpha = 1;
}

// ---------------------------------------------------------------- catálogo
// Cada entrada: { nombre, nota, icono, crear: async (h) => void }. h son ayudas de la app.
function catalogo(modo, h) {
  if (modo === 'cuadros') return {
    'Vacíos': [
      { nombre: 'Lienzo en blanco', nota: 'Elige el tamaño', icono: 'mas', crear: () => h.nuevo('cuadros') },
      { nombre: 'Storyboard 6 viñetas', nota: 'Planifica la historia antes de animar', icono: 'cuadricula', crear: () => cuadrosConGuia(h, 'Storyboard', 1280, 720, (c) => guiaStoryboard(c, 2, 3)) },
      { nombre: 'Storyboard vertical', nota: '4 viñetas para reels', icono: 'cuadricula', crear: () => cuadrosConGuia(h, 'Storyboard vertical', 720, 1280, (c) => guiaStoryboard(c, 4, 1)) },
      { nombre: 'Hoja de giro', nota: 'Frente, 3/4, perfil y espalda con líneas de altura', icono: 'ciclo', crear: () => cuadrosConGuia(h, 'Hoja de giro', 1280, 720, guiaGiro) },
      { nombre: 'Hoja de expresiones', nota: '9 caras con cruz de guía', icono: 'fantasma', crear: () => cuadrosConGuia(h, 'Expresiones', 1080, 1080, guiaExpresiones) },
      { nombre: 'Suelo en perspectiva', nota: 'Horizonte y rejilla para fondos', icono: 'suelo', crear: () => cuadrosConGuia(h, 'Fondo en perspectiva', 1280, 720, guiaPerspectivaSuelo) },
    ],
    'Básicos': PLANTILLAS.map((p) => ({ nombre: p.nombre, nota: p.grupo + (p.fotogramas ? ` · ${p.fotogramas} fotogramas` : ''), icono: p.fotogramas ? 'play' : 'plantilla',
      crear: () => cuadrosConPlantilla(h, p) })),
    'Complejos': Object.entries(HOJAS_CC0).map(([id, d]) => ({ nombre: d.nombre, nota: `${d.n} fotogramas para calcar · CC0 (Graham Wilson)`, imagen: `recursos/bocetos/${id}.png`,
      crear: () => cuadrosDesdeHoja(h, id, d) })),
  };
  if (modo === 'pixel') return {
    'Vacíos': [
      { nombre: 'Lienzo en blanco', nota: 'Elige el tamaño', icono: 'mas', crear: () => h.nuevo('pixel') },
      ...[[16, 16, 'Icono / objeto'], [32, 32, 'Personaje'], [64, 64, 'Personaje detallado'], [160, 144, 'Pantalla de consola portátil']].map(([w, hh, n]) => ({
        nombre: `${w}×${hh}`, nota: n, icono: 'pixel', crear: () => pixelVacio(h, `Sprite ${w}×${hh}`, w, hh) })),
    ],
    'Básicos': [
      { nombre: 'Silueta 32×32', nota: 'Proporciones de personaje chibi para calcar', icono: 'pixel', crear: () => pixelConGuia(h, 'Personaje', 32, 32, siluetaChibi) },
      { nombre: 'Pelota que rebota', nota: '8 fotogramas con aplastar y estirar', icono: 'play', crear: () => pixelPelota(h) },
      { nombre: 'Tile 16×16', nota: 'Con vista de repetición para fondos', icono: 'cuadricula', crear: () => pixelVacio(h, 'Tile', 16, 16, { tiles: true }) },
      { nombre: 'Ciclo de caminar 32×32', nota: '4 poses clave dibujadas como guía', icono: 'ciclo', crear: () => pixelCaminar(h) },
    ],
    'Complejos': SPRITES_CC0.map((s) => ({ nombre: s.nombre, nota: `${s.ida ? 4 : s.n} fotogramas · CC0`, imagen: `recursos/pixel/${s.archivo}`, recorte: s,
      crear: () => pixelDesdeSprite(h, s) })),
  };
  if (modo === 'huesos') {
    const basicos = ['humanoLado', 'humanoFrente', 'ave', 'pez', 'serpiente', 'tentaculo'];
    return {
      'Vacíos': [
        { nombre: 'Marioneta vacía', nota: 'Monta tus propias piezas o dibuja huesos', icono: 'mas', crear: () => h.nuevo('huesos') },
      ],
      'Básicos': basicos.map((k) => ({ nombre: ESQUELETOS[k].nombre, nota: ESQUELETOS[k].descripcion, icono: 'hueso', crear: () => marionetaCon(h, k) })),
      'Complejos': Object.keys(ESQUELETOS).filter((k) => !basicos.includes(k)).map((k) => ({ nombre: ESQUELETOS[k].nombre, nota: ESQUELETOS[k].descripcion, icono: 'hueso', crear: () => marionetaCon(h, k) })),
    };
  }
  if (modo === '3d') return {
    'Vacíos': [
      { nombre: 'Escena vacía', nota: 'Carga tu propio GLB o FBX', icono: 'mas', crear: () => tresdCon(h, 'Escena 3D', null) },
      { nombre: 'Muñeco articulado', nota: 'Maniquí simple para practicar poses', icono: 'hueso', crear: () => tresdCon(h, 'Muñeco', { tipo: 'ejemplo' }) },
    ],
    'Básicos': [
      { nombre: 'Creador anime', nota: 'Personaje paso a paso con pestañas', icono: 'varita', crear: () => h.crear3D('Personaje anime', { anime: true }) },
      ...Object.entries(PRESETS).map(([k, p]) => ({ nombre: 'Anime · ' + (p.nombre || k), nota: 'Personaje listo para retocar', icono: 'cubo', crear: () => h.crear3D('Personaje ' + (p.nombre || k), { anime: true, preset: k }) })),
    ],
    'Esculpir': [
      { nombre: 'Importar modelo', nota: 'OBJ (con .mtl e imágenes), GLB o FBX para esculpir encima o ponerle huesos', icono: 'importar', crear: () => h.importarEscultura() },
      ...ESCULTURAS.map((e) => ({ nombre: e.nombre, nota: e.nota, icono: e.icono, crear: () => esculturaCon(h, e) })),
    ],
    // galería de personajes: miniatura, y si el esqueleto es humano sirven la captura de movimiento y la biblioteca de animaciones
    'Personajes': MODELOS_CC0.filter((m) => m.grupo === 'Personajes').map((m) => itemModelo(h, m)),
    'Criaturas': MODELOS_CC0.filter((m) => m.grupo === 'Criaturas').map((m) => itemModelo(h, m)),
  };
  return {};
}

export function usarPersonaje(h, m) { return itemModelo(h, m).crear(); }
function itemModelo(h, m) {
  return { nombre: m.nombre, nota: `${m.nota} · CC0 (${m.autor})`, imagen: `recursos/modelos/vista/${m.ext === 'vrm' ? m.archivo : m.archivo}.jpg`,
    crear: () => tresdCon(h, m.nombre, { tipo: 'biblioteca', ruta: `recursos/modelos/${m.archivo}.${m.ext}`, nombre: m.nombre }) };
}

// ---------------------------------------------------------------- creadores: cuadros
async function cuadrosConGuia(h, nombre, w, hh, dibujar) {
  const guia = { id: nuevoId(), nombre: 'Guía', visible: true, opacidad: 0.6, mezcla: 'source-over', bloqueoAlfa: false };
  const dibujo = { id: nuevoId(), nombre: 'Dibujo', visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
  const c = lienzo(w, hh); dibujar(c);
  const celda = 'c-' + nuevoId();
  const p = h.proyectoVacio({ nombre, ancho: w, alto: hh, capas: [guia, dibujo], fotogramas: [{ id: nuevoId(), celdas: { [guia.id]: celda } }] });
  await almacen.guardarProyecto(p, new Map([[celda, await aBlob(c)]]), new Set([celda]));
  return h.abrir('cuadros', p.id);
}
async function cuadrosConPlantilla(h, def) {
  const n = def.fotogramas || 1;
  const p = h.proyectoVacio({ nombre: def.nombre, ancho: 1080, alto: 1080, fotogramas: Array.from({ length: n }, () => ({ id: nuevoId(), celdas: {} })) });
  Object.assign(p.plantilla, { tipo: 'integrada', clave: def.clave, opacidad: 0.4 });
  await almacen.guardarProyecto(p, new Map(), new Set());
  return h.abrir('cuadros', p.id);
}
async function cuadrosDesdeHoja(h, id, d) {
  const img = await cargarImagen(`recursos/bocetos/${id}.png`);
  const W = 720, H = 1080, k = Math.min((H * 0.86) / d.h, (W * 0.8) / d.w);
  const boceto = { id: nuevoId(), nombre: 'Boceto CC0', visible: true, opacidad: 0.45, mezcla: 'source-over', bloqueoAlfa: false };
  const dibujo = { id: nuevoId(), nombre: 'Dibujo', visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
  const fotos = [], celdas = new Map();
  for (let i = 0; i < d.n; i++) {
    const c = lienzo(W, H), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, i * d.w, 0, d.w, d.h, (W - d.w * k) / 2, (H - d.h * k) / 2, d.w * k, d.h * k);
    const celda = 'c-' + nuevoId();
    celdas.set(celda, await aBlob(c));
    fotos.push({ id: nuevoId(), celdas: { [boceto.id]: celda } });
  }
  const p = h.proyectoVacio({ nombre: d.nombre, ancho: W, alto: H, fondo: '#ffffff', capas: [boceto, dibujo], fotogramas: fotos });
  p.fps = 6;
  await almacen.guardarProyecto(p, celdas, new Set(celdas.keys()));
  return h.abrir('cuadros', p.id);
}

// ---------------------------------------------------------------- creadores: pixel
export function proyectoPixel(o) {
  const capa = { id: nuevoId(), nombre: 'Capa 1', visible: true, opacidad: 1 };
  return {
    id: nuevoId(), tipo: 'pixel', nombre: o.nombre || 'Sprite', ancho: o.ancho, alto: o.alto, fps: o.fps || 8, fondo: null,
    paleta: o.paleta || null, capas: o.capas || [capa], fotogramas: o.fotogramas || [{ id: nuevoId(), celdas: {} }],
    tiles: !!o.tiles, creado: Date.now(), modificado: Date.now(), miniatura: null,
  };
}
async function pixelVacio(h, nombre, w, hh, extra = {}) {
  const p = proyectoPixel({ nombre, ancho: w, alto: hh, ...extra });
  await almacen.guardarProyecto(p, new Map(), new Set());
  return h.abrir('pixel', p.id);
}
async function pixelConCapas(h, nombre, w, hh, fotosGuia, opciones = {}) {
  const guia = { id: nuevoId(), nombre: opciones.nombreGuia || 'Guía', visible: true, opacidad: opciones.opacidad ?? 0.35 };
  const dibujo = { id: nuevoId(), nombre: 'Dibujo', visible: true, opacidad: 1 };
  const celdas = new Map(), fotos = [];
  for (const c of fotosGuia) {
    const celda = 'c-' + nuevoId();
    celdas.set(celda, await aBlob(c));
    fotos.push({ id: nuevoId(), celdas: { [guia.id]: celda } });
  }
  const p = proyectoPixel({ nombre, ancho: w, alto: hh, capas: [guia, dibujo], fotogramas: fotos, fps: opciones.fps });
  await almacen.guardarProyecto(p, celdas, new Set(celdas.keys()));
  return h.abrir('pixel', p.id);
}
function siluetaChibi(x) {
  x.fillStyle = '#5b6ee1';
  x.fillRect(10, 3, 12, 11); x.fillRect(9, 5, 14, 7); // cabeza
  x.fillRect(12, 14, 8, 2);                            // cuello
  x.fillRect(10, 16, 12, 8);                           // torso
  x.fillRect(8, 17, 2, 6); x.fillRect(22, 17, 2, 6);   // brazos
  x.fillRect(11, 24, 4, 6); x.fillRect(17, 24, 4, 6);  // piernas
  x.fillStyle = '#ffffff'; x.fillRect(12, 8, 2, 2); x.fillRect(18, 8, 2, 2);
}
async function pixelConGuia(h, nombre, w, hh, dibujar) {
  const c = lienzo(w, hh); dibujar(c.getContext('2d'));
  return pixelConCapas(h, nombre, w, hh, [c]);
}
async function pixelPelota(h) {
  const ys = [4, 9, 15, 21, 24, 21, 15, 9], fotos = [];
  ys.forEach((y, i) => {
    const c = lienzo(32, 32), x = c.getContext('2d');
    const aplasta = i === 4, estira = i === 3 || i === 5;
    const w = aplasta ? 10 : estira ? 6 : 8, hh = aplasta ? 5 : estira ? 10 : 8;
    x.fillStyle = '#d95763'; x.beginPath(); x.ellipse(16, y + (aplasta ? 2 : 0), w / 2, hh / 2, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#595652'; x.fillRect(4, 29, 24, 1);
    fotos.push(c);
  });
  return pixelConCapas(h, 'Pelota que rebota', 32, 32, fotos, { opacidad: 0.5, fps: 10 });
}
async function pixelCaminar(h) {
  // contacto, bajada, paso, subida: piernas y brazos alternos
  const poses = [[-4, 4, 3, -3, 0], [-2, 2, 1, -1, 1], [0, 0, 0, 0, 0], [2, -2, -1, 1, -1]];
  const fotos = poses.map(([pi, pd, bi, bd, dy]) => {
    const c = lienzo(32, 32), x = c.getContext('2d');
    x.fillStyle = '#5b6ee1';
    x.fillRect(13, 4 + dy, 7, 7);          // cabeza
    x.fillRect(14, 11 + dy, 5, 9);         // torso
    x.fillRect(15 + bi, 12 + dy, 2, 7);    // brazo
    x.fillRect(15 + pi, 20 + dy, 2, 8 - dy); x.fillRect(16 + pd, 20 + dy, 2, 8 - dy); // piernas
    x.fillStyle = '#595652'; x.fillRect(2, 28, 28, 1);
    return c;
  });
  return pixelConCapas(h, 'Ciclo de caminar', 32, 32, fotos, { opacidad: 0.5, fps: 6 });
}
async function pixelDesdeSprite(h, s) {
  const img = await cargarImagen(`recursos/pixel/${s.archivo}`);
  const [W, H] = s.lienzo;
  const orden = s.ida ? [0, 1, 0, 2] : Array.from({ length: s.n }, (_, i) => i); // 3 cuadros → paso, quieto, paso
  const fotos = orden.map((i) => {
    const c = lienzo(W, H), x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(img, i * s.fw, s.fila * s.fh, s.fw, s.fh, Math.floor((W - s.fw) / 2), H - s.fh - 1, s.fw, s.fh);
    return c;
  });
  return pixelConCapas(h, s.nombre, W, H, fotos, { opacidad: 1, nombreGuia: 'Base CC0', fps: 8 });
}

// ---------------------------------------------------------------- creadores: marioneta y 3D
// bases para esculpir (la malla se crea en escultor.js al abrir; aquí solo nombres para no cargar three.js en el inicio)
export const ESCULTURAS = [
  { base: 'esfera', nombre: 'Esfera', nota: 'El punto de partida clásico para esculpir', icono: 'punto' },
  { base: 'cubo', nombre: 'Cubo', nota: 'Objetos duros, rocas, edificios', icono: 'cubo' },
  { base: 'cilindro', nombre: 'Cilindro', nota: 'Troncos, columnas, extremidades', icono: 'capas' },
  { base: 'capsula', nombre: 'Cápsula', nota: 'Cuerpos de criaturas', icono: 'gota' },
  { base: 'toro', nombre: 'Toro', nota: 'Anillos y donas', icono: 'ciclo' },
  { base: 'cabeza', nombre: 'Cabeza base', nota: 'Proporciones de una cabeza humana', icono: 'fantasma' },
  { base: 'cuerpo', nombre: 'Cuerpo humano base', nota: 'Maniquí fusionado para esculpir encima', icono: 'hueso' },
  { base: 'cuadrupedo', nombre: 'Cuadrúpedo base', nota: 'Perro, gato o caballo', icono: 'hueso' },
  { base: 'bloques', nombre: 'Maniquí de bloques (hombre)', nota: 'Masas sin fundir: ajusta, funde y talla', icono: 'hueso' },
  { base: 'bloquesM', nombre: 'Maniquí de bloques (mujer)', nota: 'Hombros más estrechos, cadera más ancha', icono: 'hueso' },
  { base: 'mano', nombre: 'Mano por bloques', nota: 'Palma, dedos de tres falanges y pulgar', icono: 'mano' },
];
async function esculturaCon(h, e) {
  const p = { id: nuevoId(), tipo: 'escultura', nombre: 'Escultura · ' + e.nombre, ancho: 1080, alto: 1080, base: e.base, material: 'arcilla', creado: Date.now(), modificado: Date.now(), miniatura: null };
  await almacen.guardarProyecto(p, new Map(), new Set());
  return h.abrir('escultura', p.id);
}
async function marionetaCon(h, clave) {
  const m = { id: nuevoId(), tipo: 'huesos', nombre: ESQUELETOS[clave].nombre, ancho: 1080, alto: 1080, fps: h.fps('marioneta', 12), fondo: '#ffffff',
    duracion: 24, bucle: true, piezas: [], esqueletoInicial: clave, creado: Date.now(), modificado: Date.now(), miniatura: null };
  await almacen.guardarProyecto(m, new Map(), new Set());
  return h.abrir('huesos', m.id);
}
async function tresdCon(h, nombre, modelo) {
  const t = { id: nuevoId(), tipo: '3d', nombre, ancho: 1080, alto: 1080, fps: h.fps('tresd', 24), fondo: '#ffffff',
    duracion: 48, bucle: true, pistas: {}, modelo, creado: Date.now(), modificado: Date.now(), miniatura: null };
  await almacen.guardarProyecto(t, new Map(), new Set());
  return h.abrir('3d', t.id);
}

// ---------------------------------------------------------------- interfaz
const TITULOS = { cuadros: 'Bocetos de cuadro por cuadro', pixel: 'Bocetos de pixel art', huesos: 'Esqueletos y marionetas', '3d': 'Modelos y personajes 3D' };
const AYUDAS = {
  cuadros: 'Empieza sobre una guía: los complejos traen fotogramas de un ciclo real para calcar en la capa «Dibujo».',
  pixel: 'Las bases CC0 se pueden editar, recolorear o usar de referencia para tu propio personaje.',
  huesos: 'Cada esqueleto ya trae piezas, roles y límites de giro: solo tienes que posar o usar la varita.',
  '3d': 'Personajes listos para animar. Los humanoides aceptan la captura de movimiento y la biblioteca de animaciones (hoja de captura); los que traen animaciones propias las tienen en la varita. En «Esculpir» modelas desde cero.',
};
let categoria = 'Vacíos';

export function abrirBocetos(modo, h, inicial) {
  const cat = catalogo(modo, h);
  if (inicial && cat[inicial]) categoria = inicial;
  document.querySelector('#bocTitulo').textContent = TITULOS[modo] || 'Bocetos';
  document.querySelector('#bocAyuda').textContent = AYUDAS[modo] || '';
  const cats = document.querySelector('#bocCategorias'), lista = document.querySelector('#bocLista');
  if (!cat[categoria]) categoria = 'Vacíos';
  const pintar = () => {
    cats.innerHTML = '';
    for (const k of Object.keys(cat)) {
      const b = document.createElement('button');
      b.textContent = `${k} (${cat[k].length})`;
      b.classList.toggle('activo', k === categoria);
      b.addEventListener('click', () => { categoria = k; pintar(); });
      cats.appendChild(b);
    }
    lista.innerHTML = '';
    for (const e of cat[categoria]) {
      const b = document.createElement('button');
      b.className = 'boc-item';
      const mini = document.createElement('span'); mini.className = 'boc-mini';
      if (e.imagen) {
        if (e.recorte) { // recorte del primer fotograma del sprite
          const c = lienzo(e.recorte.fw, e.recorte.fh);
          cargarImagen(e.imagen).then((img) => { const x = c.getContext('2d'); x.drawImage(img, 0, e.recorte.fila * e.recorte.fh, e.recorte.fw, e.recorte.fh, 0, 0, e.recorte.fw, e.recorte.fh); }).catch(() => {});
          c.className = 'pixelado'; mini.appendChild(c);
        } else { const i = new Image(); i.src = e.imagen; i.alt = ''; mini.appendChild(i); }
      } else mini.innerHTML = `<svg><use href="#i-${e.icono || 'boceto'}"/></svg>`;
      const t = document.createElement('span'); t.className = 'boc-textos';
      const nb = document.createElement('b'); nb.textContent = e.nombre;
      const ns = document.createElement('small'); ns.textContent = e.nota || '';
      t.append(nb, ns);
      b.append(mini, t);
      b.addEventListener('click', async () => {
        h.cerrar();
        h.cargando(true);
        try { await e.crear(); } catch (err) { console.error(err); h.avisar('No se pudo crear el boceto: ' + err.message, 4000); } finally { h.cargando(false); }
      });
      lista.appendChild(b);
    }
  };
  pintar();
  h.abrirDialogo('dialogoBocetos');
}
