// Tutoriales interactivos: resaltan el botón que toca, explican qué hace y avanzan solos
// cuando haces lo que piden (la app avisa con eventos 'tuto'). Siempre se puede saltar un paso.

const $ = (s) => document.querySelector(s);
let ctx = null, tuto = null, paso = 0, temporizador = 0, desplazado = -1;

export function iniciarTutoriales(c) {
  ctx = c;
  document.addEventListener('tuto', (e) => {
    if (!tuto) return;
    const p = tuto.pasos[paso];
    if (p?.espera && (p.espera === e.detail || (Array.isArray(p.espera) && p.espera.includes(e.detail)))) setTimeout(() => siguiente(), p.retraso ?? 450);
  });
  $('#tutoSiguiente').addEventListener('click', () => siguiente());
  $('#tutoAtras').addEventListener('click', () => irPaso(paso - 1));
  $('#tutoSalir').addEventListener('click', () => terminar(false));
  addEventListener('resize', colocar);
}

export const tutorialActivo = () => !!tuto;

export async function empezarTutorial(id) {
  const t = TUTORIALES[id];
  if (!t) return;
  terminar(false);
  if (t.preparar) await t.preparar(ctx);
  tuto = { id, ...t };
  $('#tutorial').hidden = false;
  irPaso(0);
  temporizador = setInterval(colocar, 350);
}

export function terminar(completado) {
  if (!tuto) return;
  if (completado) localStorage.setItem('animador.tutoHecho.' + tuto.id, '1');
  tuto = null;
  clearInterval(temporizador);
  $('#tutorial').hidden = true;
}

async function irPaso(n) {
  if (!tuto) return;
  paso = Math.max(0, Math.min(tuto.pasos.length - 1, n));
  desplazado = -1;
  const p = tuto.pasos[paso];
  if (p.espera) ctx.parar?.(); // si algo se quedó reproduciendo, el paso no se traba
  if (p.antes) await p.antes(ctx);
  // si lo que hay que tocar está fuera del panel abierto, el panel se cierra para que no lo tape
  const objetivo = p.foco && document.querySelector(p.foco);
  if (objetivo && !objetivo.closest('.hoja')) document.querySelectorAll('.hoja:not([hidden]) .cerrar').forEach((b) => b.click());
  $('#tutoPaso').textContent = `${tuto.nombre} · ${paso + 1} de ${tuto.pasos.length}`;
  $('#tutoTitulo').textContent = p.titulo;
  $('#tutoTexto').innerHTML = p.texto;
  $('#tutoProgreso').style.width = ((paso + 1) / tuto.pasos.length) * 100 + '%';
  $('#tutoAtras').style.visibility = paso ? '' : 'hidden';
  const ultimo = paso === tuto.pasos.length - 1;
  $('#tutoSiguiente').textContent = ultimo ? 'Terminar' : p.espera ? 'Saltar paso' : 'Siguiente';
  $('#tutoSiguiente').className = 'boton' + (p.espera ? '' : ' principal');
  $('#tutoEspera').textContent = p.espera ? '👉 Hazlo para seguir' : '';
  colocar();
}

function siguiente() {
  if (!tuto) return;
  if (paso >= tuto.pasos.length - 1) { terminar(true); ctx.alTerminar?.(); return; }
  irPaso(paso + 1);
}

