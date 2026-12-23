// © 2026 Iván. Todos los derechos reservados.
// Modo pixel art: sprites y tiles para juegos, pixel a pixel, con paletas limitadas, capas, fotogramas
// y herramientas automáticas (contorno, sombreado, pixelar una foto, scale2x, animaciones de reposo…).

import * as almacen from './almacen.js';
import * as exportador from './exportar.js';
import { guardarArchivo, compartir, puedeCompartir, vibrar } from './nativo.js';
import { leerAjustes } from './ajustes.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const nuevoId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const emitir = (e) => document.dispatchEvent(new CustomEvent('tuto', { detail: e }));
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const aBlob = (c) => new Promise((r) => c.toBlob(r, 'image/png'));
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- paletas (lospec.com)
export const PALETAS_PIXEL = {
  sweetie16: { nombre: 'Sweetie 16', colores: ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57'] },
  pico8: { nombre: 'PICO-8', colores: ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa'] },
  db16: { nombre: 'DawnBringer 16', colores: ['#140c1c', '#442434', '#30346d', '#4e4a4e', '#854c30', '#346524', '#d04648', '#757161', '#597dce', '#d27d2c', '#8595a1', '#6daa2c', '#d2aa99', '#6dc2ca', '#dad45e', '#deeed6'] },
  db32: { nombre: 'DawnBringer 32', colores: ['#000000', '#222034', '#45283c', '#663931', '#8f563b', '#df7126', '#d9a066', '#eec39a', '#fbf236', '#99e550', '#6abe30', '#37946e', '#4b692f', '#524b24', '#323c39', '#3f3f74', '#306082', '#5b6ee1', '#639bff', '#5fcde4', '#cbdbfc', '#ffffff', '#9badb7', '#847e87', '#696a6a', '#595652', '#76428a', '#ac3232', '#d95763', '#d77bba', '#8f974a', '#8a6f30'] },
  endesga32: { nombre: 'Endesga 32', colores: ['#be4a2f', '#d77643', '#ead4aa', '#e4a672', '#b86f50', '#733e39', '#3e2731', '#a22633', '#e43b44', '#f77622', '#feae34', '#fee761', '#63c74d', '#3e8948', '#265c42', '#193c3e', '#124e89', '#0099db', '#2ce8f5', '#ffffff', '#c0cbdc', '#8b9bb4', '#5a6988', '#3a4466', '#262b44', '#181425', '#ff0044', '#68386c', '#b55088', '#f6757a', '#e8b796', '#c28569'] },
  gameboy: { nombre: 'Consola portátil (4 verdes)', colores: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
  bit1: { nombre: '1 bit', colores: ['#000000', '#ffffff'] },
  grises: { nombre: 'Grises (8)', colores: ['#000000', '#242424', '#494949', '#6d6d6d', '#929292', '#b6b6b6', '#dbdbdb', '#ffffff'] },
};

// ---------------------------------------------------------------- colores
const hexA32 = (h) => { const n = parseInt(h.slice(1, 7), 16); return ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | (n >> 16)) >>> 0; };
const c32AHex = (c) => '#' + [c & 255, (c >> 8) & 255, (c >> 16) & 255].map((v) => v.toString(16).padStart(2, '0')).join('');
const rgb = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24];
const luz = (c) => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const dist2 = (a, b) => { const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b); const rm = (r1 + r2) / 2; return (2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2; };
const TRANSP = 0;

// ---------------------------------------------------------------- estado
let ui = null, P = null, imgs = new Map(), sucias = new Set(), celdas = new Map();
let f = 0, capa = null, herr = 'lapiz', herrPrevia = 'lapiz', tam = 1, color = hexA32('#1a1c2c');
let opc = { perfecto: true, espejoX: false, espejoY: false, rellenoForma: false, global: false, trama: 'ajedrez', sombraOscurecer: true, ajustarSello: true, envolver: true };
let ver = { cuadricula: true, cebolla: true, cebollaDespues: false, mosaico: false, tile: 16, fondo: 'cuadros' };
let vista = { s: 8, ox: 0, oy: 0 }, pilaD = [], pilaR = [], reproduciendo = 0, hoja = null, iniciado = false;
let sel = null, flotante = null, sello = null, previa = null, compuestos = new Map();
const clave = (fid, cid) => fid + '/' + cid;

export const pixelAbierto = () => !!P && !$('#pixel').hidden;

// ---------------------------------------------------------------- interfaz
const HTML = `
<header class="barra">
  <button id="pxVolver" class="icono" title="Volver"><svg><use href="#i-volver"/></svg></button>
  <button id="pxTitulo" class="titulo"><span id="pxNombre"></span><small id="pxInfo"></small></button>
  <button id="pxDeshacer" class="icono" title="Deshacer (o toca con 2 dedos)"><svg><use href="#i-deshacer"/></svg></button>
  <button id="pxRehacer" class="icono" title="Rehacer (o toca con 3 dedos)"><svg><use href="#i-rehacer"/></svg></button>
  <button id="pxExportar" class="boton-exportar" title="Exportar"><svg><use href="#i-exportar"/></svg><span>Exportar</span></button>
</header>
<div id="pxZona" class="zona px-zona">
  <canvas id="pxVista"></canvas>
  <div class="px-lateral flotante">
    <button id="pxTam" class="px-tam" title="Tamaño del lápiz">1</button>
    <button id="pxEspejo" class="icono chico" title="Espejo (pinta simétrico)"><svg><use href="#i-espejo"/></svg></button>
    <button id="pxCuadricula" class="icono chico" title="Cuadrícula"><svg><use href="#i-cuadricula"/></svg></button>
    <button id="pxCebolla" class="icono chico" title="Papel cebolla"><svg><use href="#i-cebolla"/></svg></button>
  </div>
  <button id="pxZoom" class="pildora-zoom flotante" title="Ajustar a la pantalla">100%</button>
  <div id="pxBarraSel" class="barra-seleccion flotante" hidden>
    <button id="pxSelH" class="icono chico" title="Voltear horizontal"><svg><use href="#i-voltearh"/></svg></button>
    <button id="pxSelV" class="icono chico" title="Voltear vertical"><svg><use href="#i-voltearv"/></svg></button>
    <button id="pxSelSello" class="icono chico" title="Usar como sello"><svg><use href="#i-copiar"/></svg></button>
    <button id="pxSelBorrar" class="icono chico" title="Borrar lo seleccionado"><svg><use href="#i-papelera"/></svg></button>
    <span class="sep"></span>
    <button id="pxSelListo" class="icono chico ok" title="Listo"><svg><use href="#i-ok"/></svg></button>
  </div>
  <div id="pxAviso" class="aviso flotante" hidden></div>
</div>
<div id="pxPaleta" class="px-paleta"></div>
<nav class="herramientas px-herramientas">
  <button class="herr activa" data-px="lapiz" title="Lápiz"><svg><use href="#i-pincel"/></svg><i>Lápiz</i></button>
  <button class="herr" data-px="borrador" title="Borrador"><svg><use href="#i-borrador"/></svg><i>Borrar</i></button>
  <button class="herr" data-px="cubeta" title="Cubeta (toca otra vez: rellenar todo ese color)"><svg><use href="#i-relleno"/></svg><i>Cubeta</i></button>
  <button class="herr" data-px="gotero" title="Cuentagotas"><svg><use href="#i-gotero"/></svg><i>Gotero</i></button>
  <button class="herr" data-px="formas" title="Línea, rectángulo y elipse"><svg><use id="pxIcForma" href="#i-linea"/></svg><i>Formas</i></button>
  <button class="herr" data-px="seleccion" title="Seleccionar y mover"><svg><use href="#i-lazo"/></svg><i>Selec.</i></button>
  <button class="herr" data-px="sombra" title="Sombreado con la paleta"><svg><use href="#i-sombra"/></svg><i>Sombra</i></button>
  <button class="herr" data-px="mas" title="Más herramientas"><svg><use href="#i-varita"/></svg><i>Más</i></button>
</nav>
<div class="linea-tiempo">
  <div class="lt-barra">
    <button id="pxPlay" class="boton-play" title="Reproducir"><svg><use href="#i-play"/></svg></button>
    <button id="pxFps" class="pastilla">8 fps</button>
    <span id="pxNum" class="num"></span>
    <span class="hueco"></span>
    <button id="pxCapas" class="icono chico" title="Capas"><svg><use href="#i-capas"/></svg></button>
    <button id="pxFotoBorrar" class="icono chico" title="Borrar fotograma"><svg><use href="#i-papelera"/></svg></button>
    <button id="pxFotoDup" class="icono chico" title="Duplicar fotograma"><svg><use href="#i-duplicar"/></svg></button>
    <button id="pxFotoNuevo" class="icono chico acento" title="Fotograma nuevo"><svg><use href="#i-mas"/></svg></button>
  </div>
  <div id="pxTira" class="tira"></div>
</div>
<div id="pxHoja" class="hoja alta" hidden>
  <div class="hoja-cab"><h2 id="pxHojaTitulo"></h2><div class="cab-acciones"><button class="icono cerrar"><svg><use href="#i-cerrar"/></svg></button></div></div>
  <div id="pxHojaCuerpo" class="hoja-cuerpo"></div>
</div>
<input id="pxArchivo" type="file" accept="image/*" hidden>
<input id="pxColorNativo" type="color" hidden>`;

function construir() {
  if (iniciado) return;
  iniciado = true;
  const s = document.createElement('section');
  s.id = 'pixel'; s.className = 'pantalla'; s.hidden = true;
  s.innerHTML = HTML;
  document.body.insertBefore(s, $('#guia'));
  conectar();
}

// ---------------------------------------------------------------- abrir, guardar, salir
export async function abrirPixel(id, ayudas) {
  ui = ayudas;
  construir();
  // si había otro sprite abierto (por ejemplo, al empezar un tutorial), se guarda y se limpia su estado
  pararPlay(); cerrarHoja(); trazo = null; arrastre = null; gesto = null; punteros.clear();
  if (P) { clearTimeout(tGuardar); await (guardando = guardando.then(guardar)); }
  P = await almacen.leerProyecto(id);
  if (!P || P.tipo !== 'pixel') throw new Error('No es un proyecto de pixel art');
  const aj = leerAjustes().pixel;
  P.paleta ||= [...(PALETAS_PIXEL[aj.paleta] || PALETAS_PIXEL.sweetie16).colores];
  P.fps ||= aj.fps;
  ver.cuadricula = aj.cuadricula;
  ver.mosaico = !!P.tiles;
  ver.tile = Math.max(P.ancho, P.alto) <= 16 ? 8 : 16;
  celdas = await almacen.leerCeldas(id);
  imgs = new Map(); sucias = new Set(); compuestos.clear(); pilaD = []; pilaR = [];
  for (const fo of P.fotogramas) {
    for (const c of P.capas) {
      const img = new ImageData(P.ancho, P.alto);
      const cid = fo.celdas[c.id];
      if (cid && celdas.get(cid)) {
        try {
          const bm = await createImageBitmap(celdas.get(cid));
          const t = lienzo(P.ancho, P.alto), x = t.getContext('2d', { willReadFrequently: true });
          x.drawImage(bm, 0, 0); bm.close?.();
          img.data.set(x.getImageData(0, 0, P.ancho, P.alto).data);
        } catch (e) { console.error(e); }
      }
      imgs.set(clave(fo.id, c.id), img);
    }
  }
  f = 0; capa = P.capas[P.capas.length - 1].id;
  color = hexA32(P.paleta[0] || '#000000');
  sel = null; flotante = null; previa = null;
  for (const s of ['inicio', 'editor', 'marioneta', 'tresd', 'guia', 'esculpir']) { const e = $('#' + s); if (e) e.hidden = true; }
  $('#pixel').hidden = false;
  ponerHerr('lapiz');
  pintarPaleta(); pintarTira(); actualizarTitulo(); botones();
  requestAnimationFrame(() => { redimensionar(); encuadrar(); });
  emitir('abrirPixel');
}

let tGuardar = 0, guardando = Promise.resolve();
function programarGuardado(ms = 1500) { clearTimeout(tGuardar); tGuardar = setTimeout(() => { guardando = guardando.then(guardar); }, ms); }
async function guardar() {
  if (!P) return;
  clearTimeout(tGuardar);
  const nuevas = new Map();
  for (const k of sucias) {
    const [fid, cid] = k.split('/');
    const fo = P.fotogramas.find((x) => x.id === fid);
    const img = imgs.get(k);
    if (!fo || !img || !P.capas.some((c) => c.id === cid)) continue;
    if (vacia(img)) { delete fo.celdas[cid]; continue; }
    const t = lienzo(P.ancho, P.alto); t.getContext('2d').putImageData(img, 0, 0);
    const id = 'px-' + nuevoId();
    nuevas.set(id, await aBlob(t));
    fo.celdas[cid] = id;
  }
  sucias.clear();
  // miniatura nítida
  const m = 160, k = Math.max(1, Math.floor(m / Math.max(P.ancho, P.alto)));
  const mc = lienzo(P.ancho * k, P.alto * k), mx = mc.getContext('2d');
  mx.imageSmoothingEnabled = false; mx.drawImage(compuesto(0), 0, 0, mc.width, mc.height);
  P.miniatura = mc.toDataURL('image/png');
  P.modificado = Date.now();
  const enUso = new Set();
  P.fotogramas.forEach((fo) => Object.values(fo.celdas).forEach((c) => c && enUso.add(c)));
  await almacen.guardarProyecto(P, nuevas, enUso);
}
function vacia(img) { const d = new Uint32Array(img.data.buffer); for (let i = 0; i < d.length; i++) if (d[i] >>> 24) return false; return true; }

export async function salirPixel() {
  pararPlay(); aplicarFlotante(); cerrarHoja();
  await (guardando = guardando.then(guardar));
  P = null;
  ui.mostrarInicio();
}
export function atrasPixel() {
  if (!pixelAbierto()) return false;
  if (reproduciendo) { pararPlay(); return true; }
  if (hoja) { cerrarHoja(); return true; }
  if (sel || flotante) { aplicarFlotante(); sel = null; botonesSel(); pintar(); return true; }
  salirPixel();
  return true;
}

// ---------------------------------------------------------------- datos
const fotoActual = () => P.fotogramas[f];
const imgDe = (fi = f, cid = capa) => imgs.get(clave(P.fotogramas[fi].id, cid));
const datos = (img) => new Uint32Array(img.data.buffer);
function marcar(fi = f, cid = capa) { sucias.add(clave(P.fotogramas[fi].id, cid)); compuestos.delete(P.fotogramas[fi].id); }

function compuesto(fi) {
  const fo = P.fotogramas[fi];
  if (compuestos.has(fo.id)) return compuestos.get(fo.id);
  const c = lienzo(P.ancho, P.alto), x = c.getContext('2d');
  const t = lienzo(P.ancho, P.alto), tx = t.getContext('2d');
  for (const cp of P.capas) {
    if (!cp.visible) continue;
    tx.putImageData(imgs.get(clave(fo.id, cp.id)), 0, 0);
    x.globalAlpha = cp.opacidad ?? 1;
    x.drawImage(t, 0, 0);
  }
  compuestos.set(fo.id, c);
  return c;
}

// ---------------------------------------------------------------- deshacer
function apuntarPix(fi = f, cid = capa) { apuntar({ tipo: 'pix', fid: P.fotogramas[fi].id, cid, datos: imgs.get(clave(P.fotogramas[fi].id, cid)).data.slice() }); }
function apuntarTodo() {
  const copia = new Map(); imgs.forEach((v, k) => copia.set(k, v.data.slice()));
  apuntar({ tipo: 'todo', P: JSON.stringify({ capas: P.capas, fotogramas: P.fotogramas, ancho: P.ancho, alto: P.alto, paleta: P.paleta }), imgs: copia, f, capa });
}
function apuntar(e) { pilaD.push(e); if (pilaD.length > 60) pilaD.shift(); pilaR = []; botones(); }
function estadoDe(e) {
  if (e.tipo === 'pix') return { ...e, datos: imgs.get(clave(e.fid, e.cid))?.data.slice() };
  const copia = new Map(); imgs.forEach((v, k) => copia.set(k, v.data.slice()));
  return { tipo: 'todo', P: JSON.stringify({ capas: P.capas, fotogramas: P.fotogramas, ancho: P.ancho, alto: P.alto, paleta: P.paleta }), imgs: copia, f, capa };
}
function restaurar(e) {
  if (e.tipo === 'pix') {
    const img = imgs.get(clave(e.fid, e.cid));
    if (!img) return;
    img.data.set(e.datos);
    sucias.add(clave(e.fid, e.cid)); compuestos.delete(e.fid);
  } else {
    const q = JSON.parse(e.P);
    Object.assign(P, q);
    imgs = new Map();
    e.imgs.forEach((d, k) => { const img = new ImageData(P.ancho, P.alto); img.data.set(d); imgs.set(k, img); sucias.add(k); });
    f = Math.min(e.f, P.fotogramas.length - 1); capa = P.capas.some((c) => c.id === e.capa) ? e.capa : P.capas[P.capas.length - 1].id;
    compuestos.clear();
    pintarPaleta(); redimensionar(); actualizarTitulo();
  }
  pintarTira(); pintar(); programarGuardado();
}
function deshacer() { aplicarFlotante(); const e = pilaD.pop(); if (!e) return; pilaR.push(estadoDe(e)); restaurar(e); botones(); vibrar(); avisar('Deshecho', 700); }
function rehacer() { const e = pilaR.pop(); if (!e) return; pilaD.push(estadoDe(e)); restaurar(e); botones(); vibrar(); avisar('Rehecho', 700); }
function botones() { if (!iniciado) return; $('#pxDeshacer').disabled = !pilaD.length; $('#pxRehacer').disabled = !pilaR.length; }

// ---------------------------------------------------------------- vista
let cv = null, cx = null, dpr = 1;
function redimensionar() {
  if (!P) return;
  cv = $('#pxVista'); cx = cv.getContext('2d');
  const z = $('#pxZona');
  dpr = Math.min(devicePixelRatio || 1, 3);
  cv.width = Math.round(z.clientWidth * dpr); cv.height = Math.round(z.clientHeight * dpr);
  cv.style.width = z.clientWidth + 'px'; cv.style.height = z.clientHeight + 'px';
  pintar();
}
function encuadrar() {
  if (!cv) return;
  const W = cv.width / dpr, H = cv.height / dpr;
  vista.s = Math.max(1, Math.floor(Math.min((W - 40) / P.ancho, (H - 40) / P.alto)));
  vista.ox = (W - P.ancho * vista.s) / 2; vista.oy = (H - P.alto * vista.s) / 2;
  pintar();
}
const aArte = (sx, sy) => [Math.floor((sx - vista.ox) / vista.s), Math.floor((sy - vista.oy) / vista.s)];

let pedido = 0;
function pintar() { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; dibujar(); }); }
function dibujar() {
  if (!P || !cx) return;
  const W = cv.width, H = cv.height, s = vista.s * dpr, ox = vista.ox * dpr, oy = vista.oy * dpr, w = P.ancho * s, h = P.alto * s;
  const est = getComputedStyle(document.documentElement);
  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.fillStyle = est.getPropertyValue('--zona').trim() || '#111'; cx.fillRect(0, 0, W, H);
  cx.imageSmoothingEnabled = false;
  const fondo = () => {
    if (ver.fondo === 'oscuro') { cx.fillStyle = '#2a2a33'; cx.fillRect(ox, oy, w, h); return; }
    if (ver.fondo === 'claro') { cx.fillStyle = '#ffffff'; cx.fillRect(ox, oy, w, h); return; }
    const t = Math.max(4, Math.round(8 * dpr));
    cx.save(); cx.beginPath(); cx.rect(ox, oy, w, h); cx.clip();
    cx.fillStyle = '#d6d6dc'; cx.fillRect(ox, oy, w, h); cx.fillStyle = '#f4f4f6';
    for (let y = 0; y < h; y += t) for (let x = ((y / t) % 2) * t; x < w; x += 2 * t) cx.fillRect(ox + x, oy + y, t, t);
    cx.restore();
  };
  fondo();
  if (ver.mosaico && !reproduciendo) {
    cx.globalAlpha = 0.55;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) { cx.drawImage(compuesto(f), ox + i * w, oy + j * h, w, h); }
    cx.globalAlpha = 1;
  }
  if (ver.cebolla && !reproduciendo && P.fotogramas.length > 1) {
    const ant = f - 1 >= 0 ? f - 1 : null, sig = f + 1 < P.fotogramas.length ? f + 1 : null;
    if (ant != null) { cx.globalAlpha = 0.28; cx.drawImage(tenido(ant, '#ff5a5a'), ox, oy, w, h); }
    if (ver.cebollaDespues && sig != null) { cx.globalAlpha = 0.22; cx.drawImage(tenido(sig, '#3fb6ff'), ox, oy, w, h); }
    cx.globalAlpha = 1;
  }
  cx.drawImage(compuesto(reproduciendo ? cuadroPlay : f), ox, oy, w, h);
  if (previa) { const t = lienzo(P.ancho, P.alto); t.getContext('2d').putImageData(previa, 0, 0); cx.drawImage(t, ox, oy, w, h); }
  if (flotante) { const t = lienzo(flotante.w, flotante.h); t.getContext('2d').putImageData(flotante.img, 0, 0); cx.drawImage(t, ox + flotante.x * s, oy + flotante.y * s, flotante.w * s, flotante.h * s); }
  if (ver.cuadricula && s >= 6 * dpr && !reproduciendo) {
    cx.lineWidth = 1;
    cx.strokeStyle = 'rgba(0,0,0,.13)';
    cx.beginPath();
    for (let x = 0; x <= P.ancho; x++) { const X = Math.round(ox + x * s) + 0.5; cx.moveTo(X, oy); cx.lineTo(X, oy + h); }
    for (let y = 0; y <= P.alto; y++) { const Y = Math.round(oy + y * s) + 0.5; cx.moveTo(ox, Y); cx.lineTo(ox + w, Y); }
    cx.stroke();
    cx.strokeStyle = 'rgba(40,110,220,.45)';
    cx.beginPath();
    for (let x = 0; x <= P.ancho; x += ver.tile) { const X = Math.round(ox + x * s) + 0.5; cx.moveTo(X, oy); cx.lineTo(X, oy + h); }
    for (let y = 0; y <= P.alto; y += ver.tile) { const Y = Math.round(oy + y * s) + 0.5; cx.moveTo(ox, Y); cx.lineTo(ox + w, Y); }
    cx.stroke();
  }
  if (opc.espejoX || opc.espejoY) {
    cx.strokeStyle = 'rgba(255,90,46,.8)'; cx.setLineDash([6, 6]); cx.lineWidth = 1.5 * dpr; cx.beginPath();
    if (opc.espejoX) { cx.moveTo(ox + w / 2, oy); cx.lineTo(ox + w / 2, oy + h); }
    if (opc.espejoY) { cx.moveTo(ox, oy + h / 2); cx.lineTo(ox + w, oy + h / 2); }
    cx.stroke(); cx.setLineDash([]);
  }
  const r = flotante || sel;
  if (r && r.w > 0) {
    cx.lineWidth = 1.5 * dpr; cx.strokeStyle = '#fff'; cx.setLineDash([5 * dpr, 4 * dpr]);
    cx.strokeRect(ox + r.x * s, oy + r.y * s, r.w * s, r.h * s);
    cx.strokeStyle = '#000'; cx.lineDashOffset = 4.5 * dpr; cx.strokeRect(ox + r.x * s, oy + r.y * s, r.w * s, r.h * s);
    cx.setLineDash([]); cx.lineDashOffset = 0;
  }
  cx.strokeStyle = 'rgba(0,0,0,.5)'; cx.lineWidth = 1; cx.strokeRect(ox - 0.5, oy - 0.5, w + 1, h + 1);
  $('#pxZoom').textContent = '×' + (vista.s >= 2 ? Math.round(vista.s) : vista.s.toFixed(1));
}
const tintes = new Map();
function tenido(fi, col) {
  const k = P.fotogramas[fi].id + col;
  const base = compuesto(fi);
  if (tintes.get(k)?.base === base) return tintes.get(k).c;
  const c = lienzo(P.ancho, P.alto), x = c.getContext('2d');
  x.drawImage(base, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, P.ancho, P.alto);
  tintes.set(k, { base, c });
  return c;
}

