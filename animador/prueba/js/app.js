// © 2026 Iván. Todos los derechos reservados.
// Animador: animación 2D cuadro por cuadro con capas, papel cebolla y plantillas de práctica.

import * as almacen from './almacen.js';
import { CATEGORIAS, FORMAS, Trazo, Difumino, pintarPuntos, vistaPrevia, buscarPincel, todosLosPinceles, pincelesPropios,
  guardarPropios, exportarPinceles, importarPinceles, transformacionesSimetria } from './pinceles.js';
import { rellenar, coloresBase, PASTEL } from './relleno.js';
import { reconocerForma, puntosDeForma, caminoDeForma, formaDesdeArrastre, pintarGuias } from './asistentes.js';
import { CONSEJOS, consejo, anotarDeshacer } from './consejos.js';
import { PLANTILLAS, buscarPlantilla, pintarPlantilla } from './plantillas.js';
import * as exportador from './exportar.js';
import { guardarArchivo, compartir, puedeCompartir, alPulsarAtras, salirDeLaApp, vibrar, versionApp, tomarVideoCompartido, instaladaDesdePlay } from './nativo.js';
import { SelectorColor, armonias } from './color.js';
import { iniciarMarioneta, abrirMarioneta, atrasMarioneta, pruebasMarioneta } from './editorMarioneta.js';
import { iniciarTutoriales, empezarTutorial, tutorialActivo, terminar as terminarTutorial } from './tutorial.js';
import { pintarGuia as pintarAprender } from './guia.js';
import { aplicarAjustes, leerAjustes } from './ajustes.js';
import { pintarAjustes } from './pantallaAjustes.js';
import { abrirBocetos, proyectoPixel, MODELOS_CC0, usarPersonaje } from './bocetos.js';
import { abrirPixel, atrasPixel, pruebasPixel } from './editorPixel.js';
import { buscarActualizacion, tocaComprobar, abrirPaginaDescarga } from './actualizacion.js';
aplicarAjustes();
const emitir = (evento) => document.dispatchEvent(new CustomEvent('tuto', { detail: evento }));

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const nuevoId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

const TAMANOS = [
  { nombre: 'Cuadrado', w: 1080, h: 1080, nota: 'Para practicar' },
  { nombre: 'Horizontal', w: 1280, h: 720, nota: 'Vídeo 16:9' },
  { nombre: 'Vertical', w: 720, h: 1280, nota: 'Reels / historias' },
  { nombre: 'Sprite grande', w: 512, h: 512, nota: 'Personaje de juego' },
  { nombre: 'Sprite', w: 256, h: 256, nota: 'Juego 2D' },
  { nombre: 'Pixel', w: 128, h: 128, nota: 'Juego retro' },
];

// ======================================================================
// Estado
// ======================================================================
let P = null;                    // proyecto abierto
let celdas = new Map();          // celdaId -> Blob (PNG)
let celdasNuevas = new Map();    // celdas aún no guardadas en el teléfono
const bitmaps = new Map();       // celdaId -> ImageBitmap (caché de dibujos ya leídos)
const compuestos = new Map();    // fotogramaId -> canvas con todas las capas juntas
const miniaturas = new Map();    // fotogramaId -> canvas pequeño de la tira
let actual = 0;                  // fotograma en pantalla
let capaActual = null;
const lienzos = new Map();       // capaId -> canvas del fotograma actual
const sucias = new Set();        // capas del fotograma actual con cambios sin pasar a celda
let imagenPlantilla = null;      // imagen de la galería usada como plantilla
let pilaDeshacer = [], pilaRehacer = [];
let cola = Promise.resolve();    // operaciones de fotogramas, una detrás de otra
let ocupado = false;

const ajustes = cargarAjustes();
let herramienta = 'pincel';

function cargarAjustes() {
  const base = {
    pincel: 'tinta', color: '#1a1a1a', porPincel: {}, categoriaPincel: null,
    borrador: { tamano: 30, opacidad: 1, tipo: 'duro' }, dedo: { tamano: 40, opacidad: 0.6 },
    tolerancia: 30, expandir: 2, cerrarHuecos: 2, refRelleno: 'todas',
    formas: { tipo: 'linea', relleno: false, proporcion: false }, seleccion: 'lazo', modoBase: 'varios',
  };
  try {
    const g = JSON.parse(localStorage.getItem('animador.ajustes2') || '{}');
    return { ...base, ...g, borrador: { ...base.borrador, ...g.borrador }, dedo: { ...base.dedo, ...g.dedo }, formas: { ...base.formas, ...g.formas } };
  } catch { return base; }
}
const guardarAjustes = () => localStorage.setItem('animador.ajustes2', JSON.stringify(ajustes));
const GUIAS_BASE = { simetria: 'ninguna', radial: 6, radialEspejo: false, cuadricula: 0, autoformas: true };

function enCola(fn) {
  const r = cola.then(fn);
  cola = r.catch((e) => { console.error(e); avisar('Algo falló: ' + (e?.message || e)); });
  return r;
}

let temporizadorAviso = 0;
function avisar(texto, ms = 2200, clase = '') {
  const a = !$('#tresd').hidden ? $('#tAviso') : !$('#marioneta').hidden ? $('#mAviso') : $('#aviso');
  a.textContent = texto;
  a.className = 'aviso flotante ' + clase;
  a.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { a.hidden = true; }, ms);
}

function lienzo(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

const fotogramaActual = () => P.fotogramas[actual];
const capaPorId = (id) => P.capas.find((c) => c.id === id);
const ctxCapa = (id) => lienzos.get(id).getContext('2d');

// ======================================================================
// Inicio: lista de proyectos
// ======================================================================
const MODOS = {
  cuadros: { titulo: 'Cuadro por cuadro', texto: 'Dibuja cada fotograma con pinceles, capas y papel cebolla. Lo clásico de la animación 2D.', nuevo: 'Nueva animación', icono: 'capas', tuto: 'cuadros',
    vacio: 'Crea una animación o abre «Bocetos»: la pelota que rebota es el primer ejercicio clásico.' },
  pixel: { titulo: 'Pixel art', texto: 'Sprites y tiles pixel a pixel con paletas limitadas, sombreado automático y exportación nítida para juegos.', nuevo: 'Nuevo sprite', icono: 'pixel', tuto: 'pixel1',
    vacio: 'Crea un sprite de 32×32 o parte de una base CC0 en «Bocetos».' },
  huesos: { titulo: 'Marioneta con huesos', texto: 'Piezas unidas por huesos que posas arrastrando manos y pies, con claves. Las poses intermedias salen solas.', nuevo: 'Nueva marioneta', icono: 'hueso', tuto: 'marioneta',
    vacio: 'Empieza con un esqueleto listo (humano, animal, monstruo…) desde «Bocetos».' },
  '3d': { titulo: 'Animación 3D', texto: 'Personajes 3D con huesos: crea uno anime, usa modelos CC0 animados o carga tu GLB/FBX.', nuevo: 'Nuevo proyecto 3D', icono: 'cubo', tuto: 'tresd',
    vacio: 'Abre «Bocetos» para elegir entre 16 modelos CC0 animados o crea tu personaje anime.' },
};
const tipoDe = (p) => (p.tipo === 'escultura' ? '3d' : p.tipo === 'huesos' || p.tipo === '3d' || p.tipo === 'pixel' ? p.tipo : 'cuadros');
let modoInicio = localStorage.getItem('animador.modo') || 'cuadros';
if (!MODOS[modoInicio]) modoInicio = 'cuadros';
let vistaInicio = 'estudio';

function ocultarPantallas() { for (const id of ['inicio', 'editor', 'marioneta', 'guia', 'tresd', 'pixel', 'esculpir']) { const e = $('#' + id); if (e) e.hidden = true; } }

async function mostrarInicio() {
  try { localStorage.removeItem('animador.sesion'); } catch { /* sin almacenamiento */ }
  ocultarPantallas();
  $('#inicio').hidden = false;
  ponerVistaInicio(vistaInicio);
}

function ponerVistaInicio(v) {
  vistaInicio = v;
  $$('#navInferior button').forEach((b) => b.classList.toggle('activo', b.dataset.vista === v));
  $('#vistaEstudio').hidden = v !== 'estudio';
  $('#vistaAprender').hidden = v !== 'aprender';
  $('#vistaAjustes').hidden = v !== 'ajustes';
  $('#inicioTitulo').textContent = { estudio: 'Estudio', aprender: 'Aprender', ajustes: 'Ajustes' }[v];
  $('#inicioSub').textContent = { estudio: 'Elige cómo quieres animar', aprender: 'Curso, tutoriales interactivos y guía', ajustes: 'Configura la app a tu gusto' }[v];
  $('#inicio').scrollTop = 0;
  if (v === 'estudio') pintarEstudio();
  else if (v === 'aprender') pintarVistaAprender();
  else pintarAjustes($('#ajCuerpo'), { avisar, confirmar, cargando, refrescar: () => {}, novedades: mostrarNovedades, actualizar: () => comprobarActualizacion(true), abrirReporte });
}
$$('#navInferior button').forEach((b) => b.addEventListener('click', () => { ponerVistaInicio(b.dataset.vista); emitir('vista:' + b.dataset.vista); }));

let filtroAprender = 'todo';
function pintarVistaAprender() {
  const filtros = [['todo', 'Todo'], ['app', 'Curso de la app'], ['cuadros', 'Cuadros'], ['pixel', 'Pixel'], ['huesos', 'Marioneta'], ['3d', '3D']];
  const c = $('#aprFiltros'); c.innerHTML = '';
  for (const [k, t] of filtros) {
    const b = document.createElement('button'); b.className = 'chip' + (k === filtroAprender ? ' activo' : ''); b.textContent = t;
    b.addEventListener('click', () => { filtroAprender = k; pintarVistaAprender(); });
    c.appendChild(b);
  }
  pintarAprender($('#aprCuerpo'), empezarTutorial, filtroAprender);
}

async function pintarEstudio() {
  pintarGaleriaInicio();
  const m = MODOS[modoInicio];
  $$('#modos button').forEach((b) => b.classList.toggle('activo', b.dataset.modo === modoInicio));
  $('#modoTitulo').textContent = m.titulo;
  $('#modoTexto').textContent = m.texto;
  $('#nuevoTexto').textContent = m.nuevo;
  $('#modoHero').dataset.modo = modoInicio;
  $('#esculpirNuevo').hidden = modoInicio !== '3d';
  const todos = await almacen.listarProyectos();
  for (const k of Object.keys(MODOS)) { const n = todos.filter((p) => tipoDe(p) === k).length; $('#nModo-' + k).textContent = n ? String(n) : ''; }
  const lista = todos.filter((p) => tipoDe(p) === modoInicio);
  const cont = $('#listaProyectos');
  cont.innerHTML = '';
  $('#sinProyectos').hidden = lista.length > 0;
  $('#vacioTexto').textContent = m.vacio;
  $('#vacioIcono').setAttribute('href', '#i-' + m.icono);
  $('#seccionProyectos').hidden = lista.length === 0;
  $('#cuentaProyectos').textContent = lista.length === 1 ? '1 proyecto' : `${lista.length} proyectos`;
  for (const p of lista) {
    const el = document.createElement('div');
    el.className = 'proyecto';
    const fecha = new Date(p.modificado).toLocaleDateString('es', { day: 'numeric', month: 'short' });
    const t = tipoDe(p);
    const cuenta = p.tipo === 'escultura' ? `Escultura · ${(p.triangulos || 0).toLocaleString('es')} triáng.` : t === '3d' ? `${p.modelo ? (p.modelo.tipo === 'ejemplo' ? 'Muñeco' : p.modelo.tipo === 'creado' ? 'Anime' : p.modelo.nombre || 'Modelo') : 'Sin modelo'} · ${p.duracion} fotog.`
      : t === 'huesos' ? `${p.piezas?.length || 0} piezas · ${p.duracion} fotog.` : `${p.fotogramas?.length || 0} fotog.`;
    el.innerHTML = `<div class="mini${t === 'pixel' ? ' pixelado' : ''}"></div><div class="info"><div class="nombre"></div><div class="datos"></div></div>
      <button class="mas" title="Opciones"><svg><use href="#i-puntos"/></svg></button>`;
    el.querySelector('.nombre').textContent = p.nombre;
    el.querySelector('.datos').textContent = `${cuenta} · ${p.ancho}×${p.alto} · ${fecha}`;
    if (typeof p.miniatura === 'string' && p.miniatura.startsWith('data:image/')) { const img = new Image(); img.src = p.miniatura; img.alt = ''; el.querySelector('.mini').appendChild(img); }
    el.addEventListener('click', (e) => { if (!e.target.closest('.mas')) abrirSegunTipo(p.tipo === 'escultura' ? 'escultura' : t, p.id); });
    el.querySelector('.mas').addEventListener('click', () => menu(p.nombre, [
      ['Renombrar', 'editar', async () => {
        const n = await pedirTexto('Renombrar', p.nombre); if (!n) return;
        const q = await almacen.leerProyecto(p.id); q.nombre = n;
        await almacen.guardarProyecto(q, new Map(), usadasPor(q)); pintarEstudio();
      }],
      ['Duplicar', 'duplicar', async () => { await almacen.copiarProyecto(p.id, nuevoId(), p.nombre + ' (copia)'); pintarEstudio(); }],
      ['Borrar', 'papelera', async () => {
        if (!leerAjustes().confirmarBorrar || await confirmar('¿Borrar el proyecto?', `"${p.nombre}" se borrará del teléfono. No se puede deshacer.`)) {
          await almacen.borrarProyecto(p.id); pintarEstudio();
        }
      }, { peligro: true }],
    ]));
    cont.appendChild(el);
  }
}

// «Empieza aquí»: personajes listos que se abren ya animados (sin lienzo vacío)
function pintarGaleriaInicio() {
  const g = $('#eGaleria'); if (!g || g.dataset.listo) return; g.dataset.listo = 1;
  for (const m of MODELOS_CC0.filter((x) => x.grupo === 'Personajes')) {
    const b = document.createElement('button'); b.className = 'e-tarjeta';
    b.innerHTML = '<img alt="" loading="lazy"><span></span><small>Usar este</small>';
    b.querySelector('img').src = `recursos/modelos/vista/${m.archivo}.jpg`; b.querySelector('span').textContent = m.nombre;
    b.addEventListener('click', async () => {
      try { await usarPersonaje(ayudasBocetos(), m); await modulo3D?.darVida({ forzar: true }); emitir('empieza:' + m.archivo); }
      catch (e) { console.error(e); avisar('No se pudo abrir ese personaje: ' + (e?.message || e), 4000); }
    });
    g.appendChild(b);
  }
}
$('#eCrear').addEventListener('click', () => { crear3D('Personaje anime', { anime: true }); emitir('empieza:crear'); });
$('#eAnimar').addEventListener('click', () => $('#eGaleria').scrollIntoView({ behavior: 'smooth', block: 'center' }));
$('#ePrimerVideo').addEventListener('click', () => empezarTutorial('primerVideo'));
$('#eProyectos').addEventListener('click', () => { modoInicio = '3d'; localStorage.setItem('animador.modo', modoInicio); pintarEstudio().then(() => ($('#seccionProyectos').hidden ? $('#sinProyectos') : $('#seccionProyectos')).scrollIntoView({ behavior: 'smooth' })); });
$$('#modos button').forEach((b) => b.addEventListener('click', () => {
  modoInicio = b.dataset.modo; localStorage.setItem('animador.modo', modoInicio); pintarEstudio(); emitir('modo:' + modoInicio);
}));
$('#tutoModo').addEventListener('click', () => empezarTutorial(MODOS[modoInicio].tuto));
// elegir un modelo de otro programa para esculpirlo (el selector se abre dentro del toque del usuario)
function importarEscultura() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true;
  inp.accept = '.obj,.mtl,.glb,.gltf,.fbx,.bin,.png,.jpg,.jpeg,.webp,image/*,model/*,application/octet-stream,text/plain,*/*';
  inp.addEventListener('change', async () => {
    const archivos = [...inp.files];
    if (!archivos.length) return;
    cargando(true);
    try {
      moduloEsculpir ||= await import('./escultor.js');
      const id = await moduloEsculpir.crearDesdeArchivos(archivos);
      await abrirEsculpirApp(id);
    } catch (e) { console.error(e); avisar('No se pudo importar: ' + (e?.message || e), 5000); }
    finally { cargando(false); }
  });
  inp.click();
}
const ayudasBocetos = () => ({
  importarEscultura,
  abrirDialogo, cerrar: cerrarDialogo, avisar, cargando, proyectoVacio, crear3D,
  nuevo: (tipo) => abrirNuevo(tipo),
  fps: (modo, def) => leerAjustes()[modo]?.fps || def,
  abrir: (tipo, id) => abrirSegunTipo(tipo, id),
});
$('#esculpirNuevo').addEventListener('click', () => { abrirBocetos('3d', ayudasBocetos(), 'Esculpir'); emitir('bocetosEsculpir'); });
$('#abrirBocetos').addEventListener('click', () => {
  abrirBocetos(modoInicio, {
    importarEscultura,
    abrirDialogo, cerrar: cerrarDialogo, avisar, cargando, proyectoVacio, crear3D,
    nuevo: (tipo) => abrirNuevo(tipo),
    fps: (modo, def) => leerAjustes()[modo]?.fps || def,
    abrir: (tipo, id) => abrirSegunTipo(tipo, id),
  });
  emitir('bocetos');
});
function cargando(si) { $('#cargando').hidden = !si; }
async function abrirSegunTipo(t, id) {
  if (t === '3d') return abrir3D(id);
  if (t === 'huesos') return abrirMarioneta(id);
  if (t === 'pixel') return abrirPixelApp(id);
  if (t === 'escultura') return abrirEsculpirApp(id);
  return abrirProyecto(id);
}
let moduloEsculpir = null;
async function abrirEsculpirApp(id) {
  cargando(true);
  try {
    if (P) await salirDelEditor();
    moduloEsculpir ||= await import('./escultor.js');
    await moduloEsculpir.abrirEsculpir(id, { avisar, menu, confirmar, pedirTexto, mostrarInicio, cargando, abrir3D });
  } catch (e) { console.error(e); avisar('No se pudo abrir la escultura: ' + (e?.message || e), 5000); mostrarInicio(); }
  finally { cargando(false); }
}
async function abrirPixelApp(id) {
  cargando(true);
  try { if (P) await salirDelEditor(); await abrirPixel(id, { avisar, menu, confirmar, pedirTexto, mostrarInicio, cargando }); }
  catch (e) { console.error(e); avisar('No se pudo abrir el sprite: ' + (e?.message || e), 5000); mostrarInicio(); }
  finally { cargando(false); }
}