// Coloca el foco sobre el elemento y tapa el resto (solo se puede tocar lo resaltado y la tarjeta)
function colocar() {
  if (!tuto) return;
  const p = tuto.pasos[paso];
  const el = p.foco && [...document.querySelectorAll(p.foco)].find((x) => x.offsetParent !== null || x.getClientRects().length);
  const W = innerWidth, H = innerHeight;
  const tapas = {};
  document.querySelectorAll('.tuto-tapa').forEach((t) => { tapas[t.dataset.l] = t.style; });
  const foco = $('#tutoFoco').style;
  const tarjeta = $('#tutoTarjeta');
  if (!el) {
    Object.assign(tapas.arriba, { left: 0, top: 0, width: W + 'px', height: H + 'px' });
    for (const l of ['abajo', 'izq', 'der']) tapas[l].height = '0px';
    foco.display = 'none';
    tarjeta.style.top = 'auto'; tarjeta.style.bottom = `calc(16px + env(safe-area-inset-bottom, 0px))`;
    return;
  }
  if (desplazado !== paso) { desplazado = paso; el.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  const r = el.getBoundingClientRect(), m = 6;
  const x0 = Math.max(0, r.left - m), y0 = Math.max(0, r.top - m), x1 = Math.min(W, r.right + m), y1 = Math.min(H, r.bottom + m);
  Object.assign(tapas.arriba, { left: 0, top: 0, width: W + 'px', height: y0 + 'px' });
  Object.assign(tapas.abajo, { left: 0, top: y1 + 'px', width: W + 'px', height: Math.max(0, H - y1) + 'px' });
  Object.assign(tapas.izq, { left: 0, top: y0 + 'px', width: x0 + 'px', height: (y1 - y0) + 'px' });
  Object.assign(tapas.der, { left: x1 + 'px', top: y0 + 'px', width: Math.max(0, W - x1) + 'px', height: (y1 - y0) + 'px' });
  Object.assign(foco, { display: '', left: x0 + 'px', top: y0 + 'px', width: (x1 - x0) + 'px', height: (y1 - y0) + 'px' });
  // la tarjeta va donde no tape lo resaltado
  const alto = tarjeta.offsetHeight || 180;
  if (y0 > alto + 24) { tarjeta.style.bottom = 'auto'; tarjeta.style.top = Math.max(12, y0 - alto - 14) + 'px'; }
  else if (H - y1 > alto + 24) { tarjeta.style.top = (y1 + 14) + 'px'; tarjeta.style.bottom = 'auto'; }
  else { tarjeta.style.top = 'auto'; tarjeta.style.bottom = `calc(12px + env(safe-area-inset-bottom, 0px))`; }
}

// ---------------------------------------------------------------- contenido
export const TUTORIALES = {
  primerVideo: {
    nombre: 'Tu primer vídeo en 2 minutos', icono: 'curso', duracion: '2 min', modo: 'app', grupo: 'Empieza aquí',
    descripcion: 'Elige un personaje, ponlo en movimiento y compártelo como vídeo. Sin dibujar nada.',
    preparar: (c) => c.crear3D('Mi primer vídeo'),
    pasos: [
      { titulo: 'Un vídeo sin dibujar nada', texto: 'Vas a elegir un personaje, ponerlo en movimiento y mandarlo como vídeo. Son 4 toques.' },
      { titulo: '1 · Elige un personaje', texto: 'Toca <b>Muñeco de ejemplo</b>.', foco: '#tEjemplo', espera: 'modelo3d' },
      { titulo: '2 · Ponlo en movimiento', texto: 'Lo hago yo: tu personaje respira y parpadea. Si quieres otro movimiento, lo cambias después desde el menú.', antes: (c) => c.darVida?.() },
      { titulo: '3 · Abre Exportar', texto: 'Toca el botón de <b>exportar</b>.', foco: '#tExportar', espera: 'hoja:tHojaExportar' },
      { titulo: '4 · Compártelo', texto: 'Toca <b>Compartir vídeo en un toque</b>: se graba el vídeo y se abre el menú de compartir (WhatsApp, etc.).', foco: '#tCompartirRapido', espera: 'compartir:rapido', retraso: 600 },
      { titulo: '¡Ya tienes tu primer vídeo!', texto: 'Para más: en <b>Aprender</b> hay un tutorial por cada modo. También puedes elegir un personaje distinto en «Empieza aquí» o cambiar su movimiento con la biblioteca de animaciones.' },
    ],
  },
  poses3d: {
    nombre: 'Posar rápido: biblioteca de poses, luz y calco', icono: 'mano', duracion: '3 min', modo: '3d', grupo: 'Animación 3D',
    descripcion: 'Poses listas, espejo, giro preciso, manos, luz y sombras, estilo maniquí y calcar el 3D para dibujar en 2D.',
    preparar: (c) => c.crear3D('Práctica de poses'),
    pasos: [
      { titulo: 'Posar sin esfuerzo', texto: 'Herramientas para conseguir poses rápido y usarlas de referencia para dibujar o animar (como en las apps de poses para artistas).' },
      { titulo: 'Un personaje', texto: 'Toca <b>Muñeco de ejemplo</b>.', foco: '#tEjemplo', espera: 'modelo3d' },
      { titulo: 'Poses', texto: 'Toca el botón de la <b>mano</b> en la columna derecha.', foco: '#tAyudas [data-t="poses"]', espera: 'hoja:tHojaPose' },
      { titulo: 'Biblioteca', texto: 'Toca <b>Guardia de pelea</b>: la pose se pone en este fotograma como clave.', foco: '#tPoseCuerpo [data-pose="guardia"]', espera: 'pose3d:lista' },
      { titulo: 'Espejo', texto: 'Toca <b>Pose en espejo</b>: cambia izquierda por derecha (ideal para el otro paso de un ciclo).', foco: '#tPoseCuerpo .fila-botones .boton:nth-child(1)', espera: 'pose3d:espejo' },
      { titulo: 'Guarda las tuyas', texto: '<b>Guardar esta pose</b> la añade a «Mis poses» para usarla en cualquier fotograma u otro personaje. Más abajo: <b>giro preciso</b> con deslizadores y <b>manos</b> (abierta, puño, señalar) en modelos con dedos.', foco: '#tPoseCuerpo' },
      { titulo: 'Escena', texto: 'Cierra el panel y toca la <b>bombilla</b>.', foco: '#tAyudas [data-t="escena"]', espera: 'hoja:tHojaEscena' },
      { titulo: 'Estilo maniquí', texto: 'Toca <b>Maniquí</b>: modelo gris, perfecto como referencia de dibujo.', foco: '#tEscenaCuerpo .segmentos', espera: 'escena3d:maniqui' },
      { titulo: 'Luz y lente', texto: 'Mueve la <b>dirección</b> y la <b>altura de la luz</b>, activa <b>sombras reales</b> y cambia la <b>lente</b> para exagerar la perspectiva. También puedes guardar cámaras.', foco: '#tEscenaCuerpo' },
      { titulo: 'Calcar en 2D', texto: 'En <b>Exportar → Calcar en 2D</b> cada fotograma 3D pasa a una capa de referencia de una animación cuadro por cuadro, para dibujar encima a tu estilo.', foco: '#tExportar' },
      { titulo: '¡Listo!', texto: 'Combina poses de la biblioteca en distintos fotogramas: el movimiento intermedio sale solo.' },
    ],
  },
  animarEscultura: {
    nombre: 'Ponle huesos a tu escultura y anímala', icono: 'hueso', duracion: '5 min', modo: '3d', grupo: 'Esculpir en 3D',
    descripcion: 'Esqueleto con plantilla, ajustar articulaciones, pesos, probar y animar con claves o movimientos automáticos.',
    preparar: (c) => c.crearEscultura('Personaje para animar', 'cuerpo'),
    pasos: [
      { titulo: 'Huesos', texto: 'Para mover una escultura le ponemos un <b>esqueleto</b>: cada hueso arrastra la parte del modelo que tiene cerca (eso son los <b>pesos</b>).' },
      { titulo: 'Modo huesos', texto: 'Toca <b>Huesos</b>.', foco: '#eRig', espera: 'rig:entrar' },
      { titulo: 'Plantilla', texto: 'Elige <b>Humano</b>: se coloca un esqueleto del tamaño de tu escultura.', foco: '#eHojaCuerpo .px-grid', espera: 'rig:plantilla' },
      { titulo: 'Ajusta las articulaciones', texto: 'Cada bolita es una articulación. Arrastra una (un codo o una rodilla) al centro de su zona: la del otro lado se mueve en espejo. Gira la cámara tocando fuera del modelo para verlo de lado.', foco: '#eZona', espera: 'rig:mover', retraso: 900 },
      { titulo: 'Ver pesos', texto: 'Toca <b>Ver pesos</b>: en rojo lo que mueve el hueso elegido, en azul lo que no.', foco: '#eRigVer', espera: 'rig:ver' },
      { titulo: 'Elige otro hueso', texto: 'Toca la bolita de un brazo o una pierna para ver sus pesos.', foco: '#eZona', espera: 'rig:elegir' },
      { titulo: 'Arreglar pesos', texto: 'Si un hueso arrastra lo que no debe, usa <b>Pintar peso</b> (suma) o con <b>−</b> resta. <b>Auto pesos</b> los recalcula.', foco: '#eRigPintar' },
      { titulo: 'Prueba', texto: 'Toca <b>Probar</b>: el hueso elegido se mueve para que veas cómo se deforma.', foco: '#eRigProbar', espera: 'rig:probar', retraso: 1800 },
      { titulo: 'A animar', texto: 'Toca <b>Animar</b>: se abre el editor de animación 3D con tu escultura y su esqueleto.', foco: '#eRigAnimar', antes: (c) => c.parar?.(), espera: 'abrir3d' },
      { titulo: 'Posar', texto: 'Toca una esfera (articulación) y arrástrala para posar. Cada pose en un fotograma distinto crea una <b>clave</b>; el movimiento intermedio sale solo.', foco: '#tZona', espera: 'pose3d', retraso: 900 },
      { titulo: 'Movimientos automáticos', texto: 'Toca la <b>varita</b>.', foco: '#tMovs', espera: 'hoja:tHojaMovs' },
      { titulo: 'Elige uno', texto: 'Con el esqueleto humano funcionan <b>Caminar</b>, <b>Correr</b>, <b>Saludar</b>… Con colas y tentáculos usa <b>Ondear</b>.', foco: '#tListaMovs', espera: 'movimiento3d' },
      { titulo: 'Reproduce', texto: 'Toca <b>reproducir</b>.', foco: '#tPlay', espera: 'reproducir3d', retraso: 2500 },
      { titulo: '¡Tu escultura se mueve!', texto: 'En el botón de ayuda (i) tienes «Volver a la escultura» para retocar la forma o los huesos: al volver a Animar, tus claves se conservan si los huesos se llaman igual. Exporta a GLB animado para tu juego.' },
    ],
  },
  esculpir: {
    nombre: 'Esculpir un modelo desde cero', icono: 'mano', duracion: '5 min', modo: '3d', grupo: 'Esculpir en 3D',
    descripcion: 'Pinceles de arcilla, simetría, agarrar, máscara, añadir formas, remallar y pintar.',
    preparar: (c) => c.crearEscultura('Mi primera escultura', 'esfera'),
    pasos: [
      { titulo: 'Esculpir', texto: 'Es como modelar plastilina: partes de una esfera y la deformas con <b>pinceles</b>. Con un dedo sobre el modelo esculpes; fuera del modelo giras la cámara; con dos dedos acercas y mueves.' },
      { titulo: 'Tamaño y fuerza', texto: 'Las barras de la izquierda son el <b>tamaño</b> del pincel (arriba) y su <b>fuerza</b> (abajo).', foco: '#eRadio' },
      { titulo: 'Simetría', texto: 'La simetría X está encendida: lo que hagas en un lado se copia en el otro. Perfecto para caras y cuerpos.', foco: '#eSimetria' },
      { titulo: 'Dibujar', texto: 'Con <b>Dibujar</b> pasa el dedo por la esfera: levanta la superficie.', foco: '#eZona', espera: 'esculpir:dibujar', retraso: 900 },
      { titulo: 'Restar', texto: 'Toca <b>+</b> para cambiar a <b>−</b>: el pincel hunde en vez de levantar (cuencas de ojos, bocas). Vuelve a tocar para sumar.', foco: '#eRestar' },
      { titulo: 'Agarrar', texto: 'Elige <b>Agarrar</b>.', foco: '#ePinceles [data-pincel="agarrar"]', espera: 'pincel3d:agarrar' },
      { titulo: 'Estira', texto: 'Arrastra desde el modelo: estira una zona entera. Así se sacan narices, orejas o hocicos.', foco: '#eZona', espera: 'esculpir:agarrar', retraso: 900 },
      { titulo: 'Suavizar', texto: 'Elige <b>Suavizar</b> y pasa el dedo por los bultos para relajarlos.', foco: '#ePinceles [data-pincel="suavizar"]', espera: 'pincel3d:suavizar' },
      { titulo: 'Suaviza', texto: 'Pasa el dedo por la zona que estiraste.', foco: '#eZona', espera: 'esculpir:suavizar', retraso: 900 },
      { titulo: 'Añadir formas', texto: 'Toca <b>Añadir forma</b> para pegar una pieza (un cuerno, un brazo…).', foco: '#eFormas', espera: 'eHoja:Añadir forma' },
      { titulo: 'Elige una', texto: 'Toca <b>Cápsula</b>.', foco: '#eHojaCuerpo .px-carta:nth-child(4)', espera: 'esculpir:forma' },
      { titulo: 'Colócala', texto: 'Arrástrala con el dedo hasta que toque la esfera. Con + y − cambias su tamaño y con ↻ la giras. Toca <b>✓</b>.', foco: '#eBarraForma' },
      { titulo: 'Fundir', texto: 'Toca <b>Malla</b>.', foco: '#eMalla', antes: (c) => document.querySelector('#eFormaListo:not([hidden])')?.click(), espera: 'eHoja:Malla' },
      { titulo: 'Remallar', texto: 'Toca <b>Medio</b> en «Remallar»: las piezas se funden en una sola y los triángulos se reparten parejos.', foco: '#eHojaCuerpo .segmentos', espera: 'esculpir:remallar' },
      { titulo: 'Más pinceles', texto: '<b>Arcilla</b> añade capas planas, <b>Inflar</b> hincha, <b>Aplanar</b> allana, <b>Pellizcar</b> afila bordes, <b>Cincel</b> hace arrugas y <b>Capa</b> sube placas a una altura fija.', foco: '#ePinceles' },
      { titulo: 'Máscara', texto: 'Con el pincel <b>Máscara</b> proteges zonas (se ven oscuras). En el botón <b>Máscara</b> de abajo la inviertes o <b>extruyes</b> lo no enmascarado.', foco: '#eMascaraOps' },
      { titulo: 'Detalle', texto: 'Cuando la forma general esté bien, <b>Malla → Subdividir</b> multiplica los triángulos para esculpir detalles finos. Regla: forma grande primero, detalle al final.' },
      { titulo: 'Color y exportar', texto: 'El pincel <b>Pintar</b> colorea (tócalo otra vez para elegir color). En <b>Exportar</b>: GLB para juegos, OBJ para Blender, STL para impresoras 3D, o «Usar en animación 3D».', foco: '#eExportar' },
      { titulo: '¡Ya esculpes!', texto: 'En «Bocetos → Esculpir» tienes bases de cabeza, cuerpo humano y cuadrúpedo para empezar más rápido.' },
    ],
  },
  curso: {
    nombre: 'Curso de la app: conoce el estudio', icono: 'curso', duracion: '2 min', modo: 'app', grupo: 'Empieza aquí',
    descripcion: 'Los 4 modos, la biblioteca de bocetos, Aprender y los Ajustes con temas.',
    preparar: (c) => c.irInicio(),
    pasos: [
      { titulo: 'Bienvenido al estudio', texto: 'Animador tiene <b>4 formas de animar</b>, separadas para que cada proyecto quede en su sitio: <b>cuadro por cuadro</b>, <b>pixel art</b>, <b>marioneta con huesos</b> y <b>3D</b>.' },
      { titulo: 'Los modos', texto: 'Arriba eliges el modo. Cada uno tiene su lista de proyectos. Toca <b>Pixel art</b>.', foco: '#modos [data-modo="pixel"]', espera: 'modo:pixel' },
      { titulo: 'Crear', texto: 'Con este botón empiezas un proyecto vacío del modo elegido.', foco: '#nuevoProyecto' },
      { titulo: 'Bocetos', texto: 'La <b>biblioteca de bocetos</b> tiene bases vacías, básicas y complejas (personajes y modelos CC0) para dibujar encima. Tócala.', foco: '#abrirBocetos', espera: 'bocetos' },
      { titulo: 'Vacíos, básicos y complejos', texto: 'Cambia de grupo arriba. Al tocar un boceto se crea un proyecto con él. Toca <b>Siguiente</b> para seguir.', foco: '#dialogoBocetos' },
      { titulo: 'Tutorial del modo', texto: 'Cada modo tiene su tutorial interactivo en este botón.', foco: '#tutoModo', antes: (c) => c.cerrarDialogo() },
      { titulo: 'Aprender', texto: 'Aquí están el curso, todos los tutoriales y la guía de cada herramienta, filtrados por modo. Tócalo.', foco: '#navInferior [data-vista="aprender"]', espera: 'vista:aprender' },
      { titulo: 'Ajustes', texto: 'Ahora toca <b>Ajustes</b>.', foco: '#navInferior [data-vista="ajustes"]', espera: 'vista:ajustes' },
      { titulo: 'Temas', texto: 'Elige un tema: <b>Mesa de luz</b> es el de la app (como la mesa iluminada donde los animadores calcan). Hay claros, oscuros, anime, neón, pixel y alto contraste.', foco: '.aj-temas' },
      { titulo: 'A tu gusto', texto: 'Más abajo: tamaño de la interfaz, modo <b>zurdo</b>, nombres bajo los iconos, gestos, valores por defecto de cada modo y la <b>copia de seguridad</b> de tus proyectos.' },
      { titulo: '¡Listo!', texto: 'Vuelve a <b>Estudio</b> y empieza por el tutorial del modo que más te guste.' },
    ],
  },
  pixel1: {
    nombre: 'Tu primer sprite pixel art', icono: 'pixel', duracion: '3 min', modo: 'pixel', grupo: 'Pixel art',
    descripcion: 'Lápiz pixel perfect, paleta, cubeta, contorno automático y exportar nítido.',
    preparar: (c) => c.crearPixel('Mi primer sprite', 16, 16),
    pasos: [
      { titulo: 'Pixel art', texto: 'Cada cuadrito es un <b>pixel</b>. Un lienzo de 16×16 es el tamaño de un objeto en un juego retro. Pocas piezas, mucha intención.' },
      { titulo: 'Dibuja', texto: 'Con el <b>lápiz</b> dibuja el borde de algo sencillo (una manzana, una gema…). El modo <b>pixel perfect</b> quita las esquinas dobles de las líneas.', foco: '#pxZona', espera: 'pxPintar', retraso: 900 },
      { titulo: 'La paleta', texto: 'Abajo está tu <b>paleta limitada</b>. Toca otro color.', foco: '#pxPaleta', espera: 'pxColor' },
      { titulo: 'Cubeta', texto: 'Toca la <b>cubeta</b>.', foco: '[data-px="cubeta"]', espera: 'pxHerr:cubeta' },
      { titulo: 'Rellena', texto: 'Toca dentro de tu dibujo para rellenarlo. (Si se sale, el borde tiene un hueco: tócalo con dos dedos para deshacer).', foco: '#pxZona', espera: 'pxRelleno' },
      { titulo: 'Más herramientas', texto: 'Toca <b>Más</b>.', foco: '[data-px="mas"]', espera: 'pxHoja:Más herramientas' },
      { titulo: 'Automático', texto: 'Toca <b>Automático</b>.', foco: '#pxHojaCuerpo .px-carta:nth-child(4)', espera: 'pxHoja:Herramientas automáticas' },
      { titulo: 'Contorno', texto: 'Elige antes un color oscuro si quieres. Toca <b>Contorno</b>: rodea tu dibujo con una línea de 1 pixel.', foco: '#pxHojaCuerpo .px-carta:nth-child(1)', espera: 'pxContorno' },
      { titulo: 'Zoom', texto: 'Pellizca con dos dedos para acercarte y arrastra para moverte. El porcentaje de arriba encuadra de nuevo.' },
      { titulo: 'Exporta', texto: 'Toca <b>Exportar</b>: eliges la escala (×8 = 128×128) y los pixeles salen nítidos, sin difuminar.', foco: '#pxExportar', espera: 'pxHoja:Exportar' },
      { titulo: '¡Tu primer sprite!', texto: 'Siguiente: «Animar un sprite». Truco profesional: limita la paleta a 4-8 colores por objeto.' },
    ],
  },
  pixel2: {
    nombre: 'Animar un sprite', icono: 'play', duracion: '3 min', modo: 'pixel', grupo: 'Pixel art',
    descripcion: 'Fotogramas, papel cebolla, duración por fotograma y animaciones automáticas.',
    preparar: (c) => c.crearPixel('Sprite animado', 32, 32),
    pasos: [
      { titulo: 'Animación pixel', texto: 'Los juegos usan ciclos cortos: <b>2 a 8 fotogramas</b>. Vamos a hacer uno.' },
      { titulo: 'Dibuja un personaje', texto: 'Dibuja una figura simple (un muñeco, un slime…).', foco: '#pxZona', espera: 'pxPintar', retraso: 1500 },
      { titulo: 'Duplica', texto: 'Toca <b>duplicar fotograma</b>: copia el dibujo para cambiar solo lo que se mueve.', foco: '#pxFotoDup', espera: 'pxFotoDup' },
      { titulo: 'Papel cebolla', texto: 'El fotograma anterior se ve en <b>rojo</b>. Cambia algo (mueve un brazo, aplasta el slime…).', foco: '#pxZona', espera: 'pxPintar', retraso: 1200 },
      { titulo: 'Reproduce', texto: 'Toca <b>reproducir</b>.', foco: '#pxPlay', espera: 'pxPlay', retraso: 2000 },
      { titulo: 'Duración', texto: 'Mantén pulsado un fotograma de la tira para darle <b>duración ×2, ×3 o ×4</b>: así haces pausas sin copiar fotogramas (el «timing»).', foco: '#pxTira' },
      { titulo: 'Animación automática', texto: 'Toca <b>Más</b> → <b>Automático</b>: «Respirar» crea un reposo, «Rebote» un salto, «Desplazar en bucle» agua o nubes y «Parpadeo» un brillo.', foco: '[data-px="mas"]', espera: 'pxHoja:Más herramientas' },
      { titulo: 'Automático', texto: 'Toca <b>Automático</b>.', foco: '#pxHojaCuerpo .px-carta:nth-child(4)', espera: 'pxHoja:Herramientas automáticas' },
      { titulo: 'Respirar', texto: 'Toca <b>Respirar</b>.', foco: '#pxHojaCuerpo .px-carta:nth-child(5)', espera: 'pxAnimAuto' },
      { titulo: 'Velocidad', texto: 'Con el botón de <b>fps</b> cambias la velocidad. Para sprites, 6-10 fps suele quedar bien.', foco: '#pxFps' },
      { titulo: '¡Animado!', texto: 'Exporta como <b>hoja de sprites + JSON</b> para usarlo en tu juego, o como GIF para enseñarlo.' },
    ],
  },
  pixel3: {
    nombre: 'Paletas, sombreado y tiles', icono: 'sombra', duracion: '4 min', modo: 'pixel', grupo: 'Pixel art',
    descripcion: 'Paletas profesionales, sombreado con la paleta, trama, sellos de tiles CC0 y pixelar fotos.',
    preparar: (c) => c.crearPixel('Práctica de sombreado', 32, 32),
    pasos: [
      { titulo: 'Herramientas pro', texto: 'Lo que diferencia un pixel art cuidado: <b>paleta</b>, <b>sombreado</b> con rampas de color y <b>tiles</b> que se repiten sin cortes.' },
      { titulo: 'Paletas', texto: 'Toca el botón de <b>paletas</b> al final de la fila de colores.', foco: '#pxPaleta .px-mas:last-child', espera: 'pxHoja:Paletas' },
      { titulo: 'Elige una', texto: 'Toca <b>Endesga 32</b> o la que te guste. Son paletas populares recopiladas en Lospec.', foco: '#pxHojaCuerpo', espera: 'pxPaleta' },
      { titulo: 'Dibuja una forma', texto: 'Con el lápiz rellena una forma grande (un círculo de 2-3 tamaños de lápiz, usa el botón de tamaño de la izquierda).', foco: '#pxZona', espera: 'pxPintar', retraso: 1500 },
      { titulo: 'Sombreado', texto: 'Toca la herramienta <b>Sombra</b>.', foco: '[data-px="sombra"]', espera: 'pxHerr:sombra' },
      { titulo: 'Sombrea', texto: 'Pasa el dedo por el lado de abajo: cada pixel cambia al color <b>más oscuro de la paleta</b> con tono parecido. Tócala otra vez para aclarar en vez de oscurecer.', foco: '#pxZona', espera: 'pxPintar', retraso: 900 },
      { titulo: 'Sellos y tiles', texto: 'Toca <b>Más</b>.', foco: '[data-px="mas"]', espera: 'pxHoja:Más herramientas' },
      { titulo: 'Sello', texto: 'Toca <b>Sello</b>.', foco: '#pxHojaCuerpo .px-carta:nth-child(2)', espera: 'pxHoja:Sellos y tiles' },
      { titulo: 'Elige un tile', texto: 'Toca un tile del pack 1-bit de Kenney (CC0).', foco: '.px-tiles', espera: 'pxSello' },
      { titulo: 'Estampa', texto: 'Toca o arrastra sobre el lienzo: el tile se alinea a la rejilla.', foco: '#pxZona', espera: 'pxEstampar' },
      { titulo: 'Más automático', texto: 'En <b>Más → Automático</b> tienes «Pixelar foto» (convierte cualquier imagen a tu paleta con trama), «Sombras» automáticas y «Limpiar» pixeles sueltos. En <b>Lienzo</b>: Scale2x, voltear y vista de mosaico para tiles.' },
      { titulo: '¡Nivel pro!', texto: 'Regla de oro: luz desde un solo lado, contorno de un color más oscuro que el relleno (no negro puro) y pocas tonalidades.' },
    ],
  },
  marioneta: {
    nombre: 'Tu primera marioneta', icono: 'hueso', duracion: '3 min',
    descripcion: 'Elige un esqueleto, pon una pose con el dedo y deja que la app haga los intermedios.',
    preparar: (c) => c.crearMarioneta('Mi primera marioneta'),
    pasos: [
      { titulo: '¡Vamos a animar con huesos!', texto: 'Una <b>marioneta</b> es un personaje hecho de piezas (cabeza, brazos, piernas…) unidas por <b>huesos</b>. Tú pones algunas poses y la app dibuja todo lo de en medio. Ya te creé una marioneta vacía.' },
      { titulo: 'Elige un esqueleto', texto: 'Toca <b>«Elegir un esqueleto listo»</b>. Vienen montados y con articulaciones naturales.', foco: '#mElegirEsqueleto', espera: 'hoja:mHojaEsqueletos' },
      { titulo: 'Humano de frente', texto: 'Toca <b>Humano de frente</b>. (Luego podrás probar animales, monstruos y más.)', foco: '#mListaEsqueletos .esq:nth-child(2)', espera: 'esqueleto' },
      { titulo: 'Tu personaje', texto: 'Los <b>círculos</b> son las articulaciones (puntos de giro) y las <b>líneas naranjas</b> los huesos. Estás en modo <b>Animar</b>: lo que muevas se guarda en el fotograma actual.', foco: '#mZona' },
      { titulo: 'Arrastrar mano o pie', texto: 'Toca <b>«Arrastrar mano o pie»</b>. Con este modo mueves una mano o un pie y el brazo o la pierna se doblan solos, como un muñeco de verdad.', foco: '#mModoPose [data-pose="ik"]', espera: 'modo:ik' },
      { titulo: 'Ve a otro fotograma', texto: 'Abajo está la <b>línea de tiempo</b>: cada casilla es un fotograma. Toca el <b>fotograma 8</b>.', foco: '#mLinea', espera: 'irFotograma' },
      { titulo: 'Levanta una mano', texto: 'Ahora arrastra una <b>mano</b> hacia arriba. Fíjate: el brazo se acomoda solo y aparece un <b>rombo</b> en la línea de tiempo. Eso es una <b>clave</b>: una pose guardada.', foco: '#mZona', espera: 'ikHecho', retraso: 900 },
      { titulo: 'Mira la magia', texto: 'Toca <b>reproducir</b>. La app calcula los fotogramas entre el 1 (brazo abajo) y tu clave (brazo arriba). Eso se llama <b>interpolación</b>. Para parar, toca otra vez o toca el dibujo.', foco: '#mPlay', espera: 'reproducir', retraso: 2500 },
      { titulo: 'Movimientos automáticos', texto: 'Ahora deja que la app anime por ti. Toca la <b>varita</b>.', foco: '#mMovs', espera: 'hoja:mHojaMovs' },
      { titulo: 'Elige un movimiento', texto: 'Toca <b>Saludar</b> o <b>Marchar en el sitio</b>. Se crean todas las claves de golpe.', foco: '#mListaMovs', espera: 'movimiento' },
      { titulo: 'Reprodúcelo', texto: 'Dale a <b>reproducir</b> otra vez.', foco: '#mPlay', espera: 'reproducir', retraso: 2500 },
      { titulo: 'El fantasma', texto: 'En la columna derecha, toca el <b>fantasma</b>: verás la pose de la clave anterior en rojo y la siguiente en verde. Ayuda mucho a que el movimiento sea parejo.', foco: '#mAyudas [data-ayuda="fantasma"]', espera: 'fantasma' },
      { titulo: 'Exportar', texto: 'Cuando te guste, toca <b>Exportar</b>: GIF para compartir, vídeo, hoja de sprites para tus juegos o pásala a cuadro por cuadro para dibujarle encima.', foco: '#mExportar', espera: 'hoja:mHojaExportar' },
      { titulo: '¡Ya sabes lo básico!', texto: 'Resumen: <b>pose → clave → la app interpola</b>. Siguientes pasos: el tutorial <b>«Herramientas de apoyo»</b> (caminar, fijar pies, trayectorias) y <b>«Crea tu propio esqueleto»</b>.' },
    ],
  },
  apoyo: {
    nombre: 'Herramientas de apoyo', icono: 'varita', duracion: '4 min',
    descripcion: 'Haz caminar a un personaje y conoce el suelo, la trayectoria, la hoja de claves, fijar pies y más.',
    preparar: async (c) => { await c.crearMarioneta('Práctica: caminar'); await c.marioneta.esqueleto('humanoLado'); },
    pasos: [
      { titulo: 'Humano de perfil', texto: 'Te cargué un <b>humano de perfil</b>: rodillas, codos y pies tienen <b>límites de giro</b> naturales, así que no se doblan al revés.' },
      { titulo: 'Hazlo caminar', texto: 'Toca la <b>varita</b> de movimientos automáticos.', foco: '#mMovs', espera: 'hoja:mHojaMovs' },
      { titulo: 'Caminar', texto: 'Elige <b>Caminar</b>. Es un <b>ciclo</b>: termina igual que empieza, para repetirse sin fin.', foco: '#mListaMovs', espera: 'movimiento' },
      { titulo: 'Línea de suelo', texto: 'Activa el <b>suelo</b> en la columna derecha. Sirve para que los pies no se hundan ni floten.', foco: '#mAyudas [data-ayuda="suelo"]', espera: 'suelo' },
      { titulo: 'Elige un pie', texto: 'Toca el <b>pie de delante</b> en el dibujo (el de color más claro).', foco: '#mZona', espera: 'elegirPieza' },
      { titulo: 'Trayectoria', texto: 'Toca <b>trayectoria</b>: verás el camino que hace la pieza en toda la animación. Los movimientos naturales hacen <b>arcos suaves</b>, no zigzags.', foco: '#mAyudas [data-ayuda="trayectoria"]', espera: 'trayectoria' },
      { titulo: 'Hoja de claves', texto: 'Toca <b>«Hoja de claves»</b>: una tabla con todas las piezas y sus claves.', foco: '#mHerramientas [data-herr="claves"]', espera: 'hoja:mHojaClaves' },
      { titulo: 'Cambiar el ritmo', texto: 'Cada <b>rombo</b> es una clave. <b>Arrástralo</b> a otra columna para que ese movimiento pase antes o después. <b>Mantén pulsado</b> para elegir la curva: suave, lineal, rebote… Los colores indican la curva.', foco: '#mHojaClaves' },
      { titulo: 'Velocidad', texto: 'Toca <b>«12 fps»</b>: cambias los fotogramas por segundo, la duración, y puedes <b>estirar</b> toda la animación para hacerla más lenta o más rápida.', foco: '#mFps', espera: 'hoja:mHojaTiempo' },
      { titulo: 'Fijar pies', texto: 'Con un pie elegido, la <b>chincheta</b> lo fija: al mover o agachar la cadera, la pierna se dobla y el pie se queda pegado al suelo. Ideal para agacharse o empujar.', foco: '#mAyudas [data-ayuda="fijar"]' },
      { titulo: 'Más ayudas', texto: '<b>Espejo</b>: cambia izquierda por derecha (la segunda mitad de un paso). <b>Cerrar ciclo</b>: el bucle no salta. <b>Poses</b>: guarda posturas para reutilizarlas. <b>Onda</b> y <b>Balanceo</b>: colas, pelo y capas que se mueven solos.', foco: '#mHerramientas' },
      { titulo: '¡Listo!', texto: 'Ya conoces las herramientas de apoyo. Consejo de animador: primero las <b>poses clave</b> (las más importantes), luego las intermedias, y al final los detalles (cabeza, manos, cola).' },
    ],
  },
  esqueletoPropio: {
    nombre: 'Crea tu propio esqueleto', icono: 'editar', duracion: '3 min',
    descripcion: 'Dibuja huesos con el dedo, encadénalos, ponles límites y anímalos con una onda.',
    preparar: (c) => c.crearMarioneta('Mi esqueleto'),
    pasos: [
      { titulo: 'Dibujar huesos', texto: 'Vas a construir una <b>cola</b> (o un tentáculo) hueso a hueso. Lo mismo sirve para cualquier criatura que imagines.' },
      { titulo: 'Activa el modo', texto: 'Toca <b>«Dibujar mi propio esqueleto»</b>.', foco: '#mCrearHuesosVacio', espera: 'crearHuesos' },
      { titulo: 'Primer hueso', texto: 'En el lienzo, <b>arrastra el dedo</b> de arriba hacia abajo. Donde empiezas queda la articulación y donde sueltas, la punta.', foco: '#mZona', espera: 'hueso' },
      { titulo: 'Encadena', texto: 'Ahora empieza a arrastrar <b>justo en la punta</b> del hueso anterior (el círculo azul). El nuevo queda <b>unido</b>: si mueves el primero, el segundo lo sigue.', foco: '#mZona', espera: 'hueso' },
      { titulo: 'Uno más', texto: 'Dibuja un <b>tercer hueso</b> desde la última punta.', foco: '#mZona', espera: 'hueso' },
      { titulo: 'Termina de dibujar', texto: 'Apaga el modo tocando el botón del <b>hueso</b> en la columna derecha.', foco: '#mAyudas [data-ayuda="crearHuesos"]', espera: 'crearHuesos' },
      { titulo: 'Límite de giro', texto: 'Con el último hueso elegido, toca <b>límite de giro</b>. Así una articulación no se dobla más de la cuenta (como una rodilla).', foco: '#mAyudas [data-ayuda="limite"]', espera: 'hoja:mHojaLimite' },
      { titulo: 'Ajusta el límite', texto: 'Activa <b>«Limitar el giro»</b> y mueve mínimo y máximo. Luego cierra el panel con la <b>X</b>.', foco: '#mHojaLimite' },
      { titulo: 'A animar', texto: 'Toca <b>Animar</b> arriba.', foco: '#mModos [data-mmodo="animar"]', espera: 'animar' },
      { titulo: 'Onda automática', texto: 'Ya elegí el primer hueso por ti. Toca <b>Onda</b>: toda la cadena se moverá como una cola.', foco: '#mHerramientas [data-herr="onda"]', espera: 'movimiento', antes: (c) => c.marioneta.elegirPrimera() },
      { titulo: 'Mírala moverse', texto: 'Toca <b>reproducir</b>.', foco: '#mPlay', espera: 'reproducir', retraso: 2500 },
      { titulo: 'Vístelo con tus dibujos', texto: 'En <b>Montar → + → «Dibujar las piezas a mi estilo»</b> se abre una animación con cada hueso en su capa. Dibuja encima a tu gusto, vuelve aquí y usa <b>«Traer mis dibujos»</b>: tus dibujos reemplazan a las cápsulas y la animación se mantiene.' },
    ],
  },
  tresd: {
    nombre: 'Tu primer personaje 3D', icono: 'cubo', duracion: '4 min',
    descripcion: 'Posa un muñeco 3D con el dedo, anímalo y expórtalo como GLB para tus juegos.',
    preparar: (c) => c.crear3D('Mi personaje 3D'),
    pasos: [
      { titulo: 'Animación 3D', texto: 'Vas a posar un personaje 3D con huesos y exportarlo con su animación, listo para un juego hecho con Three.js.' },
      { titulo: 'Carga el muñeco', texto: 'Toca <b>«Muñeco 3D de ejemplo»</b>. Luego podrás cargar tus modelos GLB o FBX (por ejemplo, de Mixamo).', foco: '#tEjemplo', espera: 'modelo3d' },
      { titulo: 'Mueve la cámara', texto: 'Arrastra con <b>un dedo en el espacio vacío</b> para girar alrededor. Con <b>dos dedos</b> acercas y mueves la vista.', foco: '#tZona', espera: 'camara3d', retraso: 700 },
      { titulo: 'Las articulaciones', texto: 'Las <b>esferas blancas</b> son las articulaciones. Toca la del <b>brazo</b> (hombro) y arrástrala: el brazo gira.', foco: '#tZona', espera: 'pose3d', retraso: 900 },
      { titulo: 'Arrastrar mano o pie', texto: 'Toca <b>Mano/pie</b> arriba. Así mueves una mano o un pie y el brazo o la pierna se acomodan solos.', foco: '#tModos [data-pose="ik"]', espera: 'modo3d:ik' },
      { titulo: 'Ve a otro fotograma', texto: 'Toca el <b>fotograma 12</b> en la línea de tiempo.', foco: '#tLinea', espera: 'irFotograma3d' },
      { titulo: 'Arrastra una mano', texto: 'Arrastra la esfera de una <b>mano</b> a otro sitio. Se guarda una <b>clave</b> (rombo) para ese fotograma.', foco: '#tZona', espera: 'pose3d', retraso: 900 },
      { titulo: 'Reproduce', texto: 'Toca <b>reproducir</b>: la app calcula los fotogramas intermedios en 3D.', foco: '#tPlay', espera: 'reproducir3d', retraso: 2500 },
      { titulo: 'Movimientos automáticos', texto: 'Toca la <b>varita</b>. Si tu modelo trae animaciones (como los de Mixamo), también aparecen aquí y las puedes convertir en claves.', foco: '#tMovs', espera: 'hoja:tHojaMovs' },
      { titulo: 'Elige uno', texto: 'Toca <b>Caminar en el sitio</b> o <b>Saludar</b>.', foco: '#tListaMovs', espera: 'movimiento3d' },
      { titulo: 'Mira el resultado', texto: 'Dale a <b>reproducir</b>.', foco: '#tPlay', espera: 'reproducir3d', retraso: 2500 },
      { titulo: 'Exporta para tu juego', texto: 'Toca <b>Exportar</b>. El <b>GLB animado</b> trae el modelo y la animación juntos. Abajo tienes el código de Three.js para cargarlo en tu juego.', foco: '#tExportar', espera: 'hoja:tHojaExportar' },
      { titulo: '¡Listo!', texto: 'Consejos: gira la cámara para ver la pose desde varios lados (un error de profundidad no se ve de frente). Usa <b>Eje X/Y/Z</b> para giros precisos y el <b>fantasma</b> para comparar con la clave anterior.' },
    ],
  },
  anime: {
    nombre: 'Crear un personaje 3D anime', icono: 'varita', duracion: '4 min', grupo: 'Modelado 3D',
    descripcion: 'Uso básico del creador: personaje listo, cara, pelo, ropa, accesorios y estilo.',
    preparar: (c) => c.crear3D('Mi personaje anime'),
    pasos: [
      { titulo: 'Modelar sin experiencia', texto: 'No hace falta saber de 3D: el personaje se arma <b>por partes</b>, como en un videojuego, y ya nace con <b>huesos</b> para animarlo.' },
      { titulo: 'Crea el personaje', texto: 'Toca <b>«Crear un personaje anime»</b>.', foco: '#tCrearAnime', espera: 'personajeCreado' },
      { titulo: 'Personajes listos', texto: 'En <b>Personaje</b> tienes modelos listos y <b>🎲 Al azar</b>. Toca uno (o el dado varias veces) hasta que te guste una base.', foco: '#tContenido .presets', espera: ['preset', 'azar'] },
      { titulo: 'Toca la cara', texto: 'Toca la pestaña <b>Cara</b>. La cámara se acerca sola.', foco: '#tPestanas [data-pestana="cara"]', espera: 'pestana:cara' },
      { titulo: 'Expresiones', texto: 'Elige una <b>expresión</b> (feliz, enojado, triste…): cambian ojos, cejas y boca a la vez.', foco: '#tContenido', espera: 'receta:expresion' },
      { titulo: 'El pelo', texto: 'Toca la pestaña <b>Pelo</b> y prueba otro <b>peinado</b>.', foco: '#tPestanas [data-pestana="pelo"]', espera: 'pestana:pelo' },
      { titulo: 'Peinado', texto: 'Toca un peinado: corto, puntas, melena, largo, coletas o cola. Abajo cambias color, volumen y largo.', foco: '#tContenido', espera: 'receta:estilo' },
      { titulo: 'Ropa y accesorios', texto: 'En <b>Ropa</b> eliges prenda y colores, y en <b>Accesorios</b> orejas, gafas, sombreros… Toca <b>Accesorios</b>.', foco: '#tPestanas [data-pestana="extras"]', espera: 'pestana:extras' },
      { titulo: 'Ponle algo', texto: 'Toca un accesorio para ponerlo (vuelve a tocarlo para quitarlo).', foco: '#tContenido', espera: 'extra' },
      { titulo: 'Toca el personaje', texto: 'Truco: <b>toca cualquier parte del personaje</b> (pelo, ropa, cara) y se abre su pestaña. Con un dedo en el vacío giras la cámara.', foco: '#tZona' },
      { titulo: 'A animarlo', texto: 'Cuando te guste, toca <b>Animar</b> arriba: es el mismo editor 3D de antes, con los huesos ya puestos.', foco: '#tModoT [data-modot="animar"]', espera: 'animar3d' },
      { titulo: '¡Listo!', texto: 'Para aprender más a fondo tienes el <b>curso en 5 niveles</b> en «Aprender»: proporciones, cara, pelo y ropa, modelar piezas propias y llevarlo a tu juego.' },
    ],
  },
  animeN1: {
    nombre: 'Nivel 1 · Proporciones', icono: 'cubo', duracion: '3 min', grupo: 'Curso: personaje anime en 5 niveles',
    descripcion: 'Chibi, juvenil o estilizado: cómo las «cabezas de alto» cambian el estilo.',
    preparar: (c) => c.crear3D('Nivel 1: proporciones', { anime: true, pestana: 'personaje' }),
    pasos: [
      { titulo: 'La regla de las cabezas', texto: 'En dibujo, la altura se mide en <b>cabezas</b>. Un adulto real mide unas 7,5. El anime juvenil, entre <b>5,5 y 6,5</b>. El <b>chibi</b>, solo de <b>2 a 3</b>: cabeza enorme y cuerpo pequeño (se ve tierno).' },
      { titulo: 'Prueba el chibi', texto: 'Mueve <b>Proporción</b> hasta abajo (unas 2,6 cabezas).', foco: '#tContenido', espera: 'receta:cabezas', retraso: 2600 },
      { titulo: 'Ahora estilizado', texto: 'Súbela a <b>7 u 8</b>: más elegante, típico de personajes adultos o héroes. Déjala donde te guste (6 es un buen punto de partida).', foco: '#tContenido', espera: 'receta:cabezas', retraso: 2600 },
      { titulo: 'Altura y piel', texto: 'La <b>altura</b> no cambia la proporción, solo el tamaño real (útil para que en el juego no sea un gigante). Elige también el <b>tono de piel</b>.', foco: '#tContenido' },
      { titulo: 'El cuerpo', texto: 'Toca la pestaña <b>Cuerpo</b>.', foco: '#tPestanas [data-pestana="cuerpo"]', espera: 'pestana:cuerpo' },
      { titulo: 'La silueta', texto: 'Hombros anchos y cadera estrecha dan una silueta de <b>héroe</b>. Hombros estrechos y cadera ancha, una más <b>suave</b>. Mueve <b>Hombros</b>.', foco: '#tContenido', espera: 'receta:hombros', retraso: 1500 },
      { titulo: 'Consejo', texto: 'Antes de los detalles, mira tu personaje <b>de lejos</b> (pellizca para alejar). Si la silueta se reconoce solo por su forma, el diseño funciona.' },
    ],
  },
  animeN2: {
    nombre: 'Nivel 2 · La cara', icono: 'cubo', duracion: '3 min', grupo: 'Curso: personaje anime en 5 niveles',
    descripcion: 'Ojos, expresiones y boca: lo que más personalidad da a un personaje anime.',
    preparar: (c) => c.crear3D('Nivel 2: la cara', { anime: true, pestana: 'cara' }),
    pasos: [
      { titulo: 'Los ojos mandan', texto: 'En anime los ojos están <b>a media altura de la cabeza</b> o un poco más abajo, y son grandes. <b>Más grandes y redondos</b> = más joven y tierno. <b>Más finos</b> = más serio o adulto.' },
      { titulo: 'Estilo de ojos', texto: 'Prueba los <b>estilos de ojos</b>: grandes, redondos, serios, chibi, finos.', foco: '#tContenido', espera: 'receta:ojos' },
      { titulo: 'Tamaño y separación', texto: 'Mueve <b>Tamaño de ojos</b>. Ojos más juntos se ven más intensos; más separados, más inocentes.', foco: '#tContenido', espera: 'receta:tamOjos', retraso: 1500 },
      { titulo: 'Expresión', texto: 'Las expresiones cambian ojos, cejas y boca a la vez. Prueba <b>Enojado</b> y luego <b>Feliz</b>.', foco: '#tContenido', espera: 'receta:expresion' },
      { titulo: 'Color de ojos', texto: 'El color de ojos suele combinar con el pelo o contrastar con él. Elige uno.', foco: '#tContenido', espera: 'receta:color' },
      { titulo: 'Consejo', texto: 'Cada expresión que te guste puedes guardarla como personaje distinto (duplica la animación desde el inicio) para usarla en tu juego: un sprite feliz, otro enojado…' },
    ],
  },
  animeN3: {
    nombre: 'Nivel 3 · Pelo, ropa y color', icono: 'cubo', duracion: '4 min', grupo: 'Curso: personaje anime en 5 niveles',
    descripcion: 'El peinado es la «firma» del personaje. Ropa con una paleta que funcione.',
    preparar: (c) => c.crear3D('Nivel 3: pelo y ropa', { anime: true, pestana: 'pelo' }),
    pasos: [
      { titulo: 'El pelo es la firma', texto: 'En anime muchos personajes se reconocen solo por el <b>peinado y su color</b>. Está hecho por <b>mechones</b> (formas puntiagudas), no por pelos sueltos.' },
      { titulo: 'Elige peinado', texto: 'Prueba varios <b>peinados</b>.', foco: '#tContenido', espera: 'receta:estilo' },
      { titulo: 'Volumen', texto: 'Sube el <b>volumen</b>: el pelo anime suele ser más grande que la cabeza.', foco: '#tContenido', espera: 'receta:volumen', retraso: 1500 },
      { titulo: 'La ropa', texto: 'Toca la pestaña <b>Ropa</b>.', foco: '#tPestanas [data-pestana="ropa"]', espera: 'pestana:ropa' },
      { titulo: 'Regla 60-30-10', texto: 'Un truco de diseño: un color principal en el <b>60%</b> (ropa grande), uno secundario en el <b>30%</b> y uno de acento en el <b>10%</b> (lazo, cuello, detalles). Cambia la prenda de <b>arriba</b>.', foco: '#tContenido', espera: 'receta:arriba' },
      { titulo: 'El acento', texto: 'Elige un <b>color de detalles</b> que resalte (rojo, amarillo…).', foco: '#tContenido', espera: 'receta:color' },
      { titulo: 'Accesorios', texto: 'Toca <b>Accesorios</b> y ponle uno que cuente algo de su historia: gafas (estudioso), espada (guerrero), orejas (criatura).', foco: '#tPestanas [data-pestana="extras"]', espera: 'pestana:extras' },
      { titulo: 'Ponle uno', texto: 'Toca un accesorio.', foco: '#tContenido', espera: 'extra' },
    ],
  },
  animeN4: {
    nombre: 'Nivel 4 · Modelar con piezas', icono: 'cubo', duracion: '5 min', grupo: 'Curso: personaje anime en 5 niveles',
    descripcion: 'Crea partes nuevas (cuernos, orejas, armadura) con formas simples y simetría.',
    preparar: (c) => c.crear3D('Nivel 4: piezas', { anime: true, pestana: 'piezas' }),
    pasos: [
      { titulo: 'Modelar con formas', texto: 'Casi todo se puede armar con formas simples: un <b>cono</b> es un cuerno o una oreja, una <b>caja</b> una armadura, una <b>esfera</b> estirada un moño. Vas a hacer <b>dos cuernos</b>.' },
      { titulo: 'Agrega un cono', texto: 'Toca <b>+ Cono</b>. Aparece pegado a la cabeza.', foco: '#tContenido', espera: 'pieza:nueva' },
      { titulo: 'Simetría', texto: 'Activa <b>Simetría</b>: aparece la copia del otro lado y todo lo que hagas se refleja.', foco: '#tContenido', espera: 'receta:espejo' },
      { titulo: 'Colócalo', texto: 'Con <b>Mover</b> activo, arrastra el cono (en el dibujo) hacia arriba y a un lado de la cabeza. Gira la cámara para verlo desde varios ángulos.', foco: '#tZona', espera: 'pieza:movida', retraso: 900 },
      { titulo: 'Escálalo', texto: 'Arriba, toca <b>Escalar</b>.', foco: '#tModosPieza [data-mp="escalar"]', espera: 'modoPieza:escalar' },
      { titulo: 'Más pequeño', texto: 'Arrastra el cono <b>hacia abajo</b> para achicarlo (hacia arriba lo agranda).', foco: '#tZona', espera: 'pieza:movida', retraso: 900 },
      { titulo: 'Estírar y girar', texto: 'Con <b>Estirar</b> lo haces largo o plano en un solo eje, y con <b>Girar</b> lo inclinas. Úsalos para darle la forma que quieras.', foco: '#tModosPieza' },
      { titulo: 'Color', texto: 'Elige un <b>color</b> para la pieza.', foco: '#tContenido', espera: 'receta:color' },
      { titulo: 'Pegada al hueso', texto: 'Cada pieza va <b>pegada a un hueso</b> (aquí, la cabeza): cuando animes, se mueve con él. Una hombrera iría en el brazo, una cola en la cadera.' },
      { titulo: '¡Ya modelas!', texto: 'Así se construyen personajes en <b>low poly</b> (pocos polígonos), el estilo de muchos juegos de móvil. Combina varias piezas para armaduras, alas o mascotas.' },
    ],
  },
  animeN5: {
    nombre: 'Nivel 5 · Darle vida y llevarlo al juego', icono: 'cubo', duracion: '4 min', grupo: 'Curso: personaje anime en 5 niveles',
    descripcion: 'Optimiza, anima y exporta tu personaje a GLB o sprites.',
    preparar: (c) => c.crear3D('Nivel 5: al juego', { anime: true, pestana: 'estilo' }),
    pasos: [
      { titulo: 'Pensar en el juego', texto: 'Un juego dibuja muchas cosas a la vez, así que cada personaje debe ser <b>ligero</b>: pocos triángulos y pocas piezas sueltas.' },
      { titulo: 'Calidad', texto: 'En <b>Calidad</b> elige <b>Baja</b> y mira cómo baja el número de triángulos. Para móviles, menos de 8.000 es muy bueno.', foco: '#tContenido', espera: 'receta:calidad' },
      { titulo: 'El estilo anime', texto: 'El <b>sombreado toon</b> (sombras planas) y el <b>contorno</b> dan el look anime. Se ven en GIF, vídeos y sprites; para el GLB te doy el código que lo activa en el juego.', foco: '#tContenido' },
      { titulo: 'A animar', texto: 'Toca <b>Animar</b>.', foco: '#tModoT [data-modot="animar"]', espera: 'animar3d' },
      { titulo: 'Movimiento automático', texto: 'Toca la <b>varita</b>.', foco: '#tMovs', espera: 'hoja:tHojaMovs' },
      { titulo: 'Caminar', texto: 'Elige <b>Caminar en el sitio</b>: ya tienes el ciclo para tu juego.', foco: '#tListaMovs', espera: 'movimiento3d' },
      { titulo: 'Míralo', texto: 'Dale a <b>reproducir</b>.', foco: '#tPlay', espera: 'reproducir3d', retraso: 2500 },
      { titulo: 'Exporta', texto: 'Toca <b>Exportar</b>. <b>GLB</b> para juegos 3D (con «optimizar» une las piezas). <b>Sprites</b> para juegos 2D: gira la cámara antes para elegir el ángulo (de lado, isométrico…).', foco: '#tExportar', espera: 'hoja:tHojaExportar' },
      { titulo: '¡Curso completado!', texto: 'Ya sabes crear, modelar, animar y exportar un personaje anime. Repite el proceso con distintos personajes: <b>la práctica es lo que más enseña</b>.' },
    ],
  },
  cuadros: {
    nombre: 'Tu primera animación cuadro por cuadro', icono: 'capas', duracion: '4 min',
    descripcion: 'El ejercicio clásico: una pelota que rebota, con plantilla y papel cebolla.',
    preparar: (c) => c.crearCuadros('Mi pelota'),
    pasos: [
      { titulo: 'La pelota que rebota', texto: 'Es el primer ejercicio de todo animador. Dibujarás cada fotograma a mano, con una <b>guía</b> debajo que te dice dónde va la pelota.' },
      { titulo: 'Plantillas', texto: 'Toca el botón de <b>plantillas</b> en la columna derecha.', foco: '.herr[data-hoja="hojaPlantilla"]', espera: 'hoja:hojaPlantilla' },
      { titulo: 'Pelota que rebota', texto: 'Baja hasta <b>«Animación (por fotograma)»</b> y toca <b>Pelota que rebota</b>.', foco: '.pl[data-clave="pelota"]', espera: 'plantilla' },
      { titulo: 'Crea los fotogramas', texto: 'La plantilla tiene 12 fotogramas. Toca <b>«Crear fotogramas»</b>.', foco: '#plCrearFotos', espera: 'crearFotos' },
      { titulo: 'Cierra el panel', texto: 'Toca la <b>X</b>.', foco: '#hojaPlantilla .cerrar', espera: 'cerrarHoja' },
      { titulo: 'Dibuja la pelota', texto: 'Repasa con el dedo la <b>pelota azul</b> de la guía (está aplastada: ¡acaba de tocar el suelo!). Truco: deja el dedo quieto al terminar el círculo y se vuelve perfecto.', foco: '#zona', espera: 'trazo', retraso: 800 },
      { titulo: 'Siguiente fotograma', texto: 'Toca el <b>fotograma 2</b> en la tira de abajo.', foco: '#tira', espera: 'irFotograma' },
      { titulo: 'Papel cebolla', texto: 'Verás tu pelota anterior en <b>rojo</b> (papel cebolla) y la guía nueva en azul. Dibuja la pelota del fotograma 2.', foco: '#zona', espera: 'trazo', retraso: 800 },
      { titulo: 'Sigue así', texto: 'Repite en los fotogramas 3 al 12. La guía te dice en cada uno qué pasa: arriba va <b>lenta</b> (pelotas juntas) y abajo <b>rápida</b> (separadas). Eso es el <b>timing</b>.' },
      { titulo: 'Reproduce', texto: 'Toca <b>reproducir</b> para verla rebotar (aunque solo tengas algunos fotogramas).', foco: '#reproducir', espera: 'reproducir', retraso: 2500 },
      { titulo: 'Exporta', texto: 'Toca <b>exportar</b> para sacarla en GIF, vídeo o sprites.', foco: '#exportar', espera: 'hoja:hojaExportar' },
      { titulo: '¡Bien hecho!', texto: 'Siguientes ejercicios con plantilla: el <b>péndulo</b>, el <b>ciclo de caminar</b> y el <b>salto</b>. Están en el mismo panel.' },
    ],
  },
  dibujo: {
    nombre: 'Herramientas de dibujo', icono: 'pincel', duracion: '4 min',
    descripcion: 'Pinceles, autoformas, simetría, selección y el asistente de color.',
    preparar: (c) => c.crearCuadros('Práctica de herramientas'),
    pasos: [
      { titulo: 'Herramientas de dibujo', texto: 'Un repaso rápido por las herramientas que más ayudan.' },
      { titulo: 'Pinceles', texto: 'El pincel ya está activo: tócalo <b>otra vez</b> para ver los 19 pinceles.', foco: '.herr[data-herr="pincel"]', espera: 'hoja:hojaPincel' },
      { titulo: 'Elige uno', texto: 'Cambia de categoría arriba y toca el pincel que quieras. Con el <b>+</b> creas el tuyo y con la flecha importas pinceles de otros.', foco: '#hojaPincel', espera: 'pincelElegido' },
      { titulo: 'Cierra', texto: 'Toca la <b>X</b>.', foco: '#hojaPincel .cerrar', espera: 'cerrarHoja' },
      { titulo: 'Autoformas', texto: 'Dibuja un círculo a mano y, al terminar, <b>deja el dedo quieto</b> medio segundo: se vuelve un círculo perfecto. Con una línea, se vuelve recta.', foco: '#zona', espera: 'autoforma', retraso: 1200 },
      { titulo: 'Guías', texto: 'Toca <b>guías</b> en la columna derecha.', foco: '.herr[data-hoja="hojaGuias"]', espera: 'hoja:hojaGuias' },
      { titulo: 'Simetría', texto: 'Elige <b>Espejo ↔</b>.', foco: '#tiposSimetria', espera: 'simetria' },
      { titulo: 'Cierra', texto: 'Toca la <b>X</b>.', foco: '#hojaGuias .cerrar', espera: 'cerrarHoja' },
      { titulo: 'Dibuja medio lado', texto: 'Dibuja algo en un lado (un ojo, una oreja…): el otro lado se dibuja solo.', foco: '#zona', espera: 'trazo', retraso: 900 },
      { titulo: 'Selección', texto: 'Toca la herramienta de <b>selección</b> (el lazo).', foco: '.herr[data-herr="seleccion"]', espera: 'herramienta:seleccion' },
      { titulo: 'Rodea tu dibujo', texto: 'Rodea con el dedo una parte de lo que dibujaste.', foco: '#zona', espera: 'seleccion' },
      { titulo: 'Transforma', texto: 'Arrastra con <b>un dedo</b> para moverlo y con <b>dos</b> para girar y escalar. Arriba tienes voltear, duplicar y borrar. Toca el <b>✓</b> para dejarlo.', foco: '#selAplicar', espera: 'seleccionAplicada' },
      { titulo: 'Asistente', texto: 'Toca la <b>varita</b> de la columna derecha.', foco: '.herr[data-hoja="hojaAsistente"]', espera: 'hoja:hojaAsistente' },
      { titulo: 'Colores automáticos', texto: '<b>Colores base automáticos</b> rellena todas las zonas cerradas de tu dibujo. Debajo tienes colores de <b>sombra y luz</b> sugeridos para tu color, y consejos.', foco: '#hojaAsistente' },
      { titulo: '¡Listo!', texto: 'Recuerda: tocar con <b>dos dedos</b> deshace y con <b>tres</b> rehace.' },
    ],
  },
};