// ---------------------------------------------------------------- pintar pixeles
function puntosEspejo(x, y) {
  const r = [[x, y]];
  if (opc.espejoX) r.push([P.ancho - 1 - x, y]);
  if (opc.espejoY) r.push([x, P.alto - 1 - y]);
  if (opc.espejoX && opc.espejoY) r.push([P.ancho - 1 - x, P.alto - 1 - y]);
  return r;
}
function ponerUno(d, x, y, c) { if (x >= 0 && y >= 0 && x < P.ancho && y < P.alto) d[y * P.ancho + x] = c; }
function patronTrama(x, y) {
  if (opc.trama === 'ajedrez') return (x + y) % 2 === 0;
  if (opc.trama === '25') return x % 2 === 0 && y % 2 === 0;
  if (opc.trama === '75') return !(x % 2 === 1 && y % 2 === 1);
  return y % 2 === 0; // líneas
}
let trazo = null;
function sello32(x, y, c) {
  const d = trazo.d, n = tam, o = Math.floor((n - 1) / 2);
  for (const [px, py] of puntosEspejo(x, y)) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const X = px - o + i, Y = py - o + j;
      if (X < 0 || Y < 0 || X >= P.ancho || Y >= P.alto) continue;
      const k = Y * P.ancho + X;
      if (herr === 'trama' && !patronTrama(X, Y)) continue;
      if (herr === 'sombra') {
        if (trazo.hechos.has(k) || !(d[k] >>> 24)) continue;
        trazo.hechos.add(k);
        d[k] = sombrear(d[k], opc.sombraOscurecer);
        continue;
      }
      d[k] = c;
    }
  }
}
function lineaPx(x0, y0, x1, y1, fn) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let e = dx + dy;
  for (;;) { fn(x0, y0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
function empezarTrazo(x, y) {
  const img = imgDe();
  trazo = { d: datos(img), copia: img.data.slice(), antes: new Uint32Array(img.data.slice().buffer), ult: [x, y], pts: [], hechos: new Set() };
  pasoTrazo(x, y, true);
}
function pasoTrazo(x, y, primero = false) {
  const c = herr === 'borrador' ? TRANSP : color;
  const una = (px, py) => {
    sello32(px, py, c);
    if (opc.perfecto && tam === 1 && (herr === 'lapiz' || herr === 'borrador')) {
      const pts = trazo.pts, u = pts[pts.length - 1];
      if (u && u[0] === px && u[1] === py) return;
      pts.push([px, py]);
      if (pts.length >= 3) {
        const [a, b, cc] = pts.slice(-3);
        if ((a[0] === b[0] || a[1] === b[1]) && (cc[0] === b[0] || cc[1] === b[1]) && a[0] !== cc[0] && a[1] !== cc[1]) {
          for (const [ex, ey] of puntosEspejo(b[0], b[1])) { const k = ey * P.ancho + ex; if (k >= 0 && k < trazo.d.length) trazo.d[k] = trazo.antes[k]; }
          pts.splice(pts.length - 2, 1);
        }
      }
    }
  };
  if (primero) una(x, y); else lineaPx(trazo.ult[0], trazo.ult[1], x, y, una);
  trazo.ult = [x, y];
  marcar(); pintar();
}
function terminarTrazo() {
  if (!trazo) return;
  const img = imgDe();
  let cambio = false; const a = new Uint32Array(trazo.copia.buffer), d = datos(img);
  for (let i = 0; i < d.length; i++) if (a[i] !== d[i]) { cambio = true; break; }
  if (cambio) { apuntar({ tipo: 'pix', fid: fotoActual().id, cid: capa, datos: trazo.copia }); programarGuardado(); emitir('pxPintar'); }
  trazo = null;
  pintarTira(true);
}

// sombreado: el color vecino más oscuro (o claro) de la paleta con un tono parecido
function sombrear(c, oscurecer) {
  const L = luz(c), [r, g, b] = rgb(c);
  let mejor = null, pm = Infinity;
  for (const h of P.paleta) {
    const k = hexA32(h); if (k === (c | 0xff000000) >>> 0) continue;
    const Lk = luz(k), dl = oscurecer ? L - Lk : Lk - L;
    if (dl <= 0.02) continue;
    const [r2, g2, b2] = rgb(k);
    const cr = (r - L * 255) - (r2 - Lk * 255), cg = (g - L * 255) - (g2 - Lk * 255), cb = (b - L * 255) - (b2 - Lk * 255);
    const p = (dl - 0.14) ** 2 * 40000 + (cr * cr + cg * cg + cb * cb);
    if (p < pm) { pm = p; mejor = k; }
  }
  if (mejor != null) return mejor;
  // sin paleta suficiente: mezcla con negro o blanco
  const t = oscurecer ? 0.72 : 1.25;
  return ((255 << 24) | (limitar(Math.round(b * t), 0, 255) << 16) | (limitar(Math.round(g * t), 0, 255) << 8) | limitar(Math.round(r * t), 0, 255)) >>> 0;
}

function rellenar(x, y) {
  const img = imgDe(), d = datos(img), W = P.ancho, H = P.alto;
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const objetivo = d[y * W + x], nuevo = color;
  if (objetivo === nuevo) return;
  apuntarPix();
  if (opc.global) { for (let i = 0; i < d.length; i++) if (d[i] === objetivo) d[i] = nuevo; }
  else {
    const pila = [y * W + x];
    while (pila.length) {
      const k = pila.pop();
      if (d[k] !== objetivo) continue;
      d[k] = nuevo;
      const px = k % W, py = (k - px) / W;
      if (px > 0) pila.push(k - 1); if (px < W - 1) pila.push(k + 1);
      if (py > 0) pila.push(k - W); if (py < H - 1) pila.push(k + W);
    }
  }
  marcar(); pintar(); pintarTira(true); programarGuardado(); emitir('pxRelleno');
}
function cuentagotas(x, y) {
  if (x < 0 || y < 0 || x >= P.ancho || y >= P.alto) return;
  const d = compuesto(f).getContext('2d').getImageData(x, y, 1, 1).data;
  if (!d[3]) { avisar('Ahí no hay color (transparente)'); return; }
  color = ((255 << 24) | (d[2] << 16) | (d[1] << 8) | d[0]) >>> 0;
  const hex = c32AHex(color);
  if (!P.paleta.includes(hex)) { P.paleta.push(hex); programarGuardado(); }
  pintarPaleta();
  ponerHerr(herrPrevia && herrPrevia !== 'gotero' ? herrPrevia : 'lapiz');
  avisar('Color ' + hex);
}

// ---------------------------------------------------------------- formas
let forma = 'linea';
function previaForma(x0, y0, x1, y1) {
  previa = new ImageData(P.ancho, P.alto);
  const d = datos(previa);
  pixelesForma(x0, y0, x1, y1, (x, y) => { for (const [a, b] of puntosEspejo(x, y)) ponerUno(d, a, b, color); });
  pintar();
}
function pixelesForma(x0, y0, x1, y1, fn) {
  if (forma === 'linea') { lineaPx(x0, y0, x1, y1, (x, y) => { const o = Math.floor((tam - 1) / 2); for (let j = 0; j < tam; j++) for (let i = 0; i < tam; i++) fn(x - o + i, y - o + j); }); return; }
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
  if (forma === 'rect') {
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (opc.rellenoForma || x === ax || x === bx || y === ay || y === by) fn(x, y);
    return;
  }
  const cxe = (ax + bx + 1) / 2, cye = (ay + by + 1) / 2, rx = (bx - ax + 1) / 2, ry = (by - ay + 1) / 2;
  const dentro = (x, y) => ((x + 0.5 - cxe) / rx) ** 2 + ((y + 0.5 - cye) / ry) ** 2 <= 1.0001;
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
    if (!dentro(x, y)) continue;
    if (opc.rellenoForma || !dentro(x - 1, y) || !dentro(x + 1, y) || !dentro(x, y - 1) || !dentro(x, y + 1)) fn(x, y);
  }
}
function confirmarForma(x0, y0, x1, y1) {
  previa = null;
  apuntarPix();
  const d = datos(imgDe());
  pixelesForma(x0, y0, x1, y1, (x, y) => { for (const [a, b] of puntosEspejo(x, y)) ponerUno(d, a, b, color); });
  marcar(); pintar(); pintarTira(true); programarGuardado(); emitir('pxForma');
}

// ---------------------------------------------------------------- selección, flotante y sello
function levantar() {
  if (!sel || flotante) return;
  apuntarPix();
  const img = imgDe(), d = datos(img), fl = new ImageData(sel.w, sel.h), fd = datos(fl);
  for (let y = 0; y < sel.h; y++) for (let x = 0; x < sel.w; x++) {
    const X = sel.x + x, Y = sel.y + y;
    if (X < 0 || Y < 0 || X >= P.ancho || Y >= P.alto) continue;
    fd[y * sel.w + x] = d[Y * P.ancho + X]; d[Y * P.ancho + X] = TRANSP;
  }
  flotante = { ...sel, img: fl };
  marcar();
}
function estampar(img, x0, y0) {
  const d = datos(imgDe()), s = datos(img);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const c = s[y * img.width + x]; if (!(c >>> 24)) continue;
    ponerUno(d, x0 + x, y0 + y, c);
  }
  marcar();
}
function aplicarFlotante() {
  if (!flotante || !P) return;
  estampar(flotante.img, flotante.x, flotante.y);
  sel = { x: flotante.x, y: flotante.y, w: flotante.w, h: flotante.h };
  flotante = null;
  pintar(); pintarTira(true); programarGuardado();
}
function botonesSel() { if (iniciado) $('#pxBarraSel').hidden = !(sel || flotante); }
function imgSeleccion() {
  if (flotante) return flotante.img;
  const img = new ImageData(sel.w, sel.h), d = datos(img), src = datos(imgDe());
  for (let y = 0; y < sel.h; y++) for (let x = 0; x < sel.w; x++) { const X = sel.x + x, Y = sel.y + y; if (X >= 0 && Y >= 0 && X < P.ancho && Y < P.alto) d[y * sel.w + x] = src[Y * P.ancho + X]; }
  return img;
}
function voltearImg(img, horizontal) {
  const d = datos(img), w = img.width, h = img.height, n = new Uint32Array(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) n[y * w + x] = horizontal ? d[y * w + (w - 1 - x)] : d[(h - 1 - y) * w + x];
  d.set(n);
}