function usadasPor(p, extra = []) {
  const s = new Set((p.piezas || []).map((x) => x.imagenId));
  if (p.modelo?.archivoId) s.add(p.modelo.archivoId);
  const agregar = (fotos = []) => fotos.forEach((f) => Object.values(f.celdas).forEach((c) => c && s.add(c)));
  agregar(p.fotogramas);
  for (const fotos of extra) agregar(fotos);
  if (p.plantilla?.imagenId) s.add(p.plantilla.imagenId);
  return s;
}

// ----- diálogos -----
function abrirDialogo(id) {
  $('#fondoDialogo').hidden = false;
  $$('.dialogo').forEach((d) => { d.hidden = d.id !== id; });
}
function cerrarDialogo() {
  $('#fondoDialogo').hidden = true;
  $$('.dialogo').forEach((d) => { d.hidden = true; });
  resolverDialogo?.(null);
  resolverDialogo = null;
}
let resolverDialogo = null;
$$('[data-cerrar]').forEach((b) => b.addEventListener('click', cerrarDialogo));
$('#fondoDialogo').addEventListener('click', (e) => { if (e.target.id === 'fondoDialogo') cerrarDialogo(); });

function menu(titulo, opciones) {
  $('#menuTitulo').textContent = titulo;
  const c = $('#menuOpciones');
  c.innerHTML = '';
  for (const [texto, icono, fn, o = {}] of opciones) {
    const b = document.createElement('button');
    b.innerHTML = `<svg><use href="#i-${icono}"/></svg><span></span>`;
    b.querySelector('span').textContent = texto;
    if (o.peligro) b.className = 'peligro';
    b.disabled = !!o.desactivado;
    b.addEventListener('click', () => { cerrarDialogo(); fn(); });
    c.appendChild(b);
  }
  abrirDialogo('dialogoMenu');
}

function pedirTexto(titulo, valor) {
  $('#textoTitulo').textContent = titulo;
  const inp = $('#textoValor');
  inp.value = valor || '';
  abrirDialogo('dialogoTexto');
  setTimeout(() => { inp.focus(); inp.select(); }, 50);
  return new Promise((ok) => { resolverDialogo = ok; });
}
$('#textoOk').addEventListener('click', () => {
  const v = $('#textoValor').value.trim();
  const r = resolverDialogo; resolverDialogo = null; cerrarDialogo(); r?.(v || null);
});

// ----- reportar un error -----
// Sin servidor: el reporte se abre en la app de correo del usuario (mailto) o se copia al portapapeles.
// Nunca se envía nada por detrás ni se guarda el reporte en ningún sitio.
const CORREO_REPORTES = 'neonplaylg@gmail.com';
async function abrirReporte(modelo) {
  let v = '';
  try { v = await versionApp(); } catch { v = ''; }
  const diag = `Versión ${v || 'web'} · ${navigator.userAgentData?.platform || navigator.platform || 'dispositivo desconocido'} · ${new Date().toLocaleDateString('es-MX')}${modelo ? ' · Modelo: ' + modelo : ''}`;
  $('#repDiag').textContent = 'Se adjunta: ' + diag + '.';
  $('#repCopiaTexto').hidden = true;
  $('#repCategoria').value = 'error';
  $('#repTexto').value = '';
  const armar = () => {
    const cat = $('#repCategoria').value;
    const cuerpo = [
      `Categoría: ${cat}`,
      `Fecha: ${new Date().toLocaleString('es-MX')}`,
      `Versión: ${v || 'web'}`,
      `Dispositivo: ${navigator.userAgentData?.platform || navigator.platform || 'desconocido'}`,
      `Modelo: ${modelo || 'sin modelo cargado'}`,
      '',
      $('#repTexto').value.trim() || '(sin descripción)',
    ].join('\n');
    return { cat, cuerpo };
  };
  $('#repEnviar').onclick = () => {
    if (!$('#repTexto').value.trim()) { avisar('Cuéntame qué pasó antes de enviarlo'); return; }
    const { cat, cuerpo } = armar();
    location.href = `mailto:${CORREO_REPORTES}?subject=${encodeURIComponent(`Reporte Animador 1.17 — ${cat}`)}&body=${encodeURIComponent(cuerpo)}`;
    avisar('Se abre tu app de correo para enviar el reporte');
    cerrarDialogo();
  };
  $('#repCopiar').onclick = async () => {
    try { await navigator.clipboard.writeText(armar().cuerpo); avisar('Reporte copiado: pégalo donde quieras'); }
    catch {
      // Si el sistema no deja copiar solo, el texto queda a la vista para seleccionarlo a mano.
      const pre = $('#repCopiaTexto'); pre.textContent = armar().cuerpo; pre.hidden = false;
      avisar('No se pudo copiar solo: selecciona el texto de abajo y cópialo', 4000);
    }
  };
  abrirDialogo('dialogoReporte');
  setTimeout(() => $('#repTexto').focus(), 50);
}
$('#textoValor').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#textoOk').click(); });

function confirmar(titulo, texto, boton = 'Sí, borrar', estilo = 'peligro') {
  $('#confTitulo').textContent = titulo;
  $('#confTexto').textContent = texto;
  $('#confOk').textContent = boton;
  $('#confOk').className = 'boton ' + estilo;
  abrirDialogo('dialogoConfirmar');
  return new Promise((ok) => { resolverDialogo = ok; });
}
$('#confOk').addEventListener('click', () => { const r = resolverDialogo; resolverDialogo = null; cerrarDialogo(); r?.(true); });

// ----- nuevo proyecto -----
const TAMANOS_PIXEL = [
  { nombre: '16×16', w: 16, h: 16, nota: 'Objetos e iconos' },
  { nombre: '24×24', w: 24, h: 24, nota: 'Personaje pequeño' },
  { nombre: '32×32', w: 32, h: 32, nota: 'Personaje estándar' },
  { nombre: '48×48', w: 48, h: 48, nota: 'Personaje detallado' },
  { nombre: '64×64', w: 64, h: 64, nota: 'Jefe o retrato' },
  { nombre: '128×128', w: 128, h: 128, nota: 'Ilustración pixel' },
  { nombre: '160×144', w: 160, h: 144, nota: 'Pantalla de consola portátil' },
];
let tamanoElegido = TAMANOS[0], tipoElegido = 'cuadros';
$$('#tipoNuevo button').forEach((b) => b.addEventListener('click', () => {
  tipoElegido = b.dataset.tipo;
  $$('#tipoNuevo button').forEach((x) => x.classList.toggle('activo', x === b));
  pintarTamanos();
}));
function pintarTamanos() {
  const c = $('#tamanos');
  c.innerHTML = '';
  const lista = tipoElegido === 'pixel' ? TAMANOS_PIXEL : TAMANOS;
  if (!lista.includes(tamanoElegido)) {
    const aj = leerAjustes();
    tamanoElegido = tipoElegido === 'pixel' ? (lista.find((t) => t.w === aj.pixel.tam) || lista[2]) : (lista.find((t) => `${t.w}x${t.h}` === aj.cuadros.lienzo) || lista[0]);
  }
  lista.forEach((t) => {
    const b = document.createElement('button');
    const k = 20 / Math.max(t.w, t.h);
    b.innerHTML = `<span class="forma"><i style="width:${Math.round(t.w * k)}px;height:${Math.round(t.h * k)}px"></i></span>
      <span><b>${t.nombre}</b><small>${t.w}×${t.h} · ${t.nota}</small></span>`;
    b.classList.toggle('activo', t === tamanoElegido);
    b.addEventListener('click', () => { tamanoElegido = t; $$('#tamanos button').forEach((x) => x.classList.toggle('activo', x === b)); });
    c.appendChild(b);
  });
  $('#nuevoTransparente').closest('label').hidden = tipoElegido === 'pixel' || tipoElegido === '3d';
}

// Proyecto cuadro por cuadro con todo lo necesario (se usa también al pasar una marioneta a cuadros)
function proyectoVacio(o) {
  const capa = { id: nuevoId(), nombre: 'Capa 1', visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
  return {
    id: nuevoId(), nombre: o.nombre || 'Animación', ancho: o.ancho, alto: o.alto, fps: leerAjustes().cuadros.fps, fondo: o.fondo ?? '#ffffff',
    capas: o.capas || [capa], fotogramas: o.fotogramas || [{ id: nuevoId(), celdas: {} }],
    plantilla: { tipo: null, visible: true, opacidad: 0.35, difuminado: 0, x: 0, y: 0, escala: 1, rotacion: 0, espejo: false },
    cebolla: { activa: leerAjustes().cuadros.cebolla, antes: 1, despues: 1, opacidad: 0.3, bucle: false },
    guias: { ...GUIAS_BASE },
    creado: Date.now(), modificado: Date.now(), miniatura: null,
  };
}
function abrirNuevo(tipo = modoInicio) {
  tipoElegido = tipo;
  const nombres = { cuadros: 'Animación', pixel: 'Sprite', huesos: 'Marioneta', '3d': 'Personaje 3D' };
  $('#nuevoTituloDlg').textContent = MODOS[tipo]?.nuevo || 'Nuevo proyecto';
  $('#nuevoNombre').value = (nombres[tipo] || 'Animación') + ' ' + new Date().toLocaleDateString('es', { day: 'numeric', month: 'short' });
  $('#nuevoTransparente').checked = leerAjustes().cuadros.fondoTransparente;
  $$('#tipoNuevo button').forEach((x) => x.classList.toggle('activo', x.dataset.tipo === tipoElegido));
  pintarTamanos();
  abrirDialogo('dialogoNuevo');
}
$('#nuevoProyecto').addEventListener('click', () => abrirNuevo(modoInicio));
$('#crearProyecto').addEventListener('click', async () => {
  const nombre = $('#nuevoNombre').value.trim() || 'Animación';
  const fondo = $('#nuevoTransparente').checked ? null : '#ffffff';
  const aj = leerAjustes();
  if (tipoElegido === 'pixel') {
    const px = proyectoPixel({ nombre, ancho: tamanoElegido.w, alto: tamanoElegido.h, fps: aj.pixel.fps });
    await almacen.guardarProyecto(px, new Map(), new Set());
    cerrarDialogo();
    abrirPixelApp(px.id);
    return;
  }
  if (tipoElegido === '3d') {
    const t = { id: nuevoId(), tipo: '3d', nombre, ancho: tamanoElegido.w, alto: tamanoElegido.h, fps: aj.tresd.fps, fondo,
      duracion: 48, bucle: true, pistas: {}, modelo: null, creado: Date.now(), modificado: Date.now(), miniatura: null };
    await almacen.guardarProyecto(t, new Map(), new Set());
    cerrarDialogo();
    abrir3D(t.id);
    return;
  }
  if (tipoElegido === 'huesos') {
    const m = { id: nuevoId(), tipo: 'huesos', nombre, ancho: tamanoElegido.w, alto: tamanoElegido.h, fps: aj.marioneta.fps, fondo,
      duracion: 24, bucle: true, piezas: [], creado: Date.now(), modificado: Date.now(), miniatura: null };
    await almacen.guardarProyecto(m, new Map(), new Set());
    cerrarDialogo();
    abrirMarioneta(m.id);
    return;
  }
  const p = proyectoVacio({ nombre, ancho: tamanoElegido.w, alto: tamanoElegido.h, fondo });
  await almacen.guardarProyecto(p, new Map(), new Set());
  cerrarDialogo();
  abrirProyecto(p.id);
});

// ======================================================================
// Abrir y guardar
// ======================================================================
async function abrirProyecto(id) {
  $('#cargando').hidden = false;
  try { await abrirProyectoSinEspera(id); } finally { $('#cargando').hidden = true; }
  if (!localStorage.getItem('animador.guiaVista')) mostrarGuia();
  else if (!localStorage.getItem('animador.vistoNovedades29')) mostrarNovedades();
}

async function abrirProyectoSinEspera(id) {
  P = await almacen.leerProyecto(id);
  P.guias = { ...GUIAS_BASE, ...(P.guias || {}) };
  P.capas.forEach((c) => { c.mezcla ||= 'source-over'; c.bloqueoAlfa = !!c.bloqueoAlfa; });
  celdas = await almacen.leerCeldas(id);
  celdasNuevas = new Map();
  bitmaps.forEach((b) => b.close?.()); bitmaps.clear();
  compuestos.clear(); miniaturas.clear();
  pilaDeshacer = []; pilaRehacer = [];
  sucias.clear();
  actual = 0;
  capaActual = P.capas[P.capas.length - 1].id;
  imagenPlantilla = null;
  if (P.plantilla?.tipo === 'imagen' && P.plantilla.imagenId && celdas.get(P.plantilla.imagenId)) {
    imagenPlantilla = await createImageBitmap(celdas.get(P.plantilla.imagenId));
  }
  ocultarPantallas();
  $('#editor').hidden = false;
  actualizarTitulo();
  const esc = $('#escena');
  esc.style.width = P.ancho + 'px';
  esc.style.height = P.alto + 'px';
  esc.style.background = P.fondo || '';
  esc.classList.toggle('transparente', !P.fondo);
  for (const c of [$('#lienzoPlantilla'), $('#lienzoCebolla'), $('#lienzoReproduccion')]) { c.width = P.ancho; c.height = P.alto; }
  antes.width = P.ancho; antes.height = P.alto;
  lienzoTrazo.width = P.ancho; lienzoTrazo.height = P.alto;
  crearLienzosCapas();
  ajustarVista();
  requestAnimationFrame(ajustarVista); // cuando la pantalla ya tiene su tamaño final
  await cargarFotograma();
  pintarTodo();
  pintarGuiasActual();
  pintarHojaGuias();
  actualizarHerramientas();
  generarMiniaturas();
  if (Math.max(P.ancho, P.alto) <= 256) mostrarConsejo('pixel');
}

let temporizadorGuardar = 0;
function programarGuardado(ms = 1500) {
  clearTimeout(temporizadorGuardar);
  temporizadorGuardar = setTimeout(() => { temporizadorGuardar = 0; enCola(guardar); }, ms);
}
// al pasar a segundo plano con un guardado pendiente, se guarda ya
const guardarYa2D = () => { if (temporizadorGuardar) { clearTimeout(temporizadorGuardar); temporizadorGuardar = 0; enCola(guardar); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarYa2D(); });
window.addEventListener('pagehide', guardarYa2D);

async function guardar() {
  if (!P) return;
  clearTimeout(temporizadorGuardar);
  await volcar();
  P.modificado = Date.now();
  const comp = await componer(0);
  const lado = 240, s = Math.min(lado / P.ancho, lado / P.alto);
  const mini = lienzo(Math.round(P.ancho * s), Math.round(P.alto * s));
  const m = mini.getContext('2d');
  if (P.fondo) { m.fillStyle = P.fondo; m.fillRect(0, 0, mini.width, mini.height); }
  m.drawImage(comp, 0, 0, mini.width, mini.height);
  P.miniatura = mini.toDataURL('image/png');
  const pendientes = new Map(celdasNuevas);
  const extra = [...pilaDeshacer, ...pilaRehacer].filter((a) => a.tipo === 'estructura').flatMap((a) => [a.antes.fotogramas, a.despues.fotogramas]);
  await almacen.guardarProyecto(P, pendientes, usadasPor(P, extra));
  for (const k of pendientes.keys()) celdasNuevas.delete(k);
  // las celdas que ya nadie usa salen también de la memoria
  const usadas = usadasPor(P, extra);
  for (const k of [...celdas.keys()]) if (!usadas.has(k)) { celdas.delete(k); bitmaps.get(k)?.close?.(); bitmaps.delete(k); }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && P && !$('#editor').hidden) { if (!trazoInfo) aplicarFlotante(); enCola(guardar); }
});

// ======================================================================
// Fotogramas y capas en memoria
// ======================================================================
function crearLienzosCapas() {
  const cont = $('#capas');
  cont.innerHTML = '';
  lienzos.clear();
  for (const capa of P.capas) {
    const c = lienzo(P.ancho, P.alto);
    c.dataset.capa = capa.id;
    cont.appendChild(c);
    lienzos.set(capa.id, c);
  }
  aplicarEstiloCapas();
}

function aplicarEstiloCapas() {
  for (const capa of P.capas) {
    const c = lienzos.get(capa.id);
    c.style.opacity = capa.opacidad;
    c.style.display = capa.visible ? '' : 'none';
    c.style.mixBlendMode = MEZCLA_CSS[capa.mezcla] || '';
  }
}

const MEZCLAS = [['source-over', 'Normal'], ['multiply', 'Multiplicar'], ['screen', 'Trama'], ['overlay', 'Superponer'],
  ['lighter', 'Añadir'], ['darken', 'Oscurecer'], ['lighten', 'Aclarar']];
const MEZCLA_CSS = { multiply: 'multiply', screen: 'screen', overlay: 'overlay', lighter: 'plus-lighter', darken: 'darken', lighten: 'lighten' };

async function imagenCelda(id) {
  if (bitmaps.has(id)) {
    const b = bitmaps.get(id); bitmaps.delete(id); bitmaps.set(id, b); // al final = usada hace poco
    return b;
  }
  const blob = celdas.get(id);
  if (!blob) return null;
  const b = await createImageBitmap(blob);
  bitmaps.set(id, b);
  while (bitmaps.size > 80) { const [k, v] = bitmaps.entries().next().value; v.close?.(); bitmaps.delete(k); }
  return b;
}

async function cargarFotograma() {
  const f = fotogramaActual();
  const imgs = await Promise.all(P.capas.map((c) => (f.celdas[c.id] ? imagenCelda(f.celdas[c.id]) : null)));
  P.capas.forEach((capa, i) => {
    const ctx = ctxCapa(capa.id);
    ctx.clearRect(0, 0, P.ancho, P.alto);
    if (imgs[i]) ctx.drawImage(imgs[i], 0, 0);
  });
  sucias.clear();
}

// Pasa los cambios del fotograma en pantalla a celdas (PNG). Se llama antes de cambiar de fotograma y al guardar.
async function volcar() {
  if (!sucias.size) return;
  const f = fotogramaActual();
  const lista = [...sucias];
  sucias.clear();
  await Promise.all(lista.map(async (capaId) => {
    const c = lienzos.get(capaId);
    if (!c) return;
    const copia = await createImageBitmap(c);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const id = nuevoId();
    celdas.set(id, blob);
    celdasNuevas.set(id, blob);
    bitmaps.set(id, copia);
    f.celdas[capaId] = id;
  }));
  compuestos.delete(f.id);
}

