// Filtros de la captura sin dependencias (se prueban en Node).
// Anti-latigazo: el detector, en giros y oclusiones, a veces tuerce un hueso 90–180° durante 1–3 fotogramas y vuelve.
// Un movimiento real no hace eso: si el hueso salta >umbral, y poco después vuelve a donde estaba, esos fotogramas se
// sustituyen por una interpolación entre el fotograma anterior y el posterior. Funciona en todos los huesos de brazos y piernas.
export const SEGMENTOS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]]; // de la raíz a la punta
const dirDe = (c, a, b) => {
  const x = c.mundo[b].x - c.mundo[a].x, y = c.mundo[b].y - c.mundo[a].y, z = c.mundo[b].z - c.mundo[a].z, n = Math.hypot(x, y, z);
  return n < 1e-6 ? null : [x / n, y / n, z / n];
};
const ang = (u, w) => Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1] + u[2] * w[2]))) * 180 / Math.PI;
const mezcla = (u, w, t) => { const m = [u[0] * (1 - t) + w[0] * t, u[1] * (1 - t) + w[1] * t, u[2] * (1 - t) + w[2] * t], n = Math.hypot(...m) || 1; return [m[0] / n, m[1] / n, m[2] / n]; };

// cuadros: [{mundo:[{x,y,z,v}×33], img:[{x,y}×33]} | null]. Modifica una copia y la devuelve con el recuento.
export function antiLatigazo(cuadros, fps, { umbral = 40, vuelta = 30 } = {}) {
  const maxRun = Math.max(2, Math.min(8, Math.round(fps * 0.2))); // hasta 0,2 s: más largo ya podría ser un movimiento real
  const out = cuadros.map((c) => (c ? { ...c, mundo: c.mundo.map((p) => ({ ...p })), img: c.img.map((p) => ({ ...p })) } : null));
  let corregidos = 0; const porSegmento = {};
  for (const [a, b] of SEGMENTOS) {
    const d = out.map((c) => (c ? dirDe(c, a, b) : null));
    for (let k = 1; k < out.length; k++) {
      if (!d[k] || !d[k - 1] || ang(d[k], d[k - 1]) <= umbral) continue;
      // ¿vuelve? busca el primer fotograma posterior (hasta maxRun) cuya dirección se parece a la de antes del salto
      let e = -1;
      for (let r = 0; r < maxRun; r++) { const n = k + r + 1; if (n >= out.length) break; if (d[n] && ang(d[n], d[k - 1]) < Math.max(vuelta, 0.5 * ang(d[k], d[k - 1]))) { e = n; break; } }
      if (e < 0) continue; // un cambio que se queda: es movimiento real
      for (let j = k; j < e; j++) {
        if (!out[j]) continue;
        const t = (j - (k - 1)) / (e - (k - 1)), dd = mezcla(d[k - 1], d[e], t);
        const len = Math.hypot(out[j].mundo[b].x - out[j].mundo[a].x, out[j].mundo[b].y - out[j].mundo[a].y, out[j].mundo[b].z - out[j].mundo[a].z);
        out[j].mundo[b].x = out[j].mundo[a].x + dd[0] * len; out[j].mundo[b].y = out[j].mundo[a].y + dd[1] * len; out[j].mundo[b].z = out[j].mundo[a].z + dd[2] * len;
        out[j].img[b].x = out[k - 1].img[b].x + (out[e].img[b].x - out[k - 1].img[b].x) * t; out[j].img[b].y = out[k - 1].img[b].y + (out[e].img[b].y - out[k - 1].img[b].y) * t;
        d[j] = dd; corregidos++; porSegmento[a + '-' + b] = (porSegmento[a + '-' + b] || 0) + 1;
      }
      k = e;
    }
  }
  return { cuadros: out, corregidos, porSegmento };
}
// saltos de más de «umbral» grados entre fotogramas seguidos, por segmento (para medir antes/después)
export function contarSaltos(cuadros, umbral = 40) {
  let n = 0; const por = {};
  for (const [a, b] of SEGMENTOS) {
    let prev = null;
    for (const c of cuadros) { const d = c ? dirDe(c, a, b) : null; if (d && prev && ang(d, prev) > umbral) { n++; por[a + '-' + b] = (por[a + '-' + b] || 0) + 1; } prev = d || prev; }
  }
  return { saltos: n, por };
}
