// Plantillas de práctica: guías que van debajo del dibujo, con transparencia y difuminado.
// Todas están dibujadas con código en un espacio de 1000×1000 (no son imágenes de nadie).
// Las de animación cambian en cada fotograma: muestran la pose o la posición que toca.

const AZUL = '#1d5fe0';
const PI = Math.PI;

function trazo(ctx, ancho = 4, alfa = 1, discontinua = false) {
  ctx.strokeStyle = AZUL;
  ctx.fillStyle = AZUL;
  ctx.lineWidth = ancho;
  ctx.globalAlpha = alfa;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(discontinua ? [14, 12] : []);
}
function linea(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function elipse(ctx, x, y, rx, ry, rot = 0, a0 = 0, a1 = 2 * PI) { ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, a0, a1); ctx.stroke(); }
function punto(ctx, x, y, r = 7) { ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * PI); ctx.fill(); }
function texto(ctx, t, x = 40, y = 60, tam = 34) {
  ctx.save(); ctx.globalAlpha = 0.8; ctx.setLineDash([]); ctx.font = `600 ${tam}px system-ui, sans-serif`; ctx.fillStyle = AZUL; ctx.fillText(t, x, y); ctx.restore();
}
const suave = (t) => t * t * (3 - 2 * t);

// ---------- figura de palitos (vista de lado, mirando a la derecha) ----------
// Ángulos en radianes desde "hacia abajo"; positivo = hacia delante.
function figura(ctx, p) {
  const H = { x: p.x, y: p.cadera };
  const lean = p.lean;
  const N = { x: H.x + 170 * Math.sin(lean), y: H.y - 170 * Math.cos(lean) };
  const C = { x: N.x + 62 * Math.sin(lean), y: N.y - 62 * Math.cos(lean) };
  const pierna = (muslo, rodilla) => {
    const K = { x: H.x + 120 * Math.sin(muslo), y: H.y + 120 * Math.cos(muslo) };
    const sh = muslo - rodilla;
    const A = { x: K.x + 120 * Math.sin(sh), y: K.y + 120 * Math.cos(sh) };
    const T = { x: A.x + 38 * Math.cos(sh), y: A.y - 38 * Math.sin(sh) };
    ctx.beginPath(); ctx.moveTo(H.x, H.y); ctx.lineTo(K.x, K.y); ctx.lineTo(A.x, A.y); ctx.lineTo(T.x, T.y); ctx.stroke();
    punto(ctx, K.x, K.y, 8);
  };
  const brazo = (hombro, codo) => {
    const S = { x: N.x + 12 * Math.sin(lean), y: N.y + 12 * Math.cos(lean) };
    const a1 = hombro + lean, a2 = hombro + codo + lean;
    const E = { x: S.x + 92 * Math.sin(a1), y: S.y + 92 * Math.cos(a1) };
    const W = { x: E.x + 86 * Math.sin(a2), y: E.y + 86 * Math.cos(a2) };
    ctx.beginPath(); ctx.moveTo(S.x, S.y); ctx.lineTo(E.x, E.y); ctx.lineTo(W.x, W.y); ctx.stroke();
    punto(ctx, E.x, E.y, 7); punto(ctx, W.x, W.y, 9);
  };
  // lado lejano, más claro
  trazo(ctx, 7, 0.4); pierna(p.lejos.muslo, p.lejos.rodilla); brazo(p.lejos.hombro, p.lejos.codo);
  trazo(ctx, 8, 1);
  linea(ctx, H.x, H.y, N.x, N.y);
  punto(ctx, H.x, H.y, 10);
  elipse(ctx, C.x, C.y, 48, 54, lean);
  // nariz para saber hacia dónde mira
  linea(ctx, C.x + 44 * Math.cos(lean), C.y + 44 * Math.sin(lean), C.x + 62 * Math.cos(lean), C.y + 50 * Math.sin(lean) + 6);
  pierna(p.cerca.muslo, p.cerca.rodilla); brazo(p.cerca.hombro, p.cerca.codo);
  return C;
}

function cabezaDe(p) {
  return { x: p.x + 232 * Math.sin(p.lean), y: p.cadera - 232 * Math.cos(p.lean) };
}

