// Cara viva para los modelos sin formas (morphs): se monta al cargar el modelo y la mueven los mismos gestos
// (bocaAbierta, sonrisa, entrecerrar…) que a un avatar con formas, en directo, en el editor y en la captura de vídeo.
// Vías, por lo que traiga cada modelo:
//  · huesos «Mouth» y «EyebrowL/R» (las criaturas de Quaternius): se mueven esos huesos.
//  · ojos pintados en la textura (criaturas): se detectan por color y el párpado es un disco del color de la piel.
//  · ojos, boca y cejas dibujados (humanoides sin cara): piezas planas pegadas a la cabeza; la boca es un dibujo
//    que se redibuja solo cuando cambia (unos pocos cientos de estados como mucho).
// Todo cuelga del hueso de la cabeza y es de usar y tirar: no se guarda en el proyecto ni en el GLB exportado.

const FORMAS = ['bocaAbierta', 'sonrisa', 'bocaTriste', 'labiosO', 'cejasArriba', 'cejasEnojo', 'cejasTristes', 'entrecerrar', 'cerrarOjoI', 'cerrarOjoD'];


// Ojos de las criaturas de la galería, medidos sobre una vista de frente casi ortogonal (a mano, una vez):
// [x, y, radio x, radio y] en unidades del modelo, con el ancho y el suelo de la cabeza con que se midieron.
// Los modelos que no están aquí (importados) usan la detección por color de la textura.
// ojos medidos solo por su parte oscura: el casquete esférico se corre hacia el centro de la cara (des, en radios) y se agranda (k)
const ESFERA_POR_MALLA = { Ghost: { des: 0.25, k: 1.25, ky: 1.2 }, Sphere035: { des: 0.25, k: 1.25 }, Alien001: { des: 0.2, k: 1.25 }, Bat002: { des: 0.2, k: 1.25 } };
const OJOS_CONOCIDOS = {
  Alien001: { W: 218.9, y0: 43.1, o: [[36.6, 100.2, 19.7, 21.4], [-36.6, 100.2, 19.7, 21.4]] },
  Bat002: { W: 289.5, y0: 11.2, o: [[35.9, 103.9, 19.6, 21.5], [-35.9, 103.9, 19.6, 21.5]] },
  Cactus001: { W: 236.7, y0: 46.8, o: [[55.5, 83, 20, 23.5], [-55.5, 83, 20, 23.5]] },
  Cyclops: { esfera: true, k: 1.32, W: 163.7, y0: 60, o: [[-0.4, 103.5, 26.5, 23.5]], piel: [118, 92, 62] }, // piel: el color de la textura en esa zona no coincide con lo que se ve, se pone a mano
  Demon001: { esfera: true, k: 1.12, ky: 1.3, dy: 0.12, des: 0.08, W: 197.8, y0: 59, o: [[44.5, 87, 16.6, 16.5], [-44.5, 87, 16.6, 16.5]] },
  Ghost: { W: 136.8, y0: 48.9, o: [[37, 92, 19.6, 19], [-37, 92, 19.6, 19]] },
  YellowDragon: { W: 303.1, y0: 16.9, o: [[45.7, 90.1, 11.4, 14.5], [-45.7, 90.1, 11.4, 14.5]] },
  // Humano low poly: los ojos son dos bolitas modeladas; el párpado piel las tapa al parpadear (la cabeza no es simétrica en su pose de reposo)
  Human_Mesh: { W: 71.7, y0: 429.65, o: [[-13.5, 473.8, 3.0, 3.0], [14.8, 476.6, 3.1, 3.1]], piel: [220, 168, 122] },
  Sphere035: { W: 168.4, y0: 58.7, o: [[46.4, 100.5, 17.3, 20.8], [-46.4, 100.5, 17.3, 20.8]] },
};

