// Pantalla de Ajustes: apariencia y temas, uso, valores por defecto de cada modo, datos (copia de seguridad) y créditos.

import { TEMAS, leerAjustes, guardarAjustesApp, AJUSTES_BASE } from './ajustes.js';
import { PALETAS_PIXEL } from './editorPixel.js';
import * as almacen from './almacen.js';
import { guardarArchivo } from './nativo.js';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

export function pintarAjustes(cont, h) {
  const a = leerAjustes();
  cont.innerHTML = '';
  const seccion = (titulo, icono) => { const s = el('section', 'aj-seccion'); s.appendChild(el('h2', '', `<svg><use href="#i-${icono}"/></svg>${esc(titulo)}`)); cont.appendChild(s); return s; };
  const fila = (s, titulo, nota, control) => { const f = el('div', 'aj-fila'); const t = el('div', 'aj-textos'); t.appendChild(el('b', '', esc(titulo))); if (nota) t.appendChild(el('small', '', esc(nota))); f.append(t, control); s.appendChild(f); return f; };
  const interruptor = (v, fn) => { const l = el('label', 'conmutador'); const i = el('input'); i.type = 'checkbox'; i.checked = v; i.addEventListener('change', () => fn(i.checked)); l.append(i, el('span')); return l; };
  const segmentos = (ops, actual, fn) => {
    const s = el('div', 'segmentos');
    ops.forEach(([t, v]) => { const b = el('button', v === actual ? 'activo' : ''); b.textContent = t; b.addEventListener('click', () => { [...s.children].forEach((x) => x.classList.toggle('activo', x === b)); fn(v); }); s.appendChild(b); });
    return s;
  };
  const selector = (ops, actual, fn) => { const s = el('select', 'aj-select'); ops.forEach(([t, v]) => { const o = el('option'); o.value = String(v); o.textContent = t; o.selected = v === actual; s.appendChild(o); }); s.addEventListener('change', () => fn(ops.find(([, v]) => String(v) === s.value)[1])); return s; };

  // ---------- apariencia
  const ap = seccion('Apariencia', 'paleta');
  const temas = el('div', 'aj-temas');
  for (const [k, t] of Object.entries(TEMAS)) {
    const b = el('button', 'aj-tema' + (a.tema === k ? ' activo' : ''));
    b.style.setProperty('--t-bg', t.v.bg); b.style.setProperty('--t-panel', t.v.panel2); b.style.setProperty('--t-ac', t.v.acento); b.style.setProperty('--t-ac2', t.v.acento2); b.style.setProperty('--t-fg', t.v.fg);
    b.innerHTML = `<span class="aj-muestra"><i></i><i></i><i></i></span><b>${esc(t.nombre)}</b><small>${esc(t.descripcion)}</small>`;
    b.addEventListener('click', () => { guardarAjustesApp({ tema: k }); [...temas.children].forEach((x) => x.classList.toggle('activo', x === b)); });
    temas.appendChild(b);
  }
  ap.appendChild(temas);
  fila(ap, 'Tamaño de la interfaz', 'Botones y textos más grandes o más compactos', segmentos([['Compacto', 0.9], ['Normal', 1], ['Grande', 1.12]], a.tamanoInterfaz, (v) => guardarAjustesApp({ tamanoInterfaz: v })));
  fila(ap, 'Nombres debajo de las herramientas', 'Útil mientras aprendes qué hace cada icono', interruptor(a.etiquetas, (v) => guardarAjustesApp({ etiquetas: v })));
  fila(ap, 'Animaciones de la interfaz', 'Apágalas si el teléfono va lento', interruptor(a.animaciones, (v) => guardarAjustesApp({ animaciones: v })));

  // ---------- uso
  const uso = seccion('Uso', 'mano');
  fila(uso, 'Mano con la que dibujas', 'Zurdo pasa las barras de tamaño y opacidad a la derecha', segmentos([['Diestro', 'diestro'], ['Zurdo', 'zurdo']], a.mano, (v) => guardarAjustesApp({ mano: v })));
  fila(uso, 'Toque con 2 dedos deshace, con 3 rehace', 'En todos los modos', interruptor(a.gestoDeshacer, (v) => guardarAjustesApp({ gestoDeshacer: v })));
  fila(uso, 'Vibración al tocar', null, interruptor(a.vibrar, (v) => guardarAjustesApp({ vibrar: v })));
  fila(uso, 'Consejos automáticos', 'Pequeñas ayudas mientras trabajas', interruptor(a.consejos, (v) => guardarAjustesApp({ consejos: v })));
  fila(uso, 'Pedir confirmación al borrar', 'Antes de borrar un proyecto', interruptor(a.confirmarBorrar, (v) => guardarAjustesApp({ confirmarBorrar: v })));

  // ---------- modos
  const mc = seccion('Cuadro por cuadro', 'capas');
  fila(mc, 'Velocidad por defecto', null, selector([6, 8, 12, 15, 24].map((n) => [n + ' fps', n]), a.cuadros.fps, (v) => guardarAjustesApp({ cuadros: { fps: v } })));
  fila(mc, 'Lienzo por defecto', null, selector([['Cuadrado 1080', '1080x1080'], ['Horizontal 1280×720', '1280x720'], ['Vertical 720×1280', '720x1280'], ['Sprite 512', '512x512'], ['Sprite 256', '256x256']], a.cuadros.lienzo, (v) => guardarAjustesApp({ cuadros: { lienzo: v } })));
  fila(mc, 'Papel cebolla al empezar', null, interruptor(a.cuadros.cebolla, (v) => guardarAjustesApp({ cuadros: { cebolla: v } })));
  fila(mc, 'Fondo transparente por defecto', 'Para sprites de juegos', interruptor(a.cuadros.fondoTransparente, (v) => guardarAjustesApp({ cuadros: { fondoTransparente: v } })));

  const mp = seccion('Pixel art', 'pixel');
  fila(mp, 'Tamaño por defecto', null, selector([16, 24, 32, 48, 64, 128].map((n) => [`${n}×${n}`, n]), a.pixel.tam, (v) => guardarAjustesApp({ pixel: { tam: v } })));
  fila(mp, 'Velocidad por defecto', null, selector([4, 6, 8, 10, 12].map((n) => [n + ' fps', n]), a.pixel.fps, (v) => guardarAjustesApp({ pixel: { fps: v } })));
  fila(mp, 'Paleta para proyectos nuevos', null, selector(Object.entries(PALETAS_PIXEL).map(([k, p]) => [p.nombre, k]), a.pixel.paleta, (v) => guardarAjustesApp({ pixel: { paleta: v } })));
  fila(mp, 'Cuadrícula al abrir', null, interruptor(a.pixel.cuadricula, (v) => guardarAjustesApp({ pixel: { cuadricula: v } })));

  const mm = seccion('Marioneta', 'hueso');
  fila(mm, 'Velocidad por defecto', null, selector([8, 12, 15, 24].map((n) => [n + ' fps', n]), a.marioneta.fps, (v) => guardarAjustesApp({ marioneta: { fps: v } })));

  const m3 = seccion('3D', 'cubo');
  fila(m3, 'Velocidad por defecto', null, selector([12, 24, 30, 60].map((n) => [n + ' fps', n]), a.tresd.fps, (v) => guardarAjustesApp({ tresd: { fps: v } })));
  fila(m3, 'Sensibilidad al girar la cámara', null, segmentos([['Baja', 0.6], ['Normal', 1], ['Alta', 1.6]], a.tresd.sensibilidad, (v) => guardarAjustesApp({ tresd: { sensibilidad: v } })));

  // ---------- datos
  const dt = seccion('Tus datos', 'escudo');
  const espacio = el('small', 'aj-espacio', 'Calculando espacio…');
  dt.appendChild(espacio);
  navigator.storage?.estimate?.().then((e) => { espacio.textContent = `Usado: ${(e.usage / 1048576).toFixed(1)} MB de ${(e.quota / 1073741824).toFixed(1)} GB disponibles para la app.`; }).catch(() => { espacio.textContent = ''; });
  const proteger = el('button', 'boton ancho', 'Proteger mis proyectos del borrado automático');
  proteger.addEventListener('click', async () => {
    const ok = await navigator.storage?.persist?.();
    h.avisar(ok ? 'Listo: el sistema no borrará tus proyectos para liberar espacio' : 'El sistema no lo permitió (en la app instalada suele estar protegido ya)', 3500);
  });
  const copia = el('button', 'boton ancho', '<svg><use href="#i-exportar"/></svg> Copia de seguridad de todo');
  copia.addEventListener('click', () => copiaDeSeguridad(h));
  const restaurar = el('button', 'boton ancho', '<svg><use href="#i-importar"/></svg> Restaurar una copia');
  const archivo = el('input'); archivo.type = 'file'; archivo.accept = '.json,application/json'; archivo.hidden = true;
  restaurar.addEventListener('click', () => archivo.click());
  archivo.addEventListener('change', () => { const f = archivo.files[0]; archivo.value = ''; if (f) restaurarCopia(f, h); });
  const borrar = el('button', 'boton ancho peligro', '<svg><use href="#i-papelera"/></svg> Borrar todos los proyectos');
  borrar.addEventListener('click', async () => {
    if (!(await h.confirmar('¿Borrar TODO?', 'Se borrarán todos tus proyectos del teléfono. Haz antes una copia de seguridad si quieres conservarlos.', 'Borrar todo'))) return;
    for (const p of await almacen.listarProyectos()) await almacen.borrarProyecto(p.id);
    h.avisar('Proyectos borrados'); h.refrescar();
  });
  dt.append(proteger, copia, restaurar, archivo, borrar);

  // ---------- acerca
  const act = seccion('Actualizaciones', 'importar');
  const ver = el('small', 'aj-espacio', 'Versión instalada: …');
  import('./nativo.js').then(({ infoApp }) => infoApp()).then((i) => { ver.textContent = `Versión instalada: ${i.version}`; }).catch(() => {});
  const buscar = el('button', 'boton ancho principal', '<svg><use href="#i-importar"/></svg> Buscar actualización');
  buscar.id = 'ajBuscarAct';
  buscar.addEventListener('click', () => h.actualizar());
  act.append(ver, buscar, el('p', 'ayuda', 'La app también lo comprueba sola una vez al día y te avisa si hay versión nueva. Las descargas están en tu web (neonplay-web).'));
  import('./nativo.js').then(({ instaladaDesdePlay }) => instaladaDesdePlay()).then((play) => { if (play) { buscar.remove(); act.lastChild.textContent = 'Esta versión se actualiza desde Google Play.'; } }).catch(() => {});
  const ac = seccion('Ayuda y créditos', 'info');
  const reportar = el('button', 'boton ancho', '<svg><use href="#i-correo"/></svg> Reportar un error');
  reportar.addEventListener('click', () => h.abrirReporte?.());
  const reiniciarTutos = el('button', 'boton ancho', 'Marcar todos los tutoriales como no vistos');
  reiniciarTutos.addEventListener('click', () => { Object.keys(localStorage).filter((k) => k.startsWith('animador.tutoHecho.')).forEach((k) => localStorage.removeItem(k)); h.avisar('Listo'); });
  const restablecer = el('button', 'boton ancho', 'Restablecer todos los ajustes');
  restablecer.addEventListener('click', async () => {
    if (!(await h.confirmar('¿Restablecer ajustes?', 'Vuelven los valores de fábrica (tema, gestos, valores de cada modo). Tus proyectos no se tocan.', 'Restablecer'))) return;
    guardarAjustesApp(structuredClone(AJUSTES_BASE)); pintarAjustes(cont, h);
  });
  const novedades = el('button', 'boton ancho', 'Ver las novedades de esta versión');
  novedades.addEventListener('click', () => h.novedades());
  ac.append(reportar, reiniciarTutos, novedades, restablecer);
  ac.appendChild(el('div', 'aj-creditos', `
    <p><b>Recursos CC0 (dominio público) incluidos:</b></p>
    <ul>
      <li>Modelos 3D animados: <b>Quaternius</b> (RPG Characters, Cute Monsters, Animated Human), <b>Tomás Laulhé / Quaternius</b> (Robot Expressive, adaptado por Don McCurdy) y <b>Kenney</b> (personaje de Starter Kit 3D Platformer).</li>
      <li>Hojas de caminar y giro: <b>Graham Wilson</b> (Cartoon Male/Female, OpenGameArt).</li>
      <li>Sprites pixel: «16x16 Base Sprites» y «Green Cap Character» (OpenGameArt, CC0). Tiles: «1-Bit Pack» de <b>Kenney</b>.</li>
      <li>Personajes con cara Erika, Olivia y Rose: colección <b>100Avatars</b> de Polygonal Mind (CC0).</li>
      <li>Paletas de colores recopiladas en <b>Lospec</b> (Sweetie 16, PICO-8, DawnBringer, Endesga).</li>
    </ul>
    <p><b>Biblioteca de animaciones:</b> «The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.» Movimientos de la base de captura de la Universidad Carnegie Mellon, en la conversión a BVH de Bruce Hahne (cgspeed.com), recortados y reducidos para la app.</p>
    <p><b>Captura de movimiento:</b> detectores de cuerpo, manos y cara de <b>MediaPipe</b> (Google, Apache 2.0).</p>
    <p>Bibliotecas: three.js, gifenc y Capacitor (MIT). Detalle en LICENCIAS.md del proyecto.</p>`));
}

