// Demo web de Animador para la tienda NEONPLAY.
// Añade el aviso de demo, la llamada a unirse como tester y bloquea la cámara
// con un aviso claro (la captura en vivo va en la app completa).
(function () {
  var FORM_TESTERS = "https://forms.gle/9HgQm34yBg6jcNFn9";
  var TIENDA = "https://ivangl28808-spec.github.io/neonplay-web/";

  // ---------- Proyectos efímeros ----------
  // La app guarda proyectos en IndexedDB ("animador") y datos en claves
  // localStorage "animador.*". En la demo todo eso vive solo durante esta
  // visita: al cerrar o recargar se pierde el trabajo.
  try {
    Object.keys(localStorage)
      .filter(function (clave) { return clave.indexOf("animador.") === 0; })
      .forEach(function (clave) { localStorage.removeItem(clave); });
  } catch (e) { /* almacenamiento no disponible: la demo sigue en memoria */ }

  try {
    var memoriaLocal = new Map();
    var getItemOriginal = Storage.prototype.getItem;
    var setItemOriginal = Storage.prototype.setItem;
    var removeItemOriginal = Storage.prototype.removeItem;
    var esClaveAnimador = function (almacen, clave) {
      return almacen === window.localStorage && String(clave).indexOf("animador.") === 0;
    };
    Storage.prototype.getItem = function (clave) {
      if (esClaveAnimador(this, clave)) {
        return memoriaLocal.has(String(clave)) ? memoriaLocal.get(String(clave)) : null;
      }
      return getItemOriginal.call(this, clave);
    };
    Storage.prototype.setItem = function (clave, valor) {
      if (esClaveAnimador(this, clave)) {
        memoriaLocal.set(String(clave), String(valor));
        return;
      }
      return setItemOriginal.call(this, clave, valor);
    };
    Storage.prototype.removeItem = function (clave) {
      if (esClaveAnimador(this, clave)) {
        memoriaLocal.delete(String(clave));
        return;
      }
      return removeItemOriginal.call(this, clave);
    };
  } catch (e) { /* si no se puede interceptar, las claves ya se limpiaron arriba */ }

  try {
    if (window.indexedDB && IDBFactory.prototype.open) {
      var abrirOriginal = IDBFactory.prototype.open;
      var baseDemo = "animador-demo-" + Date.now() + "-" + Math.random().toString(36).slice(2);
      // Borra proyectos guardados por visitas anteriores de la demo/app web.
      try { indexedDB.deleteDatabase("animador"); } catch (e) {}
      if (indexedDB.databases) {
        indexedDB.databases().then(function (bases) {
          (bases || []).forEach(function (base) {
            var coincidencia = /^animador-demo-(\d+)-/.exec(base.name || "");
            // Solo bases viejas, para no tocar otra pestaña abierta ahora.
            if (coincidencia && Date.now() - Number(coincidencia[1]) > 24 * 60 * 60 * 1000) {
              try { indexedDB.deleteDatabase(base.name); } catch (e) {}
            }
          });
        }).catch(function () {});
      }
      IDBFactory.prototype.open = function (nombre, version) {
        return abrirOriginal.call(this, nombre === "animador" ? baseDemo : nombre, version);
      };
      window.addEventListener("pagehide", function () {
        try { indexedDB.deleteDatabase(baseDemo); } catch (e) {}
      });
    }
  } catch (e) { /* IndexedDB no disponible: la app ya maneja ese caso */ }


  // Sin cámara en la demo: se rechaza antes de pedir permiso y se explica.
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia = function () {
      mostrarAvisoCamara();
      return Promise.reject(new Error("Demo sin cámara: la captura en vivo está en la app completa."));
    };
  }

  var css = document.createElement("style");
  css.textContent =
    "#demo-barra{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--demo-nav,0px) + 8px);z-index:9;display:flex;gap:6px;align-items:center;max-width:calc(100% - 16px);padding:4px 4px 4px 12px;background:rgba(10,16,28,.94);color:#e8f2ff;font:600 13px/1.2 system-ui,sans-serif;border:1px solid #2b4a73;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.4);white-space:nowrap}" +
    "body.ui-en-editor #demo-barra,body.ui-limpia #demo-barra,#demo-barra[hidden]{display:none}" +
    "#demo-barra b{color:#7dd3fc}" +
    "#demo-barra a{background:#0ea5e9;color:#fff;text-decoration:none;font-weight:700;padding:7px 12px;border-radius:999px;min-height:18px}" +
    "#demo-barra button{background:none;border:0;color:#9db8d6;font-size:20px;line-height:1;cursor:pointer;width:32px;height:32px;border-radius:50%}" +
    "#demo-aviso{position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;background:rgba(4,8,16,.72);padding:20px}" +
    "#demo-aviso .caja{max-width:420px;background:#101b2e;color:#e8f2ff;border:1px solid #2b4a73;border-radius:16px;padding:22px;font:15px/1.5 system-ui,sans-serif;text-align:center}" +
    "#demo-aviso h2{margin:0 0 8px;font-size:19px}" +
    "#demo-aviso a{display:inline-block;margin-top:14px;background:#0ea5e9;color:#fff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:999px}" +
    "#demo-aviso .seguir{display:block;margin:12px auto 0;background:none;border:0;color:#9db8d6;cursor:pointer;font-size:14px;text-decoration:underline}";
  document.head.appendChild(css);
  // Sin Ajustes en la demo (no hay nada que configurar en una prueba de navegador).
  css.textContent += "#abrirAjustes,#vistaAjustes{display:none!important}" +
    "#demo-apr-nota{margin:18px 0 8px;padding:14px;border:1px solid #2b4a73;border-radius:14px;background:rgba(14,165,233,.08);font:14px/1.45 system-ui,sans-serif;color:#cfe3f7;text-align:center}" +
    "#demo-apr-nota a{display:inline-block;margin-top:8px;background:#0ea5e9;color:#fff;text-decoration:none;font-weight:700;padding:9px 16px;border-radius:999px}";
  css.textContent += "@media (max-width:420px){#demo-barra .demo-largo{display:none}}";

  var barra = document.createElement("div");
  barra.id = "demo-barra";
  barra.innerHTML =
    "<span><b>Demo</b><span class=\"demo-largo\"> · marca de agua · no guarda</span></span>" +
    '<a href="' + FORM_TESTERS + '" target="_blank" rel="noopener">Probarla completa</a>' +
    '<button aria-label="Cerrar aviso">×</button>';
  barra.querySelector("button").addEventListener("click", function () {
    barra.remove();
    try { sessionStorage.setItem("animadorDemoBarra", "1"); } catch (e) {}
  });

  // La barra se apoya justo encima de la navegación inferior (nunca la tapa)
  // y se oculta dentro de los editores y con la interfaz limpia.
  function colocar() {
    var nav = document.getElementById("navInferior");
    var h = 0;
    if (nav && nav.getClientRects().length) h = nav.getBoundingClientRect().height;
    document.documentElement.style.setProperty("--demo-nav", h + "px");
  }

  var aviso = document.createElement("div");
  aviso.id = "demo-aviso";
  aviso.innerHTML =
    '<div class="caja"><h2 id="demo-aviso-titulo"></h2><p id="demo-aviso-texto"></p>' +
    '<a href="' + FORM_TESTERS + '" target="_blank" rel="noopener">Unirme como tester</a>' +
    '<button class="seguir">Seguir en la demo</button></div>';
  aviso.querySelector(".seguir").addEventListener("click", function () { aviso.style.display = "none"; });

  var ultimoAviso = "";
  var ultimoAvisoEn = 0;
  function mostrar(titulo, texto) {
    var ahora = Date.now();
    if (titulo === ultimoAviso && ahora - ultimoAvisoEn < 1200) return;
    ultimoAviso = titulo;
    ultimoAvisoEn = ahora;
    aviso.querySelector("#demo-aviso-titulo").textContent = titulo;
    aviso.querySelector("#demo-aviso-texto").textContent = texto;
    aviso.style.display = "flex";
  }
  function mostrarAvisoCamara() {
    mostrar("La cámara va en la app completa",
      "En esta demo puedes dibujar cuadro por cuadro, hacer pixel art, moldear y animar personajes 3D. La captura en vivo con tu cámara está en la app completa: únete como tester y pruébala en tu teléfono.");
  }
  function mostrarAvisoExportar() {
    mostrar("Exporta sin marca en la app completa",
      "En la demo, el GIF, el vídeo y las imágenes salen con la marca «Hecho con Animador». Los archivos de modelo o datos (GLB, BVH, OBJ, STL, copias y pinceles) no se pueden exportar aquí. En la app completa exportas todo sin marca y guardas tus proyectos.");
  }
  function mostrarAvisoModelos() {
    mostrar("Tus modelos van en la app completa",
      "En esta demo solo puedes usar los personajes de ejemplo. Cargar modelos o animaciones propios (OBJ, GLB, GLTF, VRM, FBX o BVH) está en la app completa: únete como tester y pruébala en tu teléfono.");
  }
  function mostrarAvisoCopia() {
    mostrar("Los proyectos se guardan en la app completa",
      "Esta demo no guarda proyectos ni restaura copias: al cerrar o recargar se pierde tu trabajo. En la app completa tus proyectos quedan guardados en tu teléfono.");
  }

  // ---------- Exportaciones ----------
  // GIF, vídeo, PNG/JPG/WebP y el JSON de datos que acompaña a una hoja de
  // sprites salen (los visuales ya llevan marca desde exportar.js). Todo lo
  // demás que la app intenta descargar o compartir se bloquea con aviso.
  function extension(nombre) {
    var coincidencia = /\.([a-z0-9]+)$/i.exec(String(nombre || "").trim());
    return coincidencia ? coincidencia[1].toLowerCase() : "";
  }
  function exportacionPermitida(nombre, tipo) {
    var ext = extension(nombre);
    if (["gif", "png", "jpg", "jpeg", "webp", "mp4", "webm", "mov"].indexOf(ext) >= 0) return true;
    if (ext === "json") {
      // Solo el JSON de metadatos de sprites; no pinceles ni copias.
      return !/\.pincel\.json$/i.test(nombre) && !/^animador-copia-/i.test(nombre);
    }
    if (!ext && /^(image|video)\//.test(tipo || "")) return true;
    return false;
  }

  try {
    var clicOriginal = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && !exportacionPermitida(this.download, "")) {
        mostrarAvisoExportar();
        return;
      }
      return clicOriginal.call(this);
    };
    document.addEventListener("click", function (evento) {
      var enlace = evento.target.closest && evento.target.closest("a[download]");
      if (enlace && !exportacionPermitida(enlace.getAttribute("download"), "")) {
        evento.preventDefault();
        evento.stopPropagation();
        mostrarAvisoExportar();
      }
    }, true);
  } catch (e) { /* sin interceptación de descargas en este navegador */ }

  try {
    if (navigator.share) {
      var compartirOriginal = navigator.share.bind(navigator);
      navigator.share = function (datos) {
        var archivos = (datos && datos.files) || [];
        var bloqueado = archivos.some(function (archivo) {
          return !exportacionPermitida(archivo.name, archivo.type);
        });
        if (bloqueado) {
          mostrarAvisoExportar();
          return Promise.resolve();
        }
        return compartirOriginal(datos);
      };
    }
  } catch (e) { /* compartir no disponible o no interceptable */ }

  // ---------- Importar modelos propios ----------
  var EXT_MODELO = ["glb", "gltf", "vrm", "fbx", "obj", "mtl", "bin", "bvh"];
  function aceptaModelos(accept) {
    var texto = String(accept || "").toLowerCase();
    return EXT_MODELO.some(function (ext) { return texto.indexOf("." + ext) >= 0; }) ||
      texto.indexOf("model/") >= 0;
  }
  function esCopiaSeguridad(input) {
    return String(input.accept || "").toLowerCase().indexOf(".json") >= 0 &&
      !input.id; // el input de restaurar copia se crea sin id; el de pinceles sí tiene
  }
  function bloquearEntradaArchivo(input) {
    if (!input || input.type !== "file") return false;
    if (input.id === "tArchivo" || input.id === "eImportar" || aceptaModelos(input.accept)) {
      mostrarAvisoModelos();
      return true;
    }
    if (esCopiaSeguridad(input)) {
      mostrarAvisoCopia();
      return true;
    }
    return false;
  }

  try {
    var clicInputOriginal = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (bloquearEntradaArchivo(this)) return;
      return clicInputOriginal.call(this);
    };
  } catch (e) { /* el aviso por botón/cambio sigue cubriendo la ruta normal */ }

  document.addEventListener("click", function (evento) {
    var boton = evento.target.closest &&
      evento.target.closest("button, [role='button'], .menu-opciones > *, .tarjeta, .opcion");
    if (!boton) return;
    var texto = (boton.textContent || "").replace(/\s+/g, " ").trim();
    var formato3d = document.querySelector("#tFormatos .formato.activo");
    var exportaBloqueado =
      boton.id === "edExportar" ||
      (boton.id === "tHacerExport" && formato3d &&
        ["glb", "modelo", "bvh", "obj", "stl"].indexOf(formato3d.dataset.formato) >= 0) ||
      /^(glb\b|obj con colores|stl para imprimir)/i.test(texto);
    if (exportaBloqueado) {
      evento.preventDefault();
      evento.stopPropagation();
      mostrarAvisoExportar();
    } else if (boton.id === "tCargarVacio" || boton.id === "tImportarAnim" ||
        /^(importar (un )?modelo|cambiar de modelo|importar una animación|cargar mi modelo)/i.test(texto)) {
      evento.preventDefault();
      evento.stopPropagation();
      mostrarAvisoModelos();
    } else if (/^(restaurar una copia|copia de seguridad de todo)/i.test(texto)) {
      evento.preventDefault();
      evento.stopPropagation();
      mostrarAvisoCopia();
    }
  }, true);

  document.addEventListener("change", function (evento) {
    var input = evento.target;
    if (!input || input.type !== "file" || !input.files || !input.files.length) return;
    var archivos = Array.prototype.slice.call(input.files);
    if (archivos.some(function (archivo) { return EXT_MODELO.indexOf(extension(archivo.name)) >= 0; })) {
      evento.preventDefault();
      evento.stopPropagation();
      input.value = "";
      mostrarAvisoModelos();
    }
  }, true);

  ["dragover", "drop"].forEach(function (tipoEvento) {
    document.addEventListener(tipoEvento, function (evento) {
      var archivos = evento.dataTransfer && evento.dataTransfer.files;
      if (!archivos || !archivos.length) return;
      var hayModelo = Array.prototype.some.call(archivos, function (archivo) {
        return EXT_MODELO.indexOf(extension(archivo.name)) >= 0;
      });
      if (hayModelo) {
        evento.preventDefault();
        evento.stopPropagation();
        if (tipoEvento === "drop") mostrarAvisoModelos();
      }
    }, true);
  });

  // Aprender limitado: un tutorial por modo y sin la guía larga de referencia.
  // La app completa trae todos los tutoriales, el curso en 5 niveles y la guía.
  var limitando = false;
  function limitarAprender() {
    var cuerpo = document.getElementById("aprCuerpo");
    if (!cuerpo || limitando) return;
    // Ya recortado (la nota va al final): evita repetir al reaccionar a nuestros propios cambios.
    if (document.getElementById("demo-apr-nota")) return;
    limitando = true;
    try {
      var hijos = Array.prototype.slice.call(cuerpo.children);
      var fin = false, grupo = null, vistos = 0;
      hijos.forEach(function (el) {
        if (el.tagName === "H2") {
          grupo = el; vistos = 0;
        }
        // La guía larga de referencia (desplegables) va solo en la app completa.
        if (el.tagName === "DETAILS") { el.remove(); return; }
        if (el.classList && el.classList.contains("tuto-carta")) {
          vistos++;
          var esIntro = /conoce el estudio/i.test(el.textContent); // habla de Ajustes
          if (vistos > 1 || esIntro) el.remove();
        }
      });
      // Quita títulos que se quedaron sin tutoriales.
      Array.prototype.slice.call(cuerpo.querySelectorAll("h2")).forEach(function (h) {
        var sig = h.nextElementSibling;
        if (h.textContent.trim() !== "Tutoriales interactivos" && (!sig || sig.tagName === "H2")) h.remove();
      });
      var n = document.createElement("div");
      n.id = "demo-apr-nota";
      n.innerHTML = "En la demo ves un tutorial de cada modo. La app completa trae todos los tutoriales, el curso de personaje anime en 5 niveles y la guía de consulta.<br>" +
        '<a href="' + FORM_TESTERS + '" target="_blank" rel="noopener">Unirme como tester</a>';
      cuerpo.appendChild(n);
    } finally { limitando = false; }
  }

  function montar() {
    var cerrada = false;
    try { cerrada = sessionStorage.getItem("animadorDemoBarra") === "1"; } catch (e) {}
    if (!cerrada) document.body.appendChild(barra);
    colocar();
    var cu = document.getElementById("aprCuerpo");
    if (cu && typeof MutationObserver !== "undefined") {
      new MutationObserver(function () { limitarAprender(); }).observe(cu, { childList: true });
    }
    window.addEventListener("resize", colocar);
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(colocar).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["hidden", "class"] });
    }
    document.body.appendChild(aviso);
    // Tras 3 minutos de uso, invitación una sola vez (sin bloquear el trabajo).
    setTimeout(function () {
      if (sessionStorage.getItem("animadorDemoCta")) return;
      sessionStorage.setItem("animadorDemoCta", "1");
      mostrar("¿Te está gustando Animador?",
        "Esto es solo la demo en el navegador: exporta con marca de agua y no guarda tus proyectos. La app completa añade captura en vivo con la cámara, tus propios modelos, guardado en el teléfono y exportación sin marca. Únete como tester desde la tienda NEONPLAY.");
    }, 3 * 60 * 1000);
  }
  if (document.body) montar();
  else document.addEventListener("DOMContentLoaded", montar);
})();