// Todas las capas visibles de un fotograma en un canvas (sin fondo ni plantilla)
async function componer(i) {
  const f = P.fotogramas[i];
  if (i === actual && sucias.size) return componerVivo();
  if (compuestos.has(f.id)) return compuestos.get(f.id);
  const c = lienzo(P.ancho, P.alto);
  const ctx = c.getContext('2d');
  for (const capa of P.capas) {
    if (!capa.visible || !f.celdas[capa.id]) continue;
    const img = await imagenCelda(f.celdas[capa.id]);
    if (!img) continue;
    ctx.globalAlpha = capa.opacidad;
    ctx.globalCompositeOperation = capa.mezcla || 'source-over';
    ctx.drawImage(img, 0, 0);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  compuestos.set(f.id, c);
  return c;
}

function componerVivo(destino) {
  const c = destino || lienzo(P.ancho, P.alto);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  for (const capa of P.capas) {
    if (!capa.visible) continue;
    ctx.globalAlpha = capa.opacidad;
    ctx.globalCompositeOperation = capa.mezcla || 'source-over';
    ctx.drawImage(lienzos.get(capa.id), 0, 0);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

// ======================================================================
// Pintar pantalla: plantilla, cebolla, tira, capas
// ======================================================================
function pintarTodo() {
  pintarPlantillaActual();
  pintarCebolla();
  pintarTira();
  pintarCapas();
  actualizarBotones();
}

function pintarPlantillaActual() {
  const c = $('#lienzoPlantilla');
  const pl = P.plantilla;
  pintarPlantilla(c.getContext('2d'), P.ancho, P.alto, pl, actual, imagenPlantilla);
  c.style.display = pl.tipo && pl.visible ? '' : 'none';
  c.style.opacity = pl.opacidad;
  c.style.filter = pl.difuminado ? `blur(${pl.difuminado * Math.max(P.ancho, P.alto) / 1000}px)` : '';
  $('.herr[data-hoja="hojaPlantilla"]').classList.toggle('encendida', !!(pl.tipo && pl.visible));
}

let fichaCebolla = 0;
async function pintarCebolla() {
  const ficha = ++fichaCebolla;
  const c = $('#lienzoCebolla');
  const ctx = c.getContext('2d');
  const ce = P.cebolla;
  $('.herr[data-hoja="hojaCebolla"]').classList.toggle('encendida', ce.activa);
  const n = P.fotogramas.length;
  const pedidos = [];
  if (ce.activa && n > 1) {
    for (let k = ce.antes; k >= 1; k--) pedidos.push([actual - k, '#ff2d55', k, ce.antes]);
    for (let k = ce.despues; k >= 1; k--) pedidos.push([actual + k, '#00b86b', k, ce.despues]);
  }
  const listos = [];
  for (const [iRaw, color, k, total] of pedidos) {
    let i = iRaw;
    if (ce.bucle) i = ((i % n) + n) % n;
    if (i < 0 || i >= n || i === actual) continue;
    listos.push([await componer(i), color, k, total]);
    if (ficha !== fichaCebolla) return;
  }
  ctx.clearRect(0, 0, c.width, c.height);
  const tmp = lienzo(P.ancho, P.alto), t = tmp.getContext('2d');
  for (const [img, color, k, total] of listos) {
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, tmp.width, tmp.height);
    t.drawImage(img, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = color;
    t.fillRect(0, 0, tmp.width, tmp.height);
    ctx.globalAlpha = ce.opacidad * (1 - (k - 1) / (total + 0.5));
    ctx.drawImage(tmp, 0, 0);
  }
  ctx.globalAlpha = 1;
}

function pintarMiniatura(fotoId, fuente) {
  let m = miniaturas.get(fotoId);
  const lado = 112, s = Math.min(lado / P.ancho, lado / P.alto);
  if (!m) { m = lienzo(Math.max(1, Math.round(P.ancho * s)), Math.max(1, Math.round(P.alto * s))); miniaturas.set(fotoId, m); }
  const ctx = m.getContext('2d');
  ctx.clearRect(0, 0, m.width, m.height);
  ctx.drawImage(fuente, 0, 0, m.width, m.height);
  return m;
}

async function generarMiniaturas() {
  for (let i = 0; i < P.fotogramas.length; i++) {
    const f = P.fotogramas[i];
    if (miniaturas.has(f.id)) continue;
    pintarMiniatura(f.id, i === actual ? componerVivo() : await componer(i));
    const el = $(`.foto[data-id="${f.id}"]`);
    if (el && !el.querySelector('canvas')) el.prepend(miniaturas.get(f.id));
  }
}

let temporizadorMini = 0;
function refrescarMiniaturaActual() {
  clearTimeout(temporizadorMini);
  temporizadorMini = setTimeout(() => {
    if (!P) return;
    const f = fotogramaActual();
    const m = pintarMiniatura(f.id, componerVivo());
    const el = $(`.foto[data-id="${f.id}"]`);
    if (el && !el.contains(m)) el.prepend(m);
    pintarCapasMinis();
  }, 350);
}

function pintarTira() {
  const tira = $('#tira');
  tira.innerHTML = '';
  P.fotogramas.forEach((f, i) => {
    const b = document.createElement('button');
    b.className = 'foto' + (i === actual ? ' actual' : '') + (P.fondo ? '' : ' transparente');
    b.dataset.id = f.id;
    if (P.fondo) b.style.background = P.fondo;
    if (miniaturas.has(f.id)) b.appendChild(miniaturas.get(f.id));
    const n = document.createElement('span'); n.className = 'n'; n.textContent = (i + 1) + ((P.fotogramas[i].dur || 1) > 1 ? ' ×' + P.fotogramas[i].dur : ''); b.appendChild(n);
    b.addEventListener('click', () => {
      if (b.dataset.largo) { delete b.dataset.largo; return; } // ya lo abrió la pulsación larga
      if (i === actual) menuFotograma(); else irA(i);
    });
    pulsacionLarga(b, () => { irA(i).then(menuFotograma); });
    tira.appendChild(b);
  });
  const mas = document.createElement('button');
  mas.className = 'foto agregar';
  mas.title = 'Fotograma nuevo al final';
  mas.innerHTML = '<svg><use href="#i-mas"/></svg>';
  mas.addEventListener('click', () => cambioEstructura(async () => {
    P.fotogramas.push({ id: nuevoId(), celdas: {} });
    actual = P.fotogramas.length - 1;
    await cargarFotograma();
    pintarTodo();
    vibrar();
  }));
  tira.appendChild(mas);
  if (P) actualizarTitulo();
  tira.querySelector('.actual')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  $('#numFotograma').textContent = `${actual + 1} / ${P.fotogramas.length}`;
  $('#botonFps').textContent = `${P.fps} fps`;
  generarMiniaturas();
}

function irA(i) {
  aplicarFlotante();
  if (P.fotogramas.length >= 2 && !P.cebolla.activa) mostrarConsejo('cebolla');
  return enCola(async () => {
    i = limitar(i, 0, P.fotogramas.length - 1);
    if (i === actual) return;
    await volcar();
    actual = i;
    await cargarFotograma();
    pintarPlantillaActual();
    pintarCebolla();
    $$('.foto').forEach((el, k) => el.classList.toggle('actual', k === actual));
    $('.foto.actual')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    $('#numFotograma').textContent = `${actual + 1} / ${P.fotogramas.length}`;
    pintarCapasMinis();
    actualizarBotones();
    emitir('irFotograma');
  });
}

function actualizarBotones() {
  $('#deshacer').disabled = !pilaDeshacer.length;
  $('#rehacer').disabled = !pilaRehacer.length;
  $('#fotoIzq').disabled = actual === 0;
  $('#fotoDer').disabled = actual === P.fotogramas.length - 1;
}

// ======================================================================
// Deshacer / rehacer
// ======================================================================
function registrar(accion) {
  pilaDeshacer.push(accion);
  if (pilaDeshacer.length > 60) pilaDeshacer.shift();
  pilaRehacer = [];
  actualizarBotones();
}

const estado = () => ({ fotogramas: structuredClone(P.fotogramas), capas: structuredClone(P.capas), actual, capaActual });

// Cambios de estructura (fotogramas o capas): foto del antes y del después
async function cambioEstructura(fn) {
  aplicarFlotante();
  return enCola(async () => {
    await volcar();
    const antesE = estado();
    await fn();
    registrar({ tipo: 'estructura', antes: antesE, despues: estado() });
    programarGuardado();
  });
}

async function aplicarEstado(e) {
  P.fotogramas = structuredClone(e.fotogramas);
  const cambianCapas = JSON.stringify(P.capas.map((c) => c.id)) !== JSON.stringify(e.capas.map((c) => c.id));
  P.capas = structuredClone(e.capas);
  actual = limitar(e.actual, 0, P.fotogramas.length - 1);
  capaActual = e.capaActual;
  compuestos.clear();
  if (cambianCapas) crearLienzosCapas(); else aplicarEstiloCapas();
  await cargarFotograma();
  miniaturas.clear();
  pintarTodo();
}

function deshacer() {
  if (flot) { cancelarFlotante(); return; }
  if (pilaDeshacer.length) vibrar();
  if (anotarDeshacer()) mostrarConsejo('deshacerMucho');
  mover(pilaDeshacer, pilaRehacer, 'antes');
}
function rehacer() { aplicarFlotante(); if (pilaRehacer.length) vibrar(); mover(pilaRehacer, pilaDeshacer, 'despues'); }

function mover(desde, hacia, lado) {
  enCola(async () => {
    const a = desde.pop();
    if (!a) return;
    if (a.tipo === 'estructura') {
      await volcar();
      await aplicarEstado(a[lado]);
    } else {
      const i = P.fotogramas.findIndex((f) => f.id === a.fotogramaId);
      if (i < 0 || !lienzos.has(a.capaId)) { hacia.push(a); actualizarBotones(); return; }
      if (i !== actual) {
        await volcar();
        actual = i;
        await cargarFotograma();
        pintarPlantillaActual(); pintarCebolla(); pintarTira();
      }
      ctxCapa(a.capaId).putImageData(a[lado], a.x, a.y);
      sucias.add(a.capaId);
      refrescarMiniaturaActual();
    }
    hacia.push(a);
    actualizarBotones();
    programarGuardado();
  });
}

$('#deshacer').addEventListener('click', deshacer);
$('#rehacer').addEventListener('click', rehacer);

// ======================================================================
// Vista: zoom y desplazamiento
// ======================================================================
const vista = { x: 0, y: 0, s: 1 };
const zona = $('#zona');
const escena = $('#escena');

function ajustarVista() {
  const r = zona.getBoundingClientRect();
  const margen = 16;
  vista.s = Math.min((r.width - margen * 2) / P.ancho, (r.height - margen * 2) / P.alto);
  vista.x = (r.width - P.ancho * vista.s) / 2;
  vista.y = (r.height - P.alto * vista.s) / 2;
  aplicarVista();
}
function aplicarVista() {
  $('#zoom').textContent = Math.round(vista.s * 100) + '%';
  escena.style.setProperty('--zoom', vista.s);
  escena.style.transform = `translate(${vista.x}px, ${vista.y}px) scale(${vista.s})`;
  // con mucho zoom en lienzos pequeños (pixel art) se ven los píxeles nítidos
  escena.style.imageRendering = vista.s * devicePixelRatio > 3 ? 'pixelated' : '';
}
$('#zoom').addEventListener('click', () => { ajustarVista(); vibrar(); });
addEventListener('resize', () => { if (P && !$('#editor').hidden) ajustarVista(); });

function aLienzo(cx, cy) {
  const r = zona.getBoundingClientRect();
  return { x: (cx - r.left - vista.x) / vista.s, y: (cy - r.top - vista.y) / vista.s };
}

// ======================================================================
// Dibujo: pinceles, dedo, formas, autoformas, selección y simetría
// ======================================================================
const antes = lienzo(1, 1);                 // copia de la capa antes de cada cambio (para deshacer)
const lienzoTrazo = lienzo(1, 1);           // el trazo en curso, con la opacidad del pincel
const punteros = new Map();
// 'dibujo' | 'autoforma' | 'forma' | 'dedo' | 'lazo' | 'flotante' | 'gesto' | 'toque' | 'plantilla' | 'ignorar'
let modo = null;
let trazo = null, trazoInfo = null;
let gesto = null;
let moviendoPlantilla = false;
let temporizadorQuieto = 0;
let cuentaTrazos = 0;
let flot = null;                            // selección flotante que se está moviendo
const MODOS_DIBUJO = ['dibujo', 'autoforma', 'forma', 'dedo', 'lazo'];
const TAM_MAX = 150;

const simetria = () => transformacionesSimetria(P.guias, P.ancho, P.alto);

function pincelActivo() {
  if (herramienta === 'borrador') {
    const b = ajustes.borrador, suave = b.tipo === 'suave';
    return { ...buscarPincel('portaminas'), forma: 'circulo', dureza: suave ? 0.15 : 1, flujo: suave ? 0.35 : 1, espaciado: suave ? 0.06 : 0.1,
      pixel: b.tipo === 'pixel', tamano: b.tamano, opacidad: b.opacidad, estabilizador: 15, presionTamano: b.tipo !== 'pixel' };
  }
  const base = buscarPincel(ajustes.pincel);
  return { ...base, ...(ajustes.porPincel[base.id] || {}) };
}

// lo que mueven las barras de la izquierda según la herramienta
function valoresDeslizadores() {
  if (herramienta === 'borrador') return ajustes.borrador;
  if (herramienta === 'dedo') return ajustes.dedo;
  const b = buscarPincel(ajustes.pincel);
  if (!ajustes.porPincel[b.id]) ajustes.porPincel[b.id] = { tamano: b.tamano, opacidad: b.opacidad, estabilizador: b.estabilizador };
  return ajustes.porPincel[b.id];
}
const esPixel = () => (herramienta === 'borrador' ? ajustes.borrador.tipo === 'pixel' : (herramienta === 'pincel' || herramienta === 'formas') && pincelActivo().pixel);
const tamMax = () => (esPixel() ? 64 : TAM_MAX);

function prepararCapa() {
  if (ocupado) return null;
  const capa = capaPorId(capaActual);
  if (!capa.visible) { avisar('La capa está oculta. Actívala en Capas para dibujar en ella.'); return null; }
  const a = antes.getContext('2d');
  a.clearRect(0, 0, antes.width, antes.height);
  a.drawImage(lienzos.get(capaActual), 0, 0);
  return capa;
}

// Dónde se pinta: en un lienzo aparte (para respetar la opacidad del trazo) o directo en la capa
// (borrador y capas con la transparencia bloqueada).
function destinoTrazo(p, borrar) {
  const capa = capaPorId(capaActual);
  const lz = lienzos.get(capaActual);
  const directo = borrar || !!capa.bloqueoAlfa;
  let ctx;
  if (directo) ctx = lz.getContext('2d');
  else {
    lienzoTrazo.style.opacity = p.opacidad;
    lienzoTrazo.style.mixBlendMode = p.mezcla === 'multiplicar' ? 'multiply' : '';
    lz.after(lienzoTrazo);
    ctx = lienzoTrazo.getContext('2d');
    ctx.clearRect(0, 0, lienzoTrazo.width, lienzoTrazo.height);
  }
  const o = { color: ajustes.color, borrar, escalaVista: vista.s, simetria: simetria(),
    composicion: directo && !borrar ? 'source-atop' : null, alfaSello: directo ? p.opacidad : 1 };
  return { ctx, o, directo };
}

function empezarTrazo(e) {
  if (!prepararCapa()) return;
  const p = pincelActivo();
  const borrar = herramienta === 'borrador';
  const { ctx, o, directo } = destinoTrazo(p, borrar);
  trazo = new Trazo(ctx, p, o);
  trazoInfo = { puntero: e.pointerId, inicio: performance.now(), borrar, directo, capaId: capaActual, p, o, crudos: [] };
  modo = 'dibujo';
  const q = aLienzo(e.clientX, e.clientY);
  trazo.agregar(q.x, q.y, e.pressure, e.pointerType, e.timeStamp);
  trazoInfo.crudos.push(q);
  programarQuieto(e.clientX, e.clientY);
}

function moverTrazo(e) {
  const eventos = e.getCoalescedEvents?.() || [];
  for (const ev of (eventos.length ? eventos : [e])) {
    const q = aLienzo(ev.clientX, ev.clientY);
    trazo.agregar(q.x, q.y, ev.pressure, ev.pointerType, ev.timeStamp);
    trazoInfo.crudos.push(q);
  }
  const an = trazoInfo.ancla;
  if (!an || Math.hypot(e.clientX - an.x, e.clientY - an.y) > 6) programarQuieto(e.clientX, e.clientY);
}

// ----- autoformas: dejar el dedo quieto al final convierte el trazo en línea o elipse -----
function programarQuieto(x, y) {
  clearTimeout(temporizadorQuieto);
  if (!P.guias?.autoformas || !trazoInfo) return;
  trazoInfo.ancla = { x, y };
  temporizadorQuieto = setTimeout(convertirEnForma, 550);
}

function convertirEnForma() {
  if (modo !== 'dibujo' || !trazo || trazo.recorrido * vista.s < 45) return;
  const f = reconocerForma(trazoInfo.crudos);
  if (!f) return;
  trazo.terminar();
  trazo = null;
  trazoInfo.forma = f;
  trazoInfo.base = structuredClone(f);
  trazoInfo.agarre = trazoInfo.crudos[trazoInfo.crudos.length - 1];
  modo = 'autoforma';
  redibujarForma();
  vibrar('media');
  emitir('autoforma');
  avisar(f.tipo === 'linea' ? 'Línea recta · mueve el dedo para ajustarla' : (f.rx === f.ry ? 'Círculo' : 'Elipse') + ' · mueve el dedo para ajustar', 1400);
}

function ajustarAutoforma(e) {
  const q = aLienzo(e.clientX, e.clientY), f = trazoInfo.forma, b = trazoInfo.base;
  if (f.tipo === 'linea') f.b = q;
  else {
    const d0 = Math.max(1, Math.hypot(trazoInfo.agarre.x - b.cx, trazoInfo.agarre.y - b.cy));
    const k = Math.hypot(q.x - b.cx, q.y - b.cy) / d0;
    f.rx = b.rx * k; f.ry = b.ry * k;
  }
  pedirRedibujo();
}

let redibujoPendiente = false;
function pedirRedibujo() {
  if (redibujoPendiente) return;
  redibujoPendiente = true;
  requestAnimationFrame(() => { redibujoPendiente = false; if (trazoInfo?.forma) redibujarForma(); });
}

function limpiarTrazoEnCurso() {
  if (trazoInfo.directo) {
    const lz = lienzos.get(trazoInfo.capaId), c = lz.getContext('2d');
    c.save(); c.globalCompositeOperation = 'copy'; c.drawImage(antes, 0, 0); c.restore();
  } else lienzoTrazo.getContext('2d').clearRect(0, 0, lienzoTrazo.width, lienzoTrazo.height);
}

function redibujarForma() {
  limpiarTrazoEnCurso();
  const f = trazoInfo.forma;
  const ctx = trazoInfo.directo ? lienzos.get(trazoInfo.capaId).getContext('2d') : lienzoTrazo.getContext('2d');
  if (trazoInfo.relleno && f.tipo !== 'linea') {
    const camino = caminoDeForma(f);
    ctx.save();
    if (trazoInfo.directo) { ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = trazoInfo.p.opacidad; }
    ctx.fillStyle = ajustes.color;
    for (const m of trazoInfo.o.simetria) { ctx.save(); ctx.transform(...m); ctx.fill(camino); ctx.restore(); }
    ctx.restore();
    trazoInfo.caja = trazoInfo.o.simetria.length > 1 ? { x0: 0, y0: 0, x1: P.ancho, y1: P.alto } : cajaDeForma(f);
  } else {
    trazoInfo.caja = pintarPuntos(ctx, trazoInfo.p, trazoInfo.o, puntosDeForma(f));
  }
}

function cajaDeForma(f) {
  if (f.tipo === 'rect') return { x0: Math.min(f.x0, f.x1) - 2, y0: Math.min(f.y0, f.y1) - 2, x1: Math.max(f.x0, f.x1) + 2, y1: Math.max(f.y0, f.y1) + 2 };
  const r = Math.max(f.rx, f.ry) + 2;
  return { x0: f.cx - r, y0: f.cy - r, x1: f.cx + r, y1: f.cy + r };
}

// pasa el trazo terminado a la capa y lo apunta en el deshacer
function confirmarTrazo(caja) {
  clearTimeout(temporizadorQuieto);
  const lz = lienzos.get(trazoInfo.capaId);
  if (!trazoInfo.directo) {
    const ctx = lz.getContext('2d');
    ctx.save();
    ctx.globalAlpha = trazoInfo.p.opacidad;
    if (trazoInfo.p.mezcla === 'multiplicar') ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(lienzoTrazo, 0, 0);
    ctx.restore();
    lienzoTrazo.getContext('2d').clearRect(0, 0, lienzoTrazo.width, lienzoTrazo.height);
    lienzoTrazo.remove();
  }
  registrarPixeles(trazoInfo.capaId, caja);
  trazo = null; trazoInfo = null;
  cuentaTrazos++;
  emitir('trazo');
  if (cuentaTrazos === 6 && P.guias.autoformas) mostrarConsejo('autoformas');
  if (cuentaTrazos === 30) mostrarConsejo('coloresBase');
}

function terminarTrazo(e) {
  const q = aLienzo(e.clientX, e.clientY);
  confirmarTrazo(trazo.terminar(q.x, q.y));
}

function cancelarTrazo() {
  clearTimeout(temporizadorQuieto);
  if (!trazoInfo) return;
  if (trazo) trazo.terminar();
  limpiarTrazoEnCurso();
  if (!trazoInfo.directo) lienzoTrazo.remove();
  trazo = null; trazoInfo = null;
}

// ----- herramienta Formas -----
function empezarForma(e) {
  if (!prepararCapa()) return;
  const p = pincelActivo();
  const { o, directo } = destinoTrazo(p, false);
  trazoInfo = { puntero: e.pointerId, inicio: performance.now(), directo, capaId: capaActual, p, o, a: aLienzo(e.clientX, e.clientY), forma: null, relleno: ajustes.formas.relleno };
  modo = 'forma';
}
function moverForma(e) {
  const q = aLienzo(e.clientX, e.clientY);
  trazoInfo.forma = formaDesdeArrastre(ajustes.formas.tipo, trazoInfo.a, q, ajustes.formas.proporcion);
  pedirRedibujo();
}

// ----- dedo (difuminar) -----
function empezarDedo(e) {
  if (!prepararCapa()) return;
  const lz = lienzos.get(capaActual);
  const dif = new Difumino(lz, ajustes.dedo.tamano, ajustes.dedo.opacidad);
  trazoInfo = { puntero: e.pointerId, inicio: performance.now(), capaId: capaActual, dif, directo: true };
  modo = 'dedo';
  const q = aLienzo(e.clientX, e.clientY);
  dif.agregar(q.x, q.y);
}
function moverDedo(e) {
  const eventos = e.getCoalescedEvents?.() || [];
  for (const ev of (eventos.length ? eventos : [e])) { const q = aLienzo(ev.clientX, ev.clientY); trazoInfo.dif.agregar(q.x, q.y); }
}

// ----- selección -----
function pintarGuiasActual(extra) {
  if (P) pintarGuias($('#guias'), P.ancho, P.alto, P.guias, extra);
}

function empezarLazo(e) {
  const q = aLienzo(e.clientX, e.clientY);
  trazoInfo = { puntero: e.pointerId, inicio: performance.now(), tipo: ajustes.seleccion, puntos: [q], a: q, b: q };
  modo = 'lazo';
}
function moverLazo(e) {
  const q = aLienzo(e.clientX, e.clientY);
  if (trazoInfo.tipo === 'rect') { trazoInfo.b = q; pintarGuiasActual({ rect: { x0: trazoInfo.a.x, y0: trazoInfo.a.y, x1: q.x, y1: q.y } }); return; }
  const u = trazoInfo.puntos[trazoInfo.puntos.length - 1];
  if (Math.hypot(q.x - u.x, q.y - u.y) * vista.s > 3) { trazoInfo.puntos.push(q); pintarGuiasActual({ lazo: trazoInfo.puntos }); }
}
function terminarLazo() {
  const t = trazoInfo;
  trazoInfo = null;
  pintarGuiasActual();
  const camino = new Path2D();
  let x0, y0, x1, y1;
  if (t.tipo === 'rect') {
    x0 = Math.min(t.a.x, t.b.x); y0 = Math.min(t.a.y, t.b.y); x1 = Math.max(t.a.x, t.b.x); y1 = Math.max(t.a.y, t.b.y);
    camino.rect(x0, y0, x1 - x0, y1 - y0);
  } else {
    if (t.puntos.length < 3) return;
    x0 = Infinity; y0 = Infinity; x1 = -Infinity; y1 = -Infinity;
    t.puntos.forEach((p, i) => { i ? camino.lineTo(p.x, p.y) : camino.moveTo(p.x, p.y); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    camino.closePath();
  }
  crearFlotante(camino, x0, y0, x1, y1);
}

function crearFlotante(camino, x0, y0, x1, y1) {
  if (!prepararCapa()) return;
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(P.ancho, Math.ceil(x1)); y1 = Math.min(P.alto, Math.ceil(y1));
  const w = x1 - x0, h = y1 - y0;
  if (w < 2 || h < 2) return;
  const lz = lienzos.get(capaActual);
  const tmp = lienzo(w, h), tc = tmp.getContext('2d', { willReadFrequently: true });
  tc.save(); tc.translate(-x0, -y0); tc.clip(camino); tc.drawImage(lz, 0, 0); tc.restore();
  // recortar a lo que de verdad hay dibujado
  const d = tc.getImageData(0, 0, w, h).data;
  let a0 = w, b0 = h, a1 = -1, b1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; }
  if (a1 < 0) { avisar('Ahí no hay nada dibujado en esta capa'); return; }
  const cw = a1 - a0 + 1, ch = b1 - b0 + 1;
  const c = lienzo(cw, ch);
  c.getContext('2d').drawImage(tmp, a0, b0, cw, ch, 0, 0, cw, ch);
  const lc = lz.getContext('2d');
  lc.save(); lc.clip(camino); lc.clearRect(x0, y0, w, h); lc.restore();
  c.className = 'flotante-sel';
  c.style.width = cw + 'px'; c.style.height = ch + 'px';
  lz.after(c);
  flot = { canvas: c, capaId: capaActual, x: x0 + a0 + cw / 2, y: y0 + b0 + ch / 2, w: cw, h: ch, ang: 0, sx: 1, sy: 1 };
  estiloFlotante();
  $('#barraSeleccion').hidden = false;
  vibrar();
  mostrarConsejo('seleccion');
  emitir('seleccion');
}

function estiloFlotante() {
  const f = flot;
  f.canvas.style.transform = `translate(${f.x - f.w / 2}px, ${f.y - f.h / 2}px) rotate(${f.ang}rad) scale(${f.sx}, ${f.sy})`;
}

function estamparFlotante() {
  const f = flot, ctx = ctxCapa(f.capaId);
  ctx.save();
  ctx.translate(f.x, f.y); ctx.rotate(f.ang); ctx.scale(f.sx, f.sy);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(f.canvas, -f.w / 2, -f.h / 2);
  ctx.restore();
}

function cerrarFlotante() {
  flot.canvas.remove();
  flot = null;
  $('#barraSeleccion').hidden = true;
  if (modo === 'flotante') { modo = null; gesto = null; }
}

// Deja la selección donde está. Se llama solo antes de cambiar de fotograma, herramienta, etc.
function aplicarFlotante() {
  if (!flot) return;
  estamparFlotante();
  const capaId = flot.capaId;
  cerrarFlotante();
  registrarPixeles(capaId, { x0: 0, y0: 0, x1: P.ancho, y1: P.alto });
}
function cancelarFlotante() {
  if (!flot) return;
  const c = ctxCapa(flot.capaId);
  c.save(); c.globalCompositeOperation = 'copy'; c.drawImage(antes, 0, 0); c.restore();
  cerrarFlotante();
}
$('#selAplicar').addEventListener('click', () => { aplicarFlotante(); vibrar(); emitir('seleccionAplicada'); });
$('#selCancelar').addEventListener('click', cancelarFlotante);
$('#selVoltearH').addEventListener('click', () => { flot.sx *= -1; estiloFlotante(); });
$('#selVoltearV').addEventListener('click', () => { flot.sy *= -1; estiloFlotante(); });
$('#selDuplicar').addEventListener('click', () => { estamparFlotante(); flot.x += 20 / vista.s; flot.y += 20 / vista.s; estiloFlotante(); avisar('Copia dejada · mueve la selección'); });
$('#selBorrar').addEventListener('click', () => { const id = flot.capaId; cerrarFlotante(); registrarPixeles(id, { x0: 0, y0: 0, x1: P.ancho, y1: P.alto }); });

// Guarda en el deshacer el rectángulo que cambió (antes = copia previa, después = capa actual)
function registrarPixeles(capaId, caja) {
  const x0 = Math.max(0, Math.floor(caja.x0) - 2), y0 = Math.max(0, Math.floor(caja.y0) - 2);
  const x1 = Math.min(P.ancho, Math.ceil(caja.x1) + 2), y1 = Math.min(P.alto, Math.ceil(caja.y1) + 2);
  if (x1 <= x0 || y1 <= y0) return;
  const w = x1 - x0, h = y1 - y0;
  registrar({
    tipo: 'pixeles', fotogramaId: fotogramaActual().id, capaId, x: x0, y: y0,
    antes: antes.getContext('2d').getImageData(x0, y0, w, h),
    despues: ctxCapa(capaId).getImageData(x0, y0, w, h),
  });
  sucias.add(capaId);
  refrescarMiniaturaActual();
  programarGuardado();
}

function tocar(e) {
  const p = aLienzo(e.clientX, e.clientY);
  if (p.x < 0 || p.y < 0 || p.x >= P.ancho || p.y >= P.alto) return;
  if (herramienta === 'gotero') {
    const c = componerVivo();
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(Math.floor(p.x), Math.floor(p.y), 1, 1).data;
    let [r, g, b] = d;
    const a = d[3] / 255;
    if (a === 0 && !P.fondo) { avisar('Ahí no hay color'); return; }
    if (P.fondo && a < 1) {
      const n = parseInt(P.fondo.slice(1), 16);
      r = Math.round(r * a + ((n >> 16) & 255) * (1 - a)); g = Math.round(g * a + ((n >> 8) & 255) * (1 - a)); b = Math.round(b * a + (n & 255) * (1 - a));
    }
    ponerColor('#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join(''));
    vibrar();
    avisar('Color tomado');
    return;
  }
  if (herramienta === 'relleno') {
    const capa = prepararCapa();
    if (!capa) return;
    const ref = ajustes.refRelleno === 'actual' ? lienzos.get(capaActual) : componerVivo();
    const caja = rellenar(ref, ctxCapa(capaActual), p.x, p.y, ajustes.color, {
      tolerancia: ajustes.tolerancia, expandir: ajustes.expandir, cerrarHuecos: ajustes.cerrarHuecos, composicion: capa.bloqueoAlfa ? 'source-atop' : null,
    });
    if (caja) {
      registrarPixeles(capaActual, caja);
      vibrar();
      if (caja.seSalio) mostrarConsejo('seSalio');
      else if (P.capas.length === 1) mostrarConsejo('capaColor');
    }
  }
}

function cancelarActual() {
  if (modo === 'dibujo' || modo === 'autoforma' || modo === 'forma') cancelarTrazo();
  else if (modo === 'dedo') { const c = ctxCapa(trazoInfo.capaId); c.save(); c.globalCompositeOperation = 'copy'; c.drawImage(antes, 0, 0); c.restore(); trazoInfo = null; }
  else if (modo === 'lazo') { trazoInfo = null; pintarGuiasActual(); }
}

// ----- eventos del dedo -----
zona.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.deslizador, .aviso-plantilla, .ayudas, .barra-seleccion, .pildora-zoom')) return;
  if (!P) return;
  zona.setPointerCapture(e.pointerId);
  punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (reproduciendo) { pararReproduccion(); modo = 'ignorar'; return; }
  if (punteros.size === 1) {
    if (moviendoPlantilla) { modo = 'plantilla'; gesto = nuevoGesto(); return; }
    if (flot) { modo = 'flotante'; gesto = nuevoGesto(); return; }
    if (herramienta === 'pincel' || herramienta === 'borrador') empezarTrazo(e);
    else if (herramienta === 'dedo') empezarDedo(e);
    else if (herramienta === 'formas') empezarForma(e);
    else if (herramienta === 'seleccion') empezarLazo(e);
    else { modo = 'toque'; gesto = { x0: e.clientX, y0: e.clientY }; }
    return;
  }
  // segundo (o tercer) dedo: si lo de antes acaba de empezar, era el inicio de un gesto
  if (MODOS_DIBUJO.includes(modo) && trazoInfo) {
    if (performance.now() - trazoInfo.inicio < 350 || (modo === 'dibujo' && trazo && trazo.recorrido * vista.s < 40)) cancelarActual();
    else return;
  }
  if (modo === 'gesto' || modo === 'plantilla' || modo === 'flotante') { gesto.maxDedos = Math.max(gesto.maxDedos, punteros.size); reiniciarGesto(); return; }
  modo = moviendoPlantilla ? 'plantilla' : flot ? 'flotante' : 'gesto';
  gesto = nuevoGesto();
});

function nuevoGesto() {
  const g = { inicio: performance.now(), maxDedos: punteros.size, movido: false };
  Object.assign(g, medirDedos());
  g.vista0 = { ...vista };
  g.pl0 = { ...P.plantilla };
  g.fl0 = flot ? { ...flot } : null;
  return g;
}
function reiniciarGesto() {
  Object.assign(gesto, medirDedos());
  gesto.vista0 = { ...vista };
  gesto.pl0 = { ...P.plantilla };
  gesto.fl0 = flot ? { ...flot } : null;
}
function medirDedos() {
  const ps = [...punteros.values()].slice(0, 2);
  const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length, cy = ps.reduce((s, p) => s + p.y, 0) / ps.length;
  const d = ps.length > 1 ? Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y) : 0;
  const ang = ps.length > 1 ? Math.atan2(ps[1].y - ps[0].y, ps[1].x - ps[0].x) : 0;
  return { cx0: cx, cy0: cy, d0: d, ang0: ang, n0: ps.length };
}

zona.addEventListener('pointermove', (e) => {
  if (!punteros.has(e.pointerId)) return;
  punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (MODOS_DIBUJO.includes(modo)) {
    if (!trazoInfo || e.pointerId !== trazoInfo.puntero) return;
    if (modo === 'dibujo' && trazo) moverTrazo(e);
    else if (modo === 'autoforma') ajustarAutoforma(e);
    else if (modo === 'forma') moverForma(e);
    else if (modo === 'dedo') moverDedo(e);
    else if (modo === 'lazo') moverLazo(e);
    return;
  }
  if (modo === 'toque' && gesto && Math.hypot(e.clientX - gesto.x0, e.clientY - gesto.y0) > 12) gesto.movido = true;
  if (modo !== 'gesto' && modo !== 'plantilla' && modo !== 'flotante') return;
  const m = medirDedos();
  if (m.n0 !== gesto.n0) { reiniciarGesto(); return; }
  const dx = m.cx0 - gesto.cx0, dy = m.cy0 - gesto.cy0;
  const escala = gesto.d0 ? m.d0 / gesto.d0 : 1;
  if (Math.hypot(dx, dy) > 10 || Math.abs(escala - 1) > 0.06) gesto.movido = true;
  if (modo === 'gesto') {
    const s = limitar(gesto.vista0.s * escala, 0.05, 40);
    const r = zona.getBoundingClientRect();
    const px = (gesto.cx0 - r.left - gesto.vista0.x) / gesto.vista0.s, py = (gesto.cy0 - r.top - gesto.vista0.y) / gesto.vista0.s;
    vista.s = s;
    vista.x = m.cx0 - r.left - px * s;
    vista.y = m.cy0 - r.top - py * s;
    aplicarVista();
  } else if (modo === 'flotante' && flot) {
    const f0 = gesto.fl0;
    flot.x = f0.x + dx / vista.s;
    flot.y = f0.y + dy / vista.s;
    if (gesto.n0 > 1) {
      flot.sx = f0.sx * escala; flot.sy = f0.sy * escala;
      flot.ang = f0.ang + (m.ang0 - gesto.ang0);
    }
    estiloFlotante();
  } else {
    const pl = P.plantilla, p0 = gesto.pl0;
    pl.x = p0.x + dx / vista.s;
    pl.y = p0.y + dy / vista.s;
    if (gesto.n0 > 1) {
      pl.escala = limitar(p0.escala * escala, 0.1, 10);
      pl.rotacion = p0.rotacion + ((m.ang0 - gesto.ang0) * 180) / Math.PI;
    }
    pintarPlantillaActual();
  }
});

function soltar(e) {
  if (!punteros.has(e.pointerId)) return;
  punteros.delete(e.pointerId);
  const cancelado = e.type === 'pointercancel';
  if (MODOS_DIBUJO.includes(modo) && trazoInfo) {
    if (e.pointerId !== trazoInfo.puntero) return;
    if (cancelado) cancelarActual();
    else if (modo === 'dibujo' && trazo) terminarTrazo(e);
    else if (modo === 'autoforma') { redibujarForma(); confirmarTrazo(trazoInfo.caja); }
    else if (modo === 'forma') { if (trazoInfo.forma) { redibujarForma(); confirmarTrazo(trazoInfo.caja); } else cancelarTrazo(); }
    else if (modo === 'dedo') { const id = trazoInfo.capaId, caja = trazoInfo.dif.terminar(); trazoInfo = null; registrarPixeles(id, caja); }
    else if (modo === 'lazo') terminarLazo();
    modo = null;
    return;
  }
  if (modo === 'toque' && !gesto?.movido && !cancelado) tocar(e);
  if (punteros.size > 0) { if (gesto && (modo === 'gesto' || modo === 'plantilla' || modo === 'flotante')) reiniciarGesto(); return; }
  if (modo === 'gesto' && gesto && !gesto.movido && performance.now() - gesto.inicio < 350) {
    if (!leerAjustes().gestoDeshacer) { /* gesto desactivado en Ajustes */ }
    else if (gesto.maxDedos === 2) { deshacer(); avisar('Deshacer'); }
    else if (gesto.maxDedos >= 3) { rehacer(); avisar('Rehacer'); }
  }
  if (modo === 'plantilla' && gesto?.movido) programarGuardado();
  modo = null; gesto = null;
}
zona.addEventListener('pointerup', soltar);
zona.addEventListener('pointercancel', soltar);
zona.addEventListener('contextmenu', (e) => e.preventDefault());

// la rueda del ratón (PC) hace zoom
zona.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = zona.getBoundingClientRect();
  const px = (e.clientX - r.left - vista.x) / vista.s, py = (e.clientY - r.top - vista.y) / vista.s;
  vista.s = limitar(vista.s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.05, 40);
  vista.x = e.clientX - r.left - px * vista.s;
  vista.y = e.clientY - r.top - py * vista.s;
  aplicarVista();
}, { passive: false });

