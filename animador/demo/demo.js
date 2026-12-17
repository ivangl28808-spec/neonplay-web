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

  function montar() {
    var cerrada = false;
    try { cerrada = sessionStorage.getItem("animadorDemoBarra") === "1"; } catch (e) {}
    if (!cerrada) document.body.appendChild(barra);
    colocar();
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