export function montarCaraExtra({ THREE, raiz, huesos, mallas }) {
  const V = THREE.Vector3;
  const cab = huesos.find((h) => h.rol === 'cabeza');
  if (!cab || !mallas.length) return null;
  raiz.updateMatrixWorld(true);
  for (const m of mallas) m.skeleton?.update();

  // ---- el hueso de la cabeza que mueve la cabeza que se ve: el de la malla con más vértices (hay modelos con dos esqueletos)
  const grande = mallas.filter((m) => m.isSkinnedMesh).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
  const huesoCab = grande ? grande.skeleton.bones.find((b) => b.name === cab.obj.name || b.name.replace(/_\d+$/, '') === cab.obj.name.replace(/_\d+$/, '')) || cab.obj : cab.obj;
  const delCuerpo = new Set(); huesoCab.traverse((o) => delCuerpo.add(o));

  // ---- vértices de la cabeza (los que mueve el hueso de la cabeza o sus hijos), en el mundo y en reposo
  const p = new V(), pts = [], ptsM = [];
  const tex = (m) => {
    const im = m.material?.map?.image; if (!im) return null;
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    return { c, d: x.getImageData(0, 0, c.width, c.height).data, flip: m.material.map.flipY };
  };
  const pesosDe = (m, re) => new Set((m.skeleton?.bones || []).map((b, i) => (re.test(b.name) ? i : -1)).filter((i) => i >= 0));
  for (const m of mallas) {
    const g = m.geometry, n = g.attributes.position.count, sk = m.isSkinnedMesh, t = tex(m), malos = sk ? pesosDe(m, /^(mouth|eyebrow)/i) : new Set(), soloBoca = sk ? pesosDe(m, /^mouth/i) : new Set(), cejasB = sk ? pesosDe(m, /^eyebrow/i) : new Set();
    const huesoDe = sk ? m.skeleton.bones : null;
    const posV = new Float32Array(n * 3), wV = new Float32Array(n), wB = new Float32Array(n), wC = new Float32Array(n);
    const todaCabeza = !sk && (() => { let o = m; while (o) { if (o === huesoCab) return true; o = o.parent; } return false; })();
    for (let i = 0; i < n; i++) {
      let enCab = todaCabeza, w = 0;
      if (sk) {
        const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let mejor = -1, mw = 0;
        for (let j = 0; j < 4; j++) { const wj = sw.getComponent(i, j); if (wj > mw) { mw = wj; mejor = si.getComponent(i, j); } if (malos.has(si.getComponent(i, j))) w += wj; if (soloBoca.has(si.getComponent(i, j))) wB[i] += wj; if (cejasB.has(si.getComponent(i, j))) wC[i] += wj; }
        enCab = mejor >= 0 && delCuerpo.has(huesoDe[mejor]);
      }
      m.getVertexPosition(i, p); p.applyMatrix4(m.matrixWorld);
      posV[i * 3] = p.x; posV[i * 3 + 1] = p.y; posV[i * 3 + 2] = p.z; wV[i] = w;
      const osc = false;
      if (enCab) pts.push({ x: p.x, y: p.y, z: p.z, osc: osc && w < 0.4, w });
    }
    // lo pintado se mira por triángulo (su centro): los ojos de dibujo son pocos triángulos grandes y sus vértices caen en el borde
    if (t && g.attributes.uv) {
      const idx = g.index ? g.index.array : null, nt = (idx ? idx.length : n) / 3, uv = g.attributes.uv;
      for (let k = 0; k < nt; k++) {
        const a = idx ? idx[k * 3] : k * 3, b = idx ? idx[k * 3 + 1] : k * 3 + 1, d = idx ? idx[k * 3 + 2] : k * 3 + 2;
        const wm = (wB[a] + wB[b] + wB[d]) / 3, wc = (wC[a] + wC[b] + wC[d]) / 3;
        if (wm >= 0.4) continue;
        const u = (uv.getX(a) + uv.getX(b) + uv.getX(d)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(d)) / 3;
        const px = Math.min(t.c.width - 1, Math.max(0, Math.floor(u * t.c.width))), py = Math.min(t.c.height - 1, Math.max(0, Math.floor((t.flip ? 1 - v : v) * t.c.height)));
        const q = (py * t.c.width + px) * 4, osc = (t.d[q] + t.d[q + 1] + t.d[q + 2]) / 3 < 40;
        ptsM.push({ x: (posV[a * 3] + posV[b * 3] + posV[d * 3]) / 3, y: (posV[a * 3 + 1] + posV[b * 3 + 1] + posV[d * 3 + 1]) / 3, z: (posV[a * 3 + 2] + posV[b * 3 + 2] + posV[d * 3 + 2]) / 3, osc, brow: wc >= 0.4, r: t.d[q], g: t.d[q + 1], b: t.d[q + 2] });
      }
    }
  }
  if (pts.length < 40) return null;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z1 = -1e9;
  for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); z1 = Math.max(z1, q.z); }
  const W = x1 - x0, H = y1 - y0, cx = (x0 + x1) / 2;
  if (!(W > 0 && H > 0)) return null;
  // el cuerpo entero de una criatura es su cabeza: eso también mide la cara con el ancho de la mitad de arriba
  const arriba = y0 + H * 0.2;

  // ---- dónde cae un rayo de frente sobre la cabeza: punto y normal de la superficie
  const ray = new THREE.Raycaster(), cabezaMallas = mallas.filter((m) => m.visible);
  const sobre = (x, y) => {
    ray.set(new V(x, y, z1 + W), new V(0, 0, -1));
    const h = ray.intersectObjects(cabezaMallas, false)[0]; if (!h) return null;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new V(0, 0, 1);
    if (n.z < 0) n.negate();
    return { pt: h.point.clone(), n };
  };

  // ---- ojos pintados: vértices oscuros en la cara, a la izquierda y a la derecha
  const mediana = (a) => { const s = [...a].sort((u, v) => u - v); return s[s.length >> 1]; };
  const pct = (a, q) => { const s = [...a].sort((u, v) => u - v); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
  const hayBocaHueso = huesos.some((h) => /^mouth/i.test(h.nombre));
  const filtraCara = (conCejas) => ptsM.filter((q) => q.osc && (conCejas || !q.brow) && q.z > z1 - W * 0.7 && q.y > arriba);
  let cara = filtraCara(false), ojosEnCejas = false;
  if (cara.length < 30 && hayBocaHueso) { cara = filtraCara(true); ojosEnCejas = cara.length >= 30; } // Yeti: los ojos los mueven los huesos de las cejas
  const ojosPintados = [];
  if (cara.length > 30) {
    // manchas oscuras en una rejilla de la vista de frente: cada una es una pieza (ojo, ceja…)
    const celda = W / 80, gx = Math.ceil(W / celda) + 6, mapa = new Map();
    const clave = (i, j) => j * gx + i, ci = (q) => Math.round((q.x - x0) / celda) + 2, cj = (q) => Math.round((q.y - y0) / celda) + 2;
    for (const q of cara) { const i = ci(q), j = cj(q); for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (!mapa.has(clave(i + di, j + dj))) mapa.set(clave(i + di, j + dj), 0); }
    for (const q of cara) { const k = clave(ci(q), cj(q)); mapa.set(k, mapa.get(k) + 1); }
    const visto = new Set(), manchas = [];
    for (const k0 of mapa.keys()) {
      if (visto.has(k0)) continue;
      const pila = [k0]; visto.add(k0); const celdas = [];
      while (pila.length) { const k = pila.pop(); celdas.push(k); const i = k % gx, j = Math.floor(k / gx); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k2 = clave(i + di, j + dj); if (mapa.has(k2) && !visto.has(k2)) { visto.add(k2); pila.push(k2); } } }
      const n = celdas.reduce((t, k) => t + mapa.get(k), 0);
      const ii = celdas.map((k) => k % gx), jj = celdas.map((k) => Math.floor(k / gx));
      const i0 = Math.min(...ii), i1 = Math.max(...ii), j0 = Math.min(...jj), j1 = Math.max(...jj);
      const w = Math.max(0, i1 - i0 - 1) * celda, h = Math.max(0, j1 - j0 - 1) * celda; // sin el halo de la dilatación
      // tamaño: del 10 % al 90 % de los puntos (los extremos dispersos de lo oscuro no son el ojo)
      const celdasSet = new Set(celdas), pp = cara.filter((q) => celdasSet.has(clave(ci(q), cj(q))));
      const px = pp.map((q) => q.x).sort((u, v) => u - v), py = pp.map((q) => q.y).sort((u, v) => u - v);
      const a10 = (v) => v[Math.floor(v.length * 0.1)], a90 = (v) => v[Math.min(v.length - 1, Math.floor(v.length * 0.9))];
      const rx = Math.max(celda, (a90(px) - a10(px)) / 2 * 1.25), ry = Math.max(celda, (a90(py) - a10(py)) / 2 * 1.25);
      manchas.push({ n, x: (a10(px) + a90(px)) / 2, y: (a10(py) + a90(py)) / 2, rx, ry, aspecto: (w + celda) / (h + celda) });
    }
    // un ojo es una mancha redonda y grande; una ceja o un trazo es larga y fina
    const redondas = manchas.filter((m) => m.n >= 6 && m.aspecto > 0.45 && m.aspecto < 2.4).sort((u, v) => v.n - u.n);
    let par = null;
    for (const u of redondas) for (const v of redondas) {
      if (u === v || u.x < v.x) continue;
      if (Math.abs(u.x + v.x - 2 * cx) < W * 0.12 && Math.abs(u.y - v.y) < H * 0.1 && (!par || u.n + v.n > par[0].n + par[1].n)) par = [u, v];
    }
    if (par) ojosPintados.push(...par);
    else { const c = redondas.find((m) => Math.abs(m.x - cx) < W * 0.15); if (c) ojosPintados.push(c); }
  }
  // el color de la piel alrededor de los ojos pintados: el párpado
  const pielDe = (o) => {
    // el color más repetido en un anillo alrededor del ojo (la piel; no los cuernos ni las pestañas)
    const v = ptsM.filter((q) => { const dx = (q.x - o.x) / o.rx, dy = (q.y - o.y) / o.ry, d = Math.hypot(dx, dy); return !q.osc && d > 1.08 && d < 1.7 && q.y > o.y - o.ry * 0.2 && q.z > z1 - W * 0.6; });
    if (v.length < 6) return null;
    // el color de la piel: mediana de lo que se parece a lo habitual del anillo (ni sombras pintadas ni dientes)
    const lum = (q) => q.r * 0.3 + q.g * 0.59 + q.b * 0.11;
    const ls = v.map(lum).sort((x, y) => x - y), p50 = ls[ls.length >> 1];
    const claros = v.filter((q) => lum(q) >= p50 * 0.5 && lum(q) <= p50 * 1.6);
    const cubos = new Map(); // el grupo de color más repetido (cubos de 16 niveles): la piel, no los cuernos ni los dientes
    for (const q of claros) { const k = (q.r >> 4) * 256 + (q.g >> 4) * 16 + (q.b >> 4); const c = cubos.get(k) || { n: 0, r: 0, g: 0, b: 0 }; c.n++; c.r += q.r; c.g += q.g; c.b += q.b; cubos.set(k, c); }
    const m = [...cubos.values()].sort((u, w) => w.n - u.n)[0] || { n: 1, r: 200, g: 190, b: 180 };
    return [m.r / m.n, m.g / m.n, m.b / m.n];
  };

  const grupo = new THREE.Group(); grupo.name = 'caraExtra'; grupo.userData.esContorno = true;
  const poner = (obj) => { obj.matrixAutoUpdate = false; obj.userData.esContorno = true; obj.renderOrder = 2; grupo.add(obj); return obj; };
  const base = (hit, desplaza, arribaV) => {
    // base de la pieza: z = normal de la superficie, y = arriba de la cabeza
    const z = hit.n.clone().normalize(), xx = new V().crossVectors(arribaV, z).normalize(), yy = new V().crossVectors(z, xx);
    const m = new THREE.Matrix4().makeBasis(xx, yy, z); m.setPosition(hit.pt.clone().addScaledVector(z, desplaza));
    return m;
  };
  const arribaMundo = new V(0, 1, 0);
  const matBasico = (color) => new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const disco = new THREE.CircleGeometry(1, 28);
  // párpado de un ojo pintado: un casquete de esfera (el de la bola del ojo, algo más grande) que baja desde arriba, y un anillo oscuro en su borde.
  // Sigue la curvatura de la bola, así que no se lee como un parche plano. 16 niveles precalculados.
  const NIV = 16;
  const casquetes = Array.from({ length: NIV + 1 }, (_, i) => {
    const th = Math.acos(1 - 2 * Math.max(i, 0.01) / NIV), dl = Math.min(th, 0.16);
    return { cap: new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, th), borde: new THREE.SphereGeometry(1.012, 28, 4, 0, Math.PI * 2, Math.max(0, th - dl), dl) };
  });

  const ojos = [];
  const hacerOjo = (spec, pintado, lado) => {
    // la parte más adelantada de lo que hay en la zona del ojo (un ojo esférico: su polo)
    const zona = ptsM.filter((q) => Math.abs(q.x - spec.x) < spec.rx * 0.8 && Math.abs(q.y - spec.y) < spec.ry * 0.8).map((q) => q.z).sort((u, v) => u - v);
    const pz = pintado ? 0.995 : 0.92; // un ojo pintado en una bola que sobresale: el párpado va por delante del polo
    const hit = zona.length >= 3 ? { pt: new V(spec.x, spec.y, zona[Math.min(zona.length - 1, Math.floor(zona.length * pz))]), n: new V(0, 0, 1) } : sobre(spec.x, spec.y);
    if (!hit) return null;
    const sag = pintado ? W * 0.012 : (spec.rx * spec.rx) / (W * 1.0) + W * 0.006; // la superficie curva por debajo del disco plano
    const pose = base(hit, sag, arribaMundo);
    const o = { lado, rx: spec.rx, ry: spec.ry, pintado, col: null };
    if (pintado) {
      const col = (conocido && conocido.piel) || pielDe(spec) || [200, 190, 180];
      // con el mismo tipo de material que el modelo (y sus luces): un color plano sin luz sale más claro que la piel con sombreado
      const mat = grande?.material?.isMeshStandardMaterial || grande?.material?.isMeshLambertMaterial || grande?.material?.isMeshPhongMaterial ? grande.material.clone() : new THREE.MeshBasicMaterial();
      mat.map = null; mat.normalMap = null; mat.vertexColors = false; mat.skinning = undefined;
      Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.FrontSide });
      mat.color.setRGB(col[0] / 255, col[1] / 255, col[2] / 255, THREE.SRGBColorSpace);
      o.col = col.map(Math.round);
      const esf = conocido?.esfera ? conocido : ESFERA_POR_MALLA[grande?.name];
      if (esf) {
        o.des = esf.des || 0; o.k = esf.k || 1.2; o.ky = esf.ky || 1; o.dy = esf.dy || 0; o.rel = spec.x - cx;
        // el párpado: un casquete de esfera más grande que la bola, que baja desde arriba (sigue su curvatura, no se lee como parche)
        const lid = new THREE.Mesh(casquetes[NIV].cap, mat); lid.matrixAutoUpdate = false;
        o.malla = poner(lid); o.esfera = true; o.sag = sag;
        const linea = new THREE.Mesh(casquetes[NIV].borde, matBasico(new THREE.Color().setRGB(col[0] / 255 * 0.35, col[1] / 255 * 0.35, col[2] / 255 * 0.35, THREE.SRGBColorSpace)));
        o.linea = poner(linea); linea.renderOrder = 3; linea.material.polygonOffsetFactor = -5; linea.material.polygonOffsetUnits = -5;
      } else {
        // el párpado: un disco algo más grande que el ojo que baja desde arriba
        const lid = new THREE.Mesh(disco, mat); lid.matrixAutoUpdate = false;
        o.malla = poner(lid); o.ry *= 1.02;
        const linea = new THREE.Mesh(disco, matBasico(new THREE.Color().setRGB(col[0] / 255 * 0.4, col[1] / 255 * 0.4, col[2] / 255 * 0.4, THREE.SRGBColorSpace)));
        o.linea = poner(linea); linea.renderOrder = 3; linea.material.polygonOffsetFactor = -6; linea.material.polygonOffsetUnits = -6;
      }
    } else {
      const ojo = new THREE.Mesh(disco, matBasico(0x16161d)); ojo.matrixAutoUpdate = false;
      const brillo = new THREE.Mesh(disco, matBasico(0xffffff)); brillo.position.set(0.3, 0.38, 0.02); brillo.scale.set(0.2, 0.2, 1); ojo.add(brillo); brillo.userData.esContorno = true;
      o.malla = poner(ojo);
    }
    o.pose = pose; return o;
  };
  const conocido = grande && OJOS_CONOCIDOS[grande.name];
  if (conocido) {
    const k = W / conocido.W; ojosPintados.length = 0;
    for (const [x, y, rx, ry] of conocido.o) ojosPintados.push({ x: cx + x * k, y: y0 + (y - conocido.y0) * k, rx: rx * k, ry: ry * k });
  }
  // ojos pintados válidos: uno central o una pareja simétrica, de tamaño de ojo y a la altura de los ojos.
  // (lo oscuro de una capucha, el pelo o la ropa no lo cumple: ahí se dibujan los ojos)
  const valido = (o) => o.rx < W * 0.25 && o.ry < W * 0.2 && o.rx > W * 0.03 && o.y > y0 + H * 0.2 && o.y < y1;
  const simetrico = ojosPintados.length === 1 ? Math.abs(ojosPintados[0].x - cx) < W * 0.08
    : ojosPintados.length === 2 && Math.abs(ojosPintados[0].x + ojosPintados[1].x - 2 * cx) < W * 0.1 && Math.abs(ojosPintados[0].y - ojosPintados[1].y) < H * 0.08;
  // solo en criaturas (traen hueso de boca): en un humanoide, lo oscuro de la textura es capucha, pelo o ropa
  const pintadoOK = conocido ? ojosPintados.length > 0 : hayBocaHueso && ojosPintados.length > 0 && simetrico && ojosPintados.every(valido);
  if (pintadoOK) for (const [i, s] of ojosPintados.entries()) { const o = hacerOjo(s, true, ojosPintados.length === 1 ? 'A' : s.x > cx ? 'I' : 'D'); if (o) ojos.push(o); }
  const yaTrae = mallas.some((m) => m.name === 'Human_Mesh'); // Humano low poly: ojos y cejas modelados en la malla (fijos)
  const conCejasHueso = huesos.some((h) => /^eyebrow/i.test(h.nombre)) || false;
  if (!ojos.length && !yaTrae) {
    // la Calavera trae las cuencas a los lados de la cara (hundidas): ahí van los ojos; en el resto, unos ojos de dibujo normales
    const cuencas = grande?.name === 'Skull';
    const yO = y0 + H * (cuencas ? 0.57 : 0.56), dx = W * (cuencas ? 0.355 : 0.2), r = W * (cuencas ? 0.075 : 0.07);
    for (const [lado, sx] of [['I', cx + dx], ['D', cx - dx]]) { const o = hacerOjo({ x: sx, y: yO, rx: r, ry: r * 1.25 }, false, lado); if (o) ojos.push(o); }
  }

  // ---- boca dibujada (solo si el modelo no trae hueso de boca)
  let boca = null;
  if (!hayBocaHueso) {
    const yB = y0 + H * 0.3, hit = sobre(cx, yB);
    if (hit) {
      const ancho = W * 0.34, alto = ancho * 0.5;
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), mat); pl.matrixAutoUpdate = false;
      const pose = base(hit, W * 0.012 + (ancho * ancho) / (W * 6), arribaMundo); pose.scale(new V(ancho, ancho, 1));
      pl.matrix.copy(pose); pl.matrixWorldNeedsUpdate = true;
      boca = { malla: poner(pl), cv, tx, clave: '' };
    }
  }
  const dibujarBoca = (o, s, u) => {
    if (!boca) return;
    const clave = `${Math.round(o * 8)}|${Math.round(s * 4)}|${Math.round(u * 4)}`;
    if (clave === boca.clave) return; boca.clave = clave;
    const x = boca.cv.getContext('2d'), w = 256, h = 128; x.clearRect(0, 0, w, h);
    const ancho = (1 - 0.5 * u + 0.18 * Math.max(0, s)) * 100, cy = h / 2, k = 18;
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#3a1818'; x.fillStyle = '#4a1010'; x.lineWidth = 9;
    x.beginPath();
    if (o < 0.07) { // cerrada: un trazo curvo (sonrisa o mueca)
      x.moveTo(w / 2 - ancho, cy - s * k); x.quadraticCurveTo(w / 2, cy + s * k * 2, w / 2 + ancho, cy - s * k); x.stroke();
    } else {
      const ab = o * 52 + 6;
      x.moveTo(w / 2 - ancho, cy - s * k); x.quadraticCurveTo(w / 2, cy - ab * 0.2 + s * k * 0.6, w / 2 + ancho, cy - s * k);
      x.quadraticCurveTo(w / 2, cy + ab * 1.5, w / 2 - ancho, cy - s * k); x.closePath(); x.fill(); x.stroke();
      if (o > 0.45) { x.fillStyle = '#c4505a'; x.beginPath(); x.ellipse(w / 2, cy + ab * 0.62, ancho * 0.38, ab * 0.2, 0, 0, Math.PI * 2); x.fill(); }
    }
    boca.tx.needsUpdate = true;
  };

  // ---- cejas dibujadas (si no hay huesos de cejas)
  const cejas = [];
  if (!conCejasHueso && !yaTrae) {
    for (const o of ojos) {
      if (o.lado === 'A') continue;
      const sx = o.lado === 'I' ? 1 : -1;
      const geo = new THREE.PlaneGeometry(1, 1);
      const ce = new THREE.Mesh(geo, matBasico(0x2a1c14)); ce.matrixAutoUpdate = false;
      cejas.push({ malla: poner(ce), o, sx });
    }
  }

  // ---- unir todo a la cabeza sin que se mueva (las poses están en el mundo)
  // las piezas se colocan una vez en el mundo y se guardan en el espacio del hueso de la cabeza
  const local = (mundoM) => huesoCab.matrixWorld.clone().invert().multiply(mundoM);
  for (const o of ojos) o.local = local(o.pose);
  if (boca) { boca.local = local(new THREE.Matrix4().copy(boca.malla.matrix)); boca.malla.matrix.copy(boca.local); boca.malla.matrixWorldNeedsUpdate = true; }
  grupo.matrixAutoUpdate = false; grupo.visible = true;
  huesoCab.add(grupo); // la matriz del grupo es la identidad dentro del hueso: las piezas llevan su matriz local
  const m1 = new THREE.Matrix4(), v1 = new V(), q1 = new THREE.Quaternion(), s1 = new V();
  // las piezas se miden en unidades del mundo; dentro del hueso hay que dividir por su escala (e)
  const colocar = (malla, loc, e, sx, sy, dx = 0, dy = 0, giro = 0) => {
    m1.copy(loc); m1.decompose(v1, q1, s1);
    const ex = new V(1, 0, 0).applyQuaternion(q1), ey = new V(0, 1, 0).applyQuaternion(q1);
    v1.addScaledVector(ex, dx / e).addScaledVector(ey, dy / e);
    if (giro) q1.multiply(qg.setFromAxisAngle(ez, giro));
    malla.matrix.compose(v1, q1, s2.set(sx / e, sy / e, 1)); malla.matrixWorldNeedsUpdate = true;
  };
  const qg = new THREE.Quaternion(), ez = new V(0, 0, 1), s2 = new V();
  // esfera con centro «dz» por detrás del polo (en el eje de la superficie) y radios sx, sy, sz
  const colocarEsfera = (malla, loc, e, sx, sy, sz, dz, dx = 0, dy = 0) => {
    m1.copy(loc); m1.decompose(v1, q1, s1);
    if (dx) v1.addScaledVector(new V(1, 0, 0).applyQuaternion(q1), dx / e);
    if (dy) v1.addScaledVector(new V(0, 1, 0).applyQuaternion(q1), dy / e);
    v1.addScaledVector(new V(0, 0, 1).applyQuaternion(q1), dz / e);
    malla.matrix.compose(v1, q1, s2.set(sx / e, sy / e, sz / e)); malla.matrixWorldNeedsUpdate = true;
  };
  // factor de escala del hueso: las piezas se miden en el mundo
  const escalaHueso = () => huesoCab.getWorldScale(new V()).x || 1;

  // ---- huesos que se mueven (criaturas)
  const boc = huesos.filter((h) => /^mouth(_\d+)?$/i.test(h.nombre));
  const cej = (n) => huesos.filter((h) => new RegExp(`^eyebrow${n}(_\\d+)?$`, 'i').test(h.nombre));
  const cejI = ojosEnCejas ? [] : cej('L'), cejD = ojosEnCejas ? [] : cej('R');
  const mover = (h, mundo) => { // mueve el hueso, desde su reposo, un vector del mundo
    const par = h.obj.parent; par.updateMatrixWorld(true);
    const base = par.localToWorld(h.restoPos.clone());
    h.obj.position.copy(par.worldToLocal(base.add(mundo)));
  };
  if (!ojos.length && !boca && !boc.length) return null;
  const ejeArriba = new V();
  const clamp = (v) => Math.max(0, Math.min(1, v || 0));

  const rig = {
    formas: FORMAS.filter((f) => ['bocaAbierta', 'sonrisa', 'bocaTriste', 'labiosO', 'cejasArriba', 'cejasEnojo', 'cejasTristes', 'entrecerrar'].includes(f)),
    grupo, ojos: ojos.length, depurar: { ojos: ojos.map((o) => ({ l: o.lado, rx: +o.rx.toFixed(1), ry: +o.ry.toFixed(1), p: o.pintado, col: o.col })), conocido: !!conocido, malla: grande?.name }, vias: [
      ojos.some((o) => o.pintado) ? 'ojos pintados: párpado' : 'ojos dibujados',
      boc.length ? 'hueso de la boca' : boca ? 'boca dibujada' : null,
      cejI.length || cejD.length ? 'huesos de las cejas' : ojosEnCejas ? 'sin cejas (los huesos de las cejas llevan los ojos)' : cejas.length ? 'cejas dibujadas' : null].filter(Boolean),
    medidas: { W: +W.toFixed(1), H: +H.toFixed(1), cx: +cx.toFixed(1), yc: +((y0 + y1) / 2).toFixed(1) },
    aplicar(G, valor, fr) {
      const g = (k) => (G[k] ? clamp(valor(G[k], fr)) : 0);
      const abierta = g('bocaAbierta'), sonrisa = g('sonrisa'), triste = g('bocaTriste'), O = g('labiosO');
      const cI = g('cerrarOjoI'), cD = g('cerrarOjoD'), parp = g('entrecerrar');
      const arriba = g('cejasArriba'), enojo = g('cejasEnojo'), tristeza = g('cejasTristes');
      huesoCab.updateMatrixWorld(true);
      const e = escalaHueso();
      ejeArriba.set(0, 1, 0).applyQuaternion(huesoCab.getWorldQuaternion(q1));
      const s = sonrisa - triste;
      // ojos
      for (const o of ojos) {
        const c = Math.min(1, Math.max(parp, o.lado === 'I' ? cI : o.lado === 'D' ? cD : 0));
        if (o.pintado) { // el párpado baja desde arriba del ojo
          o.malla.visible = o.linea.visible = c > 0.03;
          if (!o.esfera) {
            colocar(o.malla, o.local, e, o.rx, Math.max(0.001, o.ry * c), 0, o.ry * (1 - c));
            colocar(o.linea, o.local, e, o.rx * 0.9, o.ry * 0.07, 0, o.ry * (1 - 2 * c) + o.ry * 0.12);
          } else if (c > 0.03) {
            const nv = Math.max(1, Math.round(c * NIV));
            if (o.nivel !== nv) { o.nivel = nv; o.malla.geometry = casquetes[nv].cap; o.linea.geometry = casquetes[nv].borde; }
            const r = (o.rx + o.ry) / 2, sz = r * 1.45; // algo más grande que la bola para que ninguna parte asome
            const dx = -Math.sign(o.rel || 0) * (o.des || 0) * o.rx, k = o.k || 1.2;
            colocarEsfera(o.malla, o.local, e, o.rx * k, o.ry * k * (o.ky || 1), sz, -(sz - o.sag), dx, -(o.dy || 0) * o.ry);
            colocarEsfera(o.linea, o.local, e, o.rx * k, o.ry * k * (o.ky || 1), sz, -(sz - o.sag), dx, -(o.dy || 0) * o.ry);
          }
        } else { // el ojo se aplasta
          colocar(o.malla, o.local, e, o.rx, o.ry * Math.max(0.1, 1 - c * 0.92));
        }
      }
      // cejas dibujadas
      for (const cj of cejas) {
        const o = cj.o, elev = arriba * 0.9 - enojo * 0.25 + tristeza * 0.2, giro = (enojo - tristeza) * 0.5 * cj.sx;
        const ba = Math.min(o.rx, W * 0.09);
        colocar(cj.malla, o.local, e, ba * 1.7, ba * 0.3, 0, o.ry * 1.35 + ba * (0.5 + elev * 1.2), -giro);
      }
      // boca dibujada
      if (boca) dibujarBoca(abierta, s, O);
      // huesos de la boca
      for (const h of boc) {
        mover(h, ejeArriba.clone().multiplyScalar(-abierta * W * 0.09));
        h.obj.scale.set(1 + 0.22 * Math.max(0, s) - 0.35 * O, 1, 1);
      }
      for (const [lista, sx] of [[cejI, 1], [cejD, -1]]) for (const h of lista) {
        mover(h, ejeArriba.clone().multiplyScalar((arriba * 0.05 - enojo * 0.03 + tristeza * 0.02) * W));
        h.obj.quaternion.copy(h.resto).multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), (tristeza - enojo) * 0.5 * sx));
      }
    },
    quitar() { huesoCab.remove(grupo); grupo.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); for (const h of [...boc, ...cejI, ...cejD]) { h.obj.position.copy(h.restoPos); h.obj.quaternion.copy(h.resto); h.obj.scale.set(1, 1, 1); } },
  };
  return rig;
}