// ======================================================================
// Herramientas, deslizadores, color
// ======================================================================
const HOJA_DE = { pincel: 'hojaPincel', borrador: 'hojaBorrador', relleno: 'hojaRelleno', formas: 'hojaFormas', seleccion: 'hojaSeleccion' };
$$('.herr[data-herr]').forEach((b) => b.addEventListener('click', () => {
  const h = b.dataset.herr;
  if (h === herramienta) { if (HOJA_DE[h]) alternarHoja(HOJA_DE[h]); return; }
  if (h !== 'seleccion') aplicarFlotante();
  herramienta = h;
  vibrar();
  actualizarHerramientas();
  emitir('herramienta:' + h);
  if (hojaAbierta && hojaAbierta !== 'hojaColor' && Object.values(HOJA_DE).includes(hojaAbierta)) cerrarHoja();
  const clave = 'animador.visto.' + h;
  if (HOJA_DE[h] && h !== 'pincel' && !localStorage.getItem(clave)) {
    localStorage.setItem(clave, '1');
    avisar('Toca otra vez el botón para ver sus opciones', 2500);
  }
}));

function actualizarHerramientas() {
  $$('.herr[data-herr]').forEach((b) => b.classList.toggle('activa', b.dataset.herr === herramienta));
  $('#muestraColor').style.background = ajustes.color;
  const conDeslizadores = ['pincel', 'borrador', 'dedo', 'formas'].includes(herramienta);
  $('#desTamano').hidden = !conDeslizadores;
  $('#desOpacidad').hidden = !conDeslizadores;
  $('#desOpacidad').title = herramienta === 'dedo' ? 'Fuerza' : 'Opacidad';
  if (conDeslizadores) {
    const o = valoresDeslizadores(), max = tamMax();
    if (o.tamano > max) o.tamano = max;
    pintarDeslizador($('#desTamano'), Math.sqrt((o.tamano - 1) / (max - 1)), esPixel() ? Math.round(o.tamano) + 'px' : Math.round(o.tamano));
    pintarDeslizador($('#desOpacidad'), o.opacidad, Math.round(o.opacidad * 100) + '%');
  }
}

