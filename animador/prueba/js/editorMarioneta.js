// © 2026 Iván. Todos los derechos reservados.
// Editor de marionetas (animación 2D con huesos): esqueletos, montaje, poses clave y herramientas de apoyo.

import * as almacen from './almacen.js';
import * as exportador from './exportar.js';
import { leerAjustes } from './ajustes.js';
import { guardarArchivo, compartir, puedeCompartir, vibrar } from './nativo.js';
import {
  CURVAS, matrices, renderizar, piezaEn, poseEn, claveEn, ponerClave, quitarClave, resolverIK, descendientes, cadenaDesde,
  mul, inv, punto, local, descomponer, varianteEn, claveImagen, puntaEnMundo,
} from './marioneta.js';
import {
  ESQUELETOS, crearEsqueleto, huesoNuevo, movimientosPara, aplicarMovimiento, ondaEnCadena, balanceoSecundario, poseEspejo,
} from './esqueletos.js';

let ui = null;           // ayudas que da app.js (avisos, menús, diálogos…)
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const RAD = Math.PI / 180;
const emitir = (evento) => document.dispatchEvent(new CustomEvent('tuto', { detail: evento }));

export const ROLES = [
  ['', 'Sin rol'], ['cadera', 'Cadera (raíz)'], ['torso', 'Torso / cuerpo'], ['cuello', 'Cuello'], ['cabeza', 'Cabeza'],
  ['brazoSupD', 'Brazo der.'], ['brazoInfD', 'Antebrazo der.'], ['manoD', 'Mano der.'],
  ['brazoSupI', 'Brazo izq.'], ['brazoInfI', 'Antebrazo izq.'], ['manoI', 'Mano izq.'],
  ['piernaSupD', 'Muslo der.'], ['piernaInfD', 'Pierna der.'], ['pieD', 'Pie der.'],
  ['piernaSupI', 'Muslo izq.'], ['piernaInfI', 'Pierna izq.'], ['pieI', 'Pie izq.'],
  ['cola', 'Cola (tramo)'], ['segmento', 'Segmento de cadena'],
];

let M = null;                    // proyecto de marioneta abierto
const imagenes = new Map();      // claveImagen -> canvas
const alfas = new Map();         // claveImagen -> Uint8Array con la transparencia (para tocar piezas)
let nuevas = new Map();          // imagenId -> Blob aún no guardado
const vistasImagenes = new Set(); // imágenes usadas en esta sesión (el deshacer puede necesitarlas)
let sel = null, modoM = 'montar', f = 0, modoPose = 'auto';
const ayudas = { fantasma: false, trayectoria: false, suelo: false, crearHuesos: false };
let pilaD = [], pilaR = [];
let ultimasMs = new Map();
const vista = { x: 0, y: 0, s: 1 };
let hoja = null;
let portapapelesPose = null;

const pieza = (id) => M.piezas.find((p) => p.id === id);
const nuevoId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
function lienzo(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const avisar = (t, ms) => ui.avisar(t, ms);
const k = () => Math.min(M.ancho, M.alto) / 720;

export function iniciarMarioneta(a) { ui = a; conectar(); }
export const marionetaAbierta = () => !!M && !$('#marioneta').hidden;

// ======================================================================
// Abrir, guardar, deshacer
// ======================================================================
export async function abrirMarioneta(id) {
  M = await almacen.leerProyecto(id);
  M.piezas ||= []; M.duracion ||= 24; M.bucle ??= true; M.poses ||= [];
  const celdas = await almacen.leerCeldas(id);
  imagenes.clear(); alfas.clear(); nuevas = new Map(); vistasImagenes.clear();
  const cargar = async (clave, imagenId, w, h) => {
    const blob = celdas.get(imagenId);
    if (!blob) return;
    const c = lienzo(w, h);
    c.getContext('2d').drawImage(await createImageBitmap(blob), 0, 0);
    registrarImagen(clave, c, imagenId);
  };
  for (const p of M.piezas) {
    await cargar(p.id, p.imagenId, p.w, p.h);
    for (const [i, v] of (p.variantes || []).entries()) await cargar(claveImagen(p, i + 1), v.imagenId, v.w, v.h);
  }
  sel = null; f = 0; pilaD = []; pilaR = []; modoM = M.piezas.length ? 'animar' : 'montar';
  ayudas.crearHuesos = false; ayudas.suelo = M.suelo != null;
  $('#inicio').hidden = true; $('#editor').hidden = true; $('#guia').hidden = true; $('#tresd').hidden = true; if ($('#pixel')) $('#pixel').hidden = true; if ($('#esculpir')) $('#esculpir').hidden = true; $('#marioneta').hidden = false;
  const esc = $('#mEscena');
  esc.style.width = M.ancho + 'px'; esc.style.height = M.alto + 'px';
  esc.style.background = M.fondo || '';
  esc.classList.toggle('transparente', !M.fondo);
  const c = $('#mLienzo'); c.width = M.ancho; c.height = M.alto;
  ajustarVista(); requestAnimationFrame(ajustarVista);
  ponerModo(modoM);
  // proyecto creado desde la biblioteca de bocetos con un esqueleto elegido
  if (M.esqueletoInicial) {
    const clave = M.esqueletoInicial; delete M.esqueletoInicial;
    if (ESQUELETOS[clave] && !M.piezas.length) await agregarEsqueleto(clave);
  }
  emitir('abrirMarioneta');
}

function registrarImagen(clave, canvas, imagenId) {
  imagenes.set(clave, canvas);
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
  const a = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  alfas.set(clave, a);
  vistasImagenes.add(imagenId);
}

async function guardarImagen(canvas) {
  const imagenId = 'pz-' + nuevoId();
  nuevas.set(imagenId, await new Promise((r) => canvas.toBlob(r, 'image/png')));
  return imagenId;
}

async function agregarPieza(d) {
  const p = { id: d.id || nuevoId(), nombre: d.nombre, rol: d.rol || '', indice: d.indice ?? null, imagenId: await guardarImagen(d.canvas),
    w: d.canvas.width, h: d.canvas.height, pivote: d.pivote, punta: d.punta || null, padre: d.padre || null, base: d.base,
    limite: d.limite || null, claves: d.claves || [], oculta: false };
  M.piezas.push(p);
  registrarImagen(p.id, d.canvas, p.imagenId);
  return p;
}

let temporizadorGuardar = 0;
function programarGuardado(ms = 1200) { clearTimeout(temporizadorGuardar); temporizadorGuardar = setTimeout(guardar, ms); }

function miniatura(lado, fr = 0, conClaves = true, datos = null) {
  const s = Math.min(lado / M.ancho, lado / M.alto);
  const c = lienzo(M.ancho * s, M.alto * s), x = c.getContext('2d');
  if (M.fondo) { x.fillStyle = M.fondo; x.fillRect(0, 0, c.width, c.height); }
  renderizar(x, M, fr, imagenes, { base: [s, 0, 0, s, 0, 0], conClaves, cambios: datos });
  return c;
}

async function guardar() {
  if (!M) return;
  clearTimeout(temporizadorGuardar);
  M.modificado = Date.now();
  M.miniatura = miniatura(240).toDataURL('image/png');
  const pendientes = new Map(nuevas);
  const enUso = new Set([...vistasImagenes, ...M.piezas.flatMap((p) => [p.imagenId, ...(p.variantes || []).map((v) => v.imagenId)])]);
  await almacen.guardarProyecto(M, pendientes, enUso);
  for (const kk of pendientes.keys()) nuevas.delete(kk);
}

const foto = () => JSON.stringify({ piezas: M.piezas, duracion: M.duracion, poses: M.poses, esqueleto: M.esqueleto, suelo: M.suelo });
function apuntar() { pilaD.push(foto()); if (pilaD.length > 80) pilaD.shift(); pilaR = []; botones(); }
function restaurar(json) {
  const e = JSON.parse(json);
  Object.assign(M, e);
  if (sel && !pieza(sel)) sel = null;
  f = Math.min(f, M.duracion - 1);
  todo(); programarGuardado();
}
function deshacer() { if (!pilaD.length) return; pilaR.push(foto()); restaurar(pilaD.pop()); vibrar(); botones(); }
function rehacer() { if (!pilaR.length) return; pilaD.push(foto()); restaurar(pilaR.pop()); vibrar(); botones(); }
function botones() { $('#mDeshacer').disabled = !pilaD.length; $('#mRehacer').disabled = !pilaR.length; }

export async function salirMarioneta() {
  pararReproduccion();
  cerrarHoja();
  await guardar();
  M = null;
  $('#marioneta').hidden = true;
  ui.mostrarInicio();
}

export function atrasMarioneta() {
  if (!marionetaAbierta()) return false;
  if (reproduciendo) { pararReproduccion(); return true; }
  if (hoja) { cerrarHoja(); return true; }
  if (ayudas.crearHuesos) { ponerAyuda('crearHuesos', false); return true; }
  salirMarioneta();
  return true;
}

// ======================================================================
// Pintar
// ======================================================================
function todo() { dibujar(); pintarPiezas(); pintarLinea(); textos(); botones(); pintarAyudas(); if (hoja === 'mHojaClaves') pintarHojaClaves(); }

let pendiente = false;
function pedirDibujo() {
  if (pendiente) return;
  pendiente = true;
  requestAnimationFrame(() => { pendiente = false; dibujar(); });
}

function tenido(color, fn) {
  const t = lienzo(M.ancho, M.alto), x = t.getContext('2d');
  fn(x);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color; x.fillRect(0, 0, t.width, t.height);
  return t;
}

function clavesVecinas() {
  const todas = new Set();
  M.piezas.forEach((p) => p.claves?.forEach((c) => todas.add(c.f)));
  const lista = [...todas].sort((a, b) => a - b);
  return { antes: [...lista].reverse().find((c) => c < f), despues: lista.find((c) => c > f && c < M.duracion) };
}

function dibujar() {
  if (!M) return;
  const c = $('#mLienzo'), x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, c.width, c.height);
  const animar = modoM === 'animar';
  if (animar && ayudas.fantasma) {
    const { antes, despues } = clavesVecinas();
    x.globalAlpha = 0.3;
    if (antes != null) x.drawImage(tenido('#ff2d55', (t) => renderizar(t, M, antes, imagenes)), 0, 0);
    if (despues != null) x.drawImage(tenido('#00b86b', (t) => renderizar(t, M, despues, imagenes)), 0, 0);
    x.globalAlpha = 1;
  }
  ultimasMs = renderizar(x, M, f, imagenes, { conClaves: animar });
  pintarHuesos();
  $('#mVacio').hidden = M.piezas.length > 0 || ayudas.crearHuesos;
}