function poseCaminar(i, n) {
  const lado = (f) => {
    const muslo = 0.42 * Math.cos(f);
    const rodilla = 0.1 + 1.0 * Math.pow(Math.max(0, -Math.sin(f)), 1.3);
    const hombro = -0.45 * Math.cos(f);
    const codo = 0.25 + 0.45 * Math.max(0, hombro) / 0.45;
    return { muslo, rodilla, hombro, codo };
  };
  const f = (2 * PI * i) / n;
  return { x: 500, cadera: 520 + 16 * Math.sin(2 * f), lean: 0.07, cerca: lado(f), lejos: lado(f + PI) };
}

const CLAVES_SALTO = [
  [0,  { x: 300, cadera: 520, lean: 0.03, muslo: 0, rodilla: 0.05, hombro: 0.05, codo: 0.2 }],
  [2,  { x: 300, cadera: 615, lean: 0.55, muslo: 0.9, rodilla: 1.7, hombro: -0.9, codo: 0.2 }],
  [4,  { x: 380, cadera: 455, lean: 0.2, muslo: -0.1, rodilla: 0.05, hombro: 2.6, codo: 0.1 }],
  [6,  { x: 500, cadera: 290, lean: 0.1, muslo: 1.2, rodilla: 1.6, hombro: 1.8, codo: 0.3 }],
  [8,  { x: 620, cadera: 410, lean: 0.05, muslo: 0.4, rodilla: 0.4, hombro: 1.2, codo: 0.2 }],
  [9,  { x: 670, cadera: 515, lean: 0.2, muslo: 0.3, rodilla: 0.4, hombro: 0.9, codo: 0.3 }],
  [10, { x: 690, cadera: 615, lean: 0.55, muslo: 0.9, rodilla: 1.7, hombro: 0.5, codo: 0.5 }],
  [11, { x: 700, cadera: 540, lean: 0.1, muslo: 0.15, rodilla: 0.3, hombro: 0.2, codo: 0.3 }],
  [12, { x: 700, cadera: 520, lean: 0.03, muslo: 0, rodilla: 0.05, hombro: 0.05, codo: 0.2 }],
];
const NOMBRES_SALTO = ['Reposo', 'Bajando', 'Anticipación', 'Empuje', 'Despegue', 'Subiendo', 'Punto más alto',
  'Bajando', 'Estirando piernas', 'Contacto', 'Aterrizaje (absorbe)', 'Recuperación'];

function poseSalto(i) {
  let a = CLAVES_SALTO[0], b = CLAVES_SALTO[1];
  for (let k = 0; k < CLAVES_SALTO.length - 1; k++) {
    if (i >= CLAVES_SALTO[k][0] && i <= CLAVES_SALTO[k + 1][0]) { a = CLAVES_SALTO[k]; b = CLAVES_SALTO[k + 1]; break; }
  }
  const t = suave((i - a[0]) / (b[0] - a[0]));
  const v = {};
  for (const k in a[1]) v[k] = a[1][k] + (b[1][k] - a[1][k]) * t;
  const lado = (d) => ({ muslo: v.muslo + d, rodilla: v.rodilla, hombro: v.hombro + d * 2, codo: v.codo });
  return { x: v.x, cadera: v.cadera + 60, lean: v.lean, cerca: lado(0.06), lejos: lado(-0.1) };
}

// ---------- pelota ----------
function pelota(i, n) {
  const t = i / n;
  const suelo = 850, alto = 600, r = 60;
  const y = suelo - r - alto * (1 - Math.pow(2 * t - 1, 2));
  let rx = r, ry = r;
  if (i === 0) { rx = r * 1.35; ry = r * 0.62; }
  else if (i === 1 || i === n - 1) { rx = r * 0.85; ry = r * 1.2; }
  return { x: 500, y: i === 0 ? suelo - ry : y, rx, ry };
}
const NOMBRES_PELOTA = (i, n) => i === 0 ? 'Contacto: se aplasta' : (i === 1 || i === n - 1) ? 'Rápida: se estira' : (i === n / 2 ? 'Arriba: va lenta' : '');

