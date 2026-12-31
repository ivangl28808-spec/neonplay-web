// © 2026 Iván. Todos los derechos reservados.
// Editor 3D: personajes con huesos (muñeco de ejemplo, GLB o FBX), poses con el dedo, IK, claves
// en el tiempo y exportación a GLB animado (para Three.js), GIF, vídeo o sprites.

import * as THREE from 'three';
import { leerAjustes } from './ajustes.js';
import { GLTFLoader } from './vendor/three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from './vendor/three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from './vendor/three/addons/exporters/GLTFExporter.js';
import * as almacen from './almacen.js';
import { construir, optimizar, RECETA_BASE, OPCIONES, PALETAS, PRESETS, recetaAlAzar, piezaNueva } from './modelador3d.js';
import * as exportador from './exportar.js';
import { montarCaraExtra } from './caraExtra.js';
import { guardarArchivo, compartir, puedeCompartir, vibrar } from './nativo.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const RAD = Math.PI / 180;
const emitir = (e) => document.dispatchEvent(new CustomEvent('tuto', { detail: e }));
const nuevoId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);

let ui = null, iniciado = false;
let P = null;                        // proyecto 3D abierto
let renderer, escena, camara, raiz = null, grupoAyudas, suelo, sombra, lineas;
let huesos = [], porId = new Map(), porObjeto = new Map(), sel = null, f = 0, modoPose = 'libre';
let clips = [], mixer = null, accionPrevia = null, nuevas = new Map();
const ayudas = { huesos: true, suelo: true, fantasma: false };
const orb = { theta: 0.5, phi: 1.2, dist: 4, objetivo: new THREE.Vector3(0, 1, 0) };
let hemi = null, sol = null, relleno = null, sueloSombras = null;
let tamModelo = 1.8, pilaD = [], pilaR = [], hoja = null, portapapeles = null;
let capaAct = null; // capa de animación que se está editando (null = la animación base)
const PE = () => (capaAct ? capaAct.pistas : P.pistas); // claves de lo que se edita
let modoT = 'animar', pestana = 'personaje', piezaSel = null, modoPieza = 'mover', piezasMallas = [], triangulos = 0;
const esCreado = () => P?.modelo?.tipo === 'creado';
// v2: Rig — ajustes del motor de rig/animación (se guardan en el proyecto, en P.rig).
// Proyectos viejos (sin P.rig) abren con nonRoll/footIK/correctivos en OFF para no cambiar sus
// animaciones; los personajes nuevos (muñeco de ejemplo o creado) los llevan en ON (rigNuevo()).
const RIG_BASE = { nonRoll: false, reparto: 0.4, correctivos: false, footIK: false, bendy: {}, look: null };
const rigConf = () => (P ? (P.rig = { ...RIG_BASE, ...(P.rig || {}), bendy: { ...((P.rig || {}).bendy || {}) } }) : { ...RIG_BASE, bendy: {} });
const rigNuevo = () => { if (P) P.rig = { nonRoll: true, reparto: 0.4, correctivos: true, footIK: true, bendy: {}, look: null }; };
let rigEnCaptura = false; // v2: durante aplicarCaptura el Foot IK no corre dentro de aplicarPose (se aplica después de fijarPies)
let mmActivo = null; // v2: { velocidad, direccion, intervalo } del modo «Caminar procedural»
const avisar = (t, ms) => ui.avisar(t, ms);

export const tresdAbierto = () => !!P && !$('#tresd').hidden;

// ======================================================================
// Escena
// ======================================================================
function iniciar() {
  if (iniciado) return;
  iniciado = true;
  const lienzo = $('#tLienzo');
  renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  escena = new THREE.Scene();
  camara = new THREE.PerspectiveCamera(40, 1, 0.01, 2000);
  hemi = new THREE.HemisphereLight(0xffffff, 0x445066, 2.4); escena.add(hemi);
  sol = new THREE.DirectionalLight(0xffffff, 2.2); sol.position.set(3, 6, 4); escena.add(sol); escena.add(sol.target);
  relleno = new THREE.DirectionalLight(0x9fc4ff, 0.8); relleno.position.set(-4, 2, -3); escena.add(relleno);
  sueloSombras = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.32 }));
  sueloSombras.rotation.x = -Math.PI / 2; sueloSombras.receiveShadow = true; sueloSombras.visible = false; escena.add(sueloSombras);
  suelo = new THREE.GridHelper(10, 20, 0x6d6d7a, 0x3a3a46);
  escena.add(suelo);
  sombra = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2;
  escena.add(sombra);
  grupoAyudas = new THREE.Group();
  escena.add(grupoAyudas);
  new ResizeObserver(redimensionar).observe($('#tZona'));
  conectar();
}

function redimensionar() {
  const r = $('#tZona').getBoundingClientRect();
  if (!r.width || !r.height) return;
  renderer.setSize(r.width, r.height, false);
  camara.aspect = r.width / r.height;
  camara.updateProjectionMatrix();
  pedirRender();
}

function ponerCamara() {
  const s = Math.sin(orb.phi);
  camara.position.set(orb.objetivo.x + orb.dist * s * Math.sin(orb.theta), orb.objetivo.y + orb.dist * Math.cos(orb.phi), orb.objetivo.z + orb.dist * s * Math.cos(orb.theta));
  camara.lookAt(orb.objetivo);
  camara.near = orb.dist / 100; camara.far = orb.dist * 100; camara.updateProjectionMatrix();
}

function encuadrar() {
  if (!raiz) return;
  aplicarPose(f);
  const caja = new THREE.Box3().setFromObject(raiz);
  const tam = caja.getSize(new THREE.Vector3()), centro = caja.getCenter(new THREE.Vector3());
  tamModelo = Math.max(tam.x, tam.y, tam.z) || 1;
  orb.objetivo.copy(centro);
  orb.dist = tamModelo / (2 * Math.tan((camara.fov * RAD) / 2)) * 1.35 + tam.z / 2;
  suelo.position.y = caja.min.y; suelo.scale.setScalar(tamModelo / 1.8);
  sueloSombras.position.set(centro.x, caja.min.y + tamModelo * 0.001, centro.z); sueloSombras.scale.setScalar(tamModelo * 6);
  sombra.position.set(centro.x, caja.min.y + tamModelo * 0.002, centro.z); sombra.scale.setScalar(Math.max(tam.x, tam.z) * 1.1 || tamModelo * 0.4);
  pedirRender();
}

let renderPendiente = false;
function pedirRender() {
  if (renderPendiente || !renderer) return;
  renderPendiente = true;
  requestAnimationFrame(() => { renderPendiente = false; render(); });
}

const materialFantasma = new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.22, depthWrite: false });
function render() {
  if (!P) return;
  ponerCamara();
  renderer.autoClear = false;
  renderer.clear();
  const previa = ayudas.fantasma ? clavePrevia() : null; // con «&&» apagado daba false y se pintaba la pose del fotograma 1
  if (raiz && previa != null && !reproduciendo) {
    aplicarPose(previa);
    grupoAyudas.visible = false; suelo.visible = false; sombra.visible = false; const vs = sueloSombras.visible; sueloSombras.visible = false; if (gizmo) gizmo.visible = false;
    escena.overrideMaterial = materialFantasma;
    renderer.render(escena, camara);
    escena.overrideMaterial = null; sueloSombras.visible = vs;
    renderer.clearDepth();
  }
  if (raiz && !vistaClip) { if (modoT === 'modelar') reposo(); else aplicarPose(f); }
  suelo.visible = ayudas.suelo; sombra.visible = ayudas.suelo && !!raiz && !escenaConf().sombras;
  actualizarAyudas();
  ponerEstiloModelo(modoT === 'animar' ? materialEstilo() : null);
  renderer.render(escena, camara);
}

// ======================================================================
// Huesos, roles y poses
// ======================================================================
function rolDe(nombre) {
  const n = nombre.toLowerCase().replace(/mixamorig\d*[:_]?/, '');
  // huesos auxiliares de rigs de videojuegos (IK, controles, ranuras de armas, rodamiento del pie…): no son del cuerpo
  if (/(^|[^a-z])ik([^a-z]|$)|ik[lr]?$|control|slot|roll|pole|target|helper|^root$/.test(n)) return '';
  // Los huesos secundarios de VRM (J_Sec_*) cuelgan de los J_Bip_* con el mismo papel: si se les da rol,
  // cada giro se escribe dos veces (padre + hijo) y mangas y piernas giran el doble en el mundo. Siguen
  // a su padre sin rol propio, como ya hacen Non-Roll, correctivos, Foot IK y la captura.
  if (n.includes('j_sec') || n.includes('_sec_')) return '';
  // el lado puede venir como «.l» o «_l», o pegado al nombre si el cargador quitó el punto (upperarm.l → upperarml)
  const lado = /left|izq|(^|[^a-z])l([^a-z]|$)|\.l$|_l$|(arm|leg|hand|fist|foot|shoulder|clavicle|thigh|calf|shin)l$/.test(n) ? 'I' : /right|der|(^|[^a-z])r([^a-z]|$)|\.r$|_r$|(arm|leg|hand|fist|foot|shoulder|clavicle|thigh|calf|shin)r$/.test(n) ? 'D' : '';
  if (/hips|pelvis|cadera/.test(n)) return 'cadera';
  if (/thumb|index|middle|ring|pinky|finger|toe|end|top/.test(n)) return '';
  if (/head|cabeza/.test(n)) return 'cabeza';
  if (/neck|cuello/.test(n)) return 'cuello';
  if (/spine2|chest|pecho|torso/.test(n)) return 'pecho';
  if (/spine|columna|abdomen/.test(n)) return 'columna';
  if (/shoulder|clavicle|hombro/.test(n)) return 'hombro' + lado;
  if (/forearm|lowerarm|antebrazo/.test(n)) return 'antebrazo' + lado;
  if (/hand|mano/.test(n) || /^fist[lr]?$/.test(n)) return 'mano' + lado; // Quaternius llama «Fist» a la mano
  if (/upleg|thigh|upperleg|muslo/.test(n)) return 'muslo' + lado;
  if (/foot|pie/.test(n)) return 'pie' + lado;
  if (/leg|shin|calf|pierna/.test(n)) return 'pierna' + lado;
  if (/arm|brazo/.test(n)) return 'brazo' + lado;
  return '';
}
const NOMBRES_ROL = { cadera: 'cadera', cabeza: 'cabeza', cuello: 'cuello', pecho: 'pecho', columna: 'columna', hombro: 'hombro', antebrazo: 'antebrazo', mano: 'mano', muslo: 'muslo', pie: 'pie', pierna: 'pierna', brazo: 'brazo' };
// nombres de las animaciones de los modelos en español
const CLIPS_ES = { idle: 'Reposo', walk: 'Caminar', walking: 'Caminar', run: 'Correr', running: 'Correr', jump: 'Saltar', jumping: 'Saltar',
  dance: 'Bailar', death: 'Morir', die: 'Morir', wave: 'Saludar', yes: 'Sí', no: 'No', punch: 'Puñetazo', sitting: 'Sentado', standing: 'De pie',
  thumbsup: 'Pulgar arriba', bite: 'Morder', flying: 'Volar', fly: 'Volar', attack: 'Atacar', hit: 'Golpe', hitreact: 'Recibir golpe',
  roll: 'Rodar', shoot: 'Disparar', sword: 'Espada', slash: 'Tajo', block: 'Bloquear', spell: 'Hechizo', bow: 'Arco', interact: 'Interactuar',
  pickup: 'Recoger', kick: 'Patada', crouch: 'Agacharse', fall: 'Caer', land: 'Aterrizar', victory: 'Victoria', defeat: 'Derrota', headbutt: 'Cabezazo',
  shooting: 'Disparar', gun: 'Pistola', run_gun: 'Correr con pistola', jump_idle: 'En el aire', jump_land: 'Aterrizar', taunt: 'Burla', pose: 'Pose',
  emote: 'Gesto', work: 'Trabajar', climb: 'Trepar', swim: 'Nadar', push: 'Empujar', idle_attacking: 'En guardia', static: 'Quieto', clapping: 'Aplaudir' };
export function nombreClip(c, i = 0) {
  const crudo = (c.name || '').replace(/^.*[|]/, '').replace(/^(CharacterArmature|Armature|RobotArmature|Root|mixamo\.com)[_.-]?/i, '').trim();
  if (!crudo) return 'Animación ' + (i + 1);
  const k = crudo.toLowerCase().replace(/[\s-]+/g, '_');
  if (CLIPS_ES[k]) return CLIPS_ES[k];
  const partes = k.split('_').map((x) => CLIPS_ES[x] || x);
  const t = partes.join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const nombreRol = (r) => (r ? (NOMBRES_ROL[r.replace(/[DI]$/, '')] || r) + (r.endsWith('D') ? ' der.' : r.endsWith('I') && r !== 'cadera' ? ' izq.' : '') : '');

function prepararHuesos() {
  huesos = []; porId = new Map();
  const vistos = new Map();
  // huesos de verdad; si no hay (por ejemplo, un GLB exportado con nodos articulados), los nodos vacíos con nombre
  let candidatos = [];
  raiz.traverse((o) => { if (o.isBone) candidatos.push(o); });
  if (!candidatos.length) raiz.traverse((o) => { if (o !== raiz && !o.isMesh && !o.isLight && !o.isCamera && (o.type === 'Object3D' || o.type === 'Group') && o.name && o.children.length) candidatos.push(o); });
  // modelos animados por piezas (sin huesos ni nodos vacíos): los nodos que mueven sus animaciones
  if (candidatos.length < 2 && clips.length) {
    const nombres = new Set(clips.flatMap((c) => c.tracks.map((t) => t.name.split('.')[0])));
    candidatos = [];
    raiz.traverse((o) => { if (o !== raiz && o.name && nombres.has(o.name)) candidatos.push(o); });
  }
  if (candidatos.length < 2) candidatos = [];
  const esHueso = new Set(candidatos);
  raiz.traverse((o) => {
    if (!esHueso.has(o)) return;
    const base = o.name || 'hueso';
    const n = (vistos.get(base) || 0) + 1; vistos.set(base, n);
    const id = n > 1 ? `${base}#${n}` : base;
    const h = { id, obj: o, nombre: o.name || id, rol: rolDe(o.name || ''), resto: o.quaternion.clone(), restoPos: o.position.clone(), esRaiz: !esHueso.has(o.parent) };
    huesos.push(h); porId.set(id, h);
  });
  if (!huesos.length) { // modelo sin huesos: se anima entero
    const h = { id: '__modelo', obj: raiz, nombre: 'Modelo entero', rol: '', resto: raiz.quaternion.clone(), restoPos: raiz.position.clone(), esRaiz: true };
    huesos.push(h); porId.set(h.id, h);
  }
  porObjeto = new Map(huesos.map((h) => [h.obj, h]));
  correcciones = null;
  // orientación de cada hueso en reposo (para los movimientos automáticos)
  huesos.forEach((h) => { h.obj.quaternion.copy(h.resto); h.obj.position.copy(h.restoPos); });
  raiz.updateMatrixWorld(true);
  huesos.forEach((h) => { h.restoMundo = h.obj.getWorldQuaternion(new THREE.Quaternion()); h.posReposo = h.obj.getWorldPosition(new THREE.Vector3()); });
  // marcadores de articulaciones
  grupoAyudas.clear();
  const geo = new THREE.SphereGeometry(1, 14, 10);
  huesos.forEach((h) => {
    h.marca = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9 }));
    h.marca.renderOrder = 999;
    grupoAyudas.add(h.marca);
  });
  lineas = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff6b3d, depthTest: false, transparent: true, opacity: 0.8 }));
  lineas.renderOrder = 998;
  grupoAyudas.add(lineas);
  // huesos con forma de hueso (como en Maya o Blender): un rombo alargado de la articulación al hijo,
  // más ancho cerca del padre, para ver hacia dónde apunta cada uno
  const forma = new THREE.OctahedronGeometry(1, 0);
  forma.translate(0, 1, 0); forma.scale(1, 0.5, 1); // de y=0 a y=1, con lo más ancho cerca del principio
  const pos = forma.attributes.position;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - 0.5) < 1e-6) pos.setY(i, 0.18);
  forma.computeVertexNormals();
  huesos.forEach((h) => {
    if (!porObjeto.has(h.obj.parent)) return;
    h.forma = new THREE.Mesh(forma, new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false, transparent: true, opacity: 0.35, wireframe: true }));
    h.forma.renderOrder = 997;
    grupoAyudas.add(h.forma);
  });
}

// ---------- anillos de giro (como el manipulador de giro de Maya o Blender) ----------
// Rojo = eje X, verde = Y, azul = Z (del mundo) y el exterior celeste gira respecto a la cámara.
// Arrastrando a lo largo de un anillo, la articulación gira solo en ese eje.
let gizmo = null;
function crearGizmo() {
  gizmo = new THREE.Group(); gizmo.renderOrder = 999;
  const anillo = (color, radio, eje) => {
    const g = new THREE.Group(); g.userData.eje = eje;
    const vis = new THREE.Mesh(new THREE.TorusGeometry(radio, 0.045, 8, 72), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }));
    vis.renderOrder = 999; g.add(vis); g.userData.vis = vis;
    // zona de toque más gruesa e invisible: el dedo no tiene que acertar en la línea fina
    const toque = new THREE.Mesh(new THREE.TorusGeometry(radio, 0.3, 6, 48), new THREE.MeshBasicMaterial({ visible: false }));
    toque.userData.eje = eje; g.add(toque); g.userData.toque = toque;
    if (eje === 'x') g.rotation.y = Math.PI / 2;
    if (eje === 'y') g.rotation.x = Math.PI / 2;
    gizmo.add(g); return g;
  };
  anillo(0xff4d4d, 1, 'x'); anillo(0x4dd36b, 1, 'y'); anillo(0x4d8bff, 1, 'z'); anillo(0x9fd8ff, 1.25, 'vista');
  escena.add(gizmo);
}
function verGizmo() { return !!(ayudas.anillos !== false && sel && raiz && posando() && ['libre', 'x', 'y', 'z'].includes(modoPose) && porId.get(sel)); }
function actualizarGizmo() {
  if (!gizmo) crearGizmo();
  gizmo.visible = verGizmo();
  if (!gizmo.visible) return;
  const h = porId.get(sel), p = h.obj.getWorldPosition(new THREE.Vector3());
  gizmo.position.copy(p);
  // tamaño fijo en pantalla: unos 42 píxeles de radio (antes un 22 % de la pantalla: demasiado grande en el móvil)
  const altoZona = $('#tZona').clientHeight || 700;
  gizmo.scale.setScalar(camara.position.distanceTo(p) * Math.tan((camara.fov * RAD) / 2) * (42 / (altoZona / 2)));
  const vista = gizmo.children.find((g) => g.userData.eje === 'vista');
  vista.quaternion.copy(camara.quaternion); // el anillo exterior siempre de frente
  for (const g of gizmo.children) g.userData.vis.material.opacity = arrastre?.tipo === 'anillo' ? (arrastre.eje === g.userData.eje ? 1 : 0.15) : 0.9;
}
function anilloEn(x, y) {
  if (!gizmo?.visible) return null;
  const r = $('#tZona').getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camara);
  gizmo.updateMatrixWorld(true);
  const toques = gizmo.children.map((g) => g.userData.toque);
  const hits = ray.intersectObjects(toques, false);
  if (!hits.length) return null;
  // donde se cruzan dos anillos, el que está más de frente a la cámara (se ve redondo y se arrastra mejor)
  const alCam = camara.position.clone().sub(gizmo.position).normalize();
  const ejes = [...new Set(hits.map((x) => x.object.userData.eje))];
  return ejes.sort((p, q) => Math.abs(ejeDelAnillo(q).dot(alCam)) - Math.abs(ejeDelAnillo(p).dot(alCam)) || (p === 'vista') - (q === 'vista'))[0];
}
function ejeDelAnillo(eje) {
  if (eje === 'vista') return camara.getWorldDirection(new THREE.Vector3()).negate(); // hacia quien mira
  return new THREE.Vector3(eje === 'x' ? 1 : 0, eje === 'y' ? 1 : 0, eje === 'z' ? 1 : 0);
}
// ¿se puede posar ahora? (con el esqueleto oculto los anillos siguen: se toca el cuerpo y se elige el hueso)
const posando = () => !!raiz && !reproduciendo && !vistaClip && modoT === 'animar';
function actualizarAyudas() {
  grupoAyudas.visible = ayudas.huesos && posando();
  if (!grupoAyudas.visible) { if (posando() && sel) { raiz.updateMatrixWorld(true); actualizarGizmo(); } else if (gizmo) gizmo.visible = false; return; }
  raiz.updateMatrixWorld(true);
  const r = tamModelo * 0.008, v = new THREE.Vector3(), pts = []; // puntos pequeños: dejan ver el personaje
  // modelos con mucho pelo o ropa articulados (VRM): cientos de puntos tapan al personaje; solo se dibujan los del cuerpo
  const denso = huesos.reduce((n, h) => n + (esArticulable(h) ? 0 : 1), 0) > 20;
  for (const h of huesos) {
    h.obj.getWorldPosition(v);
    h.marca.position.copy(v);
    const elegido = h.id === sel;
    const oculto = denso && !elegido && !esArticulable(h);
    h.marca.visible = !oculto;
    if (oculto) { if (h.forma) h.forma.visible = false; continue; }
    h.marca.scale.setScalar(elegido ? r * 1.5 : r);
    h.marca.material.color.set(elegido ? 0xff6b3d : PE()[h.id]?.some((c) => c.f === f) ? 0xffd36b : 0xffffff);
    const padre = h.obj.parent;
    if (porObjeto.has(padre)) {
      const a0 = padre.getWorldPosition(new THREE.Vector3());
      pts.push(a0, v.clone());
      if (h.forma) { // rombo del padre a este hueso
        const dir = v.clone().sub(a0), L = dir.length();
        h.forma.visible = L > 1e-6;
        if (L > 1e-6) {
          h.forma.position.copy(a0);
          h.forma.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          h.forma.scale.set(Math.min(L * 0.12, r * 2.5), L, Math.min(L * 0.12, r * 2.5));
          h.forma.material.opacity = h.obj.parent === porId.get(sel)?.obj || h.id === sel ? 0.8 : 0.35;
        }
      }
    }
  }
  lineas.geometry.setFromPoints(pts);
  actualizarGizmo();
}

// ---------- claves ----------
// Curva de Bézier cúbica (como en CSS): bz = [x1, y1, x2, y2]; x en 0..1, y puede salirse (rebote)
function bezierY(bz, t) {
  if (t <= 0) return 0; if (t >= 1) return 1;
  const [x1, y1, x2, y2] = bz;
  const X = (u) => 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (X(m) < t) lo = m; else hi = m; }
  const u = (lo + hi) / 2;
  return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
}
// las curvas con nombre son Béziers exactas: así el editor gráfico parte de ellas
const BZ_CURVA = { suave: [1 / 3, 0, 2 / 3, 1], lineal: [1 / 3, 1 / 3, 2 / 3, 2 / 3], entrada: [1 / 3, 0, 2 / 3, 0], salida: [1 / 3, 1, 2 / 3, 1], rebote: [1 / 3, 1.56719, 2 / 3, 1] };
function curva(nombre, t, bz) {
  if (bz) return bezierY(bz, t);
  switch (nombre) {
    case 'lineal': return t;
    case 'entrada': return t * t * t;
    case 'salida': return 1 - (1 - t) ** 3;
    case 'rebote': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; }
    case 'paso': return 0;
    default: return t * t * (3 - 2 * t);
  }
}
const CURVAS = [['suave', 'Suave (arranca y frena)'], ['lineal', 'Lineal (velocidad constante)'], ['entrada', 'Arranque lento'], ['salida', 'Frenado lento'], ['rebote', 'Se pasa y vuelve (rebote)'], ['paso', 'Mantener (salto brusco)']];
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

// Tramo de una pista en el fotograma fr: [clave anterior, clave siguiente, avance 0..1 ya con su curva]
function tramoDe(pista, fr) {
  let a = pista[0], b = pista[0], t = 0;
  if (fr >= pista[pista.length - 1].f) a = b = pista[pista.length - 1];
  else if (fr > pista[0].f) {
    let i = 0; while (pista[i + 1].f <= fr) i++;
    a = pista[i]; b = pista[i + 1]; t = curva(a.curva, (fr - a.f) / (b.f - a.f), a.bz);
  }
  return [a, b, t];
}
const qI = new THREE.Quaternion(), qd = new THREE.Quaternion(), qd2 = new THREE.Quaternion();
// animación base de un hueso en el fotograma fr → q (giro) y p (posición)
function baseHueso(h, fr, q, p) {
  const pista = P.pistas[h.id];
  if (!pista?.length) { q.copy(h.resto); p.copy(h.restoPos); return; }
  const [a, b, t] = tramoDe(pista, fr);
  qa.fromArray(a.q); qb.fromArray(b.q);
  q.slerpQuaternions(qa, qb, t);
  if (a.p || b.p) {
    const pa = a.p || h.restoPos.toArray(), pb = b.p || h.restoPos.toArray();
    p.set(pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t);
  } else p.copy(h.restoPos);
}
// suma las capas i0..i1-1 encima de (q, p): cada capa gira el hueso (en su propio eje) y lo desplaza, con su peso
function sumarCapas(h, fr, i0, i1, q, p) {
  const capas = P.capas;
  for (let i = i0; i < i1; i++) {
    const L = capas[i], lp = L.pistas[h.id];
    if (L.mudo || !L.peso || !lp?.length) continue;
    const [a, b, t] = tramoDe(lp, fr);
    qa.fromArray(a.q); qb.fromArray(b.q);
    qd.slerpQuaternions(qa, qb, t);
    qd2.slerpQuaternions(qI, qd, L.peso);
    q.multiply(qd2);
    if (a.p || b.p) {
      const pa = a.p || [0, 0, 0], pb = b.p || [0, 0, 0];
      for (let e = 0; e < 3; e++) p.setComponent(e, p.getComponent(e) + (pa[e] + (pb[e] - pa[e]) * t) * L.peso);
    }
  }
}
const _qs = new THREE.Quaternion(), _ps = new THREE.Vector3();

function aplicarPose(fr) {
  const nC = P.capas?.length || 0;
  for (const h of huesos) {
    baseHueso(h, fr, h.obj.quaternion, h.obj.position);
    if (nC) sumarCapas(h, fr, 0, nC, h.obj.quaternion, h.obj.position);
  }
  raiz.updateMatrixWorld(true);
  aplicarGestos(fr);
  aplicarRigPose(fr); // v2: Non-Roll + correctivos + Bendy + Foot IK (procedural, no se guarda en claves)
}


// ======================================================================
// v2: RIG — Non-Roll, correctivos de volumen, Bendy (reparto) y Foot IK.
// Todo es procedural: aplicarPose() vuelve a poner las claves y luego se aplica encima,
// así que es idempotente y no cambia las claves guardadas. No corre mientras se arrastra un hueso.
// ======================================================================
function aplicarRigPose(fr) {
  if (!raiz || !P) return;
  if (arrastre && arrastre.tipo !== 'orbita' && arrastre.tipo !== 'pieza') return; // no pelear con el dedo
  const r = rigConf();
  if (r.nonRoll) aplicarNonRoll(r);
  if (r.correctivos || huesos.some((h) => h.obj.children.some((m) => m.userData?.escalaBase))) aplicarCorrectivos.call(null, !r.correctivos);
  if (Object.keys(r.bendy || {}).length) aplicarBendy(r);
  if (r.footIK && !rigEnCaptura && modoT === 'animar') aplicarFootIK();
  if (P.anclas?.length && !rigEnCaptura) aplicarAnclas(fr);
  raiz.updateMatrixWorld(true);
}

// v2 (1): Non-Roll. Descomposición swing-twist del giro del hijo respecto a su reposo:
// la torsión es la parte del cuaternión alrededor del eje largo local del hueso (Y en Three.js).
// El padre toma `reparto` (40 %) de esa torsión y el hijo conserva el resto (60 %).
function aplicarNonRoll(r) {
  const pares = [['hombroI', 'brazoI'], ['brazoI', 'antebrazoI'], ['hombroD', 'brazoD'], ['brazoD', 'antebrazoD'],
    ['cadera', 'musloI'], ['musloI', 'piernaI'], ['cadera', 'musloD'], ['musloD', 'piernaD']];
  const porRol = (rol) => huesos.find((h) => h.rol === rol);
  const ejeY = new THREE.Vector3(0, 1, 0);
  for (const [rp, rh] of pares) {
    const padre = porRol(rp), hijo = porRol(rh);
    if (!padre || !hijo) continue;
    const d = hijo.resto.clone().invert().multiply(hijo.obj.quaternion);
    if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
    const tw = new THREE.Quaternion(0, d.y, 0, d.w); // torsión alrededor de Y local
    if (tw.lengthSq() < 1e-8) continue;
    tw.normalize();
    const ang = 2 * Math.atan2(tw.y, tw.w);
    if (Math.abs(ang) < 2 * RAD) continue;
    const parte = ang * (r.reparto ?? 0.4);
    padre.obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(ejeY, parte));
    hijo.obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(ejeY, -parte));
    padre.obj.updateMatrixWorld(true); hijo.obj.updateMatrixWorld(true);
  }
}

// v2 (2a): Correctivos de volumen. Si una articulación dobla más que el umbral, los dos huesos
// vecinos se alargan un poco a lo largo de su eje (1/cos(ángulo/2), tope 1.12) y se aplastan en
// perpendicular para conservar el volumen (sx·sy·sz ≈ 1). Barato: solo 8 articulaciones.
const ARTICULACIONES_CORRECTIVO = [
  ['antebrazoI', 'brazoI', 40], ['antebrazoD', 'brazoD', 40],
  ['piernaI', 'musloI', 40], ['piernaD', 'musloD', 40],
  ['brazoI', 'hombroI', 60], ['brazoD', 'hombroD', 60],
  ['musloI', 'cadera', 60], ['musloD', 'cadera', 60],
];
function aplicarCorrectivos(apagado = false) {
  // Se estiran las PIEZAS del hueso (mallas hijas que no son huesos), no el hueso: lo que se escala en un hueso
  // lo heredan todos sus hijos (la mano y los dedos se estiraban también). Funciona en el muñeco y en los
  // personajes creados (una malla por hueso); en modelos de malla única con pesos no hace nada.
  const porRol = (rol) => huesos.find((h) => h.rol === rol);
  const escala = new Map();
  for (const [rolJ, rolA, umbral] of ARTICULACIONES_CORRECTIVO) {
    const j = porRol(rolJ), a = porRol(rolA);
    if (!j || !a) continue;
    const d = j.resto.clone().invert().multiply(j.obj.quaternion);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(d.w))) * 180 / Math.PI;
    const s = !apagado && ang > umbral ? Math.min(1.12, 1 / Math.cos((ang / 2) * RAD)) : 1;
    for (const h of [a, j]) escala.set(h, Math.max(escala.get(h) || 1, s));
  }
  for (const h of huesos) {
    if (!/^(brazo|antebrazo|muslo|pierna|hombro)/.test(h.rol || '')) continue;
    const s = escala.get(h) || 1;
    for (const m of h.obj.children) {
      if (m.isBone || !m.isMesh || m.isSkinnedMesh) continue;
      const u = m.userData;
      u.escalaBase ||= m.scale.clone(); u.posBase ||= m.position.clone();
      m.scale.set(u.escalaBase.x / Math.sqrt(s), u.escalaBase.y * s, u.escalaBase.z / Math.sqrt(s));
      m.position.copy(u.posBase).multiplyScalar(s); // la pieza sigue pegada a su articulación
    }
  }
}

// v2 (2b): Bendy Bones por REPARTO DE ROTACIÓN (sin nodos intermedios): el giro del hueso marcado
// se reparte en 3 partes iguales entre padre, hueso e hijo, así el codo/rodilla/columna curva en
// vez de doblar en bisagra. Insertar nodos Object3D intermedios habría roto las pistas, el
// exportador y la captura (que buscan huesos por nombre/rol), así que se eligió esta vía honesta.
// Máximo 3 segmentos por hueso (el propio hueso + padre + hijo): presupuesto de teléfono.
function aplicarBendy(r) {
  for (const [id, on] of Object.entries(r.bendy || {})) {
    if (!on) continue;
    const h = porId.get(id);
    if (!h) continue;
    const d = h.resto.clone().invert().multiply(h.obj.quaternion);
    if (Math.abs(d.w) > 0.9999) continue;
    const tercio = new THREE.Quaternion().slerp(d, 1 / 3);
    const padre = porObjeto.get(h.obj.parent);
    const hijo = h.obj.children.map((o) => porObjeto.get(o)).find(Boolean);
    if (padre) padre.obj.quaternion.multiply(tercio);
    h.obj.quaternion.copy(h.resto).multiply(new THREE.Quaternion().slerp(d, 1 / 3));
    if (hijo) hijo.obj.quaternion.multiply(tercio);
    h.obj.updateMatrixWorld(true);
  }
}

// v2 (5): Foot IK procedural. Trazo hacia abajo con Raycaster desde el tobillo hasta el suelo
// (plano de sombras del suelo; si no hay malla, plano y = suelo.position.y, que encuadrar()
// pone en el punto más bajo del modelo). La cadera baja/sube con la media de ambos pies
// (la mitad de la diferencia cuando un pie está plantado) y el pie casi apoyado se aplana.
const _rayoSuelo = new THREE.Raycaster();
function alturaSueloEn(x, z) {
  const y0 = suelo ? suelo.position.y : 0;
  if (sueloSombras) {
    _rayoSuelo.set(new THREE.Vector3(x, y0 + tamModelo * 2, z), new THREE.Vector3(0, -1, 0));
    const hit = _rayoSuelo.intersectObject(sueloSombras, false)[0];
    if (hit) return hit.point.y;
  }
  return y0;
}
// ---------- puntos fijos: una mano o un pie se queda clavado en un punto del espacio durante unos fotogramas ----------
function cadenaDe(h) { // cadena de dos huesos que lleva a la mano o al pie: { m, r, e } (hombro/muslo, codo/rodilla, mano/pie)
  const lado = (h.rol || '').slice(-1);
  const base = (h.rol || '').replace(/[DI]$/, '');
  const hijo = (x) => huesos.find((c) => c.obj.parent === x.obj && !c.esRaiz);
  let m, r, e;
  if (base === 'pie') { m = huesos.find((x) => x.rol === 'muslo' + lado); r = huesos.find((x) => x.rol === 'pierna' + lado); e = h; }
  else if (base === 'antebrazo') { m = huesos.find((x) => x.rol === 'brazo' + lado); r = h; e = hijo(h); }
  else if (base === 'pierna') { m = huesos.find((x) => x.rol === 'muslo' + lado); r = h; e = huesos.find((x) => x.rol === 'pie' + lado); }
  else if (h.obj.parent && porObjeto.has(h.obj.parent)) { const p = porObjeto.get(h.obj.parent); if (p.rol?.startsWith('antebrazo')) return cadenaDe(p); }
  return m && r && e ? { m, r, e } : null;
}
// IK de dos huesos (hombro→codo→mano): lleva el extremo e a T doblando m y r, sin tocar nada más
function resolverDosHuesos(m, r, e, T) {
  const W = (o) => o.getWorldPosition(new THREE.Vector3());
  raiz.updateMatrixWorld(true);
  const H = W(m.obj), K = W(r.obj), A = W(e.obj);
  const l1 = H.distanceTo(K), l2 = K.distanceTo(A);
  const dHT = T.clone().sub(H), d = Math.min(Math.max(dHT.length(), Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);
  dHT.normalize();
  let pol = K.clone().sub(H); pol.sub(dHT.clone().multiplyScalar(pol.dot(dHT)));
  if (pol.lengthSq() < 1e-10) pol = new THREE.Vector3(0, 0, 1);
  pol.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const girar = (hueso, desde, hacia) => {
    const piv = W(hueso.obj), u = desde.clone().sub(piv), v = hacia.clone().sub(piv);
    if (u.lengthSq() < 1e-12 || v.lengthSq() < 1e-12) return;
    const nuevo = new THREE.Quaternion().setFromUnitVectors(u.normalize(), v.normalize()).multiply(hueso.obj.getWorldQuaternion(new THREE.Quaternion()));
    hueso.obj.quaternion.copy(hueso.obj.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(nuevo)); hueso.obj.updateMatrixWorld(true);
  };
  girar(m, K, H.clone().addScaledVector(dHT, a).addScaledVector(pol, hh));
  girar(r, W(e.obj), H.clone().addScaledVector(dHT, d));
}
function aplicarAnclas(fr) {
  for (const an of P.anclas) {
    const rampa = 3; // fotogramas para entrar y salir suavemente
    const w = Math.min(1, (fr - an.f0 + 1) / rampa, (an.f1 - fr + 1) / rampa);
    if (w <= 0) continue;
    const e = porId.get(an.id), cad = e && cadenaDe(e); if (!cad) continue;
    const real = cad.e.obj.getWorldPosition(new THREE.Vector3());
    const T = real.lerp(new THREE.Vector3(...an.pos), suave(w));
    resolverDosHuesos(cad.m, cad.r, cad.e, T);
  }
}
function fijarPuntoAqui() {
  const h = sel && porId.get(sel), cad = h && cadenaDe(h);
  if (!cad) { avisar('Elige una mano, un pie, un codo o una rodilla (toca su esfera) y vuelve a intentarlo', 4000); return; }
  ui.pedirTexto('¿Cuántos fotogramas se queda fijo desde aquí?', '12').then((t) => {
    const n = Math.max(2, Math.min(P.duracion, parseInt(t, 10) || 0)); if (!parseInt(t, 10)) return;
    aplicarPose(f);
    apuntar();
    (P.anclas ||= []).push({ id: cad.e.id, pos: cad.e.obj.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(4)), f0: f, f1: Math.min(P.duracion - 1, f + n - 1) });
    programarGuardado(); aplicarPose(f); pedirRender();
    avisar(`«${cad.e.nombre}» queda fijo en este punto durante ${n} fotogramas`, 3500);
  });
}

function aplicarFootIK() {
  // Los pies no atraviesan el suelo y, si están cerca, se quedan apoyados: se doblan las piernas (IK de dos
  // huesos: muslo y pierna) en vez de mover la cadera. Antes la cadera subía y no dejaba agacharse.
  raiz.updateMatrixWorld(true);
  for (const L of ['I', 'D']) {
    const m = huesos.find((h) => h.rol === 'muslo' + L), r = huesos.find((h) => h.rol === 'pierna' + L), p = huesos.find((h) => h.rol === 'pie' + L);
    if (!m || !r || !p) continue;
    const W = (o) => o.getWorldPosition(new THREE.Vector3());
    // altura del tobillo sobre el suelo en reposo (el suelo se pone en el punto más bajo del modelo)
    let alto = p.posReposo && suelo ? p.posReposo.y - suelo.position.y : tamModelo * 0.04;
    if (!(alto > 0 && alto < tamModelo * 0.2)) alto = tamModelo * 0.04;
    const A = W(p.obj), sueloY = alturaSueloEn(A.x, A.z);
    const falta = sueloY + alto - A.y; // >0: el pie se hunde
    if (falta < tamModelo * 0.002) {
      if (-falta < tamModelo * 0.02) { // casi apoyado: planta plana
        const pq = p.obj.parent.getWorldQuaternion(new THREE.Quaternion());
        p.obj.quaternion.slerp(pq.clone().invert().multiply(p.restoMundo), 0.5); p.obj.updateMatrixWorld(true);
      }
      continue;
    }
    const H = W(m.obj), K = W(r.obj), T = A.clone(); T.y = sueloY + alto;
    const l1 = H.distanceTo(K), l2 = K.distanceTo(A);
    const dHT = T.clone().sub(H), d = Math.min(Math.max(dHT.length(), Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);
    dHT.normalize();
    let pol = K.clone().sub(H); pol.sub(dHT.clone().multiplyScalar(pol.dot(dHT)));
    if (pol.lengthSq() < 1e-10) pol = new THREE.Vector3(0, 0, 1);
    pol.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const girar = (hh, desde, hacia) => {
      const piv = W(hh.obj), u = desde.clone().sub(piv), v = hacia.clone().sub(piv);
      if (u.lengthSq() < 1e-12 || v.lengthSq() < 1e-12) return;
      const nuevo = new THREE.Quaternion().setFromUnitVectors(u.normalize(), v.normalize()).multiply(hh.obj.getWorldQuaternion(new THREE.Quaternion()));
      hh.obj.quaternion.copy(hh.obj.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(nuevo)); hh.obj.updateMatrixWorld(true);
    };
    girar(m, K, H.clone().addScaledVector(dHT, a).addScaledVector(pol, h));
    girar(r, W(p.obj), H.clone().addScaledVector(dHT, d));
    const pq = p.obj.parent.getWorldQuaternion(new THREE.Quaternion());
    p.obj.quaternion.copy(pq.invert().multiply(p.restoMundo)); p.obj.updateMatrixWorld(true); // planta plana
  }
}

function ponerClave(h, fr, conPos = false, curvaN) {
  const pista = (PE()[h.id] ||= []);
  let c = pista.find((x) => x.f === fr);
  if (!c) { c = { f: fr, curva: curvaN || 'suave' }; pista.push(c); pista.sort((a, b) => a.f - b.f); }
  if (curvaN) c.curva = curvaN;
  if (capaAct) { // una capa guarda solo su diferencia: lo de debajo (base y capas anteriores) y lo de encima se quitan
    const i = P.capas.indexOf(capaAct), nC = P.capas.length;
    const bajo = new THREE.Quaternion(), pb = new THREE.Vector3(); baseHueso(h, fr, bajo, pb); sumarCapas(h, fr, 0, i, bajo, pb);
    const sobre = new THREE.Quaternion(), ps = new THREE.Vector3(); sumarCapas(h, fr, i + 1, nC, sobre, ps);
    const d = bajo.invert().multiply(h.obj.quaternion).multiply(sobre.invert());
    c.q = d.toArray().map((v) => +v.toFixed(6));
    const dp = h.obj.position.clone().sub(pb).sub(ps);
    if (conPos || c.p || dp.lengthSq() > 1e-10) c.p = dp.toArray().map((v) => +v.toFixed(5));
    return;
  }
  c.q = h.obj.quaternion.toArray().map((v) => +v.toFixed(6));
  if (conPos || c.p || !h.obj.position.equals(h.restoPos)) c.p = h.obj.position.toArray().map((v) => +v.toFixed(5));
}

function clavesEnTodas() {
  const s = new Set();
  Object.values(PE()).forEach((p) => p.forEach((c) => s.add(c.f)));
  Object.values(P.gestos || {}).forEach((p) => p.forEach((c) => s.add(c.f)));
  return [...s].sort((a, b) => a - b);
}
function clavePrevia() { return [...clavesEnTodas()].reverse().find((x) => x < f) ?? null; }

// ======================================================================
// Modelos
// ======================================================================
function munecoEjemplo() {
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 });
  const PIEL = mat(0xf5c6a5), CAMISA = mat(0x4c8ef7), PANTALON = mat(0x3b4a6b), ZAPATO = mat(0x2f2a38), OSCURO = mat(0x2a2433);
  const grupo = new THREE.Group(); grupo.name = 'Muneco';
  const hueso = (nombre, padre, x, y, z) => { const b = new THREE.Bone(); b.name = nombre; b.position.set(x, y, z); (padre || grupo).add(b); return b; };
  const capsula = (padre, r, largo, material, dir = -1, ex = 1, ez = 1) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, largo - 2 * r), 6, 14), material);
    m.position.y = (dir * largo) / 2; m.scale.set(ex, 1, ez); padre.add(m); return m;
  };
  const cadera = hueso('Hips', null, 0, 0.98, 0);
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), PANTALON); pelvis.scale.set(0.16, 0.1, 0.11); cadera.add(pelvis);
  const columna = hueso('Spine', cadera, 0, 0.08, 0); capsula(columna, 0.12, 0.22, CAMISA, 1, 1.15, 0.8);
  const pecho = hueso('Chest', columna, 0, 0.2, 0); capsula(pecho, 0.15, 0.24, CAMISA, 1, 1.15, 0.75);
  const cuello = hueso('Neck', pecho, 0, 0.25, 0); capsula(cuello, 0.045, 0.1, PIEL, 1);
  const cabeza = hueso('Head', cuello, 0, 0.09, 0);
  const craneo = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), PIEL); craneo.position.y = 0.11; craneo.scale.set(1, 1.1, 1); cabeza.add(craneo);
  const pelo = new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), mat(0x4a3426)); pelo.position.y = 0.13; cabeza.add(pelo);
  for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), OSCURO); o.position.set(s * 0.045, 0.12, 0.112); cabeza.add(o); }
  const nariz = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), PIEL); nariz.position.set(0, 0.09, 0.125); cabeza.add(nariz);
  // v2 (4a): hueso de mandíbula, hijo de Head; lo mueve la forma bocaAbierta (ver aplicarGestos).
  hueso('Jaw', cabeza, 0, 0.03, -0.01);
  for (const [lado, s] of [['Left', 1], ['Right', -1]]) {
    const hombro = hueso(lado + 'Shoulder', pecho, s * 0.07, 0.2, 0);
    const brazo = hueso(lado + 'Arm', hombro, s * 0.13, 0, 0); brazo.rotation.z = s * 0.12; capsula(brazo, 0.05, 0.28, CAMISA);
    const ante = hueso(lado + 'ForeArm', brazo, 0, -0.28, 0); capsula(ante, 0.042, 0.26, PIEL);
    const mano = hueso(lado + 'Hand', ante, 0, -0.26, 0);
    const pm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), PIEL); pm.position.y = -0.05; pm.scale.set(0.8, 1.1, 0.6); mano.add(pm);
    // v2 (3): dedos con huesos (pulgar 2 falanges, resto 3) para que poseMano() y la captura de
    // manos funcionen en el muñeco. Nombres estilo Mixamo (LeftThumb1, LeftIndex1…) para que
    // dedosDe() los encuentre por sus expresiones (thumb/index/middle/ring/pinky).
    const dedo = (nombre, padre, x, y, z, largo, rotZ = 0) => {
      const b = hueso(nombre, padre, x, y, z);
      if (rotZ) b.rotation.z = rotZ;
      capsula(b, 0.008, largo, PIEL);
      return b;
    };
    const pul1 = dedo(lado + 'Thumb1', mano, s * 0.045, -0.03, 0.02, 0.028, s * 0.6);
    dedo(lado + 'Thumb2', pul1, 0, -0.028, 0, 0.024, 0);
    for (const [nom, off, largo] of [['Index', -0.032, 0.032], ['Middle', -0.011, 0.034], ['Ring', 0.011, 0.03], ['Pinky', 0.03, 0.024]]) {
      const f1 = dedo(lado + nom + '1', mano, s * off, -0.085, 0, largo, 0);
      const f2 = dedo(lado + nom + '2', f1, 0, -largo, 0, largo * 0.9, 0);
      dedo(lado + nom + '3', f2, 0, -largo * 0.9, 0, largo * 0.8, 0);
    }
    const muslo = hueso(lado + 'UpLeg', cadera, s * 0.09, -0.04, 0); capsula(muslo, 0.07, 0.44, PANTALON);
    const pierna = hueso(lado + 'Leg', muslo, 0, -0.44, 0); capsula(pierna, 0.058, 0.42, PANTALON);
    const pie = hueso(lado + 'Foot', pierna, 0, -0.42, 0);
    const zapato = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), ZAPATO); zapato.position.set(0, -0.03, 0.05); pie.add(zapato);
  }
  return { raiz: grupo, animaciones: [] };
}

async function leerModelo(buffer, nombre) {
  const ext = (nombre.split('.').pop() || '').toLowerCase();
  if (ext === 'fbx') {
    const o = new FBXLoader().parse(buffer, '');
    return { raiz: o, animaciones: o.animations || [] };
  }
  const g = await new GLTFLoader().parseAsync(buffer, '');
  const { fusionarPesos } = await import('./importarModelo.js');
  fusionarPesos(g.scene);
  leerVRM(g);
  return { raiz: g.scene, animaciones: g.animations || [] };
}

// ---------- avatares VRM (VRoid, VTubers): cara y físicas que ya traen ----------
// Un VRM es un GLB con extensiones: «expresiones» (qué formas de la cara mover y cuánto para A, I, U, E, O,
// parpadeo, alegría…) y «huesos con resorte» (pelo, ropa). Se pasan a lo que usa la app:
// - las expresiones, a las formas de la cara de la app (bocaAbierta = A, labiosO = O, sonrisa = alegría…),
//   así funcionan visemas, expresiones, hablar, parpadeos y la captura de la cara;
// - los resortes, a cadenas de físicas.
// Los VRM 0.x miran hacia −Z: se giran 180° para que miren hacia delante como espera la app.
const VRM_A_APP = { // nombre de la expresión VRM (0.x o 1.0) → forma de la app
  a: 'bocaAbierta', aa: 'bocaAbierta', o: 'labiosO', oh: 'labiosO', u: 'labiosO', ou: 'labiosO',
  joy: 'sonrisa', happy: 'sonrisa', fun: 'sonrisa', sorrow: 'bocaTriste', sad: 'bocaTriste',
  angry: 'cejasEnojo', surprised: 'cejasArriba', blink: 'entrecerrar',
  // visemas I y E, y cada ojo por separado (guiños): formas extra de la app que solo existen en modelos que las traen
  i: 'visemaI', ih: 'visemaI', e: 'visemaE', ee: 'visemaE',
  blink_l: 'cerrarOjoI', blinkleft: 'cerrarOjoI', blink_r: 'cerrarOjoD', blinkright: 'cerrarOjoD',
};
const FORMAS_EXTRA = ['visemaI', 'visemaE', 'cerrarOjoI', 'cerrarOjoD'];
const VRM_EXTRA = { sorrow: 'cejasTristes', sad: 'cejasTristes' }; // la tristeza también mueve las cejas
function leerVRM(g) {
  const json = g.parser?.json, v0 = json?.extensions?.VRM, v1 = json?.extensions?.VRMC_vrm, sb1 = json?.extensions?.VRMC_springBone;
  if (!v0 && !v1) return;
  // índice de nodo y de malla de glTF → objetos de three
  const nodos = new Map(), mallas = new Map();
  g.scene.traverse((o) => {
    const a = g.parser.associations.get(o);
    if (a?.nodes != null) nodos.set(a.nodes, o);
    if (a?.meshes != null) { if (!mallas.has(a.meshes)) mallas.set(a.meshes, []); mallas.get(a.meshes).push(o); }
  });
  const formas = {}; // forma de la app → [{ malla, i, w }]
  const poner = (app, objs, i, w) => { for (const o of objs || []) if (o.morphTargetInfluences) (formas[app] ||= []).push({ malla: o, i, w }); };
  if (v0) {
    for (const gr of v0.blendShapeMaster?.blendShapeGroups || []) {
      const preset = (gr.presetName === 'unknown' ? gr.name : gr.presetName || gr.name || '').toLowerCase();
      for (const app of [VRM_A_APP[preset], VRM_EXTRA[preset]].filter(Boolean)) for (const b of gr.binds || []) poner(app, mallas.get(b.mesh), b.index, (b.weight ?? 100) / 100);
    }
  } else {
    const ex = v1.expressions || {};
    for (const [nombre, e] of Object.entries({ ...(ex.preset || {}), ...(ex.custom || {}) })) {
      for (const app of [VRM_A_APP[nombre.toLowerCase()], VRM_EXTRA[nombre.toLowerCase()]].filter(Boolean)) for (const b of e.morphTargetBinds || []) { const n = nodos.get(b.node); poner(app, n ? [n, ...n.children.filter((c) => c.isMesh)] : [], b.index, b.weight ?? 1); }
    }
  }
  // resortes: la raíz de cada cadena (con su rigidez, frenado y peso pasados a la escala de la app)
  const fisicas = [];
  const cadena = (o, stiff, drag, grav) => o && fisicas.push({ nombre: o.name, rigidez: limitar(stiff * 0.1, 0.03, 0.6), amortiguacion: limitar(drag * 0.6, 0.1, 0.7), gravedad: limitar(grav > 0 ? grav * 0.3 : 0.1, 0, 0.5) });
  if (v0) for (const gr of v0.secondaryAnimation?.boneGroups || []) for (const b of gr.bones || []) cadena(nodos.get(b), gr.stiffiness ?? 1, gr.dragForce ?? 0.4, gr.gravityPower ?? 0);
  if (sb1) for (const sp of sb1.springs || []) { const j = sp.joints?.[0]; if (j) cadena(nodos.get(j.node), j.stiffness ?? 1, j.dragForce ?? 0.4, j.gravityPower ?? 0); }
  // Los VRM traen sombreado MToon y three los carga sin luz (se ven planos): se pasan a material toon con luz y tres tonos.
  // El material original se guarda para exportar el modelo tal cual (sin luz, como lo trae).
  const rampa = new THREE.DataTexture(new Uint8Array([170, 222, 255]), 3, 1, THREE.RedFormat);
  rampa.minFilter = rampa.magFilter = THREE.NearestFilter; rampa.needsUpdate = true;
  const hechos = new Map();
  const aToon = (m) => {
    if (!m?.isMeshBasicMaterial) return m;
    if (!hechos.has(m)) {
      const t = new THREE.MeshToonMaterial({ map: m.map, color: m.color, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, depthWrite: m.depthWrite, gradientMap: rampa });
      t.name = m.name; t.userData.exportar = m; hechos.set(m, t);
    }
    return hechos.get(m);
  };
  g.scene.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(aToon) : aToon(o.material); });
  if (v0) g.scene.rotation.y = Math.PI; // VRM 0.x mira hacia −Z
  // no enumerable: así no se cuela en los 'extras' del GLB al exportar (lleva referencias a mallas enteras)
  Object.defineProperty(g.scene.userData, 'vrm', { value: { version: v0 ? 0 : 1, formas, fisicas }, enumerable: false, configurable: true, writable: true });
}

function ponerModelo({ raiz: r, animaciones }) {
  if (raiz) escena.remove(raiz);
  raiz = r;
  escena.add(raiz);
  clips = animaciones;
  mixer = clips.length ? new THREE.AnimationMixer(raiz) : null;
  sel = null;
  prepararHuesos();
  montarCara();
  // quitar de las pistas los huesos que este modelo no tiene
  for (const k of Object.keys(P.pistas)) if (!porId.has(k)) delete P.pistas[k];
  encuadrar();
  aplicarEscena();
  todo();
}

async function cargarArchivo(archivos) {
  $('#tCargando').hidden = false;
  try {
    const imp = await import('./importarModelo.js');
    const principal = imp.modeloPrincipal(archivos);
    if (!principal) throw new Error('Elige un archivo .obj, .glb, .gltf o .fbx');
    const tipo = principal.name.split('.').pop().toLowerCase();
    const modelo = await imp.leerArchivos(archivos);
    if (modelo.gltf) leerVRM(modelo.gltf); // avatares VRM: cara y físicas
    if (Object.keys(P.pistas).length && !(await ui.confirmar('¿Cambiar de modelo?', 'Las claves de huesos que el modelo nuevo no tenga se perderán.', 'Cambiar'))) return;
    apuntar();
    const archivoId = 'modelo-' + nuevoId();
    // OBJ y GLTF con archivos aparte se guardan como un GLB con todo dentro; GLB y FBX tal cual
    let blob, nombre = principal.name;
    if (tipo === 'obj' || tipo === 'gltf') { blob = await imp.aGLB(modelo.raiz, modelo.animaciones); nombre = principal.name.replace(/\.(obj|gltf)$/i, '.glb'); }
    else blob = new Blob([await principal.arrayBuffer()]);
    nuevas.set(archivoId, blob);
    P.modelo = { tipo: 'archivo', archivoId, nombre };
    P.rig = { ...RIG_BASE, bendy: {} }; // modelo cargado: el rig nuevo empieza apagado (no hereda el del muñeco)
    ponerModelo(modelo);
    rigHumanoideInicial(); // humanoide completo: sin torsión de «caramelo» y con correctivos de volumen desde el primer minuto
    programarGuardado(300);
    const nh = huesos[0]?.id === '__modelo' ? 0 : huesos.length;
    avisar(modelo.aviso || (nh ? `Modelo cargado: ${nh} huesos${clips.length ? ` y ${clips.length} animaciones (en la varita)` : ''}. Toca una esfera para posar.`
      : `Modelo cargado${tipo === 'obj' ? ' (los OBJ no traen huesos)' : ''}: se mueve y gira entero. Para animar sus partes, ábrelo en Esculpir → Importar y ponle huesos.`), 6000);
    // huesos de pelo creados con la app (Pelo1_1, Pelo2_1…): se les ponen físicas de pelo
    const vrm = raiz.userData.vrm;
    if (vrm?.fisicas?.length) {
      let n = 0;
      for (const c of vrm.fisicas) {
        const h = huesos.find((x) => x.nombre === c.nombre);
        if (!h || (P.fisicas || []).some((x) => x.raiz === h.id)) continue;
        (P.fisicas ||= []).push({ raiz: h.id, preset: 'pelo', rigidez: c.rigidez, amortiguacion: c.amortiguacion, gravedad: c.gravedad, suelo: true }); n++;
      }
      setTimeout(() => avisar(`Avatar VRM: ${Object.keys(vrm.formas).length} expresiones de cara listas y ${n} cadenas de pelo o ropa con físicas. Anima y toca Físicas → Simular.`, 6000), 6400);
    }
    const raicesPelo = huesos.filter((h) => /^Pelo\d+_1$/.test(h.nombre) && !(P.fisicas || []).some((c) => c.raiz === h.id));
    if (raicesPelo.length) { const pp = PRESETS_FISICA.pelo; for (const h of raicesPelo) (P.fisicas ||= []).push({ raiz: h.id, preset: 'pelo', rigidez: pp.rigidez, amortiguacion: pp.amortiguacion, gravedad: pp.gravedad, suelo: true }); setTimeout(() => avisar(`Encontré ${raicesPelo.length} mechones de pelo con huesos: ya tienen físicas. Anima y toca Físicas → Simular.`, 5000), 6400); }
    const tri = triangulosModelo();
    if (tri > 300000) setTimeout(() => avisar(`Modelo pesado: ${tri.toLocaleString('es')} triángulos. Si en el teléfono va lento, usa ⋮ → «Optimizar modelo».`, 6000), 6200);
    emitir('modelo3d');
  } catch (e) {
    console.error(e);
    avisar('No se pudo abrir el modelo: ' + (e?.message || e) + '. Formatos: OBJ (con su .mtl e imágenes), GLB, GLTF o FBX.', 6000);
  } finally {
    $('#tCargando').hidden = true;
  }
}

function usarEjemplo() {
  apuntar();
  P.modelo = { tipo: 'ejemplo' };
  rigNuevo(); // v2: personaje nuevo: rig completo en ON
  ponerModelo(munecoEjemplo());
  programarGuardado(300);
  avisar('Muñeco listo. Toca una esfera (articulación) y arrástrala para posar. En el espacio vacío giras la cámara.', 4500);
  emitir('modelo3d');
}

// ======================================================================
// Abrir, guardar, deshacer
// ======================================================================
export async function abrir3D(id, ayudasUi) {
  ui = ayudasUi;
  iniciar();
  P = await almacen.leerProyecto(id);
  P.pistas ||= {}; P.capas ||= []; P.anclas ||= []; capaAct = null; P.gestos ||= {}; P.duracion ||= 48; P.fps ||= 24; P.bucle ??= true;
  if (!P.rig) P.rig = { nonRoll: false, reparto: 0.4, correctivos: false, footIK: false, bendy: {} }; // v2: proyecto viejo: el rig nuevo no cambia sus animaciones
  marcandoCara = null;
  nuevas = new Map(); pilaD = []; pilaR = []; f = 0; sel = null;
  for (const s of ['inicio', 'editor', 'marioneta', 'guia', 'pixel', 'esculpir']) { const e = $('#' + s); if (e) e.hidden = true; }
  $('#tresd').hidden = false;
  redimensionar();
  if (raiz) { escena.remove(raiz); raiz = null; }
  huesos = []; grupoAyudas.clear();
  if (P.modelo?.tipo === 'ejemplo') ponerModelo(munecoEjemplo());
  else if (esCreado()) ponerModelo(construirDesdeReceta());
  else if (P.modelo?.tipo === 'biblioteca' && /^recursos\/modelos\/[\w-]+\.(glb|vrm)$/.test(P.modelo.ruta || '')) {
    $('#tCargando').hidden = false;
    try {
      const r = await fetch(P.modelo.ruta);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      ponerModelo(await leerModelo(await r.arrayBuffer(), P.modelo.ruta));
      // proyecto nuevo con un humanoide: Non-Roll y correctivos desde el primer minuto (como al importar un archivo)
      if (!P.rig || !Object.values({ ...P.rig, bendy: 0, reparto: 0, look: 0 }).some(Boolean)) rigHumanoideInicial();
    } catch (e) { console.error(e); avisar('No se pudo leer el modelo de la biblioteca'); }
    $('#tCargando').hidden = true;
  }
  else if (P.modelo?.archivoId) {
    $('#tCargando').hidden = false;
    try {
      const celdas = await almacen.leerCeldas(id);
      const blob = celdas.get(P.modelo.archivoId);
      ponerModelo(await leerModelo(await blob.arrayBuffer(), P.modelo.nombre));
    } catch (e) { console.error(e); avisar('No se pudo leer el modelo guardado'); }
    $('#tCargando').hidden = true;
  }
  if (P.camara) Object.assign(orb, { ...P.camara, objetivo: new THREE.Vector3().fromArray(P.camara.objetivo) });
  piezaSel = null;
  aplicarEscena();
  ponerModoT(esCreado() ? 'modelar' : 'animar', false);
  emitir('abrir3d');
}

function rigHumanoideInicial() {
  if (['cadera', 'brazoI', 'brazoD', 'musloI', 'musloD'].every((r) => huesos.some((h) => h.rol === r))) P.rig = { ...RIG_BASE, nonRoll: true, correctivos: true, bendy: {} }; // Foot IK sigue apagado
}
let tGuardar = 0;
function programarGuardado(ms = 1200) { clearTimeout(tGuardar); tGuardar = setTimeout(() => { tGuardar = 0; guardar(); }, ms); }
// si la app pasa a segundo plano (o se cierra) con un guardado pendiente, se guarda ya en vez de esperar
const guardarYa = () => { if (tGuardar) { clearTimeout(tGuardar); tGuardar = 0; guardar(); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardarYa(); });
window.addEventListener('pagehide', guardarYa);
async function guardar() {
  if (!P) return;
  clearTimeout(tGuardar);
  P.modificado = Date.now();
  P.camara = { theta: orb.theta, phi: orb.phi, dist: orb.dist, objetivo: orb.objetivo.toArray() };
  if (raiz) {
    const a = ayudas.huesos; ayudas.huesos = false;
    render();
    const c = document.createElement('canvas'); c.width = 240; c.height = 240;
    const src = renderer.domElement, s = Math.min(src.width, src.height);
    const x = c.getContext('2d');
    x.fillStyle = '#23232b'; x.fillRect(0, 0, 240, 240);
    x.drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, 240, 240);
    P.miniatura = c.toDataURL('image/png');
    ayudas.huesos = a; pedirRender();
  }
  const pendientes = new Map(nuevas);
  await almacen.guardarProyecto(P, pendientes, new Set([P.modelo?.archivoId, P.modelo?.original].filter(Boolean)));
  for (const k of pendientes.keys()) nuevas.delete(k);
}

const foto = () => JSON.stringify({ pistas: P.pistas, capas: P.capas || [], anclas: P.anclas || [], gestos: P.gestos || {}, fisicas: P.fisicas || [], duracion: P.duracion, receta: P.modelo?.receta || null, rig: P.rig || null });
function apuntar() { pilaD.push(foto()); if (pilaD.length > 80) pilaD.shift(); pilaR = []; botones(); }
// Propagar un arreglo (como el editor de poses de DeepMotion): la diferencia entre la pose de antes del último
// cambio (la guardada para deshacer) y la de ahora en este fotograma se aplica a los vecinos, más cuanto más cerca
function propagarArreglo(N) {
  if (capaAct) { avisar('Propagar el arreglo solo funciona en la animación base. Elige «Base» en Capas.', 4000); return; }
  const prev = pilaD[pilaD.length - 1];
  if (!prev) { avisar('Primero corrige la pose en este fotograma.', 3000); return; }
  const antes = JSON.parse(prev).pistas || {};
  const cambios = [];
  for (const h of huesos) {
    const ca = P.pistas[h.id]?.find((c) => c.f === f), cb = antes[h.id]?.find((c) => c.f === f);
    if (!ca || !cb) continue;
    const qA = new THREE.Quaternion().fromArray(cb.q), qN = new THREE.Quaternion().fromArray(ca.q);
    const dp = ca.p && cb.p ? ca.p.map((v, i) => v - cb.p[i]) : null;
    if (Math.abs(qA.dot(qN)) > 0.999995 && !(dp && dp.some((v) => Math.abs(v) > 1e-6))) continue;
    cambios.push({ h, delta: qA.invert().multiply(qN), dp });
  }
  if (!cambios.length) { avisar('No encuentro un arreglo en este fotograma: gira o mueve un hueso aquí y vuelve a intentarlo.', 4000); return; }
  apuntar();
  const q = new THREE.Quaternion(), d = new THREE.Quaternion(), I = new THREE.Quaternion();
  let n = 0;
  for (const { h, delta, dp } of cambios) {
    for (const c of P.pistas[h.id]) {
      const dist = Math.abs(c.f - f);
      if (!dist || dist > N) continue;
      const w = suave(1 - dist / (N + 1));
      q.fromArray(c.q).multiply(d.slerpQuaternions(I, delta, w));
      c.q = q.toArray().map((v) => +v.toFixed(6));
      if (dp && c.p) c.p = c.p.map((v, i) => +(v + dp[i] * w).toFixed(5));
      n++;
    }
  }
  aplicarPose(f); todo(); programarGuardado();
  avisar(`Arreglo de ${cambios.length} hueso${cambios.length > 1 ? 's' : ''} llevado a ${n} claves vecinas (±${N} fotogramas).`, 3500);
  emitir('pose3d:propagar');
}
function restaurar(j) {
  const e = JSON.parse(j);
  P.pistas = e.pistas; P.capas = e.capas || []; P.anclas = e.anclas || []; if (capaAct) capaAct = P.capas.find((c) => c.id === capaAct.id) || null; P.gestos = e.gestos || {}; P.fisicas = e.fisicas || []; P.duracion = e.duracion; if (e.rig) P.rig = e.rig; f = Math.min(f, P.duracion - 1);
  if (e.receta && esCreado()) { P.modelo.receta = e.receta; reconstruir(); pintarPestana(); }
  todo(); programarGuardado();
}
function deshacer() { if (!pilaD.length) return; pilaR.push(foto()); restaurar(pilaD.pop()); vibrar(); botones(); }
function rehacer() { if (!pilaR.length) return; pilaD.push(foto()); restaurar(pilaR.pop()); vibrar(); botones(); }
function botones() { $('#tDeshacer').disabled = !pilaD.length; $('#tRehacer').disabled = !pilaR.length; }

export async function salir3D() {
  pararMM();
  pararReproduccion(); pararClip(); cerrarHoja();
  await guardar();
  P = null;
  $('#tresd').hidden = true;
  ui.mostrarInicio();
}
export function atras3D() {
  if (!tresdAbierto()) return false;
  if (reproduciendo) { pararReproduccion(); return true; }
  if (vistaClip) { pararClip(); return true; }
  if (hoja) { cerrarHoja(); return true; }
  if (pelo) { salirPelo(); return true; }
  if (marcandoCara) { marcandoCara = null; ayudas.huesos = true; textos(); return true; }
  salir3D();
  return true;
}

// ======================================================================
// Interfaz
// ======================================================================
function todo() { pintarLinea(); textos(); botones(); pedirRender(); $('#tVacio').hidden = !!raiz; }

function textos() {
  $('#tTituloNombre').textContent = P.nombre;
  const n = huesos[0]?.id === '__modelo' ? 0 : huesos.length;
  $('#tTituloInfo').textContent = raiz ? `${P.modelo?.tipo === 'ejemplo' ? 'Muñeco de ejemplo' : esCreado() ? 'Personaje creado' : (P.modelo?.nombre || 'Modelo')} · ${esCreado() ? triangulos.toLocaleString('es') + ' triáng.' : n + ' huesos'} · ${P.duracion} fotog.` : 'Sin modelo';
  $('#tFps').textContent = `${P.fps} fps`;
  $('#tNum').textContent = `${f + 1}/${P.duracion}`;
  const h = sel && porId.get(sel);
  $('#tInfo').hidden = !h;
  if (h) $('#tInfo').textContent = h.nombre + (h.rol ? ` · ${nombreRol(h.rol)}` : '') + (PE()[h.id]?.some((c) => c.f === f) ? ' · ◆ clave' : '') + (capaAct ? ` · capa «${capaAct.nombre}»` : '');
  $$('#tModos button').forEach((b) => b.classList.toggle('activo', b.dataset.pose === modoPose));
  $$('#tAyudas [data-t]').forEach((b) => b.classList.toggle('encendida', !!ayudas[b.dataset.t]));
  const c = h && PE()[h.id]?.find((x) => x.f === f);
  $('#tCurva').disabled = !c;
}

function pintarLinea() {
  const cont = $('#tLinea');
  cont.innerHTML = '';
  const todas = new Set(clavesEnTodas());
  const ps = sel && PE()[sel];
  for (let i = 0; i < P.duracion; i++) {
    const b = document.createElement('button');
    b.className = 'm-cuadro' + (i === f ? ' actual' : '') + (ps?.some((c) => c.f === i) ? ' clave-sel' : todas.has(i) ? ' clave-otra' : '') + (tramosDudososCap.some((r) => i >= r.desde && i <= r.hasta) ? ' dudoso' : '');
    b.innerHTML = `<i class="rombo"></i><span>${i + 1}</span>`;
    b.addEventListener('click', () => irA(i));
    cont.appendChild(b);
  }
  cont.children[f]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

function irA(i) {
  pararClip();
  f = limitar(i, 0, P.duracion - 1);
  $$('#tLinea .m-cuadro').forEach((b, k) => b.classList.toggle('actual', k === f));
  $('#tLinea').children[f]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  textos(); pedirRender();
  emitir('irFotograma3d');
}

// ---------- editor gráfico de curvas: cómo va de una clave a la siguiente ----------
function pintarEditorCurva() {
  const cuerpo = $('#tCurvaCuerpo'), h = sel && porId.get(sel);
  const pista = h && PE()[sel], c = pista?.find((x) => x.f === f);
  if (!c) { cuerpo.textContent = 'Ponte sobre una clave para editar su curva.'; return; }
  const sig = pista[pista.indexOf(c) + 1];
  const W = 240, H = 240, M = 22, VMIN = -0.5, VMAX = 1.5;
  const X = (u) => M + W * u, Y = (v) => M + H * (VMAX - v) / (VMAX - VMIN);
  const U = (px) => (px - M) / W, V = (py) => VMAX - (py - M) / H * (VMAX - VMIN);
  const bzDe = () => c.bz || BZ_CURVA[c.curva] || null;
  cuerpo.innerHTML = `<p class="ayuda">«${h.nombre}»: del fotograma ${c.f + 1} ${sig ? 'al ' + (sig.f + 1) : '(es la última clave: no hay tramo siguiente)'}. Arrastra los dos puntos para dar forma al movimiento; la línea sube cuando el hueso avanza.</p>
    <svg id="tCurvaSvg" class="curva-svg" viewBox="0 0 ${W + 2 * M} ${H + 2 * M}" width="260" height="260" style="width:260px;height:260px;max-width:100%;flex:none;align-self:center;touch-action:none;background:#0003;border-radius:12px"></svg>
    <div id="tCurvaPresets" class="fila-botones"></div>
    <div class="fila-botones"><button id="tCurvaHueso" class="boton">Igual en todas las claves de este hueso</button><button id="tCurvaTodo" class="boton">Igual en todo el personaje</button></div>`;
  const svg = $('#tCurvaSvg'), NS = 'http://www.w3.org/2000/svg';
  const nodo = (t, at, padre = svg) => { const n = document.createElementNS(NS, t); for (const [k, v] of Object.entries(at)) n.setAttribute(k, v); padre.appendChild(n); return n; };
  nodo('rect', { x: M, y: M, width: W, height: H, fill: 'none', stroke: '#fff3', 'stroke-width': 1 });
  nodo('line', { x1: M, y1: Y(0), x2: M + W, y2: Y(0), stroke: '#fff3', 'stroke-dasharray': '3 4' });
  nodo('line', { x1: M, y1: Y(1), x2: M + W, y2: Y(1), stroke: '#fff3', 'stroke-dasharray': '3 4' });
  const trazo = nodo('path', { fill: 'none', stroke: '#6cf', 'stroke-width': 3, 'stroke-linecap': 'round' });
  const brazoA = nodo('line', { stroke: '#fff8', 'stroke-width': 1.5 }), brazoB = nodo('line', { stroke: '#fff8', 'stroke-width': 1.5 });
  const ptoA = nodo('circle', { r: 11, fill: '#f90', stroke: '#fff', 'stroke-width': 2, style: 'cursor:grab' }), ptoB = nodo('circle', { r: 11, fill: '#f90', stroke: '#fff', 'stroke-width': 2, style: 'cursor:grab' });
  const dibujar = () => {
    let d = '';
    for (let i = 0; i <= 64; i++) { const u = i / 64; d += (i ? 'L' : 'M') + X(u).toFixed(1) + ' ' + Y(c.curva === 'paso' && !c.bz ? (u < 1 ? 0 : 1) : curva(c.curva, u, c.bz)).toFixed(1); }
    trazo.setAttribute('d', d);
    const bz = bzDe(), ver = bz ? '' : 'none';
    for (const n of [brazoA, brazoB, ptoA, ptoB]) n.style.display = ver;
    if (!bz) return;
    ptoA.setAttribute('cx', X(bz[0])); ptoA.setAttribute('cy', Y(bz[1])); ptoB.setAttribute('cx', X(bz[2])); ptoB.setAttribute('cy', Y(bz[3]));
    brazoA.setAttribute('x1', X(0)); brazoA.setAttribute('y1', Y(0)); brazoA.setAttribute('x2', X(bz[0])); brazoA.setAttribute('y2', Y(bz[1]));
    brazoB.setAttribute('x1', X(1)); brazoB.setAttribute('y1', Y(1)); brazoB.setAttribute('x2', X(bz[2])); brazoB.setAttribute('y2', Y(bz[3]));
  };
  const cambio = () => { aplicarPose(f); pedirRender(); };
  for (const [pto, i] of [[ptoA, 0], [ptoB, 2]]) {
    pto.addEventListener('pointerdown', (e) => {
      e.preventDefault(); pto.setPointerCapture(e.pointerId); apuntar();
      c.bz = bzDe().slice();
      const mover = (ev) => {
        const r = svg.getBoundingClientRect(), k = (W + 2 * M) / r.width;
        const u = limitar(U((ev.clientX - r.left) * k), 0, 1), v = limitar(V((ev.clientY - r.top) * k), VMIN, VMAX);
        c.bz[i] = +u.toFixed(3); c.bz[i + 1] = +v.toFixed(3); dibujar(); marcar(); cambio();
      };
      const fin = () => { pto.removeEventListener('pointermove', mover); pto.removeEventListener('pointerup', fin); pto.removeEventListener('pointercancel', fin); programarGuardado(); };
      pto.addEventListener('pointermove', mover); pto.addEventListener('pointerup', fin); pto.addEventListener('pointercancel', fin);
    });
  }
  const fijar = (id) => { apuntar(); c.curva = id; delete c.bz; dibujar(); programarGuardado(); cambio(); marcar(); };
  const filaP = $('#tCurvaPresets');
  const marcar = () => filaP.querySelectorAll('button').forEach((b) => b.classList.toggle('activo', !c.bz && b.dataset.id === c.curva));
  for (const [id, n] of CURVAS) { const b = document.createElement('button'); b.className = 'boton'; b.dataset.id = id; b.textContent = n.replace(/ \(.*\)/, ''); b.addEventListener('click', () => fijar(id)); filaP.appendChild(b); }
  const copiar = (lista) => { apuntar(); for (const x of lista) { x.curva = c.curva; if (c.bz) x.bz = c.bz.slice(); else delete x.bz; } programarGuardado(); cambio(); avisar('Curva copiada'); };
  $('#tCurvaHueso').addEventListener('click', () => copiar(pista));
  $('#tCurvaTodo').addEventListener('click', () => copiar(Object.values(PE()).flat()));
  dibujar(); marcar();
}

// ---------- capas de animación: animaciones extra que se suman encima de la base ----------
function pintarCapas() {
  const cuerpo = $('#tCapasCuerpo');
  cuerpo.innerHTML = '<p class="ayuda">Una capa es una animación extra que se <b>suma</b> a la base sin tocarla: un gesto, una respiración, un saludo. Elige dónde poses: lo que hagas con los huesos se guarda en esa capa. Baja su fuerza o apágala cuando quieras.</p><div id="tCapasLista" class="capas-lista"></div><button id="tCapaNueva" class="boton ancho">+ Nueva capa</button>';
  const lista = $('#tCapasLista');
  const fila = (nombre, activa, onElegir) => {
    const d = document.createElement('div'); d.className = 'capa-fila' + (activa ? ' activa' : '');
    const b = document.createElement('button'); b.className = 'capa-nombre'; b.textContent = (activa ? '● ' : '○ ') + nombre; b.addEventListener('click', onElegir);
    d.appendChild(b); return d;
  };
  const elegir = (L) => { capaAct = L; pintarCapas(); todo(); aplicarPose(f); pedirRender(); avisar(L ? `Editando la capa «${L.nombre}»: lo que poses se guarda en ella` : 'Editando la animación base', 2500); };
  lista.appendChild(fila('Base (animación principal)', !capaAct, () => elegir(null)));
  for (const L of P.capas) {
    const d = fila(L.nombre, capaAct === L, () => elegir(L));
    const peso = document.createElement('input'); peso.type = 'range'; peso.min = 0; peso.max = 150; peso.value = Math.round(L.peso * 100); peso.title = 'Fuerza de la capa';
    const val = document.createElement('span'); val.className = 'capa-peso'; val.textContent = peso.value + '%';
    peso.addEventListener('input', () => { L.peso = +peso.value / 100; val.textContent = peso.value + '%'; aplicarPose(f); pedirRender(); });
    peso.addEventListener('change', () => programarGuardado());
    const vis = document.createElement('button'); vis.className = 'icono chico'; vis.textContent = L.mudo ? 'Apagada' : 'Visible'; vis.style.width = 'auto'; vis.style.padding = '0 10px';
    vis.addEventListener('click', () => { apuntar(); L.mudo = !L.mudo; programarGuardado(); pintarCapas(); aplicarPose(f); pedirRender(); });
    const ren = document.createElement('button'); ren.className = 'icono chico'; ren.textContent = 'Nombre'; ren.style.width = 'auto'; ren.style.padding = '0 10px';
    ren.addEventListener('click', async () => { const n = await ui.pedirTexto('Nombre de la capa', L.nombre); if (n) { L.nombre = n; programarGuardado(); pintarCapas(); textos(); } });
    const fus = document.createElement('button'); fus.className = 'icono chico'; fus.textContent = 'Unir a la base'; fus.style.width = 'auto'; fus.style.padding = '0 10px';
    fus.addEventListener('click', async () => {
      if (!(await ui.confirmar('¿Unir la capa «' + L.nombre + '» a la base?', 'Su movimiento pasa a la animación principal (un fotograma por clave) y la capa desaparece. Puedes deshacerlo.', 'Unir'))) return;
      apuntar();
      const q = new THREE.Quaternion(), p = new THREE.Vector3(), i = P.capas.indexOf(L);
      for (const h of huesos) {
        if (!L.pistas[h.id]?.length) continue;
        const nueva = [];
        for (let k = 0; k < P.duracion; k++) {
          baseHueso(h, k, q, p); sumarCapas(h, k, i, i + 1, q, p);
          const c = { f: k, curva: 'lineal', q: q.toArray().map((v) => +v.toFixed(6)) };
          if (!p.equals(h.restoPos)) c.p = p.toArray().map((v) => +v.toFixed(5));
          nueva.push(c);
        }
        P.pistas[h.id] = nueva;
      }
      P.capas.splice(i, 1); if (capaAct === L) capaAct = null;
      programarGuardado(); pintarCapas(); todo(); aplicarPose(f); pedirRender(); avisar('Capa unida a la base', 2500);
    });
    const bor = document.createElement('button'); bor.className = 'icono chico'; bor.textContent = 'Borrar'; bor.style.width = 'auto'; bor.style.padding = '0 10px';
    bor.addEventListener('click', async () => {
      if (!(await ui.confirmar('¿Borrar la capa «' + L.nombre + '»?', 'Se pierden sus claves. Puedes deshacerlo.'))) return;
      apuntar(); P.capas.splice(P.capas.indexOf(L), 1); if (capaAct === L) capaAct = null; programarGuardado(); pintarCapas(); todo(); aplicarPose(f); pedirRender();
    });
    const sub = document.createElement('div'); sub.className = 'capa-ajustes'; sub.append(peso, val, vis, ren, fus, bor);
    d.appendChild(sub); lista.appendChild(d);
  }
  $('#tCapaNueva').addEventListener('click', async () => {
    const n = await ui.pedirTexto('Nombre de la capa', 'Capa ' + (P.capas.length + 1)); if (!n) return;
    apuntar(); const L = { id: 'c' + Date.now().toString(36), nombre: n, peso: 1, mudo: false, pistas: {} };
    P.capas.push(L); capaAct = L; programarGuardado(); pintarCapas(); todo(); avisar(`Capa «${n}» lista: pon claves y se guardan en ella`, 3500);
  });
}

function abrirHoja(id) {
  if (hoja === id) { cerrarHoja(); return; }
  cerrarHoja(); hoja = id;
  alAbrir[id]?.();
  $('#' + id).hidden = false;
  emitir('hoja:' + id);
}
function cerrarHoja() { if (hoja) { $('#' + hoja).hidden = true; hoja = null; } }
const alAbrir = {};

// ======================================================================
// Dedos: cámara y poses
// ======================================================================
const punteros = new Map();
let arrastre = null, gesto = null;
const v3 = new THREE.Vector3();

function aPantalla(pos) {
  const r = $('#tZona').getBoundingClientRect();
  v3.copy(pos).project(camara);
  return { x: r.left + (v3.x + 1) / 2 * r.width, y: r.top + (1 - v3.y) / 2 * r.height, z: v3.z };
}

function huesoEn(x, y, radio = 30) {
  if (!ayudas.huesos || !raiz) return null;
  let mejor = null, d = radio;
  for (const h of huesos) {
    const s = aPantalla(h.obj.getWorldPosition(new THREE.Vector3()));
    if (s.z > 1) continue;
    const dd = Math.hypot(s.x - x, s.y - y) - (h.id === sel ? 6 : 0);
    if (dd < d) { d = dd; mejor = h; }
  }
  return mejor;
}

// ¿Es un hueso del cuerpo (con rol) o de un dedo? Los de pelo, ropa, cola o IK no cuentan.
function esArticulable(h) {
  if (h.rol) return true;
  for (let o = h.obj; o && porObjeto.has(o); o = o.parent) if (porObjeto.get(o).rol?.startsWith('mano')) return true;
  return /thumb|index|middle|ring|pinky|finger|dedo/i.test(h.obj.name);
}

// Con el esqueleto oculto: el hueso que se articula más cerca del punto tocado en el cuerpo.
// Cuentan los huesos con rol (brazos, piernas, columna…) y los dedos; no los de pelo, ropa ni IK.
function huesoPorMalla(x, y) {
  if (!raiz) return null;
  const r = $('#tZona').getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camara);
  raiz.updateMatrixWorld(true);
  const golpe = ray.intersectObjects(mallasModelo(), false)[0];
  if (!golpe) return null;
  const articulable = esArticulable;
  const p = golpe.point, a = new THREE.Vector3(), b = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3();
  let mejor = null, dmin = Infinity;
  for (const h of huesos) {
    if (!articulable(h)) continue;
    h.obj.getWorldPosition(a);
    const hijos = h.obj.children.filter((o) => porObjeto.has(o) && articulable(porObjeto.get(o)));
    let d = p.distanceTo(a); // el propio punto de la articulación
    for (const c of hijos) { // y el tramo hasta cada hijo
      c.getWorldPosition(b); ab.subVectors(b, a); ap.subVectors(p, a);
      const t = Math.max(0, Math.min(1, ap.dot(ab) / Math.max(1e-12, ab.lengthSq())));
      d = Math.min(d, p.distanceTo(ab.multiplyScalar(t).add(a)));
    }
    if (d < dmin) { dmin = d; mejor = h; }
  }
  return mejor;
}

function rayoA(x, y, puntoPlano) {
  const r = $('#tZona').getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camara);
  const normal = camara.getWorldDirection(new THREE.Vector3());
  const plano = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, puntoPlano);
  return ray.ray.intersectPlane(plano, new THREE.Vector3());
}

// gira un objeto con una rotación expresada en el mundo
function girarEnMundo(obj, q) {
  const pq = obj.parent ? obj.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
  const local = pq.clone().invert().multiply(q).multiply(pq);
  obj.quaternion.premultiply(local);
  obj.updateMatrixWorld(true);
}

function cadenaIK(h, niveles = 2) {
  const lista = [];
  let o = h.obj.parent;
  while (o && porObjeto.has(o) && lista.length < niveles) { lista.push(o); o = o.parent; }
  return lista;
}

function resolverIK3D(h, objetivo) {
  const cadena = cadenaIK(h, h.rol.startsWith('mano') || /^pie[ID]$/.test(h.rol) ? 2 : 3);
  const e = new THREE.Vector3(), j = new THREE.Vector3();
  for (let it = 0; it < 12; it++) {
    for (const o of cadena) {
      h.obj.getWorldPosition(e); o.getWorldPosition(j);
      const a = e.clone().sub(j), b = objetivo.clone().sub(j);
      if (a.lengthSq() < 1e-10 || b.lengthSq() < 1e-10) continue;
      const q = new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
      q.slerp(new THREE.Quaternion(), 0.25); // pasos suaves: queda más natural
      girarEnMundo(o, q);
    }
    if (h.obj.getWorldPosition(e).distanceTo(objetivo) < tamModelo * 0.002) break;
  }
  return cadena.map((o) => porObjeto.get(o)).filter(Boolean);
}

function empezar(e) {
  if (modoT === 'modelar') { empezarModelar(e); return; }
  if (pelo) {
    if (pelo.fase === 'mechon') { tocarMechon(e.clientX, e.clientY); arrastre = { tipo: 'pelo', puntero: e.pointerId, movido: false }; return; }
    arrastre = { tipo: 'pelo', pintar: true, puntero: e.pointerId, movido: false }; pintarPeloEn(e.clientX, e.clientY); return;
  }
  const ejeAnillo = anilloEn(e.clientX, e.clientY);
  if (ejeAnillo && !huesoEn(e.clientX, e.clientY, 14)) {
    const ha = porId.get(sel);
    pararClip(); apuntar(); aplicarPose(f);
    const c = aPantalla(ha.obj.getWorldPosition(new THREE.Vector3()));
    arrastre = { tipo: 'anillo', eje: ejeAnillo, h: ha, x: e.clientX, y: e.clientY, cx: c.x, cy: c.y, ang: Math.atan2(e.clientY - c.y, e.clientX - c.x), puntero: e.pointerId, movido: false, inicio: performance.now() };
    vibrar(); pedirRender(); return;
  }
  const h = huesoEn(e.clientX, e.clientY);
  if (!h) { arrastre = { tipo: 'orbita', x: e.clientX, y: e.clientY, puntero: e.pointerId, movido: false, tocar: !ayudas.huesos }; return; }
  pararClip();
  if (sel !== h.id) { sel = h.id; vibrar(); pintarLinea(); }
  apuntar();
  aplicarPose(f);
  let tipo = modoPose;
  if (tipo === 'ik' && !porObjeto.has(h.obj.parent)) tipo = 'mover';
  arrastre = { tipo, h, x: e.clientX, y: e.clientY, puntero: e.pointerId, movido: false, inicio: performance.now(),
    plano: h.obj.getWorldPosition(new THREE.Vector3()) };
  textos(); pedirRender();
}

function mover(e) {
  const a = arrastre, dx = e.clientX - a.x, dy = e.clientY - a.y;
  a.x = e.clientX; a.y = e.clientY;
  if (Math.abs(dx) + Math.abs(dy) > 0) a.movido = true;
  if (a.tipo === 'pieza') { moverPieza(a, dx, dy); return; }
  if (a.tipo === 'pelo') { if (a.pintar) pintarPeloEn(e.clientX, e.clientY); return; }
  if (a.tipo === 'orbita') {
    const sens = 0.008 * (leerAjustes().tresd.sensibilidad || 1);
    orb.theta -= dx * sens; orb.phi = limitar(orb.phi - dy * sens, 0.08, Math.PI - 0.08);
    pedirRender(); return;
  }
  const h = a.h, k = 0.011;
  const derecha = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0);
  const arriba = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
  let cambiados = [h];
  if (a.tipo === 'anillo') {
    const eje = ejeDelAnillo(a.eje), alCam = camara.position.clone().sub(h.obj.getWorldPosition(new THREE.Vector3())).normalize();
    const s = eje.dot(alCam);
    let giro;
    if (Math.abs(s) > 0.25) { // anillo de frente: el ángulo que recorre el dedo alrededor de la articulación
      const ang = Math.atan2(e.clientY - a.cy, e.clientX - a.cx);
      let d = ang - a.ang; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      a.ang = ang; giro = -d * Math.sign(s); // en pantalla «y» va hacia abajo: el sentido se invierte
    } else giro = (dx - dy) * k; // anillo casi de canto: según cuánto se arrastra
    girarEnMundo(h.obj, new THREE.Quaternion().setFromAxisAngle(eje, giro));
  } else if (a.tipo === 'libre') {
    const q = new THREE.Quaternion().setFromAxisAngle(arriba, dx * k).multiply(new THREE.Quaternion().setFromAxisAngle(derecha, dy * k));
    girarEnMundo(h.obj, q);
  } else if (a.tipo === 'x' || a.tipo === 'y' || a.tipo === 'z') {
    const eje = new THREE.Vector3(a.tipo === 'x' ? 1 : 0, a.tipo === 'y' ? 1 : 0, a.tipo === 'z' ? 1 : 0);
    h.obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(eje, (dx - dy) * k));
    h.obj.updateMatrixWorld(true);
  } else if (a.tipo === 'mover') {
    const escalaPx = (2 * orb.dist * Math.tan((camara.fov * RAD) / 2)) / $('#tZona').clientHeight;
    const mundo = h.obj.getWorldPosition(new THREE.Vector3()).add(derecha.multiplyScalar(dx * escalaPx)).add(arriba.multiplyScalar(-dy * escalaPx));
    if (h.obj.parent) h.obj.parent.worldToLocal(mundo);
    h.obj.position.copy(mundo); h.obj.updateMatrixWorld(true);
  } else if (a.tipo === 'ik') {
    const objetivo = rayoA(e.clientX, e.clientY, a.plano);
    if (objetivo) { a.plano.copy(objetivo); cambiados = resolverIK3D(h, objetivo); }
  }
  for (const c of cambiados) ponerClave(c, f, a.tipo === 'mover' && c === h);
  pedirRender();
}

function medir() {
  const ps = [...punteros.values()].slice(0, 2);
  return { cx: (ps[0].x + (ps[1]?.x ?? ps[0].x)) / 2, cy: (ps[0].y + (ps[1]?.y ?? ps[0].y)) / 2, d: ps[1] ? Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y) : 0, n: ps.length };
}

function conectarDedos() {
  const zona = $('#tLienzo');
  zona.addEventListener('pointerdown', (e) => {
    if (!P) return;
    zona.setPointerCapture(e.pointerId);
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (reproduciendo) { pararReproduccion(); return; }
    if (marcandoCara && punteros.size === 1) { punteros.delete(e.pointerId); marcarPuntoCara(e.clientX, e.clientY); return; }
    if (punteros.size === 1) { empezar(e); return; }
    if (arrastre && arrastre.tipo !== 'orbita' && arrastre.tipo !== 'pelo' && (performance.now() - arrastre.inicio < 300 || !arrastre.movido)) { const u = pilaD.pop(); if (u) restaurar(u); botones(); }
    arrastre = null;
    gesto = { inicio: performance.now(), maxDedos: punteros.size, movido: false, ...medir(), dist0: orb.dist, obj0: orb.objetivo.clone() };
  });
  zona.addEventListener('pointermove', (e) => {
    if (!punteros.has(e.pointerId)) return;
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (arrastre) { if (e.pointerId === arrastre.puntero) mover(e); return; }
    if (!gesto) return;
    const m = medir();
    if (m.n !== gesto.n) { Object.assign(gesto, m, { dist0: orb.dist, obj0: orb.objetivo.clone() }); return; }
    const k = gesto.d && m.d ? gesto.d / m.d : 1;
    if (Math.hypot(m.cx - gesto.cx, m.cy - gesto.cy) > 10 || Math.abs(k - 1) > 0.06) gesto.movido = true;
    orb.dist = limitar(gesto.dist0 * k, tamModelo * 0.15, tamModelo * 30);
    const escalaPx = (2 * orb.dist * Math.tan((camara.fov * RAD) / 2)) / $('#tZona').clientHeight;
    const derecha = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0), arriba = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
    orb.objetivo.copy(gesto.obj0).add(derecha.multiplyScalar(-(m.cx - gesto.cx) * escalaPx)).add(arriba.multiplyScalar((m.cy - gesto.cy) * escalaPx));
    pedirRender();
  });
  const soltar = (e) => {
    if (!punteros.has(e.pointerId)) return;
    punteros.delete(e.pointerId);
    if (arrastre && e.pointerId === arrastre.puntero) {
      const a = arrastre; arrastre = null;
      if (a.tipo === 'orbita') {
        if (a.movido) { emitir('camara3d'); programarGuardado(3000); }
        else if (modoT === 'modelar') { if (a.seccion && a.seccion !== pestana) { cambiarPestana(a.seccion); avisar('Tocaste ' + ({ cara: 'la cara', pelo: 'el pelo', ropa: 'la ropa', cuerpo: 'el cuerpo', extras: 'un accesorio' }[a.seccion] || a.seccion)); } else if (piezaSel) { piezaSel = null; pintarPestana(); actualizarModosPieza(); } }
        else if (a.tocar) { // esqueleto oculto: un toque en el cuerpo elige su articulación y saca los anillos
          const h = huesoPorMalla(e.clientX, e.clientY);
          if (h) {
            if (sel !== h.id) { sel = h.id; vibrar(); }
            if (!['libre', 'x', 'y', 'z'].includes(modoPose)) modoPose = 'libre'; // los anillos solo existen al girar
            pintarLinea(); textos(); pedirRender();
          } else if (sel) { sel = null; todo(); }
        }
        else if (sel) { sel = null; todo(); }
        return;
      }
      if (a.tipo === 'pelo') { if (a.pintar) emitir('pelo:pintado'); return; }
      if (a.tipo === 'pieza') { if (a.movido) { reconstruir(); programarGuardado(); emitir('pieza:movida'); } else pilaD.pop(); botones(); return; }
      if (!a.movido) { pilaD.pop(); botones(); } else { programarGuardado(); emitir('pose3d'); }
      pintarLinea(); textos();
      return;
    }
    if (punteros.size === 0 && gesto) {
      if (!gesto.movido && performance.now() - gesto.inicio < 350 && leerAjustes().gestoDeshacer) { if (gesto.maxDedos === 2) { deshacer(); avisar('Deshacer'); } else if (gesto.maxDedos >= 3) { rehacer(); avisar('Rehacer'); } }
      else emitir('camara3d');
      gesto = null;
    }
  };
  zona.addEventListener('pointerup', soltar);
  zona.addEventListener('pointercancel', soltar);
  zona.addEventListener('contextmenu', (e) => e.preventDefault());
  zona.addEventListener('wheel', (e) => { e.preventDefault(); orb.dist = limitar(orb.dist * (e.deltaY < 0 ? 0.9 : 1.1), tamModelo * 0.15, tamModelo * 30); pedirRender(); }, { passive: false });
}

// ======================================================================
// Reproducción y animaciones del modelo
// ======================================================================
let reproduciendo = false, tRep = 0, vistaClip = null, relojClip = 0;
function reproducir() {
  if (reproduciendo) { pararReproduccion(); return; }
  if (!raiz) return;
  pararClip();
  reproduciendo = true;
  $('#tPlay use').setAttribute('href', '#i-pausa'); $('#tPlay').classList.add('activo');
  emitir('reproducir3d');
  iniciarVoz();
  const paso = () => {
    if (!reproduciendo) return;
    let s = f + 1;
    if (s >= P.duracion) { if (!P.bucle) { pararReproduccion(); return; } s = 0; }
    f = s; if (s === 0) iniciarVoz(); render(); $('#tNum').textContent = `${f + 1}/${P.duracion}`;
    tRep = setTimeout(paso, 1000 / P.fps);
  };
  tRep = setTimeout(paso, 1000 / P.fps);
}
function pararReproduccion() {
  if (!reproduciendo) return;
  reproduciendo = false; clearTimeout(tRep); pararVoz();
  $('#tPlay use').setAttribute('href', '#i-play'); $('#tPlay').classList.remove('activo');
  todo();
}

function verClip(i) {
  pararReproduccion(); pararClip();
  const accion = mixer.clipAction(clips[i]);
  accion.reset().play();
  vistaClip = accion; accionPrevia = accion;
  let ultimo = performance.now();
  const bucle = () => {
    if (vistaClip !== accion) return;
    const ahora = performance.now();
    mixer.update((ahora - ultimo) / 1000); ultimo = ahora;
    render();
    relojClip = requestAnimationFrame(bucle);
  };
  bucle();
  avisar(`Viendo «${nombreClip(clips[i], i)}». Toca el lienzo o otro fotograma para parar.`, 3000);
}
function pararClip() {
  if (!vistaClip) return;
  cancelAnimationFrame(relojClip);
  mixer.stopAllAction();
  vistaClip = null;
  pedirRender();
}

function convertirClip(i) {
  pararClip();
  const clip = clips[i];
  const total = Math.max(2, Math.ceil(clip.duration * P.fps));
  apuntar();
  P.pistas = {};
  const accion = mixer.clipAction(clip);
  accion.reset().play();
  const paso = total > 90 ? 2 : 1;
  for (let k = 0; k <= total; k += paso) {
    mixer.setTime(Math.min(clip.duration, k / P.fps));
    raiz.updateMatrixWorld(true);
    for (const h of huesos) ponerClave(h, k, h.esRaiz, 'lineal');
  }
  mixer.stopAllAction();
  P.duracion = limitar(total, 2, MAX_FOT);
  f = 0; cerrarHoja(); todo(); programarGuardado();
  avisar(`«${nombreClip(clip, i)}» convertida: ${total} fotogramas de claves que ya puedes retocar`, 4000);
  emitir('movimiento3d');
}

// ---------- movimientos automáticos (en ejes del mundo; el personaje mira hacia +Z) ----------
const sen = (t) => Math.sin(2 * Math.PI * t), cos = (t) => Math.cos(2 * Math.PI * t), pos = (v) => Math.max(0, v);
const suave = (t) => t * t * (3 - 2 * t), tramo = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const MOV = {
  ondear: { nombre: 'Ondear (colas, tentáculos, serpientes; cualquier esqueleto)', fotogramas: 48, todos: true, f(h, t) {
    const d = h.prof || 0; if (!d) return null; // la raíz no se mueve
    return { y: 10 * sen(t - d * 0.12), z: 4 * sen(t - d * 0.12 + 0.25) };
  } },
  caminar4: { nombre: 'Caminar a 4 patas (cuadrúpedos que miran a +X)', fotogramas: 24, f(rol, t) {
    if (rol === 'muslo' + 'I' || rol === 'brazoD') return { z: 22 * sen(t) };
    if (rol === 'musloD' || rol === 'brazoI') return { z: -22 * sen(t) };
    if (rol === 'piernaI' || rol === 'antebrazoD') return { z: -12 * pos(sen(t + 0.25)) };
    if (rol === 'piernaD' || rol === 'antebrazoI') return { z: -12 * pos(-sen(t + 0.25)) };
    if (rol === 'cadera') return { dy: -0.015 * cos(2 * t) };
    if (rol === 'cabeza') return { z: 3 * sen(2 * t) };
    return null;
  } },
  respirar: { nombre: 'Respirar (quieto)', fotogramas: 48, f(rol, t) {
    if (rol === 'columna' || rol === 'pecho') return { x: 1.5 * sen(t) };
    if (rol === 'cabeza') return { x: -2 * sen(t + 0.1), y: 3 * sen(t / 2) };
    if (rol === 'brazoI') return { z: 2 * sen(t) };
    if (rol === 'brazoD') return { z: -2 * sen(t) };
  } },
  caminar: { nombre: 'Caminar en el sitio', fotogramas: 24, f(rol, t) {
    const lado = rol.slice(-1), ph = lado === 'D' ? t + 0.5 : t;
    switch (rol.replace(/[DI]$/, '')) {
      case 'muslo': return { x: -26 * sen(ph) };
      case 'pierna': return { x: 6 + 50 * pos(cos(ph)) ** 1.4 };
      case 'pie': return { x: -12 * pos(cos(ph)) + 8 * sen(ph) };
      case 'brazo': return { x: 22 * sen(ph) };
      case 'antebrazo': return { x: -14 - 14 * pos(-sen(ph)) };
    }
    if (rol === 'cadera') return { dy: -0.012 * cos(2 * t), y: 4 * sen(t) };
    if (rol === 'columna') return { y: -5 * sen(t) };
    if (rol === 'cabeza') return { y: 2 * sen(t) };
  } },
  correr: { nombre: 'Correr en el sitio', fotogramas: 16, f(rol, t) {
    const ph = rol.endsWith('D') ? t + 0.5 : t;
    switch (rol.replace(/[DI]$/, '')) {
      case 'muslo': return { x: -45 * sen(ph) - 10 };
      case 'pierna': return { x: 20 + 95 * pos(cos(ph)) ** 1.2 };
      case 'brazo': return { x: 45 * sen(ph) };
      case 'antebrazo': return { x: -85 };
    }
    if (rol === 'cadera') return { dy: -0.03 * cos(2 * t) };
    if (rol === 'columna') return { x: 12, y: -6 * sen(t) };
  } },
  saludar: { nombre: 'Saludar', fotogramas: 36, f(rol, t) {
    const subir = suave(Math.min(1, t / 0.2)) * (t > 0.85 ? suave((1 - t) / 0.15) : 1);
    if (rol === 'brazoD') return { z: -150 * subir };
    if (rol === 'antebrazoD') return { z: subir * (-15 + 28 * sen(t * 4)) };
    if (rol === 'cabeza') return { z: 6 * subir };
    if (rol === 'columna') return { z: 3 * subir };
  } },
  saltar: { nombre: 'Saltar', fotogramas: 30, f(rol, t) {
    const agache = suave(tramo(t, 0, 0.2)) * (1 - suave(tramo(t, 0.22, 0.32))) + suave(tramo(t, 0.78, 0.88)) * (1 - suave(tramo(t, 0.9, 1)));
    const aire = Math.sin(Math.PI * tramo(t, 0.3, 0.82));
    switch (rol.replace(/[DI]$/, '')) {
      case 'muslo': return { x: -60 * agache - 25 * aire };
      case 'pierna': return { x: 100 * agache + 45 * aire };
      case 'pie': return { x: -35 * agache + 20 * aire };
      case 'brazo': return { x: 40 * agache - 160 * aire };
      case 'antebrazo': return { x: -20 * agache };
    }
    if (rol === 'cadera') return { dy: -0.14 * agache + 0.35 * aire };
    if (rol === 'columna') return { x: 22 * agache };
    if (rol === 'cabeza') return { x: -10 * agache };
  } },
  girar: { nombre: 'Dar una vuelta', fotogramas: 36, f(rol, t) {
    if (rol === 'cadera') return { y: 360 * suave(t) };
    if (rol === 'brazoI') return { z: 25 * Math.sin(Math.PI * t) };
    if (rol === 'brazoD') return { z: -25 * Math.sin(Math.PI * t) };
  } },
};

// los movimientos para cualquier esqueleto van al final de la lista (los humanos son los más usados)
for (const k of ['ondear', 'caminar4']) { const v = MOV[k]; delete MOV[k]; MOV[k] = v; }

function aplicarMovimiento(id) {
  capaAct = null; // estas acciones trabajan sobre la animación base
  const mov = MOV[id];
  // «todos»: el movimiento usa todos los huesos según su profundidad en la cadena (no necesita roles)
  if (mov.todos) for (const h of huesos) { let d = 0, o = h.obj.parent; while (o && porObjeto.has(o)) { d++; o = o.parent; } h.prof = d; }
  const conRol = mov.todos ? huesos.filter((h) => h.id !== '__modelo') : huesos.filter((h) => h.rol);
  if (!conRol.length) { avisar('No reconozco los huesos de este modelo (cadera, brazos, piernas…). Los movimientos automáticos no se pueden aplicar.', 4000); return; }
  pararClip(); pararReproduccion();
  apuntar();
  const alto = tamModelo;
  const ejeX = new THREE.Vector3(1, 0, 0), ejeY = new THREE.Vector3(0, 1, 0), ejeZ = new THREE.Vector3(0, 0, 1);
  let n = 0;
  for (const h of conRol) {
    let tocado = false;
    for (let k = 0; k <= mov.fotogramas; k += 2) {
      const d = mov.f(mov.todos ? h : h.rol, k / mov.fotogramas);
      if (!d) continue;
      tocado = true;
      // giro en el mundo (personaje en reposo) pasado al espacio del hueso
      h.obj.quaternion.copy(h.resto).multiply(mov.todos ? giroMundo(h, d) : giroPose(h, d));
      h.obj.position.copy(h.restoPos);
      if (d.dy && h.obj.parent) {
        h.obj.parent.updateMatrixWorld(true);
        const m = h.obj.parent.localToWorld(h.restoPos.clone()).add(new THREE.Vector3(0, d.dy * alto, 0));
        h.obj.position.copy(h.obj.parent.worldToLocal(m));
      }
      ponerClave(h, f + k, !!d.dy, 'lineal');
    }
    if (tocado) n++;
  }
  P.duracion = Math.max(P.duracion, f + mov.fotogramas + 1);
  cerrarHoja(); todo(); programarGuardado(); vibrar('media');
  avisar(`${mov.nombre}: ${n} huesos animados desde el fotograma ${f + 1}. Dale a reproducir.`, 3500);
  emitir('movimiento3d');
}


// ======================================================================
// v2 (6): Motion Matching pequeño, en el móvil. Biblioteca de ≤48 poses muestreadas de los
// propios movimientos automáticos (caminar, correr, quieto). Cada pose guarda su rapidez de
// pies, la altura de la cadera y de los pies; motionMatching() devuelve la más parecida a la
// velocidad pedida (vecino más cercano, O(n)). La dirección no se busca en la biblioteca
// (los movimientos son en el sitio): se usa para avanzar la cadera en el modo procedural.
// ======================================================================
let bibliotecaMM = null;
function muestrearMovimientoMM(id) {
  const mov = MOV[id];
  if (!mov || mov.todos) return [];
  const muestras = [];
  const paso = id === 'respirar' ? 8 : 2;
  const guardadas = huesos.map((h) => ({ h, q: h.obj.quaternion.clone(), p: h.obj.position.clone() }));
  const W = (o) => o.getWorldPosition(new THREE.Vector3());
  for (let k = 0; k <= mov.fotogramas; k += paso) {
    const t = k / mov.fotogramas;
    reposo();
    for (const h of huesos.filter((x) => x.rol)) {
      const d = mov.f(h.rol, t);
      if (!d) continue;
      h.obj.quaternion.copy(h.resto).multiply(giroPose(h, d));
      h.obj.position.copy(h.restoPos);
      if (d.dy && h.obj.parent) {
        h.obj.parent.updateMatrixWorld(true);
        const m = h.obj.parent.localToWorld(h.restoPos.clone()).add(new THREE.Vector3(0, d.dy * tamModelo, 0));
        h.obj.position.copy(h.obj.parent.worldToLocal(m));
      }
    }
    raiz.updateMatrixWorld(true);
    const cadera = huesos.find((h) => h.rol === 'cadera');
    const pieI = huesos.find((h) => h.rol === 'pieI'), pieD = huesos.find((h) => h.rol === 'pieD');
    const pose = {};
    for (const h of huesos) pose[h.id] = h.obj.quaternion.toArray();
    muestras.push({ id, t, pose, rapidez: 0,
      caderaY: (cadera ? W(cadera.obj).y : 0) - alturaSueloEn(0, 0),
      pieIY: (pieI ? W(pieI.obj).y : 0) - alturaSueloEn(0, 0), pieDY: (pieD ? W(pieD.obj).y : 0) - alturaSueloEn(0, 0),
      pieIPos: pieI ? W(pieI.obj) : null, pieDPos: pieD ? W(pieD.obj) : null });
  }
  const dt = paso / P.fps; // segundos entre muestras
  for (let i = 0; i < muestras.length; i++) {
    const a = muestras[i], b = muestras[Math.min(i + 1, muestras.length - 1)];
    const dI = a.pieIPos && b.pieIPos ? a.pieIPos.distanceTo(b.pieIPos) : 0;
    const dD = a.pieDPos && b.pieDPos ? a.pieDPos.distanceTo(b.pieDPos) : 0;
    a.rapidez = ((dI + dD) / 2) / Math.max(dt, 1e-6);
    delete a.pieIPos; delete a.pieDPos;
  }
  for (const g of guardadas) { g.h.obj.quaternion.copy(g.q); g.h.obj.position.copy(g.p); }
  raiz.updateMatrixWorld(true);
  return muestras;
}
function construirBibliotecaMM() {
  if (!raiz) return [];
  bibliotecaMM = [...muestrearMovimientoMM('caminar'), ...muestrearMovimientoMM('correr'), ...muestrearMovimientoMM('respirar')].slice(0, 48);
  return bibliotecaMM;
}
function motionMatching(velocidad, direccion = 0) {
  if (!bibliotecaMM) construirBibliotecaMM();
  if (!bibliotecaMM.length) return null;
  const ref = bibliotecaMM.find((m) => m.id === 'respirar');
  const caderaRef = ref?.caderaY ?? 0;
  let mejor = null, mejorD = Infinity;
  for (const m of bibliotecaMM) {
    const d = Math.abs(m.rapidez - velocidad) * 1 + Math.abs(m.caderaY - caderaRef) * 2 + (Math.abs(m.pieIY) + Math.abs(m.pieDY)) * 0.5;
    if (d < mejorD) { mejorD = d; mejor = m; }
  }
  return mejor ? { ...mejor, direccion } : null;
}
function aplicarPoseMM(muestra, mezcla = 0.35) {
  if (!muestra?.pose) return;
  for (const h of huesos) {
    const q = muestra.pose[h.id];
    if (q) h.obj.quaternion.slerp(new THREE.Quaternion().fromArray(q), mezcla);
  }
  raiz.updateMatrixWorld(true);
}
function pararMM() { if (mmActivo) { clearInterval(mmActivo.intervalo); mmActivo = null; } const b = document.querySelector('.v2-mm button.principal'); if (b) b.textContent = 'Caminar'; }
function iniciarMM(velocidad, direccion) {
  if (!raiz) return;
  pararMM(); pararReproduccion(); pararClip();
  const dir = new THREE.Vector3(Math.sin(direccion), 0, Math.cos(direccion));
  mmActivo = {
    velocidad, direccion,
    intervalo: setInterval(() => {
      if (f >= P.duracion - 1) { pararMM(); avisar('Caminar procedural terminado: llegó al final de la línea de tiempo.', 3000); return; }
      const m = motionMatching(velocidad, direccion);
      if (!m) return;
      aplicarPose(f);
      aplicarPoseMM(m, 0.35);
      const cad = huesos.find((h) => h.rol === 'cadera');
      if (cad && velocidad > 0) cad.obj.position.add(new THREE.Vector3(dir.x * (velocidad / P.fps) * 0.35, 0, dir.z * (velocidad / P.fps) * 0.35));
      for (const h of huesos) ponerClave(h, f, h === cad, 'lineal');
      f = Math.min(f + 1, P.duracion - 1);
      todo(); pedirRender();
    }, 1000 / P.fps),
  };
}

function pintarHojaMovs() {
  pintarBotonRecibido();
  const cont = $('#tListaMovs'); cont.innerHTML = '';
  for (const [id, m] of Object.entries(MOV)) {
    const b = document.createElement('button');
    b.innerHTML = `<svg><use href="#i-varita"/></svg><span>${m.nombre} · ${m.fotogramas} fotog.</span>`;
    b.addEventListener('click', () => aplicarMovimiento(id));
    cont.appendChild(b);
  }
  // v2 (6): Caminar procedural (Motion Matching)
  const cuerpoMovs = $('#tHojaMovs .hoja-cuerpo');
  if (cuerpoMovs && !cuerpoMovs.querySelector('.v2-mm')) {
    const gmm = document.createElement('div'); gmm.className = 'grupo v2-mm';
    gmm.innerHTML = `<b>Caminar procedural (Motion Matching)</b><p class="ayuda">Elige dirección y velocidad: la app busca en sus movimientos (caminar, correr, quieto) la pose que más encaja y avanza mezclándola (0.35). Biblioteca pequeña (≤48 poses) para que vaya fluido en el móvil. Crea claves fotograma a fotograma hasta el final de la línea de tiempo.</p>`;
    const lv = document.createElement('label'); lv.className = 'ajuste';
    lv.innerHTML = `Velocidad <span>1,0 m/s</span><input type="range" min="0" max="3" step="0.1" value="1">`;
    lv.querySelector('input').addEventListener('input', (e) => { lv.querySelector('span').textContent = (+e.target.value).toFixed(1).replace('.', ',') + ' m/s'; });
    const ld = document.createElement('label'); ld.className = 'ajuste';
    ld.innerHTML = `Dirección <span>0° (hacia delante)</span><input type="range" min="0" max="360" step="15" value="0">`;
    ld.querySelector('input').addEventListener('input', (e) => { ld.querySelector('span').textContent = e.target.value + '°'; });
    const bmm = document.createElement('button'); bmm.className = 'boton principal'; bmm.textContent = mmActivo ? 'Parar' : 'Caminar';
    bmm.addEventListener('click', () => {
      if (mmActivo) { pararMM(); bmm.textContent = 'Caminar'; return; }
      iniciarMM(+lv.querySelector('input').value, (+ld.querySelector('input').value) * RAD);
      bmm.textContent = 'Parar';
      avisar('Caminando procedural: se crean claves fotograma a fotograma.');
    });
    gmm.append(lv, ld, bmm);
    cuerpoMovs.appendChild(gmm);
  }
  $('#tClipsGrupo').hidden = !clips.length;
  const lc = $('#tListaClips'); lc.innerHTML = '';
  clips.forEach((c, i) => {
    const fila = document.createElement('div');
    fila.className = 'fila-botones';
    fila.innerHTML = `<button class="boton" style="flex:1"><svg><use href="#i-play"/></svg> ${nombreClip(c, i).replace(/[<&]/g, (x) => (x === '<' ? '&lt;' : '&amp;'))} · ${c.duration.toFixed(1)} s</button><button class="boton principal">Convertir en claves</button>`;
    fila.children[0].addEventListener('click', () => { cerrarHoja(); verClip(i); });
    fila.children[1].addEventListener('click', async () => {
      if (Object.keys(P.pistas).length && !(await ui.confirmar('¿Reemplazar la animación?', 'Las claves actuales se sustituyen por las de esta animación. Puedes deshacerlo.', 'Convertir'))) return;
      convertirClip(i);
    });
    lc.appendChild(fila);
  });
}

// ---------- captura de movimiento desde un vídeo (MediaPipe) ----------
// Puntos de MediaPipe Pose: el lado «I» es el izquierdo de la persona (igual que Left en Mixamo)
const PM = { nariz: 0, ojoI: 2, ojoD: 5, orejaI: 7, bocaI: 9, bocaD: 10, orejaD: 8, hombroI: 11, hombroD: 12, codoI: 13, codoD: 14, munecaI: 15, munecaD: 16,
  menI: 17, menD: 18, indI: 19, indD: 20, caderaI: 23, caderaD: 24, rodillaI: 25, rodillaD: 26, tobilloI: 27, tobilloD: 28,
  talonI: 29, talonD: 30, puntaI: 31, puntaD: 32 };
const MODOS_CAPTURA = {
  mover: { nombre: 'Cuerpo entero, moviéndose por la escena', piernas: true, mover: true },
  sitio: { nombre: 'Cuerpo entero, en el sitio', piernas: true, mover: false },
  arriba: { nombre: 'De cintura para arriba (bailes con brazos, hablar…)', piernas: false, mover: false },
};
// Parámetros del retarget de la captura. Los valores de fábrica están ajustados con el banco de pruebas; el buscador automático
// (herramienta de ajuste automático) los cambia con window.__par para encontrar los que dan menos error.
const PAR_BASE = {
  radioK: 1, pesoVis0: 0.15, sigmaCuerpo: 0.55, sigmaFino: 1.1, rapidoFactor: 0.5, rapidoUmbral: 12,
  manoTorsion: 75, manoGanancia: 0.85, dedoTorsion: 25, dedoGanancia: 1, dedoRelajado: 1, antiLatigazo: 1, codoMas: 13.5, saltoMano: 70, umbralVis: 0.25,
  pelvisParte: 0.4, atrasFactor: 0.5, flexDead: 0.85, flexPercentil: 0.8, profGain: 1, profUmbral: 0.97, profUmbralPierna: 0.65, cabezaBase: 0.2,
};
const parametros = () => ({ ...PAR_BASE, ...(window.__par || {}) });
// límite de la línea de tiempo (fotogramas): 60 s a 30 fps. Un solo sitio para cambiarlo.
const MAX_FOT = 1800;
import { antiLatigazo, tramosDudosos } from './filtros.js';
let tramosDudososCap = [];
let cancelarCaptura = false, ultimaCaptura = null, capturasExtra = [];
// origen: 'archivo' (elegir de la galería), 'camara' (grabar ahora) o un File ya recibido con «Compartir»
let videoRecibido = null;
export function recibirVideo(archivo) {
  videoRecibido = archivo;
  pintarBotonRecibido();
  if (P && raiz && !$('#tresd').hidden) { cerrarHoja(); menuCaptura(archivo); return true; }
  return false;
}
function pintarBotonRecibido() {
  const b = $('#tUsarRecibido');
  if (!b) return;
  b.hidden = !videoRecibido;
  if (videoRecibido) b.querySelector('span').textContent = `Usar el vídeo recibido (${videoRecibido.name})`;
}
// una persona de las analizadas junto a la primera: se pone en el personaje abierto, en el fotograma actual
function usarPersonaExtra(i) {
  const d = capturasExtra[i];
  if (!d || !raiz) return;
  if (d.detectados < Math.max(2, d.cuadros.length * 0.3)) { avisar('A esa persona casi no se la veía en el vídeo: no hay movimiento que copiar.', 5000); return; }
  const n = aplicarCaptura(d, { ...MODOS_CAPTURA.sitio, espejo: false });
  ultimaCaptura = d;
  avisar(`Movimiento de la persona ${i + 2} copiado: ${n} fotogramas desde el ${f + 1}. (La app maneja un personaje por proyecto: para tener a las dos en pantalla, ábrelas en proyectos distintos.)`, 7000);
  emitir('captura3d');
}
function menuCaptura(origen = 'archivo') {
  if (!raiz) return;
  if (!huesos.some((h) => h.rol === 'cadera') || !huesos.some((h) => h.rol.startsWith('brazo'))) {
    avisar('Tu modelo necesita un esqueleto humano (cadera, columna, brazos, piernas…) para copiar movimientos de un vídeo.', 5000); return;
  }
  const usar = (modo) => {
    if (origen instanceof Blob) { videoRecibido = null; pintarBotonRecibido(); capturarDeVideo(origen, modo); }
    else elegirVideoCaptura(modo, origen === 'camara');
  };
  ui.menu(origen === 'camara' ? 'Grabar y copiar el movimiento' : 'Movimiento desde un vídeo', [
    ...Object.entries(MODOS_CAPTURA).map(([id, m]) => [m.nombre, 'varita', () => usar({ ...m, espejo: false })]),
    ['En el sitio y como espejo (vídeos de la cámara frontal)', 'varita', () => usar({ ...MODOS_CAPTURA.sitio, espejo: true })],
    ...(origen === 'archivo' ? [['Con dos cámaras: elige 2 vídeos del mismo movimiento (más preciso)', 'video', () => elegirDosVideos()]] : []),
    // personas que se analizaron a la vez en el último vídeo: se pueden poner en el personaje abierto sin volver a analizar
    ...capturasExtra.map((d, i) => [`Usar a la persona ${i + 2} del último vídeo (ya analizada)`, 'varita', () => usarPersonaExtra(i)]),
  ]);
}
// ---------- avatar en directo: tu modelo te copia con la cámara frontal ----------
let vivo = null;
// ---- micrófono en directo: de la voz sale la boca ----
function prepararMicVivo(stream) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !stream.getAudioTracks().length) return null;
  try {
    const ctx = new AC(); ctx.resume?.().catch(() => {});
    const an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.4;
    ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(an); // sin conectar a la salida: no suena (nada de eco)
    return { ctx, an, datos: new Uint8Array(an.frequencyBinCount), ancho: ctx.sampleRate / an.fftSize, cod: 'resto', desde: 0, previo: {} };
  } catch { return null; }
}
// la boca que pide la voz en este instante, o null si hay silencio
function bocaDeMic(mic) {
  if (mic.ctx.state !== 'running') mic.ctx.resume?.().catch(() => {});
  mic.an.getByteFrequencyData(mic.datos);
  let grave = 0, media = 0, aguda = 0, suma = 0, n = 0;
  for (let i = 1; i < mic.datos.length; i++) {
    const fr = i * mic.ancho, v = mic.datos[i] / 255;
    if (fr < 80 || fr > 4000) continue; // la voz: lo demás es ruido
    suma += v; n++;
    if (fr <= 400) grave += v; else if (fr <= 1200) media += v; else aguda += v;
  }
  // volumen real (RMS de la onda): no depende de cómo reparta el móvil la energía entre frecuencias
  mic.onda ||= new Uint8Array(mic.an.fftSize);
  mic.an.getByteTimeDomainData(mic.onda);
  let q = 0; for (let i = 0; i < mic.onda.length; i++) { const x = (mic.onda[i] - 128) / 128; q += x * x; }
  const rms = Math.sqrt(q / mic.onda.length), en = suma / Math.max(1, n);
  // suelo de ruido: lo más bajo que se ha oído (sube muy despacio, para seguir al ruido del ambiente)
  mic.pisoRms = Math.min(mic.pisoRms ?? 0.01, rms) + 0.00015;
  mic.piso = Math.min(mic.piso ?? 0.03, en) + 0.0004;
  mic.rms = rms; mic.en = en;
  const habla = (rms > Math.max(0.014, mic.pisoRms * 2)) || (en > Math.max(0.035, mic.piso * 2.2));
  let cod = habla ? visemaDeBandas(grave / n * 0.5, media / n * 0.5, aguda / n * 0.5, 1) : 'resto';
  const t = performance.now();
  if (cod !== mic.cod) { if (t - mic.desde < 80) cod = mic.cod; else { mic.cod = cod; mic.desde = t; } } // cada visema dura al menos 80 ms
  const fuerza = Math.max(0.45, Math.min(1, 0.45 + (rms - mic.pisoRms) * 6)), obj = VISEMAS[cod]?.v || {}, out = {};
  for (const k of ['bocaAbierta', 'labiosO', 'sonrisa', 'visemaI', 'visemaE']) { mic.previo[k] = (mic.previo[k] || 0) + (((obj[k] || 0) * (k === 'bocaAbierta' ? fuerza : 1)) - (mic.previo[k] || 0)) * 0.6; out[k] = mic.previo[k]; }
  // al hablar, la boca sigue también el volumen (cada sílaba abre y cierra), además de la forma del sonido
  if (habla) out.bocaAbierta = Math.max(out.bocaAbierta, 0.12 + 0.5 * Math.min(1, Math.max((en - mic.piso) * 5, (rms - mic.pisoRms) * 7)));
  return cod === 'resto' && out.bocaAbierta < 0.03 ? null : out;
}
// gestos de la cara en directo → formas del modelo. Calibra con los primeros fotogramas (cara en reposo).
function gestosVivoDeCara(est, g, espejo) {
  if (espejo) { const h = {}; for (const [k, v] of Object.entries(g)) h[k.replace(/Left$/, '#').replace(/Right$/, 'Left').replace(/#$/, 'Right')] = v; g = h; }
  const nombres = nombresFormas(), sin = (n) => n.toLowerCase().replace(/^.*[._:]/, '').replace(/[^a-z]/g, '');
  caraPorOjo = nombres.includes('cerrarOjoI');
  if (!est.fuentes) {
    const porNombre = new Map(Object.keys(g).map((k) => [sin(k), k]));
    est.fuentes = [];
    for (const n of nombres) { if (CARA_APP[n]) est.fuentes.push([n, CARA_APP[n]]); else if (porNombre.has(sin(n))) { const k = porNombre.get(sin(n)); est.fuentes.push([n, (x) => x[k]]); } }
    if (!est.fuentes.length) est.fuentes.push(...fuentesEmocion(nombres, sin));
    est.calib = { n: 0, vals: {} };
  }
  const bruto = {};
  for (const [n, fn] of est.fuentes) { const v = fn(g); if (Number.isFinite(v)) bruto[n] = v; }
  const c = est.calib;
  if (c.n < 12) { for (const [n, v] of Object.entries(bruto)) (c.vals[n] ||= []).push(v); c.n++; if (c.n === 12) for (const [n, a] of Object.entries(c.vals)) { a.sort((x, y) => x - y); c.vals[n] = a[a.length >> 1]; } }
  const salida = {};
  for (const [n, v] of Object.entries(bruto)) {
    const base = c.n >= 12 ? c.vals[n] : (c.vals[n]?.[0] ?? 0), rango = n === 'entrecerrar' ? 0.5 : n === 'bocaAbierta' ? 0.38 : n === 'sonrisa' || n === 'labiosO' || n.startsWith('cejas') ? 0.3 : 0.35; // más sensible: hablar abre la mandíbula solo 0,1-0,25
    const t = Math.max(0, Math.min(1, (v - base) / rango));
    // el parpadeo dura 3-4 fotogramas: no se suaviza; lo demás, un poco
    est.suave[n] = n === 'entrecerrar' ? t : (est.suave[n] ?? 0) + (t - (est.suave[n] ?? 0)) * 0.6;
    salida[n] = est.suave[n];
  }
  return salida;
}

// La cabeza en directo sale del modelo de la cara (matriz de giro), no de los puntos del cuerpo: con solo la cara y los
// hombros a la vista el cuerpo no da el cabeceo y el avatar quedaba mirando hacia abajo. Se calibra con los primeros
// fotogramas (mirando de frente) y «Centrar» lo repite.
function cabezaVivoDeCara(v, espejo) {
  const cab = huesos.find((h) => h.rol === 'cabeza'), cue = huesos.find((h) => h.rol === 'cuello');
  if (!cab || !v.matrizCara) return;
  const m = new THREE.Matrix4().fromArray(v.matrizCara), q = new THREE.Quaternion(), pos = new THREE.Vector3(), esc = new THREE.Vector3();
  m.decompose(pos, q, esc);
  if (espejo) q.set(q.x, -q.y, -q.z, q.w); // el avatar es un espejo: se invierten el giro lateral y la inclinación
  const c = v.cab ||= { cal: [], q0: null, delta: null };
  if (v.matrizCara !== c.ultima) {
    c.ultima = v.matrizCara;
    if (!c.q0) {
      c.cal.push(q.clone());
      if (c.cal.length >= 10) { // media de los giros de calibración
        const r = c.cal[0].clone(), a = new THREE.Quaternion();
        for (let i = 1; i < c.cal.length; i++) { a.copy(c.cal[i]); if (a.dot(c.cal[0]) < 0) a.set(-a.x, -a.y, -a.z, -a.w); r.set(r.x + a.x, r.y + a.y, r.z + a.z, r.w + a.w); }
        c.q0 = r.normalize();
      }
      return;
    }
    const delta = q.clone().multiply(c.q0.clone().invert());
    if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
    c.delta = c.delta ? c.delta.slerp(delta, 0.55) : delta;
  }
  if (!c.delta) return;
  if (window.__depurarCabeza) window.__cabezaCara = c.delta.toArray();
  const Q = THREE.Quaternion, qp = new Q();
  aplicarPose(f); raiz.updateMatrixWorld(true);
  if (window.__depurarCabeza) (window.__logCabeza ||= []).push({ pose: cab.obj.getWorldQuaternion(new Q()).multiply(cab.restoMundo.clone().invert()).toArray(), cara: c.delta.toArray() });
  const poner = (h, mundo) => { // da al hueso ese giro en el mundo (lo deja como clave de este fotograma)
    h.obj.parent.getWorldQuaternion(qp);
    h.obj.quaternion.copy(qp.invert().multiply(mundo)); h.obj.updateMatrixWorld(true);
    const c2 = P.pistas[h.id]?.find((x) => x.f === f);
    if (c2) c2.q = h.obj.quaternion.toArray(); else ponerClave(h, f, false, 'lineal');
  };
  if (cue) poner(cue, new Q().slerp(c.delta, 0.4).multiply(cue.restoMundo));
  poner(cab, c.delta.clone().multiply(cab.restoMundo));
}

async function empezarVivo() {
  capaAct = null; // estas acciones trabajan sobre la animación base
  if (!raiz || !huesos.some((h) => h.rol === 'cadera')) { avisar('Tu modelo necesita un esqueleto humano para copiarte en directo.', 4000); return; }
  if (!navigator.mediaDevices?.getUserMedia) { avisar('Este móvil no deja usar la cámara desde la app.', 4000); return; }
  cerrarHoja(); pararReproduccion(); pararClip();
  const capa = document.createElement('div');
  capa.className = 'vivo-capa';
  capa.innerHTML = `<video playsinline muted autoplay></video>
    <p class="vivo-estado">Abriendo la cámara…</p>
    <p class="vivo-diag"></p>
    <div class="vivo-barra"><button class="boton principal v-grabar" disabled>● Grabar</button><button class="boton v-centrar">Centrar</button><button class="boton v-salir">Salir</button></div>`;
  $('#tresd').appendChild(capa);
  const estado = capa.querySelector('.vivo-estado'), bGrabar = capa.querySelector('.v-grabar');
  let stream, conAudio = true;
  const video0 = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } };
  try { stream = await navigator.mediaDevices.getUserMedia({ video: video0, audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { // sin permiso de micrófono: la cámara sola funciona igual
    conAudio = false;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: video0, audio: false }); }
    catch (e2) { capa.remove(); avisar('No se pudo abrir la cámara (¿diste permiso?): ' + (e2?.message || e2), 5000); return; }
  }
  const video = capa.querySelector('video');
  video.srcObject = stream; await video.play().catch(() => {});
  estado.textContent = 'Preparando el detector…';
  const cap = await import('./captura.js');
  let det;
  try { det = await cap.detectorVivo(); } catch (e) { stream.getTracks().forEach((t) => t.stop()); capa.remove(); avisar('No se pudo preparar el detector: ' + (e?.message || e), 5000); return; }
  // la cara, solo si el modelo tiene formas faciales (si falla, el cuerpo y la voz funcionan igual)
  let detCara = null;
  if (nombresFormas().length) { estado.textContent = 'Preparando la cara…'; try { detCara = await cap.detectorCaraVivo(); } catch (e) { console.warn('sin cara en directo', e); } }
  // las manos (dedos y giro de la muñeca): solo si el detector carga; si no, el cuerpo funciona igual
  let detManos = null;
  try { estado.textContent = 'Preparando las manos…'; detManos = await cap.detectoresManosVivo(); } catch (e) { console.warn('sin manos en directo', e); }
  const espejo = true; // la cámara frontal: como un espejo
  vivo = { det, stream, capa, video, buffer: [], real: { pistas: P.pistas, f, gestos: P.gestos }, grabador: null, trozos: [], activo: true, cuadros: 0, t0: performance.now(),
    est: {}, cara: detCara, manos: detManos, nMano: 0, ultimaMano: { I: null, D: null }, diag: capa.querySelector('.vivo-diag'), tDiag: 0, gestos: {}, caraEst: { suave: {} }, ultimaCara: 0, nCara: 0, mic: conAudio ? prepararMicVivo(stream) : null, conPiernas: true, sinPiernas: 0, proxParpadeo: performance.now() + 1500, parpIni: 0 };
  P.gestos = vivo.gestos; // los gestos de usar y tirar (los tuyos se devuelven al salir)
  bGrabar.disabled = false;
  const nota = () => (vivo.mic ? ' · con micrófono' : conAudio ? '' : ' · sin micrófono');
  if (!nombresFormas().length && !huesos.some((h) => /jaw|mand/i.test(h.nombre || h.id || ''))) setTimeout(() => avisar('Este personaje no tiene formas de cara (boca, ojos): solo seguirá el cuerpo. Genera su cara desde la hoja de la cara o usa uno con expresiones (VRM, Erika, Olivia, Rose).', 7000), 800);
  else if (nombresFormas().length && nombresFormas().every((n) => ALIAS_EMOCION[n.toLowerCase().replace(/[^a-z]/g, '')])) setTimeout(() => avisar('Este personaje solo tiene caras de emoción: pondrá cara de enojo, tristeza o sorpresa con tus gestos, pero no mueve la boca ni parpadea. Prueba con Erika, Olivia o Rose.', 7000), 800);
  if (!conAudio) setTimeout(() => avisar('Sin permiso de micrófono: la boca solo sigue tu cara. Actívalo en Ajustes de Android → Apps → Animador → Permisos.', 6000), 1200);
  estado.textContent = 'Ponte delante de la cámara' + nota();
  const paso = () => {
    if (!vivo?.activo) return;
    if (video.readyState >= 2 && video.videoWidth && performance.now() - (vivo.ultimoPaso || 0) >= 30) {
      const ahora = performance.now();
      vivo.ultimoPaso = ahora; vivo.pasadas = (vivo.pasadas || 0) + 1;
      const ms = (vivo.ms ||= {}), medir = (k, t0) => { const d = performance.now() - t0; ms[k] = ms[k] == null ? d : ms[k] * 0.9 + d * 0.1; };
      const tCuerpo = performance.now();
      const r = det.detectForVideo(video, ahora);
      medir('cuerpo', tCuerpo);
      if (r.worldLandmarks?.[0]?.length) {
        const lm = r.landmarks[0];
        // manos: una por pasada, alternando (cuesta); se mantiene la última unos fotogramas si se pierde
        const dentro = (i) => (lm[i].visibility ?? 1) > 0.4 && lm[i].x > 0 && lm[i].x < 1 && lm[i].y > 0 && lm[i].y < 1;
        if (vivo.manos && ((vivo.nivel || 0) < 2 || vivo.pasadas % 2 === 0)) {
          const tMano = performance.now();
          const L = vivo.nMano++ % 2 === 0 ? 'I' : 'D', um = vivo.ultimaMano;
          if (dentro(L === 'I' ? 15 : 16)) {
            let m = null; try { m = cap.manoVivo(video, lm, L, vivo.manos[L]); } catch (e) { console.warn(e); }
            um[L] = m ? { m, n: 0 } : (um[L] && um[L].n < 6 ? { m: um[L].m, n: um[L].n + 1 } : null);
          } else um[L] = null;
          medir('mano', tMano);
        }
        vivo.buffer.push({ mundo: r.worldLandmarks[0].map((p) => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 })), img: lm.map((p) => ({ x: p.x, y: p.y })),
          manoI: vivo.ultimaMano.I?.m || null, manoD: vivo.ultimaMano.D?.m || null });
        if (vivo.buffer.length > 6) vivo.buffer.shift();
        // ¿se ven las piernas? Sentado frente al móvil no: entonces solo se mueve de la cintura para arriba (con las piernas
        // inventadas el muñeco se retorcía). Para cambiar hacen falta varios fotogramas seguidos.
        const vis = [25, 26, 27, 28].reduce((sum, i) => sum + Math.min(r.worldLandmarks[0][i].visibility ?? 1, lm[i].y < 1 ? 1 : 0), 0) / 4;
        if (vis > 0.5) { vivo.sinPiernas = 0; vivo.conPiernas = true; } else if (++vivo.sinPiernas > 8) vivo.conPiernas = false;
        if (vivo.buffer.length >= 2) {
          const tPaso = performance.now();
          try { pasoVivo(vivo.buffer, video.videoWidth / video.videoHeight, { ...MODOS_CAPTURA[vivo.conPiernas ? 'sitio' : 'arriba'], espejo }, vivo.est); } catch (e) { console.warn(e); }
          medir('paso', tPaso);
          // cara: cada dos fotogramas (es el modelo más pesado) y la voz en cada uno
          const cadaCara = [1, 2, 3][vivo.nivel || 0];
          if (vivo.cara && ++vivo.nCara % cadaCara === 0) {
            let res = null;
            const tCara = performance.now();
            try { res = cap.gestosDeCara(vivo.cara, video, ahora + 0.5); } catch (e) { console.warn(e); }
            medir('cara', tCara);
            if (res) {
              vivo.ultimaCara = ahora; vivo.caraConGestos = res.conGestos;
              if (res.g) vivo.gestoCara = gestosVivoDeCara(vivo.caraEst, res.g, espejo);
              if (res.matriz) vivo.matrizCara = res.matriz;
            }
          }
          if (vivo.cara && ahora - vivo.ultimaCara < 1500 && vivo.matrizCara) cabezaVivoDeCara(vivo, espejo);
          const val = { ...(vivo.gestoCara || {}) };
          const boca = vivo.mic ? bocaDeMic(vivo.mic) : null; // al hablar, la voz manda en la boca; en silencio, la cara
          if (boca) for (const [k, v] of Object.entries(boca)) val[k] = Math.max(val[k] || 0, v);
          // sin cara a la vista: parpadeo solo cada 2-5 s
          if ((vivo.gestos.entrecerrar?.[0]?.v ?? 0) > 0.5 || val.entrecerrar > 0.5) vivo.ultimoParp = ahora;
          if (!vivo.cara || ahora - vivo.ultimaCara > 1500 || ahora - (vivo.ultimoParp ?? vivo.t0) > 5000) {
            if (ahora > vivo.proxParpadeo) { vivo.parpIni = ahora; vivo.proxParpadeo = ahora + 2500 + Math.random() * 2500; }
            const dtp = ahora - vivo.parpIni; if (dtp < 160) val.entrecerrar = Math.max(val.entrecerrar || 0, Math.sin(Math.PI * dtp / 160));
          }
          for (const [k, v] of Object.entries(val)) vivo.gestos[k] = [{ f, v: Math.max(0, Math.min(1, v)), curva: 'lineal' }];
          if (ahora - vivo.tDiag > 400) { // una línea con lo que ve la app, para saber qué falla si algo no responde
            vivo.tDiag = ahora; const mic = vivo.mic, n2 = (x) => (x == null ? '–' : x.toFixed(2)), n1 = (x) => (x == null ? '–' : x.toFixed(0));
            vivo.diag.textContent = `boca ${n2(val.bocaAbierta)} · ojos ${n2(val.entrecerrar)} · sonrisa ${n2(val.sonrisa)} · mic ${mic ? `${mic.ctx.state === 'running' ? '' : mic.ctx.state + ' '}vol ${n2(mic.rms)}` : 'no'} · manos ${vivo.manos ? (vivo.ultimaMano.I ? 'I✓' : 'I–') + ' ' + (vivo.ultimaMano.D ? 'D✓' : 'D–') : 'no'} · cara ${vivo.cara ? (vivo.caraConGestos ? 'modelo' : vivo.matrizCara ? 'puntos' : '–') : 'no'} · ms cuerpo ${n1(ms.cuerpo)} cara ${n1(ms.cara)} mano ${n1(ms.mano)} paso ${n1(ms.paso)} dibujo ${n1(ms.dibujo)} · calidad ${['alta', 'media', 'baja'][vivo.nivel || 0]}${vivo.lite ? ' · cuerpo ligero' : ''}`;
          }
          const tDib = performance.now();
          render();
          medir('dibujo', tDib);
        }
        vivo.cuadros++;
      }
      const seg = (performance.now() - vivo.t0) / 1000;
      if (seg > 1) { if (!vivo.grabador) estado.textContent = `En directo · ${Math.round(vivo.cuadros / seg)} fps${nota()}${vivo.cara ? (performance.now() - vivo.ultimaCara < 1500 ? ' · con cara' : ' · no veo tu cara') : ''}${vivo.conPiernas ? '' : ' · de la cintura para arriba'}`; const fps = vivo.cuadros / seg; vivo.nivel = fps >= 22 ? 0 : fps >= 15 ? 1 : 2;
        // si el móvil no da (menos de 15 fps cuatro segundos seguidos) se pasa al modelo ligero de cuerpo, que cuesta menos
        vivo.bajos = vivo.nivel === 2 ? (vivo.bajos || 0) + 1 : 0;
        if (vivo.bajos >= 4 && !vivo.lite && !vivo.cargandoLite) {
          vivo.cargandoLite = true;
          cap.detectorVivo('lite').then((d) => { if (!vivo?.activo) { try { d.close(); } catch { /* */ } return; } const viejo = det; det = d; vivo.det = d; try { viejo?.close(); } catch { /* ya cerrado */ } vivo.lite = true; vivo.buffer.length = 0; avisar('El móvil va justo: paso al modelo de cuerpo ligero para ir más fluido.', 4000); })
            .catch((e) => console.warn('modelo ligero', e)).finally(() => { if (vivo) vivo.cargandoLite = false; });
        } vivo.cuadros = 0; vivo.t0 = performance.now(); }
    }
    vivo.raf = requestAnimationFrame(paso);
  };
  paso();
  bGrabar.addEventListener('click', () => {
    if (!vivo.grabador) { // empezar a grabar
      const tipo = cap.formatoGrabacion();
      try { vivo.grabador = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined); } catch (e) { avisar('Este móvil no deja grabar la cámara desde la app. Usa «Grabar con la cámara».', 5000); return; }
      vivo.trozos = [];
      vivo.grabador.ondataavailable = (e) => { if (e.data.size) vivo.trozos.push(e.data); };
      vivo.grabador.start(250);
      // la voz aparte (ligera), para guardarla y que suene al reproducir
      vivo.vozTrozos = []; vivo.vozGrab = null;
      if (stream.getAudioTracks().length) {
        try {
          const m = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => window.MediaRecorder?.isTypeSupported?.(t));
          vivo.vozGrab = new MediaRecorder(new MediaStream(stream.getAudioTracks()), m ? { mimeType: m, audioBitsPerSecond: 32000 } : undefined);
          vivo.vozGrab.ondataavailable = (e) => { if (e.data.size) vivo.vozTrozos.push(e.data); };
          vivo.vozGrab.start(250);
        } catch (e) { vivo.vozGrab = null; }
      }
      vivo.inicioGrab = performance.now();
      bGrabar.textContent = '■ Parar y animar'; capa.classList.add('grabando');
      vivo.reloj = setInterval(() => { estado.textContent = `● Grabando ${((performance.now() - vivo.inicioGrab) / 1000).toFixed(1)} s`; }, 200);
    } else { // parar: se analiza la grabación con el proceso completo
      const g = vivo.grabador, vozGrab = vivo.vozGrab, voz = vivo.vozTrozos;
      const parar = (r) => (r && r.state !== 'inactive' ? new Promise((ok) => { r.onstop = ok; r.stop(); }) : Promise.resolve());
      Promise.all([parar(g), parar(vozGrab)]).then(async () => {
        const tipo = g.mimeType || 'video/webm';
        const archivo = new File(vivo.trozos, 'en-directo.' + (tipo.includes('mp4') ? 'mp4' : 'webm'), { type: tipo });
        const vozBlob = voz?.length ? new Blob(voz, { type: vozGrab?.mimeType || 'audio/webm' }) : null;
        const inicio = f;
        salirVivo();
        await capturarDeVideo(archivo, { ...MODOS_CAPTURA.sitio, espejo }, false);
        if (vozBlob) await guardarVoz(vozBlob, inicio);
      });
    }
  });
  capa.querySelector('.v-salir').addEventListener('click', salirVivo);
  // «Centrar»: mira de frente un par de segundos y la cabeza y la cara vuelven a su punto neutro
  capa.querySelector('.v-centrar').addEventListener('click', () => { vivo.cab = null; vivo.caraEst = { suave: {} }; vivo.gestoCara = null; avisar('Mira de frente a la cámara unos 2 segundos', 2500); });
  emitir('captura3d:vivo');
}
// pose de los últimos fotogramas, en claves de usar y tirar (las tuyas no se tocan)
function pasoVivo(buffer, aspecto, modo, estado = null) {
  P.pistas = {}; f = 0;
  aplicarCaptura({ cuadros: buffer, fps: P.fps, aspecto, detectados: buffer.length }, modo, { vivo: true, estado });
  f = buffer.length - 1;
  if (estado) filtrarGirosVivo(estado);
}
// Filtro «One Euro» en cada hueso: quieto, casi no tiembla; deprisa, casi no se retrasa. Un salto enorme de un
// solo fotograma (el detector confunde un brazo) se aguanta; si dura más de dos fotogramas, es real y se acepta.
function filtrarGirosVivo(est) {
  const ahora = performance.now(), dt = Math.max(0.02, Math.min(0.5, (ahora - (est.t || ahora - 100)) / 1000)); est.t = ahora;
  const st = est.filtro ||= new Map(), q = new THREE.Quaternion();
  for (const [id, pista] of Object.entries(P.pistas)) {
    const c = pista.find((x) => x.f === f);
    if (!c) continue;
    q.fromArray(c.q);
    let e = st.get(id);
    if (!e) { st.set(id, { q: q.clone(), raw: q.clone(), fuera: 0, p: c.p ? [...c.p] : null }); continue; }
    if (q.dot(e.q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const salto = 2 * Math.acos(Math.min(1, Math.abs(q.dot(e.raw)))) * 180 / Math.PI;
    e.raw.copy(q);
    if (salto > 70 && e.fuera < 2) { e.fuera++; c.q = e.q.toArray(); if (e.p) c.p = [...e.p]; continue; }
    e.fuera = 0;
    const corte = 1.3 + 0.035 * (salto / dt), tau = 1 / (2 * Math.PI * corte), a = 1 / (1 + tau / dt);
    e.q.slerp(q, a); c.q = e.q.toArray();
    if (c.p && e.p) { for (let i = 0; i < 3; i++) e.p[i] += (c.p[i] - e.p[i]) * Math.min(1, a * 1.2); c.p = [...e.p]; }
  }
}
function salirVivo() {
  if (!vivo) return;
  vivo.activo = false; cancelAnimationFrame(vivo.raf); clearInterval(vivo.reloj);
  if (vivo.grabador?.state === 'recording') { vivo.grabador.onstop = null; vivo.grabador.stop(); }
  if (vivo.vozGrab?.state === 'recording') { vivo.vozGrab.onstop = null; vivo.vozGrab.stop(); }
  vivo.stream.getTracks().forEach((t) => t.stop());
  try { vivo.mic?.ctx.close(); } catch { /* ya cerrado */ }
  try { vivo.det?.close(); } catch { /* ya cerrado */ }
  try { vivo.cara?.close(); } catch { /* ya cerrado */ }
  try { vivo.manos?.I.close(); vivo.manos?.D.close(); } catch { /* ya cerrados */ }
  P.pistas = vivo.real.pistas; f = vivo.real.f; P.gestos = vivo.real.gestos;
  vivo.capa.remove(); vivo = null;
  todo(); pedirRender();
}
function elegirDosVideos() {
  avisar('Elige los 2 vídeos a la vez (mantén pulsado el primero y toca el segundo). Mejor uno de frente y otro de lado.', 5000);
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'video/*'; inp.multiple = true;
  inp.addEventListener('change', () => {
    const fs = [...inp.files];
    if (fs.length !== 2) { avisar(`Hacen falta 2 vídeos y elegiste ${fs.length}.`, 4000); return; }
    capturarDeVideo(fs, { ...MODOS_CAPTURA.sitio, espejo: false });
  });
  inp.click();
}
function elegirVideoCaptura(modo, camara = false) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'video/*';
  // con «capture» Android abre directamente la cámara en modo vídeo; al terminar de grabar se analiza
  if (camara) inp.setAttribute('capture', 'environment');
  inp.addEventListener('change', () => { if (inp.files[0]) capturarDeVideo(inp.files[0], modo); });
  inp.click();
}
// ---------- animación de otro programa (BVH, FBX, GLB): Mixamo, bases de captura de movimiento… ----------
// ---------- biblioteca de animaciones: movimientos listos (captura de movimiento de la CMU), sin internet ----------
let indiceAnim = null;
async function abrirBibliotecaAnim() {
  if (!raiz) return;
  if (!huesos.some((h) => h.rol === 'cadera') || !huesos.some((h) => h.rol.startsWith('brazo'))) {
    avisar('Tu modelo necesita un esqueleto humano (cadera, columna, brazos, piernas…) para recibir una animación.', 5000); return;
  }
  try { indiceAnim ||= await (await fetch('recursos/animaciones/indice.json')).json(); }
  catch (e) { avisar('No se pudo abrir la biblioteca de animaciones.', 4000); return; }
  const cats = [...new Set(indiceAnim.map((a) => a.cat))];
  ui.menu('Biblioteca de animaciones', cats.map((c) => [`${c} (${indiceAnim.filter((a) => a.cat === c).length})`, 'varita', () => menuAnimCategoria(c)]));
}
function menuAnimCategoria(cat) {
  ui.menu(cat, indiceAnim.filter((a) => a.cat === cat).map((a) => [`${a.nombre} · ${a.seg} s`, 'varita', () => ponerDeBiblioteca(a)]));
}
async function ponerDeBiblioteca(a) {
  capaAct = null; // estas acciones trabajan sobre la animación base
  try {
    const texto = await (await fetch(`recursos/animaciones/${a.id}.bvh`)).text();
    await importarAnimacion(new File([texto], a.id + '.bvh'), { clip: 0 });
  } catch (e) { avisar('No se pudo cargar esa animación: ' + (e?.message || e), 4000); }
}
function elegirAnimacion() {
  if (!raiz) return;
  if (!huesos.some((h) => h.rol === 'cadera') || !huesos.some((h) => h.rol.startsWith('brazo'))) {
    avisar('Tu modelo necesita un esqueleto humano (cadera, columna, brazos, piernas…) para recibir una animación.', 5000); return;
  }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true; inp.accept = '.bvh,.fbx,.glb,.gltf,application/octet-stream,*/*';
  inp.addEventListener('change', () => {
    const lista = [...inp.files].sort((a, b) => a.name.localeCompare(b.name));
    if (lista.length === 1) importarAnimacion(lista[0]); else if (lista.length > 1) importarVarias(lista);
  });
  inp.click();
}
// varias animaciones a la vez: se ponen una detrás de otra en la línea de tiempo, separadas por unos fotogramas
async function importarVarias(archivos) {
  const inicio = f; let puestas = 0;
  for (const a of archivos) {
    if (MAX_FOT - f < 8) { avisar(`No cabe más en la línea de tiempo: se pusieron ${puestas} de ${archivos.length} animaciones`, 5000); break; }
    const n = await importarAnimacion(a, { clip: 'mejor', sinPreguntar: true });
    if (!n) continue;
    puestas++; f = Math.min(299, f + n + 6);
  }
  irA(inicio); todo();
  if (puestas) avisar(`${puestas} animaciones una detrás de otra desde el fotograma ${inicio + 1}. Abajo, la línea de tiempo.`, 6000);
}
async function importarAnimacion(archivo, opciones = {}) {
  capaAct = null; // estas acciones trabajan sobre la animación base
  cerrarHoja(); pararReproduccion(); pararClip();
  const maxF = MAX_FOT - f;
  if (maxF < 4) { avisar('Ve a un fotograma anterior: no queda sitio en la línea de tiempo (máximo ' + MAX_FOT + ').', 4000); return; }
  const carga = $('#tCargando'), texto = $('#tCargando span');
  carga.hidden = false; texto.textContent = 'Leyendo la animación…';
  try {
    const aj = await import('./animacionAjena.js');
    const abierta = await aj.abrirAnimacion(archivo);
    if (abierta.clips.length > 1 && opciones.clip === undefined) { // varias animaciones en el archivo: se elige una
      ui.menu(`${abierta.clips.length} animaciones: elige una`, abierta.clips.map((c, k) => [`${c.name || 'Animación ' + (k + 1)} (${c.duration.toFixed(1)} s)`, 'varita', () => ponerAnimacion(aj, abierta, k, archivo, opciones)]));
      return;
    }
    const i = opciones.clip === 'mejor' ? abierta.clips.reduce((m, c, k, l) => (c.duration > l[m].duration ? k : m), 0) : (opciones.clip ?? 0);
    return await ponerAnimacion(aj, abierta, i, archivo, opciones);
  } catch (e) { console.error(e); avisar(`No se pudo importar ${archivo.name}: ` + (e?.message || e), 6000); return 0; }
  finally { carga.hidden = true; texto.textContent = 'Cargando modelo…'; }
}
// ---------- empezar desde un punto, mezclar la entrada y cerrar bucles ----------
// Una «huella» de la pose (hacia dónde apunta cada brazo y pierna respecto a la pelvis, la espalda y la inclinación)
// sirve para comparar poses entre un personaje y los puntos de una animación, aunque sean de distinto tamaño.
const SEGS_PUNTO = [['hombroI', 'codoI'], ['codoI', 'munecaI'], ['hombroD', 'codoD'], ['codoD', 'munecaD'], ['caderaI', 'rodillaI'], ['rodillaI', 'tobilloI'], ['caderaD', 'rodillaD'], ['rodillaD', 'tobilloD']];
function huellaDePuntos(pt) {
  const izq = pt.caderaI.clone().sub(pt.caderaD).normalize();
  const cad = pt.caderaI.clone().add(pt.caderaD).multiplyScalar(0.5), hom = pt.hombroI.clone().add(pt.hombroD).multiplyScalar(0.5);
  const arriba = hom.clone().sub(cad); arriba.sub(izq.clone().multiplyScalar(arriba.dot(izq))).normalize();
  const ade = new THREE.Vector3().crossVectors(izq, arriba);
  const en = (v) => new THREE.Vector3(v.dot(izq), v.dot(arriba), v.dot(ade)).normalize();
  const d = SEGS_PUNTO.map(([a, b]) => en(pt[b].clone().sub(pt[a])));
  d.push(en(pt.cabeza.clone().sub(hom)));
  return { d, inclina: Math.acos(Math.max(-1, Math.min(1, arriba.y))) * 180 / Math.PI };
}
function puntosDeCuadro(c) {
  const P3 = (j) => new THREE.Vector3(c.mundo[j].x, -c.mundo[j].y, -c.mundo[j].z);
  return { hombroI: P3(11), hombroD: P3(12), codoI: P3(13), codoD: P3(14), munecaI: P3(15), munecaD: P3(16), caderaI: P3(23), caderaD: P3(24), rodillaI: P3(25), rodillaD: P3(26), tobilloI: P3(27), tobilloD: P3(28), cabeza: P3(7).add(P3(8)).multiplyScalar(0.5) };
}
function huellaModelo(fr) {
  aplicarPose(fr); raiz.updateMatrixWorld(true);
  const W = (rol) => huesos.find((h) => h.rol === rol)?.obj.getWorldPosition(new THREE.Vector3());
  const mu = (L) => W('mano' + L) || (W('antebrazo' + L) && W('brazo' + L) ? W('antebrazo' + L).clone().multiplyScalar(1.9).sub(W('brazo' + L).clone().multiplyScalar(0.9)) : null); // sin hueso de mano: se alarga el antebrazo
  const pt = { hombroI: W('brazoI'), hombroD: W('brazoD'), codoI: W('antebrazoI'), codoD: W('antebrazoD'), munecaI: mu('I'), munecaD: mu('D'), caderaI: W('musloI'), caderaD: W('musloD'), rodillaI: W('piernaI'), rodillaD: W('piernaD'), tobilloI: W('pieI'), tobilloD: W('pieD'), cabeza: W('cabeza') };
  if (Object.values(pt).some((v) => !v)) return null;
  return huellaDePuntos(pt);
}
// diferencia en grados entre dos huellas, más cuánto se parece la velocidad (vel = huella - huella de dos fotogramas antes)
const difHuella = (A, B) => A.d.reduce((s, v, i) => s + Math.acos(Math.max(-1, Math.min(1, v.dot(B.d[i])))) * 180 / Math.PI, 0) / A.d.length + 0.5 * Math.abs(A.inclina - B.inclina);
const difVel = (A, A0, B, B0) => A.d.reduce((s, v, i) => s + v.clone().sub(A0.d[i]).sub(B.d[i].clone().sub(B0.d[i])).length(), 0) / A.d.length * 57.3;
// el fotograma de la animación (en pasos de 1/fps) cuya pose se parece más a la que tiene el personaje ahora
function mejorPuntoDeAnimacion(datos, refFr) {
  const ref = huellaModelo(refFr), ref0 = huellaModelo(Math.max(0, refFr - 2));
  if (!ref) return null;
  const H = datos.cuadros.map((c) => huellaDePuntos(puntosDeCuadro(c)));
  let mejor = 0, mejorP = Infinity, ini = Infinity;
  for (let k = 0; k < Math.max(1, H.length - 12); k++) {
    const p = difHuella(ref, H[k]) + 0.5 * difVel(ref, ref0, H[k], H[Math.max(0, k - 2)]);
    if (k === 0) ini = p;
    if (p < mejorP) { mejorP = p; mejor = k; }
  }
  aplicarPose(f);
  return { k: mejor, puntaje: mejorP, puntajeInicio: ini };
}
// la pose de un fotograma, para mezclarla con la de entrada de la animación nueva
function posePrevia(fr) {
  aplicarPose(fr);
  const m = new Map();
  for (const h of huesos) m.set(h.id, { q: h.obj.quaternion.toArray(), p: h.obj.position.toArray() });
  aplicarPose(f);
  return m;
}
function mezclarEntrada(prev, desde, K) {
  const a = new THREE.Quaternion(), b = new THREE.Quaternion();
  for (const [id, pista] of Object.entries(P.pistas)) {
    const pv = prev.get(id); if (!pv) continue;
    for (const c of pista) {
      if (c.f < desde || c.f >= desde + K) continue;
      const w = (c.f - desde + 1) / (K + 1), t = w * w * (3 - 2 * w);
      a.fromArray(pv.q); b.fromArray(c.q); c.q = a.slerp(b, t).toArray();
      if (c.p) c.p = c.p.map((x, i) => pv.p[i] + (x - pv.p[i]) * t);
    }
  }
}
// Une el final con el principio de la animación actual: busca el fotograma final que más se parezca al primero,
// recorta ahí y suaviza los últimos fotogramas. Así el bucle no da saltos.
function cerrarBucle() {
  const D = P.duracion;
  if (!raiz || D < 16) { avisar('Hace falta una animación de al menos 16 fotogramas.', 3500); return; }
  const H = []; for (let k = 0; k < D; k++) { const h = huellaModelo(k); if (!h) { avisar('Tu modelo necesita un esqueleto humano para cerrar el bucle.', 4000); return; } H.push(h); }
  let e = D - 1, mejorP = Infinity;
  for (let k = Math.ceil(D * 0.4); k < D; k++) {
    const p = difHuella(H[k], H[0]) + 0.5 * difVel(H[k], H[Math.max(0, k - 2)], H[Math.min(D - 1, 2)], H[0]);
    if (p < mejorP) { mejorP = p; e = k; }
  }
  const antes = difHuella(H[D - 1], H[0]);
  apuntar();
  // recorta en «e» (el fotograma e sería igual al 0) y suaviza los últimos fotogramas hacia el principio
  const K = Math.min(6, e - 1), cero = new Map(), a = new THREE.Quaternion(), b = new THREE.Quaternion();
  aplicarPose(0); for (const h of huesos) cero.set(h.id, { q: h.obj.quaternion.toArray(), p: h.obj.position.toArray() });
  aplicarPose(e);  const fin = new Map(); for (const h of huesos) fin.set(h.id, { q: h.obj.quaternion.toArray(), p: h.obj.position.toArray() });
  for (const id of Object.keys(P.pistas)) {
    P.pistas[id] = P.pistas[id].filter((c) => c.f < e);
    const c0 = cero.get(id), cf = fin.get(id);
    if (!c0 || !cf) continue;
    for (const c of P.pistas[id]) {
      if (c.f < e - K) continue;
      const w = (c.f - (e - K) + 1) / (K + 1), t = 0.5 * w * w * (3 - 2 * w); // hasta la mitad del camino: el fotograma e ya vuelve al principio
      // lo que le falta a este fotograma para igualar al principio, en proporción
      a.fromArray(c.q); b.fromArray(c0.q); c.q = a.slerp(b, t).toArray();
    }
  }
  for (const k of Object.keys(P.gestos || {})) P.gestos[k] = P.gestos[k].filter((c) => c.f < e);
  P.duracion = Math.max(4, e); P.bucle = true; f = Math.min(f, P.duracion - 1);
  aplicarPose(f); todo(); programarGuardado();
  const despues = difHuella(H[e], H[0]);
  avisar(`Bucle cerrado: ${D} → ${P.duracion} fotogramas. La diferencia entre el final y el principio pasó de ${antes.toFixed(0)}° a ${despues.toFixed(0)}°.`, 6000);
  emitir('animacion3d:bucle');
}
async function ponerAnimacion(aj, abierta, i, archivo, opciones) {
  // detrás de algo que ya hay: se pregunta desde qué punto de la animación nueva empieza (para unir sin saltos)
  if (f > 0 && opciones.punto === undefined && !opciones.sinPreguntar) {
    const sig = (extra) => ponerAnimacion(aj, abierta, i, archivo, { ...opciones, ...extra });
    ui.menu('¿Desde dónde empieza esta animación?', [
      ['Desde el principio', 'varita', () => sig({ punto: 'principio' })],
      ['Desde el punto más parecido a mi pose (para unir sin saltos)', 'varita', () => sig({ punto: 'mejor' })],
      ['Desde un segundo que elija…', 'varita', async () => {
        const t = await ui.pedirTexto('Empezar en el segundo (la animación dura ' + abierta.clips[i].duration.toFixed(1) + ' s)', '0');
        const seg = parseFloat(String(t || '').replace(',', '.'));
        if (Number.isFinite(seg) && seg >= 0) sig({ punto: 'segundo', inicioSeg: Math.min(seg, Math.max(0, abierta.clips[i].duration - 0.5)) });
      }],
    ]);
    return 0;
  }
  const carga = $('#tCargando'), texto = $('#tCargando span');
  carga.hidden = false; texto.textContent = 'Pasando la animación al personaje…';
  try {
    await new Promise((r) => setTimeout(r, 30));
    const prev = f > 0 && opciones.mezcla !== false ? posePrevia(f - 1) : null; // lo que había justo antes, para mezclarlo con la entrada
    let inicio = opciones.punto === 'segundo' ? opciones.inicioSeg : 0, nota = '';
    if (opciones.punto === 'mejor') {
      const todo = aj.animacionAPuntos(abierta, i, { fps: P.fps, maxF: 900, inicio: 0 });
      const r = mejorPuntoDeAnimacion(todo, Math.max(0, f - 1));
      if (r) { inicio = r.k / P.fps; nota = r.k ? ` empezando en el segundo ${inicio.toFixed(1)} (la pose más parecida a la tuya: ${r.puntaje.toFixed(0)}° de diferencia, desde el principio habría sido ${r.puntajeInicio.toFixed(0)}°)` : ' (el principio ya era el punto más parecido)'; }
    } else if (inicio) nota = ` empezando en el segundo ${inicio.toFixed(1)}`;
    const datos = aj.animacionAPuntos(abierta, i, { fps: P.fps, maxF: MAX_FOT - f, inicio });
    ultimaCaptura = datos;
    const n = aplicarCaptura(datos, opciones.modo || MODOS_CAPTURA.sitio);
    if (prev) mezclarEntrada(prev, f, Math.min(6, n - 1));
    aplicarPose(f); programarGuardado();
    if (opciones.clip !== 'mejor') avisar(`Animación «${abierta.clips[i].name || archivo.name}»${nota} puesta en el personaje: ${n} fotogramas desde el ${f + 1}${datos.recortado ? ' (se recortó al máximo de la línea de tiempo)' : ''}. Revísala y retoca lo que haga falta.`, 7000);
    emitir('animacion3d:importada');
    return n;
  } catch (e) { console.error(e); avisar(`No se pudo importar ${archivo.name}: ` + (e?.message || e), 6000); return 0; }
  finally { carga.hidden = true; texto.textContent = 'Cargando modelo…'; }
}
async function capturarDeVideo(archivo, modo, sinRecorte = false) {
  capaAct = null; // estas acciones trabajan sobre la animación base
  cerrarHoja(); pararReproduccion(); pararClip();
  const maxF = MAX_FOT - f;
  if (maxF < 4) { avisar('Ve a un fotograma anterior: no queda sitio en la línea de tiempo (máximo ' + MAX_FOT + ').', 4000); return; }
  const carga = $('#tCargando'), texto = $('#tCargando span');
  carga.hidden = false; cancelarCaptura = false;
  const btn = document.createElement('button');
  btn.className = 'boton'; btn.textContent = 'Cancelar'; btn.style.pointerEvents = 'auto';
  btn.addEventListener('click', () => { cancelarCaptura = true; });
  carga.appendChild(btn);
  try {
    const cap = await import('./captura.js');
    const opc = (pre) => ({ cara: nombresFormas().length > 0, fps: P.fps, maxSeg: Math.min(20, maxF / P.fps) + (Array.isArray(archivo) ? 4 : 0), progreso: (v, t) => { texto.textContent = pre + t; }, cancelado: () => cancelarCaptura });
    let datos, voz = false;
    if (Array.isArray(archivo)) { // dos cámaras
      const d1 = await cap.analizarVideo(archivo[0], opc('Vídeo 1 de 2 · '));
      const d2 = await cap.analizarVideo(archivo[1], opc('Vídeo 2 de 2 · '));
      if (window.__depurarPies) window.__datos2 = [d1, d2];
      datos = cap.combinarCamaras(d1, d2, P.fps);
      const dc = datos.dosCamaras;
      if (dc.parecido < 0.3) throw new Error('No pude sincronizar los dos vídeos: ¿son del mismo movimiento grabado a la vez?');
      if (dc.angulo < 20) avisar(`Las dos cámaras están casi en el mismo sitio (${dc.angulo}°): así no mejora. Pon una de frente y otra de lado.`, 6000);
      datos.cuadros = datos.cuadros.slice(0, Math.max(2, Math.min(datos.cuadros.length, maxF)));
    } else {
      // elegir el tramo del vídeo (con vista previa) antes de analizar
      let tramo = { inicio: 0, fin: Infinity };
      if (!sinRecorte) {
        carga.hidden = true;
        tramo = await (await import('./recorte.js')).elegirTramo(archivo, Math.min(60, maxF / P.fps));
        if (!tramo) return; // cancelado
        carga.hidden = false;
      }
      // con varias personas en el vídeo, elegir a quién copiar (hasta 3)
      let personas = null;
      texto.textContent = 'Buscando personas en el vídeo…';
      const ps = await cap.personasEn(archivo, tramo.inicio || 0, tramo.fin ?? Infinity);
      if (ps.personas.length > 1) {
        carga.hidden = true;
        const gamaBaja = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
        personas = await (await import('./recorte.js')).elegirPersonas({ ...ps, max: 3, gamaBaja });
        if (!personas) return;
        carga.hidden = false;
      }
      else if (ps.personas.length === 1) personas = [ps.personas[0].centro]; // una sola candidata firme: se sigue a esa y no a una pared
      voz = !!tramo.voz;
      const seg = Math.min(tramo.fin ?? Infinity, 1e9) - (tramo.inicio || 0);
      const ops = { ...opc(''), ...tramo, maxSeg: Math.min(60, maxF / P.fps), personas, persona: personas?.length === 1 ? personas[0] : null };
      if (isFinite(seg) && seg <= 12.5 && !(personas?.length > 1)) datos = await cap.analizarVideo(archivo, ops); // corto y una persona: de una vez
      else {
        try { datos = await cap.analizarPorTramos(archivo, ops); }
        catch (e) {
          if (e?.message === 'cancelado' && e.tramosHechos) { avisar(`Parado en la parte ${e.tramosHechos} de ${e.tramosTotal}. Lo hecho está guardado: vuelve a elegir el mismo vídeo con el mismo tramo y sigue desde ahí.`, 7000); return; }
          throw e;
        }
      }
    }
    ultimaCaptura = datos;
    capturasExtra = datos.extras || [];
    if (datos.detectados < Math.max(2, datos.cuadros.length * 0.3)) throw new Error('No encontré a una persona en la mayor parte del vídeo. Graba de cuerpo entero, con buena luz y sin otras personas.');
    texto.textContent = 'Pasando el movimiento al modelo…';
    await new Promise((r) => setTimeout(r, 30));
    const n = aplicarCaptura(datos, modo);
    const nCara = aplicarCaraCaptura(datos, modo);
    const nHabla = voz ? await vozEnBoca(archivo, f, n).catch(() => 0) : 0; // solo si se pidió: con música inventa bocas
    if (!nCara || !P.gestos?.entrecerrar?.length) parpadeosEn(f, n);
    if (nHabla || !nCara) { aplicarPose(f); programarGuardado(); }
    const dc = datos.dosCamaras;
    const dud = (datos.dudosos || []).filter((r) => r.motivo !== 'sin detección');
    if (dud.length) { // se avisa y se guardan los tramos para que se vean en la línea de tiempo (marcas amarillas)
      tramosDudososCap = dud.map((r) => ({ desde: f + r.desde, hasta: f + r.hasta, motivo: r.motivo })); pintarLinea();
      setTimeout(() => avisar(`Ojo: ${dud.length} tramo(s) poco fiable(s), ${dud.slice(0, 3).map((r) => `${(r.desde / P.fps).toFixed(1)}–${(r.hasta / P.fps).toFixed(1)} s (${r.motivo})`).join(', ')}${dud.length > 3 ? '…' : ''}. El detector no distingue bien ahí: revisa esas poses a mano.`, 9000), 6500);
    } else tramosDudososCap = [];
    avisar(`Movimiento copiado${dc ? ` con 2 cámaras (desfase ${dc.desfase} fotog., ${dc.angulo}° entre cámaras)` : ''}${nCara ? ' (con la cara: ' + nCara + ' gestos)' : ''}${nHabla ? ' · boca con tu voz' : ''}${capturasExtra.length ? ` · también analicé a ${capturasExtra.length} persona(s) más: ⋮ → «Movimiento desde un vídeo» → «Usar a la persona 2»` : ''}: ${n} fotogramas desde el ${f + 1}${datos.recortado ? ' (vídeo recortado al máximo)' : ''}. Revísalo y retoca las poses que fallen.`, 6000);
    emitir('captura3d');
  } catch (e) {
    if (e?.message !== 'cancelado') { console.error(e); avisar('No se pudo copiar el movimiento: ' + (e?.message || e), 6000); }
  } finally { btn.remove(); carga.hidden = true; texto.textContent = 'Cargando modelo…'; }
}
// suaviza los puntos en el tiempo (media ponderada por la visibilidad) y rellena los huecos sin detección
function suavizarCaptura(cuadros, radio, par = PAR_BASE) {
  const n = cuadros.length, prim = cuadros.findIndex(Boolean);
  const ref = cuadros.map((c, i) => c || cuadros.slice(0, i).reverse().find(Boolean) || cuadros[prim]);
  return ref.map((_, i) => {
    const mundo = [], img = [];
    for (let j = 0; j < 33; j++) {
      let x = 0, y = 0, z = 0, ix = 0, iy = 0, w = 0, v = 0;
      for (let k = Math.max(0, i - radio); k <= Math.min(n - 1, i + radio); k++) {
        const c = ref[k], p = c.mundo[j], peso = (radio + 1 - Math.abs(k - i)) * (par.pesoVis0 + p.v);
        x += p.x * peso; y += p.y * peso; z += p.z * peso; ix += c.img[j].x * peso; iy += c.img[j].y * peso; w += peso;
        if (k === i) v = p.v;
      }
      // ejes de three: y hacia arriba y z hacia la cámara
      mundo.push({ p: new THREE.Vector3(x / w, -y / w, -z / w), v });
      img.push({ x: ix / w, y: iy / w });
    }
    // manos (21 puntos, en metros alrededor de la mano): media de los fotogramas cercanos en los que se vieron
    const manos = {};
    for (const L of ['manoI', 'manoD']) {
      const lista = [];
      for (let k = Math.max(0, i - radio); k <= Math.min(n - 1, i + radio); k++) if (cuadros[k]?.[L]) lista.push([cuadros[k][L], radio + 1 - Math.abs(k - i)]);
      if (!lista.length) { manos[L] = null; continue; }
      const w = lista.reduce((s, [, p]) => s + p, 0);
      manos[L] = Array.from({ length: 21 }, (_, j) => {
        // con 3 fotogramas o más se usa la mediana: un fotograma suelto que el detector tuerce (±55°) no pasa
        // al personaje (la media lo repartía entre los vecinos como un tirón). Sin retraso en giros sostenidos.
        if (lista.length >= 3) {
          const med = (e) => { const v = lista.map(([m]) => m[j][e]).sort((q, r) => q - r); return v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
          return new THREE.Vector3(med('x'), -med('y'), -med('z'));
        }
        let x = 0, y = 0, z = 0;
        for (const [m, p] of lista) { x += m[j].x * p; y += m[j].y * p; z += m[j].z * p; }
        return new THREE.Vector3(x / w, -y / w, -z / w);
      });
    }
    return { mundo, img, ...manos };
  });
}
// dedos de una mano: { pulgar: [h1, h2, h3], indice: [...], ... } buscando por nombre entre sus descendientes
const DEDOS = [['pulgar', /thumb|pulgar/i, [1, 2, 3, 4]], ['indice', /index|indice|índice/i, [5, 6, 7, 8]], ['medio', /middle|medio|corazon/i, [9, 10, 11, 12]],
  ['anular', /ring|anular/i, [13, 14, 15, 16]], ['menique', /pinky|little|menique|meñique/i, [17, 18, 19, 20]]];
function dedosDe(mano) {
  const r = {};
  if (!mano) return r;
  const prof = (o) => { let d = 0; while (o && o !== mano.obj) { d++; o = o.parent; } return d; };
  const desc = [];
  mano.obj.traverse((o) => { if (o !== mano.obj && porObjeto.has(o)) desc.push(porObjeto.get(o)); });
  for (const [id, re] of DEDOS) {
    const c = desc.filter((h) => re.test(h.nombre) && !/end|_end|nub|tip|punta/i.test(h.nombre)).sort((a, b) => prof(a.obj) - prof(b.obj)).slice(0, 3);
    if (c.length) r[id] = c;
  }
  return r;
}
// Cara: los 52 gestos del detector (nombres de ARKit) pasan a las formas del modelo. Si el modelo trae formas
// con esos nombres (avatares VRM, Ready Player Me…) van una a una; las 8 que crea la app se calculan con varios.
const CARA_APP = {
  bocaAbierta: (g) => g.jawOpen,
  sonrisa: (g) => (g.mouthSmileLeft + g.mouthSmileRight) / 2,
  bocaTriste: (g) => (g.mouthFrownLeft + g.mouthFrownRight) / 2,
  // «O» abierta: embudo, o labios fruncidos con la boca algo abierta. Fruncir con la boca cerrada no cuenta:
  // los labios pequeños de los personajes de dibujo engañan al detector (daba «O» con la boca cerrada)
  labiosO: (g) => Math.max(0, Math.max(g.mouthFunnel, g.mouthPucker * Math.min(1, g.jawOpen * 6)) - (g.mouthSmileLeft + g.mouthSmileRight) / 2),
  cejasArriba: (g) => Math.max(g.browInnerUp * 0.6, (g.browOuterUpLeft + g.browOuterUpRight) / 2),
  cejasEnojo: (g) => (g.browDownLeft + g.browDownRight) / 2,
  cejasTristes: (g) => Math.max(0, g.browInnerUp - (g.browOuterUpLeft + g.browOuterUpRight) / 2),
  // con ojos por separado (VRM: blink_l / blink_r) el párpado doble solo cierra si cierran los dos; si no, el promedio
  entrecerrar: (g) => Math.max(caraPorOjo ? Math.min(g.eyeBlinkLeft, g.eyeBlinkRight) : (g.eyeBlinkLeft + g.eyeBlinkRight) / 2, (g.eyeSquintLeft + g.eyeSquintRight) / 4),
  cerrarOjoI: (g) => g.eyeBlinkLeft,
  cerrarOjoD: (g) => g.eyeBlinkRight,
};
// Modelos con solo formas de emoción (p. ej. el Robot: Angry, Sad, Surprised) y ninguna de boca, ojos ni ARKit:
// cada emoción se alimenta de los gestos de la cara que más se le parecen. No se usa si el modelo ya trae formas propias.
const ALIAS_EMOCION = {
  angry: (g) => CARA_APP.cejasEnojo(g),
  sad: (g) => Math.max(CARA_APP.bocaTriste(g), CARA_APP.cejasTristes(g) * (1 - Math.min(1, g.jawOpen * 3))), // cejas internas arriba con la boca abierta es sorpresa, no tristeza
  surprised: (g) => Math.max(CARA_APP.cejasArriba(g), g.jawOpen * 0.9),
};
const fuentesEmocion = (nombres, sin) => nombres.filter((n) => ALIAS_EMOCION[sin(n)]).map((n) => [n, ALIAS_EMOCION[sin(n)]]);
let caraPorOjo = false;
function aplicarCaraCaptura(datos, modo) {
  const nombres = nombresFormas();
  caraPorOjo = nombres.includes('cerrarOjoI');
  const conCara = datos.cuadros.filter((c) => c?.cara).length;
  if (!nombres.length || conCara < Math.max(3, datos.cuadros.length * 0.2)) return 0;
  // en espejo, lo izquierdo del vídeo es lo derecho del modelo
  const gestos = datos.cuadros.map((c) => {
    if (!c?.cara) return null;
    if (!modo.espejo) return c.cara;
    const g = {};
    for (const [k, v] of Object.entries(c.cara)) g[k.replace(/Left$/, '#').replace(/Right$/, 'Left').replace(/#$/, 'Right')] = v;
    return g;
  });
  const sin = (n) => n.toLowerCase().replace(/^.*[._:]/, '').replace(/[^a-z]/g, '');
  const arkit = Object.keys(gestos.find(Boolean));
  const porNombre = new Map(arkit.map((k) => [sin(k), k]));
  const fuentes = [];
  for (const n of nombres) {
    if (CARA_APP[n]) fuentes.push([n, CARA_APP[n]]);
    else if (porNombre.has(sin(n))) { const k = porNombre.get(sin(n)); fuentes.push([n, (g) => g[k]]); }
  }
  if (!fuentes.length) fuentes.push(...fuentesEmocion(nombres, sin));
  if (!fuentes.length) return 0;
  const pct = (a, q) => { const x = a.filter((v) => v != null).sort((p, r) => p - r); return x.length ? x[Math.min(x.length - 1, Math.floor(x.length * q))] : 0; };
  for (const [n, fn] of fuentes) {
    // valor por fotograma; sin cara (de espaldas, tapada) se mantiene el último
    let ultimo = 0;
    const raw = gestos.map((g) => { if (g) { const v = fn(g); if (Number.isFinite(v)) ultimo = v; } return ultimo; });
    // suavizado ligero (un parpadeo dura 3-4 fotogramas: no se puede suavizar mucho)
    const s = raw.map((_, i) => { let t = 0, w = 0; for (let j = Math.max(0, i - 1); j <= Math.min(raw.length - 1, i + 1); j++) { const p = j === i ? 2 : 1; t += raw[j] * p; w += p; } return t / w; });
    // cada cara tiene su «reposo»: lo habitual pasa a 0 y lo más marcado a 1 (sin exagerar si casi no se mueve)
    // (con un rango mínimo de 0,35: si apenas se mueve, el ruido no debe llegar al máximo; antes 0,5 y la cara se veía muy apagada)
    const base = pct(s, 0.15), alto = Math.max(pct(s, 0.97), base + 0.35);
    s.forEach((v, k) => ponerGesto(n, f + k, Math.max(0, Math.min(1, (v - base) / (alto - base))), 'lineal'));
  }
  aplicarPose(f); programarGuardado();
  return fuentes.length;
}

// Pies: en el vídeo se ve cuándo cada pie está apoyado (cerca del suelo y quieto). En esos fotogramas el pie
// se clava en el suelo, plano y sin deslizar, y la pierna se recoloca con IK (cadera → rodilla → tobillo);
// si no llega, baja la cadera. Las entradas y salidas del apoyo se mezclan en unos fotogramas.
function fijarPies(cs, modo, t0, { lado, cadera, eje, girarHacia, W, porRol }) {
  const n = cs.length, LADOS = ['I', 'D'];
  const pieY = (c, L) => Math.max(c.img[PM[lado('talon' + L)]].y, c.img[PM[lado('punta' + L)]].y);
  const pieX = (c, L) => (c.img[PM[lado('talon' + L)]].x + c.img[PM[lado('punta' + L)]].x) / 2;
  const cadY = (c) => (c.img[PM.caderaI].y + c.img[PM.caderaD].y) / 2;
  const pct = (a, q) => { const x = [...a].sort((p, r) => p - r); return x[Math.min(x.length - 1, Math.floor(x.length * q))]; };
  const pierna = pct(cs.map((c) => Math.max(pieY(c, 'I'), pieY(c, 'D')) - cadY(c)), 0.5) || 0.4;
  const peso = {};
  for (const L of LADOS) {
    // suelo propio de cada pie: lo más bajo que estuvo en los alrededores (±1,5 s). Con un pie detrás del otro,
    // en la imagen el de atrás se ve más arriba aunque esté apoyado
    const ys = cs.map((c) => pieY(c, L)), R = Math.round(P.fps * 1.5);
    const suelo = ys.map((_, k) => pct(ys.slice(Math.max(0, k - R), Math.min(n, k + R + 1)), 0.9));
    let apoyado = false;
    const a = cs.map((c, k) => {
      const alto = (suelo[k] - pieY(c, L)) / pierna;
      const p = cs[Math.max(0, k - 1)], s = cs[Math.min(n - 1, k + 1)];
      const vel = Math.hypot(pieY(s, L) - pieY(p, L), pieX(s, L) - pieX(p, L)) / 2 / pierna;
      apoyado = apoyado ? alto < 0.13 && vel < 0.05 : alto < 0.08 && vel < 0.032; // con histéresis (a 12 fps el detector tiembla ~0,02 de pierna por fotograma: con umbrales más justos casi nunca se detectaba apoyo en baile real)
      return apoyado ? 1 : 0;
    });
    // fuera apoyos o huecos de 1-2 fotogramas (parpadeos de la detección)
    for (const v of [1, 0]) for (let k = 0; k < n;) { let j = k; while (j < n && a[j] === a[k]) j++; if (a[k] === v && j - k <= 2 && k > 0 && j < n) for (let i = k; i < j; i++) a[i] = 1 - v; k = j; }
    peso[L] = a.map((_, k) => { let t = 0, w = 0; for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) { const p = 3 - Math.abs(j - k); t += a[j] * p; w += p; } return t / w; });
  }
  const piernas = {};
  reposo();
  for (const L of LADOS) {
    const m = porRol('muslo' + L), r = porRol('pierna' + L), p = porRol('pie' + L);
    if (!m || !r || !p) continue;
    piernas[L] = { m, r, p, yTobillo: W(p.obj).y, l1: W(r.obj).distanceTo(W(m.obj)), l2: W(p.obj).distanceTo(W(r.obj)) };
  }
  if (!Object.keys(piernas).length) return;
  // dónde queda cada pie en cada apoyo: donde está cuando ya pisa del todo (al principio del apoyo aún viene
  // bajando y moviéndose; fijarlo ahí lo hacía resbalar unos centímetros)
  const tobillo = {};
  for (const L of Object.keys(piernas)) tobillo[L] = [];
  for (let k = 0; k < n; k++) { aplicarPose(t0 + k); for (const [L, pg] of Object.entries(piernas)) tobillo[L].push(W(pg.p.obj)); }
  for (const [L, pg] of Object.entries(piernas)) {
    pg.sitio = new Array(n).fill(null);
    for (let k = 0; k < n;) {
      if (peso[L][k] <= 0.05) { k++; continue; }
      let j = k; while (j < n && peso[L][j] > 0.05) j++;
      let lleno = k; for (let i = k; i < j; i++) if (peso[L][i] > peso[L][lleno] + 1e-6) lleno = i;
      for (let i = k; i < j; i++) if (peso[L][i] >= 0.95) { lleno = i; break; }
      const a = tobillo[L][lleno], fijo = new THREE.Vector3(a.x, pg.yTobillo, a.z);
      for (let i = k; i < j; i++) pg.sitio[i] = fijo;
      k = j;
    }
  }
  for (let k = 0; k < n; k++) {
    aplicarPose(t0 + k);
    const objetivo = {};
    for (const [L, pg] of Object.entries(piernas)) {
      const A = W(pg.p.obj), w = peso[L][k];
      const T = pg.sitio[k] ? A.clone().lerp(pg.sitio[k], w) : A.clone();
      T.y = Math.max(T.y, pg.yTobillo); // nunca por debajo del suelo
      objetivo[L] = T;
    }
    // si una pierna apoyada no llega al suelo, se baja la cadera lo justo
    let bajar = 0;
    for (const [L, pg] of Object.entries(piernas)) {
      const H = W(pg.m.obj), T = objetivo[L], alcance = (pg.l1 + pg.l2) * 0.995;
      const hz = Math.hypot(T.x - H.x, T.z - H.z);
      if (peso[L][k] > 0.05 && H.distanceTo(T) > alcance && hz < alcance) bajar = Math.max(bajar, (H.y - T.y) - Math.sqrt(alcance * alcance - hz * hz));
    }
    // la cadera no baja más del 6 % de la pierna por fotograma-apoyo: bajarla más doblaba las rodillas para llegar a un pie fijado en falso
    bajar = Math.min(bajar, 0.06 * (Object.values(piernas)[0].l1 + Object.values(piernas)[0].l2));
    if (bajar > 0) {
      const pos = W(cadera.obj); pos.y -= bajar;
      cadera.obj.position.copy(cadera.obj.parent.worldToLocal(pos)); cadera.obj.updateMatrixWorld(true);
    }
    for (const [L, pg] of Object.entries(piernas)) {
      const H = W(pg.m.obj), K = W(pg.r.obj), A = W(pg.p.obj), T = objetivo[L];
      if (A.distanceTo(T) > 1e-5) {
        const dHT = T.clone().sub(H), d = Math.min(Math.max(dHT.length(), Math.abs(pg.l1 - pg.l2) + 1e-4), pg.l1 + pg.l2 - 1e-4);
        dHT.normalize();
        let pol = K.clone().sub(H); pol.sub(dHT.clone().multiplyScalar(pol.dot(dHT)));
        if (pol.lengthSq() < 1e-10) pol = new THREE.Vector3(0, 0, 1).applyQuaternion(cadera.obj.getWorldQuaternion(new THREE.Quaternion())).sub(dHT.clone().multiplyScalar(dHT.z));
        pol.normalize();
        const a = (pg.l1 * pg.l1 - pg.l2 * pg.l2 + d * d) / (2 * d), alto = Math.sqrt(Math.max(0, pg.l1 * pg.l1 - a * a));
        girarHacia(pg.m, K, H.clone().addScaledVector(dHT, a).addScaledVector(pol, alto));
        girarHacia(pg.r, W(pg.p.obj), H.clone().addScaledVector(dHT, d));
      }
      // pie plano mientras está apoyado (conserva hacia dónde apunta)
      const w = peso[L][k];
      if (w > 0) {
        const qa = pg.p.obj.getWorldQuaternion(new THREE.Quaternion());
        const ahora = new THREE.Vector3(0, 0, 1).applyQuaternion(qa.clone().multiply(pg.p.restoMundo.clone().invert())).setY(0), antes = new THREE.Vector3(0, 0, 1);
        if (ahora.lengthSq() > 1e-8 && antes.lengthSq() > 1e-8) {
          const plano = new THREE.Quaternion().setFromUnitVectors(antes.normalize(), ahora.normalize()).multiply(pg.p.restoMundo);
          const fin = qa.clone().slerp(plano, w);
          pg.p.obj.quaternion.copy(pg.p.obj.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(fin));
          pg.p.obj.updateMatrixWorld(true);
        }
      }
      for (const h of [pg.m, pg.r, pg.p]) ponerClave(h, t0 + k, false, 'lineal');
    }
    ponerClave(cadera, t0 + k, true, 'lineal');
  }
  if (window.__depurarPies) window.__pies = peso;
}
// la medida del torso recorre toda la malla: se guarda por modelo (en directo se usa en cada fotograma)
const cortesGuardados = new WeakMap();
function aplicarCaptura(datos, modo, opciones = {}) {
  capaAct = null; // estas acciones trabajan sobre la animación base
  rigEnCaptura = true; // v2: el Foot IK no corre dentro de aplicarPose durante la captura (ver abajo)
  const par = parametros();
  const radio = Math.max(1, Math.round(P.fps / 16 * par.radioK));
  const lat = par.antiLatigazo ? antiLatigazo(datos.cuadros, P.fps) : null; // 1–8 fotogramas con un hueso torcido que vuelve: se sustituyen
  if (lat) datos.latigazos = lat.corregidos;
  datos.dudosos = tramosDudosos(datos.cuadros, P.fps); // en fotogramas del vídeo analizado
  const cs = suavizarCaptura(lat ? lat.cuadros : datos.cuadros, radio, par);
  // La cámara casi nunca está a la altura justa: si mira desde arriba, todo el cuerpo sale inclinado.
  // Se mide con las piernas rectas (de la cadera al tobillo es casi vertical), no con la espalda: así no se
  // confunde «la cámara está inclinada» con «la persona se inclina» (correr, bailar agachada…)
  const incl = [];
  // con el tronco doblado (agacharse, reverencia) el detector inventa piernas inclinadas: solo cuentan los
  // fotogramas con la persona de pie, es decir, con el tronco casi tan largo en la imagen como lo más largo del vídeo
  const largoTronco = (c) => Math.hypot(((c.img[PM.hombroI].x + c.img[PM.hombroD].x) - (c.img[PM.caderaI].x + c.img[PM.caderaD].x)) / 2 * datos.aspecto, ((c.img[PM.hombroI].y + c.img[PM.hombroD].y) - (c.img[PM.caderaI].y + c.img[PM.caderaD].y)) / 2);
  const largoPiernas = (c) => { // de la cadera al tobillo pasando por la rodilla, promedio de las dos piernas
    const d = (a, b) => Math.hypot((c.img[PM[a]].x - c.img[PM[b]].x) * datos.aspecto, c.img[PM[a]].y - c.img[PM[b]].y);
    return (d('caderaI', 'rodillaI') + d('rodillaI', 'tobilloI') + d('caderaD', 'rodillaD') + d('rodillaD', 'tobilloD')) / 2;
  };
  const razonBruta = cs.map((c) => largoTronco(c) / Math.max(1e-6, largoPiernas(c)));
  // mediana de 5 fotogramas: un salto suelto del detector no cuenta como flexión
  const razon = razonBruta.map((_, i) => { const w = razonBruta.slice(Math.max(0, i - 2), i + 3).sort((x, y) => x - y); return w[w.length >> 1]; });
  const razonRef = [...razon].sort((x, y) => x - y)[Math.floor(razon.length * par.flexPercentil)] || 1;
  const deTronco = (k) => Math.min(1, razon[k] / razonRef); // 1 = tronco entero a la vista; menos = doblado hacia la cámara
  for (const [k, c] of cs.entries()) { if (deTronco(k) < 0.85) continue; for (const L of ['I', 'D']) { // cada pierna que esté casi recta (menos de 20° en la rodilla)
    const a = c.mundo[PM['cadera' + L]].p, b = c.mundo[PM['rodilla' + L]].p, t = c.mundo[PM['tobillo' + L]].p;
    if (b.clone().sub(a).normalize().dot(t.clone().sub(b).normalize()) > Math.cos(20 * RAD)) { const d = a.clone().sub(t); incl.push(Math.atan2(d.z, d.y)); }
  } }
  incl.sort((a, b) => a - b);
  // sin suficientes piernas rectas no se sabe: mejor no corregir que corregir mal
  const inclinacion = window.__sinCorrCam || datos.exacto ? 0 : incl.length >= Math.max(8, cs.length * 0.2) ? Math.max(-0.6, Math.min(0.6, incl[incl.length >> 1])) : 0;
  if (window.__depurarPies) window.__razon = { razon: razon.map((x) => +x.toFixed(2)), ref: +razonRef.toFixed(2), n: incl.length };
  if (window.__depurarPies) window.__incl = { grados: +(inclinacion * 180 / Math.PI).toFixed(1) };
  // se endereza todo (cuerpo y manos), como si la cámara hubiera estado recta
  const corrCamara = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -inclinacion);
  for (const c of cs) {
    for (const m of c.mundo) m.p.applyQuaternion(corrCamara);
    for (const L of ['manoI', 'manoD']) if (c[L]) c[L] = c[L].map((p) => p.clone().applyQuaternion(corrCamara));
  }
  const lado = (r) => (modo.espejo ? r.replace(/I$/, '#').replace(/D$/, 'I').replace(/#$/, 'D') : r);
  const pt = (c, nom) => {
    const q = c.mundo[PM[lado(nom)]];
    return modo.espejo ? { p: new THREE.Vector3(-q.p.x, q.p.y, q.p.z), v: q.v } : q;
  };
  const P3 = (c, nom) => pt(c, nom).p.clone();
  const medio = (c, a, b) => P3(c, a).clone().add(P3(c, b)).multiplyScalar(0.5);
  // de qué punto a qué punto va cada hueso
  const SEG = {
    brazoI: ['hombroI', 'codoI'], antebrazoI: ['codoI', 'munecaI'], manoI: ['munecaI', ['indI', 'menI']],
    brazoD: ['hombroD', 'codoD'], antebrazoD: ['codoD', 'munecaD'], manoD: ['munecaD', ['indD', 'menD']],
    musloI: ['caderaI', 'rodillaI'], piernaI: ['rodillaI', 'tobilloI'], pieI: ['talonI', 'puntaI'],
    musloD: ['caderaD', 'rodillaD'], piernaD: ['rodillaD', 'tobilloD'], pieD: ['talonD', 'puntaD'],
  };
  const punto = (c, x) => (Array.isArray(x) ? medio(c, x[0], x[1]) : P3(c, x));
  const vis = (c, x) => (Array.isArray(x) ? Math.min(pt(c, x[0]).v, pt(c, x[1]).v) : pt(c, x).v);
  const esPierna = (r) => /^(muslo|pierna|pie)/.test(r);
  // El detector ve bien lo que se mueve de lado o arriba-abajo, pero calcula mal la profundidad (hacia la cámara).
  // En la imagen sí se nota: un hueso que apunta a la cámara se ve corto. Con lo que se acorta respecto a su
  // largo normal en el vídeo se recupera cuánto va hacia delante o atrás. Hacia dónde: lo que diga el detector,
  // o lo más habitual (el muslo hacia delante, la pierna hacia atrás).
  const HACIA = { muslo: 1, pierna: -1, brazo: 1, antebrazo: 1 };
  const largoImg = (c, a, b) => {
    const pa = Array.isArray(a) ? a : [a], pb = Array.isArray(b) ? b : [b];
    const m = (lista, eje) => lista.reduce((s, n) => s + c.img[PM[lado(n)]][eje], 0) / lista.length;
    return Math.hypot((m(pb, 'x') - m(pa, 'x')) * datos.aspecto, m(pb, 'y') - m(pa, 'y'));
  };
  const largo = {};
  for (const [r, [a, b]] of Object.entries(SEG)) {
    const ls = cs.map((c) => largoImg(c, a, b)).sort((x, y) => x - y);
    largo[r] = ls[Math.floor(ls.length * 0.9)];
  }
  const conProfundidad = (r, d, c) => {
    // con dos cámaras la profundidad ya viene bien de la otra cámara
    if (datos.dosCamaras || datos.exacto || !/^(muslo|pierna|brazo|antebrazo)/.test(r) || !largo[r]) return d.normalize();
    const [a, b] = SEG[r];
    const visto = Math.min(1, largoImg(c, a, b) / largo[r]);
    const xy = Math.hypot(d.x, d.y), n = d.length();
    // piernas: el largo de referencia (p90 de la imagen) se queda corto en vídeos con rodillas dobladas y entonces inventaba ~27° de
    // flexión (hip-hop real: detector 35–40° → personaje 65°; con 0,65 baja a ~51°, y en el banco con verdad el error de rodilla pasa de 16,9/15,7° a 15,0/15,5°); solo se rellena profundidad cuando el segmento se ve claramente acortado
    if (visto > (/^(muslo|pierna)/.test(r) ? par.profUmbralPierna : par.profUmbral) || xy < 1e-6) return d.normalize();
    const signo = Math.abs(d.z) > 0.25 * n ? Math.sign(d.z) : HACIA[r.replace(/[DI]$/, '')] || 1;
    return d.set(d.x / xy * visto, d.y / xy * visto, signo * Math.sqrt(1 - visto * visto) * par.profGain).normalize();
  };
  // base (ejes x = izquierda del personaje, y = arriba, z = hacia delante) a partir de una línea lateral y una dirección «arriba»
  const base = (izq, arriba) => {
    const x = izq.clone().normalize(), z = new THREE.Vector3().crossVectors(x, arriba).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  const hijoDe = (h) => {
    const hijos = h.obj.children.filter((o) => porObjeto.has(o));
    return (h.rol.startsWith('mano') && hijos.find((o) => /middle|medio/i.test(o.name))) || hijos[0] || null;
  };
  const porRol = (r) => huesos.find((h) => h.rol === r);
  const dedos = { I: dedosDe(porRol('manoI')), D: dedosDe(porRol('manoD')) };
  const infoDedo = new Map(); // hueso → [lado, índices de los dos puntos de la mano]
  for (const L of ['I', 'D']) for (const [id, , idx] of DEDOS) (dedos[L][id] || []).forEach((h, j) => infoDedo.set(h, [L, idx[j], idx[j + 1]]));
  // un hueso con el mismo rol que su padre (mangas o piernas secundarias de un VRM) sigue a su padre y
  // se deja libre para la física; la columna y el pecho sí pueden tener varios
  const repetido = (h) => !/^(columna|pecho)$/.test(h.rol) && porObjeto.get(h.obj.parent)?.rol === h.rol;
  const usados = huesos.filter((h) => (h.rol && !repetido(h) && (modo.piernas || !esPierna(h.rol))) || infoDedo.has(h));
  const cadera = huesos.find((h) => h.rol === 'cadera');
  const pecho = huesos.find((h) => h.rol === 'pecho');
  // altura de la cadera sobre los tobillos: en el modelo (reposo) y en la persona
  reposo(); raiz.updateMatrixWorld(true);
  const W = (o) => o.getWorldPosition(new THREE.Vector3());
  // hacia dónde apunta cada hueso, en su propio espacio (hacia su hijo; el último de un dedo, como su tramo anterior)
  const eje = new Map();
  for (const h of usados) {
    const hijo = hijoDe(h);
    let d = null;
    if (hijo && hijo.position.lengthSq() > 1e-12) d = W(hijo).sub(W(h.obj));
    else if (porObjeto.has(h.obj.parent)) d = W(h.obj).sub(W(h.obj.parent));
    if (d && d.lengthSq() > 1e-12) eje.set(h, d.applyQuaternion(h.restoMundo.clone().invert()).normalize());
  }
  // orientación de cada mano en reposo: hacia los nudillos y de meñique a índice (para girar la muñeca)
  const marco = (a, b) => {
    const x = a.clone().normalize(), y = b.clone().sub(x.clone().multiplyScalar(b.dot(x))).normalize(), z = new THREE.Vector3().crossVectors(x, y);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  const marcoMano = {};
  for (const L of ['I', 'D']) {
    const m = porRol('mano' + L), dd = dedos[L];
    if (!m || !dd.indice || !dd.menique) continue;
    const nud = dd.medio ? W(dd.medio[0].obj) : W(dd.indice[0].obj).add(W(dd.menique[0].obj)).multiplyScalar(0.5);
    marcoMano[L] = marco(nud.sub(W(m.obj)), W(dd.indice[0].obj).sub(W(dd.menique[0].obj))).invert();
  }
  // volumen del torso (columna y pecho) para que brazos y manos no lo atraviesen: cortes elípticos medidos en la malla
  const cortes = cortesGuardados.get(raiz) || [];
  // coordenadas de un punto respecto a un hueso, en ejes que en reposo son los del mundo (y = arriba, x = lado, z = delante)
  const qTmp = new THREE.Quaternion();
  const aCuerpo = (h, p) => p.clone().sub(W(h.obj)).applyQuaternion(h.obj.getWorldQuaternion(qTmp).invert()).applyQuaternion(h.restoMundo);
  const deCuerpo = (h, q) => q.clone().applyQuaternion(h.restoMundo.clone().invert()).applyQuaternion(h.obj.getWorldQuaternion(qTmp)).add(W(h.obj));
  if (!cortesGuardados.has(raiz)) {
    const columnas = huesos.filter((h) => /^(columna|pecho)$/.test(h.rol));
    const brazos = ['brazoI', 'brazoD'].map(porRol).filter(Boolean);
    if (columnas.length && brazos.length === 2) {
      const yC = W(cadera.obj).y, yH = (W(brazos[0].obj).y + W(brazos[1].obj).y) / 2, cx0 = W(cadera.obj).x;
      const mitadHombros = Math.abs(W(brazos[0].obj).x - W(brazos[1].obj).x) / 2;
      const ya = yC + (yH - yC) * 0.1, yb = yH - (yH - yC) * 0.08;
      const pts = [], v = new THREE.Vector3();
      raiz.traverse((o) => {
        if (!o.isMesh || grupoAyudas.children.includes(o)) return;
        const g = o.geometry, n = g.attributes.position.count, paso = Math.max(1, Math.floor(n / 60000));
        const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        const esTronco = o.isSkinnedMesh && si ? o.skeleton.bones.map((b) => /^(columna|pecho|cadera|cuello)$/.test(porObjeto.get(b)?.rol || '')) : null;
        for (let i = 0; i < n; i += paso) {
          if (esTronco) { // solo lo que se mueve sobre todo con el tronco (fuera brazos, pelo y cabeza)
            let w = 0; for (let j = 0; j < 4; j++) if (esTronco[si.getComponent(i, j)]) w += sw.getComponent(i, j);
            if (w < 0.7) continue;
          }
          if (o.isSkinnedMesh) o.getVertexPosition(i, v); else v.fromBufferAttribute(g.attributes.position, i);
          o.localToWorld(v);
          if (v.y >= ya && v.y <= yb) pts.push(v.clone());
        }
      });
      const N = 8, bin = tamModelo * 0.01;
      const pct = (arr, q) => { const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; };
      for (let t = 0; t < N; t++) {
        const y0 = ya + (yb - ya) * t / N, y1 = ya + (yb - ya) * (t + 1) / N;
        const sel = pts.filter((p) => p.y >= y0 && p.y < y1);
        if (sel.length < 30) continue;
        const ym = (y0 + y1) / 2;
        const h = columnas.reduce((a, b) => (Math.abs(W(b.obj).y - ym) < Math.abs(W(a.obj).y - ym) ? b : a));
        const o = W(h.obj);
        // solo la mitad delantera: por detrás el pelo largo cuelga pegado a la espalda y parece torso
        const delante = sel.filter((p) => p.z > o.z);
        if (delante.length < 15) continue;
        // ancho del torso: desde el centro hasta el primer hueco sin vértices (lo que hay después son los brazos)
        const ocup = new Set(delante.map((p) => Math.floor(Math.abs(p.x - cx0) / bin)));
        let k = 0; while (k < 200 && (ocup.has(k) || ocup.has(k + 1))) k++;
        const ancho = Math.min((k + 0.5) * bin, mitadHombros * 0.8); // en las axilas brazo y pecho se tocan: tope
        const dentro = delante.filter((p) => Math.abs(p.x - cx0) < ancho);
        if (dentro.length < 10) continue;
        const zf = pct(dentro.map((p) => p.z), 0.97), zb = o.z - 0.45 * (zf - o.z);
        cortes.push({ h, y0: y0 - o.y, y1: y1 - o.y, cx: cx0 - o.x, cz: (zf + zb) / 2 - o.z, rx: ancho, rz: (zf - zb) / 2, s: 1 });
      }
    }
    cortesGuardados.set(raiz, cortes);
  }
  const grosor = tamModelo * 0.015; // radio aproximado de antebrazo y mano
  const empujar = (p) => { // devuelve el punto sacado del torso, o null si está fuera
    let mejor = null, max = 0;
    for (const c of cortes) {
      const q = aCuerpo(c.h, p);
      if (q.y < c.y0 || q.y > c.y1) continue;
      const m = grosor / c.s, ex = (q.x - c.cx) / (c.rx + m), ez = (q.z - c.cz) / (c.rz + m), e = ex * ex + ez * ez;
      if (e >= 1) continue;
      const k = 1 / Math.sqrt(Math.max(e, 1e-6));
      const fuera = deCuerpo(c.h, new THREE.Vector3(c.cx + (q.x - c.cx) * k, q.y, c.cz + (q.z - c.cz) * k));
      const d = fuera.distanceTo(p);
      if (d > max) { max = d; mejor = fuera; }
    }
    return mejor;
  };
  const girarHacia = (h, desde, hacia) => { // gira el hueso sobre su articulación para llevar «desde» hacia «hacia»
    const piv = W(h.obj), a = desde.clone().sub(piv), b = hacia.clone().sub(piv);
    if (a.lengthSq() < 1e-12 || b.lengthSq() < 1e-12) return;
    const R = new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
    const nuevoW = R.multiply(h.obj.getWorldQuaternion(new THREE.Quaternion()));
    h.obj.quaternion.copy(h.obj.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(nuevoW));
    h.obj.updateMatrixWorld(true);
  };
  const sinAtravesar = () => {
    if (!cortes.length) return;
    for (const L of ['I', 'D']) {
      const brazo = porRol('brazo' + L), ante = porRol('antebrazo' + L), mano = porRol('mano' + L);
      if (!brazo || !ante || !mano) continue;
      for (let it = 0; it < 3; it++) {
        let movido = false;
        const codo = W(ante.obj), e1 = empujar(codo);
        if (e1) { girarHacia(brazo, codo, e1); movido = true; }
        const c2 = W(ante.obj), mu = W(mano.obj), dd = dedos[L];
        const nud = dd.medio ? W(dd.medio[0].obj) : mu.clone().add(mu.clone().sub(c2).multiplyScalar(0.3));
        const puntos = [c2.clone().lerp(mu, 0.5), mu, nud];
        let peor = null, max = 0;
        for (const p of puntos) { const e = empujar(p); if (e && e.distanceTo(p) > max) { max = e.distanceTo(p); peor = [p, e]; } }
        if (peor) { girarHacia(ante, peor[0], peor[1]); movido = true; }
        if (!movido) break;
      }
    }
  };
  const pies = huesos.filter((h) => /^pie[ID]$/.test(h.rol));
  const yCadera = cadera.obj.getWorldPosition(new THREE.Vector3()).y;
  const altoModelo = pies.length ? yCadera - Math.min(...pies.map((h) => h.obj.getWorldPosition(new THREE.Vector3()).y)) : tamModelo * 0.5;
  const altoPersona = (c) => -Math.min(P3(c, 'tobilloI').y, P3(c, 'tobilloD').y);
  const altos = cs.map(altoPersona).sort((a, b) => a - b);
  const altoRef = altos[Math.floor(altos.length * 0.8)] || 0.9;
  const escala = altoModelo / altoRef;
  // suelo en la imagen (el pie más bajo cuando está de pie) para detectar saltos; cadera en la imagen para desplazarse
  const pieImg = (c) => Math.max(c.img[PM.tobilloI].y, c.img[PM.tobilloD].y);
  const caderaImg = (c) => ({ x: (c.img[PM.caderaI].x + c.img[PM.caderaD].x) / 2 * (modo.espejo ? -1 : 1), y: (c.img[PM.caderaI].y + c.img[PM.caderaD].y) / 2 });
  const suelos = cs.map(pieImg).sort((a, b) => a - b);
  const sueloImg = suelos[Math.floor(suelos.length * 0.7)];
  const x0 = caderaImg(cs[0]).x;
  const restoCadera = cadera.obj.getWorldPosition(new THREE.Vector3());
  // en directo el estado se conserva entre pasadas (brazos ocultos hace cuánto, última dirección buena)
  const vEst = opciones.estado || null;
  const ultimaDir = vEst ? (vEst.ultimaDir ||= new Map()) : new Map(), ultimaLocal = new Map(), perdida = new Map(), sospecha = new Map();
  const ocultos = vEst ? (vEst.ocultos ||= {}) : {};
  const esBrazoRol = (r) => /^(brazo|antebrazo)[ID]$/.test(r);
  // brazo que nadie ve (solo se ven los hombros hacia arriba): cuelga a los lados en vez de quedarse en T
  const dirReposo = (r) => { const sg = r.endsWith('I') ? 1 : -1; return r.startsWith('antebrazo') ? new THREE.Vector3(sg * 0.06, -1, 0.22).normalize() : new THREE.Vector3(sg * 0.12, -1, 0.04).normalize(); };
  const dentroImg = (c, x) => (Array.isArray(x) ? x : [x]).every((n) => { const q = c.img[PM[lado(n)]]; return q.x > -0.01 && q.x < 1.01 && q.y > -0.01 && q.y < 1.01; });
  // límites de articulación: el giro respecto al reposo se separa en torsión (alrededor del hueso) y flexión,
  // y cada parte se recorta a lo que permite un cuerpo real (más allá la piel del modelo se retuerce)
  // la torsión de la muñeca que da el detector es ruidosa (salta ±55° sin motivo): cuenta algo más de la mitad
  const LIMITES = { mano: [par.manoTorsion, 90, par.manoGanancia], dedo: [par.dedoTorsion, 100, 1] };
  const limitar = (h, [maxT, maxS, ganancia = 1]) => {
    const e = eje.get(h); if (!e) return;
    const d = h.resto.clone().invert().multiply(h.obj.quaternion);
    if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
    const pr = e.clone().multiplyScalar(d.x * e.x + d.y * e.y + d.z * e.z);
    const tw = new THREE.Quaternion(pr.x, pr.y, pr.z, d.w);
    if (tw.lengthSq() < 1e-12) tw.identity(); else tw.normalize();
    const sw = d.clone().multiply(tw.clone().invert());
    const recorta = (q, max) => { const a = 2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180 / Math.PI; return a > max ? new THREE.Quaternion().slerp(q, max / a) : q; };
    const twG = ganancia < 1 ? new THREE.Quaternion().slerp(tw, ganancia) : tw;
    h.obj.quaternion.copy(h.resto).multiply(recorta(sw, maxS)).multiply(recorta(twG, maxT));
  };
  const manoDe = (c, L) => { // puntos de la mano del lado L del personaje (en espejo, la otra y reflejada)
    const m = c['mano' + lado(L)];
    return m && modo.espejo ? m.map((p) => new THREE.Vector3(-p.x, p.y, p.z)) : m;
  };
  if (!opciones.vivo) apuntar();
  const qW = new THREE.Quaternion(), qP = new THREE.Quaternion(), qd = new THREE.Quaternion(), v = new THREE.Vector3();
  cs.forEach((c, k) => {
    for (const h of huesos) { h.obj.quaternion.copy(h.resto); h.obj.position.copy(h.restoPos); }
    raiz.updateMatrixWorld(true);
    const caderas = P3(c, 'caderaI').clone().sub(P3(c, 'caderaD'));
    const hombros = P3(c, 'hombroI').clone().sub(P3(c, 'hombroD'));
    const columna = medio(c, 'hombroI', 'hombroD').sub(medio(c, 'caderaI', 'caderaD'));
    { // doblarse hacia la cámara: el detector calcula mal la profundidad, pero en la imagen el tronco se ve más
      // corto (respecto a las piernas, así no cuenta si la persona se aleja o se acerca). Se recupera cuánto se dobla,
      // siempre hacia delante (hacia atrás solo se arquea un poco)
      const visto = Math.min(1, deTronco(k) / par.flexDead); // hasta un 15 % de diferencia es ruido del detector, no flexión
      const xy = Math.hypot(columna.x, columna.y), n = columna.length();
      if (visto < 0.999 && xy > 1e-6 && columna.z > -0.25 * n && !datos.exacto) {
        const tope = Math.max(visto, 0.05);
        columna.set(columna.x / xy * tope, columna.y / xy * tope, Math.sqrt(1 - tope * tope));
      }
    }
    { // echarse hacia atrás es raro y el detector lo exagera de tres cuartos: se reduce a la mitad (hacia delante, entero)
      const atras = Math.atan2(-columna.z, columna.y);
      if (atras > 0) columna.applyAxisAngle(new THREE.Vector3(1, 0, 0), atras * par.atrasFactor);
    }
    const centroOrejas = medio(c, 'orejaI', 'orejaD');
    for (const h of usados) {
      const padre = h.obj.parent;
      padre.getWorldQuaternion(qP);
      qW.copy(qP).multiply(h.resto);
      let nuevo = null;
      if (h.rol === 'cadera') {
        // la pelvis se inclina mucho menos que la espalda: solo el 40 % (el resto lo hacen columna y pecho)
        if (modo.piernas) nuevo = base(caderas, new THREE.Vector3(0, 1 - par.pelvisParte, 0).addScaledVector(columna.clone().normalize(), par.pelvisParte)).multiply(h.restoMundo);
        else nuevo = base(new THREE.Vector3(caderas.x, 0, caderas.z), new THREE.Vector3(0, 1, 0)).multiply(h.restoMundo);
      } else if (h === pecho) nuevo = base(hombros, columna).multiply(h.restoMundo);
      else if (h.rol === 'columna') nuevo = base(hombros.clone().normalize().add(caderas.clone().normalize()), columna).multiply(h.restoMundo);
      else if (h.rol === 'cabeza') {
        // de lado a lado de la cabeza: orejas y ojos, cada uno según lo visible (de tres cuartos una oreja se oculta)
        const vO = Math.min(pt(c, 'orejaI').v, pt(c, 'orejaD').v), vJ = Math.min(pt(c, 'ojoI').v, pt(c, 'ojoD').v);
        const pesoOjos = par.cabezaBase + vJ;
        const orejas = P3(c, 'orejaI').sub(P3(c, 'orejaD')).normalize().multiplyScalar(par.cabezaBase + vO)
          .add(P3(c, 'ojoI').sub(P3(c, 'ojoD')).normalize().multiplyScalar(pesoOjos));
        // «arriba» de la cara: de la boca a los ojos (está en el plano de la cara, así casi no depende del ángulo
        // de la cámara; con la nariz respecto a las orejas cambiaba ~25° entre de frente y de tres cuartos)
        const arriba = medio(c, 'ojoI', 'ojoD').sub(medio(c, 'bocaI', 'bocaD')).normalize();
        nuevo = base(orejas, arriba).multiply(h.restoMundo);
      } else if (h.rol.startsWith('hombro')) {
        // al levantar el brazo por encima del hombro la clavícula sube con él (hasta 20°)
        const L = h.rol.slice(-1), a = punto(c, 'codo' + L).sub(punto(c, 'hombro' + L)).normalize();
        const elev = Math.acos(Math.max(-1, Math.min(1, -a.y))) * 180 / Math.PI;
        const e = eje.get(h);
        if (e && elev > 85) {
          const dw = e.clone().applyQuaternion(qW), eje2 = new THREE.Vector3().crossVectors(dw, new THREE.Vector3(0, 1, 0));
          if (eje2.lengthSq() > 1e-8) nuevo = new THREE.Quaternion().setFromAxisAngle(eje2.normalize(), Math.min(20, (elev - 85) * 0.3) * RAD).multiply(qW);
        }
      } else if (/^pie[ID]$/.test(h.rol)) {
        // el pie apunta de talón a punta. No se usa el eje del hueso: en muchos modelos el dedo del pie está
        // debajo del tobillo y alinear ese eje ponía el pie de puntillas. En reposo talón→punta va hacia delante (+Z)
        const L = h.rol.slice(-1), [a, b] = SEG[h.rol];
        if (vis(c, a) > 0.25 && vis(c, b) > 0.25) {
          const dir = punto(c, b).sub(punto(c, a)).normalize();
          nuevo = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir).multiply(h.restoMundo);
          // conserva el rumbo de la pierna (que no se tuerza el tobillo hacia dentro o fuera de más)
          ultimaDir.set(h, dir);
        } else if (ultimaLocal.has(h)) { h.obj.quaternion.copy(ultimaLocal.get(h)); h.obj.updateMatrixWorld(true); continue; }
      } else if (h.rol.startsWith('mano') && marcoMano[h.rol.slice(-1)]) {
        const L = h.rol.slice(-1), m = manoDe(c, L);
        let haciaNud, lateral;
        // si el detector de manos la pierde un momento, se mantiene su último giro (cambiar a la estimación
        // con los puntos del cuerpo, que es más tosca, hacía saltar la muñeca)
        const sin = m ? 0 : (perdida.get(L) || 0) + 1; perdida.set(L, sin);
        if (!m && sin <= P.fps * 0.6 && ultimaLocal.has(h)) { h.obj.quaternion.copy(ultimaLocal.get(h)); h.obj.updateMatrixWorld(true); continue; }
        if (m) { haciaNud = m[9].clone().sub(m[0]); lateral = m[5].clone().sub(m[17]); }
        else { haciaNud = medio(c, 'ind' + L, 'men' + L).sub(P3(c, 'muneca' + L)); lateral = P3(c, 'ind' + L).sub(P3(c, 'men' + L)); }
        nuevo = marco(haciaNud, lateral).multiply(marcoMano[L]).multiply(h.restoMundo);
      } else if (infoDedo.has(h)) {
        const [L, i0, i1] = infoDedo.get(h), m = manoDe(c, L), e = eje.get(h);
        if (m && e) {
          const dir = m[i1].clone().sub(m[i0]).normalize();
          v.copy(e).applyQuaternion(qW);
          nuevo = qd.setFromUnitVectors(v, dir).multiply(qW);
        } else if (ultimaLocal.has(h) && (perdida.get(L) || 0) <= P.fps) { h.obj.quaternion.copy(ultimaLocal.get(h)); h.obj.updateMatrixWorld(true); continue; }
        else if (par.dedoRelajado) { // sin mano detectada (o perdida más de 1 s): dedos ligeramente curvados, no tiesos ni congelados
          const mano = porRol('mano' + L), q = mano && giroDedo(mano, h, GRADOS_RELAJADA);
          if (q) { h.obj.quaternion.copy(q); h.obj.updateMatrixWorld(true); ultimaLocal.delete(h); continue; }
        }
      } else {
        let dir = null;
        if (SEG[h.rol]) {
          const [a, b] = SEG[h.rol];
          const umbral = opciones.vivo ? 0.55 : par.umbralVis;
          // en directo, con la mano levantada a la vista el codo puede quedar fuera de imagen: se usa lo que estima el detector
          const munecaOk = opciones.vivo && esBrazoRol(h.rol) && vis(c, 'muneca' + h.rol.slice(-1)) > 0.4 && dentroImg(c, 'muneca' + h.rol.slice(-1)) && (h.rol.startsWith('antebrazo') || vis(c, a) > 0.3);
          const bueno = (vis(c, a) > umbral && vis(c, b) > umbral && (!opciones.vivo || !esBrazoRol(h.rol) || (dentroImg(c, a) && dentroImg(c, b)))) || munecaOk;
          if (bueno) {
            ocultos[h.rol] = 0; dir = conProfundidad(h.rol, punto(c, b).sub(punto(c, a)), c);
            // codo: el detector lo deja ~13° más estirado de lo real (medido con el banco de Muse en 3 clips, validado dejando un clip fuera:
            // error medio 16,5/17,0/15,4° → 11,0/8,0/15,8°). Se suma una flexión que se desvanece con el brazo recto.
            if (h.rol.startsWith('antebrazo') && par.codoMas) {
              const hb = porRol('brazo' + h.rol.slice(-1)), ub = hb && ultimaDir.get(hb);
              if (ub) {
                const th = Math.acos(Math.max(-1, Math.min(1, ub.dot(dir.clone().normalize())))) / RAD, add = Math.min(par.codoMas * (h.rol.endsWith('I') ? 1.2 : 0.75) * Math.min(1, th / 25), Math.max(0, 150 - th));
                const eje = ub.clone().cross(dir);
                if (add > 0.1 && eje.lengthSq() > 1e-8) dir.applyAxisAngle(eje.normalize(), add * RAD);
              }
            }
          }
          else {
            const n = (ocultos[h.rol] = (ocultos[h.rol] || 0) + 1);
            // sin buena dirección guardada (o, en directo, oculto más de ~1 s) los brazos cuelgan; lo demás mantiene la última
            dir = esBrazoRol(h.rol) && (!ultimaDir.has(h) || (opciones.vivo && n > 10)) ? dirReposo(h.rol) : ultimaDir.get(h) || null;
          }
        } else if (h.rol === 'cuello') dir = centroOrejas.clone().sub(medio(c, 'hombroI', 'hombroD')).normalize();
        const e = dir && eje.get(h);
        if (e) {
          ultimaDir.set(h, dir);
          v.copy(e).applyQuaternion(qW);
          qd.setFromUnitVectors(v, dir);
          nuevo = qd.multiply(qW);
        } else if (ultimaLocal.has(h)) {
          // Ocluido y sin ninguna dirección buena guardada: se mantiene el último giro válido en vez
          // de volver al reposo de golpe (al agacharse, el brazo tapado por el pelo quedaba colgando raro).
          h.obj.quaternion.copy(ultimaLocal.get(h)); h.obj.updateMatrixWorld(true); continue;
        }
      }
      if (nuevo) h.obj.quaternion.copy(qP.invert().multiply(nuevo));
      if (h.rol.startsWith('mano')) {
        if (window.__depurarGiro && nuevo) { // torsión con signo antes del límite
          const e = eje.get(h), d = h.resto.clone().invert().multiply(h.obj.quaternion); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
          const tw = d.x * e.x + d.y * e.y + d.z * e.z;
          ((window.__giros ||= {})[h.rol] ||= []).push([k, Math.round(2 * Math.atan2(tw, d.w) * 180 / Math.PI), !!manoDe(c, h.rol.slice(-1))]);
        }
        limitar(h, LIMITES.mano);
        // salto brusco (el detector confunde palma y dorso): si dura menos de 3 fotogramas se ignora
        const prev = ultimaLocal.get(h);
        if (prev && 2 * Math.acos(Math.min(1, Math.abs(prev.dot(h.obj.quaternion)))) > par.saltoMano * RAD) {
          const nS = (sospecha.get(h) || 0) + 1; sospecha.set(h, nS);
          if (nS < 3) { h.obj.quaternion.copy(prev); h.obj.updateMatrixWorld(true); continue; }
        }
        sospecha.set(h, 0);
      }
      else if (infoDedo.has(h)) {
        limitar(h, LIMITES.dedo);
        if (par.dedoGanancia !== 1) h.obj.quaternion.copy(h.resto.clone().slerp(h.obj.quaternion, par.dedoGanancia)); // rizo de dedos: multiplicador calibrado
      }
      if (infoDedo.has(h) || h.rol.startsWith('mano') || /^pie[ID]$/.test(h.rol) || SEG[h.rol]) ultimaLocal.set(h, h.obj.quaternion.clone());
      if (h === cadera && modo.mover) {
        const ci = caderaImg(c), pie = pieImg(c), alto = altoPersona(c);
        const mImg = alto / Math.max(0.05, pie - ci.y); // metros por unidad de imagen (en vertical)
        const salto = Math.max(0, sueloImg - pie) * mImg;
        const dx = (ci.x - x0) * datos.aspecto * mImg;
        const pos = restoCadera.clone().add(new THREE.Vector3(dx * escala, (alto - altoRef + salto) * escala, 0));
        h.obj.position.copy(padre.worldToLocal(pos));
      } else if (h === cadera && modo.piernas) {
        const pos = restoCadera.clone(); pos.y += (altoPersona(c) - altoRef) * escala;
        h.obj.position.copy(padre.worldToLocal(pos));
      }
      h.obj.updateMatrixWorld(true);
    }
    sinAtravesar();
    for (const h of usados) ponerClave(h, f + k, h === cadera, 'lineal');
  });
  // filtro final contra el temblor: media gaussiana de los giros en el tiempo, que se relaja cuando el hueso
  // se mueve deprisa a propósito (así no se pierden golpes ni giros rápidos). Más fuerte en manos y dedos.
  const t0 = f, t1 = f + cs.length - 1;
  for (const h of usados) {
    const pista = P.pistas[h.id];
    if (!pista) continue;
    const tramo = pista.filter((c) => c.f >= t0 && c.f <= t1).sort((a, b) => a.f - b.f);
    if (tramo.length < 5) continue;
    const qs = tramo.map((c) => new THREE.Quaternion().fromArray(c.q));
    for (let i = 1; i < qs.length; i++) if (qs[i].dot(qs[i - 1]) < 0) qs[i].set(-qs[i].x, -qs[i].y, -qs[i].z, -qs[i].w);
    const fino = infoDedo.has(h) || h.rol.startsWith('mano');
    const sigma = fino ? par.sigmaFino : par.sigmaCuerpo, R = Math.ceil(sigma * 2.5);
    const vel = qs.map((q, i) => (i ? 2 * Math.acos(Math.min(1, Math.abs(q.dot(qs[i - 1])))) * 180 / Math.PI : 0));
    const nuevos = qs.map((q, i) => {
      // movimiento rápido y sostenido (más de 12° por fotograma a ambos lados): se suaviza menos
      const rapido = Math.min(vel[i] || 0, vel[i + 1] || 0) > par.rapidoUmbral;
      const sg = rapido ? sigma * par.rapidoFactor : sigma;
      let x = 0, y = 0, z = 0, w = 0, tot = 0;
      for (let j = Math.max(0, i - R); j <= Math.min(qs.length - 1, i + R); j++) {
        const p = Math.exp(-((j - i) ** 2) / (2 * sg * sg));
        x += qs[j].x * p; y += qs[j].y * p; z += qs[j].z * p; w += qs[j].w * p; tot += p;
      }
      return new THREE.Quaternion(x / tot, y / tot, z / tot, w / tot).normalize();
    });
    tramo.forEach((c, i) => {
      if (fino) { h.obj.quaternion.copy(nuevos[i]); limitar(h, infoDedo.has(h) ? LIMITES.dedo : [LIMITES.mano[0], LIMITES.mano[1], 1]); nuevos[i].copy(h.obj.quaternion); }
      c.q = nuevos[i].toArray().map((v) => +v.toFixed(6));
    });
    if (h === cadera && tramo[0].p) {
      const ps = tramo.map((c) => c.p.slice());
      tramo.forEach((c, i) => {
        const acc = [0, 0, 0]; let tot = 0;
        for (let j = Math.max(0, i - 2); j <= Math.min(ps.length - 1, i + 2); j++) { const p = Math.exp(-((j - i) ** 2) / 2); for (let e = 0; e < 3; e++) acc[e] += ps[j][e] * p; tot += p; }
        c.p = acc.map((v) => +(v / tot).toFixed(5));
      });
    }
  }
  rigEnCaptura = false;
  if (modo.piernas) fijarPies(cs, modo, t0, { lado, cadera, eje, girarHacia, W, porRol });
  // v2 (5): Foot IK procedural DESPUÉS de fijarPies (no pelea con él): aplicarPose() ya lo aplica
  // en cada fotograma y aquí se guardan la cadera y los pies resultantes como claves.
  if (rigConf().footIK && modo.piernas && !opciones.vivo) {
    for (let k = 0; k < cs.length; k++) {
      aplicarPose(t0 + k);
      if (cadera) ponerClave(cadera, t0 + k, true, 'lineal');
      for (const L of ['I', 'D']) { const p = porRol('pie' + L); if (p) ponerClave(p, t0 + k, false, 'lineal'); }
    }
  }
  if (opciones.vivo) return cs.length;
  P.duracion = Math.max(P.duracion, f + cs.length);
  aplicarPose(f); todo(); programarGuardado(); vibrar('media');
  return cs.length;
}

// ======================================================================
// Exportar
// ======================================================================
let formato = 'glb', ultimo = null;
const TAMS = [0.25, 0.5, 0.75, 1];
const CODIGO = (archivo) => `import * as THREE from 'three';
// (opcional, look anime) sombreado toon: tras cargar, cambia cada material
// gltf.scene.traverse(o => { if (o.isMesh) o.material = new THREE.MeshToonMaterial({ color: o.material.color, map: o.material.map, transparent: o.material.transparent }); });
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const mezclador = { actual: null };
new GLTFLoader().load('${archivo}', (gltf) => {
  scene.add(gltf.scene);
  mezclador.actual = new THREE.AnimationMixer(gltf.scene);
  const accion = mezclador.actual.clipAction(gltf.animations[0]);
  accion.play();            // en bucle por defecto
});

// en tu bucle de juego:
const reloj = new THREE.Clock();
function frame() {
  mezclador.actual?.update(reloj.getDelta());
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();`;

function nombreArchivo(ext) {
  const base = P.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'personaje';
  return `${base}.${ext}`;
}

function clipDesdeClaves() {
  // v2: la mandíbula no tiene claves propias (la mueve bocaAbierta), pero se exporta si hay gestos de boca
  const enCapa = (h) => (P.capas || []).some((L) => !L.mudo && L.peso && L.pistas[h.id]?.length);
  const enAncla = (h) => (P.anclas || []).some((an) => { const c = cadenaDe(porId.get(an.id) || h); return c && (c.m === h || c.r === h || c.e === h); });
  const animados = huesos.filter((h) => (P.pistas[h.id]?.length || enCapa(h) || enAncla(h) || (h.nombre === 'Jaw' && P.gestos?.bocaAbierta?.length)) && h.id !== '__nada');
  const tiempos = [], q = new Map(animados.map((h) => [h.id, []])), p = new Map(), esc = new Map(animados.map((h) => [h.id, []]));
  const conPos = new Set(animados.filter((h) => (P.pistas[h.id] || []).some((c) => c.p) || (P.capas || []).some((L) => !L.mudo && L.pistas[h.id]?.some((c) => c.p))).map((h) => h.id));
  conPos.forEach((id) => p.set(id, []));
  for (let k = 0; k < P.duracion; k++) {
    aplicarPose(k);
    tiempos.push(k / P.fps);
    for (const h of animados) { q.get(h.id).push(...h.obj.quaternion.toArray()); if (conPos.has(h.id)) p.get(h.id).push(...h.obj.position.toArray()); esc.get(h.id).push(...h.obj.scale.toArray()); }
  }
  const pistas = [];
  for (const h of animados) {
    pistas.push(new THREE.QuaternionKeyframeTrack(`${h.obj.uuid}.quaternion`, tiempos, q.get(h.id)));
    if (conPos.has(h.id)) pistas.push(new THREE.VectorKeyframeTrack(`${h.obj.uuid}.position`, tiempos, p.get(h.id)));
    // v2: la escala de los correctivos de volumen también se exporta (si algún fotograma la cambia)
    if (esc.get(h.id).some((v) => Math.abs(v - 1) > 0.001)) pistas.push(new THREE.VectorKeyframeTrack(`${h.obj.uuid}.scale`, tiempos, esc.get(h.id)));
  }
  // formas de la cara: una pista por forma y por malla que la tenga
  for (const [k, pista] of Object.entries(P.gestos || {})) {
    if (!pista.length) continue;
    const vals = tiempos.map((_, i) => valorGesto(pista, i));
    for (const m of mallasModelo()) if (m.morphTargetDictionary?.[k] != null) pistas.push(new THREE.NumberKeyframeTrack(`${m.uuid}.morphTargetInfluences[${k}]`, tiempos, vals));
    for (const { malla, i, w } of raiz?.userData?.vrm?.formas?.[k] || []) {
      const nombre = Object.keys(malla.morphTargetDictionary || {}).find((n) => malla.morphTargetDictionary[n] === i);
      if (nombre != null) pistas.push(new THREE.NumberKeyframeTrack(`${malla.uuid}.morphTargetInfluences[${nombre}]`, tiempos, vals.map((x) => x * w)));
    }
  }
  aplicarPose(f);
  return new THREE.AnimationClip(P.nombre || 'animacion', -1, pistas);
}

// GLB: sin contornos (en otros motores se verían como bultos negros), con materiales estándar y,
// en personajes creados, con las piezas de cada hueso unidas (menos llamadas de dibujo en el juego)
// Pesos de piel limpios para exportar: suma 1 en cada vértice y sin huesos repetidos (el validador oficial de glTF
// da error con cualquiera de las dos cosas, y algunos motores estrictos también). No cambia cómo se ve el modelo.
function limpiarPesos(objeto) {
  let tocados = 0;
  objeto.traverse((o) => {
    const g = o.isSkinnedMesh && o.geometry;
    if (!g || g.userData.pesosLimpios || !g.attributes.skinIndex || !g.attributes.skinWeight) return;
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let v = 0; v < si.count; v++) {
      for (let k = 0; k < 4; k++) { idx[k] = si.getComponent(v, k); w[k] = sw.getComponent(v, k); }
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (w[b] > 0 && idx[a] === idx[b]) { w[a] += w[b]; w[b] = 0; }
      let suma = 0; for (let k = 0; k < 4; k++) suma += w[k];
      for (let k = 0; k < 4; k++) { if (w[k] <= 0) { w[k] = 0; idx[k] = 0; } else if (suma > 0) w[k] /= suma; si.setComponent(v, k, idx[k]); sw.setComponent(v, k, w[k]); }
    }
    si.needsUpdate = sw.needsUpdate = true; g.userData.pesosLimpios = true; tocados++;
  });
  return tocados;
}
async function exportarGLB(clip) {
  limpiarPesos(raiz);
  ponerEstiloModelo(null); // se exportan los materiales de verdad, no el estilo de vista
  reposo();
  const ocultos = [];
  raiz.traverse((o) => { if (o.userData.esContorno && o.visible) { o.visible = false; ocultos.push(o); } });
  let objetivo = raiz;
  const optimizado = esCreado() && P.modelo.optimizar !== false;
  if (optimizado) {
    objetivo = raiz.clone(true);
    const a = [], b = [];
    raiz.traverse((o) => a.push(o)); objetivo.traverse((o) => b.push(o));
    const mapa = new Map(a.map((o, i) => [o.uuid, b[i].uuid]));
    for (const t of clip.tracks) { const [id, prop] = t.name.split('.'); if (mapa.has(id)) t.name = mapa.get(id) + '.' + prop; }
    const r = optimizar(objetivo);
    console.info('Optimización', r);
  }
  const cambiados = [];
  const estandar = new Map();
  objetivo.traverse((o) => {
    if (!o.isMesh || !o.material?.isMeshToonMaterial) return;
    if (o.material.userData.exportar) { cambiados.push([o, o.material]); o.material = o.material.userData.exportar; return; } // VRM: su material original
    if (!estandar.has(o.material.uuid)) estandar.set(o.material.uuid, new THREE.MeshStandardMaterial({ color: o.material.color, roughness: 0.85, metalness: 0, side: o.material.side }));
    cambiados.push([o, o.material]); o.material = estandar.get(o.material.uuid);
  });
  try {
    return await new GLTFExporter().parseAsync(objetivo, { binary: true, onlyVisible: true, animations: clip.tracks.length ? [clip] : [] });
  } finally {
    if (!optimizado) cambiados.forEach(([o, m]) => { o.material = m; });
    ocultos.forEach((o) => { o.visible = true; });
    pedirRender();
  }
}

function renderizarCuadros(w, h, transparente, progreso) {
  const off = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  off.setSize(w, h, false);
  off.setPixelRatio(1);
  const cam = camara.clone(); cam.aspect = w / h; cam.updateProjectionMatrix();
  const verAyudas = grupoAyudas.visible, verSuelo = suelo.visible, verGiz = gizmo?.visible;
  grupoAyudas.visible = false; suelo.visible = false; if (gizmo) gizmo.visible = false;
  off.setClearColor(P.fondo ? new THREE.Color(P.fondo) : 0x000000, transparente || !P.fondo ? 0 : 1);
  const lista = [];
  off.shadowMap.enabled = renderer.shadowMap.enabled; off.shadowMap.type = THREE.PCFSoftShadowMap;
  ponerEstiloModelo(materialEstilo());
  for (let k = 0; k < P.duracion; k++) {
    aplicarPose(k);
    off.render(escena, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(off.domElement, 0, 0);
    lista.push(c);
    progreso?.((k + 1) / P.duracion * 0.5);
  }
  off.dispose();
  grupoAyudas.visible = verAyudas; suelo.visible = verSuelo; if (gizmo) gizmo.visible = !!verGiz;
  aplicarPose(f); pedirRender();
  return lista;
}

function pintarHojaExportar() {
  $$('#tFormatos button').forEach((b) => b.classList.toggle('activo', b.dataset.formato === formato));
  const img = !['glb', 'modelo', 'bvh', 'obj', 'stl'].includes(formato);
  $('#tFilaTam').hidden = !img; $('#tFilaTransp').hidden = !img || formato === 'video';
  const t = TAMS[+$('#tTam').value - 1] ?? 0.5;
  $('#tValTam').textContent = `${Math.round(P.ancho * t)}×${Math.round(P.alto * t)}`;
  $('#tExpAyuda').textContent = {
    glb: 'El modelo con la animación dentro, listo para Three.js, Babylon, Godot o Unity. Abajo tienes el código para cargarlo.',
    gif: 'Renderiza la animación desde la cámara actual. Gira la cámara antes para elegir el ángulo.',
    video: 'Vídeo desde la cámara actual (se graba en tiempo real).',
    sprites: 'Hoja de sprites desde la cámara actual: un personaje 3D convertido en sprites para juegos 2D.',
    modelo: 'Solo el modelo, en su pose de reposo, con esqueleto, pesos y texturas (sin tus claves). Para llevarlo a Blender, Godot, Unity u otra app y animarlo allí.',
    bvh: 'Solo el movimiento del esqueleto (sin malla) en el formato estándar de captura de movimiento: lo abren Blender, MotionBuilder, Cascadeur, iClone y otros, y se puede pasar a otros personajes.',
    obj: 'La figura congelada en la pose del fotograma actual (los huesos ya aplicados), con UV. Se abre en Blender, Nomad, ZBrush… No lleva esqueleto.',
    stl: 'La figura congelada en la pose del fotograma actual, lista para el programa de tu impresora 3D (Cura, PrusaSlicer…). Sin colores ni esqueleto.',
    calco: 'Crea una animación cuadro por cuadro con cada fotograma 3D en una capa «Referencia 3D» para dibujar encima a tu estilo (como usar Easy Pose de referencia, pero ya animado). Elige antes el estilo «Maniquí» o «Silueta» en Escena.',
  }[formato];
  $('#tCodigo').textContent = CODIGO(nombreArchivo('glb'));
}

async function exportar() {
  const boton = $('#tHacerExport');
  if (boton.disabled || !raiz) return;
  boton.disabled = true;
  const barra = $('#tProgreso'), res = $('#tResultado');
  barra.hidden = false; res.hidden = true;
  const progreso = (v) => { barra.firstElementChild.style.width = Math.round(v * 100) + '%'; };
  progreso(0);
  pararReproduccion(); pararClip();
  try {
    const guardados = [];
    if (formato === 'glb') {
      const clip = clipDesdeClaves();
      progreso(0.4);
      const datos = await exportarGLB(clip);
      guardados.push(await guardarArchivo(new Blob([datos], { type: 'model/gltf-binary' }), nombreArchivo('glb')));
    } else if (formato === 'modelo') {
      progreso(0.4);
      const datos = await exportarGLB(new THREE.AnimationClip('reposo', 0, []));
      guardados.push(await guardarArchivo(new Blob([datos], { type: 'model/gltf-binary' }), nombreArchivo('glb').replace(/\.glb$/, '_modelo.glb')));
    } else if (formato === 'bvh') {
      progreso(0.3);
      const { crearBVH } = await import('./bvh.js');
      // en centímetros si el modelo está en metros (lo normal en GLB); si ya es grande, tal cual
      const escala = tamModelo < 20 ? 100 : 1;
      const { texto, huesos: nh } = crearBVH({ huesos: huesos.filter((h) => h.id !== '__modelo'), pose: aplicarPose, reposo, fotogramas: P.duracion, fps: P.fps, escala });
      progreso(0.8);
      guardados.push(await guardarArchivo(new Blob([texto], { type: 'text/plain' }), nombreArchivo('bvh')));
      aplicarPose(f); pedirRender();
      avisar(`BVH con ${nh} huesos y ${P.duracion} fotogramas`, 3000);
    } else if (formato === 'obj' || formato === 'stl') {
      progreso(0.3);
      const imp = await import('./importarModelo.js');
      ponerEstiloModelo(null); aplicarPose(f);
      const blob = formato === 'obj' ? imp.objDePose(raiz, P.nombre) : imp.stlDePose(raiz);
      progreso(0.8);
      guardados.push(await guardarArchivo(blob, nombreArchivo(formato).replace(new RegExp('\\.' + formato + '$'), `_fotograma${f + 1}.${formato}`)));
      pedirRender();
    } else {
      const t = TAMS[+$('#tTam').value - 1] ?? 0.5;
      const w = Math.round(P.ancho * t), h = Math.round(P.alto * t);
      const transp = $('#tTransparente').checked;
      const cuadros = renderizarCuadros(w, h, transp || formato === 'calco', progreso);
      if (formato === 'calco') {
        cerrarHoja();
        const nombre = P.nombre + ' (calco)', fps = P.fps;
        await guardar(); P = null; $('#tresd').hidden = true;
        await ui.crearCalco(cuadros, nombre, fps);
        return;
      }
      const fondo = transp ? null : (P.fondo || '#ffffff');
      const o = { w, h, fps: P.fps, fondo };
      const sub = (v) => progreso(0.5 + v * 0.5);
      if (formato === 'gif') guardados.push(await guardarArchivo(await exportador.exportarGif(cuadros, o, sub), nombreArchivo('gif')));
      else if (formato === 'video') { const { blob, ext } = await exportador.exportarVideo(cuadros, { ...o, fondo: P.fondo || '#ffffff', repeticiones: 2 }, sub); guardados.push(await guardarArchivo(blob, nombreArchivo(ext))); }
      else { const { png, json } = await exportador.exportarSprites(cuadros, o); const n = nombreArchivo('png'); guardados.push(await guardarArchivo(png, n), await guardarArchivo(json, n.replace(/\.png$/, '.json'))); }
    }
    progreso(1);
    ultimo = guardados[0];
    res.querySelector('p').textContent = guardados[0].donde ? `Guardado en ${guardados[0].donde}: ${guardados.map((g) => g.nombre).join(' y ')}` : 'Listo. Usa «Compartir» para guardarlo o mandarlo.';
    $('#tCompartir').hidden = !puedeCompartir();
    res.hidden = false;
    emitir('exportado3d');
  } catch (e) {
    console.error(e);
    avisar('No se pudo exportar: ' + (e?.message || e), 4000);
  } finally { boton.disabled = false; barra.hidden = true; }
}

// ======================================================================
function conectar() {
  conectarDedos();
  $('#tVolver').addEventListener('click', salir3D);
  $('#tDeshacer').addEventListener('click', deshacer);
  $('#tRehacer').addEventListener('click', rehacer);
  $('#tEjemplo').addEventListener('click', usarEjemplo);
  $('#tCrearAnime').addEventListener('click', () => usarReceta(structuredClone(PRESETS.estudiante.receta), 'Personaje anime listo'));
  conectarModelar();
  $('#tCargarVacio').addEventListener('click', () => $('#tArchivo').click());
  $('#tTutoVacio').addEventListener('click', () => ui.empezarTutorial('tresd'));
  $('#tArchivo').addEventListener('change', (e) => { const a = [...e.target.files]; e.target.value = ''; if (a.length) cargarArchivo(a); });
  $('#tTitulo').addEventListener('click', async () => { const n = await ui.pedirTexto('Nombre', P.nombre); if (n) { P.nombre = n; textos(); programarGuardado(); } });
  $('#tAyuda').addEventListener('click', () => ui.menu('Aprender', [
    ...(P.escultura ? [['Volver a la escultura (cambiar forma o huesos)', 'mano', async () => { const id = P.escultura; pararReproduccion(); pararClip(); cerrarHoja(); await guardar(); P = null; $('#tresd').hidden = true; ui.abrirEscultura(id); }]] : []),
    ['Tutorial: tu primer personaje 3D', 'cubo', () => ui.empezarTutorial('tresd')],
    ['Tutorial: animar tu escultura', 'hueso', () => ui.empezarTutorial('animarEscultura')],
    ['Guía completa', 'libro', () => ui.abrirAprender()],
  ]));
  $$('#tModos button').forEach((b) => b.addEventListener('click', () => {
    modoPose = b.dataset.pose; textos(); vibrar();
    avisar({ libre: 'Girar: arrastra la esfera en cualquier dirección', x: 'Gira solo sobre el eje X del hueso (rojo en Blender)', y: 'Gira solo sobre el eje Y del hueso', z: 'Gira solo sobre el eje Z del hueso', ik: 'Mano/pie: arrastra una mano o un pie y el brazo o la pierna se acomodan', mover: 'Mover: desplaza la articulación (úsalo con la cadera)' }[modoPose], 2600);
    emitir('modo3d:' + modoPose);
  }));
  $$('#tAyudas [data-t]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.t;
    if (t === 'encuadrar') { encuadrar(); vibrar(); return; }
    if (t === 'poses') { abrirHoja('tHojaPose'); return; }
    if (t === 'cara') { abrirHoja('tHojaCara'); return; }
    if (t === 'fisicas') { abrirHoja('tHojaFisica'); return; }
    if (t === 'escena') { abrirHoja('tHojaEscena'); return; }
    if (t === 'vistas') {
      const vista = (th, ph) => () => { orb.theta = th; orb.phi = ph; pedirRender(); };
      ui.menu('Vista', [['Frente', 'cubo', vista(0, Math.PI / 2)], ['Tres cuartos', 'cubo', vista(0.6, 1.25)], ['Lado derecho', 'cubo', vista(Math.PI / 2, Math.PI / 2)], ['Lado izquierdo', 'cubo', vista(-Math.PI / 2, Math.PI / 2)], ['Atrás', 'cubo', vista(Math.PI, Math.PI / 2)], ['Arriba', 'cubo', vista(0, 0.1)]]);
      return;
    }
    ayudas[t] = !ayudas[t]; vibrar(); textos(); pedirRender();
    if (t === 'fantasma') avisar(ayudas.fantasma ? 'Fantasma: la pose de la clave anterior en rojo' : 'Fantasma apagado');
  }));
  alAbrir.tHojaPose = () => pintarHojaPose();
  alAbrir.tHojaCara = () => pintarHojaCara();
  alAbrir.tHojaFisica = () => pintarHojaFisica();
  $('#tAudioCara').addEventListener('change', (e) => { const a = e.target.files[0]; e.target.value = ''; if (a) hablarConAudio(a); });
  alAbrir.tHojaEscena = () => pintarHojaEscena();
  $('#tPlay').addEventListener('click', reproducir);
  $('#tFps').addEventListener('click', () => abrirHoja('tHojaTiempo'));
  alAbrir.tHojaTiempo = () => { $('#tFpsRango').value = P.fps; $('#tDurRango').value = P.duracion; $('#tBucle').checked = P.bucle; tiempoTexto(); };
  const tiempoTexto = () => { $('#tValFps').textContent = P.fps; $('#tValDur').textContent = `${P.duracion} fotog. (${(P.duracion / P.fps).toFixed(1)} s)`; };
  $('#tFpsRango').addEventListener('input', (e) => { P.fps = +e.target.value; tiempoTexto(); textos(); programarGuardado(); });
  $('#tDurRango').addEventListener('input', (e) => { P.duracion = +e.target.value; f = Math.min(f, P.duracion - 1); tiempoTexto(); pintarLinea(); textos(); programarGuardado(); });
  $('#tBucle').addEventListener('change', (e) => { P.bucle = e.target.checked; programarGuardado(); });
  $('#tClave').addEventListener('click', () => {
    const h = sel && porId.get(sel);
    if (!h) { avisar('Toca primero una articulación (esfera)'); return; }
    apuntar(); aplicarPose(f); ponerClave(h, f); vibrar(); todo(); programarGuardado();
    avisar(`Clave de «${h.nombre}» en el fotograma ${f + 1}`);
  });
  const saltar = (d) => {
    const lista = (sel && PE()[sel] ? PE()[sel].map((c) => c.f) : clavesEnTodas()).filter((x) => x < P.duracion);
    const destino = d > 0 ? lista.find((x) => x > f) : [...lista].reverse().find((x) => x < f);
    if (destino == null) avisar(d > 0 ? 'No hay más claves después' : 'No hay claves antes'); else irA(destino);
  };
  $('#tAnterior').addEventListener('click', () => saltar(-1));
  $('#tSiguiente').addEventListener('click', () => saltar(1));
  $('#tCurva').addEventListener('click', () => {
    const c = sel && PE()[sel]?.find((x) => x.f === f);
    if (!c) { avisar('Para cambiar la curva, ponte sobre una clave de esa articulación'); return; }
    abrirHoja('tHojaCurva');
  });
  alAbrir.tHojaCurva = pintarEditorCurva;
  alAbrir.tHojaCapas = pintarCapas;
  $('#tMovs').addEventListener('click', () => { if (!raiz) { avisar('Primero carga un modelo'); return; } abrirHoja('tHojaMovs'); });
  $('#tCapturaVideo').addEventListener('click', () => { cerrarHoja(); menuCaptura('archivo'); });
  $('#tCapturaCamara').addEventListener('click', () => { cerrarHoja(); menuCaptura('camara'); });
  $('#tCapturaVivo').addEventListener('click', () => empezarVivo());
  $('#tImportarAnim').addEventListener('click', () => elegirAnimacion());
  $('#tBibliotecaAnim').addEventListener('click', () => { cerrarHoja(); abrirBibliotecaAnim(); });
  $('#tCerrarBucle').addEventListener('click', () => { cerrarHoja(); cerrarBucle(); });
  $('#tUsarRecibido').addEventListener('click', () => { if (videoRecibido) { cerrarHoja(); menuCaptura(videoRecibido); } });
  alAbrir.tHojaMovs = pintarHojaMovs;
  $('#tMas').addEventListener('click', () => {
    const h = sel && porId.get(sel);
    ui.menu(`Fotograma ${f + 1}`, [
      ['Clave a todos los huesos aquí', 'clave', () => { apuntar(); aplicarPose(f); huesos.forEach((x) => ponerClave(x, f, x.esRaiz)); todo(); programarGuardado(); }],
      ['Quitar la clave del hueso elegido', 'clave-no', () => { apuntar(); const T = PE(); T[h.id] = T[h.id].filter((c) => c.f !== f); if (!T[h.id].length) delete T[h.id]; todo(); programarGuardado(); }, { desactivado: !(h && PE()[h.id]?.some((c) => c.f === f)) }],
      ['Quitar todas las claves de este fotograma', 'clave-no', () => { apuntar(); const T = PE(); for (const k of Object.keys(T)) { T[k] = T[k].filter((c) => c.f !== f); if (!T[k].length) delete T[k]; } todo(); programarGuardado(); }],
      ['Propagar el último arreglo a los fotogramas vecinos', 'curva', () => ui.menu('¿Hasta dónde?', [
        ['±6 fotogramas (un arreglo puntual)', 'curva', () => propagarArreglo(6)],
        ['±12 fotogramas (medio segundo)', 'curva', () => propagarArreglo(12)],
        ['±24 fotogramas (un segundo)', 'curva', () => propagarArreglo(24)],
      ]), { desactivado: !pilaD.length }],
      ['Volver el hueso elegido a su reposo', 'ciclo', () => { apuntar(); h.obj.quaternion.copy(h.resto); h.obj.position.copy(h.restoPos); ponerClave(h, f, h.esRaiz); todo(); programarGuardado(); }, { desactivado: !h }],
      ['Fijar la mano o el pie elegido en este punto…', 'clave', () => fijarPuntoAqui(), { desactivado: !(h && cadenaDe(h)) }],
      ['Quitar los puntos fijos', 'clave-no', () => { apuntar(); P.anclas = []; programarGuardado(); aplicarPose(f); pedirRender(); }, { desactivado: !P.anclas?.length }],
      ['Capas de animación (sumar un gesto sin tocar la base)…', 'clave', () => abrirHoja('tHojaCapas'), { desactivado: !raiz }],
      ['Dale vida (respira y parpadea)', 'varita', () => darVida(), { desactivado: !raiz }],
      ['Compartir vídeo en un toque', 'exportar', () => compartirRapido(), { desactivado: !raiz }],
      ['Copiar la pose', 'copiar', () => { aplicarPose(f); portapapeles = huesos.map((x) => [x.id, x.obj.quaternion.toArray(), x.obj.position.toArray()]); avisar('Pose copiada'); }],
      ['Pegar la pose aquí', 'pegar', () => { apuntar(); for (const [id, q, p] of portapapeles) { const x = porId.get(id); if (!x) continue; x.obj.quaternion.fromArray(q); x.obj.position.fromArray(p); ponerClave(x, f, x.esRaiz); } todo(); programarGuardado(); }, { desactivado: !portapapeles }],
      ['Cerrar ciclo (el final enlaza con el principio)', 'ciclo', () => { apuntar(); aplicarPose(0); for (const x of huesos) if (PE()[x.id]) ponerClave(x, P.duracion, x.esRaiz); todo(); programarGuardado(); avisar('Ciclo cerrado: el bucle no da saltos'); }],
      ['Exportar (GLB animado, modelo, OBJ, STL, vídeo…)', 'exportar', () => $('#tExportar').click(), { desactivado: !raiz }],
      [`Optimizar modelo (${triangulosModelo().toLocaleString('es')} triángulos)`, 'cubo', () => menuOptimizar(), { desactivado: !puedeOptimizar() }],
      ['Volver al modelo original (sin optimizar)', 'ciclo', () => volverAlOriginal(), { desactivado: !P.modelo?.original }],
      ['Cambiar de modelo (OBJ, GLB, GLTF o FBX)', 'importar', () => $('#tArchivo').click()],
      ['Usar el muñeco de ejemplo', 'hueso', usarEjemplo],
      ['Crear un personaje anime', 'varita', () => usarReceta(structuredClone(PRESETS.estudiante.receta), 'Personaje anime listo')],
      ['Reportar un error', 'correo', () => ui.abrirReporte?.(raiz ? `${P.nombre} (${huesos.length} huesos, ${triangulosModelo().toLocaleString('es')} triángulos)` : null)],
      ['Borrar toda la animación', 'papelera', async () => { if (!(await ui.confirmar('¿Borrar toda la animación?', 'Se quitan todas las claves. El modelo se queda. Puedes deshacerlo.'))) return; apuntar(); if (capaAct) capaAct.pistas = {}; else P.pistas = {}; todo(); programarGuardado(); }, { peligro: true }],
    ]);
  });
  $('#tExportar').addEventListener('click', () => { if (!raiz) { avisar('Primero carga un modelo'); return; } abrirHoja('tHojaExportar'); });
  alAbrir.tHojaExportar = () => { $('#tResultado').hidden = true; if (!$('#tTam').dataset.listo) { $('#tTam').dataset.listo = 1; $('#tTam').value = 2; } pintarHojaExportar(); };
  $$('#tFormatos button').forEach((b) => b.addEventListener('click', () => { formato = b.dataset.formato; pintarHojaExportar(); }));
  $('#tTam').addEventListener('input', pintarHojaExportar);
  $('#tHacerExport').addEventListener('click', exportar);
  $('#tCompartirRapido').addEventListener('click', () => compartirRapido());
  $('#tCompartir').addEventListener('click', async () => { if (ultimo) try { await compartir(ultimo); } catch { /* cancelado */ } });
  $('#tCopiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#tCodigo').textContent); avisar('Código copiado'); }
    catch { const r = document.createRange(); r.selectNodeContents($('#tCodigo')); getSelection().removeAllRanges(); getSelection().addRange(r); avisar('Selecciona y copia el código'); }
  });
  $$('#tresd .hoja .cerrar').forEach((b) => b.addEventListener('click', cerrarHoja));
  document.addEventListener('visibilitychange', () => { if (document.hidden && tresdAbierto()) guardar(); });
}


// ---------- «Dale vida» y «Compartir en un toque»: lo que se hace justo después de crear o elegir un personaje ----------
export async function darVida(opc = {}) {
  capaAct = null; // estas acciones trabajan sobre la animación base
  if (!raiz) { avisar('Primero elige un personaje'); return; }
  if (!opc.forzar && Object.keys(P.pistas || {}).length && !(await ui.confirmar('¿Reemplazar la animación?', 'Dale vida pone una animación nueva (respirar y parpadear) y borra las claves actuales. Puedes deshacerlo.'))) return;
  pararReproduccion(); pararClip();
  apuntar();
  P.pistas = {}; P.duracion = 48; f = 0;
  const humano = huesos.some((h) => h.rol === 'cadera') && huesos.some((h) => h.rol.startsWith('brazo'));
  if (!humano && huesos.filter((h) => h.id !== '__modelo').length < 2) { avisar('Este modelo no tiene huesos para moverse. Añádele esqueleto desde el menú.', 5000); return; }
  aplicarMovimiento(humano ? 'respirar' : 'ondear');
  try { if (nombresFormas().length) parpadeos(); } catch { /* sin cara que animar */ }
  irA(0); reproducir();
  avisar('Listo: tu personaje ya se mueve. Toca «Compartir vídeo» para enseñarlo.', 4000);
}
export async function compartirRapido() {
  if (!raiz) { avisar('Primero elige un personaje'); return; }
  emitir('compartir:rapido');
  formato = 'video';
  abrirHoja('tHojaExportar');
  await exportar();
  if (ultimo && puedeCompartir()) { try { await compartir(ultimo); } catch { /* cancelado */ } }
}

export const pruebas3D = { pies: (n) => { const g = f, out = []; for (let k = 0; k < n; k++) { aplicarPose(k); out.push(['pieI', 'pieD'].map((r) => huesos.find((h) => h.rol === r)?.obj.getWorldPosition(new THREE.Vector3()).toArray())); } aplicarPose(g); return out; }, flexiones: (n) => { // flexión (grados) de rodillas y codos en los n primeros fotogramas de la línea de tiempo
    const W = (rol) => huesos.find((h) => h.rol === rol)?.obj.getWorldPosition(new THREE.Vector3());
    const ang = (a, b, c) => { const u = W(a).sub(W(b)).normalize(), w = W(c).sub(W(b)).normalize(); return 180 - Math.acos(Math.max(-1, Math.min(1, u.dot(w)))) * 180 / Math.PI; };
    const tronco = () => { // inclinación del tronco respecto a la vertical y torsión de hombros respecto a caderas (grados)
      const hI = W('brazoI'), hD = W('brazoD'), cI = W('musloI'), cD = W('musloD');
      const col = hI.clone().add(hD).sub(cI).sub(cD).normalize(), lean = Math.acos(Math.max(-1, Math.min(1, col.y))) * 180 / Math.PI;
      const yaw = (a, b) => Math.atan2(a.z - b.z, a.x - b.x) * 180 / Math.PI;
      let tw = yaw(hI, hD) - yaw(cI, cD); tw = ((tw + 540) % 360) - 180;
      return [lean, tw];
    };
    const out = [], g = f;
    for (let k = 0; k < n; k++) { aplicarPose(k); out.push([ang('musloI', 'piernaI', 'pieI'), ang('musloD', 'piernaD', 'pieD'), ang('brazoI', 'antebrazoI', 'manoI'), ang('brazoD', 'antebrazoD', 'manoD'), ...tronco()]); }
    aplicarPose(g); return out; },
  bvhDedos: async () => { const { crearBVH } = await import('./bvh.js'); const r = crearBVH({ huesos: huesos.filter((h) => h.id !== '__modelo'), pose: aplicarPose, reposo, fotogramas: 2, fps: P.fps, escala: 100 }); const n = (r.texto.match(/^\s*(JOINT|ROOT) .*$/gm) || []).map((l) => l.trim().split(' ')[1]); return { total: n.length, dedos: n.filter((x) => /thumb|index|middle|ring|pinky|pulgar|indice|medio|anular|menique/i.test(x)).length }; }, capturar: (archivo) => capturarDeVideo(archivo, { ...MODOS_CAPTURA.sitio, espejo: false }), ponerBaile: async (id) => { f = 0; const texto = await (await fetch(`recursos/animaciones/${id}.bvh`)).text(); await importarAnimacion(new File([texto], id + '.bvh'), { clip: 0 }); }, medirCara: (n = 400, nr = 40) => {
    const c = caraExtra; if (!c) return null;
    const antes = P.gestos; P.gestos = { bocaAbierta: [{ f: 0, v: 0.5 }], entrecerrar: [{ f: 0, v: 0.3 }], sonrisa: [{ f: 0, v: 0.4 }], cejasArriba: [{ f: 0, v: 0.5 }] };
    const t = (fn, k) => { fn(); const a = performance.now(); for (let i = 0; i < k; i++) fn(); return (performance.now() - a) / k; };
    const conAp = t(() => aplicarGestos(0), n); caraExtra = null; const sinAp = t(() => aplicarGestos(0), n); caraExtra = c;
    const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // la lectura obliga a terminar el dibujo
    const conR = t(() => { c.grupo.visible = true; aplicarPose(0); render(); sync(); }, nr), sinR = t(() => { c.grupo.visible = false; aplicarPose(0); render(); sync(); }, nr); c.grupo.visible = true;
    P.gestos = antes;
    return { aplicarConMs: +conAp.toFixed(4), aplicarSinMs: +sinAp.toFixed(4), dibujoConMs: +conR.toFixed(2), dibujoSinMs: +sinR.toFixed(2) };
  }, get camara() { return camara; }, ocultarAyudas: (v) => { grupoAyudas.visible = !v; }, gestosPrueba: (g) => { P.gestos = {}; for (const [k, v] of Object.entries(g)) P.gestos[k] = [{ f: 0, v, curva: 'lineal' }]; aplicarPose(0); render(); }, get orbita() { return orb; }, get caraExtra() { return caraExtra; }, dibujar: () => render(), get raiz() { return raiz; }, get huesosLista() { return huesos; }, THREE, gestosCara: (g, est = { suave: {} }) => gestosVivoDeCara(est, g, false), get parametrosBase() { return PAR_BASE; }, cerrarBucle: () => cerrarBucle(), mejorPunto: (d, fr) => mejorPuntoDeAnimacion(d, fr), bibliotecaAnim: (id) => ponerDeBiblioteca({ id }),  visema: (c, fr) => ponerVisema(c, fr), guino: (l) => guino(l), influenciasVRM: () => Object.fromEntries(Object.entries(raiz?.userData?.vrm?.formas || {}).map(([k, b]) => [k, b.map((x) => +x.malla.morphTargetInfluences[x.i].toFixed(2))])), pasoVivo: (b, asp, modo, est) => pasoVivo(b, asp, typeof modo === 'string' ? MODOS_CAPTURA[modo] : modo, est), get gestosVivo() { return vivo?.gestos; }, get micVivo() { const m = vivo?.mic; if (!m) return null; m.an.getByteFrequencyData(m.datos); return { estado: m.ctx.state, cod: m.cod, suma: m.datos.reduce((a, b) => a + b, 0), pistas: vivo.stream.getAudioTracks().length }; }, vozEnBoca: (a, desde, n) => vozEnBoca(a, desde, n), importarAnimacion: (archivo, opc) => importarAnimacion(archivo, opc), importarVarias: (l) => importarVarias(l), get clips() { return clips; }, convertirClip: (i) => convertirClip(i), posPieza: (i = 0) => { reposo(); const m = piezasMallas.filter((x) => !x.userData.espejo)[i]; return m ? aPantalla(m.getWorldPosition(new THREE.Vector3())) : null; }, nPiezasMallas: () => piezasMallas.length, anime: (k = 'estudiante') => usarReceta(structuredClone((PRESETS[k] || PRESETS.estudiante).receta), 'Personaje anime listo'), get piezaSel() { return piezaSel; }, get triangulos() { return triangulos; }, modoT: (m) => ponerModoT(m), pestana: (t) => cambiarPestana(t), get P() { return P; }, get huesos() { return huesos; }, get sel() { return sel; }, elegir: (id) => { sel = id; todo(); }, irA: (i) => irA(i), parar: () => { pararReproduccion(); pararClip(); }, guardar: () => guardar(), get pelo() { return pelo && { fase: pelo.fase, mechones: pelo.mechones.length, actual: pelo.actual.length, marcados: pelo.mallas.reduce((s, x) => s + x.marca.reduce((a, b) => a + b, 0), 0) }; }, clavePrueba: (id, fr, grados) => { const h = porId.get(id); aplicarPose(fr); h.obj.quaternion.copy(h.resto).multiply(giroMundo(h, { y: grados })); ponerClave(h, fr); }, pose: (fr) => aplicarPose(fr), generarCara: (p) => generarCara(p, true), get formas() { return nombresFormas(); }, expresion: (k) => ponerExpresion(k), hablar: () => hablarAutomatico(2), parpadeos: () => parpadeos(), get gestos() { return P.gestos; }, influencias: () => mallasModelo().filter((m) => m.morphTargetInfluences).map((m) => m.morphTargetInfluences.map((x) => +x.toFixed(2))), fisica: (id, preset = 'cola') => { const p = PRESETS_FISICA[preset]; (P.fisicas ||= []).push({ raiz: id, preset, rigidez: p.rigidez, amortiguacion: p.amortiguacion, gravedad: p.gravedad, suelo: true }); }, simular: () => simularFisicas(), poseLista: (k) => aplicarPoseLista(k), espejo: () => poseEspejo(), mano: (t, l) => poseMano(t, l), get escena() { return escenaConf(); }, aplicarEscena: () => aplicarEscena(), get ultimoAviso() { return null; }, aPantalla: (id) => aPantalla(porId.get(id).obj.getWorldPosition(new THREE.Vector3())), anilloPantalla: (eje, ang) => { actualizarGizmo(); const g = gizmo.children.find((x) => x.userData.eje === eje); g.updateMatrixWorld(true); return aPantalla(new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0).applyMatrix4(g.matrixWorld)); }, get gizmoVisible() { return !!gizmo?.visible; }, mov: (id) => aplicarMovimiento(id), propagar: (n) => propagarArreglo(n), apuntar: () => apuntar(), get ultimaCaptura() { return ultimaCaptura; }, captura: (datos, modo = 'sitio') => aplicarCaptura(datos, typeof modo === 'string' ? MODOS_CAPTURA[modo] : modo), capturarVideo: (archivo, modo = 'sitio', conRecorte = false) => capturarDeVideo(archivo, MODOS_CAPTURA[modo], !conRecorte), vivo: () => empezarVivo(), salirVivo: () => salirVivo(), get enVivo() { return vivo && { buffer: vivo.buffer.length, grabando: !!vivo.grabador }; }, capturarDos: (a, b) => capturarDeVideo([a, b], { ...MODOS_CAPTURA.sitio, espejo: false }), mundo: (id) => porId.get(id).obj.getWorldPosition(new THREE.Vector3()).toArray(),
  // v2: rig / cara / looks / motion matching (para pruebas)
  rig: () => rigConf(), nonRoll: () => aplicarNonRoll(rigConf()), correctivos: () => aplicarCorrectivos(), footIK: () => aplicarFootIK(),
  visema: (c) => ponerVisema(c), look: (n) => aplicarLook(n),
  mm: (v, d) => motionMatching(v, d), bibliotecaMM: () => (bibliotecaMM || construirBibliotecaMM()).length,
  mmIniciar: (v, d) => iniciarMM(v, d), mmParar: () => pararMM(), get mmActivo() { return !!mmActivo; },
  bendy: (id, on = true) => { if (on) rigConf().bendy[id] = true; else delete rigConf().bendy[id]; } };


// ======================================================================
// Modelar: personaje anime por receta
// ======================================================================
function reposo() { for (const h of huesos) { h.obj.quaternion.copy(h.resto); h.obj.position.copy(h.restoPos); if (/^(brazo|antebrazo|muslo|pierna|hombro)/.test(h.rol || '')) h.obj.scale.set(1, 1, 1); /* v2: quita la escala de los correctivos */ } raiz?.updateMatrixWorld(true); }

// v2 (3/4a): a los personajes creados (modelador3d.js no se toca) se les añaden aquí mandíbula y
// dedos, con huesos y mallas propios, igual que al muñeco de ejemplo. Se llama en cada
// reconstrucción, siempre sobre una raíz nueva, así que no se duplican.
function agregarHuesosV2(raizCreada) {
  const R = P.modelo.receta, H = R.cuerpo.altura || 1.7;
  const grosor = H * 0.017;
  const porNombre = new Map();
  raizCreada.traverse((o) => { if (o.isBone) porNombre.set(o.name, o); });
  const cabeza = porNombre.get('Head');
  if (cabeza && !porNombre.get('Jaw')) { const j = new THREE.Bone(); j.name = 'Jaw'; j.position.set(0, H * 0.02, 0); cabeza.add(j); }
  const piel = new THREE.MeshStandardMaterial({ color: new THREE.Color(R.cuerpo.piel || '#f5c6a5'), roughness: 0.65 });
  for (const [L, s] of [['Left', 1], ['Right', -1]]) {
    const mano = porNombre.get(L + 'Hand');
    if (!mano || porNombre.get(L + 'Thumb1')) continue;
    const dedo = (nombre, padre, x, y, z, largo, rotZ = 0) => {
      const b = new THREE.Bone(); b.name = nombre; b.position.set(x, y, z);
      if (rotZ) b.rotation.z = rotZ;
      padre.add(b);
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(grosor * 0.3, Math.max(0.001, largo - grosor * 0.6), 6, 10), piel);
      m.position.y = -largo / 2; b.add(m);
      return b;
    };
    const pul1 = dedo(L + 'Thumb1', mano, s * grosor * 1.5, -grosor * 0.8, grosor * 0.5, grosor * 1.1, s * 0.6);
    dedo(L + 'Thumb2', pul1, 0, -grosor * 1.1, 0, grosor * 0.9, 0);
    for (const [nom, off, mult] of [['Index', -1.1, 1.25], ['Middle', -0.35, 1.35], ['Ring', 0.35, 1.2], ['Pinky', 1.05, 0.95]]) {
      const l1 = grosor * mult;
      const f1 = dedo(L + nom + '1', mano, s * grosor * off, -grosor * 2.4, 0, l1, 0);
      const f2 = dedo(L + nom + '2', f1, 0, -l1, 0, l1 * 0.9, 0);
      dedo(L + nom + '3', f2, 0, -l1 * 0.9, 0, l1 * 0.8, 0);
    }
  }
}

function construirDesdeReceta() {
  const r = construir(P.modelo.receta);
  triangulos = r.triangulos; piezasMallas = r.piezasMallas;
  agregarHuesosV2(r.raiz);
  return r;
}

let reconstruyendo = false;
function reconstruir(encuadre = false) {
  if (!esCreado()) return;
  if (reconstruyendo) return;
  reconstruyendo = true;
  requestAnimationFrame(() => {
    reconstruyendo = false;
    const camara0 = { ...orb, objetivo: orb.objetivo.clone() };
    const selAntes = sel;
    ponerModelo(construirDesdeReceta());
    if (!encuadre) Object.assign(orb, camara0);
    sel = porId.has(selAntes) ? selAntes : null;
    if (modoT === 'modelar' && (pestana === 'cara' || pestana === 'pelo') && encuadre) enfocarCabeza();
    textos(); pedirRender();
    if (pestana === 'estilo') { const c = $('#tTriangulos'); if (c) c.innerHTML = `<b>${triangulos.toLocaleString('es')}</b> triángulos · ${triangulos < 8000 ? 'ligero, ideal para móviles' : triangulos < 20000 ? 'medio, bien para juegos' : 'pesado: mejor calidad baja para juegos'}`; }
  });
}

function usarReceta(receta, mensaje) {
  if (raiz && !esCreado() && Object.keys(P.pistas).length) { /* las claves de huesos estándar se conservan */ }
  apuntar();
  P.modelo = { tipo: 'creado', receta, optimizar: P.modelo?.optimizar ?? true };
  rigNuevo(); // v2: personaje nuevo: rig completo en ON
  ponerModelo(construirDesdeReceta());
  ponerModoT('modelar');
  programarGuardado(300);
  if (mensaje) avisar(mensaje + '. Cambia lo que quieras en las pestañas de abajo.', 3500);
  emitir('modelo3d'); emitir('personajeCreado');
}

function enfocarCabeza() {
  const cabeza = porId.get('Head');
  if (!cabeza) return;
  reposo();
  const p = cabeza.obj.getWorldPosition(new THREE.Vector3());
  const alto = P.modelo.receta.cuerpo.altura / Math.max(2.2, P.modelo.receta.cuerpo.cabezas);
  orb.objetivo.copy(p).add(new THREE.Vector3(0, alto * 0.5, 0));
  orb.dist = alto * 4.2; orb.theta = 0.35; orb.phi = Math.PI / 2 - 0.08;
  pedirRender();
}

// acerca la cámara a una pieza libre (al crearla o elegirla en la lista)
function enfocarPieza(id) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    reposo();
    const m = piezasMallas.find((x) => x.userData.piezaId === id && !x.userData.espejo);
    if (!m) return;
    const R = P.modelo.receta, hH = (R.cuerpo.altura / Math.max(2.2, R.cuerpo.cabezas)) * R.cuerpo.cabeza;
    orb.objetivo.copy(m.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, -hH * 0.4, 0));
    orb.dist = hH * 5.5; orb.phi = Math.PI / 2 - 0.15;
    pedirRender();
  }));
}

function ponerModoT(m, avisarCambio = true) {
  if (m === 'modelar' && !esCreado()) {
    if (raiz && avisarCambio) { avisar('Este modelo vino de un archivo. Para modelar, crea un personaje (menú ⋯ → Crear un personaje anime).', 4000); }
    m = 'animar';
  }
  modoT = m;
  $$('#tModoT button').forEach((b) => b.classList.toggle('activo', b.dataset.modot === m));
  $('#tModoT').hidden = !esCreado();
  $('#tPanelModelar').hidden = m !== 'modelar';
  $('#tPanelAnimar').hidden = m !== 'animar';
  $('#tModos').hidden = m !== 'animar';
  $('#tAyudas [data-t="huesos"]').hidden = $('#tAyudas [data-t="fantasma"]').hidden = m !== 'animar';
  actualizarModosPieza();
  cerrarHoja();
  if (m === 'modelar') pintarPestana();
  todo();
  if (avisarCambio) emitir(m === 'modelar' ? 'modelar3d' : 'animar3d');
}

function actualizarModosPieza() {
  $('#tModosPieza').hidden = !(modoT === 'modelar' && pestana === 'piezas' && piezaSel);
  $$('#tModosPieza button').forEach((b) => b.classList.toggle('activo', b.dataset.mp === modoPieza));
}

function cambiarPestana(t) {
  pestana = t;
  $$('#tPestanas button').forEach((b) => b.classList.toggle('activo', b.dataset.pestana === t));
  $(`#tPestanas [data-pestana="${t}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
  pintarPestana();
  actualizarModosPieza();
  if (t === 'cara' || t === 'pelo') enfocarCabeza(); else if (t !== 'piezas') encuadrar();
  emitir('pestana:' + t);
}

// --- cambios en la receta (un solo paso de deshacer por gesto)
let ultimoApunte = 0;
function cambiar(fn, evento) {
  if (performance.now() - ultimoApunte > 900) apuntar();
  ultimoApunte = performance.now();
  fn(P.modelo.receta);
  reconstruir();
  programarGuardado();
  if (evento) emitir(evento);
  emitir('receta');
}

// --- piezas con el dedo
function empezarModelar(e) {
  const r = $('#tZona').getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camara);
  reposo();
  // en la pestaña Piezas, las piezas se pueden tocar aunque queden detrás de otra parte
  const golpePieza = pestana === 'piezas' && piezasMallas.length ? ray.intersectObjects(piezasMallas, false)[0] : null;
  const golpe = golpePieza || (raiz ? ray.intersectObject(raiz, true).find((g) => g.object.isMesh && !g.object.userData.esContorno) : null);
  const m = golpe?.object;
  if (m?.userData.piezaId && pestana === 'piezas') {
    if (piezaSel !== m.userData.piezaId) { piezaSel = m.userData.piezaId; pintarPestana(); actualizarModosPieza(); vibrar(); }
    apuntar();
    arrastre = { tipo: 'pieza', x: e.clientX, y: e.clientY, puntero: e.pointerId, movido: false, inicio: performance.now(), espejo: !!m.userData.espejo, malla: m };
    return;
  }
  arrastre = { tipo: 'orbita', x: e.clientX, y: e.clientY, puntero: e.pointerId, movido: false, seccion: m ? (m.userData.piezaId ? 'piezas' : m.userData.seccion) : null };
}

function moverPieza(a, dx, dy) {
  const p = P.modelo.receta.piezas.find((x) => x.id === piezaSel);
  if (!p) return;
  const s = a.espejo ? -1 : 1;
  if (modoPieza === 'mover') {
    const escalaPx = (2 * orb.dist * Math.tan((camara.fov * RAD) / 2)) / $('#tZona').clientHeight;
    const derecha = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 0), arriba = new THREE.Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
    const padre = a.malla.parent;
    const w0 = a.malla.getWorldPosition(new THREE.Vector3());
    const w1 = w0.clone().add(derecha.multiplyScalar(dx * escalaPx)).add(arriba.multiplyScalar(-dy * escalaPx));
    const d = padre.worldToLocal(w1).sub(padre.worldToLocal(w0.clone()));
    p.pos[0] += d.x * s; p.pos[1] += d.y; p.pos[2] += d.z;
  } else if (modoPieza === 'girar') { p.rot[0] += dy * 0.6; p.rot[1] += dx * 0.6 * s; }
  else if (modoPieza === 'escalar') { const k = Math.exp(-dy * 0.006); p.esc = p.esc.map((v) => Math.max(0.002, v * k)); }
  else { const i = { x: 0, y: 1, z: 2 }[modoPieza]; p.esc[i] = Math.max(0.002, p.esc[i] * Math.exp((dx - dy) * 0.006)); }
  // actualizar en vivo las mallas de la pieza (y su copia en espejo) sin reconstruir todo
  for (const m of piezasMallas) {
    if (m.userData.piezaId !== p.id) continue;
    const sm = m.userData.espejo ? -1 : 1;
    m.position.set(p.pos[0] * sm, p.pos[1], p.pos[2]);
    m.rotation.set(p.rot[0] * RAD, p.rot[1] * RAD * sm, p.rot[2] * RAD * sm);
    m.scale.set(...p.esc);
  }
  pedirRender();
}

// --- controles de cada pestaña
const HUESOS_PIEZA = [['Head', 'Cabeza'], ['Neck', 'Cuello'], ['Chest', 'Pecho'], ['Spine', 'Cintura'], ['Hips', 'Cadera'], ['LeftArm', 'Brazo izq.'], ['LeftForeArm', 'Antebrazo izq.'], ['LeftHand', 'Mano izq.'], ['RightHand', 'Mano der.'], ['LeftUpLeg', 'Muslo izq.'], ['LeftLeg', 'Pierna izq.'], ['LeftFoot', 'Pie izq.']];
function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }

function control(cont, tipo, etiqueta, obj, clave, extra = {}) {
  if (tipo === 'deslizador') {
    const { min, max, paso = 0.01, fmt = (v) => v.toFixed(2) } = extra;
    const l = el(`<label class="ajuste">${etiqueta} <span></span><input type="range" min="${min}" max="${max}" step="${paso}"></label>`);
    const inp = l.querySelector('input'), sp = l.querySelector('span');
    inp.value = obj[clave]; sp.textContent = fmt(+obj[clave]);
    inp.addEventListener('input', () => cambiar(() => { obj[clave] = +inp.value; sp.textContent = fmt(+inp.value); }, 'receta:' + clave));
    cont.appendChild(l);
  } else if (tipo === 'chips') {
    if (etiqueta) cont.appendChild(el(`<h4>${etiqueta}</h4>`));
    const d = el('<div class="chips envolver"></div>');
    for (const [v, n] of extra.opciones) {
      const b = el(`<button>${n}</button>`);
      b.classList.toggle('activo', obj[clave] === v);
      b.addEventListener('click', () => { cambiar(() => { obj[clave] = v; }, `receta:${clave}`); [...d.children].forEach((x) => x.classList.toggle('activo', x === b)); extra.despues?.(); vibrar(); });
      d.appendChild(b);
    }
    cont.appendChild(d);
  } else if (tipo === 'color') {
    cont.appendChild(el(`<h4>${etiqueta}</h4>`));
    const d = el('<div class="muestras"></div>');
    const marcar = () => [...d.querySelectorAll('button')].forEach((b) => b.classList.toggle('activo', b.dataset.c === obj[clave]));
    for (const c of extra.paleta) {
      const b = el(`<button data-c="${c}" style="background:${c}"></button>`);
      b.addEventListener('click', () => { cambiar(() => { obj[clave] = c; }, 'receta:color'); marcar(); vibrar(); });
      d.appendChild(b);
    }
    const inp = el(`<input type="color" value="${obj[clave]}" title="Otro color">`);
    inp.addEventListener('input', () => { cambiar(() => { obj[clave] = inp.value; }, 'receta:color'); marcar(); });
    d.appendChild(inp);
    marcar();
    cont.appendChild(d);
  } else if (tipo === 'interruptor') {
    const l = el(`<label class="interruptor"><input type="checkbox"> ${etiqueta}</label>`);
    const inp = l.querySelector('input'); inp.checked = !!obj[clave];
    inp.addEventListener('change', () => cambiar(() => { obj[clave] = inp.checked; }, 'receta:' + clave));
    cont.appendChild(l);
  }
}

function pintarPestana() {
  const cont = $('#tContenido');
  if (!cont || !esCreado()) return;
  cont.innerHTML = '';
  $$('#tPestanas button').forEach((b) => b.classList.toggle('activo', b.dataset.pestana === pestana));
  const R = P.modelo.receta;
  if (pestana === 'personaje') {
    cont.appendChild(el('<p class="ayuda">Empieza con un personaje listo o uno al azar y luego cambia lo que quieras en las demás pestañas. Toca una parte del personaje para ir directo a su pestaña.</p>'));
    const d = el('<div class="presets"></div>');
    for (const [k, pr] of Object.entries(PRESETS)) {
      const b = el(`<button>${pr.nombre}</button>`);
      b.addEventListener('click', () => { apuntar(); P.modelo.receta = structuredClone(pr.receta); P.modelo.receta.piezas = R.piezas; reconstruir(true); programarGuardado(); vibrar('media'); emitir('preset'); });
      d.appendChild(b);
    }
    const az = el('<button class="azar">🎲 Al azar</button>');
    az.addEventListener('click', () => { apuntar(); const n = recetaAlAzar(); n.piezas = R.piezas; P.modelo.receta = n; reconstruir(true); programarGuardado(); vibrar('media'); emitir('azar'); });
    d.appendChild(az);
    cont.appendChild(d);
    control(cont, 'deslizador', 'Proporción (cabezas de alto)', R.cuerpo, 'cabezas', { min: 2.2, max: 8, paso: 0.1, fmt: (v) => `${v.toFixed(1)} · ${v < 3.6 ? 'chibi' : v < 5.6 ? 'juvenil' : v < 7 ? 'anime' : 'estilizado'}` });
    control(cont, 'deslizador', 'Altura', R.cuerpo, 'altura', { min: 0.8, max: 2.1, fmt: (v) => v.toFixed(2) + ' m' });
    control(cont, 'color', 'Piel', R.cuerpo, 'piel', { paleta: PALETAS.piel });
  } else if (pestana === 'cuerpo') {
    for (const [k, n, min, max] of [['cabeza', 'Tamaño de cabeza', 0.75, 1.35], ['hombros', 'Hombros', 0.7, 1.5], ['pecho', 'Pecho', 0, 1], ['cintura', 'Cintura', 0.7, 1.4], ['cadera', 'Cadera', 0.7, 1.5], ['brazos', 'Largo de brazos', 0.8, 1.2], ['piernas', 'Largo de piernas', 0.8, 1.25]])
      control(cont, 'deslizador', n, R.cuerpo, k, { min, max });
  } else if (pestana === 'cara') {
    control(cont, 'chips', 'Expresión', R.cara, 'expresion', { opciones: OPCIONES.expresion });
    control(cont, 'chips', 'Ojos', R.cara, 'ojos', { opciones: OPCIONES.ojos });
    control(cont, 'color', 'Color de ojos', R.cara, 'colorOjos', { paleta: PALETAS.ojos });
    control(cont, 'deslizador', 'Tamaño de ojos', R.cara, 'tamOjos', { min: 0.6, max: 1.5 });
    control(cont, 'deslizador', 'Separación', R.cara, 'separacion', { min: 0.75, max: 1.3 });
    control(cont, 'deslizador', 'Altura de ojos', R.cara, 'alturaOjos', { min: -1, max: 1 });
    control(cont, 'chips', 'Boca', R.cara, 'boca', { opciones: OPCIONES.boca });
    control(cont, 'interruptor', 'Cejas', R.cara, 'cejas');
    control(cont, 'interruptor', 'Rubor en las mejillas', R.cara, 'rubor');
    control(cont, 'interruptor', 'Nariz (punto)', R.cara, 'nariz');
  } else if (pestana === 'pelo') {
    control(cont, 'chips', 'Peinado', R.pelo, 'estilo', { opciones: OPCIONES.pelo });
    control(cont, 'color', 'Color', R.pelo, 'color', { paleta: PALETAS.pelo });
    control(cont, 'deslizador', 'Volumen', R.pelo, 'volumen', { min: 0.85, max: 1.35 });
    control(cont, 'deslizador', 'Largo', R.pelo, 'largo', { min: 0.5, max: 1.6 });
    control(cont, 'interruptor', 'Flequillo', R.pelo, 'flequillo');
  } else if (pestana === 'ropa') {
    const repintar = () => pintarPestana();
    control(cont, 'chips', 'Arriba', R.ropa, 'arriba', { opciones: OPCIONES.arriba, despues: repintar });
    control(cont, 'color', 'Color de arriba', R.ropa, 'colorArriba', { paleta: PALETAS.ropa });
    if (R.ropa.arriba !== 'vestido') {
      control(cont, 'chips', 'Abajo', R.ropa, 'abajo', { opciones: OPCIONES.abajo, despues: repintar });
      control(cont, 'color', 'Color de abajo', R.ropa, 'colorAbajo', { paleta: PALETAS.ropa });
    }
    if (R.ropa.abajo === 'falda' || R.ropa.arriba === 'vestido') control(cont, 'deslizador', 'Largo de falda', R.ropa, 'largoFalda', { min: 0.5, max: 2.2 });
    control(cont, 'chips', 'Cuello', R.ropa, 'cuello', { opciones: OPCIONES.cuello });
    control(cont, 'color', 'Color de detalles (cuello, lazos, chaqueta)', R.ropa, 'colorDetalle', { paleta: PALETAS.ropa });
    control(cont, 'chips', 'Calzado', R.ropa, 'zapatos', { opciones: OPCIONES.zapatos });
    control(cont, 'color', 'Color del calzado', R.ropa, 'colorZapatos', { paleta: PALETAS.ropa });
  } else if (pestana === 'extras') {
    cont.appendChild(el('<h4>Toca para ponerlos o quitarlos</h4>'));
    const d = el('<div class="chips envolver"></div>');
    for (const [v, n] of OPCIONES.extras) {
      const b = el(`<button>${n}</button>`);
      b.classList.toggle('activo', R.extras.includes(v));
      b.addEventListener('click', () => { cambiar((r) => { r.extras = r.extras.includes(v) ? r.extras.filter((x) => x !== v) : [...r.extras, v]; }, 'extra'); b.classList.toggle('activo'); vibrar(); });
      d.appendChild(b);
    }
    cont.appendChild(d);
    control(cont, 'color', 'Color de los accesorios', R, 'colorExtras', { paleta: PALETAS.ropa });
  } else if (pestana === 'piezas') {
    const p = R.piezas.find((x) => x.id === piezaSel);
    if (p) {
      cont.appendChild(el(`<h4>Pieza elegida: ${(OPCIONES.formas.find(([f]) => f === p.forma) || [, p.forma])[1]}</h4>`));
      control(cont, 'color', 'Color de la pieza', p, 'color', { paleta: [...new Set([...PALETAS.ropa, ...PALETAS.pelo])] });
      control(cont, 'interruptor', 'Simetría (copia en el otro lado)', p, 'espejo');
      cont.appendChild(el('<h4>Pegada al hueso</h4>'));
      const dh = el('<div class="chips envolver"></div>');
      for (const [v, n] of HUESOS_PIEZA) {
        const b = el(`<button>${n}</button>`);
        b.classList.toggle('activo', p.hueso === v);
        b.addEventListener('click', () => {
          // cambiar de hueso sin que la pieza salte de sitio
          reposo();
          const m = piezasMallas.find((x) => x.userData.piezaId === p.id && !x.userData.espejo);
          const destino = porId.get(v)?.obj;
          if (m && destino) {
            const mundo = m.matrixWorld.clone(), local = destino.matrixWorld.clone().invert().multiply(mundo);
            const pos = new THREE.Vector3(), q = new THREE.Quaternion(), esc = new THREE.Vector3();
            local.decompose(pos, q, esc);
            const e = new THREE.Euler().setFromQuaternion(q);
            cambiar(() => { p.hueso = v; p.pos = pos.toArray(); p.rot = [e.x / RAD, e.y / RAD, e.z / RAD]; p.esc = esc.toArray(); }, 'pieza:hueso');
          } else cambiar(() => { p.hueso = v; }, 'pieza:hueso');
          pintarPestana();
        });
        dh.appendChild(b);
      }
      cont.appendChild(dh);
      const acciones = el('<div class="fila-botones"><button class="boton">Duplicar</button><button class="boton peligro">Borrar</button></div>');
      acciones.children[0].addEventListener('click', () => { const n = { ...structuredClone(p), id: Math.random().toString(36).slice(2, 9) }; n.pos[0] += R.cuerpo.altura * 0.03; cambiar((r) => r.piezas.push(n)); piezaSel = n.id; pintarPestana(); });
      acciones.children[1].addEventListener('click', () => { cambiar((r) => { r.piezas = r.piezas.filter((x) => x.id !== p.id); }); piezaSel = null; pintarPestana(); actualizarModosPieza(); });
      cont.appendChild(acciones);
    }
    if (R.piezas.length) {
      cont.appendChild(el('<h4>Tus piezas</h4>'));
      const l = el('<div class="lista-piezas"></div>');
      R.piezas.forEach((p, i) => {
        const b = el(`<button><i style="background:${p.color}"></i>${(OPCIONES.formas.find(([f]) => f === p.forma) || [, p.forma])[1]} ${i + 1}</button>`);
        b.classList.toggle('activo', p.id === piezaSel);
        b.addEventListener('click', () => { piezaSel = p.id; pintarPestana(); actualizarModosPieza(); enfocarPieza(p.id); });
        l.appendChild(b);
      });
      cont.appendChild(l);
    }
    if (!piezaSel) cont.appendChild(el('<p class="ayuda">Modela lo que no venga hecho (orejas, armaduras, peinados especiales, armas) con formas simples. Cada pieza se pega a un hueso, así que se mueve al animar. Toca una pieza en el dibujo para elegirla y arrástrala.</p>'));
    cont.appendChild(el('<h4>Agregar una forma</h4>'));
    const d = el('<div class="chips envolver"></div>');
    for (const [v, n] of OPCIONES.formas) {
      const b = el(`<button>+ ${n}</button>`);
      b.addEventListener('click', () => {
        const hueso = P.modelo.receta.piezas.find((x) => x.id === piezaSel)?.hueso || 'Head';
        // tamaño de una cabeza: la pieza nueva sale encima de la cabeza (o delante del hueso), nunca escondida dentro
        const hH = (R.cuerpo.altura / Math.max(2.2, R.cuerpo.cabezas)) * R.cuerpo.cabeza;
        const p = piezaNueva(v, hueso, '#f2d16b');
        p.pos = hueso === 'Head' ? [0, hH * 1.12, 0] : [0, 0, hH * 0.55];
        p.esc = [hH * 0.32, hH * 0.32, hH * 0.32];
        cambiar((r) => { r.piezas.push(p); }, 'pieza:nueva');
        piezaSel = p.id; modoPieza = 'mover'; pintarPestana(); actualizarModosPieza(); vibrar(); enfocarPieza(p.id);
        avisar('Pieza agregada. Arrástrala; arriba eliges mover, girar, escalar o estirar.', 3500);
      });
      d.appendChild(b);
    }
    cont.appendChild(d);
  } else if (pestana === 'estilo') {
    control(cont, 'interruptor', 'Sombreado anime (toon)', R.estilo, 'toon');
    control(cont, 'chips', 'Tonos de sombra', R.estilo, 'tonos', { opciones: [[2, '2 tonos (más plano)'], [3, '3 tonos']] });
    control(cont, 'interruptor', 'Contorno negro', R.estilo, 'contorno');
    control(cont, 'deslizador', 'Grosor del contorno', R.estilo, 'grosor', { min: 0.3, max: 2.5 });
    control(cont, 'chips', 'Calidad (más calidad = más triángulos)', R.estilo, 'calidad', { opciones: OPCIONES.calidad });
    cont.appendChild(el(`<div id="tTriangulos" class="contador"><b>${triangulos.toLocaleString('es')}</b> triángulos</div>`));
    const l = el('<label class="interruptor"><input type="checkbox"> Exportar más ligero (une las piezas de cada hueso)</label>');
    l.querySelector('input').checked = P.modelo.optimizar !== false;
    l.querySelector('input').addEventListener('change', (e) => { P.modelo.optimizar = e.target.checked; programarGuardado(); });
    cont.appendChild(l);
    cont.appendChild(el('<p class="ayuda">El contorno y el sombreado toon se ven en los GIF, vídeos y sprites. En el GLB se exportan colores normales (el contorno se vería raro en otros motores); en tu juego puedes activar el toon con el código de la hoja de exportar.</p>'));
  }
}

function conectarModelar() {
  $$('#tModoT button').forEach((b) => b.addEventListener('click', () => { pararReproduccion(); ponerModoT(b.dataset.modot); vibrar(); }));
  $$('#tPestanas button').forEach((b) => b.addEventListener('click', () => { cambiarPestana(b.dataset.pestana); vibrar(); }));
  $$('#tModosPieza button').forEach((b) => b.addEventListener('click', () => { modoPieza = b.dataset.mp; actualizarModosPieza(); vibrar(); emitir('modoPieza:' + modoPieza); }));
}

// ======================================================================
// Herramientas de pose (inspiradas en apps de referencia como Easy Pose):
// biblioteca de poses, poses guardadas, espejo, giro preciso con deslizadores y manos.
// Los giros se dan en ejes del mundo con el personaje en reposo mirando a +Z (su izquierda es +X).
// ======================================================================
const giroMundo = (h, d) => {
  const R = new THREE.Quaternion()
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (d.y || 0) * RAD))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (d.x || 0) * RAD))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (d.z || 0) * RAD));
  return h.restoMundo.clone().invert().multiply(R).multiply(h.restoMundo);
};
// Los modelos estilo Mixamo vienen en T-pose (brazos en cruz). Las poses y movimientos están pensados con
// brazos y piernas hacia abajo, así que se calcula la corrección de cada extremidad y se compone con los giros
// de sus hijos (X = Cp⁻¹·R·Cp·Cpropia), para que un codo doble igual en cualquier modelo.
let correcciones = null;
function calcularCorrecciones() {
  correcciones = new Map();
  const abajo = new THREE.Vector3(0, -1, 0), I = new THREE.Quaternion();
  const acc = new Map();
  for (const h of huesos) {
    const pa = acc.get(porObjeto.get(h.obj.parent)) || I;
    let propia = I;
    const base = (h.rol || '').replace(/[DI]$/, '');
    if (base === 'brazo' || base === 'muslo') {
      const hijo = h.obj.children.find((c) => porObjeto.has(c));
      if (hijo) {
        const a = h.obj.getWorldPosition(new THREE.Vector3()), b = hijo.getWorldPosition(new THREE.Vector3());
        const dir = b.sub(a).normalize();
        const objetivo = base === 'brazo' ? new THREE.Vector3(Math.sign(dir.x) * 0.2, -1, 0).normalize() : abajo;
        if (dir.angleTo(objetivo) > 25 * RAD) propia = new THREE.Quaternion().setFromUnitVectors(dir, objetivo);
      }
    }
    correcciones.set(h, { pa, propia });
    acc.set(h, pa.clone().multiply(propia));
  }
}
// giro de la pose (ejes del mundo, personaje neutro) convertido para este hueso concreto
function giroPose(h, d) {
  const R = new THREE.Quaternion()
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (d.y || 0) * RAD))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (d.x || 0) * RAD))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (d.z || 0) * RAD));
  if (!correcciones) calcularCorrecciones();
  const c = correcciones.get(h);
  const X = c ? c.pa.clone().invert().multiply(R).multiply(c.pa).multiply(c.propia) : R;
  return h.restoMundo.clone().invert().multiply(X).multiply(h.restoMundo);
}
// pose simétrica: s(rol) devuelve el giro del lado izquierdo; el derecho se refleja
const sim = (o) => { const r = {}; for (const [k, d] of Object.entries(o)) { r[k + 'I'] = d; r[k + 'D'] = { x: d.x, y: d.y && -d.y, z: d.z && -d.z }; } return r; };
export const POSES_3D = {
  reposo: { nombre: 'Reposo', grupo: 'Básicas', p: {} },
  tpose: { nombre: 'T-pose', grupo: 'Básicas', p: sim({ brazo: { z: 80 } }) },
  apose: { nombre: 'A-pose', grupo: 'Básicas', p: sim({ brazo: { z: 40 } }) },
  caminar: { nombre: 'Paso al caminar', grupo: 'Movimiento', p: { musloI: { x: -25 }, piernaI: { x: 10 }, musloD: { x: 20 }, piernaD: { x: 30 }, brazoI: { x: 20 }, brazoD: { x: -20 }, ...sim({ antebrazo: { x: -15 } }) } },
  correr: { nombre: 'Correr', grupo: 'Movimiento', p: { musloI: { x: -60 }, piernaI: { x: 40 }, musloD: { x: 30 }, piernaD: { x: 85 }, brazoI: { x: 45 }, brazoD: { x: -45 }, ...sim({ antebrazo: { x: -85 } }), columna: { x: 12 } } },
  saltar: { nombre: 'Salto de alegría', grupo: 'Movimiento', p: { ...sim({ brazo: { z: 150 }, antebrazo: { z: 10 } }), musloI: { x: -40 }, piernaI: { x: 80 }, cadera: { dy: 0.12 }, cabeza: { x: -10 } } },
  patada: { nombre: 'Patada', grupo: 'Acción', p: { musloD: { x: -90 }, piernaD: { x: 10 }, ...sim({ brazo: { z: 50 } }), columna: { x: -10 }, musloI: { x: 5 } } },
  guardia: { nombre: 'Guardia de pelea', grupo: 'Acción', p: { musloI: { x: -20 }, musloD: { x: 15 }, ...sim({ pierna: { x: 20 }, brazo: { x: -60, z: 20 }, antebrazo: { x: -110 } }), cadera: { dy: -0.04 }, columna: { y: -20 }, cabeza: { y: 15 } } },
  punetazo: { nombre: 'Puñetazo', grupo: 'Acción', p: { brazoD: { x: -85 }, antebrazoD: { x: -5 }, brazoI: { x: -60, z: 15 }, antebrazoI: { x: -110 }, columna: { y: 25 }, musloI: { x: -25 }, piernaI: { x: 20 }, musloD: { x: 15 }, piernaD: { x: 10 } } },
  sentado: { nombre: 'Sentado', grupo: 'Quieto', p: { ...sim({ muslo: { x: -90 }, pierna: { x: 90 }, brazo: { x: -15 }, antebrazo: { x: -50 } }), cadera: { dy: -0.25 } } },
  agachado: { nombre: 'Agachado', grupo: 'Quieto', p: { ...sim({ muslo: { x: -100 }, pierna: { x: 125 }, pie: { x: -30 }, brazo: { x: -30 }, antebrazo: { x: -40 } }), cadera: { dy: -0.28 }, columna: { x: 25 }, cabeza: { x: -15 } } },
  pensar: { nombre: 'Pensando', grupo: 'Expresivas', p: { brazoD: { x: -30, z: -10 }, antebrazoD: { x: -140 }, brazoI: { x: -20 }, antebrazoI: { x: -75 }, cabeza: { x: 10, z: 6 } } },
  saludar: { nombre: 'Saludar', grupo: 'Expresivas', p: { brazoD: { z: -150 }, antebrazoD: { z: -20 }, cabeza: { z: 5 } } },
  senalar: { nombre: 'Señalar', grupo: 'Expresivas', p: { brazoD: { x: -90 }, antebrazoD: { x: -5 }, columna: { y: 8 }, cabeza: { y: 5 } } },
  victoria: { nombre: 'Victoria', grupo: 'Expresivas', p: { brazoD: { z: -165 }, antebrazoD: { z: -10 }, brazoI: { z: 25 }, cabeza: { x: -12 } } },
  triste: { nombre: 'Triste', grupo: 'Expresivas', p: { cabeza: { x: 30 }, cuello: { x: 10 }, columna: { x: 15 }, ...sim({ hombro: { z: -8 }, brazo: { x: 5 } }) } },
  caer: { nombre: 'Tropezar', grupo: 'Expresivas', p: { columna: { x: 30 }, ...sim({ brazo: { z: 100 } }), musloI: { x: -50 }, piernaI: { x: 60 }, musloD: { x: 20 }, cabeza: { x: -20 } } },
  relajado: { nombre: 'De pie, relajado', grupo: 'Quieto', p: { columna: { z: 4 }, cabeza: { z: -4 }, musloD: { x: -6 }, piernaD: { x: 8 }, ...sim({ brazo: { x: 6, z: 6 }, antebrazo: { x: -12 } }) } },
  heroica: { nombre: 'Pose heroica', grupo: 'Quieto', p: { ...sim({ muslo: { z: 12 }, brazo: { z: 18 }, antebrazo: { x: -20 } }), columna: { x: -6 }, cabeza: { x: -8 } } },
  brazosCruzados: { nombre: 'Brazos cruzados', grupo: 'Expresivas', p: { ...sim({ brazo: { x: -35, z: -30 }, antebrazo: { x: -20, y: -80 } }), cabeza: { x: -4 } } },
  manosCadera: { nombre: 'Manos en la cadera', grupo: 'Expresivas', p: { ...sim({ brazo: { z: 35 }, antebrazo: { x: -20, y: -60 } }), cabeza: { z: 4 } } },
  encoger: { nombre: 'Encogerse de hombros', grupo: 'Expresivas', p: { ...sim({ hombro: { z: 12 }, brazo: { z: 30 }, antebrazo: { x: -60 } }), cabeza: { z: 8 } } },
  suplicar: { nombre: 'Suplicar', grupo: 'Expresivas', p: { ...sim({ brazo: { x: -55, z: -10 }, antebrazo: { x: -60, y: -70 } }), columna: { x: 10 }, cabeza: { x: 12 } } },
  susto: { nombre: 'Susto', grupo: 'Expresivas', p: { ...sim({ brazo: { x: -20, z: 40 }, antebrazo: { x: -100 }, muslo: { x: -10 }, pierna: { x: 15 } }), columna: { x: -10 }, cabeza: { x: -12 } } },
  cansado: { nombre: 'Cansado', grupo: 'Expresivas', p: { columna: { x: 32 }, cuello: { x: 12 }, cabeza: { x: 18 }, ...sim({ hombro: { z: -10 }, brazo: { x: 12 } }), musloI: { x: -6 }, piernaI: { x: 12 }, musloD: { x: -6 }, piernaD: { x: 12 } } },
  celebrar: { nombre: 'Celebrar con los dos brazos', grupo: 'Expresivas', p: { ...sim({ brazo: { z: 160 }, antebrazo: { z: 8 } }), cabeza: { x: -14 }, columna: { x: -6 } } },
  aplaudir: { nombre: 'Aplaudir', grupo: 'Acción', p: { ...sim({ brazo: { x: -80, z: -5 }, antebrazo: { x: 0, y: -70 } }) } },
};

function aplicarPoseLista(clave) {
  const pose = POSES_3D[clave];
  const conRol = huesos.filter((h) => h.rol);
  if (!conRol.length) { avisar('Este modelo no tiene huesos reconocidos (cadera, brazos, piernas…). Prueba «Mis poses» o el giro preciso.', 4000); return; }
  apuntar();
  for (const h of conRol) {
    const d = pose.p[h.rol] || {};
    h.obj.quaternion.copy(h.resto).multiply(clave === 'reposo' ? new THREE.Quaternion() : giroPose(h, d));
    h.obj.position.copy(h.restoPos);
    if (d.dy && h.obj.parent) {
      h.obj.parent.updateMatrixWorld(true);
      const m = h.obj.parent.localToWorld(h.restoPos.clone()).add(new THREE.Vector3(0, d.dy * tamModelo, 0));
      h.obj.position.copy(h.obj.parent.worldToLocal(m));
    }
    ponerClave(h, f, !!d.dy || h.esRaiz);
  }
  todo(); programarGuardado(); vibrar('media');
  avisar(`Pose «${pose.nombre}» en el fotograma ${f + 1}. Retócala tocando las articulaciones.`, 3000);
  emitir('pose3d:lista');
}

// giro de cada hueso respecto a su reposo, en ejes del mundo (sirve para guardar, espejar y pasar a otro modelo)
const deltaMundo = (h) => h.restoMundo.clone().multiply(h.resto.clone().invert().multiply(h.obj.quaternion)).multiply(h.restoMundo.clone().invert());
const desdeDeltaMundo = (h, R) => h.resto.clone().multiply(h.restoMundo.clone().invert().multiply(R).multiply(h.restoMundo));

function poseEspejo() {
  aplicarPose(f);
  const pares = new Map();
  const nombreOpuesto = (n) => n.replace(/Left|Right|left|right|_L\b|_R\b|\.L$|\.R$|Izq|Der|izq|der/g, (m) => ({ Left: 'Right', Right: 'Left', left: 'right', right: 'left', _L: '_R', _R: '_L', '.L': '.R', '.R': '.L', Izq: 'Der', Der: 'Izq', izq: 'der', der: 'izq' }[m]));
  const porNombre = new Map(huesos.map((h) => [h.nombre, h]));
  for (const h of huesos) { const o = porNombre.get(nombreOpuesto(h.nombre)); pares.set(h, o && o !== h ? o : h); }
  const antes = new Map(huesos.map((h) => [h, { R: deltaMundo(h), p: h.obj.position.clone().sub(h.restoPos) }]));
  apuntar();
  for (const h of huesos) {
    if (h.id === '__modelo') continue;
    const { R, p } = antes.get(pares.get(h));
    const Rm = new THREE.Quaternion(R.x, -R.y, -R.z, R.w); // reflejo respecto al plano YZ
    h.obj.quaternion.copy(desdeDeltaMundo(h, Rm));
    h.obj.position.copy(h.restoPos).add(new THREE.Vector3(-p.x, p.y, p.z));
    ponerClave(h, f, h.esRaiz);
  }
  todo(); programarGuardado(); vibrar('media');
  avisar('Pose en espejo: izquierda y derecha intercambiadas', 2500);
  emitir('pose3d:espejo');
}

// ---- mis poses (en este teléfono; se aplican a cualquier modelo con huesos del mismo nombre o rol)
const CLAVE_POSES = 'animador.poses3d';
const leerMisPoses = () => { try { const l = JSON.parse(localStorage.getItem(CLAVE_POSES) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
async function guardarMiPose() {
  const n = await ui.pedirTexto('Nombre de la pose', 'Mi pose ' + (leerMisPoses().length + 1));
  if (!n) return;
  aplicarPose(f);
  const huesosP = {};
  for (const h of huesos) {
    if (h.id === '__modelo') continue;
    const R = deltaMundo(h), p = h.obj.position.clone().sub(h.restoPos).divideScalar(tamModelo);
    if (Math.abs(R.w) > 0.99999 && p.lengthSq() < 1e-10) continue;
    huesosP[h.nombre] = { rol: h.rol, q: R.toArray().map((v) => +v.toFixed(5)), p: p.lengthSq() > 1e-10 ? p.toArray().map((v) => +v.toFixed(5)) : undefined };
  }
  const lista = leerMisPoses();
  lista.unshift({ nombre: n.slice(0, 40), fecha: Date.now(), huesos: huesosP });
  localStorage.setItem(CLAVE_POSES, JSON.stringify(lista.slice(0, 96)));
  pintarHojaPose(); avisar('Pose guardada en «Mis poses»'); emitir('pose3d:guardar');
}
function aplicarMiPose(pose) {
  const porRol = new Map(Object.values(pose.huesos).filter((x) => x.rol).map((x) => [x.rol, x]));
  apuntar();
  let n = 0;
  for (const h of huesos) {
    if (h.id === '__modelo') continue;
    const d = pose.huesos[h.nombre] || (h.rol && porRol.get(h.rol));
    if (!d || !Array.isArray(d.q) || d.q.length !== 4 || !d.q.every(Number.isFinite)) { h.obj.quaternion.copy(h.resto); h.obj.position.copy(h.restoPos); ponerClave(h, f, h.esRaiz); continue; }
    h.obj.quaternion.copy(desdeDeltaMundo(h, new THREE.Quaternion().fromArray(d.q).normalize()));
    h.obj.position.copy(h.restoPos);
    if (Array.isArray(d.p) && d.p.every(Number.isFinite)) h.obj.position.add(new THREE.Vector3().fromArray(d.p).multiplyScalar(tamModelo));
    ponerClave(h, f, h.esRaiz || !!d.p); n++;
  }
  todo(); programarGuardado();
  avisar(n ? `«${pose.nombre}» aplicada a ${n} huesos` : 'Ningún hueso de este modelo coincide con esa pose', 2500);
}

// ---- giro preciso del hueso elegido
let baseGiro = null;
function deslizadorGiro(eje, cont) {
  const l = document.createElement('label'); l.className = 'ajuste';
  l.innerHTML = `Giro ${eje.toUpperCase()} <span>0°</span><input type="range" min="-180" max="180" value="0">`;
  const inp = l.querySelector('input'), val = l.querySelector('span');
  inp.addEventListener('pointerdown', () => { const h = porId.get(sel); if (!h) return; aplicarPose(f); apuntar(); baseGiro = { h, q: h.obj.quaternion.clone(), x: 0, y: 0, z: 0 }; });
  inp.addEventListener('input', () => {
    if (!baseGiro) return;
    baseGiro[eje] = +inp.value; val.textContent = inp.value + '°';
    const { h, q } = baseGiro;
    h.obj.quaternion.copy(q).multiply(giroMundo(h, { x: baseGiro.x, y: baseGiro.y, z: baseGiro.z }));
    ponerClave(h, f, h.esRaiz); pedirRender();
  });
  inp.addEventListener('change', () => { textos(); pintarLinea(); programarGuardado(); emitir('pose3d:giro'); });
  cont.appendChild(l);
}

// giro local de un dedo para curvarlo «g» grados desde su reposo (la palma mira hacia el cuerpo); null si no se puede calcular
function giroDedo(m, d, g, senalar = false) {
  const pm = m.obj.getWorldPosition(new THREE.Vector3()), pd = d.obj.getWorldPosition(new THREE.Vector3());
  const hijo = d.obj.children.find((c) => porObjeto.has(c));
  const dir = (hijo ? hijo.getWorldPosition(new THREE.Vector3()).sub(pd) : pd.clone().sub(d.obj.parent.getWorldPosition(new THREE.Vector3()))).normalize();
  const centro = raiz.getWorldPosition(new THREE.Vector3());
  const palma = new THREE.Vector3(centro.x - pm.x, 0, 0).normalize();
  if (!palma.lengthSq()) palma.set(0, 0, 1);
  const eje = dir.clone().cross(palma).normalize();
  if (!eje.lengthSq()) return null;
  const n = d.nombre.toLowerCase();
  const indice = /index|indice|índice/.test(n), pulgar = /thumb|pulgar/.test(n);
  let ang = g * (pulgar ? 0.45 : 1);
  if (senalar && indice) ang = 0;
  return desdeDeltaMundo(d, new THREE.Quaternion().setFromAxisAngle(eje, ang * RAD));
}
const GRADOS_RELAJADA = 22;
// ---- manos: cierra o abre los dedos que cuelgan de la mano (si el modelo los tiene)
function poseMano(tipo, lado) {
  aplicarPose(f);
  const manos = huesos.filter((h) => h.rol && h.rol.startsWith('mano') && (lado === 'ambas' || h.rol.endsWith(lado)));
  const dedos = [];
  for (const m of manos) m.obj.traverse((o) => { if (o !== m.obj && porObjeto.has(o)) dedos.push([m, porObjeto.get(o)]); });
  if (!dedos.length) { avisar('Este modelo no tiene huesos de dedos. Prueba con el robot o los personajes de la biblioteca.', 4000); return; }
  apuntar();
  const grados = { abierta: 0, relajada: GRADOS_RELAJADA, puno: 80, senalar: 80 }[tipo];
  for (const [m, d] of dedos) {
    const q = giroDedo(m, d, grados, tipo === 'senalar');
    if (!q) continue;
    d.obj.quaternion.copy(q); // desde el reposo del dedo
    ponerClave(d, f);
  }
  todo(); programarGuardado();
  avisar(`Mano ${{ abierta: 'abierta', relajada: 'relajada', puno: 'en puño', senalar: 'señalando' }[tipo]} (${dedos.length} huesos de dedos)`, 2500);
  emitir('pose3d:mano');
}

function pintarHojaPose() {
  const c = $('#tPoseCuerpo'); if (!c) return;
  c.innerHTML = '';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const ayudaP = (t) => { const p = el('p', 'ayuda'); p.textContent = t; return p; };
  const btn = (t, fn, cls = '') => { const b = el('button', 'boton ' + cls); b.textContent = t; b.addEventListener('click', fn); return b; };
  c.appendChild(ayudaP(`Se aplica en el fotograma ${f + 1} como clave. Funciona con modelos cuyos huesos reconoce la app (humanos estilo Mixamo, tu escultura con esqueleto humano, el muñeco).`));
  // v2: Rig (se guarda en el proyecto; en proyectos viejos empieza en OFF para no cambiar sus animaciones)
  {
    const rig = rigConf();
    const gr = el('div', 'grupo');
    gr.appendChild(el('b', '', 'Movimiento del esqueleto'));
    const chk = (texto, clave, ayuda) => {
      const l = el('label', 'interruptor'); l.innerHTML = `<input type="checkbox"> ${texto}`;
      const inp = l.querySelector('input'); inp.checked = !!rig[clave];
      inp.addEventListener('change', () => { rig[clave] = inp.checked; programarGuardado(); aplicarPose(f); pedirRender(); });
      gr.appendChild(l);
      if (ayuda) gr.appendChild(ayudaP(ayuda));
    };
    chk('Giro natural de brazos y piernas', 'nonRoll', 'Evita que brazos y piernas se retuerzan al girar (el padre toma el 40 % de la torsión).');
    chk('Mantener el volumen al doblar', 'correctivos', 'Al doblar mucho codo, rodilla, hombro o cadera, el hueso se alarga un poco (máx. 12 %) y se aplasta para conservar el volumen.');
    chk('Pies firmes en el suelo', 'footIK', 'Durante la reproducción los pies tocan el suelo y la cadera se ajusta. No actúa mientras arrastras un hueso.');
    const lr = el('label', 'ajuste');
    lr.innerHTML = `Cuánto reparte el giro <span>${Math.round(rig.reparto * 100)}%</span><input type="range" min="0" max="0.8" step="0.05" value="${rig.reparto}">`;
    lr.querySelector('input').addEventListener('input', (e) => { rig.reparto = +e.target.value; lr.querySelector('span').textContent = Math.round(rig.reparto * 100) + '%'; programarGuardado(); aplicarPose(f); pedirRender(); });
    gr.appendChild(lr);
    const hs = porId.get(sel);
    if (hs) {
      const lb = el('label', 'interruptor'); lb.innerHTML = `<input type="checkbox"> Curva en «${hs.nombre}»: dobla repartido en 3`;
      const ib = lb.querySelector('input'); ib.checked = !!rig.bendy[hs.id];
      ib.addEventListener('change', () => { if (ib.checked) rig.bendy[hs.id] = true; else delete rig.bendy[hs.id]; programarGuardado(); aplicarPose(f); pedirRender(); });
      gr.appendChild(lb);
    } else gr.appendChild(ayudaP('Toca una articulación para activar su curva.'));
    c.appendChild(gr);
  }
  const grupos = {};
  for (const [k, p] of Object.entries(POSES_3D)) (grupos[p.grupo] ||= []).push([k, p]);
  for (const [g, lista] of Object.entries(grupos)) {
    c.appendChild(el('div', 'campo', g));
    const fila = el('div', 'chips envolver t-poses');
    for (const [k, p] of lista) { const b = el('button'); b.textContent = p.nombre; b.dataset.pose = k; b.addEventListener('click', () => aplicarPoseLista(k)); fila.appendChild(b); }
    c.appendChild(fila);
  }
  const acciones = el('div', 'fila-botones');
  acciones.append(btn('Pose en espejo', poseEspejo), btn('Todo a reposo', () => aplicarPoseLista('reposo')), btn('Guardar esta pose', guardarMiPose, 'principal'));
  c.appendChild(acciones);
  const mias = leerMisPoses();
  c.appendChild(el('div', 'campo', `Mis poses (${mias.length})`));
  if (!mias.length) c.appendChild(ayudaP('Guarda tus poses para reutilizarlas en cualquier fotograma o en otro personaje.'));
  else {
    const fila = el('div', 'chips envolver t-poses');
    mias.forEach((p, i) => {
      const b = el('button'); b.textContent = p.nombre;
      b.addEventListener('click', () => aplicarMiPose(p));
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); ui.confirmar('¿Borrar la pose?', `«${p.nombre}» se borrará de «Mis poses».`).then((ok) => { if (ok) { const l = leerMisPoses(); l.splice(i, 1); localStorage.setItem(CLAVE_POSES, JSON.stringify(l)); pintarHojaPose(); } }); });
      fila.appendChild(b);
    });
    c.appendChild(fila);
    c.appendChild(ayudaP('Mantén pulsada una pose para borrarla.'));
  }
  const h = porId.get(sel);
  c.appendChild(el('div', 'campo', h ? `Giro preciso de «${h.nombre}»` : 'Giro preciso'));
  if (h) { const g = el('div', 'grupo'); ['x', 'y', 'z'].forEach((e) => deslizadorGiro(e, g)); g.appendChild(btn('Volver este hueso a su reposo', () => { apuntar(); h.obj.quaternion.copy(h.resto); h.obj.position.copy(h.restoPos); ponerClave(h, f, h.esRaiz); todo(); programarGuardado(); })); c.appendChild(g); }
  else c.appendChild(ayudaP('Toca una articulación del modelo y vuelve a abrir Poses para girarla con deslizadores, grado a grado.'));
  c.appendChild(el('div', 'campo', 'Manos'));
  const manos = el('div', 'chips envolver t-poses');
  for (const [t, n] of [['abierta', 'Abierta'], ['relajada', 'Relajada'], ['puno', 'Puño'], ['senalar', 'Señalar']]) {
    const b = el('button'); b.textContent = n; b.addEventListener('click', () => { const r = porId.get(sel)?.rol || ''; poseMano(t, r.endsWith('I') ? 'I' : r.endsWith('D') ? 'D' : 'ambas'); }); manos.appendChild(b);
  }
  c.appendChild(manos);
  c.appendChild(ayudaP('Se aplica a la mano del lado del hueso elegido (o a las dos). Solo en modelos con dedos.'));
}

// ======================================================================
// Escena: luz, contraluz, sombras, lente, estilo de vista y cámaras guardadas
// ======================================================================
const ESCENA_BASE = { angulo: 40, altura: 50, intensidad: 2.2, contraluz: 0.8, ambiente: 2.4, sombras: false, fov: 40, estilo: 'normal' };
const escenaConf = () => (P ? (P.escena = { ...ESCENA_BASE, ...(P.escena || {}) }) : ESCENA_BASE);
const ESTILOS = {
  normal: null,
  maniqui: new THREE.MeshStandardMaterial({ color: 0xbdbdc4, roughness: 0.85 }),
  silueta: new THREE.MeshBasicMaterial({ color: 0x111114 }),
  alambre: new THREE.MeshBasicMaterial({ color: 0x5cc8ff, wireframe: true }),
  dibujo: new THREE.MeshToonMaterial({ color: 0xf2efe8 }),
};
function materialEstilo() { return ESTILOS[escenaConf().estilo] || null; }
// el estilo cambia solo los materiales del modelo (no el suelo ni las ayudas)
let estiloPuesto = null;
function ponerEstiloModelo(m) {
  if (m === estiloPuesto && (!m || raiz?.userData.conEstilo)) return;
  raiz?.traverse((o) => {
    if (!o.isMesh || grupoAyudas.children.includes(o)) return;
    if (m) { if (!o.userData.matOriginal) o.userData.matOriginal = o.material; o.material = m; }
    else if (o.userData.matOriginal) { o.material = o.userData.matOriginal; delete o.userData.matOriginal; }
  });
  if (raiz) raiz.userData.conEstilo = !!m;
  estiloPuesto = m;
}
function aplicarEscena() {
  if (!sol) return;
  const e = escenaConf(), d = tamModelo * 3, a = e.angulo * RAD, al = e.altura * RAD;
  const c = orb.objetivo;
  sol.position.set(c.x + d * Math.cos(al) * Math.sin(a), c.y + d * Math.sin(al), c.z + d * Math.cos(al) * Math.cos(a));
  sol.target.position.copy(c); sol.intensity = e.intensidad;
  relleno.position.set(c.x - d * Math.sin(a), c.y + d * 0.3, c.z - d * Math.cos(a)); relleno.intensity = e.contraluz;
  hemi.intensity = e.ambiente;
  renderer.shadowMap.enabled = e.sombras; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sol.castShadow = e.sombras;
  if (e.sombras) {
    sol.shadow.mapSize.set(1024, 1024);
    const s = sol.shadow.camera, t = tamModelo * 1.2; s.left = -t; s.right = t; s.top = t; s.bottom = -t; s.near = 0.01; s.far = d * 3; s.updateProjectionMatrix();
    sol.shadow.bias = -0.0005;
  }
  raiz?.traverse((o) => { if (o.isMesh) { o.castShadow = e.sombras; o.receiveShadow = e.sombras; } });
  sueloSombras.visible = e.sombras && ayudas.suelo;
  renderer.shadowMap.needsUpdate = true;
  camara.fov = e.fov; camara.updateProjectionMatrix();
  escena.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  pedirRender();
}

// v2 (7): Looks NPR — cada preset pone estilo + toon/contorno + luz de una vez, con la luz de la
// escena (no se añade un segundo sistema de luces: los materiales responden a las luces que ya hay).
const LOOKS = {
  toon: { nombre: 'Toon', estilo: 'normal', toon: true, tonos: 3, contorno: true, grosor: 1, intensidad: 2.2, ambiente: 2.4, contraluz: 0.8, calidez: 0xffffff, rugosidad: 0 },
  manga: { nombre: 'Manga', estilo: 'normal', toon: true, tonos: 2, contorno: true, grosor: 2, intensidad: 2.8, ambiente: 1.6, contraluz: 0.6, calidez: 0xffffff, rugosidad: 0 },
  painterly: { nombre: 'Painterly', estilo: 'normal', toon: false, tonos: 3, contorno: false, grosor: 1, intensidad: 1.6, ambiente: 2.8, contraluz: 0.5, calidez: 0xffe8c8, rugosidad: 0.15 },
  dibujo: { nombre: 'Dibujo', estilo: 'dibujo', toon: false, tonos: 3, contorno: false, grosor: 1, intensidad: 2.2, ambiente: 2.4, contraluz: 0.8, calidez: 0xffffff, rugosidad: 0 },
};
function aplicarRugosidadLook(delta) {
  raiz?.traverse((o) => {
    if (!o.isMesh || !o.material || o.userData.esContorno) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m.roughness == null) continue;
      if (m.userData.rugOriginal == null) m.userData.rugOriginal = m.roughness;
      m.roughness = Math.min(1, m.userData.rugOriginal + delta);
      m.needsUpdate = true;
    }
  });
}
function aplicarLook(nombre) {
  const look = LOOKS[nombre];
  if (!look || !P) return;
  rigConf().look = nombre;
  const e = escenaConf();
  e.estilo = look.estilo; e.intensidad = look.intensidad; e.ambiente = look.ambiente; e.contraluz = look.contraluz;
  if (sol) sol.color.set(look.calidez);
  aplicarRugosidadLook(look.rugosidad);
  if (esCreado()) {
    // el toon/contorno del personaje creado vive en la receta: se reconstruye con esos valores
    const R = P.modelo.receta;
    R.estilo.toon = look.toon; R.estilo.tonos = look.tonos; R.estilo.contorno = look.contorno; R.estilo.grosor = look.grosor;
    reconstruir();
    if (look.rugosidad) setTimeout(() => aplicarRugosidadLook(look.rugosidad), 400); // tras la reconstrucción
  } else if (look.toon) {
    // en modelos importados no hay toon de receta: el estilo «Dibujo» es el equivalente en la vista
    e.estilo = 'dibujo';
  }
  aplicarEscena(); programarGuardado();
  avisar(`Look «${look.nombre}». El look se ve en GIF, vídeo y sprites; en el GLB se exportan los colores normales.`, 4000);
  emitir('escena3d:look');
}
function pintarHojaEscena() {
  const c = $('#tEscenaCuerpo'); if (!c) return;
  c.innerHTML = '';
  const e = escenaConf();
  const rango = (t, k, min, max, paso, fmt) => {
    const l = document.createElement('label'); l.className = 'ajuste';
    l.innerHTML = `${t} <span></span><input type="range" min="${min}" max="${max}" step="${paso}">`;
    const i = l.querySelector('input'), s = l.querySelector('span');
    i.value = e[k]; s.textContent = fmt(e[k]);
    i.addEventListener('input', () => { e[k] = +i.value; s.textContent = fmt(e[k]); aplicarEscena(); });
    i.addEventListener('change', () => { programarGuardado(); emitir('escena3d'); });
    c.appendChild(l);
  };
  const seg = (titulo, ops, k) => {
    const w = document.createElement('div'); w.className = 'grupo';
    const t = document.createElement('div'); t.className = 'campo'; t.textContent = titulo; w.appendChild(t);
    const s = document.createElement('div'); s.className = 'segmentos';
    for (const [n, v] of ops) { const b = document.createElement('button'); b.textContent = n; b.classList.toggle('activo', e[k] === v); b.addEventListener('click', () => { e[k] = v; [...s.children].forEach((x) => x.classList.toggle('activo', x === b)); aplicarEscena(); programarGuardado(); emitir('escena3d:' + v); }); s.appendChild(b); }
    w.appendChild(s); c.appendChild(w);
  };
  seg('Estilo de vista', [['Normal', 'normal'], ['Maniquí', 'maniqui'], ['Dibujo', 'dibujo'], ['Silueta', 'silueta'], ['Alambre', 'alambre']], 'estilo');
  const p = document.createElement('p'); p.className = 'ayuda'; p.textContent = 'Maniquí y Silueta son ideales como referencia para dibujar (también al exportar o calcar en 2D).'; c.appendChild(p);
  // v2 (7): fila de Looks
  {
    const looks = document.createElement('div'); looks.className = 'grupo';
    const tl = document.createElement('div'); tl.className = 'campo'; tl.textContent = 'Looks'; looks.appendChild(tl);
    const sl = document.createElement('div'); sl.className = 'segmentos';
    for (const [n, nombre] of [['toon', 'Toon'], ['manga', 'Manga'], ['painterly', 'Painterly'], ['dibujo', 'Dibujo']]) {
      const b = document.createElement('button'); b.textContent = nombre;
      b.classList.toggle('activo', (P.rig?.look || null) === n);
      b.addEventListener('click', () => { aplicarLook(n); pintarHojaEscena(); });
      sl.appendChild(b);
    }
    looks.appendChild(sl);
    const pl = document.createElement('p'); pl.className = 'ayuda';
    pl.textContent = 'El look (toon, contorno) se ve en GIF, vídeo y sprites. En el GLB se exportan los colores normales.';
    looks.appendChild(pl);
    c.appendChild(looks);
  }
  rango('Dirección de la luz', 'angulo', -180, 180, 1, (v) => v + '°');
  rango('Altura de la luz', 'altura', 5, 89, 1, (v) => v + '°');
  rango('Luz principal', 'intensidad', 0, 5, 0.1, (v) => v.toFixed(1));
  rango('Contraluz', 'contraluz', 0, 4, 0.1, (v) => v.toFixed(1));
  rango('Luz ambiente', 'ambiente', 0, 4, 0.1, (v) => v.toFixed(1));
  const somb = document.createElement('label'); somb.className = 'interruptor';
  somb.innerHTML = '<input type="checkbox"> Sombras reales (el modelo proyecta sombra en el suelo y sobre sí mismo)';
  somb.querySelector('input').checked = e.sombras;
  somb.querySelector('input').addEventListener('change', (ev) => { e.sombras = ev.target.checked; aplicarEscena(); programarGuardado(); emitir('escena3d'); });
  c.appendChild(somb);
  rango('Lente (ángulo de visión)', 'fov', 12, 110, 1, (v) => `${v}° · ${v < 25 ? 'teleobjetivo, sin deformar' : v > 70 ? 'gran angular, perspectiva exagerada' : 'normal'}`);
  // cámaras guardadas
  const t = document.createElement('div'); t.className = 'campo'; t.textContent = 'Cámaras guardadas'; c.appendChild(t);
  const fila = document.createElement('div'); fila.className = 'chips envolver t-poses';
  (P.vistas || []).forEach((v, i) => {
    const b = document.createElement('button'); b.textContent = v.nombre;
    b.addEventListener('click', () => { Object.assign(orb, { theta: v.theta, phi: v.phi, dist: v.dist, objetivo: new THREE.Vector3().fromArray(v.objetivo) }); e.fov = v.fov || e.fov; aplicarEscena(); });
    b.addEventListener('contextmenu', (ev) => { ev.preventDefault(); P.vistas.splice(i, 1); programarGuardado(); pintarHojaEscena(); });
    fila.appendChild(b);
  });
  const nueva = document.createElement('button'); nueva.textContent = '+ Guardar esta cámara';
  nueva.addEventListener('click', async () => {
    const n = await ui.pedirTexto('Nombre de la cámara', 'Cámara ' + ((P.vistas || []).length + 1)); if (!n) return;
    (P.vistas ||= []).push({ nombre: n.slice(0, 30), theta: orb.theta, phi: orb.phi, dist: orb.dist, objetivo: orb.objetivo.toArray(), fov: e.fov });
    programarGuardado(); pintarHojaEscena(); emitir('camara3d:guardar');
  });
  fila.appendChild(nueva); c.appendChild(fila);
  const p2 = document.createElement('p'); p2.className = 'ayuda'; p2.textContent = 'Guarda ángulos para volver siempre al mismo encuadre. Mantén pulsada una cámara para borrarla.'; c.appendChild(p2);
}


// ======================================================================
// Optimizar el modelo (menos triángulos, mismos huesos y pesos) y volver al original
// ======================================================================
function triangulosModelo() {
  let t = 0;
  raiz?.traverse((o) => { if (o.isMesh && o.geometry && !grupoAyudas.children.includes(o) && !o.userData.esContorno) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return Math.round(t);
}
const puedeOptimizar = () => !!raiz && (P.modelo?.tipo === 'archivo' || P.modelo?.tipo === 'biblioteca');
function menuOptimizar() {
  const t = P.modelo?.trianglesOriginal || triangulosModelo();
  const op = (n, p, nota) => [`${n}: ~${Math.round(t * p).toLocaleString('es')} triángulos · ${nota}`, 'cubo', () => optimizarModelo3D(p)];
  ui.menu('Optimizar modelo', [
    op('Ligero', 0.5, 'sin cambios visibles'),
    op('Para móvil', 0.2, 'recomendado: fluido y casi igual'),
    op('Para juegos', 0.1, 'revisa cara y manos: puede deformar detalles finos'),
    op('Mínimo', 0.04, 'solo para objetos de fondo'),
  ]);
}
async function optimizarModelo3D(proporcion) {
  if (!puedeOptimizar()) return;
  $('#tCargando').hidden = false;
  $('#tCargando span').textContent = 'Optimizando modelo…';
  pararReproduccion(); pararClip();
  try {
    const imp = await import('./importarModelo.js');
    // siempre desde el original, para no ir perdiendo calidad en optimizaciones seguidas
    if (P.modelo.original) {
      const b = (await almacen.leerCeldas(P.id)).get(P.modelo.original) || nuevas.get(P.modelo.original);
      if (b) ponerModelo(await leerModelo(await b.arrayBuffer(), 'original.glb'));
    }
    ponerEstiloModelo(null); reposo();
    const t0 = performance.now();
    const { antes, despues } = await imp.optimizarModelo(raiz, proporcion);
    if (P.cara?.puntos && !nombresFormas().includes('bocaAbierta')) await generarCara(P.cara.puntos, false); // el original no tenía la cara: se vuelve a crear
    // se guarda el modelo optimizado (con sus animaciones); el original se conserva para poder volver
    const blob = await imp.aGLB(raiz, clips);
    const archivoId = 'modelo-' + nuevoId();
    nuevas.set(archivoId, blob);
    const original = P.modelo.original || (P.modelo.tipo === 'archivo' ? P.modelo.archivoId : null);
    P.modelo = { tipo: 'archivo', archivoId, nombre: (P.modelo.nombre || 'modelo').replace(/(_optimizado)?\.(glb|gltf|fbx|obj)$/i, '') + '_optimizado.glb', original, trianglesOriginal: antes };
    aplicarPose(f); pedirRender(); textos();
    programarGuardado(300);
    avisar(`Optimizado: de ${antes.toLocaleString('es')} a ${despues.toLocaleString('es')} triángulos en ${((performance.now() - t0) / 1000).toFixed(1)} s. Huesos, pesos y animación intactos. Si perdió mucho detalle: ⋮ → «Volver al modelo original».`, 7000);
    emitir('optimizar3d');
  } catch (e) { console.error(e); avisar('No se pudo optimizar: ' + (e?.message || e), 5000); }
  finally { $('#tCargando').hidden = true; $('#tCargando span').textContent = 'Cargando modelo…'; }
}
async function volverAlOriginal() {
  const id = P.modelo?.original;
  if (!id) return;
  $('#tCargando').hidden = false;
  try {
    const blob = (await almacen.leerCeldas(P.id)).get(id) || nuevas.get(id);
    if (!blob) throw new Error('no se encontró el original');
    const nombre = P.modelo.nombre.replace(/_optimizado\.glb$/i, '.glb');
    ponerModelo(await leerModelo(await blob.arrayBuffer(), nombre));
    P.modelo = { tipo: 'archivo', archivoId: id, nombre };
    programarGuardado(300); textos();
    avisar('Modelo original recuperado', 2500);
  } catch (e) { console.error(e); avisar('No se pudo recuperar: ' + e.message, 4000); }
  finally { $('#tCargando').hidden = true; }
}

// ======================================================================
// CARA: formas faciales (morph targets) creadas en la app, expresiones, habla y parpadeo
// Si el modelo ya trae formas (blend shapes) también se pueden usar y animar.
// ======================================================================
const FORMAS_CARA = [
  ['bocaAbierta', 'Abrir la boca'], ['sonrisa', 'Sonrisa'], ['bocaTriste', 'Boca triste'], ['labiosO', 'Labios en «O»'],
  ['cejasArriba', 'Cejas arriba'], ['cejasEnojo', 'Cejas de enojo'], ['cejasTristes', 'Cejas tristes'], ['entrecerrar', 'Entrecerrar ojos'],
];
const EXPRESIONES = {
  neutral: { nombre: 'Neutral', v: {} },
  alegria: { nombre: 'Alegría', v: { sonrisa: 1, cejasArriba: 0.3, entrecerrar: 0.25, bocaAbierta: 0.15 } },
  tristeza: { nombre: 'Tristeza', v: { bocaTriste: 1, cejasTristes: 1, entrecerrar: 0.2 } },
  enojo: { nombre: 'Enojo', v: { cejasEnojo: 1, bocaTriste: 0.45, entrecerrar: 0.3 } },
  sorpresa: { nombre: 'Sorpresa', v: { cejasArriba: 1, bocaAbierta: 0.7, labiosO: 0.35 } },
  miedo: { nombre: 'Miedo', v: { cejasTristes: 0.8, cejasArriba: 0.4, bocaAbierta: 0.4, bocaTriste: 0.3 } },
  picara: { nombre: 'Pícara', v: { sonrisa: 0.6, cejasEnojo: 0.25, entrecerrar: 0.4 } },
};
const PASOS_CARA = [
  ['boca', 'Toca el CENTRO DE LA BOCA (entre los labios)'],
  ['comisura', 'Toca la ESQUINA IZQUIERDA de la boca (la del lado izquierdo del personaje, a la derecha de tu pantalla si te mira)'],
  ['ceja', 'Toca la CEJA IZQUIERDA, en su centro'],
  ['ojo', 'Toca el centro del OJO IZQUIERDO'],
];
let marcandoCara = null, proxyCara = null, marcasCara = null;

function mallasModelo() { const l = []; raiz?.traverse((o) => { if (o.isMesh && !o.userData.esContorno && o.geometry?.attributes.position && !grupoAyudas.children.includes(o)) l.push(o); }); return l; }
let caraExtra = null; // cara viva para los modelos sin formas (caraExtra.js)
function montarCara() {
  try { caraExtra?.quitar(); } catch { /* ya no está */ }
  caraExtra = null;
  // solo modelos de archivo o de la galería: ni el muñeco de práctica ni los personajes del creador llevan cara superpuesta;
  // con formas propias (VRM, el Robot con sus emociones) tampoco hace falta
  if (!raiz || !['archivo', 'biblioteca'].includes(P?.modelo?.tipo) || formasPropias().length) return;
  reposo(); raiz.updateMatrixWorld(true);
  try { caraExtra = montarCaraExtra({ THREE, raiz, huesos, mallas: mallasModelo() }); } catch (e) { console.warn('cara extra', e); caraExtra = null; }
  if (caraExtra) caraExtra.aplicar({}, valorGesto, 0);
}
function formasPropias() { const s = new Set(); for (const m of mallasModelo()) for (const k of Object.keys(m.morphTargetDictionary || {})) s.add(k); for (const k of Object.keys(raiz?.userData?.vrm?.formas || {})) s.add(k); return [...s]; }
function nombresFormas() { const p = formasPropias(); return caraExtra && !p.length ? [...caraExtra.formas] : p; }

// copia sin huesos del modelo en reposo (para tocar la cara rápido, sin calcular la piel en cada toque)
function crearProxyCara() {
  reposo(); raiz.updateMatrixWorld(true);
  const pos = [], v = new THREE.Vector3();
  for (const m of mallasModelo()) {
    const g = m.geometry, n = g.attributes.position.count, idx = g.index ? g.index.array : null;
    const w = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
    const t = idx ? idx.length : n;
    for (let k = 0; k < t; k++) { const i = idx ? idx[k] : k; pos.push(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeBoundingSphere();
  proxyCara = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  proxyCara.updateMatrixWorld(true);
}
function empezarMarcarCara() {
  if (!raiz) return;
  cerrarHoja(); pararReproduccion(); pararClip();
  $('#tCargando').hidden = false;
  setTimeout(() => {
    try { crearProxyCara(); } finally { $('#tCargando').hidden = true; }
    marcandoCara = { paso: 0, puntos: {} };
    ayudas.huesos = false; textos();
    if (!marcasCara) { marcasCara = new THREE.Group(); escena.add(marcasCara); }
    marcasCara.clear();
    // mirar la cara de frente
    const cab = huesos.find((h) => h.rol === 'cabeza');
    if (cab) { orb.objetivo.copy(cab.obj.getWorldPosition(new THREE.Vector3())); orb.objetivo.y += tamModelo * 0.04; orb.dist = tamModelo * 0.55; orb.theta = 0; orb.phi = Math.PI / 2; }
    pedirRender();
    avisar('1/4 · ' + PASOS_CARA[0][1] + '. Gira y acerca con dos dedos si hace falta.', 9000);
    emitir('cara:marcar');
  }, 30);
}
function marcarPuntoCara(x, y) {
  const r = $('#tZona').getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camara);
  const hit = ray.intersectObject(proxyCara, false)[0];
  if (!hit) { avisar('Toca encima del modelo', 1500); return; }
  const [clave] = PASOS_CARA[marcandoCara.paso];
  marcandoCara.puntos[clave] = hit.point.toArray();
  const s = new THREE.Mesh(new THREE.SphereGeometry(tamModelo * 0.006, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff8a4c, depthTest: false }));
  s.position.copy(hit.point); s.renderOrder = 1000; marcasCara.add(s); pedirRender();
  marcandoCara.paso++;
  if (marcandoCara.paso < PASOS_CARA.length) { avisar(`${marcandoCara.paso + 1}/4 · ${PASOS_CARA[marcandoCara.paso][1]}`, 9000); return; }
  const puntos = marcandoCara.puntos;
  marcandoCara = null; proxyCara.geometry.dispose(); proxyCara = null;
  setTimeout(() => { marcasCara.clear(); pedirRender(); }, 1500);
  ayudas.huesos = true; textos();
  generarCara(puntos, true);
}

// crea las formas desplazando los vértices de la cara (en reposo) con caídas suaves alrededor de cada punto
async function generarCara(puntos, guardarModelo) {
  $('#tCargando').hidden = false; $('#tCargando span').textContent = 'Creando la cara…';
  await new Promise((r) => setTimeout(r, 30));
  try {
    reposo(); raiz.updateMatrixWorld(true);
    const V = (a) => new THREE.Vector3(...a);
    const B = V(puntos.boca), C = V(puntos.comisura), E = V(puntos.ceja), O = V(puntos.ojo);
    const espejo = (p) => new THREE.Vector3(2 * B.x - p.x, p.y, p.z);
    const Cm = espejo(C), Em = espejo(E), Om = espejo(O);
    const fs = Math.max(B.distanceTo(O), 1e-4);
    // hacia dónde mira la cara: del centro de la cabeza a la boca (si hay hueso de cabeza)
    const cab = huesos.find((h) => h.rol === 'cabeza');
    const frente = cab ? B.clone().sub(cab.obj.getWorldPosition(new THREE.Vector3())).setY(0).normalize() : new THREE.Vector3(0, 0, 1);
    if (!frente.lengthSq()) frente.set(0, 0, 1);
    const g = (p, c, r) => { const d = p.distanceTo(c) / r; if (d >= 1) return 0; const t = 1 - d; return t * t * (3 - 2 * t); };
    const lado = (K) => Math.sign(K.x - B.x) || 1;
    const pivote = B.clone().add(new THREE.Vector3(0, 0.55 * fs, 0)).addScaledVector(frente, -0.9 * fs);
    const ejeX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), frente).normalize(); // hacia un lado de la cara
    const bocaBaja = B.clone().add(new THREE.Vector3(0, -0.5 * fs, 0));
    const cejaIn = (Ex) => Ex.clone().lerp(new THREE.Vector3(B.x, Ex.y, Ex.z), 0.45);
    const Ei = cejaIn(E), Eim = cejaIn(Em);
    const FORMAS = {
      bocaAbierta: (p) => {
        // la mandíbula baja como un bloque: todo lo que está bajo la línea de los labios, entre las mejillas y hasta el cuello
        const suave = (t) => { t = limitar(t, 0, 1); return t * t * (3 - 2 * t); };
        const bajoLabio = suave((B.y + 0.02 * fs - p.y) / (0.16 * fs));
        if (!bajoLabio) return null;
        const ancho = suave((1.15 * fs - Math.abs(p.clone().sub(B).dot(ejeX))) / (0.4 * fs));
        const cuello = suave((p.y - (B.y - 1.35 * fs)) / (0.35 * fs));
        const delante = suave((p.clone().sub(B).dot(frente) + 0.9 * fs) / (0.4 * fs));
        const w = bajoLabio * ancho * cuello * delante;
        if (w <= 0) return null;
        const q = new THREE.Quaternion().setFromAxisAngle(ejeX, -22 * RAD * w);
        let d = p.clone().sub(pivote).applyQuaternion(q).add(pivote).sub(p);
        if (d.y > 0) d.multiplyScalar(-1);
        return d;
      },
      sonrisa: (p) => { const d = new THREE.Vector3(); for (const K of [C, Cm]) { const w = g(p, K, 0.45 * fs); if (w) d.add(new THREE.Vector3(lado(K) * 0.1 * fs, 0.12 * fs, 0).addScaledVector(frente, -0.05 * fs).multiplyScalar(w)); } return d; },
      bocaTriste: (p) => { const d = new THREE.Vector3(); for (const K of [C, Cm]) { const w = g(p, K, 0.42 * fs); if (w) d.add(new THREE.Vector3(lado(K) * 0.02 * fs, -0.13 * fs, 0).multiplyScalar(w)); } return d; },
      labiosO: (p) => { const w = g(p, B, 0.5 * fs); return w ? new THREE.Vector3(-(p.x - B.x) * 0.45, 0, 0).addScaledVector(frente, 0.09 * fs).multiplyScalar(w) : null; },
      cejasArriba: (p) => { const d = new THREE.Vector3(); for (const K of [E, Em]) { const w = g(p, K, 0.6 * fs); if (w) d.y += 0.13 * fs * w; } return d; },
      cejasEnojo: (p) => { const d = new THREE.Vector3(); for (const K of [Ei, Eim]) { const w = g(p, K, 0.45 * fs); if (w) d.add(new THREE.Vector3(-lado(K) * 0.04 * fs, -0.11 * fs, 0).addScaledVector(frente, 0.02 * fs).multiplyScalar(w)); } return d; },
      cejasTristes: (p) => { const d = new THREE.Vector3(); for (const K of [Ei, Eim]) { const w = g(p, K, 0.45 * fs); if (w) d.y += 0.11 * fs * w; } return d; },
      entrecerrar: (p) => { const d = new THREE.Vector3(); for (const K of [O, Om]) { const w = g(p, K, 0.38 * fs); if (w) d.y += (K.y - p.y) * 0.6 * w; } return d; },
    };
    const radio = 1.8 * fs, v = new THREE.Vector3();
    let tocadas = 0;
    for (const m of mallasModelo()) {
      const geo = m.geometry, n = geo.attributes.position.count;
      const inv = new THREE.Matrix3().setFromMatrix4(m.matrixWorld).invert();
      const datos = Object.fromEntries(FORMAS_CARA.map(([k]) => [k, null]));
      let alguno = false;
      for (let i = 0; i < n; i++) {
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
        if (v.distanceTo(B) > radio && v.distanceTo(E) > radio) continue;
        if (v.clone().sub(B).dot(frente) < -0.8 * fs) continue; // la nuca no se toca
        for (const [k] of FORMAS_CARA) {
          const d = FORMAS[k](v);
          if (!d || !d.lengthSq()) continue;
          d.applyMatrix3(inv);
          (datos[k] ||= new Float32Array(n * 3)).set([d.x, d.y, d.z], i * 3);
          alguno = true;
        }
      }
      if (!alguno) continue;
      tocadas++;
      geo.morphTargetsRelative = true;
      const lista = geo.morphAttributes.position ? [...geo.morphAttributes.position] : [];
      const dic = { ...(m.morphTargetDictionary || {}) };
      for (const [k] of FORMAS_CARA) {
        const arr = datos[k] || new Float32Array(n * 3);
        const at = new THREE.Float32BufferAttribute(arr, 3); at.name = k;
        if (k in dic) lista[dic[k]] = at; else { dic[k] = lista.length; lista.push(at); }
      }
      geo.morphAttributes.position = lista;
      if (geo.morphAttributes.normal) delete geo.morphAttributes.normal;
      m.updateMorphTargets();
      m.morphTargetDictionary = dic;
      m.morphTargetInfluences = new Array(lista.length).fill(0);
      m.material = Array.isArray(m.material) ? m.material.map((x) => { x.needsUpdate = true; return x; }) : (m.material.needsUpdate = true, m.material);
    }
    if (!tocadas) throw new Error('no encontré vértices cerca de los puntos marcados');
    P.cara = { puntos };
    montarCara(); // ya tiene formas propias: la cara superpuesta se retira
    if ($('#tHojaCara') && !$('#tHojaCara').hidden) pintarHojaCara();
    if (guardarModelo) {
      // el modelo con su cara se guarda en el proyecto (el anterior se conserva como original para poder volver)
      const imp = await import('./importarModelo.js');
      const blob = await imp.aGLB(raiz, clips);
      const archivoId = 'modelo-' + nuevoId();
      nuevas.set(archivoId, blob);
      const original = P.modelo.original || (P.modelo.tipo === 'archivo' ? P.modelo.archivoId : null);
      P.modelo = { ...P.modelo, tipo: 'archivo', archivoId, nombre: (P.modelo.nombre || 'modelo').replace(/\.(glb|gltf|fbx|obj)$/i, '') .replace(/_cara$/, '') + '_cara.glb', original };
      delete P.modelo.ruta;
      programarGuardado(300);
      avisar('Cara lista: 8 formas faciales. Abre «Cara» para poner expresiones, hablar o parpadear.', 5000);
      emitir('cara:lista');
    }
    aplicarPose(f); pedirRender();
  } catch (e) { console.error(e); avisar('No se pudo crear la cara: ' + (e?.message || e), 5000); }
  finally { $('#tCargando').hidden = true; $('#tCargando span').textContent = 'Cargando modelo…'; }
}

// ---- claves de las formas (P.gestos = { forma: [{ f, v, curva }] })
function valorGesto(pista, fr) {
  if (!pista?.length) return 0;
  if (fr <= pista[0].f) return pista[0].v;
  if (fr >= pista[pista.length - 1].f) return pista[pista.length - 1].v;
  let i = 0; while (pista[i + 1].f <= fr) i++;
  const a = pista[i], b = pista[i + 1];
  return a.v + (b.v - a.v) * curva(a.curva, (fr - a.f) / (b.f - a.f), a.bz);
}
function aplicarGestos(fr) {
  const G = P?.gestos; if (!G) return;
  if (caraExtra) caraExtra.aplicar(G, valorGesto, fr);
  for (const m of mallasModelo()) {
    if (!m.morphTargetDictionary) continue;
    for (const [k, i] of Object.entries(m.morphTargetDictionary)) m.morphTargetInfluences[i] = G[k] ? valorGesto(G[k], fr) : 0;
  }
  for (const [k, binds] of Object.entries(raiz?.userData?.vrm?.formas || {})) { // expresiones del VRM
    if (!G[k]) continue;
    const v = valorGesto(G[k], fr);
    for (const { malla, i, w } of binds) malla.morphTargetInfluences[i] = Math.max(malla.morphTargetInfluences[i], v * w);
  }
  // v2 (4a): la mandíbula sigue a bocaAbierta (0.35 rad a boca llena); solo si el modelo tiene hueso Jaw/Mandibula.
  const mand = huesos.find((h) => /^(jaw|mandibula)$/i.test(h.nombre));
  if (mand) {
    const boca = G.bocaAbierta ? valorGesto(G.bocaAbierta, fr) : 0;
    mand.obj.quaternion.copy(mand.resto).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), boca * 0.35));
    mand.obj.updateMatrixWorld(true);
  }
}
function ponerGesto(k, fr, v, curvaN = 'suave') {
  const p = ((P.gestos ||= {})[k] ||= []);
  let c = p.find((x) => x.f === fr);
  if (!c) { c = { f: fr, curva: curvaN }; p.push(c); p.sort((a, b) => a.f - b.f); }
  c.v = +limitar(v, 0, 1).toFixed(3);
}
// las 8 formas de la app y, si el modelo las trae, los visemas I/E y los ojos por separado
const clavesFormas = () => { const n = nombresFormas(); return [...FORMAS_CARA.map(([k]) => k), ...FORMAS_EXTRA.filter((k) => n.includes(k))]; };
function ponerExpresion(clave, fr = f) {
  const e = EXPRESIONES[clave], nombres = nombresFormas();
  apuntar();
  for (const k of clavesFormas()) if (nombres.includes(k)) ponerGesto(k, fr, e.v[k] || 0);
  aplicarPose(fr); todo(); programarGuardado();
  avisar(`Expresión «${e.nombre}» en el fotograma ${fr + 1}`, 2000);
  emitir('cara:expresion');
}
// v2 (4b): Visemas — grupos de fonemas del español mapeados a las 8 formas de la app + mandíbula
// (la mandíbula se mueve sola con bocaAbierta en aplicarGestos).
const VISEMAS = {
  A: { nombre: 'A', v: { bocaAbierta: 0.85, labiosO: 0.1 } },
  E: { nombre: 'E', v: { bocaAbierta: 0.55, sonrisa: 0.35, visemaE: 1 } },
  I: { nombre: 'I', v: { bocaAbierta: 0.3, sonrisa: 0.6, visemaI: 1 } },
  O: { nombre: 'O', v: { bocaAbierta: 0.6, labiosO: 0.9 } },
  U: { nombre: 'U', v: { bocaAbierta: 0.35, labiosO: 0.85 } },
  M: { nombre: 'M / B / P (labios cerrados)', v: { bocaAbierta: 0, labiosO: 0.15 } },
  F: { nombre: 'F / V', v: { bocaAbierta: 0.25, labiosO: 0.3 } },
  L: { nombre: 'L / N', v: { bocaAbierta: 0.4 } },
  S: { nombre: 'S / Z', v: { bocaAbierta: 0.2, sonrisa: 0.3 } },
  resto: { nombre: 'Neutro', v: {} },
};
function ponerVisema(codigo, fr = f) {
  const vis = VISEMAS[codigo] || VISEMAS.resto;
  const nombres = nombresFormas();
  apuntar();
  for (const k of clavesFormas()) if (nombres.includes(k)) ponerGesto(k, fr, vis.v[k] || 0);
  aplicarPose(fr); todo(); programarGuardado();
  avisar(`Visema «${vis.nombre}» en el fotograma ${fr + 1}`, 2000);
  emitir('cara:visema');
}
// habla automática: abre y cierra la boca con sílabas de ritmo natural (o siguiendo el volumen de un audio)
function hablar(valores) {
  apuntar();
  const desde = f;
  valores.forEach((v, i) => { if (desde + i < P.duracion) { ponerGesto('bocaAbierta', desde + i, v * 0.75, 'lineal'); ponerGesto('labiosO', desde + i, v > 0.5 && (i % 5 === 2) ? 0.4 : 0, 'lineal'); } });
  todo(); programarGuardado();
  emitir('cara:hablar');
}
function hablarAutomatico(segundos = 2) {
  const n = Math.min(P.duracion - f, Math.round(segundos * P.fps)), vals = [];
  let semilla = 7;
  const azar = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280; };
  for (let i = 0; i < n; i++) {
    const t = i / P.fps, silaba = Math.max(0, Math.sin(t * Math.PI * 2 * 4.2 + azar() * 0.6));
    const pausa = (Math.floor(t * 1.4) % 4 === 3) ? 0.15 : 1;
    vals.push(i === n - 1 ? 0 : silaba * pausa * (0.6 + azar() * 0.4));
  }
  hablar(vals);
  avisar(`Boca hablando ${n} fotogramas desde el ${f + 1}. Súmale una expresión para darle emoción.`, 3500);
}
async function hablarConAudio(archivo) {
  try {
    const ctx0 = new (window.AudioContext || window.webkitAudioContext)();
    const buf = await ctx0.decodeAudioData(await archivo.arrayBuffer());
    ctx0.close().catch(() => {});
    const datos = buf.getChannelData(0), porFoto = Math.floor(buf.sampleRate / P.fps);
    const n = Math.min(Math.ceil(datos.length / porFoto), 600);
    if (P.duracion < f + n) P.duracion = Math.min(600, f + n);
    // v2 (4c): sincronización labial por espectro (APROXIMACIÓN, no reconoce palabras):
    // se prueba primero un AnalyserNode en tiempo real (sin conectar a la salida: no suena);
    // si el navegador no lo deja correr, se calcula el mismo espectro por fotograma con Goertzel;
    // si todo falla, queda el modo viejo por volumen.
    let codigos = await visemasPorAnalizador(buf).catch(() => null);
    if (!codigos?.length) codigos = visemasPorDFT(buf, n);
    if (codigos?.length) aplicarVisemasAudio(codigos, n);
    else {
      const rms = [];
      for (let k = 0; k < n; k++) { let sm = 0; for (let i = k * porFoto; i < Math.min(datos.length, (k + 1) * porFoto); i++) sm += datos[i] * datos[i]; rms.push(Math.sqrt(sm / porFoto)); }
      const max = Math.max(...rms, 1e-6);
      hablar(rms.map((x) => Math.min(1, Math.pow(x / max, 0.7) * 1.15)));
    }
    avisar(`Boca sincronizada con el audio: ${buf.duration.toFixed(1)} s (${n} fotogramas, por espectro — aproximación, no reconoce palabras). El audio no se guarda: úsalo al montar el vídeo.`, 5000);
  } catch (e) { console.error(e); avisar('No se pudo leer el audio. Usa un MP3, M4A, OGG o WAV.', 4000); }
}
// v2: grave → O/U, medio → A/E, agudo → I/S/F (bandas de energía, no fonemas reales).
function visemaDeBandas(grave, media, aguda, energia) {
  if (energia < 0.03) return 'resto';
  const t = grave + media + aguda || 1;
  if (aguda / t > 0.45) return 'S';
  if (grave / t > 0.45) return 'O';
  if (media / t > 0.45) return 'A';
  if (grave > aguda) return 'U';
  if (media > grave) return 'E';
  return 'I';
}
function goertzel(datos, inicio, N, freq, sr) {
  const w = 2 * Math.PI * freq / sr, coef = 2 * Math.cos(w);
  let s0 = 0, s1 = 0, s2 = 0;
  for (let i = 0; i < N; i++) { const x = datos[inicio + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); s0 = x + coef * s1 - s2; s2 = s1; s1 = s0; }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coef * s1 * s2)) / N;
}
function visemasPorDFT(buf, n) {
  const datos = buf.getChannelData(0), sr = buf.sampleRate, porFoto = Math.floor(sr / P.fps);
  const freqs = [150, 300, 600, 900, 1500, 2200, 3000, 4000];
  const lista = [];
  for (let k = 0; k < n; k++) {
    const inicio = Math.max(0, Math.floor(k * porFoto + porFoto / 2 - 1024));
    const N = Math.min(2048, datos.length - inicio);
    if (N < 256) { lista.push('resto'); continue; }
    let energia = 0, grave = 0, media = 0, aguda = 0;
    for (const fr of freqs) {
      const mag = goertzel(datos, inicio, N, fr, sr);
      energia += mag;
      if (fr <= 400) grave += mag; else if (fr <= 1200) media += mag; else aguda += mag;
    }
    lista.push(visemaDeBandas(grave, media, aguda, energia / freqs.length));
  }
  return lista;
}
async function visemasPorAnalizador(buf) {
  let ctx = null;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* sigue: si no arranca, el DFT toma el relevo */ } }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.3;
    src.connect(an); // sin conectar a la salida: no suena
    const datos = new Uint8Array(an.frequencyBinCount);
    const ancho = ctx.sampleRate / an.fftSize;
    let terminado = false; src.onended = () => { terminado = true; };
    src.start();
    const lista = [];
    const paso = 1000 / P.fps, t0 = performance.now();
    let conDatos = false;
    while (!terminado && performance.now() - t0 < buf.duration * 1000 + 800) {
      an.getByteFrequencyData(datos);
      let grave = 0, media = 0, aguda = 0, energia = 0;
      for (let i = 1; i < datos.length; i++) {
        const fr = i * ancho, v = datos[i] / 255;
        energia += v;
        if (fr <= 400) grave += v; else if (fr <= 1200) media += v; else if (fr <= 4000) aguda += v;
      }
      if (energia > 0.5) conDatos = true;
      lista.push(visemaDeBandas(grave, media, aguda, energia / datos.length));
      if (performance.now() - t0 > 800 && !conDatos && ctx.state === 'suspended') break; // no arranca: no esperar todo el audio
      await new Promise((r) => setTimeout(r, paso));
    }
    try { src.stop(); } catch { /* ya parado */ }
    return conDatos && lista.length ? lista : null;
  } catch { return null; } finally { try { ctx?.close(); } catch { /* */ } }
}
function aplicarVisemasAudio(codigos, n) {
  apuntar();
  const desde = f;
  let anterior = 'resto', ultimoCambio = -10;
  const previo = {};
  const espera = Math.ceil(0.08 * P.fps); // v2: cada visema se mantiene al menos 80 ms para no temblar
  for (let i = 0; i < n; i++) {
    let cod = codigos[Math.min(i, codigos.length - 1)] || 'resto';
    if (cod !== anterior && i - ultimoCambio < espera) cod = anterior;
    if (cod !== anterior) { anterior = cod; ultimoCambio = i; }
    const obj = VISEMAS[cod]?.v || {};
    for (const k of clavesFormas()) {
      const fin = obj[k] || 0, p0 = previo[k] || 0;
      previo[k] = p0 + (fin - p0) * 0.6; // suavizado entre visemas
      if (desde + i < P.duracion) ponerGesto(k, desde + i, previo[k], 'lineal');
    }
  }
  aplicarPose(desde); todo(); programarGuardado();
  emitir('cara:hablar');
}
// ---------- voz grabada: se guarda con el proyecto y suena al reproducir; la boca la sigue ----------
const aBase64 = (blob) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(r.error); r.readAsDataURL(blob); });
async function guardarVoz(blob, desde) {
  if (blob.size > 3 * 1024 * 1024) { avisar('La voz es muy larga para guardarla en el proyecto (más de 3 MB). La boca sí quedó animada.', 5000); return; }
  P.voz = { url: await aBase64(blob), desde, tipo: blob.type };
  programarGuardado();
}
let audioVoz = null, tVoz = 0;
function iniciarVoz() {
  pararVoz();
  if (!P?.voz?.url) return;
  audioVoz ||= new Audio();
  if (audioVoz.dataset.url !== P.voz.url) { audioVoz.src = P.voz.url; audioVoz.dataset.url = P.voz.url; }
  const t = (f - P.voz.desde) / P.fps;
  const sonar = () => { audioVoz.currentTime = Math.max(0, (f - P.voz.desde) / P.fps); audioVoz.play().catch(() => {}); };
  if (t >= 0) sonar(); else tVoz = setTimeout(() => { if (reproduciendo) sonar(); }, -t * 1000); // la voz empieza más adelante
}
function pararVoz() { clearTimeout(tVoz); try { audioVoz?.pause(); } catch { /* sin audio */ } }

// De la voz de un vídeo o una grabación sale la boca (por el espectro, aproximado: no reconoce palabras).
// Solo se toca donde se habla; en silencio se queda lo que sacó la cara. Devuelve cuántos fotogramas hablan.
async function vozEnBoca(archivo, desde, n) {
  if (!nombresFormas().includes('bocaAbierta')) return 0;
  let buf;
  try {
    const ctx0 = new (window.AudioContext || window.webkitAudioContext)();
    buf = await ctx0.decodeAudioData(await archivo.arrayBuffer());
    ctx0.close().catch(() => {});
  } catch { return 0; } // sin pista de audio o formato que no se lee
  if (!buf || buf.duration < 0.3) return 0;
  const nn = Math.min(n, Math.ceil(buf.duration * P.fps));
  const codigos = codigosDeVoz(buf, nn);
  if (!codigos?.some((c) => c !== 'resto')) return 0;
  const espera = Math.ceil(0.08 * P.fps), previo = {};
  let anterior = 'resto', ultimo = -10, habla = 0;
  for (let i = 0; i < nn; i++) {
    let cod = codigos[i] || 'resto';
    if (cod !== anterior && i - ultimo < espera) cod = anterior;
    if (cod !== anterior) { anterior = cod; ultimo = i; }
    const obj = VISEMAS[cod]?.v || {}, fr = desde + i;
    if (fr >= P.duracion) break;
    for (const k of ['bocaAbierta', 'labiosO', 'sonrisa', ...FORMAS_EXTRA.slice(0, 2).filter((x) => nombresFormas().includes(x))]) {
      previo[k] = (previo[k] || 0) + ((obj[k] || 0) - (previo[k] || 0)) * 0.6;
      if (cod === 'resto' && previo[k] < 0.05) continue; // silencio: lo que ya había
      const ya = valorGesto(P.gestos?.[k], fr) || 0;
      ponerGesto(k, fr, Math.max(ya, previo[k]), 'lineal');
    }
    if (cod !== 'resto') habla++;
  }
  return habla;
}
// Los visemas de una grabación: se sube el volumen hasta un nivel fijo (una voz baja también cuenta) y un
// «suelo de ruido» decide dónde se habla y dónde hay silencio.
function codigosDeVoz(buf, nn) {
  const datos = buf.getChannelData(0), sr = buf.sampleRate, por = Math.floor(sr / P.fps), rms = [];
  for (let k = 0; k < nn; k++) { let t = 0, c = 0; for (let i = k * por; i < Math.min(datos.length, (k + 1) * por); i++) { t += datos[i] * datos[i]; c++; } rms.push(Math.sqrt(t / Math.max(1, c))); }
  const orden = [...rms].sort((a, b) => a - b), piso = orden[Math.floor(orden.length * 0.2)] || 0, tope = orden[Math.floor(orden.length * 0.95)] || 0;
  if (tope < 0.003) return null; // no se oye nada
  const gate = Math.max(piso * 2.2, tope * 0.12, 0.003), esc = Math.min(40, 0.5 / tope);
  const subido = Float32Array.from(datos, (x) => x * esc);
  const cod = visemasPorDFT({ getChannelData: () => subido, sampleRate: sr }, nn);
  return cod.map((c, i) => (rms[i] < gate ? 'resto' : c === 'resto' ? 'E' : c));
}
// parpadeos solo en un tramo (cuando la cara no los sacó del vídeo)
function parpadeosEn(desde, n) {
  if (!nombresFormas().includes('entrecerrar')) return;
  for (let k = desde + Math.round(P.fps * 0.7); k + 4 < desde + n && k + 4 < P.duracion; k += Math.round(P.fps * (2.4 + (k % 3) * 0.5))) {
    ponerGesto('entrecerrar', k, 0, 'lineal'); ponerGesto('entrecerrar', k + 2, 1, 'lineal'); ponerGesto('entrecerrar', k + 4, 0, 'lineal');
  }
}
// grabar la voz con el micrófono (desde la hoja de la cara): la boca se anima y la voz suena al reproducir
let grabandoVoz = null;
async function grabarVoz() {
  if (grabandoVoz) { grabandoVoz.rec.stop(); return; }
  if (!nombresFormas().length) { avisar('Tu modelo necesita formas de cara para mover la boca. Créalas arriba.', 4000); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { avisar('No se pudo abrir el micrófono (¿diste permiso?): ' + (e?.message || e), 5000); return; }
  const m = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => window.MediaRecorder?.isTypeSupported?.(t));
  const rec = new MediaRecorder(stream, m ? { mimeType: m, audioBitsPerSecond: 32000 } : undefined), trozos = [], desde = f, t0 = performance.now();
  rec.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); };
  rec.onstop = async () => {
    clearInterval(grabandoVoz.reloj); stream.getTracks().forEach((t) => t.stop()); grabandoVoz = null; pintarHojaCara();
    const blob = new Blob(trozos, { type: rec.mimeType || 'audio/webm' });
    avisar('Pasando la voz a la boca…', 2000);
    apuntar();
    const dur = (performance.now() - t0) / 1000;
    if (P.duracion < f + Math.ceil(dur * P.fps)) P.duracion = Math.min(600, f + Math.ceil(dur * P.fps));
    const n = Math.min(P.duracion - f, Math.ceil(dur * P.fps)), habla = await vozEnBoca(blob, desde, n);
    if (!habla) { avisar('No se oyó nada: acércate al micrófono y vuelve a intentarlo.', 4000); return; }
    parpadeosEn(desde, n);
    await guardarVoz(blob, desde);
    aplicarPose(f); todo(); programarGuardado();
    avisar(`Voz grabada (${dur.toFixed(1)} s): la boca la sigue y parpadea. Dale a reproducir y suena.`, 5000);
    emitir('cara:voz');
  };
  rec.start(250);
  grabandoVoz = { rec, reloj: setInterval(() => { const b = document.querySelector('#tGrabarVoz'); if (b) b.textContent = `■ Parar (${((performance.now() - t0) / 1000).toFixed(0)} s)`; }, 300) };
  pintarHojaCara();
  avisar('Grabando tu voz: habla y toca «Parar» al terminar.', 3000);
}
function guino(lado) {
  const k = lado === 'I' ? 'cerrarOjoI' : 'cerrarOjoD';
  if (!nombresFormas().includes(k)) return;
  apuntar(); ponerGesto(k, f, 0, 'lineal'); ponerGesto(k, Math.min(P.duracion - 1, f + 2), 1, 'lineal'); ponerGesto(k, Math.min(P.duracion - 1, f + 4), 0, 'lineal');
  aplicarPose(f); todo(); programarGuardado(); avisar(`Guiño del ojo ${lado === 'I' ? 'izquierdo' : 'derecho'} desde el fotograma ${f + 1}`, 2000);
}
function parpadeos() {
  if (!nombresFormas().includes('entrecerrar')) return;
  apuntar();
  for (let k = Math.round(P.fps * 0.8); k + 4 < P.duracion; k += Math.round(P.fps * (2.6 + (k % 3) * 0.4))) {
    ponerGesto('entrecerrar', k, 0, 'lineal'); ponerGesto('entrecerrar', k + 2, 1, 'lineal'); ponerGesto('entrecerrar', k + 4, 0, 'lineal');
  }
  todo(); programarGuardado(); avisar('Parpadeos naturales cada 3 segundos aprox.', 2500); emitir('cara:parpadeo');
}

function pintarHojaCara() {
  const c = $('#tCaraCuerpo'); if (!c) return;
  c.innerHTML = '';
  const el = (t, cls, h) => { const e = document.createElement(t); if (cls) e.className = cls; if (h != null) e.innerHTML = h; return e; };
  const ayudaP = (t) => { const p = el('p', 'ayuda'); p.textContent = t; return p; };
  const btn = (t, fn, cls = '') => { const b = el('button', 'boton ' + cls); b.textContent = t; b.addEventListener('click', fn); return b; };
  // en los VRM las formas sueltas no tienen nombre (0, 1, 2…): se ocultan; sus expresiones ya están como formas de la app
  const nombres = nombresFormas().filter((k) => !(raiz?.userData?.vrm && /^\d+$/.test(k))), propias = FORMAS_CARA.every(([k]) => nombres.includes(k));
  if (!propias || caraExtra) {
    c.appendChild(ayudaP(caraExtra
      ? 'Este modelo no trae cara animable: la app le pone una encima (' + caraExtra.vias.join(', ') + '). Si prefieres que la propia malla se deforme (boca, ojos, cejas), marca 4 puntos y se crean 8 formas reales; la cara de la app se retira.'
      : nombres.length
      ? `Tu modelo trae ${nombres.length} formas faciales propias (abajo). También puedes crear las de la app: boca que se abre, sonrisa, cejas y ojos.`
      : 'Tu modelo no trae formas para la cara. La app las crea: marca 4 puntos (boca, esquina de la boca, ceja y ojo) y se generan 8 formas animables.'));
    const b = btn('Crear la cara (marcar 4 puntos)', empezarMarcarCara, 'principal ancho'); b.id = 'tCaraCrear'; c.appendChild(b);
    if (mallasModelo().reduce((s, m) => s + m.geometry.attributes.position.count, 0) > 400000) c.appendChild(ayudaP('Consejo: tu modelo es muy pesado. Optimízalo antes (⋮ → Optimizar modelo) para que la cara ocupe menos memoria.'));
  }
  if (propias) {
    c.appendChild(el('div', 'campo', 'Expresiones (en el fotograma ' + (f + 1) + ')'));
    const fila = el('div', 'chips envolver t-poses');
    for (const [k, e] of Object.entries(EXPRESIONES)) { const b = el('button'); b.textContent = e.nombre; b.dataset.expr = k; b.addEventListener('click', () => { ponerExpresion(k); pintarHojaCara(); }); fila.appendChild(b); }
    c.appendChild(fila);
    const habla = el('div', 'fila-botones');
    const bVoz = btn(grabandoVoz ? '■ Parar' : '🎤 Grabar mi voz', grabarVoz, grabandoVoz ? 'principal' : ''); bVoz.id = 'tGrabarVoz';
    habla.append(btn('Hablar 2 s', () => hablarAutomatico(2)), bVoz, btn('Hablar con un audio', () => $('#tAudioCara').click()), btn('Parpadear', parpadeos), ...(nombres.includes('cerrarOjoI') ? [btn('Guiño izq.', () => guino('I')), btn('Guiño der.', () => guino('D'))] : []));
    if (P.voz) habla.append(btn('Borrar la voz guardada', () => { pararVoz(); delete P.voz; programarGuardado(); pintarHojaCara(); avisar('Voz borrada (la boca animada se queda)', 2500); }));
    c.appendChild(habla);
    c.appendChild(el('div', 'campo', 'Visemas (fonemas en español)'));
    {
      const vis = el('div', 'chips envolver t-poses');
      for (const [cod, v] of Object.entries(VISEMAS)) { const b = el('button'); b.textContent = v.nombre; b.addEventListener('click', () => { ponerVisema(cod); pintarHojaCara(); }); vis.appendChild(b); }
      c.appendChild(vis);
    }
    c.appendChild(ayudaP('«Grabar mi voz» y «Hablar con un audio» mueven la boca según el espectro del sonido (grave → O/U, medio → A/E, agudo → I/S/F): es una aproximación, no reconoce palabras. La voz grabada se guarda con el proyecto y suena al reproducir; un audio elegido no se guarda.'));
  }
  if (nombres.length) {
    c.appendChild(el('div', 'campo', 'Ajuste fino (clave en este fotograma)'));
    const g = el('div', 'grupo');
    const etiqueta = Object.fromEntries(FORMAS_CARA);
    for (const k of nombres) {
      const l = el('label', 'ajuste'); const v0 = valorGesto(P.gestos?.[k], f);
      l.innerHTML = `<i class="nom"></i> <span>${Math.round(v0 * 100)}%</span><input type="range" min="0" max="100" value="${Math.round(v0 * 100)}">`;
      l.querySelector('.nom').textContent = etiqueta[k] || k;
      const inp = l.querySelector('input'), val = l.querySelector('span');
      inp.addEventListener('pointerdown', () => apuntar());
      inp.addEventListener('input', () => { ponerGesto(k, f, inp.value / 100); val.textContent = inp.value + '%'; aplicarGestos(f); pedirRender(); });
      inp.addEventListener('change', () => { pintarLinea(); programarGuardado(); emitir('cara:ajuste'); });
      g.appendChild(l);
    }
    if (propias) g.appendChild(btn('Volver a marcar los puntos de la cara', empezarMarcarCara));
    c.appendChild(g);
  }
}

// ======================================================================
// FÍSICAS: huesos con resorte (pelo, colas, orejas, ropa). Se simulan sobre la animación y se guardan como claves.
// ======================================================================
// modelo de resortes como el de los avatares VRM: inercia (menos el frenado), empuje hacia la forma de reposo
// (rigidez × tiempo) y gravedad × tiempo; después se mantiene el largo del hueso
const PRESETS_FISICA = {
  pelo: { nombre: 'Pelo', rigidez: 0.1, amortiguacion: 0.25, gravedad: 0.1 },
  cola: { nombre: 'Cola', rigidez: 0.35, amortiguacion: 0.3, gravedad: 0.1 },
  ropa: { nombre: 'Ropa / capa', rigidez: 0.12, amortiguacion: 0.5, gravedad: 0.35 },
  rigido: { nombre: 'Orejas / antenas', rigidez: 0.8, amortiguacion: 0.3, gravedad: 0 },
  gelatina: { nombre: 'Gelatina', rigidez: 0.5, amortiguacion: 0.1, gravedad: 0.05 },
};
function cadenaFisica(idRaiz) {
  const r = porId.get(idRaiz); if (!r) return [];
  const l = []; r.obj.traverse((o) => { const h = porObjeto.get(o); if (h && h !== r) l.push(h); });
  return [r, ...l];
}
function simularFisicas() {
  const cadenas = (P.fisicas || []).filter((c) => porId.has(c.raiz));
  if (!cadenas.length) { avisar('Primero añade una cadena: elige un hueso (pelo, cola…) y toca «Añadir».', 3500); return; }
  pararReproduccion(); pararClip();
  apuntar();
  const dt = 1 / P.fps, abajo = new THREE.Vector3(0, -1, 0);
  const caja = new THREE.Box3().setFromObject(raiz); const sueloY = caja.min.y;
  // cada hueso de física: punta (cola) que se mueve con inercia
  const estado = [];
  for (const c of cadenas) for (const h of cadenaFisica(c.raiz)) {
    const hijo = h.obj.children.find((o) => porObjeto.has(o));
    estado.push({ h, c, hijo, prev: null, cur: null, largo: 0 });
  }
  const fisicos = new Set(estado.map((e) => e.h));
  for (const id of new Set(estado.map((e) => e.h.id))) delete P.pistas[id]; // se recalculan desde cero
  const vueltas = P.bucle ? 2 : 1, total = P.duracion;
  for (let vuelta = 0; vuelta < vueltas; vuelta++) {
    for (let k = 0; k < total; k++) {
      aplicarPose(k);
      for (const e of estado) { e.h.obj.quaternion.copy(e.h.resto); }
      raiz.updateMatrixWorld(true);
      for (const e of estado) {
        const { h } = e, cab = h.obj.getWorldPosition(new THREE.Vector3());
        // dirección «objetivo»: la de reposo respecto a su padre (sigue al cuerpo)
        const meta = e.hijo ? e.hijo.getWorldPosition(new THREE.Vector3()) : cab.clone().add(new THREE.Vector3(0, -0.05 * tamModelo, 0).applyQuaternion(h.obj.getWorldQuaternion(new THREE.Quaternion())));
        if (!e.largo) e.largo = meta.distanceTo(cab) || 0.01 * tamModelo;
        if (!e.cur) { e.cur = meta.clone(); e.prev = meta.clone(); e.chocaSuelo = meta.y - sueloY > 0.05 * tamModelo; }
        const escala = tamModelo / 1.7;                          // el modelo en «metros»
        const dirReposo = meta.clone().sub(cab).normalize();
        const vel = e.cur.clone().sub(e.prev).multiplyScalar(1 - e.c.amortiguacion);
        const sig = e.cur.clone().add(vel)
          .addScaledVector(dirReposo, e.c.rigidez * 4 * dt * escala)  // vuelve a su forma
          .addScaledVector(abajo, e.c.gravedad * 2 * dt * escala);     // peso
        const dir = sig.clone().sub(cab); if (!dir.lengthSq()) dir.copy(meta).sub(cab);
        sig.copy(cab).addScaledVector(dir.normalize(), e.largo);
        if (e.c.suelo !== false && e.chocaSuelo && sig.y < sueloY) sig.y = sueloY; // lo que ya toca el suelo en reposo (pies, alas bajas) no se frena
        e.prev.copy(e.cur); e.cur.copy(sig);
        // girar el hueso para que su punta apunte a la nueva posición
        const dMeta = meta.clone().sub(cab).normalize(), dNueva = sig.clone().sub(cab).normalize();
        const giro = new THREE.Quaternion().setFromUnitVectors(dMeta, dNueva);
        const mundo = h.obj.getWorldQuaternion(new THREE.Quaternion());
        const padre = h.obj.parent.getWorldQuaternion(new THREE.Quaternion());
        h.obj.quaternion.copy(padre.invert().multiply(giro.multiply(mundo)));
        h.obj.updateMatrixWorld(true);
        if (vuelta === vueltas - 1) ponerClave(h, k, false, 'lineal');
      }
    }
  }
  aplicarPose(f); todo(); programarGuardado(); vibrar('media');
  avisar(`Físicas simuladas: ${fisicos.size} huesos con claves en los ${total} fotogramas. Dale a reproducir.`, 4000);
  emitir('fisicas:simular');
}
function pintarHojaFisica() {
  const c = $('#tFisicaCuerpo'); if (!c) return;
  c.innerHTML = '';
  const el = (t, cls, h) => { const e = document.createElement(t); if (cls) e.className = cls; if (h != null) e.innerHTML = h; return e; };
  const ayudaP = (t) => { const p = el('p', 'ayuda'); p.textContent = t; return p; };
  const btn = (t, fn, cls = '') => { const b = el('button', 'boton ' + cls); b.textContent = t; b.addEventListener('click', fn); return b; };
  c.appendChild(ayudaP('Los huesos con físicas se mueven solos con inercia, gravedad y rebote cuando el cuerpo se mueve: pelo, colas, orejas, capas. Anima el cuerpo primero y luego simula.'));
  { // v2 (5): el interruptor de Foot IK también vive aquí
    const rigF = rigConf();
    const lf = el('label', 'interruptor'); lf.innerHTML = '<input type="checkbox"> Pies firmes en el suelo al reproducir';
    lf.querySelector('input').checked = !!rigF.footIK;
    lf.querySelector('input').addEventListener('change', (e) => { rigF.footIK = e.target.checked; programarGuardado(); aplicarPose(f); pedirRender(); });
    c.appendChild(lf);
  }
  const h = sel && porId.get(sel);
  const fila = el('div', 'chips envolver t-poses');
  for (const [k, p] of Object.entries(PRESETS_FISICA)) {
    const b = el('button'); b.textContent = '+ ' + p.nombre; b.dataset.fisica = k; b.disabled = !h;
    b.addEventListener('click', () => {
      apuntar();
      (P.fisicas ||= []).push({ raiz: h.id, preset: k, rigidez: p.rigidez, amortiguacion: p.amortiguacion, gravedad: p.gravedad, suelo: true });
      programarGuardado(); pintarHojaFisica(); emitir('fisicas:anadir');
      avisar(`«${h.nombre}» y los ${cadenaFisica(h.id).length - 1} huesos que cuelgan de él tendrán física de ${p.nombre.toLowerCase()}.`, 3000);
    });
    fila.appendChild(b);
  }
  c.appendChild(el('div', 'campo', h ? `Añadir «${h.nombre}» y lo que cuelga de él como:` : 'Toca primero el primer hueso de la cadena (base del pelo, de la cola…)'));
  c.appendChild(fila);
  for (const [i, cad] of (P.fisicas || []).entries()) {
    const hb = porId.get(cad.raiz); if (!hb) continue;
    const g = el('div', 'grupo');
    g.appendChild(el('b', '', `${PRESETS_FISICA[cad.preset]?.nombre || 'Cadena'}: ${hb.nombre} (${cadenaFisica(cad.raiz).length} huesos)`));
    for (const [k, n] of [['rigidez', 'Rigidez (vuelve a su forma)'], ['amortiguacion', 'Frenado (menos rebote)'], ['gravedad', 'Peso (gravedad)']]) {
      const l = el('label', 'ajuste'); l.innerHTML = `${n} <span>${Math.round(cad[k] * 100)}%</span><input type="range" min="1" max="100" value="${Math.round(cad[k] * 100)}">`;
      const inp = l.querySelector('input'); inp.addEventListener('input', () => { cad[k] = inp.value / 100; l.querySelector('span').textContent = inp.value + '%'; });
      inp.addEventListener('change', programarGuardado);
      g.appendChild(l);
    }
    g.appendChild(btn('Quitar esta cadena (y sus claves)', () => { apuntar(); for (const x of cadenaFisica(cad.raiz)) delete P.pistas[x.id]; P.fisicas.splice(i, 1); todo(); programarGuardado(); pintarHojaFisica(); }));
    c.appendChild(g);
  }
  const s = btn('Simular y crear las claves', simularFisicas, 'principal ancho'); s.id = 'tFisicaSimular'; s.disabled = !(P.fisicas || []).length;
  c.appendChild(s);
  const hp = btn('Añadir huesos de pelo a este modelo', empezarPelo, 'ancho'); hp.id = 'tPeloEmpezar'; c.appendChild(hp);
  c.appendChild(ayudaP('Si tu modelo no tiene huesos en el pelo: «Añadir huesos de pelo» → pinta el pelo → traza los mechones de la raíz a la punta → «Crear huesos». Cada vez que cambies la animación del cuerpo, vuelve a simular.'));
}

// ======================================================================
// HUESOS DE PELO para modelos que ya tienen esqueleto: se pinta qué es pelo, se trazan los mechones
// (raíz → punta) y la app crea cadenas de huesos colgadas de la cabeza, con pesos solo en lo pintado.
// ======================================================================
let pelo = null; // { fase: 'pintar' | 'mechon', radio, mallas: [{ m, mundo: Float32Array, marca: Uint8Array }], rejilla, mechones: [[Vector3]], actual: [], grupo }
function rejillaVertices(mallas, celda) {
  const mapa = new Map(), inv = 1 / celda;
  mallas.forEach((x, mi) => { const w = x.mundo; for (let i = 0; i < w.length / 3; i++) { const k = `${Math.floor(w[i * 3] * inv)},${Math.floor(w[i * 3 + 1] * inv)},${Math.floor(w[i * 3 + 2] * inv)}`; let l = mapa.get(k); if (!l) { l = []; mapa.set(k, l); } l.push(mi, i); } });
  return { mapa, inv };
}
function empezarPelo() {
  const cab = huesos.find((h) => h.rol === 'cabeza');
  if (!cab || !huesos[0]?.obj.isBone) { avisar('Esto necesita un modelo con esqueleto y hueso de cabeza (Head).', 4000); return; }
  if (!mallasModelo().some((m) => m.isSkinnedMesh)) { avisar('El modelo no tiene malla con piel (skin).', 4000); return; }
  cerrarHoja(); pararReproduccion(); pararClip();
  $('#tCargando').hidden = false; $('#tCargando span').textContent = 'Preparando…';
  setTimeout(() => {
    try {
      crearProxyCara();
      const v = new THREE.Vector3();
      const mallas = mallasModelo().filter((m) => m.isSkinnedMesh).map((m) => {
        const n = m.geometry.attributes.position.count, w = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
        return { m, mundo: w, marca: new Uint8Array(n) };
      });
      const radio = tamModelo * 0.03;
      pelo = { fase: 'pintar', radio, mallas, rejilla: rejillaVertices(mallas, radio), mechones: [], actual: [], grupo: new THREE.Group(), puntos: null, borrar: false };
      escena.add(pelo.grupo);
      ayudas.huesos = false; textos();
      orb.objetivo.copy(cab.obj.getWorldPosition(new THREE.Vector3())); orb.dist = tamModelo * 0.9; orb.theta = Math.PI; orb.phi = Math.PI / 2;
      pintarBarraPelo(); dibujarPelo();
      avisar('Paso 1: PINTA EL PELO con el dedo (se marca en naranja). Gira con dos dedos para ver la espalda. Luego toca «Mechones».', 7000);
      emitir('pelo:empezar');
    } finally { $('#tCargando').hidden = true; $('#tCargando span').textContent = 'Cargando modelo…'; }
  }, 30);
}
function pintarBarraPelo() {
  let b = $('#tBarraPelo');
  if (!b) {
    b = document.createElement('div'); b.id = 'tBarraPelo'; b.className = 'barra-seleccion flotante t-barra-pelo';
    $('#tZona').appendChild(b);
  }
  b.hidden = !pelo;
  if (!pelo) return;
  b.innerHTML = '';
  const bt = (t, fn, cls = '', id) => { const x = document.createElement('button'); x.className = 'boton ' + cls; x.textContent = t; if (id) x.id = id; x.addEventListener('click', fn); b.appendChild(x); return x; };
  bt('Pintar', () => { pelo.fase = 'pintar'; pelo.borrar = false; pintarBarraPelo(); }, pelo.fase === 'pintar' && !pelo.borrar ? 'activo' : '', 'tPeloPintar');
  bt('Borrar', () => { pelo.fase = 'pintar'; pelo.borrar = true; pintarBarraPelo(); }, pelo.borrar ? 'activo' : '');
  bt('Mechones', () => { pelo.fase = 'mechon'; pelo.borrar = false; pintarBarraPelo(); avisar('Paso 2: toca de la RAÍZ a la PUNTA de un mechón, 3 a 6 puntos siguiendo su curva. «Fin mechón» y sigue con otro.', 7000); emitir('pelo:mechones'); }, pelo.fase === 'mechon' ? 'activo' : '', 'tPeloMechones');
  if (pelo.fase === 'mechon') { bt('Fin mechón', terminarMechon, '', 'tPeloFin'); bt('↶', () => { pelo.actual.pop(); dibujarPelo(); }); }
  bt('Crear huesos', crearHuesosPelo, 'principal', 'tPeloCrear');
  bt('✕', salirPelo);
}
function salirPelo() {
  if (!pelo) return;
  escena.remove(pelo.grupo); pelo = null; proxyCara?.geometry.dispose(); proxyCara = null;
  ayudas.huesos = true; pintarBarraPelo(); textos(); pedirRender();
}
function puntoEnPelo(x, y) {
  const r = $('#tZona').getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camara);
  return ray.intersectObject(proxyCara, false)[0] || null;
}
function pintarPeloEn(x, y) {
  const hit = puntoEnPelo(x, y); if (!hit) return;
  const { mapa, inv } = pelo.rejilla, p = hit.point, R = pelo.radio, R2 = R * R;
  const cx = Math.floor(p.x * inv), cy = Math.floor(p.y * inv), cz = Math.floor(p.z * inv);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const l = mapa.get(`${cx + a},${cy + b},${cz + c}`); if (!l) continue;
    for (let k = 0; k < l.length; k += 2) {
      const x2 = pelo.mallas[l[k]], i = l[k + 1], w = x2.mundo;
      if ((w[i * 3] - p.x) ** 2 + (w[i * 3 + 1] - p.y) ** 2 + (w[i * 3 + 2] - p.z) ** 2 <= R2) x2.marca[i] = pelo.borrar ? 0 : 1;
    }
  }
  dibujarPelo();
}
let tDibujoPelo = 0;
function dibujarPelo() {
  if (!pelo) return;
  cancelAnimationFrame(tDibujoPelo);
  tDibujoPelo = requestAnimationFrame(() => {
    if (!pelo) return;
    pelo.grupo.clear();
    const pts = [];
    for (const x of pelo.mallas) for (let i = 0; i < x.marca.length; i++) if (x.marca[i]) pts.push(x.mundo[i * 3], x.mundo[i * 3 + 1], x.mundo[i * 3 + 2]);
    if (pts.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const nube = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff8a4c, size: tamModelo * 0.004, depthTest: true, transparent: true, opacity: 0.85 }));
      pelo.grupo.add(nube);
    }
    const r = tamModelo * 0.006;
    for (const cad of [...pelo.mechones, pelo.actual]) {
      if (!cad.length) continue;
      for (const p of cad) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: cad === pelo.actual ? 0x5cc8ff : 0xffffff, depthTest: false })); s.position.copy(p); s.renderOrder = 1001; pelo.grupo.add(s); }
      if (cad.length > 1) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(cad), new THREE.LineBasicMaterial({ color: 0x5cc8ff, depthTest: false })); l.renderOrder = 1000; pelo.grupo.add(l); }
    }
    pedirRender();
  });
}
function tocarMechon(x, y) {
  const hit = puntoEnPelo(x, y); if (!hit) { avisar('Toca encima del pelo', 1200); return; }
  // el hueso va un poco por dentro del mechón
  const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3();
  pelo.actual.push(hit.point.clone().addScaledVector(n, -tamModelo * 0.008));
  dibujarPelo(); emitir('pelo:punto');
}
function terminarMechon() {
  if (pelo.actual.length < 2) { avisar('Un mechón necesita al menos 2 puntos (raíz y punta)', 2500); return; }
  pelo.mechones.push(pelo.actual); pelo.actual = []; dibujarPelo();
  avisar(`${pelo.mechones.length} mechón(es). Traza otro o toca «Crear huesos».`, 3000); emitir('pelo:mechon');
}
function distSegmento(p, a, b) {
  const ab = b.clone().sub(a), t = limitar(p.clone().sub(a).dot(ab) / (ab.lengthSq() || 1e-12), 0, 1);
  return { d: p.distanceTo(a.clone().addScaledVector(ab, t)), t };
}
async function crearHuesosPelo() {
  if (pelo.actual.length >= 2) terminarMechon();
  const marcados = pelo.mallas.reduce((s, x) => s + x.marca.reduce((a, b) => a + b, 0), 0);
  if (!pelo.mechones.length) { avisar('Traza al menos un mechón (botón «Mechones»).', 3000); return; }
  if (!marcados) { avisar('Pinta primero el pelo (botón «Pintar»).', 3000); return; }
  $('#tCargando').hidden = false; $('#tCargando span').textContent = 'Creando huesos de pelo…';
  await new Promise((r) => setTimeout(r, 30));
  try {
    reposo(); raiz.updateMatrixWorld(true);
    const cab = huesos.find((h) => h.rol === 'cabeza').obj;
    const nuevosHuesos = []; // [{ bone, mechon, segmento }]
    const puntas = [];
    const existentes = new Set(huesos.map((h) => h.nombre));
    pelo.mechones.forEach((pts, mi) => {
      let padre = cab;
      for (let k = 0; k < pts.length - 1; k++) {
        const b = new THREE.Bone(); let nombre = `Pelo${mi + 1}_${k + 1}`; while (existentes.has(nombre)) nombre += 'b'; b.name = nombre; existentes.add(nombre);
        padre.updateMatrixWorld(true);
        b.position.copy(padre.worldToLocal(pts[k].clone()));
        padre.add(b); b.updateMatrixWorld(true);
        nuevosHuesos.push({ bone: b, mechon: mi, seg: k, a: pts[k], b: pts[k + 1] });
        padre = b;
      }
      // hueso final en la punta (para que el último tramo tenga dirección)
      const fin = new THREE.Bone(); fin.name = `Pelo${mi + 1}_punta`; padre.updateMatrixWorld(true); fin.position.copy(padre.worldToLocal(pts[pts.length - 1].clone())); padre.add(fin); puntas.push(fin);
    });
    raiz.updateMatrixWorld(true);
    const maxD = pelo.radio * 4;
    for (const x of pelo.mallas) {
      const m = x.m, viejo = m.skeleton, base = viejo.bones.length;
      // las puntas también van al esqueleto (sin peso) para que se guarden como huesos
      const bones = [...viejo.bones, ...nuevosHuesos.map((h) => h.bone), ...puntas];
      const inversas = [...viejo.boneInverses, ...nuevosHuesos.map((h) => h.bone.matrixWorld.clone().invert()), ...puntas.map((b) => b.matrixWorld.clone().invert())];
      const sk = new THREE.Skeleton(bones, inversas);
      const SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight, n = SI.count;
      const ji = new Uint16Array(n * 4), wi = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { ji[i * 4 + c] = SI.getComponent(i, c); wi[i * 4 + c] = SW.getComponent(i, c); }
      const p = new THREE.Vector3();
      let cambiados = 0;
      // pesos nuevos (mapa hueso→peso) de cada vértice pintado
      const nuevos = new Map();
      const porMechon = new Map(); nuevosHuesos.forEach((h, k) => { if (!porMechon.has(h.mechon)) porMechon.set(h.mechon, []); porMechon.get(h.mechon).push(k); });
      for (let i = 0; i < n; i++) {
        if (!x.marca[i]) continue;
        p.set(x.mundo[i * 3], x.mundo[i * 3 + 1], x.mundo[i * 3 + 2]);
        // distancia a cada mechón (su tramo más cercano)
        const cand = [];
        for (const [mi, ks] of porMechon) { let mejor = null; for (const k of ks) { const r = distSegmento(p, nuevosHuesos[k].a, nuevosHuesos[k].b); if (!mejor || r.d < mejor.d) mejor = { ...r, k }; } cand.push(mejor); }
        cand.sort((a2, b2) => a2.d - b2.d);
        if (cand[0].d > maxD) continue;
        const usados = cand.filter((c2) => c2.d < cand[0].d * 1.6 + pelo.radio * 0.5).slice(0, 2);
        let suma = 0; for (const c2 of usados) { c2.w = 1 / Math.pow(c2.d + pelo.radio * 0.3, 2); suma += c2.w; }
        const pesos = new Map(); let alfa = 0;
        for (const c2 of usados) {
          const h = nuevosHuesos[c2.k], frac = c2.w / suma;
          // a lo largo del mechón: mezcla con el tramo anterior (al empezar) o el siguiente (al acabar)
          const prev = nuevosHuesos[c2.k - 1]?.mechon === h.mechon ? c2.k - 1 : -1, sig = nuevosHuesos[c2.k + 1]?.mechon === h.mechon ? c2.k + 1 : -1;
          const add = (k, w) => pesos.set(base + k, (pesos.get(base + k) || 0) + w * frac);
          if (c2.t < 0.5 && prev >= 0) { const u = 0.5 - c2.t; add(prev, u * 0.5); add(c2.k, 1 - u * 0.5); }
          else if (c2.t >= 0.5 && sig >= 0) { const u = c2.t - 0.5; add(sig, u * 0.5); add(c2.k, 1 - u * 0.5); }
          else add(c2.k, 1);
          alfa += frac * (h.seg === 0 ? Math.min(1, c2.t / 0.35) : 1); // en la raíz se mezcla con la cabeza
        }
        const total = new Map();
        for (let c = 0; c < 4; c++) if (wi[i * 4 + c] > 0) total.set(ji[i * 4 + c], (total.get(ji[i * 4 + c]) || 0) + wi[i * 4 + c] * (1 - alfa));
        for (const [b2, w] of pesos) total.set(b2, (total.get(b2) || 0) + w * alfa);
        nuevos.set(i, total);
      }
      // suavizar los pesos sobre la malla (sin escalones entre tramos ni con la ropa de alrededor)
      const vecinos = new Map();
      const I = m.geometry.index ? m.geometry.index.array : null, nt = I ? I.length : n;
      for (let k = 0; k < nt; k += 3) {
        const t = [I ? I[k] : k, I ? I[k + 1] : k + 1, I ? I[k + 2] : k + 2];
        for (const a2 of t) { if (!nuevos.has(a2)) continue; let l = vecinos.get(a2); if (!l) { l = new Set(); vecinos.set(a2, l); } for (const b2 of t) if (b2 !== a2) l.add(b2); }
      }
      const pesosDe = (v) => nuevos.get(v) || (() => { const mm = new Map(); for (let c = 0; c < 4; c++) if (wi[v * 4 + c] > 0) mm.set(ji[v * 4 + c], (mm.get(ji[v * 4 + c]) || 0) + wi[v * 4 + c]); return mm; })();
      for (let pasada = 0; pasada < 4; pasada++) {
        const sig = new Map();
        for (const [v, mapa] of nuevos) {
          const r2 = new Map(); const vs = vecinos.get(v) || new Set();
          for (const [b2, w] of mapa) r2.set(b2, w * 0.5);
          const k = 0.5 / Math.max(1, vs.size);
          for (const u of vs) for (const [b2, w] of pesosDe(u)) r2.set(b2, (r2.get(b2) || 0) + w * k);
          if (!vs.size) for (const [b2, w] of mapa) r2.set(b2, w);
          sig.set(v, r2);
        }
        for (const [v, r2] of sig) nuevos.set(v, r2);
      }
      for (const [i, total] of nuevos) {
        const top = [...total.entries()].sort((a2, b2) => b2[1] - a2[1]).slice(0, 4); const sm = top.reduce((a2, b2) => a2 + b2[1], 0) || 1;
        for (let c = 0; c < 4; c++) { ji[i * 4 + c] = top[c] ? top[c][0] : 0; wi[i * 4 + c] = top[c] ? top[c][1] / sm : 0; }
        cambiados++;
      }
      m.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4));
      m.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wi, 4));
      m.bind(sk, m.bindMatrix);
      console.info('pelo: vértices con nuevos pesos', cambiados);
    }
    const mechones = pelo.mechones.length, nb = nuevosHuesos.length;
    salirPelo();
    prepararHuesos();
    // físicas de pelo para cada mechón
    for (let mi = 0; mi < mechones; mi++) { const id = `Pelo${mi + 1}_1`; if (porId.has(id) && !(P.fisicas || []).some((c) => c.raiz === id)) { const p = PRESETS_FISICA.pelo; (P.fisicas ||= []).push({ raiz: id, preset: 'pelo', rigidez: p.rigidez, amortiguacion: p.amortiguacion, gravedad: p.gravedad, suelo: true }); } }
    // el modelo con sus huesos nuevos se guarda en el proyecto (el anterior queda como original)
    const imp = await import('./importarModelo.js');
    const blob = await imp.aGLB(raiz, clips);
    const archivoId = 'modelo-' + nuevoId();
    nuevas.set(archivoId, blob);
    const original = P.modelo.original || (P.modelo.tipo === 'archivo' ? P.modelo.archivoId : null);
    P.modelo = { ...P.modelo, tipo: 'archivo', archivoId, nombre: (P.modelo.nombre || 'modelo').replace(/\.(glb|gltf|fbx|obj)$/i, '').replace(/_pelo$/, '') + '_pelo.glb', original };
    programarGuardado(300); aplicarPose(f); todo();
    avisar(`${nb} huesos de pelo en ${mechones} mechón(es), con físicas de pelo listas. Anima el cuerpo y toca Físicas → Simular.`, 6000);
    emitir('pelo:creado');
  } catch (e) { console.error(e); avisar('No se pudieron crear los huesos: ' + (e?.message || e), 5000); }
  finally { $('#tCargando').hidden = true; $('#tCargando span').textContent = 'Cargando modelo…'; }
}