function pintarDeslizador(el, v, texto) {
  el.querySelector('.relleno').style.height = limitar(v, 0, 1) * 100 + '%';
  el.querySelector('.valor').textContent = texto;
}

function deslizador(el, alMover) {
  let activo = false;
  const leer = (e) => {
    const r = el.getBoundingClientRect();
    alMover(limitar(1 - (e.clientY - r.top) / r.height, 0, 1));
  };
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); activo = true; el.setPointerCapture(e.pointerId); leer(e); });
  el.addEventListener('pointermove', (e) => { if (activo) leer(e); });
  const fin = () => { if (!activo) return; activo = false; $('#vistaPincel').hidden = true; guardarAjustes(); };
  el.addEventListener('pointerup', fin);
  el.addEventListener('pointercancel', fin);
}

function mostrarVistaPincel(d, opacidad) {
  const vp = $('#vistaPincel');
  vp.style.width = vp.style.height = d + 'px';
  vp.style.borderRadius = esPixel() ? '2px' : '50%';
  vp.style.background = herramienta === 'borrador' || herramienta === 'dedo' ? 'transparent' : ajustes.color;
  vp.style.opacity = opacidad;
  vp.hidden = false;
}

deslizador($('#desTamano'), (v) => {
  const o = valoresDeslizadores(), max = tamMax();
  o.tamano = esPixel() ? Math.max(1, Math.round(1 + (max - 1) * v * v)) : Math.round((1 + (max - 1) * v * v) * 10) / 10;
  pintarDeslizador($('#desTamano'), v, esPixel() ? o.tamano + 'px' : Math.round(o.tamano));
  mostrarVistaPincel(Math.max(4, o.tamano * vista.s), 1);
});
deslizador($('#desOpacidad'), (v) => {
  const o = valoresDeslizadores();
  o.opacidad = Math.max(0.05, Math.round(v * 100) / 100);
  pintarDeslizador($('#desOpacidad'), v, Math.round(o.opacidad * 100) + '%');
  mostrarVistaPincel(Math.max(30, o.tamano * vista.s), o.opacidad);
});

// ----- hoja de pinceles -----
function pintarHojaPincel() {
  const activo = buscarPincel(ajustes.pincel);
  const propios = pincelesPropios();
  const cat = ajustes.categoriaPincel && (ajustes.categoriaPincel !== 'Míos' || propios.length) ? ajustes.categoriaPincel : activo.categoria;
  const chips = $('#categoriasPincel');
  chips.innerHTML = '';
  for (const c of CATEGORIAS) {
    if (c === 'Míos' && !propios.length) continue;
    const b = document.createElement('button');
    b.textContent = c;
    b.classList.toggle('activo', c === cat);
    b.addEventListener('click', () => { ajustes.categoriaPincel = c; guardarAjustes(); pintarHojaPincel(); });
    chips.appendChild(b);
  }
  const lista = $('#listaPinceles');
  lista.innerHTML = '';
  for (const p of todosLosPinceles().filter((x) => x.categoria === cat)) {
    const t = document.createElement('div');
    t.className = 'tarjeta-pincel' + (p.id === activo.id ? ' activo' : '');
    const cv = lienzo(300, 92);
    t.appendChild(cv);
    const nombre = document.createElement('span'); nombre.textContent = p.nombre; t.appendChild(nombre);
    const ed = document.createElement('button'); ed.className = 'editar'; ed.title = 'Editar'; ed.innerHTML = '<svg><use href="#i-editar"/></svg>'; t.appendChild(ed);
    t.addEventListener('click', (e) => {
      if (e.target.closest('.editar')) { abrirEditorPincel(p); return; }
      ajustes.pincel = p.id; ajustes.categoriaPincel = cat; guardarAjustes();
      if (herramienta !== 'pincel' && herramienta !== 'formas') { herramienta = 'pincel'; }
      vibrar(); pintarHojaPincel(); actualizarHerramientas(); emitir('pincelElegido');
    });
    lista.appendChild(t);
    requestAnimationFrame(() => vistaPrevia(cv, { ...p, ...(ajustes.porPincel[p.id] || {}), tamano: p.tamano }));
  }
  const o = valoresDeslizadores();
  $('#estabilizador').value = o.estabilizador ?? activo.estabilizador;
  $('#valEstab').textContent = $('#estabilizador').value;
}
$('#estabilizador').addEventListener('input', (e) => {
  const b = buscarPincel(ajustes.pincel);
  if (!ajustes.porPincel[b.id]) ajustes.porPincel[b.id] = { tamano: b.tamano, opacidad: b.opacidad };
  ajustes.porPincel[b.id].estabilizador = +e.target.value;
  $('#valEstab').textContent = e.target.value;
  guardarAjustes();
});

// ----- editor de pinceles -----
const CONTROLES = [
  ['tamano', 'Tamaño', 0.5, 150, 0.5], ['opacidad', 'Opacidad', 0.05, 1, 0.01], ['flujo', 'Flujo (tinta por sello)', 0.02, 1, 0.01],
  ['dureza', 'Dureza del borde', 0, 1, 0.01], ['espaciado', 'Espaciado', 0.01, 2, 0.01], ['dispersion', 'Dispersión', 0, 2, 0.01],
  ['jitTamano', 'Variación de tamaño', 0, 1, 0.01], ['jitOpacidad', 'Variación de opacidad', 0, 1, 0.01], ['jitAngulo', 'Variación de giro', 0, 1, 0.01],
  ['angulo', 'Ángulo de la punta', 0, 180, 1], ['redondez', 'Redondez', 0.1, 1, 0.01], ['estabilizador', 'Estabilizador', 0, 100, 1],
  ['velocidad', 'Más fino si vas rápido', 0, 1, 0.01], ['afinar', 'Punta afinada al empezar', 0, 1, 0.01],
];
const INTERRUPTORES = [['seguirTrazo', 'La punta gira con el trazo'], ['presionTamano', 'Presión del lápiz cambia el tamaño'],
  ['presionOpacidad', 'Presión del lápiz cambia la opacidad'], ['pixel', 'Modo pixel (sin suavizado)']];
let edicion = null;

function abrirEditorPincel(base) {
  const propio = base.categoria === 'Míos';
  const p = structuredClone({ ...base, ...(ajustes.porPincel[base.id] || {}) });
  if (!propio) { p.id = 'mio-' + nuevoId(); p.nombre = base.nombre === 'Pincel nuevo' ? base.nombre : 'Mi ' + base.nombre.toLowerCase(); }
  edicion = { p, propio };
  $('#edNombre').value = p.nombre;
  $('#edBorrar').hidden = !propio;
  const formas = $('#edFormas');
  formas.innerHTML = '';
  for (const [f, nombre] of FORMAS) {
    const b = document.createElement('button');
    b.textContent = nombre;
    b.classList.toggle('activo', p.forma === f);
    b.addEventListener('click', () => { p.forma = f; $$('#edFormas button').forEach((x) => x.classList.toggle('activo', x === b)); previaEditor(); });
    formas.appendChild(b);
  }
  const cont = $('#edControles');
  cont.innerHTML = '';
  for (const [k, nombre, min, max, paso] of CONTROLES) {
    const l = document.createElement('label');
    l.className = 'ajuste';
    l.innerHTML = `${nombre} <span></span><input type="range" min="${min}" max="${max}" step="${paso}">`;
    const inp = l.querySelector('input'), val = l.querySelector('span');
    inp.value = p[k];
    const mostrar = () => { val.textContent = max <= 2 && k !== 'tamano' ? Math.round(p[k] * 100) + '%' : p[k]; };
    mostrar();
    inp.addEventListener('input', () => { p[k] = +inp.value; mostrar(); previaEditor(); });
    cont.appendChild(l);
  }
  for (const [k, nombre] of [...INTERRUPTORES, ['mezcla', 'Mezcla multiplicar (como acuarela o marcador)']]) {
    const l = document.createElement('label');
    l.className = 'interruptor';
    l.innerHTML = `<input type="checkbox"> ${nombre}`;
    const inp = l.querySelector('input');
    inp.checked = k === 'mezcla' ? p.mezcla === 'multiplicar' : !!p[k];
    inp.addEventListener('change', () => { if (k === 'mezcla') p.mezcla = inp.checked ? 'multiplicar' : 'normal'; else p[k] = inp.checked; previaEditor(); });
    cont.appendChild(l);
  }
  alternarHoja('hojaEditorPincel');
  previaEditor();
}

function previaEditor() {
  const cv = $('#previaEditor');
  const p = edicion.p;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  const pts = [];
  for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push({ x: 40 + t * 560, y: 75 + Math.sin(t * Math.PI * 2) * 38, presion: 0.25 + 0.75 * Math.sin(t * Math.PI), tipo: 'pen' }); }
  const tmp = lienzo(cv.width, cv.height);
  pintarPuntos(tmp.getContext('2d'), { ...p, tamano: Math.min(p.tamano, 60) }, { color: '#f2f2f5', escalaVista: 1 }, pts);
  ctx.globalAlpha = p.opacidad;
  ctx.drawImage(tmp, 0, 0);
  ctx.globalAlpha = 1;
}

$('#edNombre').addEventListener('input', (e) => { edicion.p.nombre = e.target.value.slice(0, 30); });
$('#edGuardar').addEventListener('click', () => {
  const p = { ...edicion.p, nombre: edicion.p.nombre.trim() || 'Mi pincel' };
  delete p.categoria;
  const lista = pincelesPropios().map((x) => { const y = { ...x }; delete y.categoria; return y; });
  const i = lista.findIndex((x) => x.id === p.id);
  if (i >= 0) lista[i] = p; else lista.push(p);
  guardarPropios(lista);
  delete ajustes.porPincel[p.id];
  ajustes.pincel = p.id; ajustes.categoriaPincel = 'Míos';
  guardarAjustes();
  if (herramienta !== 'formas') herramienta = 'pincel';
  actualizarHerramientas();
  avisar(`Pincel "${p.nombre}" guardado en Míos`);
  alternarHoja('hojaPincel');
});
$('#edBorrar').addEventListener('click', async () => {
  const p = edicion.p;
  if (!(await confirmar('¿Borrar el pincel?', `"${p.nombre}" se borrará de tus pinceles.`))) return;
  guardarPropios(pincelesPropios().filter((x) => x.id !== p.id).map((x) => { const y = { ...x }; delete y.categoria; return y; }));
  if (ajustes.pincel === p.id) ajustes.pincel = 'tinta';
  ajustes.categoriaPincel = null;
  guardarAjustes(); actualizarHerramientas();
  alternarHoja('hojaPincel');
});
$('#edExportar').addEventListener('click', async () => {
  const p = edicion.p;
  const nombre = (p.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'pincel') + '.pincel.json';
  try {
    const g = await guardarArchivo(exportarPinceles([p]), nombre);
    avisar(g.donde ? `Guardado en ${g.donde}: ${nombre}` : 'Pincel listo para compartir', 3500);
    if (puedeCompartir()) await compartir(g).catch(() => {});
  } catch (e) { avisar('No se pudo exportar: ' + (e?.message || e)); }
});
$('#pincelNuevo').addEventListener('click', () => abrirEditorPincel({ ...buscarPincel('pincel-redondo'), nombre: 'Pincel nuevo' }));
$('#pincelImportar').addEventListener('click', () => $('#pincelArchivo').click());
$('#pincelArchivo').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  try {
    const nuevos = importarPinceles(await archivo.text());
    const lista = pincelesPropios().map((x) => { const y = { ...x }; delete y.categoria; return y; });
    guardarPropios([...lista, ...nuevos]);
    ajustes.categoriaPincel = 'Míos'; guardarAjustes();
    pintarHojaPincel();
    avisar(nuevos.length === 1 ? `Pincel "${nuevos[0].nombre}" importado` : `${nuevos.length} pinceles importados`);
  } catch (err) {
    avisar('Ese archivo no es un pincel válido: ' + (err?.message || err), 3500);
  }
});

// ----- borrador, formas, selección -----
$$('#tiposBorrador button').forEach((b) => b.addEventListener('click', () => { ajustes.borrador.tipo = b.dataset.tipo; guardarAjustes(); pintarHojasHerramientas(); actualizarHerramientas(); }));
$$('#tiposForma button').forEach((b) => b.addEventListener('click', () => { ajustes.formas.tipo = b.dataset.forma; guardarAjustes(); pintarHojasHerramientas(); }));
$('#formaRelleno').addEventListener('change', (e) => { ajustes.formas.relleno = e.target.checked; guardarAjustes(); });
$('#formaProporcion').addEventListener('change', (e) => { ajustes.formas.proporcion = e.target.checked; guardarAjustes(); });
$$('#tiposSeleccion button').forEach((b) => b.addEventListener('click', () => { ajustes.seleccion = b.dataset.sel; guardarAjustes(); pintarHojasHerramientas(); }));
$('#selTodo').addEventListener('click', () => {
  aplicarFlotante();
  cerrarHoja();
  const c = new Path2D(); c.rect(0, 0, P.ancho, P.alto);
  crearFlotante(c, 0, 0, P.ancho, P.alto);
});
function pintarHojasHerramientas() {
  $$('#tiposBorrador button').forEach((b) => b.classList.toggle('activo', b.dataset.tipo === ajustes.borrador.tipo));
  $$('#tiposForma button').forEach((b) => b.classList.toggle('activo', b.dataset.forma === ajustes.formas.tipo));
  $('#formaRelleno').checked = ajustes.formas.relleno;
  $('#formaProporcion').checked = ajustes.formas.proporcion;
  $$('#tiposSeleccion button').forEach((b) => b.classList.toggle('activo', b.dataset.sel === ajustes.seleccion));
}

function pintarHojaRelleno() {
  $('#tolerancia').value = ajustes.tolerancia; $('#valTolerancia').textContent = ajustes.tolerancia;
  $('#cerrarHuecos').value = ajustes.cerrarHuecos; $('#valHuecos').textContent = ajustes.cerrarHuecos ? ajustes.cerrarHuecos + ' px' : 'No';
  $('#expandir').value = ajustes.expandir; $('#valExpandir').textContent = ajustes.expandir + ' px';
  $$('#refRelleno button').forEach((b) => b.classList.toggle('activo', b.dataset.ref === ajustes.refRelleno));
}
$('#tolerancia').addEventListener('input', (e) => { ajustes.tolerancia = +e.target.value; pintarHojaRelleno(); guardarAjustes(); });
$('#cerrarHuecos').addEventListener('input', (e) => { ajustes.cerrarHuecos = +e.target.value; pintarHojaRelleno(); guardarAjustes(); });
$('#expandir').addEventListener('input', (e) => { ajustes.expandir = +e.target.value; pintarHojaRelleno(); guardarAjustes(); });
$$('#refRelleno button').forEach((b) => b.addEventListener('click', () => { ajustes.refRelleno = b.dataset.ref; pintarHojaRelleno(); guardarAjustes(); }));

