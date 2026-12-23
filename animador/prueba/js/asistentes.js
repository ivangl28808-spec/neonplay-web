// Ayudas de dibujo: reconocer la forma de un trazo (autoformas), puntos de formas geométricas
// y las guías que se ven encima del lienzo (cuadrícula, ejes de simetría, selección).

// ¿El trazo era una línea o una elipse? Devuelve la forma limpia.
export function reconocerForma(puntos) {
  if (puntos.length < 4) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, largo = 0;
  puntos.forEach((p, i) => {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    if (i) largo += Math.hypot(p.x - puntos[i - 1].x, p.y - puntos[i - 1].y);
  });
  const a = puntos[0], b = puntos[puntos.length - 1];
  const tam = Math.max(x1 - x0, y1 - y0);
  const cerrado = Math.hypot(b.x - a.x, b.y - a.y) < tam * 0.3 && largo > tam * 2.2;
  if (!cerrado) return { tipo: 'linea', a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } };
  // elipse por componentes principales: el eje largo da el giro y la varianza da los radios
  let mx = 0, my = 0;
  puntos.forEach((p) => { mx += p.x; my += p.y; });
  mx /= puntos.length; my /= puntos.length;
  let sxx = 0, syy = 0, sxy = 0;
  puntos.forEach((p) => { const dx = p.x - mx, dy = p.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
  sxx /= puntos.length; syy /= puntos.length; sxy /= puntos.length;
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const t = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy ** 2);
  const l1 = (sxx + syy) / 2 + t, l2 = (sxx + syy) / 2 - t;
  let rx = Math.sqrt(2 * Math.max(l1, 1)), ry = Math.sqrt(2 * Math.max(l2, 1));
  if (ry / rx > 0.82) { rx = ry = (rx + ry) / 2; } // casi redondo: círculo perfecto
  return { tipo: 'elipse', cx: mx, cy: my, rx, ry, ang };
}

// Lista de puntos para pintar una forma con el pincel
export function puntosDeForma(f) {
  if (f.tipo === 'linea') {
    const n = Math.max(2, Math.ceil(Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) / 6));
    return Array.from({ length: n + 1 }, (_, i) => ({ x: f.a.x + ((f.b.x - f.a.x) * i) / n, y: f.a.y + ((f.b.y - f.a.y) * i) / n }));
  }
  if (f.tipo === 'rect') {
    const esq = [[f.x0, f.y0], [f.x1, f.y0], [f.x1, f.y1], [f.x0, f.y1], [f.x0, f.y0]];
    const pts = [];
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = esq[k], [bx, by] = esq[k + 1];
      const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
      for (let i = 0; i < n; i++) pts.push({ x: ax + ((bx - ax) * i) / n, y: ay + ((by - ay) * i) / n });
    }
    pts.push({ x: f.x0, y: f.y0 });
    return pts;
  }
  // elipse (dos vueltas un poco solapadas para que cierre limpio)
  const per = Math.PI * (3 * (f.rx + f.ry) - Math.sqrt((3 * f.rx + f.ry) * (f.rx + 3 * f.ry)));
  const n = Math.max(16, Math.ceil(per / 6));
  const co = Math.cos(f.ang || 0), si = Math.sin(f.ang || 0);
  return Array.from({ length: n + 3 }, (_, i) => {
    const t = (2 * Math.PI * i) / n, x = f.rx * Math.cos(t), y = f.ry * Math.sin(t);
    return { x: f.cx + x * co - y * si, y: f.cy + x * si + y * co };
  });
}

export function caminoDeForma(f) {
  const c = new Path2D();
  if (f.tipo === 'rect') c.rect(Math.min(f.x0, f.x1), Math.min(f.y0, f.y1), Math.abs(f.x1 - f.x0), Math.abs(f.y1 - f.y0));
  else if (f.tipo === 'elipse') c.ellipse(f.cx, f.cy, Math.max(0.5, f.rx), Math.max(0.5, f.ry), f.ang || 0, 0, Math.PI * 2);
  return c;
}

// Forma de la herramienta "Formas" a partir del punto inicial y el actual
export function formaDesdeArrastre(tipo, a, b, proporcion) {
  let dx = b.x - a.x, dy = b.y - a.y;
  if (tipo === 'linea') {
    if (proporcion) { // ángulos de 15 en 15 grados
      const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12), d = Math.hypot(dx, dy);
      return { tipo, a, b: { x: a.x + Math.cos(ang) * d, y: a.y + Math.sin(ang) * d } };
    }
    return { tipo, a, b };
  }
  if (proporcion) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
  if (tipo === 'rect') return { tipo, x0: a.x, y0: a.y, x1: a.x + dx, y1: a.y + dy };
  return { tipo: 'elipse', cx: a.x + dx / 2, cy: a.y + dy / 2, rx: Math.abs(dx) / 2, ry: Math.abs(dy) / 2, ang: 0 };
}

// ---------- guías encima del lienzo (SVG que no engorda con el zoom) ----------
export function pintarGuias(svg, w, h, guias, extra = {}) {
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const partes = [];
  const linea = (x1, y1, x2, y2, clase) => partes.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${clase}"/>`);
  if (guias?.cuadricula > 0) {
    const paso = Math.min(w, h) / guias.cuadricula;
    for (let x = paso; x < w - 0.5; x += paso) linea(x, 0, x, h, 'g-cuad');
    for (let y = paso; y < h - 0.5; y += paso) linea(0, y, w, y, 'g-cuad');
  }
  const cx = w / 2, cy = h / 2;
  const s = guias?.simetria;
  if (s === 'vertical' || s === 'cuadrante') linea(cx, 0, cx, h, 'g-sim');
  if (s === 'horizontal' || s === 'cuadrante') linea(0, cy, w, cy, 'g-sim');
  if (s === 'radial') {
    const n = Math.max(2, guias.radial || 6), r = Math.hypot(w, h);
    for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n - Math.PI / 2; linea(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 'g-sim'); }
  }
  if (extra.lazo?.length > 1) {
    const d = 'M' + extra.lazo.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') + (extra.lazoCerrado ? 'Z' : '');
    partes.push(`<path d="${d}" class="g-sel-fondo"/><path d="${d}" class="g-sel"/>`);
  }
  if (extra.rect) {
    const r = extra.rect;
    const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1), rw = Math.abs(r.x1 - r.x0), rh = Math.abs(r.y1 - r.y0);
    partes.push(`<rect x="${x}" y="${y}" width="${rw}" height="${rh}" class="g-sel-fondo"/><rect x="${x}" y="${y}" width="${rw}" height="${rh}" class="g-sel"/>`);
  }
  svg.innerHTML = partes.join('');
}