export const PLANTILLAS = [
  // ---------------- práctica de trazo ----------------
  { clave: 'lineas', grupo: 'Práctica de trazo', nombre: 'Líneas rectas', dibujar(ctx) {
    trazo(ctx, 3, 0.9);
    for (let k = 0; k < 7; k++) { const y = 90 + k * 55; linea(ctx, 70, y, 450, y); punto(ctx, 70, y); punto(ctx, 450, y); }
    for (let k = 0; k < 7; k++) { const x = 560 + k * 55; linea(ctx, x, 70, x, 450); punto(ctx, x, 70); punto(ctx, x, 450); }
    for (let k = 0; k < 7; k++) { const o = k * 55; linea(ctx, 70 + o, 930, 70 + o + 250, 560); punto(ctx, 70 + o, 930); punto(ctx, 320 + o, 560); }
    for (let k = 0; k < 7; k++) { const o = k * 55; linea(ctx, 560 + o, 560, 560 + o + 120, 930); punto(ctx, 560 + o, 560); punto(ctx, 680 + o, 930); }
  } },
  { clave: 'circulos', grupo: 'Práctica de trazo', nombre: 'Círculos y óvalos', dibujar(ctx) {
    trazo(ctx, 3, 0.9);
    [190, 500, 810].forEach((x) => elipse(ctx, x, 170, 125, 125));
    [125, 375, 625, 875].forEach((x) => elipse(ctx, x, 420, 90, 90));
    [110, 305, 500, 695, 890].forEach((x, k) => elipse(ctx, x, 630, 80, 42, (k - 2) * 0.4));
    [85, 250, 415, 585, 750, 915].forEach((x) => elipse(ctx, x, 840, 55, 55));
  } },
  { clave: 'ondas', grupo: 'Práctica de trazo', nombre: 'Ondas y bucles', dibujar(ctx) {
    trazo(ctx, 3, 0.9);
    [[120, 40, 3], [270, 60, 5], [420, 25, 8]].forEach(([y, a, f]) => {
      ctx.beginPath();
      for (let x = 60; x <= 940; x += 4) { const yy = y + a * Math.sin(((x - 60) / 880) * f * 2 * PI); x === 60 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
      ctx.stroke();
    });
    [[600, 50], [800, 35]].forEach(([y, r]) => {
      ctx.beginPath();
      for (let t = 0; t <= 9 * 2 * PI; t += 0.05) { const x = 90 + t * 26 - r * Math.sin(t) * 0.9, yy = y - r * Math.cos(t) * 1.4 + r; t === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
      ctx.stroke();
    });
  } },
  // ---------------- construcción ----------------
  { clave: 'formas', grupo: 'Formas y perspectiva', nombre: 'Formas básicas 3D', dibujar(ctx) {
    trazo(ctx, 4);
    // cubo
    const c = [[110, 200], [300, 150], [420, 230], [230, 280]];
    ctx.beginPath(); c.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.stroke();
    [[110, 200], [230, 280], [420, 230]].forEach(([x, y]) => linea(ctx, x, y, x, y + 200));
    linea(ctx, 110, 400, 230, 480); linea(ctx, 230, 480, 420, 430);
    trazo(ctx, 3, 0.5, true); linea(ctx, 300, 150, 300, 350); linea(ctx, 300, 350, 110, 400); linea(ctx, 300, 350, 420, 430);
    // esfera
    trazo(ctx, 4); elipse(ctx, 740, 300, 170, 170);
    trazo(ctx, 3, 0.6); elipse(ctx, 740, 300, 170, 55, 0, 0, PI); elipse(ctx, 740, 300, 60, 170, 0, -PI / 2, PI / 2);
    trazo(ctx, 3, 0.4, true); elipse(ctx, 740, 300, 170, 55, 0, PI, 2 * PI); elipse(ctx, 740, 300, 60, 170, 0, PI / 2, 3 * PI / 2);
    // cilindro
    trazo(ctx, 4); elipse(ctx, 260, 600, 140, 50); linea(ctx, 120, 600, 120, 860); linea(ctx, 400, 600, 400, 860);
    elipse(ctx, 260, 860, 140, 50, 0, 0, PI); trazo(ctx, 3, 0.4, true); elipse(ctx, 260, 860, 140, 50, 0, PI, 2 * PI);
    // cono
    trazo(ctx, 4); linea(ctx, 740, 560, 600, 860); linea(ctx, 740, 560, 880, 860); elipse(ctx, 740, 860, 140, 48, 0, 0, PI);
    trazo(ctx, 3, 0.4, true); elipse(ctx, 740, 860, 140, 48, 0, PI, 2 * PI);
  } },
  { clave: 'perspectiva1', grupo: 'Formas y perspectiva', nombre: 'Perspectiva 1 punto', dibujar(ctx) {
    const fx = 500, fy = 420;
    trazo(ctx, 2, 0.35);
    for (let a = 0; a < 360; a += 12) { const r = a * PI / 180; linea(ctx, fx, fy, fx + 1200 * Math.cos(r), fy + 1200 * Math.sin(r)); }
    trazo(ctx, 4, 0.9); linea(ctx, 0, fy, 1000, fy); punto(ctx, fx, fy, 10); texto(ctx, 'Horizonte', 30, fy - 16, 28);
    // caja de ejemplo
    const f = [[180, 600], [420, 600], [420, 800], [180, 800]], k = 0.3;
    const atras = f.map(([x, y]) => [x + (fx - x) * k, y + (fy - y) * k]);
    trazo(ctx, 4);
    ctx.beginPath(); f.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.stroke();
    [0, 1, 2].forEach((i) => linea(ctx, f[i][0], f[i][1], atras[i][0], atras[i][1]));
    linea(ctx, atras[0][0], atras[0][1], atras[1][0], atras[1][1]); linea(ctx, atras[1][0], atras[1][1], atras[2][0], atras[2][1]);
  } },
  { clave: 'perspectiva2', grupo: 'Formas y perspectiva', nombre: 'Perspectiva 2 puntos', dibujar(ctx) {
    const fy = 380, f1 = [20, fy], f2 = [980, fy];
    trazo(ctx, 2, 0.3);
    for (let a = -60; a <= 60; a += 6) {
      const r = a * PI / 180;
      linea(ctx, f1[0], f1[1], f1[0] + 1400 * Math.cos(r), f1[1] + 1400 * Math.sin(r));
      linea(ctx, f2[0], f2[1], f2[0] - 1400 * Math.cos(r), f2[1] + 1400 * Math.sin(r));
    }
    trazo(ctx, 4, 0.9); linea(ctx, 0, fy, 1000, fy); punto(ctx, f1[0], fy, 10); punto(ctx, f2[0], fy, 10);
    const hacia = ([x, y], [px, py], t) => [x + (px - x) * t, y + (py - y) * t];
    const arriba = [500, 520], abajo = [500, 800];
    const ai = hacia(arriba, f1, 0.4), bi = hacia(abajo, f1, 0.4), ad = hacia(arriba, f2, 0.35), bd = hacia(abajo, f2, 0.35);
    trazo(ctx, 4);
    linea(ctx, ...arriba, ...abajo); linea(ctx, ...ai, ...bi); linea(ctx, ...ad, ...bd);
    linea(ctx, ...arriba, ...ai); linea(ctx, ...arriba, ...ad); linea(ctx, ...abajo, ...bi); linea(ctx, ...abajo, ...bd);
  } },
  { clave: 'cabeza', grupo: 'Figura humana', nombre: 'Cabeza de frente', dibujar(ctx) {
    const cx = 500;
    trazo(ctx, 4); elipse(ctx, cx, 380, 190, 190);
    ctx.beginPath(); ctx.moveTo(318, 450); ctx.quadraticCurveTo(345, 700, cx, 760); ctx.quadraticCurveTo(655, 700, 682, 450); ctx.stroke();
    trazo(ctx, 2, 0.5, true);
    linea(ctx, cx, 150, cx, 800);
    [[380, 'Cejas'], [475, 'Ojos (mitad)'], [570, 'Base de la nariz'], [635, 'Boca'], [760, 'Barbilla']].forEach(([y, t]) => {
      linea(ctx, 250, y, 750, y); texto(ctx, t, 765, y + 8, 22);
    });
    trazo(ctx, 3, 0.8);
    elipse(ctx, cx - 85, 475, 45, 20); elipse(ctx, cx + 85, 475, 45, 20);
    elipse(ctx, 312, 475, 22, 55); elipse(ctx, 688, 475, 22, 55);
    linea(ctx, cx - 35, 570, cx + 35, 570); linea(ctx, cx - 55, 635, cx + 55, 635);
    linea(ctx, 420, 720, 405, 920); linea(ctx, 580, 720, 595, 920);
  } },
  { clave: 'perfil', grupo: 'Figura humana', nombre: 'Cabeza de perfil', dibujar(ctx) {
    trazo(ctx, 4); elipse(ctx, 470, 380, 190, 190);
    ctx.beginPath(); ctx.moveTo(655, 330); ctx.lineTo(668, 400); ctx.quadraticCurveTo(720, 520, 715, 565); ctx.lineTo(670, 575);
    ctx.quadraticCurveTo(680, 640, 665, 680); ctx.quadraticCurveTo(670, 760, 610, 765); ctx.quadraticCurveTo(540, 760, 500, 640); ctx.stroke();
    trazo(ctx, 3, 0.6); elipse(ctx, 470, 380, 120, 175);
    trazo(ctx, 2, 0.5, true);
    [[380, 'Cejas'], [470, 'Ojos'], [570, 'Nariz'], [765, 'Barbilla']].forEach(([y, t]) => { linea(ctx, 250, y, 760, y); texto(ctx, t, 770, y + 8, 22); });
    trazo(ctx, 3, 0.8); elipse(ctx, 450, 480, 28, 58);
    elipse(ctx, 640, 470, 14, 18);
    linea(ctx, 420, 600, 380, 920); linea(ctx, 610, 765, 590, 920);
  } },
  { clave: 'cuerpo', grupo: 'Figura humana', nombre: 'Cuerpo: 8 cabezas', dibujar(ctx) {
    const u = 115, top = 40, x = 500;
    trazo(ctx, 2, 0.4, true);
    for (let k = 0; k <= 8; k++) { linea(ctx, 150, top + k * u, 850, top + k * u); if (k < 8) texto(ctx, String(k + 1), 110, top + k * u + u / 2 + 10, 28); }
    trazo(ctx, 4);
    elipse(ctx, x, top + u / 2, 42, 57);
    linea(ctx, x, top + u, x, top + 1.35 * u);
    ctx.beginPath(); ctx.moveTo(x - 105, top + 1.5 * u); ctx.lineTo(x + 105, top + 1.5 * u); ctx.lineTo(x + 70, top + 3 * u);
    ctx.lineTo(x + 92, top + 4 * u); ctx.lineTo(x - 92, top + 4 * u); ctx.lineTo(x - 70, top + 3 * u); ctx.closePath(); ctx.stroke();
    [-1, 1].forEach((s) => {
      const pts = [[x + s * 105, top + 1.5 * u], [x + s * 128, top + 3 * u], [x + s * 138, top + 4 * u], [x + s * 142, top + 4.7 * u]];
      ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.stroke();
      pts.slice(0, 3).forEach(([a, b]) => punto(ctx, a, b, 9));
      const pp = [[x + s * 50, top + 4 * u], [x + s * 56, top + 6 * u], [x + s * 56, top + 7.8 * u], [x + s * 95, top + 8 * u]];
      ctx.beginPath(); pp.forEach(([a, b], i) => i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)); ctx.stroke();
      pp.slice(0, 3).forEach(([a, b]) => punto(ctx, a, b, 9));
    });
    texto(ctx, 'Rodillas', 700, top + 6 * u - 10, 22); texto(ctx, 'Entrepierna (mitad)', 640, top + 4 * u - 10, 22);
  } },
  // ---------------- animación (cambian en cada fotograma) ----------------
  { clave: 'pelota', grupo: 'Animación (por fotograma)', nombre: 'Pelota que rebota', fotogramas: 12, dibujar(ctx, i) {
    const n = 12;
    trazo(ctx, 4, 0.9); linea(ctx, 150, 850, 850, 850);
    trazo(ctx, 2, 0.22);
    for (let k = 0; k < n; k++) { const b = pelota(k, n); elipse(ctx, b.x, b.y, b.rx, b.ry); }
    const b = pelota(i, n);
    trazo(ctx, 5); elipse(ctx, b.x, b.y, b.rx, b.ry);
    texto(ctx, `Fotograma ${i + 1} de ${n}`); const nom = NOMBRES_PELOTA(i, n); if (nom) texto(ctx, nom, 40, 105, 30);
  } },
  { clave: 'pendulo', grupo: 'Animación (por fotograma)', nombre: 'Péndulo', fotogramas: 16, dibujar(ctx, i) {
    const n = 16, px = 500, py = 120, L = 560, A = 0.6;
    const pos = (k) => { const a = A * Math.cos((2 * PI * k) / n); return [px + L * Math.sin(a), py + L * Math.cos(a)]; };
    trazo(ctx, 2, 0.35, true); ctx.beginPath(); ctx.arc(px, py, L, PI / 2 - A, PI / 2 + A); ctx.stroke();
    trazo(ctx, 2, 0.2); for (let k = 0; k < n; k++) { const [x, y] = pos(k); elipse(ctx, x, y, 45, 45); }
    const [x, y] = pos(i);
    trazo(ctx, 5); punto(ctx, px, py, 12); linea(ctx, px, py, x, y); elipse(ctx, x, y, 45, 45);
    texto(ctx, `Fotograma ${i + 1} de ${n}`); texto(ctx, 'Lento en los extremos, rápido abajo', 40, 105, 26);
  } },
  { clave: 'caminar', grupo: 'Animación (por fotograma)', nombre: 'Ciclo de caminar', fotogramas: 8, dibujar(ctx, i) {
    const n = 8, nombres = ['Contacto', 'Bajada', 'Paso', 'Subida'];
    trazo(ctx, 4, 0.9); linea(ctx, 150, 770, 850, 770);
    trazo(ctx, 2, 0.3, true); linea(ctx, 380, 300, 620, 300);
    figura(ctx, poseCaminar(i, n));
    texto(ctx, `Fotograma ${i + 1} de ${n}`); texto(ctx, nombres[i % 4], 40, 105, 30);
  } },
  { clave: 'salto', grupo: 'Animación (por fotograma)', nombre: 'Salto', fotogramas: 12, dibujar(ctx, i) {
    const n = 12;
    trazo(ctx, 4, 0.9); linea(ctx, 120, 830, 880, 830);
    // camino de la cabeza en todo el salto
    const cabezas = [];
    for (let k = 0; k <= n; k++) cabezas.push(cabezaDe(poseSalto(k)));
    trazo(ctx, 2, 0.35, true); ctx.beginPath(); cabezas.forEach((c, k) => k ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y)); ctx.stroke();
    trazo(ctx, 2, 0.3); cabezas.slice(0, n).forEach((c) => punto(ctx, c.x, c.y, 6));
    figura(ctx, poseSalto(i));
    texto(ctx, `Fotograma ${i + 1} de ${n}`); texto(ctx, NOMBRES_SALTO[i], 40, 105, 30);
  } },
];