// ----- guías -----
const CUADRICULAS = [0, 4, 8, 12, 16, 32, 64, 128];
function pintarHojaGuias() {
  const g = P.guias;
  $$('#tiposSimetria button').forEach((b) => b.classList.toggle('activo', b.dataset.sim === (g.simetria || 'ninguna')));
  $('#filaRadial').hidden = $('#filaRadialEspejo').hidden = g.simetria !== 'radial';
  $('#radial').value = g.radial; $('#valRadial').textContent = g.radial;
  $('#radialEspejo').checked = !!g.radialEspejo;
  const ic = Math.max(0, CUADRICULAS.indexOf(g.cuadricula));
  $('#cuadricula').value = ic; $('#valCuadricula').textContent = g.cuadricula ? `${g.cuadricula} cuadros` : 'No';
  $('#autoformas').checked = !!g.autoformas;
  $('.herr[data-hoja="hojaGuias"]').classList.toggle('encendida', (g.simetria && g.simetria !== 'ninguna') || g.cuadricula > 0);
}
const cambioGuias = (fn) => (e) => { fn(e.target); pintarHojaGuias(); pintarGuiasActual(); programarGuardado(); };
$$('#tiposSimetria button').forEach((b) => b.addEventListener('click', cambioGuias(() => { P.guias.simetria = b.dataset.sim; vibrar(); emitir('simetria'); })));
$('#radial').addEventListener('input', cambioGuias((t) => { P.guias.radial = +t.value; }));
$('#radialEspejo').addEventListener('change', cambioGuias((t) => { P.guias.radialEspejo = t.checked; }));
$('#cuadricula').addEventListener('input', cambioGuias((t) => { P.guias.cuadricula = CUADRICULAS[+t.value]; }));
$('#autoformas').addEventListener('change', cambioGuias((t) => { P.guias.autoformas = t.checked; }));

// ----- color -----
const selector = new SelectorColor($('#selectorColor'), (c) => ponerColor(c));
function ponerColor(c) {
  ajustes.color = c;
  $('#muestraColor').style.background = c;
  guardarAjustes();
  if (hojaAbierta === 'hojaAsistente') pintarSugeridos();
}
$('#botonColor').addEventListener('click', () => { selector.poner(ajustes.color); alternarHoja('hojaColor'); });

// ======================================================================
// Asistente: colores base automáticos, colores sugeridos y consejos
// ======================================================================
function mostrarConsejo(id) {
  const texto = consejo(id);
  if (texto) setTimeout(() => avisar('💡 ' + texto, 6500, 'consejo'), 400);
}

function pintarSugeridos() {
  const cont = $('#sugeridosAsistente');
  cont.innerHTML = '';
  for (const [nombre, colores] of armonias(ajustes.color)) {
    const fila = document.createElement('div');
    fila.className = 'armonia';
    fila.innerHTML = `<span>${nombre}</span>`;
    for (const c of colores) {
      const b = document.createElement('button');
      b.className = 'color-boton'; b.style.background = c;
      b.addEventListener('click', () => { ponerColor(c); vibrar(); avisar('Color elegido'); });
      fila.appendChild(b);
    }
    cont.appendChild(fila);
  }
}

function pintarHojaAsistente() {
  $$('#modoBase button').forEach((b) => b.classList.toggle('activo', b.dataset.modo === ajustes.modoBase));
  pintarSugeridos();
  $('#listaConsejos').innerHTML = Object.values(CONSEJOS).map((t) => `<p>${t}</p>`).join('');
  $('#consejosActivos').checked = localStorage.getItem('animador.consejos') !== 'no';
  $('#vibracionActiva').checked = localStorage.getItem('animador.vibrar') !== 'no';
}
$$('#modoBase button').forEach((b) => b.addEventListener('click', () => { ajustes.modoBase = b.dataset.modo; guardarAjustes(); pintarHojaAsistente(); }));
$('#consejosActivos').addEventListener('change', (e) => localStorage.setItem('animador.consejos', e.target.checked ? 'si' : 'no'));
$('#vibracionActiva').addEventListener('change', (e) => localStorage.setItem('animador.vibrar', e.target.checked ? 'si' : 'no'));

$('#hacerBase').addEventListener('click', () => {
  aplicarFlotante();
  const boton = $('#hacerBase');
  boton.disabled = true;
  let resultado = 0;
  cambioEstructura(async () => {
    const { lienzo: base, zonas } = coloresBase(componerVivo(), {
      cerrarHuecos: Math.max(2, ajustes.cerrarHuecos), expandir: Math.max(1, ajustes.expandir),
      paleta: ajustes.modoBase === 'uno' ? [ajustes.color] : PASTEL,
    });
    resultado = zonas;
    if (!zonas) return;
    const i = P.capas.findIndex((c) => c.id === capaActual);
    const capa = { id: nuevoId(), nombre: 'Color base', visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
    P.capas.splice(i, 0, capa);
    crearLienzosCapas();
    await cargarFotograma();
    lienzos.get(capa.id).getContext('2d').drawImage(base, 0, 0);
    sucias.add(capa.id);
    await volcar();
    compuestos.clear(); miniaturas.clear();
    pintarTodo();
  }).then(() => {
    boton.disabled = false;
    if (resultado) { cerrarHoja(); avisar(`Listo: ${resultado} zonas en la capa "Color base". Cambia cada color con el bote.`, 4000); vibrar('media'); }
    else avisar('No encontré zonas cerradas. Dibuja líneas que encierren las partes a colorear (o sube "Cerrar huecos" en el bote).', 4500);
  }, () => { boton.disabled = false; });
});

// ======================================================================
// Hojas (paneles)
// ======================================================================
let hojaAbierta = null;
function alternarHoja(id) {
  if (hojaAbierta === id) { cerrarHoja(); return; }
  cerrarHoja();
  hojaAbierta = id;
  if (id === 'hojaPincel') pintarHojaPincel();
  if (['hojaBorrador', 'hojaFormas', 'hojaSeleccion'].includes(id)) pintarHojasHerramientas();
  if (id === 'hojaGuias') pintarHojaGuias();
  if (id === 'hojaAsistente') pintarHojaAsistente();
  if (id === 'hojaRelleno') pintarHojaRelleno();
  if (id === 'hojaCapas') pintarCapas();
  if (id === 'hojaPlantilla') pintarHojaPlantilla();
  if (id === 'hojaCebolla') pintarHojaCebolla();
  if (id === 'hojaFps') { $('#fps').value = P.fps; $('#valFps').textContent = P.fps; }
  if (id === 'hojaExportar') pintarHojaExportar();
  $('#' + id).hidden = false;
  $$('.herr.panel').forEach((b) => b.classList.toggle('abierta', b.dataset.hoja === id));
  emitir('hoja:' + id);
}
function cerrarHoja() {
  if (!hojaAbierta) return;
  if (hojaAbierta === 'hojaColor') selector.recordar(ajustes.color);
  $('#' + hojaAbierta).hidden = true;
  hojaAbierta = null;
  emitir('cerrarHoja');
  $$('.herr.panel').forEach((b) => b.classList.remove('abierta'));
}
$$('.hoja .cerrar').forEach((b) => b.addEventListener('click', cerrarHoja));
$$('.herr.panel').forEach((b) => b.addEventListener('click', () => alternarHoja(b.dataset.hoja)));
$('#botonFps').addEventListener('click', () => alternarHoja('hojaFps'));
$('#exportar').addEventListener('click', () => alternarHoja('hojaExportar'));
$('#fps').addEventListener('input', (e) => { P.fps = +e.target.value; $('#valFps').textContent = P.fps; $('#botonFps').textContent = `${P.fps} fps`; actualizarTitulo(); programarGuardado(); });

// ======================================================================
// Capas
// ======================================================================
function pintarCapas() {
  if (!P) return;
  const lista = $('#listaCapas');
  lista.innerHTML = '';
  [...P.capas].reverse().forEach((capa) => {
    const fila = document.createElement('div');
    fila.className = 'capa-fila' + (capa.id === capaActual ? ' actual' : '') + (capa.visible ? '' : ' oculta');
    fila.dataset.capa = capa.id;
    fila.innerHTML = `<button class="icono ojo"><svg><use href="#i-${capa.visible ? 'ojo' : 'ojo-no'}"/></svg></button>
      <div class="mini"></div><span class="nombre"></span><span class="op">${Math.round(capa.opacidad * 100)}%</span>`;
    fila.querySelector('.nombre').textContent = capa.nombre;
    fila.querySelector('.ojo').addEventListener('click', (e) => {
      e.stopPropagation();
      capa.visible = !capa.visible;
      aplicarEstiloCapas(); compuestos.clear(); miniaturas.clear();
      pintarCapas(); pintarTira(); pintarCebolla(); programarGuardado();
    });
    fila.addEventListener('click', () => { if (capa.id !== capaActual) aplicarFlotante(); capaActual = capa.id; pintarCapas(); });
    lista.appendChild(fila);
  });
  const c = capaPorId(capaActual);
  $('#opacidadCapa').value = Math.round(c.opacidad * 100);
  $('#valOpCapa').textContent = Math.round(c.opacidad * 100) + '%';
  $('#capaBorrar').disabled = P.capas.length < 2;
  $('#capaFusionar').disabled = P.capas.findIndex((x) => x.id === capaActual) === 0;
  const chips = $('#mezclasCapa');
  chips.innerHTML = '';
  for (const [op, nombre] of MEZCLAS) {
    const b = document.createElement('button');
    b.textContent = nombre;
    b.classList.toggle('activo', (c.mezcla || 'source-over') === op);
    b.addEventListener('click', () => { c.mezcla = op; aplicarEstiloCapas(); compuestos.clear(); miniaturas.clear(); pintarCapas(); pintarTira(); pintarCebolla(); programarGuardado(); });
    chips.appendChild(b);
  }
  $('#bloqueoAlfa').checked = !!c.bloqueoAlfa;
  pintarCapasMinis();
}

function pintarCapasMinis() {
  if (hojaAbierta !== 'hojaCapas') return;
  $$('.capa-fila').forEach((fila) => {
    const src = lienzos.get(fila.dataset.capa);
    const caja = fila.querySelector('.mini');
    let m = caja.querySelector('canvas');
    if (!m) { m = lienzo(88, 88); caja.appendChild(m); }
    const ctx = m.getContext('2d'), s = Math.min(88 / P.ancho, 88 / P.alto);
    ctx.clearRect(0, 0, 88, 88);
    ctx.drawImage(src, (88 - P.ancho * s) / 2, (88 - P.alto * s) / 2, P.ancho * s, P.alto * s);
  });
}

$('#opacidadCapa').addEventListener('input', (e) => {
  const c = capaPorId(capaActual);
  c.opacidad = +e.target.value / 100;
  $('#valOpCapa').textContent = e.target.value + '%';
  $(`.capa-fila[data-capa="${c.id}"] .op`).textContent = e.target.value + '%';
  aplicarEstiloCapas();
});
$('#opacidadCapa').addEventListener('change', () => { compuestos.clear(); miniaturas.clear(); pintarTira(); pintarCebolla(); programarGuardado(); });

$('#capaNueva').addEventListener('click', () => {
  if (P.capas.length >= 10) { avisar('Máximo 10 capas'); return; }
  cambioEstructura(() => {
    const i = P.capas.findIndex((c) => c.id === capaActual);
    const capa = { id: nuevoId(), nombre: 'Capa ' + (P.capas.length + 1), visible: true, opacidad: 1 };
    P.capas.splice(i + 1, 0, capa);
    capaActual = capa.id;
    crearLienzosCapas();
    return cargarFotograma().then(pintarCapas);
  });
});
function moverCapa(d) {
  const i = P.capas.findIndex((c) => c.id === capaActual), j = i + d;
  if (j < 0 || j >= P.capas.length) return;
  cambioEstructura(async () => {
    [P.capas[i], P.capas[j]] = [P.capas[j], P.capas[i]];
    crearLienzosCapas();
    compuestos.clear(); miniaturas.clear();
    await cargarFotograma();
    pintarCapas(); pintarTira(); pintarCebolla();
  });
}
$('#capaSubir').addEventListener('click', () => moverCapa(1));
$('#capaBajar').addEventListener('click', () => moverCapa(-1));
$('#capaRenombrar').addEventListener('click', async () => {
  const c = capaPorId(capaActual);
  const n = await pedirTexto('Nombre de la capa', c.nombre);
  if (n) { c.nombre = n; pintarCapas(); programarGuardado(); }
});
$('#capaBorrar').addEventListener('click', async () => {
  if (P.capas.length < 2) return;
  const c = capaPorId(capaActual);
  if (!(await confirmar('¿Borrar la capa?', `Se borra "${c.nombre}" en todos los fotogramas. Puedes deshacerlo.`))) return;
  cambioEstructura(async () => {
    const i = P.capas.findIndex((x) => x.id === c.id);
    P.capas.splice(i, 1);
    P.fotogramas.forEach((f) => { delete f.celdas[c.id]; });
    capaActual = P.capas[Math.max(0, i - 1)].id;
    crearLienzosCapas();
    compuestos.clear(); miniaturas.clear();
    await cargarFotograma();
    pintarCapas(); pintarTira(); pintarCebolla();
  });
});
$('#bloqueoAlfa').addEventListener('change', (e) => {
  capaPorId(capaActual).bloqueoAlfa = e.target.checked;
  avisar(e.target.checked ? 'Transparencia bloqueada: solo pintas encima de lo que ya hay en esta capa' : 'Transparencia desbloqueada', 2600);
  programarGuardado();
});
$('#capaDuplicar').addEventListener('click', () => {
  if (P.capas.length >= 10) { avisar('Máximo 10 capas'); return; }
  cambioEstructura(async () => {
    const i = P.capas.findIndex((c) => c.id === capaActual), orig = P.capas[i];
    const capa = { ...orig, id: nuevoId(), nombre: orig.nombre + ' copia' };
    P.capas.splice(i + 1, 0, capa);
    P.fotogramas.forEach((f) => { if (f.celdas[orig.id]) f.celdas[capa.id] = f.celdas[orig.id]; }); // las celdas no cambian nunca: basta su id
    capaActual = capa.id;
    crearLienzosCapas();
    compuestos.clear(); miniaturas.clear();
    await cargarFotograma();
    pintarCapas(); pintarTira(); pintarCebolla();
  });
});
$('#capaFusionar').addEventListener('click', async () => {
  const i = P.capas.findIndex((c) => c.id === capaActual);
  if (i < 1) return;
  const arriba = P.capas[i], abajo = P.capas[i - 1];
  if (!(await confirmar('¿Fusionar con la capa de abajo?', `"${arriba.nombre}" se junta con "${abajo.nombre}" en todos los fotogramas. Puedes deshacerlo.`, 'Fusionar'))) return;
  $('#cargando').hidden = false;
  cambioEstructura(async () => {
    for (const f of P.fotogramas) {
      if (!f.celdas[arriba.id]) continue;
      const c = lienzo(P.ancho, P.alto), x = c.getContext('2d');
      if (f.celdas[abajo.id]) x.drawImage(await imagenCelda(f.celdas[abajo.id]), 0, 0);
      x.globalAlpha = arriba.opacidad;
      x.globalCompositeOperation = arriba.mezcla || 'source-over';
      x.drawImage(await imagenCelda(f.celdas[arriba.id]), 0, 0);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const id = nuevoId();
      celdas.set(id, blob); celdasNuevas.set(id, blob);
      f.celdas[abajo.id] = id;
      delete f.celdas[arriba.id];
    }
    P.capas.splice(i, 1);
    capaActual = abajo.id;
    crearLienzosCapas();
    compuestos.clear(); miniaturas.clear();
    await cargarFotograma();
    pintarCapas(); pintarTira(); pintarCebolla();
  }).finally(() => { $('#cargando').hidden = true; });
});
$('#capaLimpiar').addEventListener('click', () => {
  aplicarFlotante();
  const ctx = ctxCapa(capaActual);
  const a = antes.getContext('2d');
  a.clearRect(0, 0, P.ancho, P.alto);
  a.drawImage(lienzos.get(capaActual), 0, 0);
  ctx.clearRect(0, 0, P.ancho, P.alto);
  registrarPixeles(capaActual, { x0: 0, y0: 0, x1: P.ancho, y1: P.alto });
  avisar('Capa limpia en este fotograma');
});

// ======================================================================
// Fotogramas
// ======================================================================
$('#fotoNuevo').addEventListener('click', () => cambioEstructura(async () => {
  P.fotogramas.splice(actual + 1, 0, { id: nuevoId(), celdas: {} });
  actual++;
  await cargarFotograma();
  pintarTodo();
}));
$('#fotoDuplicar').addEventListener('click', () => cambioEstructura(async () => {
  const f = fotogramaActual();
  const copia = { id: nuevoId(), celdas: { ...f.celdas } };
  P.fotogramas.splice(actual + 1, 0, copia);
  if (miniaturas.has(f.id)) pintarMiniatura(copia.id, miniaturas.get(f.id));
  actual++;
  await cargarFotograma();
  pintarTodo();
}));
$('#fotoBorrar').addEventListener('click', () => {
  cambioEstructura(async () => {
    if (P.fotogramas.length === 1) {
      P.fotogramas[0] = { id: nuevoId(), celdas: {} };
    } else {
      P.fotogramas.splice(actual, 1);
      actual = Math.min(actual, P.fotogramas.length - 1);
    }
    await cargarFotograma();
    pintarTodo();
  }).then(() => avisar('Fotograma borrado · puedes deshacer'));
});
function moverFotograma(d) {
  const j = actual + d;
  if (j < 0 || j >= P.fotogramas.length) return;
  cambioEstructura(async () => {
    [P.fotogramas[actual], P.fotogramas[j]] = [P.fotogramas[j], P.fotogramas[actual]];
    actual = j;
    pintarTodo();
  });
}
$('#fotoIzq').addEventListener('click', () => moverFotograma(-1));
$('#fotoDer').addEventListener('click', () => moverFotograma(1));

// ======================================================================
// Reproducción
// ======================================================================
let reproduciendo = false, temporizadorRep = 0;
async function reproducir() {
  if (reproduciendo) { pararReproduccion(); return; }
  aplicarFlotante();
  cerrarHoja();
  await enCola(volcar);
  const cuadros = [];
  for (let i = 0; i < P.fotogramas.length; i++) cuadros.push(await componer(i));
  reproduciendo = true;
  const c = $('#lienzoReproduccion'), ctx = c.getContext('2d');
  c.hidden = false;
  escena.classList.add('reproduciendo');
  $('#reproducir use').setAttribute('href', '#i-pausa');
  emitir('reproducir');
  $('#reproducir').classList.add('activo');
  let i = actual;
  const paso = () => {
    if (!reproduciendo) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(cuadros[i], 0, 0);
    $('#numFotograma').textContent = `${i + 1} / ${cuadros.length}`;
    i = (i + 1) % cuadros.length;
    const dur = P.fotogramas[(i - 1 + cuadros.length) % cuadros.length]?.dur || 1; // duración (exposición) del fotograma mostrado
    temporizadorRep = setTimeout(paso, (dur * 1000) / P.fps);
  };
  paso();
}
function pararReproduccion() {
  reproduciendo = false;
  clearTimeout(temporizadorRep);
  $('#lienzoReproduccion').hidden = true;
  escena.classList.remove('reproduciendo');
  $('#reproducir use').setAttribute('href', '#i-play');
  $('#reproducir').classList.remove('activo');
  $('#numFotograma').textContent = `${actual + 1} / ${P.fotogramas.length}`;
}
$('#reproducir').addEventListener('click', reproducir);

// ======================================================================
// Plantillas
// ======================================================================
function miniPlantilla(def) {
  const c = lienzo(160, 160);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 160, 160);
  pintarPlantilla(ctx, 160, 160, { tipo: 'integrada', clave: def.clave, escala: 1 }, def.fotogramas ? Math.floor(def.fotogramas / 4) : 0);
  return c;
}

