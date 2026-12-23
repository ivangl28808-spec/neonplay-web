// Elegir el tramo del vídeo antes de analizarlo: vista previa y dos controles (inicio y fin).
// Devuelve { inicio, fin } en segundos, o null si se cancela.
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export function elegirTramo(archivo, maxSeg) {
  return new Promise((resolver) => {
    const url = URL.createObjectURL(archivo);
    const capa = document.createElement('div');
    capa.className = 'recorte-capa';
    capa.innerHTML = `
      <div class="recorte-caja" role="dialog" aria-label="Elegir el tramo del vídeo">
        <h2>¿Qué parte del vídeo?</h2>
        <video playsinline muted preload="auto"></video>
        <label>Inicio <b class="ri"></b><input type="range" class="r-ini" min="0" step="0.05" value="0"></label>
        <label>Fin <b class="rf"></b><input type="range" class="r-fin" min="0" step="0.05"></label>
        <p class="ayuda r-dur"></p>
        <div class="fila-botones"><button class="boton r-no">Cancelar</button><button class="boton principal r-si">Analizar este tramo</button></div>
      </div>`;
    document.body.appendChild(capa);
    const v = capa.querySelector('video'), ini = capa.querySelector('.r-ini'), fin = capa.querySelector('.r-fin');
    const cerrar = (r) => { URL.revokeObjectURL(url); capa.remove(); resolver(r); };
    const pintar = (cual) => {
      let a = +ini.value, b = +fin.value;
      if (cual === 'ini' && b - a > maxSeg) { b = a + maxSeg; fin.value = b; }
      if (cual === 'fin' && b - a > maxSeg) { a = b - maxSeg; ini.value = a; }
      if (b - a < 0.3) { if (cual === 'ini') { a = Math.max(0, b - 0.3); ini.value = a; } else { b = Math.min(v.duration, a + 0.3); fin.value = b; } }
      capa.querySelector('.ri').textContent = fmt(a); capa.querySelector('.rf').textContent = fmt(b);
      capa.querySelector('.r-dur').textContent = `Tramo de ${(b - a).toFixed(1)} s (máximo ${maxSeg.toFixed(0)} s).`;
      v.currentTime = cual === 'fin' ? b : a;
    };
    v.addEventListener('loadedmetadata', async () => {
      const d = await (await import('./captura.js')).duracionReal(v);
      ini.max = fin.max = d; fin.value = Math.min(d, maxSeg);
      pintar('fin'); v.currentTime = 0;
    });
    v.addEventListener('error', () => cerrar({ inicio: 0, fin: maxSeg })); // si no se puede previsualizar, el vídeo entero
    ini.addEventListener('input', () => pintar('ini'));
    fin.addEventListener('input', () => pintar('fin'));
    capa.querySelector('.r-no').addEventListener('click', () => cerrar(null));
    capa.querySelector('.r-si').addEventListener('click', () => cerrar({ inicio: +ini.value, fin: +fin.value }));
    v.src = url;
  });
}

// Con varias personas en el vídeo: se muestra el fotograma con cada una numerada y se toca a quién copiar.
// Devuelve el centro (en la imagen) de la elegida, o null si se cancela.
export function elegirPersona({ imagen, aspecto, personas }) {
  return new Promise((resolver) => {
    const capa = document.createElement('div');
    capa.className = 'recorte-capa';
    capa.innerHTML = `
      <div class="recorte-caja" role="dialog" aria-label="Elegir a quién copiar">
        <h2>Hay ${personas.length} personas: ¿a quién copio?</h2>
        <div class="personas" style="aspect-ratio:${aspecto}"><img alt="Fotograma del vídeo" src="${imagen}"></div>
        <p class="ayuda">Toca a la persona (o su número). La app la seguirá durante todo el vídeo.</p>
        <div class="fila-botones p-numeros"></div>
        <div class="fila-botones"><button class="boton r-no">Cancelar</button></div>
      </div>`;
    document.body.appendChild(capa);
    const zona = capa.querySelector('.personas'), nums = capa.querySelector('.p-numeros');
    const cerrar = (r) => { capa.remove(); resolver(r); };
    // de izquierda a derecha, para que los números sigan el orden de la imagen
    [...personas].sort((a, b) => a.centro.x - b.centro.x).forEach((p, i) => {
      const { x0, y0, x1, y1 } = p.caja;
      const caja = document.createElement('button');
      caja.className = 'persona-caja'; caja.textContent = i + 1; caja.setAttribute('aria-label', 'Persona ' + (i + 1));
      Object.assign(caja.style, { left: `${Math.max(0, x0) * 100}%`, top: `${Math.max(0, y0) * 100}%`, width: `${(Math.min(1, x1) - Math.max(0, x0)) * 100}%`, height: `${(Math.min(1, y1) - Math.max(0, y0)) * 100}%` });
      caja.addEventListener('click', () => cerrar(p.centro));
      zona.appendChild(caja);
      const b = document.createElement('button'); b.className = 'boton principal'; b.textContent = 'Persona ' + (i + 1);
      b.addEventListener('click', () => cerrar(p.centro)); nums.appendChild(b);
    });
    capa.querySelector('.r-no').addEventListener('click', () => cerrar(null));
  });
}