export function buscarPlantilla(clave) {
  return PLANTILLAS.find((p) => p.clave === clave) || null;
}

// Pinta la plantilla (integrada o imagen) en ctx, que mide w×h, con su posición/escala/giro.
export function pintarPlantilla(ctx, w, h, conf, indice, imagen) {
  ctx.clearRect(0, 0, w, h);
  if (!conf || !conf.tipo) return;
  ctx.save();
  ctx.translate(w / 2 + (conf.x || 0), h / 2 + (conf.y || 0));
  ctx.rotate(((conf.rotacion || 0) * PI) / 180);
  const e = conf.escala || 1;
  ctx.scale(conf.espejo ? -e : e, e);
  if (conf.tipo === 'imagen' && imagen) {
    const s = Math.min(w / imagen.width, h / imagen.height);
    ctx.drawImage(imagen, (-imagen.width * s) / 2, (-imagen.height * s) / 2, imagen.width * s, imagen.height * s);
  } else if (conf.tipo === 'integrada') {
    const def = buscarPlantilla(conf.clave);
    if (def) {
      const s = Math.min(w, h) / 1000;
      ctx.scale(s, s);
      ctx.translate(-500, -500);
      def.dibujar(ctx, def.fotogramas ? ((indice % def.fotogramas) + def.fotogramas) % def.fotogramas : 0);
    }
  }
  ctx.restore();
}