let rejillaHecha = false;
function pintarHojaPlantilla() {
  const pl = P.plantilla;
  if (!rejillaHecha) {
    rejillaHecha = true;
    const cont = $('#gruposPlantillas');
    const grupos = {};
    PLANTILLAS.forEach((d) => { (grupos[d.grupo] ||= []).push(d); });
    for (const [g, defs] of Object.entries(grupos)) {
      const sec = document.createElement('div');
      sec.className = 'grupo-pl';
      sec.innerHTML = `<h3>${g}</h3><div class="rejilla-pl"></div>`;
      for (const d of defs) {
        const b = document.createElement('button');
        b.className = 'pl';
        b.dataset.clave = d.clave;
        b.appendChild(miniPlantilla(d));
        const s = document.createElement('span');
        s.textContent = d.nombre + (d.fotogramas ? ` · ${d.fotogramas} fot.` : '');
        b.appendChild(s);
        b.addEventListener('click', () => elegirPlantilla(d.clave));
        sec.querySelector('.rejilla-pl').appendChild(b);
      }
      cont.appendChild(sec);
    }
  }
  $$('.pl').forEach((b) => b.classList.toggle('activa', pl.tipo === 'integrada' && pl.clave === b.dataset.clave));
  const hay = !!pl.tipo;
  $('#plantillaActiva').hidden = !hay;
  for (const id of ['plOpacidad', 'plDifuminar']) $('#' + id).closest('label').hidden = !hay;
  $('#plMover').parentElement.hidden = !hay;
  $('#plantillaVisible').checked = pl.visible;
  $('#plantillaNombre').textContent = pl.tipo === 'imagen' ? 'Imagen de la galería' : (buscarPlantilla(pl.clave)?.nombre || '');
  $('#plOpacidad').value = Math.round(pl.opacidad * 100); $('#valPlOpacidad').textContent = Math.round(pl.opacidad * 100) + '%';
  $('#plDifuminar').value = pl.difuminado; $('#valPlDifuminar').textContent = pl.difuminado;
  $('#plMover').classList.toggle('activo', moviendoPlantilla);
  $('#plEspejo').classList.toggle('activo', !!pl.espejo);
  const def = pl.tipo === 'integrada' ? buscarPlantilla(pl.clave) : null;
  const faltan = def?.fotogramas ? def.fotogramas - P.fotogramas.length : 0;
  $('#plFaltan').hidden = !(faltan > 0);
  if (faltan > 0) $('#plFaltan span').textContent = `Esta plantilla tiene ${def.fotogramas} fotogramas y tu animación ${P.fotogramas.length}. En cada fotograma verás la pose que toca.`;
}

function elegirPlantilla(clave) {
  if (clave === 'cabeza') mostrarConsejo('simetria');
  const pl = P.plantilla;
  Object.assign(pl, { tipo: 'integrada', clave, visible: true, x: 0, y: 0, escala: 1, rotacion: 0, espejo: false });
  delete pl.imagenId;
  imagenPlantilla = null;
  pintarPlantillaActual();
  pintarHojaPlantilla();
  programarGuardado();
  emitir('plantilla');
}

$('#plantillaVisible').addEventListener('change', (e) => { P.plantilla.visible = e.target.checked; pintarPlantillaActual(); programarGuardado(); });
$('#plOpacidad').addEventListener('input', (e) => { P.plantilla.opacidad = +e.target.value / 100; $('#valPlOpacidad').textContent = e.target.value + '%'; pintarPlantillaActual(); programarGuardado(); });
$('#plDifuminar').addEventListener('input', (e) => { P.plantilla.difuminado = +e.target.value; $('#valPlDifuminar').textContent = e.target.value; pintarPlantillaActual(); programarGuardado(); });
$('#plEspejo').addEventListener('click', () => { P.plantilla.espejo = !P.plantilla.espejo; pintarPlantillaActual(); pintarHojaPlantilla(); programarGuardado(); });
$('#plCentrar').addEventListener('click', () => { Object.assign(P.plantilla, { x: 0, y: 0, escala: 1, rotacion: 0 }); pintarPlantillaActual(); programarGuardado(); });
$('#plQuitar').addEventListener('click', () => {
  P.plantilla.tipo = null; delete P.plantilla.imagenId; imagenPlantilla = null;
  ponerMoverPlantilla(false); pintarPlantillaActual(); pintarHojaPlantilla(); programarGuardado();
});
$('#plMover').addEventListener('click', () => { ponerMoverPlantilla(!moviendoPlantilla); if (moviendoPlantilla) cerrarHoja(); });
$('#avisoPlantilla').addEventListener('click', () => ponerMoverPlantilla(false));
function ponerMoverPlantilla(v) {
  moviendoPlantilla = v;
  $('#avisoPlantilla').hidden = !v;
  if (hojaAbierta === 'hojaPlantilla') pintarHojaPlantilla();
}
$('#plCrearFotos').addEventListener('click', () => {
  const def = buscarPlantilla(P.plantilla.clave);
  if (!def?.fotogramas) return;
  cambioEstructura(async () => {
    while (P.fotogramas.length < def.fotogramas) P.fotogramas.push({ id: nuevoId(), celdas: {} });
    pintarTodo();
    pintarHojaPlantilla();
  }).then(() => { avisar(`Listo: ${def.fotogramas} fotogramas. Ve dibujando uno por uno encima de la guía.`, 3500); emitir('crearFotos'); });
});
$('#plGaleria').addEventListener('click', () => $('#plArchivo').click());
$('#plArchivo').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  try {
    let img = await createImageBitmap(archivo);
    // las fotos enormes se reducen (la plantilla no necesita más que el lienzo)
    const max = Math.max(P.ancho, P.alto) * 1.5;
    let blob = archivo;
    if (Math.max(img.width, img.height) > max) {
      const s = max / Math.max(img.width, img.height);
      const c = lienzo(Math.round(img.width * s), Math.round(img.height * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
      img.close();
      img = await createImageBitmap(blob);
    }
    const id = 'plantilla-' + nuevoId();
    celdas.set(id, blob); celdasNuevas.set(id, blob);
    Object.assign(P.plantilla, { tipo: 'imagen', imagenId: id, clave: null, visible: true, x: 0, y: 0, escala: 1, rotacion: 0, espejo: false });
    imagenPlantilla = img;
    pintarPlantillaActual();
    pintarHojaPlantilla();
    programarGuardado(300);
  } catch {
    avisar('No se pudo abrir esa imagen');
  }
});

// ======================================================================
// Papel cebolla
// ======================================================================
function pintarHojaCebolla() {
  const c = P.cebolla;
  $('#cebollaActiva').checked = c.activa;
  $('#cebollaAntes').value = c.antes; $('#valAntes').textContent = c.antes;
  $('#cebollaDespues').value = c.despues; $('#valDespues').textContent = c.despues;
  $('#cebollaOpacidad').value = Math.round(c.opacidad * 100); $('#valCebOp').textContent = Math.round(c.opacidad * 100) + '%';
  $('#cebollaBucle').checked = !!c.bucle;
}
const cambioCebolla = (fn) => (e) => { fn(e.target); pintarHojaCebolla(); pintarCebolla(); programarGuardado(); };
$('#cebollaActiva').addEventListener('change', cambioCebolla((t) => { P.cebolla.activa = t.checked; }));
$('#cebollaAntes').addEventListener('input', cambioCebolla((t) => { P.cebolla.antes = +t.value; }));
$('#cebollaDespues').addEventListener('input', cambioCebolla((t) => { P.cebolla.despues = +t.value; }));
$('#cebollaOpacidad').addEventListener('input', cambioCebolla((t) => { P.cebolla.opacidad = +t.value / 100; }));
$('#cebollaBucle').addEventListener('change', cambioCebolla((t) => { P.cebolla.bucle = t.checked; }));

// ======================================================================
// Exportar
// ======================================================================
const ESCALAS = [0.25, 0.5, 1, 2]; // posiciones del deslizador "Tamaño"
const escalaExport = () => ESCALAS[+$('#expEscala').value - 1] ?? 1;
let formato = 'gif', ultimoGuardado = null;
$$('#formatos button').forEach((b) => b.addEventListener('click', () => { formato = b.dataset.formato; pintarHojaExportar(); }));
for (const id of ['expEscala', 'expRep']) $('#' + id).addEventListener('input', pintarHojaExportar);

function pintarHojaExportar() {
  $$('#formatos button').forEach((b) => b.classList.toggle('activo', b.dataset.formato === formato));
  const esc = escalaExport();
  const w = Math.round(P.ancho * esc), h = Math.round(P.alto * esc);
  $('#valEscala').textContent = `${w}×${h}`;
  $('#filaTransp').hidden = formato === 'video';
  $('#filaFila').hidden = formato !== 'sprites';
  $('#filaRep').hidden = formato !== 'video';
  $('#valRep').textContent = $('#expRep').value + '×';
  const n = P.fotogramas.length;
  $('#expAyuda').textContent = {
    gif: `Animación en bucle que se ve en cualquier lado (WhatsApp, web…). ${n} fotogramas a ${P.fps} fps.`,
    video: `Vídeo para subir a redes. Se graba en tiempo real: tarda unos ${Math.ceil((n / P.fps) * +$('#expRep').value)} s.`,
    sprites: 'Una imagen PNG con todos los fotogramas en cuadrícula + un JSON con las medidas. Es lo que usarás en tus juegos con canvas o Three.js.',
    png: `Solo el fotograma ${actual + 1}, como imagen.`,
  }[formato];
  if (!$('#expEscala').dataset.listo) { $('#expEscala').dataset.listo = 1; $('#expEscala').value = 3; $('#expRep').value = 3; pintarHojaExportar(); }
}

function nombreArchivo(ext) {
  const base = P.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'animacion';
  const d = new Date();
  const sello = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  return `${base}-${sello}.${ext}`;
}

$('#expHacer').addEventListener('click', async () => {
  const boton = $('#expHacer');
  if (boton.disabled) return;
  boton.disabled = true;
  ocupado = true;
  const barra = $('#expProgreso'), res = $('#expResultado');
  barra.hidden = false; res.hidden = true;
  const progreso = (v) => { barra.firstElementChild.style.width = Math.round(v * 100) + '%'; };
  progreso(0);
  try {
    aplicarFlotante();
    await enCola(volcar);
    const esc = escalaExport();
    const w = Math.max(1, Math.round(P.ancho * esc)), h = Math.max(1, Math.round(P.alto * esc));
    const fondo = $('#expTransparente').checked ? null : P.fondo;
    const cuadros = [];
    for (let i = 0; i < P.fotogramas.length; i++) cuadros.push(await componer(i));
    let guardados = [];
    if (formato === 'gif') {
      const blob = await exportador.exportarGif(cuadros, { w, h, fps: P.fps, fondo, retrasos: P.fotogramas.map((f) => ((f.dur || 1) * 1000) / P.fps) }, progreso);
      guardados.push(await guardarArchivo(blob, nombreArchivo('gif')));
    } else if (formato === 'video') {
      const { blob, ext } = await exportador.exportarVideo(cuadros, { w, h, fps: P.fps, fondo: P.fondo || '#ffffff', repeticiones: +$('#expRep').value }, progreso);
      guardados.push(await guardarArchivo(blob, nombreArchivo(ext)));
    } else if (formato === 'sprites') {
      const cols = $('#expUnaFila').checked ? cuadros.length : 0;
      const { png, json } = await exportador.exportarSprites(cuadros, { w, h, fps: P.fps, fondo, columnas: cols });
      const nombre = nombreArchivo('png');
      guardados.push(await guardarArchivo(png, nombre));
      guardados.push(await guardarArchivo(json, nombre.replace(/\.png$/, '.json')));
      progreso(1);
    } else {
      const blob = await exportador.exportarPng(await componer(actual), { w, h, fondo });
      guardados.push(await guardarArchivo(blob, nombreArchivo('png')));
      progreso(1);
    }
    ultimoGuardado = guardados[0];
    const donde = guardados[0].donde;
    res.querySelector('p').textContent = donde
      ? `Guardado en ${donde}: ${guardados.map((g) => g.nombre).join(' y ')}`
      : 'Listo. Android no dejó guardarlo en Documentos: usa "Compartir" para mandarlo a la galería, Drive o WhatsApp.';
    $('#expCompartir').hidden = !puedeCompartir();
    res.hidden = false;
  } catch (e) {
    console.error(e);
    avisar('No se pudo exportar: ' + (e?.message || e), 4000);
  } finally {
    boton.disabled = false;
    ocupado = false;
    barra.hidden = true;
  }
});
$('#expCompartir').addEventListener('click', async () => {
  if (!ultimoGuardado) return;
  try { await compartir(ultimoGuardado); } catch (e) { if (!String(e?.message || e).includes('cancel')) avisar('No se pudo compartir'); }
});

// ======================================================================
// Navegación
// ======================================================================
$('#volver').addEventListener('click', salirDelEditor);
$('#titulo').addEventListener('click', async () => {
  const n = await pedirTexto('Nombre de la animación', P.nombre);
  if (n) { P.nombre = n; actualizarTitulo(); programarGuardado(); }
});

function actualizarTitulo() {
  $('#tituloNombre').textContent = P.nombre;
  const seg = P.fotogramas.length / P.fps;
  $('#tituloInfo').textContent = `${P.ancho}×${P.alto} · ${P.fotogramas.length} fotog. · ${seg < 10 ? seg.toFixed(1) : Math.round(seg)} s`;
}

async function salirDelEditor() {
  pararReproduccion();
  if (modo && trazoInfo) cancelarActual();
  aplicarFlotante();
  cerrarHoja();
  ponerMoverPlantilla(false);
  await enCola(guardar);
  P = null;
  mostrarInicio();
}

alPulsarAtras(() => {
  if (tutorialActivo()) { terminarTutorial(false); return; }
  if (!$('#fondoDialogo').hidden) { cerrarDialogo(); return; }
  if (!$('#guia').hidden) { mostrarInicio(); return; }
  if (!$('#inicio').hidden && vistaInicio !== 'estudio') { ponerVistaInicio('estudio'); return; }
  if (atrasPixel()) return;
  if (moduloEsculpir?.atrasEsculpir()) return;
  if (atrasMarioneta()) return;
  if (modulo3D?.atras3D()) return;
  if (!$('#editor').hidden) {
    if (reproduciendo) { pararReproduccion(); return; }
    if (moviendoPlantilla) { ponerMoverPlantilla(false); return; }
    if (hojaAbierta) { cerrarHoja(); return; }
    salirDelEditor();
    return;
  }
  salirDeLaApp();
});

// atajos de teclado para probar en el PC
addEventListener('keydown', (e) => {
  if (!P || e.target.tagName === 'INPUT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? rehacer() : deshacer(); }
  else if (e.key === 'ArrowLeft') irA(actual - 1);
  else if (e.key === 'ArrowRight') irA(actual + 1);
  else if (e.key === ' ') { e.preventDefault(); reproducir(); }
});

// ======================================================================
// Menú del fotograma (tocar el fotograma actual o mantenerlo pulsado)
// ======================================================================
let portapapeles = null; // celdas copiadas: como nunca se modifican, basta con copiar sus ids

function pulsacionLarga(el, fn) {
  let t = 0, x = 0, y = 0;
  el.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; t = setTimeout(() => { t = 0; el.dataset.largo = '1'; vibrar('media'); fn(); }, 480); });
  const cancelar = () => { clearTimeout(t); t = 0; };
  el.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) cancelar(); });
  el.addEventListener('pointerup', cancelar);
  el.addEventListener('pointercancel', cancelar);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

async function menuFotograma() {
  await enCola(volcar);
  const n = actual + 1;
  menu(`Fotograma ${n} de ${P.fotogramas.length}`, [
    ['Insertar uno vacío antes', 'antes', () => insertarFotograma(actual)],
    ['Insertar uno vacío después', 'despues', () => insertarFotograma(actual + 1)],
    ['Duplicar', 'duplicar', () => $('#fotoDuplicar').click()],
    ['Copiar', 'copiar', () => { portapapeles = { ...fotogramaActual().celdas }; avisar('Fotograma copiado'); }],
    ['Pegar encima (reemplaza este)', 'pegar', () => cambioEstructura(async () => {
      fotogramaActual().celdas = { ...portapapeles };
      compuestos.delete(fotogramaActual().id); miniaturas.delete(fotogramaActual().id);
      await cargarFotograma();
      pintarTodo();
    }), { desactivado: !portapapeles }],
    ['Duración: ×' + (fotogramaActual().dur || 1) + ' (cambiar)', 'clave', () => menu('Duración del fotograma ' + n, [1, 2, 3, 4, 6].map((d) => [
      `×${d}${d === 1 ? ' (normal)' : ` · se ve ${d} veces más`}`, 'clave', () => cambioEstructura(async () => { fotogramaActual().dur = d; pintarTira(); })]))],
    ['Borrar', 'papelera', () => $('#fotoBorrar').click(), { peligro: true }],
  ]);
}

// ----- texto: se crea como selección flotante para colocarlo con los dedos
let fuenteTexto = 'sans';
$$('#fuenteTexto button').forEach((b) => b.addEventListener('click', () => { fuenteTexto = b.dataset.f; $$('#fuenteTexto button').forEach((x) => x.classList.toggle('activo', x === b)); }));
$('#agregarTexto').addEventListener('click', async () => {
  const t = await pedirTexto('Texto', '');
  if (!t) return;
  cerrarHoja();
  aplicarFlotante();
  if (!prepararCapa()) return;
  const familia = { sans: 'system-ui, sans-serif', comic: '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive', serif: 'Georgia, "Times New Roman", serif' }[fuenteTexto];
  const tam = Math.round(Math.min(P.ancho, P.alto) / 9);
  const m = lienzo(10, 10).getContext('2d');
  m.font = `800 ${tam}px ${familia}`;
  const ancho = Math.ceil(m.measureText(t).width) + tam * 0.4, alto = Math.ceil(tam * 1.4);
  const c = lienzo(Math.max(2, ancho), alto), x = c.getContext('2d');
  x.font = m.font; x.textBaseline = 'middle'; x.lineJoin = 'round';
  if (fuenteTexto === 'comic') { x.strokeStyle = '#ffffff'; x.lineWidth = tam * 0.16; x.strokeText(t, tam * 0.2, alto / 2); }
  x.fillStyle = ajustes.color; x.fillText(t, tam * 0.2, alto / 2);
  c.className = 'flotante-sel';
  c.style.width = c.width + 'px'; c.style.height = c.height + 'px';
  lienzos.get(capaActual).after(c);
  flot = { canvas: c, capaId: capaActual, x: P.ancho / 2, y: P.alto / 2, w: c.width, h: c.height, ang: 0, sx: 1, sy: 1 };
  estiloFlotante();
  $('#barraSeleccion').hidden = false;
  avisar('Mueve el texto con un dedo, gira y escala con dos. Toca ✓ para dejarlo.', 3500);
  emitir('texto');
});