// ---------------------------------------------------------------- copia de seguridad
const aDataUrl = (blob) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(r.error); r.readAsDataURL(blob); });
async function copiaDeSeguridad(h) {
  h.cargando(true);
  try {
    const lista = await almacen.listarProyectos();
    const proyectos = [];
    for (const p of lista) {
      const proyecto = await almacen.leerProyecto(p.id);
      const celdas = {};
      for (const [k, v] of await almacen.leerCeldas(p.id)) celdas[k] = await aDataUrl(v);
      proyectos.push({ proyecto, celdas });
    }
    const blob = new Blob([JSON.stringify({ app: 'animador', formato: 1, fecha: new Date().toISOString(), proyectos })], { type: 'application/json' });
    const fecha = new Date().toISOString().slice(0, 10);
    const g = await guardarArchivo(blob, `animador-copia-${fecha}.json`);
    h.avisar(`Copia de ${proyectos.length} proyectos guardada${g.donde ? ' en ' + g.donde : ''}`, 3500);
  } catch (e) { console.error(e); h.avisar('No se pudo hacer la copia: ' + e.message, 4000); }
  finally { h.cargando(false); }
}

const ID_VALIDO = /^[\w.#-]{1,80}$/;
const TIPOS = new Set([undefined, 'huesos', '3d', 'pixel', 'escultura']);
const MIME_VALIDO = /^data:(image\/(png|jpeg|webp|gif)|application\/octet-stream|model\/gltf-binary);base64,[A-Za-z0-9+/=]+$/;
// valida a fondo lo que viene de fuera antes de meterlo en la base de datos
function validarProyecto(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'proyecto sin datos';
  if (typeof p.id !== 'string' || !ID_VALIDO.test(p.id)) return 'id no válido';
  if (typeof p.nombre !== 'string' || p.nombre.length > 200) return 'nombre no válido';
  if (!TIPOS.has(p.tipo)) return 'tipo desconocido';
  if (!Number.isInteger(p.ancho) || !Number.isInteger(p.alto) || p.ancho < 1 || p.alto < 1 || p.ancho > 4096 || p.alto > 4096) return 'tamaño no válido';
  if (p.miniatura != null && (typeof p.miniatura !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(p.miniatura))) return 'miniatura no válida';
  if (p.modelo?.tipo === 'biblioteca' && !/^recursos\/modelos\/[\w-]+\.glb$/.test(p.modelo.ruta || '')) return 'ruta de modelo no válida';
  if ((p.tipo === undefined || p.tipo === 'pixel') && (!Array.isArray(p.capas) || !Array.isArray(p.fotogramas) || !p.capas.length || !p.fotogramas.length)) return 'faltan capas o fotogramas';
  return null;
}
async function restaurarCopia(archivo, h) {
  if (archivo.size > 1024 * 1048576) { h.avisar('El archivo es demasiado grande'); return; }
  h.cargando(true);
  try {
    let datos;
    try { datos = JSON.parse(await archivo.text()); } catch { throw new Error('no es un archivo JSON válido'); }
    if (datos?.app !== 'animador' || datos.formato !== 1 || !Array.isArray(datos.proyectos)) throw new Error('no es una copia de Animador');
    const existentes = new Set((await almacen.listarProyectos()).map((p) => p.id));
    let ok = 0, malos = 0;
    for (const item of datos.proyectos) {
      const p = item?.proyecto, error = validarProyecto(p);
      if (error || typeof item.celdas !== 'object' || !item.celdas) { malos++; console.warn('Proyecto descartado:', error); continue; }
      const celdas = new Map();
      let valido = true;
      for (const [k, v] of Object.entries(item.celdas)) {
        if (!ID_VALIDO.test(k) || typeof v !== 'string' || !MIME_VALIDO.test(v.slice(0, 64) + (v.length > 64 ? 'A' : ''))) { valido = false; break; }
        celdas.set(k, await (await fetch(v)).blob());
      }
      if (!valido) { malos++; continue; }
      if (existentes.has(p.id)) { p.id = p.id.slice(0, 60) + '-r' + Date.now().toString(36); p.nombre += ' (restaurado)'; }
      await almacen.guardarProyecto(p, celdas, new Set(celdas.keys()));
      ok++;
    }
    h.avisar(`${ok} ${ok === 1 ? 'proyecto restaurado' : 'proyectos restaurados'}${malos ? `, ${malos} descartado${malos === 1 ? '' : 's'} por estar dañado${malos === 1 ? '' : 's'}` : ''}`, 4000);
    h.refrescar();
  } catch (e) { console.error(e); h.avisar('No se pudo restaurar: ' + e.message, 4000); }
  finally { h.cargando(false); }
}