let previaHueso = null; // {a, b} mientras se dibuja un hueso nuevo
function pintarHuesos() {
  const svg = $('#mHuesos');
  svg.setAttribute('viewBox', `0 0 ${M.ancho} ${M.alto}`);
  const r = 7 / vista.s, partes = [];
  const centro = (p) => punto(ultimasMs.get(p.id), 0, 0);
  if (ayudas.suelo && M.suelo != null) partes.push(`<line class="m-suelo" x1="${-M.ancho}" y1="${M.suelo}" x2="${M.ancho * 2}" y2="${M.suelo}"/>`);
  if (modoM === 'animar' && ayudas.trayectoria && sel && pieza(sel)) {
    const p = pieza(sel), pts = [];
    for (let i = 0; i < M.duracion; i++) pts.push(puntaEnMundo(p, matrices(M, i, true)));
    partes.push(`<polyline class="m-tray" points="${pts.map((q) => `${q.x},${q.y}`).join(' ')}"/>`);
    pts.forEach((q, i) => partes.push(`<circle class="m-tray-p${i === f ? ' act' : ''}" cx="${q.x}" cy="${q.y}" r="${(i === f ? 5 : 3) / vista.s}"/>`));
  }
  for (const p of M.piezas) {
    if (!p.padre || p.oculta || !pieza(p.padre)) continue;
    const a = centro(pieza(p.padre)), b = centro(p);
    partes.push(`<line class="m-hueso-fondo" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/><line class="m-hueso" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);
  }
  if (sel && pieza(sel)) {
    const p = pieza(sel), m = ultimasMs.get(p.id);
    const v = modoM === 'animar' ? varianteEn(p, f) : 0;
    const md = v ? p.variantes[v - 1] : p;
    const esq = [[0, 0], [md.w, 0], [md.w, md.h], [0, md.h]].map(([u, w]) => punto(m, u - md.pivote.x, w - md.pivote.y));
    partes.push(`<polygon class="m-caja" points="${esq.map((q) => `${q.x},${q.y}`).join(' ')}"/>`);
  }
  if (ayudas.crearHuesos) {
    for (const p of M.piezas) { const q = puntaEnMundo(p, ultimasMs); partes.push(`<circle class="m-punta" cx="${q.x}" cy="${q.y}" r="${r * 1.3}"/>`); }
    if (previaHueso) partes.push(`<line class="m-nuevo" x1="${previaHueso.a.x}" y1="${previaHueso.a.y}" x2="${previaHueso.b.x}" y2="${previaHueso.b.y}"/>`);
  }
  for (const p of M.piezas) {
    if (p.oculta) continue;
    const q = centro(p);
    partes.push(`<circle class="m-pivote${p.id === sel ? ' sel' : ''}" cx="${q.x}" cy="${q.y}" r="${p.id === sel ? r * 1.35 : r}"/>`);
    if (p.fijo && modoM === 'animar') partes.push(`<rect class="m-fijo" x="${q.x - r}" y="${q.y + r * 1.4}" width="${r * 2}" height="${r * 2}" rx="${r * 0.4}"/>`);
  }
  svg.innerHTML = partes.join('');
}

function pintarPiezas() {
  const cont = $('#mPiezas');
  cont.innerHTML = '';
  [...M.piezas].reverse().forEach((p) => {
    const b = document.createElement('button');
    b.className = 'm-pieza' + (p.id === sel ? ' sel' : '');
    const c = lienzo(100, 88), x = c.getContext('2d'), img = imagenes.get(p.id);
    if (img) { const s = Math.min(100 / p.w, 88 / p.h); x.drawImage(img, (100 - p.w * s) / 2, (88 - p.h * s) / 2, p.w * s, p.h * s); }
    b.appendChild(c);
    const n = document.createElement('span'); n.textContent = (p.bloqueada ? '🔒 ' : '') + p.nombre + (p.oculta ? ' (oculta)' : ''); b.appendChild(n);
    b.addEventListener('click', () => { elegir(p.id); });
    cont.appendChild(b);
  });
  cont.querySelector('.sel')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

function elegir(id) {
  sel = id; vibrar();
  todo();
  if (id) emitir('elegirPieza');
}

function pintarLinea() {
  const cont = $('#mLinea');
  cont.innerHTML = '';
  const conClave = new Set();
  M.piezas.forEach((p) => p.claves?.forEach((c) => conClave.add(c.f)));
  const ps = sel && pieza(sel);
  for (let i = 0; i < M.duracion; i++) {
    const b = document.createElement('button');
    b.className = 'm-cuadro' + (i === f ? ' actual' : '') + (ps && claveEn(ps, i) ? ' clave-sel' : conClave.has(i) ? ' clave-otra' : '');
    b.innerHTML = `<i class="rombo"></i><span>${i + 1}</span>`;
    b.addEventListener('click', () => irA(i));
    cont.appendChild(b);
  }
  cont.children[f]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

function textos() {
  $('#mTituloNombre').textContent = M.nombre;
  const esq = ESQUELETOS[M.esqueleto]?.nombre;
  $('#mTituloInfo').textContent = `${esq ? esq + ' · ' : ''}${M.piezas.length} piezas · ${M.duracion} fotog.`;
  $('#mFps').textContent = `${M.fps} fps`;
  $('#mNum').textContent = `${f + 1}/${M.duracion}`;
  const p = sel && pieza(sel);
  if (ayudas.crearHuesos) $('#mAyudaMontar').textContent = 'Arrastra para dibujar un hueso · empieza en una punta para encadenar';
  else if (p) {
    const padre = p.padre && pieza(p.padre);
    $('#mAyudaMontar').textContent = `${p.nombre} · ${padre ? 'unida a ' + padre.nombre : 'raíz'}${p.limite ? ` · ${p.limite[0]}° a ${p.limite[1]}°` : ''}`;
  } else $('#mAyudaMontar').textContent = 'Toca una pieza · el círculo es su punto de giro';
  for (const id of ['mUnir', 'mSoltar', 'mRol', 'mSubir', 'mBajar', 'mMas']) $('#' + id).disabled = !p;
  $('#mSoltar').disabled = !p?.padre;
  const c = p && claveEn(p, f);
  $('#mCurva').disabled = !c;
  $('#mCurva').style.color = c && c.curva !== 'suave' ? 'var(--acento2)' : '';
  $$('#mModoPose button').forEach((b) => b.classList.toggle('activo', b.dataset.pose === modoPose));
}

function pintarAyudas() {
  $$('#mAyudas [data-ayuda]').forEach((b) => {
    const a = b.dataset.ayuda;
    b.hidden = !!b.dataset.solo && b.dataset.solo !== modoM;
    const on = a === 'fijar' ? !!(sel && pieza(sel)?.fijo) : a === 'limite' ? !!(sel && pieza(sel)?.limite) : !!ayudas[a];
    b.classList.toggle('encendida', on);
  });
}

function ponerModo(m) {
  modoM = m;
  if (m === 'animar') ayudas.crearHuesos = false;
  $$('#mModos button').forEach((b) => b.classList.toggle('activo', b.dataset.mmodo === m));
  $('#mPanelMontar').hidden = m !== 'montar';
  $('#mPanelAnimar').hidden = m !== 'animar';
  cerrarHoja();
  todo();
  emitir(m);
}

function irA(i) {
  f = limitar(i, 0, M.duracion - 1);
  dibujar(); textos();
  $$('#mLinea .m-cuadro').forEach((b, kk) => b.classList.toggle('actual', kk === f));
  $('#mLinea').children[f]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  if (hoja === 'mHojaClaves') pintarHojaClaves();
  emitir('irFotograma');
}

// ======================================================================
// Vista
// ======================================================================
function ajustarVista() {
  if (!M) return;
  const r = $('#mZona').getBoundingClientRect(), m = 16;
  vista.s = Math.min((r.width - m * 2) / M.ancho, (r.height - m * 2 - 40) / M.alto);
  vista.x = (r.width - M.ancho * vista.s) / 2;
  vista.y = (r.height - M.alto * vista.s) / 2 + 18;
  aplicarVista();
}
function aplicarVista() {
  $('#mEscena').style.transform = `translate(${vista.x}px, ${vista.y}px) scale(${vista.s})`;
  $('#mZoom').textContent = Math.round(vista.s * 100) + '%';
  if (M) pintarHuesos();
}
function aLienzo(cx, cy) {
  const r = $('#mZona').getBoundingClientRect();
  return { x: (cx - r.left - vista.x) / vista.s, y: (cy - r.top - vista.y) / vista.s };
}

// ======================================================================
// Dedos
// ======================================================================
const punteros = new Map();
let arrastre = null, gesto = null;
const lineal = (m) => [m[0], m[1], m[2], m[3], 0, 0];
const matrizPadre = (p, ms) => (p.padre && ms.get(p.padre)) || [1, 0, 0, 1, 0, 0];

// punta o punto de giro cercano (para encadenar huesos nuevos)
function enganche(q) {
  let mejor = null, dmin = 26 / vista.s;
  for (const p of M.piezas) {
    const t = puntaEnMundo(p, ultimasMs), c = punto(ultimasMs.get(p.id), 0, 0);
    const dt = Math.hypot(t.x - q.x, t.y - q.y), dc = Math.hypot(c.x - q.x, c.y - q.y);
    if (dt < dmin) { dmin = dt; mejor = { punto: t, padre: p.id }; }
    if (dc < dmin) { dmin = dc; mejor = { punto: c, padre: p.padre }; }
  }
  return mejor;
}

function empezarArrastre(e) {
  const q = aLienzo(e.clientX, e.clientY);
  const ms = ultimasMs;
  if (modoM === 'montar' && ayudas.crearHuesos) {
    const g = enganche(q);
    arrastre = { tipo: 'hueso', puntero: e.pointerId, inicio: performance.now(), a: g ? g.punto : q, padre: g ? g.padre : null };
    previaHueso = { a: arrastre.a, b: arrastre.a };
    return;
  }
  if (modoM === 'montar' && sel && pieza(sel)) {
    const pv = punto(ms.get(sel), 0, 0);
    if (Math.hypot(pv.x - q.x, pv.y - q.y) * vista.s < 26) {
      apuntar();
      arrastre = { tipo: 'pivote', p: pieza(sel), puntero: e.pointerId, inicio: performance.now() };
      return;
    }
  }
  const p = piezaEn(M, ms, alfas, q.x, q.y, f, modoM === 'animar');
  if (!p) { if (modoM === 'montar') { sel = null; todo(); } arrastre = null; return; }
  if (sel !== p.id) { sel = p.id; vibrar(); pintarPiezas(); pintarLinea(); pintarAyudas(); emitir('elegirPieza'); }
  apuntar();
  const base = { puntero: e.pointerId, inicio: performance.now(), p, q0: q, y0: e.clientY, invPadre: lineal(inv(matrizPadre(p, ms))) };
  if (modoM === 'montar') { arrastre = { ...base, tipo: 'base', pose0: { ...p.base } }; return; }
  let tipo = modoPose;
  if (tipo === 'auto') tipo = p.padre ? 'girar' : 'mover';
  if (tipo === 'ik') tipo = p.padre ? 'ik' : 'mover';
  const m = ms.get(p.id), pv = punto(m, 0, 0), mp = matrizPadre(p, ms);
  // piezas fijas (pies en el suelo): se guarda dónde están para mantenerlas ahí
  const fijas = M.piezas.filter((x) => x.fijo && x.id !== p.id && x.padre && !descendientes(M, x.id).has(p.id))
    .map((x) => ({ p: x, objetivo: punto(ms.get(x.id), 0, 0) }));
  arrastre = { ...base, tipo, pose0: { ...poseEn(p, f) }, agarre: punto(inv(m), q.x, q.y), pv, ang0: Math.atan2(q.y - pv.y, q.x - pv.x),
    espejo: mp[0] * mp[3] - mp[1] * mp[2] < 0, fijas };
  dibujar(); textos();
}

function mantenerFijas(fijas) {
  for (const { p, objetivo } of fijas) {
    const padre = pieza(p.padre);
    if (!padre) continue;
    const pose = poseEn(p, f);
    for (const [id, nueva] of resolverIK(M, f, padre, { x: pose.x, y: pose.y }, objetivo, 1)) ponerClave(pieza(id), f, nueva);
  }
}

function moverArrastre(e) {
  const a = arrastre, q = aLienzo(e.clientX, e.clientY), p = a.p;
  if (a.tipo === 'hueso') {
    previaHueso.b = q; a.movido = true; pintarHuesos(); return;
  } else if (a.tipo === 'base') {
    const d = punto(a.invPadre, q.x - a.q0.x, q.y - a.q0.y);
    p.base.x = a.pose0.x + d.x; p.base.y = a.pose0.y + d.y;
  } else if (a.tipo === 'pivote') {
    const ms = matrices(M, 0, false);
    const dl = punto(inv(ms.get(p.id)), q.x, q.y);
    p.pivote.x += dl.x; p.pivote.y += dl.y;
    if (p.punta) { p.punta.x -= dl.x; p.punta.y -= dl.y; }
    const ajustar = (pose) => { const c = Math.cos(pose.rot * RAD) * pose.esc, s = Math.sin(pose.rot * RAD) * pose.esc; pose.x += c * dl.x - s * dl.y; pose.y += s * dl.x + c * dl.y; };
    ajustar(p.base); p.claves?.forEach(ajustar);
    for (const h of M.piezas) if (h.padre === p.id) { h.base.x -= dl.x; h.base.y -= dl.y; h.claves?.forEach((c) => { c.x -= dl.x; c.y -= dl.y; }); }
  } else if (a.tipo === 'mover') {
    const d = punto(a.invPadre, q.x - a.q0.x, q.y - a.q0.y);
    ponerClave(p, f, { ...a.pose0, x: a.pose0.x + d.x, y: a.pose0.y + d.y });
    mantenerFijas(a.fijas);
  } else if (a.tipo === 'girar') {
    let d = (Math.atan2(q.y - a.pv.y, q.x - a.pv.x) - a.ang0) / RAD;
    if (a.espejo) d = -d;
    ponerClave(p, f, { ...a.pose0, rot: a.pose0.rot + d });
    mantenerFijas(a.fijas);
  } else if (a.tipo === 'escalar') {
    ponerClave(p, f, { ...a.pose0, esc: limitar(a.pose0.esc * Math.exp(-(e.clientY - a.y0) * 0.006), 0.05, 20) });
  } else if (a.tipo === 'ik') {
    for (const [id, pose] of resolverIK(M, f, p, a.agarre, q, 2)) ponerClave(pieza(id), f, pose);
    mantenerFijas(a.fijas);
  }
  a.movido = true;
  pedirDibujo();
}

async function terminarHueso(a) {
  const b = previaHueso.b;
  previaHueso = null;
  const largo = Math.hypot(b.x - a.a.x, b.y - a.a.y);
  if (largo * vista.s < 18) { pintarHuesos(); return; }
  apuntar();
  const r = huesoNuevo(largo, k(), M.piezas.length);
  const theta = Math.atan2(b.y - a.a.y, b.x - a.a.x) / RAD - 90;
  const W = local({ x: a.a.x, y: a.a.y, rot: theta, esc: 1 });
  const ms = matrices(M, 0, false);
  const base = a.padre ? descomponer(mul(inv(ms.get(a.padre)), W)) : { x: a.a.x, y: a.a.y, rot: theta, esc: 1 };
  const n = M.piezas.filter((p) => p.nombre.startsWith('Hueso')).length + 1;
  const p = await agregarPieza({ nombre: 'Hueso ' + n, canvas: r.canvas, pivote: r.pivote, punta: r.punta, padre: a.padre, base });
  if (!M.esqueleto) M.esqueleto = 'propio';
  sel = p.id; vibrar(); todo(); programarGuardado();
  emitir('hueso');
}

function medir() {
  const ps = [...punteros.values()].slice(0, 2);
  const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length, cy = ps.reduce((s, p) => s + p.y, 0) / ps.length;
  return { cx, cy, d: ps.length > 1 ? Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y) : 0, n: ps.length };
}

function conectarDedos() {
  const zona = $('#mZona');
  zona.addEventListener('pointerdown', (e) => {
    if (!M || e.target.closest('.modos-m, .pildora-zoom, .m-vacio, .ayudas')) return;
    zona.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (reproduciendo) { pararReproduccion(); return; }
    if (punteros.size === 1) { empezarArrastre(e); return; }
    if (arrastre) {
      if (arrastre.tipo === 'hueso') { previaHueso = null; pintarHuesos(); }
      else if (performance.now() - arrastre.inicio < 300 || !arrastre.movido) { const ultimo = pilaD.pop(); if (ultimo) restaurar(ultimo); botones(); }
      arrastre = null;
    }
    gesto = { inicio: performance.now(), maxDedos: punteros.size, movido: false, ...medir(), vista0: { ...vista } };
  });
  zona.addEventListener('pointermove', (e) => {
    if (!punteros.has(e.pointerId)) return;
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (arrastre) { if (e.pointerId === arrastre.puntero) moverArrastre(e); return; }
    if (!gesto) return;
    const m = medir();
    if (m.n !== gesto.n) { Object.assign(gesto, m, { vista0: { ...vista } }); return; }
    const kk = gesto.d ? m.d / gesto.d : 1;
    if (Math.hypot(m.cx - gesto.cx, m.cy - gesto.cy) > 10 || Math.abs(kk - 1) > 0.06) gesto.movido = true;
    const r = zona.getBoundingClientRect();
    const px = (gesto.cx - r.left - gesto.vista0.x) / gesto.vista0.s, py = (gesto.cy - r.top - gesto.vista0.y) / gesto.vista0.s;
    vista.s = limitar(gesto.vista0.s * kk, 0.05, 40);
    vista.x = m.cx - r.left - px * vista.s;
    vista.y = m.cy - r.top - py * vista.s;
    aplicarVista();
  });
  const soltar = (e) => {
    if (!punteros.has(e.pointerId)) return;
    punteros.delete(e.pointerId);
    if (arrastre && e.pointerId === arrastre.puntero) {
      const a = arrastre;
      arrastre = null;
      if (a.tipo === 'hueso') { terminarHueso(a); return; }
      if (!a.movido) { pilaD.pop(); botones(); }
      else { programarGuardado(); pintarLinea(); if (modoM === 'animar') emitir(a.tipo === 'ik' ? 'ikHecho' : 'pose'); else emitir(a.tipo === 'pivote' ? 'pivote' : 'moverPieza'); }
      textos(); pintarAyudas();
      if (hoja === 'mHojaClaves') pintarHojaClaves();
      return;
    }
    if (punteros.size === 0 && gesto) {
      if (!gesto.movido && performance.now() - gesto.inicio < 350 && leerAjustes().gestoDeshacer) { if (gesto.maxDedos === 2) { deshacer(); avisar('Deshacer'); } else if (gesto.maxDedos >= 3) { rehacer(); avisar('Rehacer'); } }
      gesto = null;
    }
  };
  zona.addEventListener('pointerup', soltar);
  zona.addEventListener('pointercancel', soltar);
  zona.addEventListener('contextmenu', (e) => e.preventDefault());
  zona.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = zona.getBoundingClientRect();
    const px = (e.clientX - r.left - vista.x) / vista.s, py = (e.clientY - r.top - vista.y) / vista.s;
    vista.s = limitar(vista.s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.05, 40);
    vista.x = e.clientX - r.left - px * vista.s; vista.y = e.clientY - r.top - py * vista.s;
    aplicarVista();
  }, { passive: false });
}

// ======================================================================
// Ayudas (columna derecha)
// ======================================================================
function sueloPorDefecto() {
  const ms = matrices(M, 0, false);
  let y = -Infinity;
  for (const p of M.piezas) {
    for (const [u, w] of [[0, 0], [p.w, 0], [p.w, p.h], [0, p.h]]) y = Math.max(y, punto(ms.get(p.id), u - p.pivote.x, w - p.pivote.y).y);
  }
  return isFinite(y) ? Math.round(y) : Math.round(M.alto * 0.85);
}

function ponerAyuda(a, valor) {
  if (a === 'fijar') {
    const p = sel && pieza(sel);
    if (!p) { avisar('Toca primero la pieza que quieres fijar (por ejemplo, un pie)'); return; }
    if (!p.padre) { avisar('La pieza raíz no se puede fijar: fija los pies o las manos'); return; }
    apuntar(); p.fijo = !p.fijo; programarGuardado();
    avisar(p.fijo ? `"${p.nombre}" fijada: se queda en su sitio cuando mueves el resto del cuerpo` : `"${p.nombre}" ya no está fijada`, 3000);
    emitir('fijar');
  } else if (a === 'limite') {
    if (!sel) { avisar('Toca primero una pieza'); return; }
    abrirHoja('mHojaLimite');
  } else {
    ayudas[a] = valor ?? !ayudas[a];
    if (a === 'suelo' && ayudas.suelo && M.suelo == null) { M.suelo = sueloPorDefecto(); programarGuardado(); }
    if (a === 'crearHuesos') {
      if (ayudas.crearHuesos && modoM !== 'montar') ponerModo('montar');
      avisar(ayudas.crearHuesos ? 'Dibujar huesos: arrastra de un punto a otro. Empieza en la punta de un hueso para encadenarlo.' : 'Dibujar huesos apagado', 3500);
    }
    if (a === 'fantasma') avisar(ayudas.fantasma ? 'Fantasma: clave anterior en rojo y siguiente en verde' : 'Fantasma apagado');
    if (a === 'trayectoria') avisar(ayudas.trayectoria ? 'Trayectoria de la pieza elegida. Los movimientos naturales hacen arcos, no zigzag.' : 'Trayectoria apagada', 3000);
    if (a === 'suelo') avisar(ayudas.suelo ? 'Línea de suelo: úsala para que los pies no se hundan ni floten' : 'Suelo oculto');
    emitir(a);
  }
  vibrar();
  todo();
}

// ======================================================================
// Montaje
// ======================================================================
function reparentar(p, nuevoPadre) {
  const ms = matrices(M, 0, false);
  const W = ms.get(p.id), Wp = nuevoPadre ? ms.get(nuevoPadre) : [1, 0, 0, 1, 0, 0];
  p.base = descomponer(mul(inv(Wp), W));
  p.padre = nuevoPadre;
  if (p.claves?.length) { p.claves = []; avisar(`Se quitaron las claves de "${p.nombre}" porque cambió su unión`, 3000); }
}

async function cargarImagenArchivo(archivo, max) {
  const img = await createImageBitmap(archivo);
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = lienzo(img.width * s, img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  return c;
}

let destinoArchivo = 'pieza';
async function alElegirArchivo(archivo) {
  if (destinoArchivo === 'pieza') {
    const c = await cargarImagenArchivo(archivo, Math.max(M.ancho, M.alto) * 0.6);
    apuntar();
    const p = await agregarPieza({ nombre: 'Pieza ' + (M.piezas.length + 1), canvas: c, pivote: { x: c.width / 2, y: c.height / 2 }, base: { x: M.ancho / 2, y: M.alto / 2, rot: 0, esc: 1 } });
    sel = p.id; ponerModo('montar'); programarGuardado(300);
    avisar('Pieza agregada. Arrastra el círculo para poner su punto de giro y únela a otra pieza.', 3500);
  } else if (destinoArchivo === 'principal') {
    const p = pieza(sel);
    const c = await cargarImagenArchivo(archivo, Math.max(p.w, p.h) * 1.4);
    apuntar();
    const rx = p.pivote.x / p.w, ry = p.pivote.y / p.h;
    if (p.punta) p.punta = { x: p.punta.x * (c.width / p.w), y: p.punta.y * (c.height / p.h) };
    p.imagenId = await guardarImagen(c); p.w = c.width; p.h = c.height; p.pivote = { x: rx * c.width, y: ry * c.height };
    registrarImagen(p.id, c, p.imagenId);
    todo(); programarGuardado(300);
    avisar('Dibujo cambiado. Si no encaja, mueve el punto de giro (círculo).');
  } else if (destinoArchivo === 'variante') {
    const p = pieza(sel);
    const c = await cargarImagenArchivo(archivo, Math.max(p.w, p.h) * 1.4);
    apuntar();
    p.variantes ||= [];
    const v = { imagenId: await guardarImagen(c), w: c.width, h: c.height, pivote: { x: p.pivote.x / p.w * c.width, y: p.pivote.y / p.h * c.height } };
    p.variantes.push(v);
    registrarImagen(claveImagen(p, p.variantes.length), c, v.imagenId);
    pintarHojaVariantes(); programarGuardado(300);
  }
}

async function importarDeAnimacion(id) {
  const q = await almacen.leerProyecto(id);
  const celdas = await almacen.leerCeldas(id);
  const fotoQ = q.fotogramas[0];
  const s = Math.min(M.ancho / q.ancho, M.alto / q.alto);
  const ox = (M.ancho - q.ancho * s) / 2, oy = (M.alto - q.alto * s) / 2;
  apuntar();
  let n = 0;
  for (const capa of q.capas) {
    const blob = capa.visible && fotoQ.celdas[capa.id] && celdas.get(fotoQ.celdas[capa.id]);
    if (!blob) continue;
    const bmp = await createImageBitmap(blob);
    const t = lienzo(q.ancho * s, q.alto * s), tx = t.getContext('2d', { willReadFrequently: true });
    tx.drawImage(bmp, 0, 0, t.width, t.height);
    const caja = cajaContenido(tx, t.width, t.height);
    if (!caja) continue;
    const c = lienzo(caja.w, caja.h);
    c.getContext('2d').drawImage(t, caja.x0, caja.y0, caja.w, caja.h, 0, 0, caja.w, caja.h);
    await agregarPieza({ nombre: capa.nombre, canvas: c, pivote: { x: caja.w / 2, y: caja.h / 2 }, base: { x: ox + caja.x0 + caja.w / 2, y: oy + caja.y0 + caja.h / 2, rot: 0, esc: 1 } });
    n++;
  }
  if (!n) { pilaD.pop(); avisar('Esa animación no tiene nada dibujado en el primer fotograma'); return; }
  ponerModo('montar');
  avisar(`${n} piezas importadas (del fotograma 1). Ahora pon el punto de giro de cada una y únelas.`, 4500);
  programarGuardado(300);
}

function cajaContenido(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function agregarEsqueleto(clave) {
  apuntar();
  const lista = crearEsqueleto(clave, M.ancho, M.alto, nuevoId);
  for (const d of lista) await agregarPieza(d);
  if (!M.esqueleto || M.esqueleto === 'propio') M.esqueleto = clave;
  if (M.suelo == null) M.suelo = sueloPorDefecto();
  sel = null;
  cerrarHoja();
  ponerModo('animar');
  avisar(`${ESQUELETOS[clave].nombre} listo. Arrastra una mano o un pie con «Arrastrar mano o pie» o prueba la varita (movimientos automáticos).`, 4500);
  programarGuardado(300);
  emitir('esqueleto');
}

// "Vestir": las piezas pasan a una animación cuadro por cuadro (una capa por pieza) para dibujarlas a tu estilo
async function piezasAAnimacion() {
  const ms = matrices(M, 0, false);
  const capas = [], celdasN = new Map(), fotoN = { id: nuevoId(), celdas: {} };
  for (const p of M.piezas) {
    const c = lienzo(M.ancho, M.alto), x = c.getContext('2d');
    x.setTransform(...ms.get(p.id));
    x.drawImage(imagenes.get(p.id), -p.pivote.x, -p.pivote.y);
    const cid = nuevoId();
    celdasN.set(cid, await new Promise((r) => c.toBlob(r, 'image/png')));
    const capa = { id: nuevoId(), nombre: p.nombre, piezaId: p.id, visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
    capas.push(capa);
    fotoN.celdas[capa.id] = cid;
  }
  const q = ui.proyectoVacio({ nombre: M.nombre + ' (piezas)', ancho: M.ancho, alto: M.alto, fondo: M.fondo, capas, fotogramas: [fotoN] });
  q.origenMarioneta = M.id;
  await almacen.guardarProyecto(q, celdasN, new Set(celdasN.keys()));
  return q;
}

async function traerDibujos() {
  const lista = (await almacen.listarProyectos()).filter((p) => p.origenMarioneta === M.id);
  if (!lista.length) { avisar('Primero usa "Dibujar las piezas a mi estilo"'); return; }
  const q = lista[0];
  const celdas = await almacen.leerCeldas(q.id);
  const fotoQ = q.fotogramas[0];
  const ms = matrices(M, 0, false);
  apuntar();
  let n = 0;
  for (const capa of q.capas) {
    const p = capa.piezaId && pieza(capa.piezaId);
    const blob = p && fotoQ.celdas[capa.id] && celdas.get(fotoQ.celdas[capa.id]);
    if (!blob) continue;
    const bmp = await createImageBitmap(blob);
    const t = lienzo(q.ancho, q.alto), tx = t.getContext('2d', { willReadFrequently: true });
    tx.drawImage(bmp, 0, 0);
    const caja = cajaContenido(tx, t.width, t.height);
    if (!caja) continue;
    // el dibujo vuelve al espacio de la pieza (deshaciendo su giro y posición de montaje)
    const Winv = inv(ms.get(p.id));
    const esq = [[caja.x0, caja.y0], [caja.x0 + caja.w, caja.y0], [caja.x0 + caja.w, caja.y0 + caja.h], [caja.x0, caja.y0 + caja.h]].map(([x, y]) => punto(Winv, x, y));
    const lx0 = Math.floor(Math.min(...esq.map((e) => e.x))), ly0 = Math.floor(Math.min(...esq.map((e) => e.y)));
    const lx1 = Math.ceil(Math.max(...esq.map((e) => e.x))), ly1 = Math.ceil(Math.max(...esq.map((e) => e.y)));
    const c = lienzo(lx1 - lx0, ly1 - ly0), x = c.getContext('2d');
    x.setTransform(...mul([1, 0, 0, 1, -lx0, -ly0], Winv));
    x.drawImage(t, 0, 0);
    p.imagenId = await guardarImagen(c); p.w = c.width; p.h = c.height; p.pivote = { x: -lx0, y: -ly0 };
    registrarImagen(p.id, c, p.imagenId);
    n++;
  }
  todo(); programarGuardado(300);
  avisar(n ? `${n} piezas actualizadas con tus dibujos. La animación se mantiene.` : 'No encontré dibujos nuevos en esa animación', 3500);
}

function menuAgregar() {
  ui.menu('Agregar a la marioneta', [
    ['Esqueleto listo (humano, animal, monstruo…)', 'hueso', () => abrirHoja('mHojaEsqueletos')],
    ['Dibujar huesos nuevos', 'editar', () => ponerAyuda('crearHuesos', true)],
    ['Piezas desde las capas de una animación', 'capas', elegirAnimacion],
    ['Pieza desde una imagen de la galería', 'imagen', () => { destinoArchivo = 'pieza'; $('#mArchivo').click(); }],
    ['Dibujar las piezas a mi estilo (abre una animación con cada pieza en una capa)', 'pincel', async () => {
      if (!M.piezas.length) { avisar('Primero agrega un esqueleto o piezas'); return; }
      await guardar();
      const q = await piezasAAnimacion();
      ui.menu('Piezas listas para dibujar', [['Abrir y dibujar ahora', 'pincel', async () => {
        M = null; $('#marioneta').hidden = true;
        await ui.abrirProyecto(q.id);
        ui.avisar('Dibuja encima de cada capa (puedes borrar la muestra). Al terminar vuelve a la marioneta y usa "Traer mis dibujos".', 6000);
      }]]);
    }],
    ['Traer mis dibujos de vuelta a las piezas', 'importar', traerDibujos],
  ]);
}

async function elegirAnimacion() {
  const lista = (await almacen.listarProyectos()).filter((p) => p.tipo !== 'huesos');
  if (!lista.length) { avisar('Primero crea una animación cuadro por cuadro con cada parte en su capa'); return; }
  ui.menu('¿De qué animación?', lista.slice(0, 12).map((p) => [`${p.nombre} (${p.capas.length} capas)`, 'capas', () => importarDeAnimacion(p.id)]));
}

async function duplicarEspejo(p) {
  // copia la pieza y todo lo que cuelga de ella reflejado a lo ancho del lienzo (otro brazo, otra pata…)
  apuntar();
  const grupo = [p, ...M.piezas.filter((x) => descendientes(M, p.id).has(x.id))];
  const mapa = new Map(grupo.map((x) => [x.id, nuevoId()]));
  const ms = matrices(M, 0, false);
  const cx = M.ancho / 2;
  for (const x of grupo) {
    const src = imagenes.get(x.id);
    const c = lienzo(x.w, x.h), cc = c.getContext('2d');
    cc.translate(x.w, 0); cc.scale(-1, 1); cc.drawImage(src, 0, 0);
    let base;
    if (x === p) {
      const W = ms.get(x.id), Wm = mul([-1, 0, 0, 1, 2 * cx, 0], mul(W, [-1, 0, 0, 1, 0, 0]));
      base = p.padre ? descomponer(mul(inv(ms.get(p.padre)), Wm)) : descomponer(Wm);
    } else base = { x: -x.base.x, y: x.base.y, rot: -x.base.rot, esc: x.base.esc };
    const rol = x.rol && /[DI]$/.test(x.rol) ? x.rol.slice(0, -1) + (x.rol.endsWith('D') ? 'I' : 'D') : x.rol;
    await agregarPieza({ id: mapa.get(x.id), nombre: x.nombre.replace(/der\.|izq\./, (m) => (m === 'der.' ? 'izq.' : 'der.')) + (/(der\.|izq\.)/.test(x.nombre) ? '' : ' (espejo)'),
      rol, indice: x.indice, canvas: c, pivote: { x: x.w - x.pivote.x, y: x.pivote.y }, punta: x.punta ? { x: -x.punta.x, y: x.punta.y } : null,
      padre: x === p ? p.padre : mapa.get(x.padre), base, limite: x.limite ? [-x.limite[1], -x.limite[0]] : null });
  }
  sel = mapa.get(p.id); todo(); programarGuardado();
  avisar(`Copia en espejo de "${p.nombre}" y lo que cuelga de ella`);
}

function conectarMontaje() {
  $('#mAgregar').addEventListener('click', menuAgregar);
  $('#mElegirEsqueleto').addEventListener('click', () => abrirHoja('mHojaEsqueletos'));
  $('#mCrearHuesosVacio').addEventListener('click', () => ponerAyuda('crearHuesos', true));
  $('#mDesdeAnim').addEventListener('click', elegirAnimacion);
  $('#mDesdeGaleria').addEventListener('click', () => { destinoArchivo = 'pieza'; $('#mArchivo').click(); });
  $('#mTutoVacio').addEventListener('click', () => ui.empezarTutorial('marioneta'));
  $('#mArchivo').addEventListener('change', async (e) => {
    const a = e.target.files[0]; e.target.value = '';
    if (a) { try { await alElegirArchivo(a); } catch { avisar('No se pudo abrir esa imagen'); } }
  });
  $('#mUnir').addEventListener('click', () => {
    const p = pieza(sel); if (!p) return;
    const prohibidas = descendientes(M, p.id);
    const opciones = M.piezas.filter((x) => x.id !== p.id && !prohibidas.has(x.id))
      .map((x) => [x.nombre + (x.id === p.padre ? ' (actual)' : ''), 'unir', () => { apuntar(); reparentar(p, x.id); todo(); programarGuardado(); vibrar(); emitir('unir'); }]);
    if (!opciones.length) { avisar('No hay otra pieza a la que unirla'); return; }
    ui.menu(`Unir "${p.nombre}" a…`, opciones);
  });
  $('#mSoltar').addEventListener('click', () => { const p = pieza(sel); if (!p?.padre) return; apuntar(); reparentar(p, null); todo(); programarGuardado(); });
  $('#mRol').addEventListener('click', () => {
    const p = pieza(sel); if (!p) return;
    ui.menu(`Rol de "${p.nombre}"`, ROLES.map(([r, n]) => [n + (p.rol === r ? ' ✓' : ''), 'etiqueta', async () => {
      apuntar(); p.rol = r;
      if (r === 'cola' || r === 'segmento') { const i = await ui.pedirTexto('Número de tramo (1 = el más cercano al cuerpo)', String((p.indice ?? 0) + 1)); p.indice = Math.max(0, (parseInt(i, 10) || 1) - 1); }
      todo(); programarGuardado();
    }]));
  });
  const moverOrden = (d) => {
    const i = M.piezas.findIndex((x) => x.id === sel), j = i + d;
    if (i < 0 || j < 0 || j >= M.piezas.length) return;
    apuntar();
    [M.piezas[i], M.piezas[j]] = [M.piezas[j], M.piezas[i]];
    todo(); programarGuardado();
  };
  $('#mSubir').addEventListener('click', () => moverOrden(1));
  $('#mBajar').addEventListener('click', () => moverOrden(-1));
  $('#mMas').addEventListener('click', () => {
    const p = pieza(sel); if (!p) return;
    ui.menu(p.nombre, [
      ['Límite de giro (articulación)', 'limite', () => abrirHoja('mHojaLimite')],
      ['Cambiar su dibujo (galería)', 'imagen', () => { destinoArchivo = 'principal'; $('#mArchivo').click(); }],
      ['Dibujos alternativos (bocas, manos…)', 'imagen', () => abrirHoja('mHojaVariantes')],
      ['Duplicar en espejo (con lo que cuelga)', 'voltearh', () => duplicarEspejo(p)],
      ['Duplicar', 'duplicar', async () => {
        apuntar();
        const c = lienzo(p.w, p.h); c.getContext('2d').drawImage(imagenes.get(p.id), 0, 0);
        const n = await agregarPieza({ nombre: p.nombre + ' copia', canvas: c, pivote: { ...p.pivote }, punta: p.punta && { ...p.punta }, padre: p.padre, base: { ...p.base, x: p.base.x + 20, y: p.base.y + 20 }, limite: p.limite });
        sel = n.id; todo(); programarGuardado();
      }],
      ['Renombrar', 'editar', async () => { const n = await ui.pedirTexto('Nombre de la pieza', p.nombre); if (n) { apuntar(); p.nombre = n; todo(); programarGuardado(); } }],
      [p.bloqueada ? 'Desbloquear (se puede tocar)' : 'Bloquear (no se toca sin querer)', 'candado', () => { apuntar(); p.bloqueada = !p.bloqueada; if (p.bloqueada) sel = null; todo(); programarGuardado(); }],
      [p.oculta ? 'Mostrar' : 'Ocultar', 'ojo', () => { apuntar(); p.oculta = !p.oculta; todo(); programarGuardado(); }],
      ['Borrar pieza', 'papelera', async () => {
        if (!(await ui.confirmar('¿Borrar la pieza?', `"${p.nombre}" se borra. Las piezas unidas a ella pasan a su padre. Puedes deshacerlo.`))) return;
        apuntar();
        for (const h of M.piezas) if (h.padre === p.id) reparentar(h, p.padre);
        M.piezas = M.piezas.filter((x) => x.id !== p.id);
        sel = null; todo(); programarGuardado();
      }, { peligro: true }],
    ]);
  });
  // límite de giro
  const pintarLim = () => {
    const p = pieza(sel); if (!p) return;
    const l = p.limite || [-90, 90];
    $('#mLimiteNombre').textContent = `Pieza: ${p.nombre}`;
    $('#mLimiteActivo').checked = !!p.limite;
    $('#mLimMin').value = l[0]; $('#mLimMax').value = l[1];
    $('#mValMin').textContent = l[0] + '°'; $('#mValMax').textContent = l[1] + '°';
    $('#mLimMin').disabled = $('#mLimMax').disabled = !p.limite;
  };
  hojasAlAbrir.mHojaLimite = () => { apuntar(); pintarLim(); };
  $('#mLimiteActivo').addEventListener('change', (e) => { const p = pieza(sel); p.limite = e.target.checked ? [+$('#mLimMin').value, +$('#mLimMax').value] : null; pintarLim(); textos(); pintarAyudas(); programarGuardado(); });
  for (const [id, i] of [['#mLimMin', 0], ['#mLimMax', 1]]) $(id).addEventListener('input', (e) => { const p = pieza(sel); if (!p.limite) return; p.limite[i] = +e.target.value; pintarLim(); textos(); programarGuardado(); });
  // variantes
  hojasAlAbrir.mHojaVariantes = pintarHojaVariantes;
  $('#mAgregarVariante').addEventListener('click', () => { destinoArchivo = 'variante'; $('#mArchivo').click(); });
}

function pintarHojaVariantes() {
  const p = sel && pieza(sel);
  if (!p) { cerrarHoja(); return; }
  $('#mVarNombre').textContent = `Pieza: ${p.nombre}. ${modoM === 'animar' ? `Toca un dibujo para usarlo desde el fotograma ${f + 1}.` : 'Ve a Animar para cambiarlos en el tiempo.'}`;
  const cont = $('#mListaVariantes');
  cont.innerHTML = '';
  const actual = varianteEn(p, f);
  [p, ...(p.variantes || [])].forEach((v, i) => {
    const b = document.createElement('button');
    b.className = 'var' + (i === actual ? ' activo' : '');
    const img = imagenes.get(claveImagen(p, i));
    const c = lienzo(120, 120);
    if (img) { const s = Math.min(110 / v.w, 110 / v.h); c.getContext('2d').drawImage(img, (120 - v.w * s) / 2, (120 - v.h * s) / 2, v.w * s, v.h * s); }
    b.appendChild(c);
    const n = document.createElement('span'); n.textContent = i ? `Dibujo ${i + 1}` : 'Principal'; b.appendChild(n);
    b.addEventListener('click', () => {
      if (modoM !== 'animar') { avisar('Ve a Animar para elegir qué dibujo se ve en cada fotograma'); return; }
      apuntar();
      p.cambios = (p.cambios || []).filter((c2) => c2.f !== f);
      p.cambios.push({ f, v: i });
      p.cambios.sort((a, b2) => a.f - b2.f);
      todo(); pintarHojaVariantes(); programarGuardado();
      avisar(`Desde el fotograma ${f + 1} se ve el ${i ? 'dibujo ' + (i + 1) : 'dibujo principal'}`);
    });
    cont.appendChild(b);
  });
}

// ======================================================================
// Animación
// ======================================================================
let reproduciendo = false, tRep = 0;
function reproducir() {
  if (reproduciendo) { pararReproduccion(); return; }
  reproduciendo = true;
  $('#mPlay use').setAttribute('href', '#i-pausa'); $('#mPlay').classList.add('activo');
  $('#mHuesos').style.visibility = 'hidden';
  emitir('reproducir');
  const paso = () => {
    if (!reproduciendo) return;
    let sig = f + 1;
    if (sig >= M.duracion) { if (!M.bucle) { pararReproduccion(); return; } sig = 0; }
    f = sig; dibujar(); $('#mNum').textContent = `${f + 1}/${M.duracion}`;
    tRep = setTimeout(paso, 1000 / M.fps);
  };
  tRep = setTimeout(paso, 1000 / M.fps);
}
function pararReproduccion() {
  if (!reproduciendo) return;
  reproduciendo = false; clearTimeout(tRep);
  $('#mPlay use').setAttribute('href', '#i-play'); $('#mPlay').classList.remove('activo');
  $('#mHuesos').style.visibility = '';
  todo();
}

const hojasAlAbrir = {};
function abrirHoja(id) {
  if (hoja === id) { cerrarHoja(); return; }
  cerrarHoja();
  hoja = id;
  hojasAlAbrir[id]?.();
  $('#' + id).hidden = false;
  emitir('hoja:' + id);
}
function cerrarHoja() { if (hoja) { $('#' + hoja).hidden = true; hoja = null; } }

function aplicarMov(id, nombre) {
  apuntar();
  const n = aplicarMovimiento(M, id, f);
  if (!n) { pilaD.pop(); avisar('Ninguna pieza tiene el rol que usa este movimiento. Asigna roles en Montar (botón etiqueta).', 3500); return; }
  cerrarHoja(); todo(); programarGuardado(); vibrar('media');
  avisar(`${nombre}: ${n} piezas animadas desde el fotograma ${f + 1}. Dale a reproducir.`, 3500);
  emitir('movimiento');
}

function pintarHojaMovs() {
  const cont = $('#mListaMovs'); cont.innerHTML = '';
  const propios = M.esqueleto && ESQUELETOS[M.esqueleto] ? movimientosPara(M.esqueleto) : [];
  const resto = movimientosPara(null).filter(([id]) => !propios.some(([x]) => x === id));
  const boton = ([id, mov], extra = '') => {
    const b = document.createElement('button');
    b.innerHTML = `<svg><use href="#i-varita"/></svg><span>${mov.nombre}${extra} · ${mov.fotogramas} fotog.</span>`;
    b.addEventListener('click', () => aplicarMov(id, mov.nombre));
    cont.appendChild(b);
  };
  propios.forEach((m) => boton(m));
  if (resto.length && !propios.length) {
    const d = document.createElement('div'); d.className = 'campo'; d.textContent = propios.length ? 'De otros esqueletos (necesitan esos roles)' : 'Movimientos (necesitan roles en las piezas)';
    cont.appendChild(d);
    resto.forEach((m) => boton(m, ` (${m[1].para.map((p) => ESQUELETOS[p].nombre.toLowerCase()).join(', ')})`));
  }
}

function herramientaOnda() {
  const p = sel && pieza(sel);
  if (!p || !M.piezas.some((x) => x.padre === p.id) && !p.padre) { avisar('Toca la primera pieza de una cadena (el primer tramo de la cola, el pelo o el tentáculo)', 3500); return; }
  apuntar();
  const n = ondaEnCadena(M, p.id, f, 24, 18, 1);
  cerrarHoja(); todo(); programarGuardado(); vibrar('media');
  avisar(`Onda en ${n} piezas durante 24 fotogramas desde el ${f + 1}`, 3000);
  emitir('movimiento');
}
function herramientaBalanceo() {
  const p = sel && pieza(sel);
  if (!p?.padre) { avisar('Toca la primera pieza de lo que cuelga (cola, pelo, capa). Su padre debe tener ya animación.', 3500); return; }
  apuntar();
  const n = balanceoSecundario(M, p.id, 1);
  cerrarHoja(); todo(); programarGuardado(); vibrar('media');
  avisar(`Balanceo secundario en ${n} piezas: siguen el movimiento con retraso`, 3000);
}

function saltarClave(d) {
  const p = sel && pieza(sel);
  const fs = new Set();
  (p ? [p] : M.piezas).forEach((x) => x.claves?.forEach((c) => fs.add(c.f)));
  const lista = [...fs].filter((x) => x < M.duracion).sort((a, b) => a - b);
  const destino = d > 0 ? lista.find((x) => x > f) : [...lista].reverse().find((x) => x < f);
  if (destino == null) { avisar(d > 0 ? 'No hay más claves después' : 'No hay claves antes'); return; }
  irA(destino);
}

function conectarAnimacion() {
  $('#mPlay').addEventListener('click', reproducir);
  $('#mFps').addEventListener('click', () => abrirHoja('mHojaTiempo'));
  hojasAlAbrir.mHojaTiempo = () => { $('#mFpsRango').value = M.fps; $('#mDurRango').value = M.duracion; $('#mBucle').checked = M.bucle; textoTiempo(); };
  const textoTiempo = () => { $('#mValFps').textContent = M.fps; $('#mValDur').textContent = `${M.duracion} fotog. (${(M.duracion / M.fps).toFixed(1)} s)`; };
  $('#mFpsRango').addEventListener('input', (e) => { M.fps = +e.target.value; textoTiempo(); textos(); programarGuardado(); });
  $('#mDurRango').addEventListener('input', (e) => { M.duracion = +e.target.value; f = Math.min(f, M.duracion - 1); textoTiempo(); pintarLinea(); textos(); programarGuardado(); });
  $('#mBucle').addEventListener('change', (e) => { M.bucle = e.target.checked; programarGuardado(); });
  $$('#mEstirar button').forEach((b) => b.addEventListener('click', () => {
    const kk = +b.dataset.k;
    apuntar();
    for (const p of M.piezas) {
      const usados = new Map();
      for (const c of p.claves || []) usados.set(Math.round(c.f * kk), { ...c, f: Math.round(c.f * kk) });
      p.claves = [...usados.values()].sort((a, b2) => a.f - b2.f);
      for (const c of p.cambios || []) c.f = Math.round(c.f * kk);
    }
    M.duracion = limitar(Math.round(M.duracion * kk), 2, 240); f = Math.min(Math.round(f * kk), M.duracion - 1);
    hojasAlAbrir.mHojaTiempo(); todo(); programarGuardado();
    avisar(kk > 1 ? 'Animación más lenta' : 'Animación más rápida');
  }));
  $('#mClave').addEventListener('click', () => {
    const p = pieza(sel);
    if (!p) { avisar('Toca primero una pieza'); return; }
    apuntar(); ponerClave(p, f, poseEn(p, f)); vibrar(); todo(); programarGuardado();
    avisar(`Clave de "${p.nombre}" en el fotograma ${f + 1}`);
    emitir('clave');
  });
  $('#mAnterior').addEventListener('click', () => saltarClave(-1));
  $('#mSiguiente').addEventListener('click', () => saltarClave(1));
  $('#mCurva').addEventListener('click', () => {
    const c = sel && claveEn(pieza(sel), f); if (!c) return;
    ui.menu('¿Cómo va hasta la siguiente clave?', CURVAS.map(([id, n]) => [n + (c.curva === id ? ' ✓' : ''), 'curva', () => {
      apuntar(); c.curva = id; textos(); programarGuardado(); if (hoja === 'mHojaClaves') pintarHojaClaves();
    }]));
  });
  $('#mMovs').addEventListener('click', () => abrirHoja('mHojaMovs'));
  hojasAlAbrir.mHojaMovs = pintarHojaMovs;
  $('#mOndaHoja').addEventListener('click', herramientaOnda);
  $('#mBalanceoHoja').addEventListener('click', herramientaBalanceo);
  $$('#mModoPose button').forEach((b) => b.addEventListener('click', () => {
    modoPose = b.dataset.pose; textos(); vibrar();
    const ayuda = { auto: 'Auto: la pieza raíz se mueve y las unidas giran', ik: 'Arrastra una mano o un pie y el brazo o la pierna se acomodan solos', mover: 'Mover: desplaza la pieza', girar: 'Girar: gira sobre su punto de giro', escalar: 'Escalar: arrastra arriba o abajo' };
    avisar(ayuda[modoPose]);
    emitir('modo:' + modoPose);
  }));
  $$('#mHerramientas button').forEach((b) => b.addEventListener('click', () => {
    const h = b.dataset.herr;
    if (h === 'claves') abrirHoja('mHojaClaves');
    else if (h === 'poses') abrirHoja('mHojaPoses');
    else if (h === 'variante') { if (!sel) avisar('Toca primero una pieza'); else abrirHoja('mHojaVariantes'); }
    else if (h === 'onda') herramientaOnda();
    else if (h === 'balanceo') herramientaBalanceo();
    else if (h === 'espejo') {
      apuntar(); const n = poseEspejo(M, f);
      if (!n) { pilaD.pop(); avisar('No hay piezas con pareja izquierda/derecha (asigna roles en Montar)', 3000); return; }
      todo(); programarGuardado(); avisar(`Pose espejo: ${n} parejas intercambiadas en el fotograma ${f + 1}`);
    } else if (h === 'ciclo') {
      apuntar();
      let n = 0;
      for (const p of M.piezas) if (p.claves?.length) { ponerClave(p, M.duracion, poseEn(p, 0)); n++; }
      if (!n) { pilaD.pop(); avisar('Aún no hay claves'); return; }
      todo(); programarGuardado();
      avisar('Ciclo cerrado: el último fotograma enlaza suave con el primero (sin saltos en el bucle)', 3500);
    }
  }));
  $('#mMasA').addEventListener('click', () => {
    ui.menu(`Fotograma ${f + 1}`, [
      ['Copiar la pose de todas las piezas', 'copiar', () => { portapapelesPose = new Map(M.piezas.map((p) => [p.id, { ...poseEn(p, f) }])); avisar('Pose copiada'); }],
      ['Pegar la pose aquí', 'pegar', () => {
        apuntar();
        for (const [id, pose] of portapapelesPose) { const p = pieza(id); if (p) ponerClave(p, f, pose); }
        todo(); programarGuardado();
      }, { desactivado: !portapapelesPose }],
      ['Clave a todas las piezas aquí', 'clave', () => { apuntar(); M.piezas.forEach((p) => ponerClave(p, f, poseEn(p, f))); todo(); programarGuardado(); }],
      ['Quitar la clave de la pieza elegida', 'clave-no', () => { const p = pieza(sel); if (!p) return; apuntar(); quitarClave(p, f); todo(); programarGuardado(); }, { desactivado: !(sel && claveEn(pieza(sel), f)) }],
      ['Quitar todas las claves de este fotograma', 'clave-no', () => { apuntar(); M.piezas.forEach((p) => quitarClave(p, f)); todo(); programarGuardado(); }],
      ['Volver la pieza elegida a su pose de montaje', 'ciclo', () => { const p = pieza(sel); if (!p) return; apuntar(); ponerClave(p, f, p.base); todo(); programarGuardado(); }, { desactivado: !sel }],
      ['Borrar toda la animación (volver al montaje)', 'papelera', async () => {
        if (!(await ui.confirmar('¿Borrar toda la animación?', 'Se quitan todas las claves. Las piezas y su montaje se quedan. Puedes deshacerlo.'))) return;
        apuntar(); M.piezas.forEach((p) => { p.claves = []; p.cambios = []; }); todo(); programarGuardado();
      }, { peligro: true }],
    ]);
  });
  // poses
  hojasAlAbrir.mHojaPoses = pintarHojaPoses;
  $('#mGuardarPose').addEventListener('click', async () => {
    const n = await ui.pedirTexto('Nombre de la pose', `Pose ${M.poses.length + 1}`);
    if (!n) return;
    const datos = {};
    M.piezas.forEach((p) => { datos[p.id] = { ...poseEn(p, f) }; });
    apuntar();
    M.poses.push({ id: nuevoId(), nombre: n, datos, mini: miniatura(140, f).toDataURL('image/png') });
    pintarHojaPoses(); programarGuardado();
    abrirHoja('mHojaPoses'); abrirHoja('mHojaPoses');
  });
  // hoja de claves
  hojasAlAbrir.mHojaClaves = () => requestAnimationFrame(pintarHojaClaves);
  conectarHojaClaves();
}

function pintarHojaPoses() {
  const cont = $('#mListaPoses');
  cont.innerHTML = '';
  if (!M.poses.length) { cont.innerHTML = '<p class="ayuda">Aún no hay poses guardadas.</p>'; return; }
  for (const pose of M.poses) {
    const b = document.createElement('div');
    b.className = 'pose';
    b.innerHTML = `<img alt="" style="width:100%;aspect-ratio:1;object-fit:contain;background:#f4f2ee"><span></span><button class="borrar"><svg><use href="#i-cerrar"/></svg></button>`;
    // la miniatura viene del proyecto guardado (o de una copia importada): solo se aceptan imágenes en data URL
    if (typeof pose.mini === 'string' && pose.mini.startsWith('data:image/')) b.querySelector('img').src = pose.mini;
    b.querySelector('span').textContent = pose.nombre;
    b.addEventListener('click', (e) => {
      if (e.target.closest('.borrar')) { apuntar(); M.poses = M.poses.filter((x) => x.id !== pose.id); pintarHojaPoses(); programarGuardado(); return; }
      apuntar();
      for (const [id, datos] of Object.entries(pose.datos)) { const p = pieza(id); if (p) ponerClave(p, f, datos); }
      todo(); programarGuardado(); vibrar();
      avisar(`Pose "${pose.nombre}" puesta en el fotograma ${f + 1}`);
    });
    cont.appendChild(b);
  }
}

// ---------- hoja de claves (tabla de piezas × fotogramas) ----------
const CELDA = 20, FILA = 28, CAB = 22;
let filasClaves = [];
function pintarHojaClaves() {
  if (!M || hoja !== 'mHojaClaves') return;
  filasClaves = [...M.piezas].reverse();
  const nombres = $('#mClavesNombres');
  nombres.innerHTML = '<div class="cab"></div>' + filasClaves.map((p) => `<div class="${p.id === sel ? 'sel' : ''}">${p.nombre.replace(/</g, '&lt;')}</div>`).join('');
  const c = $('#mClavesLienzo'), dpr = devicePixelRatio || 1;
  const w = (M.duracion + 1) * CELDA, h = CAB + filasClaves.length * FILA;
  c.width = w * dpr; c.height = h * dpr; c.style.width = w + 'px'; c.style.height = h + 'px';
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  x.fillStyle = '#1e1e25'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < M.duracion; i++) {
    if (i === f) { x.fillStyle = '#ff6b3d33'; x.fillRect(i * CELDA, 0, CELDA, h); }
    else if (Math.floor(i / 4) % 2) { x.fillStyle = '#ffffff06'; x.fillRect(i * CELDA, CAB, CELDA, h); }
    if (i % 4 === 0 || i === f) { x.fillStyle = i === f ? '#ff6b3d' : '#6d6d7a'; x.font = '600 10px system-ui'; x.fillText(String(i + 1), i * CELDA + 3, 15); }
  }
  const colores = { suave: '#ff6b3d', lineal: '#4cb8f5', entrada: '#f7c948', salida: '#7bd389', rebote: '#c38bf7', paso: '#f2f2f5' };
  filasClaves.forEach((p, fila) => {
    const y = CAB + fila * FILA;
    if (p.id === sel) { x.fillStyle = '#ff6b3d14'; x.fillRect(0, y, w, FILA); }
    x.strokeStyle = '#ffffff0d'; x.beginPath(); x.moveTo(0, y + FILA - 0.5); x.lineTo(w, y + FILA - 0.5); x.stroke();
    const cl = (p.claves || []).filter((c2) => c2.f < M.duracion);
    for (let i = 0; i < cl.length - 1; i++) { x.strokeStyle = '#ffffff22'; x.lineWidth = 2; x.beginPath(); x.moveTo(cl[i].f * CELDA + CELDA / 2, y + FILA / 2); x.lineTo(cl[i + 1].f * CELDA + CELDA / 2, y + FILA / 2); x.stroke(); }
    for (const c2 of cl) {
      const cx = c2.f * CELDA + CELDA / 2, cy = y + FILA / 2, r = 6;
      x.fillStyle = colores[c2.curva] || colores.suave;
      x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy); x.closePath(); x.fill();
    }
  });
}

function conectarHojaClaves() {
  const c = $('#mClavesLienzo');
  let toque = null;
  const celda = (e) => {
    const r = c.getBoundingClientRect();
    const fr = Math.floor((e.clientX - r.left) / CELDA), fila = Math.floor((e.clientY - r.top - CAB) / FILA);
    return { fr: limitar(fr, 0, M.duracion - 1), fila, p: filasClaves[fila] };
  };
  c.addEventListener('pointerdown', (e) => {
    const cc = celda(e);
    if (!cc.p) { if (cc.fila < 0) irA(cc.fr); return; }
    c.setPointerCapture(e.pointerId);
    const clave = claveEn(cc.p, cc.fr);
    toque = { ...cc, clave, movido: false, x0: e.clientX, y0: e.clientY, largo: setTimeout(() => {
      if (!toque || toque.movido || !toque.clave) return;
      const t = toque; toque = null; vibrar('media');
      ui.menu(`${t.p.nombre} · fotograma ${t.fr + 1}`, [
        ...CURVAS.map(([id, n]) => [n + (t.clave.curva === id ? ' ✓' : ''), 'curva', () => { apuntar(); t.clave.curva = id; todo(); programarGuardado(); }]),
        ['Borrar esta clave', 'papelera', () => { apuntar(); quitarClave(t.p, t.fr); todo(); programarGuardado(); }, { peligro: true }],
      ]);
    }, 500) };
    if (clave) apuntar();
  });
  c.addEventListener('pointermove', (e) => {
    if (!toque) return;
    if (Math.hypot(e.clientX - toque.x0, e.clientY - toque.y0) > 8) toque.movido = true;
    if (!toque.clave || !toque.movido) return;
    const fr = celda(e).fr;
    if (fr !== toque.clave.f && !claveEn(toque.p, fr)) {
      toque.clave.f = fr; toque.p.claves.sort((a, b) => a.f - b.f);
      f = fr; pintarHojaClaves(); dibujar(); textos();
    }
  });
  const fin = () => {
    if (!toque) return;
    clearTimeout(toque.largo);
    const t = toque; toque = null;
    if (!t.movido) { if (t.clave) pilaD.pop(); sel = t.p.id; irA(t.fr); todo(); }
    else if (t.clave) { programarGuardado(); todo(); }
  };
  c.addEventListener('pointerup', fin);
  c.addEventListener('pointercancel', fin);
}

// ======================================================================
// Esqueletos (hoja con vistas previas)
// ======================================================================
const previasEsq = new Map();
function pintarHojaEsqueletos() {
  const cont = $('#mListaEsqueletos');
  if (cont.children.length) return;
  for (const [clave, e] of Object.entries(ESQUELETOS)) {
    const b = document.createElement('button');
    b.className = 'esq';
    const c = lienzo(250, 200);
    b.appendChild(c);
    b.insertAdjacentHTML('beforeend', `<b>${e.nombre}</b><small>${e.descripcion}</small>`);
    b.addEventListener('click', async () => {
      if (M.piezas.length && !(await ui.confirmar('¿Agregar este esqueleto?', 'Se suma a las piezas que ya tienes. Si quieres empezar de cero, crea una marioneta nueva.', 'Agregar'))) return;
      agregarEsqueleto(clave);
    });
    cont.appendChild(b);
    requestAnimationFrame(() => {
      if (!previasEsq.has(clave)) {
        const piezas = crearEsqueleto(clave, 500, 400, nuevoId);
        const imgs = new Map(piezas.map((p) => [p.id, p.canvas]));
        const t = lienzo(500, 400);
        renderizar(t.getContext('2d'), { piezas }, 0, imgs, { conClaves: false });
        previasEsq.set(clave, t);
      }
      const x = c.getContext('2d');
      x.drawImage(previasEsq.get(clave), 0, 0, 250, 200);
    });
  }
}

// ======================================================================
// Exportar
// ======================================================================
let formatoM = 'gif', ultimo = null;
function cuadros() {
  const lista = [];
  for (let i = 0; i < M.duracion; i++) {
    const c = lienzo(M.ancho, M.alto);
    renderizar(c.getContext('2d'), M, i, imagenes);
    lista.push(c);
  }
  return lista;
}
function nombreArchivo(ext) {
  const base = M.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'marioneta';
  const d = new Date();
  return `${base}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.${ext}`;
}

async function aCuadroPorCuadro() {
  const lista = cuadros();
  const capaM = { id: nuevoId(), nombre: 'Marioneta', visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
  const capaD = { id: nuevoId(), nombre: 'Dibujo', visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
  const celdasN = new Map(), fotos = [];
  for (const c of lista) {
    const id = nuevoId();
    celdasN.set(id, await new Promise((r) => c.toBlob(r, 'image/png')));
    fotos.push({ id: nuevoId(), celdas: { [capaM.id]: id } });
  }
  const p = ui.proyectoVacio({ nombre: M.nombre + ' (cuadros)', ancho: M.ancho, alto: M.alto, fondo: M.fondo, capas: [capaM, capaD], fotogramas: fotos });
  p.fps = M.fps;
  await almacen.guardarProyecto(p, celdasN, new Set(celdasN.keys()));
  return p;
}

function conectarExportar() {
  $('#mExportar').addEventListener('click', () => abrirHoja('mHojaExportar'));
  hojasAlAbrir.mHojaExportar = () => { $('#mResultado').hidden = true; };
  $$('#mFormatos button').forEach((b) => b.addEventListener('click', () => { formatoM = b.dataset.formato; $$('#mFormatos button').forEach((x) => x.classList.toggle('activo', x === b)); }));
  $('#mHacerExport').addEventListener('click', async () => {
    const boton = $('#mHacerExport');
    if (boton.disabled || !M.piezas.length) return;
    boton.disabled = true;
    const barra = $('#mProgreso'), res = $('#mResultado');
    barra.hidden = false; res.hidden = true;
    const progreso = (v) => { barra.firstElementChild.style.width = Math.round(v * 100) + '%'; };
    progreso(0);
    try {
      const fondo = $('#mTransparente').checked ? null : M.fondo;
      const o = { w: M.ancho, h: M.alto, fps: M.fps, fondo };
      if (formatoM === 'cuadros') {
        const p = await aCuadroPorCuadro();
        progreso(1);
        cerrarHoja();
        ui.menu('Lista la animación cuadro por cuadro', [['Abrirla ahora', 'capas', async () => { await guardar(); M = null; $('#marioneta').hidden = true; ui.abrirProyecto(p.id); }]]);
        return;
      }
      const lista = cuadros();
      const guardados = [];
      if (formatoM === 'gif') guardados.push(await guardarArchivo(await exportador.exportarGif(lista, o, progreso), nombreArchivo('gif')));
      else if (formatoM === 'video') {
        const { blob, ext } = await exportador.exportarVideo(lista, { ...o, fondo: M.fondo || '#ffffff', repeticiones: 3 }, progreso);
        guardados.push(await guardarArchivo(blob, nombreArchivo(ext)));
      } else {
        const { png, json } = await exportador.exportarSprites(lista, o);
        const n = nombreArchivo('png');
        guardados.push(await guardarArchivo(png, n), await guardarArchivo(json, n.replace(/\.png$/, '.json')));
        progreso(1);
      }
      ultimo = guardados[0];
      res.querySelector('p').textContent = guardados[0].donde ? `Guardado en ${guardados[0].donde}: ${guardados.map((g) => g.nombre).join(' y ')}` : 'Listo. Usa "Compartir" para guardarlo en la galería o mandarlo.';
      $('#mCompartir').hidden = !puedeCompartir();
      res.hidden = false;
      emitir('exportado');
    } catch (e) {
      avisar('No se pudo exportar: ' + (e?.message || e), 4000);
    } finally {
      boton.disabled = false; barra.hidden = true;
    }
  });
  $('#mCompartir').addEventListener('click', async () => { if (ultimo) try { await compartir(ultimo); } catch { /* cancelado */ } });
}

// ======================================================================
function conectar() {
  conectarDedos();
  conectarMontaje();
  conectarAnimacion();
  conectarExportar();
  hojasAlAbrir.mHojaEsqueletos = pintarHojaEsqueletos;
  $$('#mModos button').forEach((b) => b.addEventListener('click', () => { pararReproduccion(); ponerModo(b.dataset.mmodo); vibrar(); }));
  $$('#mAyudas [data-ayuda]').forEach((b) => b.addEventListener('click', () => ponerAyuda(b.dataset.ayuda)));
  $('#mVolver').addEventListener('click', salirMarioneta);
  $('#mDeshacer').addEventListener('click', deshacer);
  $('#mRehacer').addEventListener('click', rehacer);
  $('#mZoom').addEventListener('click', () => { ajustarVista(); vibrar(); });
  $('#mAyuda').addEventListener('click', () => ui.menu('Aprender', [
    ['Tutorial: tu primera marioneta', 'bombilla', () => ui.empezarTutorial('marioneta')],
    ['Tutorial: crea tu propio esqueleto', 'hueso', () => ui.empezarTutorial('esqueletoPropio')],
    ['Tutorial: herramientas de apoyo', 'varita', () => ui.empezarTutorial('apoyo')],
    ['Guía completa', 'libro', () => ui.abrirAprender()],
  ]));
  $('#mTitulo').addEventListener('click', async () => { const n = await ui.pedirTexto('Nombre de la marioneta', M.nombre); if (n) { M.nombre = n; textos(); programarGuardado(); } });
  $$('#marioneta .hoja .cerrar').forEach((b) => b.addEventListener('click', cerrarHoja));
  addEventListener('resize', () => { if (marionetaAbierta()) ajustarVista(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && marionetaAbierta()) guardar(); });
}

export const pruebasMarioneta = {
  get M() { return M; }, get f() { return f; }, get sel() { return sel; }, irA: (i) => irA(i), elegir: (id) => elegir(id),
  guardar: () => guardar(), esqueleto: (c) => agregarEsqueleto(c), modo: (m) => ponerModo(m), parar: () => pararReproduccion(),
};
