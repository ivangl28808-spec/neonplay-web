// Demo web de Animador para la tienda NEONPLAY.
// Añade el aviso de demo, la llamada a unirse como tester y bloquea la cámara
// con un aviso claro (la captura en vivo va en la app completa).
(function () {
  var FORM_TESTERS = "https://forms.gle/9HgQm34yBg6jcNFn9";
  var TIENDA = "https://ivangl28808-spec.github.io/neonplay-web/";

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
    "<span><b>Demo</b><span class=\"demo-largo\"> · sin cámara</span></span>" +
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

  function mostrar(titulo, texto) {
    aviso.querySelector("#demo-aviso-titulo").textContent = titulo;
    aviso.querySelector("#demo-aviso-texto").textContent = texto;
    aviso.style.display = "flex";
  }
  function mostrarAvisoCamara() {
    mostrar("La cámara va en la app completa",
      "En esta demo puedes dibujar cuadro por cuadro, hacer pixel art, moldear y animar personajes 3D. La captura en vivo con tu cámara está en la app completa: únete como tester y pruébala en tu teléfono.");
  }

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
        "Esto es solo la demo en el navegador. La app completa añade captura en vivo con la cámara, avatar que te copia y guardado de tus proyectos en el teléfono. Únete como tester desde la tienda NEONPLAY.");
    }, 3 * 60 * 1000);
  }
  if (document.body) montar();
  else document.addEventListener("DOMContentLoaded", montar);
})();