// ---------------------------------------------------------------- gestos
const punteros = new Map();
let gesto = null, toque = null, arrastre = null;
function conectarGestos() {
  const z = $('#pxZona');
  z.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.flotante')) return;
    z.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    const n = punteros.size;
    if (n === 1) toque = { t: performance.now(), max: 1, mov: 0, x: e.offsetX, y: e.offsetY };
    else if (toque) toque.max = Math.max(toque.max, n);
    if (reproduciendo) { pararPlay(); return; }
    if (n === 1) empezarHerr(e.offsetX, e.offsetY);
    else if (n === 2) {
      // el segundo dedo cancela lo que hacía el primero (si apenas empezó)
      cancelarHerr();
      const [a, b] = [...punteros.values()];
      gesto = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, s: vista.s, ox: vista.ox, oy: vista.oy };
    }
  });
  z.addEventListener('pointermove', (e) => {
    const p = punteros.get(e.pointerId); if (!p) return;
    if (toque) toque.mov = Math.max(toque.mov, Math.hypot(e.offsetX - toque.x, e.offsetY - toque.y));
    p.x = e.offsetX; p.y = e.offsetY;
    if (punteros.size >= 2 && gesto) {
      const [a, b] = [...punteros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const s = limitar(gesto.s * (d / gesto.d), 0.5, 80);
      const ns = s >= 2 ? Math.round(s) : s;
      vista.s = ns;
      vista.ox = mx - (gesto.cx - gesto.ox) * (ns / gesto.s);
      vista.oy = my - (gesto.cy - gesto.oy) * (ns / gesto.s);
      pintar();
    } else if (punteros.size === 1) moverHerr(e.offsetX, e.offsetY);
  });
  const fin = (e) => {
    if (!punteros.has(e.pointerId)) return;
    punteros.delete(e.pointerId);
    if (punteros.size === 0) {
      if (gesto) gesto = null; else soltarHerr();
      const aj = leerAjustes();
      if (toque && toque.max >= 2 && toque.mov < 12 && performance.now() - toque.t < 320 && aj.gestoDeshacer) (toque.max === 2 ? deshacer : rehacer)();
      toque = null;
    }
  };
  z.addEventListener('pointerup', fin);
  z.addEventListener('pointercancel', fin);
  z.addEventListener('wheel', (e) => {
    e.preventDefault();
    const s0 = vista.s, s = limitar(Math.round(s0 * (e.deltaY < 0 ? 1.25 : 0.8)) || 1, 1, 80);
    vista.ox = e.offsetX - (e.offsetX - vista.ox) * (s / s0); vista.oy = e.offsetY - (e.offsetY - vista.oy) * (s / s0); vista.s = s; pintar();
  }, { passive: false });
}

