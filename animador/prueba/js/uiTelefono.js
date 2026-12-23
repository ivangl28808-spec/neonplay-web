/* uiTelefono.js — UI para teléfono de Animador (v2).
 * Script clásico (no módulo). Se carga en index.html antes de js/app.js.
 * No toca la lógica de dibujo, 3D ni guardado: solo clases en <body>,
 * el botón flotante #btnUiLimpia y el minimizar de hojas (.hoja-min).
 * Pantallas editoras: #editor, #marioneta, #tresd, #pixel y #esculpir.
 * #pixel y #esculpir las crea el propio JS de la app, por eso se detectan
 * con MutationObserver y nunca se asume que existan al cargar.
 */
(function () {
  'use strict';

  var EDITORES = ['editor', 'marioneta', 'tresd', 'pixel', 'esculpir'];
  var ESPERA_TRABAJO_MS = 900; // contacto continuo antes de ocultar las barras laterales
  var VOLVER_MS = 700;         // espera tras soltar antes de mostrarlas otra vez
  var TOQUE_MAX_MS = 350;      // duración máxima de un toque que restaura la UI
  var TOQUE_MAX_PX = 12;       // movimiento máximo de un toque que restaura la UI
  var BORDE_PX = 56;           // franja del borde del lienzo que restaura la UI

  var temporizadorTrabajo = null;
  var temporizadorVolver = null;
  var toque = null; // { x, y, t, zona } del toque que empezó con la UI limpia

  /* ---------- botón flotante #btnUiLimpia ---------- */

  function crearBoton() {
    if (document.getElementById('btnUiLimpia')) return;
    var b = document.createElement('button');
    b.id = 'btnUiLimpia';
    b.type = 'button';
    b.setAttribute('aria-label', 'Ocultar la interfaz');
    b.title = 'Ocultar la interfaz';
    b.innerHTML =
      '<svg class="ic-ojo-no" aria-hidden="true"><use href="#i-ojo-no"/></svg>' +
      '<svg class="ic-ojo" aria-hidden="true"><use href="#i-ojo"/></svg>';
    b.addEventListener('click', function () {
      var limpia = document.body.classList.toggle('ui-limpia');
      document.body.classList.remove('ui-trabajando');
      limpiarTemporizadores();
      toque = null;
      b.setAttribute('aria-label', limpia ? 'Mostrar la interfaz' : 'Ocultar la interfaz');
      b.title = limpia ? 'Mostrar la interfaz' : 'Ocultar la interfaz';
    });
    document.body.appendChild(b);
  }

  /* ---------- qué pantalla editora está visible ---------- */

  function actualizarVisibilidad() {
    var enEditor = false;
    for (var i = 0; i < EDITORES.length; i++) {
      var el = document.getElementById(EDITORES[i]);
      if (el && !el.hidden) { enEditor = true; break; }
    }
    document.body.classList.toggle('ui-en-editor', enEditor);
    if (!enEditor) {
      document.body.classList.remove('ui-limpia', 'ui-trabajando');
      limpiarTemporizadores();
      toque = null;
    }
  }

  function observarPantallas() {
    if (typeof MutationObserver === 'undefined') return;
    var obs = new MutationObserver(function () { actualizarVisibilidad(); });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }

  /* ---------- auto-ocultar mientras se trabaja ---------- */

  function limpiarTemporizadores() {
    if (temporizadorTrabajo !== null) { clearTimeout(temporizadorTrabajo); temporizadorTrabajo = null; }
    if (temporizadorVolver !== null) { clearTimeout(temporizadorVolver); temporizadorVolver = null; }
  }

  // Devuelve la zona de trabajo tocada, o null si el toque fue en un
  // botón, panel, hoja o barra (esos no son "trabajar en el lienzo").
  function esZonaTrabajo(nodo) {
    if (!nodo || !nodo.closest) return null;
    if (nodo.closest('button, input, select, textarea, a, label, .hoja, .herramientas, .linea-tiempo, .nav-inferior, .flotante, .dialogo, .fondo-dialogo, .tutorial, #btnUiLimpia')) return null;
    return nodo.closest('#tLienzo, #escena, #mEscena, #mLienzo, #lienzoPlantilla, #tZona, #mZona, #pxZona, #eZona, .e-zona, .px-zona');
  }

  function alEmpezar(e) {
    if (e.isPrimary === false) return;
    var zona = esZonaTrabajo(e.target);
    if (!zona) return;
    limpiarTemporizadores();
    if (document.body.classList.contains('ui-limpia')) {
      // Con la UI limpia, un toque en el borde del lienzo la restaura.
      toque = { x: e.clientX, y: e.clientY, t: Date.now(), zona: zona };
      return;
    }
    temporizadorTrabajo = setTimeout(function () {
      temporizadorTrabajo = null;
      document.body.classList.add('ui-trabajando');
    }, ESPERA_TRABAJO_MS);
  }

  function alSoltar(e) {
    if (e.isPrimary === false) return;
    if (temporizadorTrabajo !== null) { clearTimeout(temporizadorTrabajo); temporizadorTrabajo = null; }
    if (toque) {
      var dt = Date.now() - toque.t;
      var dx = Math.abs(e.clientX - toque.x);
      var dy = Math.abs(e.clientY - toque.y);
      var r = toque.zona.getBoundingClientRect();
      var enBorde = (e.clientX - r.left < BORDE_PX) || (r.right - e.clientX < BORDE_PX) ||
        (e.clientY - r.top < BORDE_PX) || (r.bottom - e.clientY < BORDE_PX);
      toque = null;
      if (dt <= TOQUE_MAX_MS && dx <= TOQUE_MAX_PX && dy <= TOQUE_MAX_PX && enBorde) {
        document.body.classList.remove('ui-limpia');
        var b = document.getElementById('btnUiLimpia');
        if (b) { b.setAttribute('aria-label', 'Ocultar la interfaz'); b.title = 'Ocultar la interfaz'; }
      }
      return;
    }
    if (document.body.classList.contains('ui-trabajando')) {
      temporizadorVolver = setTimeout(function () {
        temporizadorVolver = null;
        document.body.classList.remove('ui-trabajando');
      }, VOLVER_MS);
    }
  }

  /* ---------- minimizar hojas tocando su encabezado ---------- */

  function alClicHoja(e) {
    var cab = e.target && e.target.closest ? e.target.closest('.hoja-cab') : null;
    if (!cab) return;
    // Los botones del encabezado (cerrar, etc.) siguen funcionando igual.
    if (e.target.closest('button, input, select, a, label')) return;
    var hoja = cab.closest('.hoja');
    if (hoja) hoja.classList.toggle('hoja-min');
  }

  /* ---------- inicio ---------- */

  function iniciar() {
    crearBoton();
    actualizarVisibilidad();
    observarPantallas();
    document.addEventListener('pointerdown', alEmpezar, { passive: true });
    document.addEventListener('pointerup', alSoltar, { passive: true });
    document.addEventListener('pointercancel', alSoltar, { passive: true });
    document.addEventListener('click', alClicHoja);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