// ----- rotoscopia: los fotogramas de un vídeo en una capa para calcar
$('#rotoscopia').addEventListener('click', () => $('#rotoArchivo').click());
$('#rotoArchivo').addEventListener('change', async (e) => {
  const archivo = e.target.files[0]; e.target.value = '';
  if (!archivo) return;
  if (P.capas.length >= 10) { avisar('Máximo 10 capas: borra una para importar el vídeo'); return; }
  cerrarHoja();
  const url = URL.createObjectURL(archivo);
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  $('#cargando').hidden = false;
  try {
    await new Promise((ok, mal) => { v.onloadeddata = ok; v.onerror = () => mal(new Error('formato de vídeo no compatible')); setTimeout(() => mal(new Error('el vídeo tarda demasiado')), 15000); });
    const maximo = 96, n = Math.max(1, Math.min(maximo, Math.floor(v.duration * P.fps)));
    const capa = { id: nuevoId(), nombre: 'Vídeo', visible: true, opacidad: 0.4, mezcla: 'source-over', bloqueoAlfa: false };
    const celdasVideo = [];
    for (let i = 0; i < n; i++) {
      await new Promise((ok) => { v.onseeked = ok; v.currentTime = Math.min(v.duration - 0.01, i / P.fps); });
      const c = lienzo(P.ancho, P.alto), x = c.getContext('2d');
      const k = Math.min(P.ancho / v.videoWidth, P.alto / v.videoHeight);
      x.drawImage(v, (P.ancho - v.videoWidth * k) / 2, (P.alto - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k);
      const id = nuevoId();
      celdasNuevas.set(id, await new Promise((r) => c.toBlob(r, 'image/png')));
      celdas.set(id, celdasNuevas.get(id));
      celdasVideo.push(id);
    }
    await cambioEstructura(async () => {
      while (P.fotogramas.length < n) P.fotogramas.push({ id: nuevoId(), celdas: {} });
      P.capas.unshift(capa);
      celdasVideo.forEach((id, i) => { P.fotogramas[i].celdas[capa.id] = id; });
      crearLienzosCapas();
      compuestos.clear(); miniaturas.clear();
      await cargarFotograma();
      pintarCapas(); pintarTodo();
    });
    avisar(`${n} fotogramas del vídeo en la capa «Vídeo» (al 40 %). Dibuja en otra capa encima.${v.duration * P.fps > maximo ? ' Se tomaron los primeros ' + maximo + '.' : ''}`, 5000);
    emitir('rotoscopia');
  } catch (err) { console.error(err); avisar('No se pudo importar el vídeo: ' + err.message, 4500); }
  finally { $('#cargando').hidden = true; URL.revokeObjectURL(url); }
});

function insertarFotograma(posicion) {
  cambioEstructura(async () => {
    P.fotogramas.splice(posicion, 0, { id: nuevoId(), celdas: {} });
    actual = posicion;
    await cargarFotograma();
    pintarTodo();
  });
}

// ======================================================================
// Guía rápida (la primera vez) y "Acerca de"
// ======================================================================
const GUIA = [
  ['pincel', 'Dibuja con el dedo', 'Las barras de la izquierda cambian el tamaño y la opacidad. Toca otra vez el pincel para elegir entre 19 pinceles o crear el tuyo. La columna de la derecha tiene capas, plantillas, cebolla, guías y el asistente.'],
  ['mano', 'Gestos con dos dedos', 'Pellizca para hacer zoom y arrastra para moverte. Un toque con 2 dedos deshace y con 3 rehace. El porcentaje de arriba vuelve a encuadrar el lienzo.'],
  ['plantilla', 'Plantillas para practicar', 'Pon una guía debajo de tu dibujo y bájale la transparencia o difumínala. Las de animación cambian en cada fotograma y te dicen qué pose toca.'],
  ['cebolla', 'Fotogramas y papel cebolla', 'Añade fotogramas en la tira de abajo; mantén pulsado uno para insertar, copiar o pegar. El papel cebolla muestra el anterior en rojo y el siguiente en verde.'],
  ['exportar', 'Exporta tu animación', 'GIF para compartir, vídeo para redes u hoja de sprites para tus juegos. Todo se guarda solo mientras dibujas.'],
];
const NOVEDADES = [
  ['hueso', 'Anillos de giro', 'Al elegir una articulación aparecen anillos de colores, como en Maya: arrastra a lo largo de uno y gira solo en ese eje. Y los huesos se ven con forma de hueso.'],
  ['mano', 'Más rig y una interfaz para el móvil', 'Dedos en el muñeco, visemas, pies que no atraviesan el suelo, Caminar procedural, looks Toon y Manga, y el botón del ojo para esconder la interfaz.'],
  ['cubo', 'Anatomía por bloques', 'En Esculpir: maniquí de bloques y mano por bloques para ajustar antes de fundir, pincel Plano duro, formas en espejo y Malla → Facetar para el estilo por planos.'],
  ['varita', 'Avatar en directo y dos cámaras', 'En Movimientos: tu modelo te copia en directo con la cámara frontal, o graba con dos móviles a la vez para más precisión. La cara también se copia. Y puedes exportar a BVH.'],
  ['video', 'Graba o comparte el vídeo', 'En Movimientos puedes grabar con la cámara y copiar el movimiento al momento, o mandar un vídeo desde la galería o WhatsApp con Compartir → Animador.'],
  ['varita', 'Copia el movimiento de un vídeo', 'En el editor 3D → Movimientos → «Copiar el movimiento de un vídeo»: grábate moviéndote y la app pasa el movimiento al esqueleto de tu modelo, con muñecas y dedos, sin que los brazos atraviesen el cuerpo. Funciona sin internet.'],
  ['onda', 'Huesos de pelo para tus modelos', 'En el editor 3D → Físicas → «Añadir huesos de pelo»: pinta el pelo con el dedo, traza los mechones de la raíz a la punta y la app crea los huesos, los pesos y las físicas.'],
  ['cara', 'Cara y físicas', 'Recuerda: la carita crea expresiones y boca que habla; la onda simula pelo, colas y ropa con inercia.'],
];
let pasoGuia = 0, guiaActual = GUIA;
function mostrarGuia() { guiaActual = GUIA; pasoGuia = 0; pintarGuia(); abrirDialogo('dialogoBienvenida'); }
function mostrarNovedades() { guiaActual = NOVEDADES; pasoGuia = 0; pintarGuia(); abrirDialogo('dialogoBienvenida'); }
function pintarGuia() {
  const GUIA = guiaActual;
  const [icono, titulo, texto] = GUIA[pasoGuia];
  $('#bienIcono').setAttribute('href', '#i-' + icono);
  $('#bienTitulo').textContent = titulo;
  $('#bienTexto').textContent = texto;
  $('#bienPuntos').innerHTML = GUIA.map((_, i) => `<i class="${i === pasoGuia ? 'activo' : ''}"></i>`).join('');
  $('#bienSiguiente').textContent = pasoGuia === GUIA.length - 1 ? 'Empezar' : 'Siguiente';
  $('#bienSaltar').style.visibility = pasoGuia === GUIA.length - 1 ? 'hidden' : '';
}
function terminarGuia() { localStorage.setItem('animador.guiaVista', '1'); localStorage.setItem('animador.vistoNovedades29', '1'); cerrarDialogo(); }
$('#bienSiguiente').addEventListener('click', () => { if (pasoGuia < guiaActual.length - 1) { pasoGuia++; pintarGuia(); } else terminarGuia(); });
$('#bienSaltar').addEventListener('click', terminarGuia);

$('#acercaDe').addEventListener('click', async () => {
  $('#version').textContent = 'Versión ' + (await versionApp());
  abrirDialogo('dialogoAcerca');
});
$('#verGuia').addEventListener('click', () => { cerrarDialogo(); mostrarGuia(); });

// el 3D (Three.js) solo se carga cuando hace falta, para que la app arranque rápido
let modulo3D = null;

// «Compartir → Animador» con un vídeo: si hay un modelo 3D abierto se usa ya; si no, queda esperando en Movimientos
async function revisarVideoCompartido() {
  const v = await tomarVideoCompartido();
  if (!v) return;
  modulo3D ||= await import('./editor3d.js');
  if (modulo3D.recibirVideo(v)) return;
  avisar(`Vídeo recibido: «${v.name}». Abre un proyecto 3D con tu modelo y en Movimientos toca «Usar el vídeo recibido».`, 7000);
}
window.addEventListener('videoCompartido', revisarVideoCompartido);
setTimeout(revisarVideoCompartido, 800); // si la app se abrió desde «Compartir»
async function abrir3D(id) {
  $('#cargando').hidden = false;
  try {
    if (P) await salirDelEditor();
    modulo3D ||= await import('./editor3d.js');
    await modulo3D.abrir3D(id, ayudasUI);
  } catch (e) {
    console.error(e);
    avisar('No se pudo abrir el editor 3D: ' + (e?.message || e), 5000);
  } finally { $('#cargando').hidden = true; }
}
async function crear3D(nombre, opciones = {}) {
  if (P) await salirDelEditor();
  const t = { id: nuevoId(), tipo: '3d', nombre, ancho: 1080, alto: 1080, fps: 24, fondo: '#ffffff',
    duracion: 48, bucle: true, pistas: {}, modelo: null, creado: Date.now(), modificado: Date.now(), miniatura: null };
  await almacen.guardarProyecto(t, new Map(), new Set());
  await abrir3D(t.id);
  if (opciones.anime) modulo3D.pruebas3D.anime(opciones.preset);
  if (opciones.pestana) modulo3D.pruebas3D.pestana(opciones.pestana);
}

// Aprender vive en el inicio (pestaña inferior); desde los editores se vuelve al inicio en esa pestaña
async function abrirAprender() {
  if (P) await salirDelEditor();
  vistaInicio = 'aprender';
  mostrarInicio();
}
$('#gVolver').addEventListener('click', mostrarInicio);

async function crearMarioneta(nombre) {
  if (P) await salirDelEditor();
  const m = { id: nuevoId(), tipo: 'huesos', nombre, ancho: 1080, alto: 1080, fps: 12, fondo: '#ffffff',
    duracion: 24, bucle: true, piezas: [], creado: Date.now(), modificado: Date.now(), miniatura: null };
  await almacen.guardarProyecto(m, new Map(), new Set());
  await abrirMarioneta(m.id);
}
async function crearCuadros(nombre) {
  if (P) await salirDelEditor();
  localStorage.setItem('animador.guiaVista', '1');
  localStorage.setItem('animador.vistoNovedades29', '1');
  const p = proyectoVacio({ nombre, ancho: 1080, alto: 1080, fondo: '#ffffff' });
  await almacen.guardarProyecto(p, new Map(), new Set());
  await abrirProyecto(p.id);
}
iniciarTutoriales({
  crearMarioneta, crearCuadros, crear3D,
  irInicio: async () => { if (P) await salirDelEditor(); vistaInicio = 'estudio'; mostrarInicio(); },
  cerrarDialogo,
  crearEscultura: async (nombre, base = 'esfera') => {
    if (P) await salirDelEditor();
    const e = { id: nuevoId(), tipo: 'escultura', nombre, ancho: 1080, alto: 1080, base, material: 'arcilla', creado: Date.now(), modificado: Date.now(), miniatura: null };
    await almacen.guardarProyecto(e, new Map(), new Set());
    await abrirEsculpirApp(e.id);
  },
  crearPixel: async (nombre, w, h) => {
    if (P) await salirDelEditor();
    const px = proyectoPixel({ nombre, ancho: w, alto: h, fps: leerAjustes().pixel.fps });
    await almacen.guardarProyecto(px, new Map(), new Set());
    await abrirPixelApp(px.id);
  },
  parar: () => { pruebasMarioneta.parar(); if (reproduciendo) pararReproduccion(); modulo3D?.pruebas3D.parar(); pruebasPixel.parar(); },
  marioneta: { esqueleto: (c) => pruebasMarioneta.esqueleto(c), elegirPrimera: () => { const M = pruebasMarioneta.M; if (M?.piezas[0]) pruebasMarioneta.elegir(M.piezas[0].id); } },
  darVida: () => modulo3D?.darVida({ forzar: true }),
  alTerminar: () => avisar('Tutorial terminado. Tienes más en «Aprender», en el inicio.', 3500),
});
// ----- actualizaciones: manual (Ajustes) o automática una vez al día (solo avisa si hay versión nueva)
async function comprobarActualizacion(manual) {
  if (await instaladaDesdePlay()) { if (manual) avisar('Esta versión se actualiza desde Google Play', 3500); return; }
  if (manual) cargando(true);
  const r = await buscarActualizacion();
  if (manual) cargando(false);
  emitir('actualizacion:' + r.estado);
  if (r.estado === 'nueva') {
    const u = r.ultima;
    const texto = `Tienes la ${r.instalada.version}. Ya está la ${u.version || 'nueva versión'}${u.fecha ? ` (${new Date(u.fecha + 'T12:00:00').toLocaleDateString('es', { day: 'numeric', month: 'long' })})` : ''}${u.bytes ? `, ${(u.bytes / 1048576).toFixed(1)} MB` : ''}.`
      + (u.notas.length ? '\n\nNovedades:\n• ' + u.notas.join('\n• ') : '')
      + '\n\nSe abrirá la página de descarga: instálala encima y tus proyectos se conservan.';
    if (await confirmar('Hay una versión nueva', texto, 'Descargar', 'principal')) abrirPaginaDescarga();
  } else if (manual) {
    if (r.estado === 'al-dia') avisar(`Tienes la última versión (${r.instalada.version})`, 3500);
    else if (r.estado === 'web') { if (await confirmar('Página de descarga', `La última versión publicada es la ${r.ultima.version || '—'}. ¿Abrir la página de descarga?`, 'Abrir', 'principal')) abrirPaginaDescarga(); }
    else if (await confirmar('No se pudo comprobar', r.mensaje + ' Puedes abrir la página de descarga directamente.', 'Abrir la página', 'principal')) abrirPaginaDescarga();
  }
}
if (tocaComprobar()) setTimeout(() => comprobarActualizacion(false).catch(() => {}), 3000);

// novedades de la versión: una sola vez, al abrir la app
if (localStorage.getItem('animador.guiaVista') && !localStorage.getItem('animador.vistoNovedades29')) setTimeout(mostrarNovedades, 400);
// Calcar en 2D: los fotogramas renderizados del 3D pasan a una capa de referencia en un proyecto cuadro por cuadro
async function crearCalco(cuadros, nombre, fps) {
  cargando(true);
  try {
    const w = cuadros[0].width, h = cuadros[0].height;
    const ref = { id: nuevoId(), nombre: 'Referencia 3D', visible: true, opacidad: 0.4, mezcla: 'source-over', bloqueoAlfa: false };
    const dibujo = { id: nuevoId(), nombre: 'Dibujo', visible: true, opacidad: 1, mezcla: 'source-over', bloqueoAlfa: false };
    const nuevasC = new Map(), fotos = [];
    for (const c of cuadros) {
      const id = 'c-' + nuevoId();
      nuevasC.set(id, await new Promise((r) => c.toBlob(r, 'image/png')));
      fotos.push({ id: nuevoId(), celdas: { [ref.id]: id } });
    }
    const p = proyectoVacio({ nombre, ancho: w, alto: h, fondo: '#ffffff', capas: [ref, dibujo], fotogramas: fotos });
    p.fps = fps;
    await almacen.guardarProyecto(p, nuevasC, new Set(nuevasC.keys()));
    await abrirProyecto(p.id);
    avisar(`${fotos.length} fotogramas de referencia en la capa «Referencia 3D» (al 40 %). Dibuja en la capa «Dibujo».`, 5000);
    emitir('calco');
  } catch (e) { console.error(e); avisar('No se pudo crear el calco: ' + e.message, 4500); }
  finally { cargando(false); }
}
const ayudasUI = { avisar, menu, confirmar, pedirTexto, mostrarInicio, abrirProyecto, proyectoVacio, empezarTutorial, abrirAprender, cargando, crearCalco, abrirReporte, abrirEscultura: (id) => abrirEsculpirApp(id) };

// nombres cortos debajo de cada herramienta (se ven si se activan en Ajustes)
function ponerEtiquetas(raiz = document) {
  raiz.querySelectorAll('.herramientas .herr:not(.color)').forEach((b) => {
    if (b.querySelector('i') || !b.title) return;
    const i = document.createElement('i');
    i.textContent = b.title.replace(/\s*\(.*$/, '').split(/[:·,]/)[0].split(' ')[0];
    b.appendChild(i);
  });
}
ponerEtiquetas();
iniciarMarioneta(ayudasUI);
let sesionAnterior = null;
try { sesionAnterior = localStorage.getItem('animador.sesion'); } catch { /* sin almacenamiento */ } // antes de que mostrarInicio la borre
mostrarInicio();
// Si la app se cerró con un proyecto abierto (cierre del sistema, batería, otra app encima), se ofrece seguir donde se quedó.
// Todo lo hecho ya está guardado: se guarda solo 1,5 s después de cada cambio y al salir de la app.
(async () => {
  let ses = null;
  try { ses = JSON.parse(sesionAnterior || 'null'); } catch { /* ilegible */ }
  if (!ses?.id || Date.now() - ses.t > 14 * 24 * 3600 * 1000) { try { localStorage.removeItem('animador.sesion'); } catch { /* */ } return; }
  try {
    const existe = (await almacen.listarProyectos()).some((p) => p.id === ses.id);
    if (!existe) { localStorage.removeItem('animador.sesion'); return; }
  } catch { return; }
  setTimeout(async () => {
    if (!$('#inicio').hidden && await confirmar('Seguir donde lo dejaste', `La app se cerró con «${ses.nombre || 'tu proyecto'}» abierto. Tu trabajo está guardado. ¿Continuar con él?`, 'Continuar', 'principal')) abrirSegunTipo(ses.tipo, ses.id);
    else try { localStorage.removeItem('animador.sesion'); } catch { /* */ }
  }, 700);
})();
window.addEventListener('pagehide', () => { if (P && !$('#editor').hidden) enCola(guardar); });

// para pruebas automáticas
window.__animador = { get esculpir() { return moduloEsculpir?.pruebasEsculpir; }, get tresd() { return modulo3D?.pruebas3D; }, marioneta: pruebasMarioneta, pixel: pruebasPixel, ponerVistaInicio, get modo() { return modoInicio; }, get P() { return P; }, get actual() { return actual; }, get vista() { return vista; }, guardar: () => enCola(guardar) };