function empezarHerr(sx, sy) {
  const [x, y] = aArte(sx, sy);
  if (['lapiz', 'borrador', 'sombra', 'trama'].includes(herr)) { empezarTrazo(x, y); return; }
  if (herr === 'cubeta') { rellenar(x, y); return; }
  if (herr === 'gotero') { cuentagotas(x, y); return; }
  if (herr === 'formas') { arrastre = { x0: x, y0: y, x1: x, y1: y }; previaForma(x, y, x, y); return; }
  if (herr === 'seleccion') {
    const r = flotante || sel;
    if (r && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) { levantar(); arrastre = { mover: true, x, y, fx: flotante.x, fy: flotante.y }; return; }
    aplicarFlotante();
    sel = null; arrastre = { x0: x, y0: y }; botonesSel(); pintar(); return;
  }
  if (herr === 'sello' && sello) {
    apuntarPix();
    arrastre = { sello: true, ult: null };
    estamparSello(x, y);
    return;
  }
  if (herr === 'desplazar') { apuntarPix(); arrastre = { x, y, base: imgDe().data.slice(), dx: 0, dy: 0 }; }
}
function estamparSello(x, y) {
  let X = x - Math.floor(sello.width / 2), Y = y - Math.floor(sello.height / 2);
  if (opc.ajustarSello) { X = Math.floor(x / sello.width) * sello.width; Y = Math.floor(y / sello.height) * sello.height; }
  const k = X + ',' + Y;
  if (arrastre.ult === k) return;
  arrastre.ult = k;
  estampar(sello, X, Y);
  pintar();
}
function moverHerr(sx, sy) {
  const [x, y] = aArte(sx, sy);
  if (trazo) { if (x !== trazo.ult[0] || y !== trazo.ult[1]) pasoTrazo(x, y); return; }
  if (!arrastre) return;
  if (herr === 'formas') { arrastre.x1 = x; arrastre.y1 = y; previaForma(arrastre.x0, arrastre.y0, x, y); return; }
  if (herr === 'seleccion') {
    if (arrastre.mover) { flotante.x = arrastre.fx + x - arrastre.x; flotante.y = arrastre.fy + y - arrastre.y; pintar(); return; }
    const ax = limitar(Math.min(arrastre.x0, x), 0, P.ancho - 1), ay = limitar(Math.min(arrastre.y0, y), 0, P.alto - 1);
    const bx = limitar(Math.max(arrastre.x0, x), 0, P.ancho - 1), by = limitar(Math.max(arrastre.y0, y), 0, P.alto - 1);
    sel = { x: ax, y: ay, w: bx - ax + 1, h: by - ay + 1 }; pintar(); return;
  }
  if (herr === 'sello' && arrastre.sello) { estamparSello(x, y); return; }
  if (herr === 'desplazar') {
    const dx = x - arrastre.x, dy = y - arrastre.y;
    if (dx === arrastre.dx && dy === arrastre.dy) return;
    arrastre.dx = dx; arrastre.dy = dy;
    const src = new Uint32Array(arrastre.base.buffer), d = datos(imgDe()), W = P.ancho, H = P.alto;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let si = i - dx, sj = j - dy;
      if (opc.envolver) { si = ((si % W) + W) % W; sj = ((sj % H) + H) % H; d[j * W + i] = src[sj * W + si]; }
      else d[j * W + i] = si >= 0 && sj >= 0 && si < W && sj < H ? src[sj * W + si] : TRANSP;
    }
    marcar(); pintar();
  }
}
function soltarHerr() {
  if (trazo) { terminarTrazo(); return; }
  if (!arrastre) return;
  const a = arrastre; arrastre = null;
  if (herr === 'formas') { confirmarForma(a.x0, a.y0, a.x1, a.y1); return; }
  if (herr === 'seleccion') { botonesSel(); if (!a.mover && sel) emitir('pxSeleccion'); pintar(); return; }
  if (herr === 'sello' || herr === 'desplazar') { pintarTira(true); programarGuardado(); if (herr === 'sello') emitir('pxEstampar'); }
}
function cancelarHerr() {
  if (trazo) { imgDe().data.set(trazo.copia); trazo = null; marcar(); }
  if (arrastre?.base) imgDe().data.set(arrastre.base);
  if (arrastre?.sello) { const e = pilaD.pop(); if (e) restaurar(e); }
  arrastre = null; previa = null; pintar();
}

// ---------------------------------------------------------------- herramientas
function ponerHerr(h) {
  if (h !== 'seleccion') { aplicarFlotante(); sel = null; botonesSel(); }
  if (h === 'gotero' && herr !== 'gotero') herrPrevia = herr;
  herr = h;
  const visible = ['trama', 'sello', 'desplazar'].includes(h) ? 'mas' : h;
  $$('[data-px]').forEach((b) => b.classList.toggle('activa', b.dataset.px === visible));
  $('#pxTam').hidden = !['lapiz', 'borrador', 'sombra', 'trama', 'formas'].includes(h);
  pintar();
}
const NOMBRES = { lapiz: 'Lápiz', borrador: 'Borrador', cubeta: 'Cubeta', gotero: 'Cuentagotas', formas: 'Formas', seleccion: 'Selección', sombra: 'Sombreado', trama: 'Trama', sello: 'Sello', desplazar: 'Desplazar capa' };
function tocarHerr(h) {
  if (h === 'mas') { abrirMas(); return; }
  if (herr === h) { opcionesHerr(h); return; }
  ponerHerr(h);
  emitir('pxHerr:' + h);
  avisar(NOMBRES[h] + (['cubeta', 'formas', 'sombra', 'lapiz', 'borrador'].includes(h) ? ' · toca otra vez para opciones' : ''), 1200);
}
function opcionesHerr(h) {
  if (h === 'lapiz' || h === 'borrador') {
    abrirHoja(NOMBRES[h], [
      seg('Tamaño', [1, 2, 3, 4].map((n) => [n + ' px', n]), tam, (v) => { tam = v; $('#pxTam').textContent = v; }),
      inter('Pixel perfect (quita las esquinas dobles al dibujar líneas de 1 px)', opc.perfecto, (v) => { opc.perfecto = v; }),
      inter('Espejo horizontal', opc.espejoX, (v) => { opc.espejoX = v; pintar(); }),
      inter('Espejo vertical', opc.espejoY, (v) => { opc.espejoY = v; pintar(); }),
    ]);
  } else if (h === 'cubeta') {
    abrirHoja('Cubeta', [
      seg('Modo', [['Zona conectada', false], ['Todo ese color', true]], opc.global, (v) => { opc.global = v; }),
      ayuda('«Todo ese color» cambia cada pixel de ese color en la capa: perfecto para recolorear un sprite.'),
    ]);
  } else if (h === 'formas') {
    abrirHoja('Formas', [
      seg('Forma', [['Línea', 'linea'], ['Rectángulo', 'rect'], ['Elipse', 'elipse']], forma, (v) => { forma = v; $('#pxIcForma').setAttribute('href', '#i-' + v); }),
      inter('Rellenar', opc.rellenoForma, (v) => { opc.rellenoForma = v; }),
      seg('Grosor de línea', [1, 2, 3].map((n) => [n + ' px', n]), Math.min(tam, 3), (v) => { tam = v; $('#pxTam').textContent = v; }),
    ]);
  } else if (h === 'sombra') {
    abrirHoja('Sombreado', [
      seg('Al pasar el dedo', [['Oscurecer', true], ['Aclarar', false]], opc.sombraOscurecer, (v) => { opc.sombraOscurecer = v; }),
      ayuda('Cambia cada pixel por el color vecino más oscuro (o claro) de tu paleta con un tono parecido. Cada pixel cambia una sola vez por trazo.'),
    ]);
  } else if (h === 'seleccion') {
    abrirHoja('Selección', [ayuda('Arrastra para marcar un rectángulo. Arrastra dentro para moverlo. Arriba: voltear, usar como sello, borrar y ✓.')]);
  }
}

function abrirMas() {
  abrirHoja('Más herramientas', [
    grid([
      ['trama', 'Trama', 'Pinta con patrón (dithering)', () => { ponerHerr('trama'); cerrarHoja(); avisar('Trama: pinta en patrón. Toca «Más» para cambiar el patrón', 2200); }],
      ['copiar', 'Sello', 'Tiles y recortes', () => abrirTiles()],
      ['mover', 'Desplazar', 'Mueve la capa (con vuelta)', () => { ponerHerr('desplazar'); cerrarHoja(); avisar('Arrastra para desplazar toda la capa. Ideal para revisar tiles.', 2400); }],
      ['varita', 'Automático', 'Contorno, sombras, pixelar foto…', () => abrirAuto()],
      ['paleta', 'Paleta', 'Elegir, extraer y ordenar', () => abrirPaletas()],
      ['ajustar', 'Lienzo', 'Tamaño, voltear, escalar', () => abrirLienzo()],
    ]),
    seg('Patrón de trama', [['Ajedrez', 'ajedrez'], ['25 %', '25'], ['75 %', '75'], ['Líneas', 'lineas']], opc.trama, (v) => { opc.trama = v; }),
  ]);
}

// ---------------------------------------------------------------- hojas (constructores de controles)
function abrirHoja(titulo, controles) {
  $('#pxHojaTitulo').textContent = titulo;
  const c = $('#pxHojaCuerpo'); c.innerHTML = '';
  controles.forEach((x) => x && c.appendChild(x));
  $('#pxHoja').hidden = false;
  hoja = titulo;
  emitir('pxHoja:' + titulo);
}
function cerrarHoja() { if (!iniciado) return; $('#pxHoja').hidden = true; hoja = null; }
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function seg(etq, ops, actual, fn) {
  const w = el('div', 'grupo'); w.appendChild(el('div', 'campo', esc(etq)));
  const s = el('div', 'segmentos');
  ops.forEach(([t, v]) => { const b = el('button', v === actual ? 'activo' : ''); b.textContent = t; b.addEventListener('click', () => { [...s.children].forEach((x) => x.classList.toggle('activo', x === b)); fn(v); }); s.appendChild(b); });
  w.appendChild(s); return w;
}
function inter(etq, v, fn) { const l = el('label', 'interruptor'); const i = el('input'); i.type = 'checkbox'; i.checked = v; i.addEventListener('change', () => fn(i.checked)); l.append(i, document.createTextNode(' ' + etq)); return l; }
function ayuda(t) { const p = el('p', 'ayuda'); p.textContent = t; return p; }
function grid(items) {
  const g = el('div', 'px-grid');
  for (const [ic, t, nota, fn] of items) { const b = el('button', 'px-carta', `<svg><use href="#i-${ic}"/></svg><b>${esc(t)}</b><small>${esc(nota)}</small>`); b.addEventListener('click', fn); g.appendChild(b); }
  return g;
}
function boton(t, fn, cls = '') { const b = el('button', 'boton ancho ' + cls); b.textContent = t; b.addEventListener('click', fn); return b; }

// ---------------------------------------------------------------- paleta
function pintarPaleta() {
  const c = $('#pxPaleta'); c.innerHTML = '';
  const actual = el('button', 'px-actual'); actual.title = 'Color actual (toca para editarlo)';
  actual.style.background = c32AHex(color);
  actual.addEventListener('click', () => editarColor());
  c.appendChild(actual);
  P.paleta.forEach((h, i) => {
    const b = el('button', 'px-color' + (hexA32(h) === color ? ' activo' : ''));
    b.style.background = h; b.title = h;
    let t = 0;
    b.addEventListener('pointerdown', () => { t = setTimeout(() => { t = -1; menuColor(i); }, 500); });
    b.addEventListener('pointerup', () => { if (t !== -1) { clearTimeout(t); color = hexA32(h); pintarPaleta(); if (herr === 'borrador' || herr === 'gotero') ponerHerr('lapiz'); emitir('pxColor'); } });
    b.addEventListener('pointerleave', () => { if (t > 0) clearTimeout(t); });
    c.appendChild(b);
  });
  const mas = el('button', 'px-color px-mas', '<svg><use href="#i-mas"/></svg>'); mas.title = 'Añadir color';
  mas.addEventListener('click', () => editarColor(true));
  c.appendChild(mas);
  const pal = el('button', 'px-color px-mas', '<svg><use href="#i-paleta"/></svg>'); pal.title = 'Paletas';
  pal.addEventListener('click', abrirPaletas);
  c.appendChild(pal);
}
function editarColor(nuevo = false) {
  const inp = $('#pxColorNativo');
  inp.value = c32AHex(color);
  inp.onchange = () => {
    const hex = inp.value.toLowerCase();
    const viejo = c32AHex(color);
    color = hexA32(hex);
    const i = P.paleta.indexOf(viejo);
    if (nuevo || i < 0) { if (!P.paleta.includes(hex)) P.paleta.push(hex); }
    else P.paleta[i] = hex;
    pintarPaleta(); programarGuardado();
  };
  inp.click();
}
function menuColor(i) {
  const h = P.paleta[i];
  ui.menu('Color ' + h, [
    ['Editar este color', 'editar', () => { color = hexA32(h); editarColor(); }],
    ['Recolorear el sprite (todas las capas y fotogramas)', 'relleno', () => { color = hexA32(h); recolorear(h); }],
    ['Quitar de la paleta', 'papelera', () => { P.paleta.splice(i, 1); pintarPaleta(); programarGuardado(); }, { desactivado: P.paleta.length <= 1 }],
  ]);
}
function recolorear(desde) {
  const inp = $('#pxColorNativo'); inp.value = desde;
  inp.onchange = () => {
    apuntarTodo();
    const a = hexA32(desde), b = hexA32(inp.value);
    imgs.forEach((img, k) => { const d = datos(img); let cambio = false; for (let i = 0; i < d.length; i++) if (d[i] === a) { d[i] = b; cambio = true; } if (cambio) sucias.add(k); });
    const i = P.paleta.indexOf(desde); if (i >= 0) P.paleta[i] = inp.value.toLowerCase();
    color = b; compuestos.clear(); pintarPaleta(); pintar(); pintarTira(); programarGuardado();
    avisar('Recoloreado en todos los fotogramas');
  };
  inp.click();
}
function abrirPaletas() {
  abrirHoja('Paletas', [
    ayuda('Una paleta limitada da unidad al pixel art. Toca una para usarla (tu dibujo no cambia; usa «Ajustar dibujo a la paleta» si quieres).'),
    ...Object.entries(PALETAS_PIXEL).map(([k, p]) => {
      const b = el('button', 'px-fila-paleta', `<b>${esc(p.nombre)}</b><span>${p.colores.map((c) => `<i style="background:${c}"></i>`).join('')}</span>`);
      b.addEventListener('click', () => { apuntarTodo(); P.paleta = [...p.colores]; color = hexA32(p.colores[0]); pintarPaleta(); programarGuardado(); cerrarHoja(); avisar('Paleta ' + p.nombre); emitir('pxPaleta'); });
      return b;
    }),
    boton('Extraer la paleta de mi dibujo', () => { const cols = coloresUsados(); if (!cols.length) { avisar('El dibujo está vacío'); return; } apuntarTodo(); P.paleta = cols.slice(0, 64); pintarPaleta(); programarGuardado(); cerrarHoja(); avisar(`${P.paleta.length} colores`); }),
    boton('Ordenar por brillo', () => { P.paleta.sort((a, b) => luz(hexA32(b)) - luz(hexA32(a))); pintarPaleta(); programarGuardado(); }),
    boton('Ajustar dibujo a la paleta', () => { ajustarAPaleta(); cerrarHoja(); }),
  ]);
}
function coloresUsados() {
  const cuenta = new Map();
  imgs.forEach((img) => { const d = datos(img); for (let i = 0; i < d.length; i++) if (d[i] >>> 24) cuenta.set(d[i] | 0xff000000, (cuenta.get(d[i] | 0xff000000) || 0) + 1); });
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c32AHex(c >>> 0));
}
function masCercano(c, pal) { let m = pal[0], dm = Infinity; for (const k of pal) { const d = dist2(c, k); if (d < dm) { dm = d; m = k; } } return m; }
function ajustarAPaleta() {
  apuntarTodo();
  const pal = P.paleta.map(hexA32);
  imgs.forEach((img, k) => { const d = datos(img); for (let i = 0; i < d.length; i++) if (d[i] >>> 24) d[i] = masCercano(d[i], pal); sucias.add(k); });
  compuestos.clear(); pintar(); pintarTira(); programarGuardado(); avisar('Dibujo ajustado a la paleta');
}

// ---------------------------------------------------------------- automatizaciones
function abrirAuto() {
  abrirHoja('Herramientas automáticas', [
    grid([
      ['formas', 'Contorno', 'Borde de 1 px con el color actual', () => { contorno(false); cerrarHoja(); }],
      ['sombra', 'Sombras', 'Luz arriba-izquierda con la paleta', () => { sombrasAuto(); cerrarHoja(); }],
      ['imagen', 'Pixelar foto', 'Convierte una imagen a tu paleta', () => { $('#pxArchivo').click(); }],
      ['limpiar', 'Limpiar', 'Quita pixeles sueltos', () => { limpiarSueltos(); cerrarHoja(); }],
      ['onda', 'Respirar', 'Animación de reposo (4 fotogramas)', () => { animAuto('respirar'); cerrarHoja(); }],
      ['subir', 'Rebote', 'Salto de 6 fotogramas', () => { animAuto('rebote'); cerrarHoja(); }],
      ['ciclo', 'Desplazar en bucle', 'Agua, nubes o cinta (8 fotogramas)', () => { animAuto('desplazar'); cerrarHoja(); }],
      ['bombilla', 'Parpadeo', 'Brillo que aparece y se va', () => { animAuto('parpadeo'); cerrarHoja(); }],
    ]),
    inter('Pixelar con trama (dithering Floyd-Steinberg)', opc.tramaFoto ?? true, (v) => { opc.tramaFoto = v; }),
    ayuda('Todo se puede deshacer. Las animaciones automáticas crean fotogramas nuevos a partir del actual.'),
  ]);
}
function contorno(interior) {
  apuntarPix();
  const d = datos(imgDe()), W = P.ancho, H = P.alto, o = d.slice();
  const lleno = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (o[y * W + x] >>> 24) > 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x;
    if (interior) { if (lleno(x, y) && (!lleno(x - 1, y) || !lleno(x + 1, y) || !lleno(x, y - 1) || !lleno(x, y + 1))) d[k] = color; }
    else if (!lleno(x, y) && (lleno(x - 1, y) || lleno(x + 1, y) || lleno(x, y - 1) || lleno(x, y + 1))) d[k] = color;
  }
  marcar(); pintar(); pintarTira(true); programarGuardado(); emitir('pxContorno');
  avisar('Contorno añadido con el color actual');
}
function sombrasAuto() {
  apuntarPix();
  const d = datos(imgDe()), W = P.ancho, H = P.alto, o = d.slice();
  const lleno = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (o[y * W + x] >>> 24) > 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x; if (!lleno(x, y)) continue;
    if (!lleno(x, y - 1) || !lleno(x - 1, y)) d[k] = sombrear(o[k], false);
    else if (!lleno(x, y + 1) || !lleno(x + 1, y)) d[k] = sombrear(o[k], true);
  }
  marcar(); pintar(); pintarTira(true); programarGuardado(); emitir('pxSombras');
  avisar('Sombras automáticas: luz desde arriba a la izquierda');
}
function limpiarSueltos() {
  apuntarPix();
  const d = datos(imgDe()), W = P.ancho, H = P.alto, o = d.slice(); let n = 0;
  const lleno = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (o[y * W + x] >>> 24) > 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!lleno(x, y)) continue;
    let v = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && lleno(x + i, y + j)) v++;
    if (!v) { d[y * W + x] = TRANSP; n++; }
  }
  marcar(); pintar(); pintarTira(true); programarGuardado();
  avisar(n ? `${n} pixeles sueltos quitados` : 'No había pixeles sueltos');
}
function animAuto(tipo) {
  apuntarTodo();
  const base = P.fotogramas[f], W = P.ancho, H = P.alto;
  const crear = (transformar) => {
    const fo = { id: nuevoId(), celdas: {} };
    for (const c of P.capas) {
      const src = datos(imgs.get(clave(base.id, c.id))), img = new ImageData(W, H), d = datos(img);
      transformar(src, d);
      imgs.set(clave(fo.id, c.id), img); sucias.add(clave(fo.id, c.id));
    }
    return fo;
  };
  const mover = (dx, dy, envolver, desdeFila = 0) => (s, d) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (y < desdeFila) { d[y * W + x] = s[y * W + x]; continue; }
      let sx = x - dx, sy = y - dy;
      if (envolver) { sx = ((sx % W) + W) % W; sy = ((sy % H) + H) % H; }
      d[y * W + x] = sx >= 0 && sy >= 0 && sx < W && sy < H ? s[sy * W + sx] : TRANSP;
    }
  };
  let nuevos = [];
  if (tipo === 'respirar') {
    // la parte de arriba (2/3) baja 1 pixel en los fotogramas 2 y 3: el pecho sube y baja
    const corte = Math.floor(H * 0.66);
    const bajar = (s, d) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = y >= corte ? s[y * W + x] : y === 0 ? TRANSP : s[(y - 1) * W + x]; };
    nuevos = [crear((s, d) => d.set(s)), crear(bajar), crear(bajar)];
  } else if (tipo === 'rebote') {
    const alturas = [-1, -3, -4, -3, -1, 1];
    nuevos = alturas.map((dy) => crear(mover(0, dy, false)));
  } else if (tipo === 'desplazar') {
    const n = 8;
    nuevos = Array.from({ length: n - 1 }, (_, i) => crear(mover(Math.round(((i + 1) * W) / n), 0, true)));
  } else if (tipo === 'parpadeo') {
    const brillo = (k) => (s, d) => { for (let i = 0; i < s.length; i++) { const c = s[i]; if (!(c >>> 24)) { d[i] = c; continue; } const [r, g, b, a] = rgb(c); const m = (v) => Math.round(v + (255 - v) * k); d[i] = ((a << 24) | (m(b) << 16) | (m(g) << 8) | m(r)) >>> 0; } };
    nuevos = [crear(brillo(0.25)), crear(brillo(0.5)), crear(brillo(0.25))];
  }
  P.fotogramas.splice(f + 1, 0, ...nuevos);
  compuestos.clear(); pintarTira(); pintar(); actualizarTitulo(); programarGuardado(); emitir('pxAnimAuto');
  avisar(`${nuevos.length} fotogramas nuevos. Dale a ▶ para verlo`, 2500);
}

async function pixelarFoto(archivo) {
  let bm;
  try { bm = await createImageBitmap(archivo); } catch { avisar('No se pudo abrir la imagen'); return; }
  cerrarHoja();
  apuntarTodo();
  const W = P.ancho, H = P.alto, k = Math.min(W / bm.width, H / bm.height);
  const t = lienzo(W, H), x = t.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  // reducir en dos pasos da colores más limpios
  const mid = lienzo(Math.max(1, Math.round(bm.width * k * 4)), Math.max(1, Math.round(bm.height * k * 4)));
  const mx = mid.getContext('2d'); mx.imageSmoothingQuality = 'high'; mx.drawImage(bm, 0, 0, mid.width, mid.height);
  x.drawImage(mid, (W - bm.width * k) / 2, (H - bm.height * k) / 2, bm.width * k, bm.height * k);
  bm.close?.();
  const id = x.getImageData(0, 0, W, H), d = id.data, pal = P.paleta.map((h) => rgb(hexA32(h)));
  const err = new Float32Array(W * H * 3);
  const trama = opc.tramaFoto ?? true;
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const i = y * W + xx, a = d[i * 4 + 3];
    if (a < 128) { d[i * 4 + 3] = 0; continue; }
    const r = d[i * 4] + err[i * 3], g = d[i * 4 + 1] + err[i * 3 + 1], b = d[i * 4 + 2] + err[i * 3 + 2];
    let m = pal[0], dm = Infinity;
    for (const p of pal) { const rm = (r + p[0]) / 2, q = (2 + rm / 256) * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + (2 + (255 - rm) / 256) * (b - p[2]) ** 2; if (q < dm) { dm = q; m = p; } }
    d[i * 4] = m[0]; d[i * 4 + 1] = m[1]; d[i * 4 + 2] = m[2]; d[i * 4 + 3] = 255;
    if (trama) {
      const er = r - m[0], eg = g - m[1], eb = b - m[2];
      const rep = (dx, dy, w) => { const X = xx + dx, Y = y + dy; if (X < 0 || X >= W || Y >= H) return; const j = (Y * W + X) * 3; err[j] += er * w; err[j + 1] += eg * w; err[j + 2] += eb * w; };
      rep(1, 0, 7 / 16); rep(-1, 1, 3 / 16); rep(0, 1, 5 / 16); rep(1, 1, 1 / 16);
    }
  }
  const nueva = { id: nuevoId(), nombre: 'Foto pixelada', visible: true, opacidad: 1 };
  const i = P.capas.findIndex((c) => c.id === capa);
  P.capas.splice(i, 0, nueva);
  for (const fo of P.fotogramas) imgs.set(clave(fo.id, nueva.id), new ImageData(W, H));
  imgs.get(clave(fotoActual().id, nueva.id)).data.set(d);
  sucias.add(clave(fotoActual().id, nueva.id));
  compuestos.clear(); pintar(); pintarTira(); programarGuardado(); emitir('pxPixelar');
  avisar('Foto pixelada en una capa nueva (debajo de la actual) con tu paleta', 3000);
}

// ---------------------------------------------------------------- lienzo
function abrirLienzo() {
  abrirHoja('Lienzo', [
    ayuda(`Tamaño actual: ${P.ancho}×${P.alto} pixeles.`),
    boton('Cambiar tamaño (recorta o amplía desde el centro)', async () => {
      const t = await ui.pedirTexto('Nuevo tamaño (ancho×alto, máx. 256)', `${P.ancho}x${P.alto}`);
      const m = t && t.match(/^(\d{1,3})\s*[x×*]\s*(\d{1,3})$/i);
      if (!m) { if (t) avisar('Escribe algo como 32x32'); return; }
      redimensionarLienzo(limitar(+m[1], 1, 256), limitar(+m[2], 1, 256), false); cerrarHoja();
    }),
    boton('Escalar ×2 con Scale2x (suaviza diagonales)', () => { if (P.ancho * 2 > 256 || P.alto * 2 > 256) { avisar('Quedaría más grande de 256 px'); return; } escalar2x(); cerrarHoja(); }),
    boton('Voltear todo horizontal', () => { voltearTodo(true); cerrarHoja(); }),
    boton('Voltear todo vertical', () => { voltearTodo(false); cerrarHoja(); }),
    seg('Fondo de la vista', [['Cuadros', 'cuadros'], ['Oscuro', 'oscuro'], ['Claro', 'claro']], ver.fondo, (v) => { ver.fondo = v; pintar(); }),
    seg('Cuadrícula de tiles', [['8 px', 8], ['16 px', 16], ['32 px', 32]], ver.tile, (v) => { ver.tile = v; pintar(); }),
    inter('Vista de mosaico (repite el dibujo alrededor para crear tiles sin cortes)', ver.mosaico, (v) => { ver.mosaico = v; P.tiles = v; pintar(); programarGuardado(); }),
    inter('Papel cebolla también del fotograma siguiente (azul)', ver.cebollaDespues, (v) => { ver.cebollaDespues = v; pintar(); }),
  ]);
}
function redimensionarLienzo(W, H, escalar) {
  apuntarTodo();
  const ox = Math.floor((W - P.ancho) / 2), oy = Math.floor((H - P.alto) / 2);
  const nuevo = new Map();
  imgs.forEach((img, k) => {
    const n = new ImageData(W, H), d = datos(n), s = datos(img);
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { const X = x + ox, Y = y + oy; if (X >= 0 && Y >= 0 && X < W && Y < H) d[Y * W + X] = s[y * img.width + x]; }
    nuevo.set(k, n); sucias.add(k);
  });
  imgs = nuevo; P.ancho = W; P.alto = H; compuestos.clear();
  actualizarTitulo(); encuadrar(); pintarTira(); programarGuardado();
}
function escalar2x() {
  apuntarTodo();
  const W = P.ancho, H = P.alto, nuevo = new Map();
  imgs.forEach((img, k) => {
    const s = datos(img), n = new ImageData(W * 2, H * 2), d = datos(n), g = (x, y) => s[limitar(y, 0, H - 1) * W + limitar(x, 0, W - 1)];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = g(x, y), A = g(x, y - 1), B = g(x + 1, y), C = g(x - 1, y), D = g(x, y + 1);
      let e0 = p, e1 = p, e2 = p, e3 = p;
      if (A !== D && C !== B) { if (C === A) e0 = A; if (A === B) e1 = B; if (D === C) e2 = C; if (B === D) e3 = D; }
      const o = (2 * y) * 2 * W + 2 * x;
      d[o] = e0; d[o + 1] = e1; d[o + 2 * W] = e2; d[o + 2 * W + 1] = e3;
    }
    nuevo.set(k, n); sucias.add(k);
  });
  imgs = nuevo; P.ancho = W * 2; P.alto = H * 2; compuestos.clear();
  actualizarTitulo(); encuadrar(); pintarTira(); programarGuardado();
  avisar(`Escalado a ${P.ancho}×${P.alto} con Scale2x`);
}
function voltearTodo(h) {
  apuntarTodo();
  imgs.forEach((img, k) => { voltearImg(img, h); sucias.add(k); });
  compuestos.clear(); pintar(); pintarTira(); programarGuardado();
}

// ---------------------------------------------------------------- tiles CC0 (Kenney 1-bit pack)
let hojaTiles = null;
async function abrirTiles() {
  const cont = el('div', 'px-tiles');
  const nota = ayuda('Toca un tile para usarlo como sello. «Ajustar a la rejilla» lo coloca alineado (ideal para mapas). Tiles: «1-Bit Pack» de Kenney, CC0.');
  const variante = seg('Tiles', [['Color', 'color'], ['Blanco y negro', 'mono']], opc.tilesVar || 'color', (v) => { opc.tilesVar = v; hojaTiles = null; cargar(); });
  abrirHoja('Sellos y tiles', [nota, variante, inter('Ajustar a la rejilla del tamaño del sello', opc.ajustarSello, (v) => { opc.ajustarSello = v; }), cont,
    sel ? boton('Usar la selección como sello', () => { usarSello(imgSeleccion()); }) : null]);
  const cargar = async () => {
    cont.innerHTML = '';
    if (!hojaTiles) {
      const img = new Image(); img.src = `recursos/pixel/tiles-1bit-${opc.tilesVar || 'color'}.png`;
      try { await img.decode(); } catch { cont.textContent = 'No se pudieron cargar los tiles'; return; }
      hojaTiles = img;
    }
    const c = lienzo(hojaTiles.width, hojaTiles.height); c.className = 'pixelado';
    c.getContext('2d').drawImage(hojaTiles, 0, 0);
    c.style.width = hojaTiles.width * 2 + 'px';
    c.addEventListener('click', (e) => {
      const r = c.getBoundingClientRect(), k = c.width / r.width;
      const tx = Math.floor(((e.clientX - r.left) * k) / 16), ty = Math.floor(((e.clientY - r.top) * k) / 16);
      const img = c.getContext('2d').getImageData(tx * 16, ty * 16, 16, 16);
      usarSello(img);
    });
    cont.appendChild(c);
  };
  cargar();
}
function usarSello(img) {
  sello = new ImageData(img.width, img.height); sello.data.set(img.data);
  ponerHerr('sello'); cerrarHoja(); emitir('pxSello');
  avisar(`Sello de ${img.width}×${img.height}: toca o arrastra para estampar`, 2200);
}

// ---------------------------------------------------------------- capas
function abrirCapas() {
  const lista = el('div', 'px-capas');
  const pintarLista = () => {
    lista.innerHTML = '';
    [...P.capas].reverse().forEach((c) => {
      const fila = el('div', 'px-capa' + (c.id === capa ? ' activa' : ''));
      const mini = lienzo(P.ancho, P.alto); mini.className = 'pixelado';
      mini.getContext('2d').putImageData(imgDe(f, c.id), 0, 0);
      const ojo = el('button', 'icono chico', `<svg><use href="#i-${c.visible ? 'ojo' : 'ojo-no'}"/></svg>`);
      ojo.addEventListener('click', (e) => { e.stopPropagation(); c.visible = !c.visible; compuestos.clear(); pintar(); pintarTira(); pintarLista(); programarGuardado(); });
      const nombre = el('span', 'nombre'); nombre.textContent = c.nombre;
      fila.append(mini, nombre, ojo);
      fila.addEventListener('click', () => { capa = c.id; pintarLista(); });
      fila.addEventListener('dblclick', async () => { const n = await ui.pedirTexto('Nombre de la capa', c.nombre); if (n) { c.nombre = n; pintarLista(); programarGuardado(); } });
      lista.appendChild(fila);
    });
  };
  pintarLista();
  const cActual = () => P.capas.find((c) => c.id === capa);
  const op = el('label', 'ajuste', 'Opacidad de la capa'); const rango = el('input'); rango.type = 'range'; rango.min = 0; rango.max = 100; rango.value = Math.round((cActual().opacidad ?? 1) * 100);
  rango.addEventListener('input', () => { cActual().opacidad = rango.value / 100; compuestos.clear(); pintar(); });
  rango.addEventListener('change', () => { pintarTira(); programarGuardado(); });
  op.appendChild(rango);
  const acciones = el('div', 'fila-botones');
  const acc = (ic, t, fn) => { const b = el('button', 'icono chico', `<svg><use href="#i-${ic}"/></svg>`); b.title = t; b.addEventListener('click', () => { fn(); pintarLista(); rango.value = Math.round((cActual().opacidad ?? 1) * 100); }); acciones.appendChild(b); };
  acc('mas', 'Capa nueva', () => { apuntarTodo(); const n = { id: nuevoId(), nombre: 'Capa ' + (P.capas.length + 1), visible: true, opacidad: 1 }; P.capas.splice(P.capas.findIndex((c) => c.id === capa) + 1, 0, n); P.fotogramas.forEach((fo) => imgs.set(clave(fo.id, n.id), new ImageData(P.ancho, P.alto))); capa = n.id; programarGuardado(); emitir('pxCapa'); });
  acc('duplicar', 'Duplicar capa', () => { apuntarTodo(); const o = cActual(); const n = { ...o, id: nuevoId(), nombre: o.nombre + ' copia' }; P.capas.splice(P.capas.indexOf(o) + 1, 0, n); P.fotogramas.forEach((fo) => { const i = new ImageData(P.ancho, P.alto); i.data.set(imgs.get(clave(fo.id, o.id)).data); imgs.set(clave(fo.id, n.id), i); sucias.add(clave(fo.id, n.id)); }); capa = n.id; compuestos.clear(); pintar(); programarGuardado(); });
  acc('subir', 'Subir', () => { const i = P.capas.findIndex((c) => c.id === capa); if (i < P.capas.length - 1) { apuntarTodo(); [P.capas[i], P.capas[i + 1]] = [P.capas[i + 1], P.capas[i]]; compuestos.clear(); pintar(); pintarTira(); programarGuardado(); } });
  acc('bajar', 'Bajar', () => { const i = P.capas.findIndex((c) => c.id === capa); if (i > 0) { apuntarTodo(); [P.capas[i], P.capas[i - 1]] = [P.capas[i - 1], P.capas[i]]; compuestos.clear(); pintar(); pintarTira(); programarGuardado(); } });
  acc('fusionar', 'Combinar con la de abajo', () => {
    const i = P.capas.findIndex((c) => c.id === capa); if (i <= 0) { avisar('No hay capa debajo'); return; }
    apuntarTodo();
    const arriba = P.capas[i], abajo = P.capas[i - 1];
    for (const fo of P.fotogramas) {
      const t = lienzo(P.ancho, P.alto), x = t.getContext('2d', { willReadFrequently: true }), tmp = lienzo(P.ancho, P.alto);
      x.putImageData(imgs.get(clave(fo.id, abajo.id)), 0, 0);
      tmp.getContext('2d').putImageData(imgs.get(clave(fo.id, arriba.id)), 0, 0);
      x.globalAlpha = arriba.visible ? arriba.opacidad ?? 1 : 0; x.drawImage(tmp, 0, 0);
      imgs.get(clave(fo.id, abajo.id)).data.set(x.getImageData(0, 0, P.ancho, P.alto).data);
      imgs.delete(clave(fo.id, arriba.id)); delete fo.celdas[arriba.id]; sucias.add(clave(fo.id, abajo.id));
    }
    P.capas.splice(i, 1); capa = abajo.id; compuestos.clear(); pintar(); pintarTira(); programarGuardado();
  });
  acc('papelera', 'Borrar capa', () => {
    if (P.capas.length <= 1) { avisar('Tiene que quedar al menos una capa'); return; }
    apuntarTodo();
    const i = P.capas.findIndex((c) => c.id === capa);
    P.fotogramas.forEach((fo) => { imgs.delete(clave(fo.id, capa)); delete fo.celdas[capa]; });
    P.capas.splice(i, 1); capa = P.capas[Math.max(0, i - 1)].id; compuestos.clear(); pintar(); pintarTira(); programarGuardado();
  });
  abrirHoja('Capas', [lista, op, acciones, ayuda('Toca una capa para dibujar en ella; doble toque para renombrarla. Consejo: contorno en una capa, color en otra debajo.')]);
}

// ---------------------------------------------------------------- fotogramas y reproducción
function pintarTira(soloActual = false) {
  const t = $('#pxTira');
  const hacer = (fi) => {
    const fo = P.fotogramas[fi];
    const b = el('button', 'foto px-foto' + (fi === f ? ' actual' : ''));
    const c = lienzo(P.ancho, P.alto); c.className = 'pixelado';
    c.getContext('2d').drawImage(compuesto(fi), 0, 0);
    b.appendChild(c);
    b.appendChild(el('span', 'n', String(fi + 1) + ((fo.dur || 1) > 1 ? ' ×' + fo.dur : '')));
    let pulsado = 0;
    b.addEventListener('pointerdown', () => { pulsado = setTimeout(() => { pulsado = -1; menuFoto(fi); }, 520); });
    b.addEventListener('pointerup', () => { if (pulsado !== -1) { clearTimeout(pulsado); irA(fi); } });
    b.addEventListener('pointerleave', () => { if (pulsado > 0) clearTimeout(pulsado); });
    return b;
  };
  if (soloActual && t.children[f]) { t.replaceChild(hacer(f), t.children[f]); return; }
  t.innerHTML = '';
  P.fotogramas.forEach((_, i) => t.appendChild(hacer(i)));
  t.children[f]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  $('#pxNum').textContent = `${f + 1} / ${P.fotogramas.length}`;
}
function irA(i) {
  aplicarFlotante(); sel = null; botonesSel();
  f = limitar(i, 0, P.fotogramas.length - 1);
  pintarTira(); pintar();
}
function menuFoto(i) {
  const fo = P.fotogramas[i];
  ui.menu(`Fotograma ${i + 1}`, [
    ...[1, 2, 3, 4].map((n) => [`Duración ×${n}${(fo.dur || 1) === n ? ' ✓' : ''}`, 'clave', () => { apuntarTodo(); fo.dur = n; pintarTira(); programarGuardado(); }]),
    ['Mover a la izquierda', 'izq', () => moverFoto(i, -1), { desactivado: i === 0 }],
    ['Mover a la derecha', 'der', () => moverFoto(i, 1), { desactivado: i === P.fotogramas.length - 1 }],
  ]);
}
function moverFoto(i, d) { apuntarTodo(); const [x] = P.fotogramas.splice(i, 1); P.fotogramas.splice(i + d, 0, x); f = i + d; pintarTira(); pintar(); programarGuardado(); }
function fotoNueva(copiar) {
  apuntarTodo();
  const fo = { id: nuevoId(), celdas: {}, dur: copiar ? fotoActual().dur : 1 };
  for (const c of P.capas) {
    const img = new ImageData(P.ancho, P.alto);
    if (copiar) { img.data.set(imgDe(f, c.id).data); sucias.add(clave(fo.id, c.id)); }
    imgs.set(clave(fo.id, c.id), img);
  }
  P.fotogramas.splice(f + 1, 0, fo);
  f++; pintarTira(); pintar(); actualizarTitulo(); programarGuardado(); emitir(copiar ? 'pxFotoDup' : 'pxFotoNuevo');
}
async function fotoBorrar() {
  if (P.fotogramas.length <= 1) { avisar('Tiene que quedar al menos un fotograma'); return; }
  apuntarTodo();
  const [fo] = P.fotogramas.splice(f, 1);
  P.capas.forEach((c) => imgs.delete(clave(fo.id, c.id)));
  f = Math.min(f, P.fotogramas.length - 1); pintarTira(); pintar(); actualizarTitulo(); programarGuardado();
}
let cuadroPlay = 0, tPlay = 0;
function reproducir() {
  if (reproduciendo) { pararPlay(); return; }
  aplicarFlotante();
  reproduciendo = 1; cuadroPlay = f;
  $('#pxPlay').classList.add('activo'); $('#pxPlay use').setAttribute('href', '#i-pausa');
  const paso = () => {
    if (!reproduciendo) return;
    pintar();
    const dur = (P.fotogramas[cuadroPlay].dur || 1) * (1000 / P.fps);
    tPlay = setTimeout(() => { cuadroPlay = (cuadroPlay + 1) % P.fotogramas.length; paso(); }, dur);
  };
  paso();
  emitir('pxPlay');
}
function pararPlay() {
  if (!reproduciendo) return;
  reproduciendo = 0; clearTimeout(tPlay);
  if (iniciado) { $('#pxPlay').classList.remove('activo'); $('#pxPlay use').setAttribute('href', '#i-play'); }
  pintar();
}

// ---------------------------------------------------------------- exportar
let escalaExp = 8;
function abrirExportar() {
  aplicarFlotante();
  const tamTxt = () => `${P.ancho * escalaExp}×${P.alto * escalaExp} px`;
  const info = ayuda('');
  const actualizar = () => { info.textContent = `Se exporta a ${tamTxt()} con los pixeles nítidos (sin difuminar).`; };
  actualizar();
  abrirHoja('Exportar', [
    seg('Escala', [1, 2, 4, 8, 16].map((n) => ['×' + n, n]), escalaExp, (v) => { escalaExp = v; actualizar(); }), info,
    boton('GIF animado', () => exportar('gif'), 'principal'),
    boton('Hoja de sprites PNG + datos JSON (para tu juego)', () => exportar('sprites')),
    boton('PNG del fotograma actual', () => exportar('png')),
    boton('Todos los fotogramas en PNG sueltos', () => exportar('sueltos')),
  ]);
}
async function exportar(tipo) {
  cerrarHoja();
  const w = P.ancho * escalaExp, h = P.alto * escalaExp, nombre = (P.nombre || 'sprite').replace(/[^\w\-áéíóúñ ]+/gi, '').trim().replace(/\s+/g, '_') || 'sprite';
  const fotos = P.fotogramas.map((_, i) => compuesto(i));
  ui.cargando(true);
  try {
    let g;
    if (tipo === 'gif') {
      const blob = await exportador.exportarGif(fotos, { w, h, fps: P.fps, fondo: null, nitido: true, retrasos: P.fotogramas.map((fo) => (fo.dur || 1) * (1000 / P.fps)) });
      g = await guardarArchivo(blob, nombre + '.gif');
    } else if (tipo === 'sprites') {
      const r = await exportador.exportarSprites(fotos, { w, h, fps: P.fps, fondo: null, columnas: P.fotogramas.length, nitido: true });
      g = await guardarArchivo(r.png, nombre + '_sprites.png');
      await guardarArchivo(r.json, nombre + '_sprites.json');
    } else if (tipo === 'png') {
      g = await guardarArchivo(await exportador.exportarPng(fotos[f], { w, h, fondo: null, nitido: true }), `${nombre}_${f + 1}.png`);
    } else {
      for (let i = 0; i < fotos.length; i++) g = await guardarArchivo(await exportador.exportarPng(fotos[i], { w, h, fondo: null, nitido: true }), `${nombre}_${String(i + 1).padStart(2, '0')}.png`);
    }
    emitir('pxExportar');
    if (g.donde) avisar(`Guardado en ${g.donde}`, 3000); else avisar('Guardado dentro de la app', 3000);
    if (puedeCompartir() && tipo !== 'sueltos') ui.menu('Exportado', [['Compartir', 'exportar', () => compartir(g).catch(() => {})]]);
  } catch (e) { console.error(e); avisar('No se pudo exportar: ' + e.message, 4000); }
  finally { ui.cargando(false); }
}

// ---------------------------------------------------------------- varios
let tAviso = 0;
function avisar(t, ms = 1800) { const a = $('#pxAviso'); a.textContent = t; a.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => { a.hidden = true; }, ms); }
function actualizarTitulo() { $('#pxNombre').textContent = P.nombre; $('#pxInfo').textContent = `${P.ancho}×${P.alto} · ${P.fotogramas.length} fotog. · ${P.fps} fps`; $('#pxFps').textContent = P.fps + ' fps'; }

function conectar() {
  $('#pxVolver').addEventListener('click', salirPixel);
  $('#pxDeshacer').addEventListener('click', deshacer);
  $('#pxRehacer').addEventListener('click', rehacer);
  $('#pxExportar').addEventListener('click', abrirExportar);
  $('#pxTitulo').addEventListener('click', async () => { const n = await ui.pedirTexto('Nombre', P.nombre); if (n) { P.nombre = n; actualizarTitulo(); programarGuardado(); } });
  $('#pxZoom').addEventListener('click', encuadrar);
  $('#pxTam').addEventListener('click', () => { tam = (tam % 4) + 1; $('#pxTam').textContent = tam; avisar(`Lápiz de ${tam} px`); });
  $('#pxEspejo').addEventListener('click', () => { opc.espejoX = !opc.espejoX; $('#pxEspejo').classList.toggle('activo', opc.espejoX); pintar(); avisar(opc.espejoX ? 'Espejo activado: lo que dibujas se copia al otro lado' : 'Espejo desactivado'); });
  $('#pxCuadricula').addEventListener('click', () => { ver.cuadricula = !ver.cuadricula; $('#pxCuadricula').classList.toggle('activo', ver.cuadricula); pintar(); });
  $('#pxCebolla').addEventListener('click', () => { ver.cebolla = !ver.cebolla; $('#pxCebolla').classList.toggle('activo', ver.cebolla); pintar(); avisar(ver.cebolla ? 'Papel cebolla: ves el fotograma anterior en rojo' : 'Papel cebolla apagado'); });
  $$('[data-px]').forEach((b) => b.addEventListener('click', () => tocarHerr(b.dataset.px)));
  $('#pxPlay').addEventListener('click', reproducir);
  $('#pxFps').addEventListener('click', () => {
    ui.menu('Velocidad', [4, 6, 8, 10, 12, 15, 24].map((n) => [`${n} fps${n === P.fps ? ' ✓' : ''}`, 'play', () => { P.fps = n; actualizarTitulo(); programarGuardado(); }]));
  });
  $('#pxFotoNuevo').addEventListener('click', () => fotoNueva(false));
  $('#pxFotoDup').addEventListener('click', () => fotoNueva(true));
  $('#pxFotoBorrar').addEventListener('click', fotoBorrar);
  $('#pxCapas').addEventListener('click', abrirCapas);
  $('#pxHoja .cerrar').addEventListener('click', cerrarHoja);
  $('#pxArchivo').addEventListener('change', (e) => { const a = e.target.files[0]; e.target.value = ''; if (a) pixelarFoto(a); });
  $('#pxSelH').addEventListener('click', () => { if (!flotante) levantar(); voltearImg(flotante.img, true); pintar(); });
  $('#pxSelV').addEventListener('click', () => { if (!flotante) levantar(); voltearImg(flotante.img, false); pintar(); });
  $('#pxSelSello').addEventListener('click', () => usarSello(imgSeleccion()));
  $('#pxSelBorrar').addEventListener('click', () => { if (!flotante) levantar(); flotante = null; sel = null; botonesSel(); pintar(); pintarTira(true); programarGuardado(); });
  $('#pxSelListo').addEventListener('click', () => { aplicarFlotante(); sel = null; botonesSel(); pintar(); });
  conectarGestos();
  addEventListener('resize', () => { if (pixelAbierto()) { redimensionar(); } });
  addEventListener('keydown', (e) => {
    if (!pixelAbierto() || e.target.tagName === 'INPUT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? rehacer() : deshacer(); }
    else if (e.key === 'ArrowLeft') irA(f - 1); else if (e.key === 'ArrowRight') irA(f + 1);
    else if (e.key === ' ') { e.preventDefault(); reproducir(); }
  });
  $('#pxCuadricula').classList.toggle('activo', ver.cuadricula);
  $('#pxCebolla').classList.toggle('activo', ver.cebolla);
}

// para pruebas automáticas
export const pruebasPixel = {
  get P() { return P; }, get f() { return f; }, get herr() { return herr; }, get color() { return c32AHex(color); }, get vista() { return vista; },
  pixel: (x, y, fi = f, cid = capa) => { const c = datos(imgDe(fi, cid))[y * P.ancho + x]; return c >>> 24 ? c32AHex(c) : null; },
  pantalla: (x, y) => { const r = $('#pxZona').getBoundingClientRect(); return [r.left + vista.ox + (x + 0.5) * vista.s, r.top + vista.oy + (y + 0.5) * vista.s]; },
  herramienta: (h) => ponerHerr(h), forma: (v) => { forma = v; }, colorHex: (h) => { color = hexA32(h); pintarPaleta(); },
  guardar: () => (guardando = guardando.then(guardar)), deshacer, rehacer, contorno: () => contorno(false), sombras: sombrasAuto, anim: animAuto, escalar2x, opc, ver,
  get capas() { return P.capas; }, get nPila() { return pilaD.length; }, parar: () => pararPlay(),
};
