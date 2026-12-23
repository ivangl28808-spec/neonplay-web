// Elegir el tramo del vídeo antes de analizarlo: vista previa y dos controles (inicio y fin).
// Devuelve { inicio, fin, voz } (segundos; voz = mover la boca con el audio), o null si se cancela.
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
        <label class="r-boca"><input type="checkbox" class="r-voz"> Mover la boca con el sonido del vídeo <span class="ayuda">(apagado por defecto; con música no sirve)</span></label>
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
      capa.querySelector('.r-dur').textContent = `Tramo de ${(b - a).toFixed(1)} s (máximo ${maxSeg.toFixed(0)} s)${b - a > 12 ? ' · se analiza por partes de 10 s y se guarda cada una: puedes parar y seguir luego' : ''}.`;
      v.currentTime = cual === 'fin' ? b : a;
    };
    v.addEventListener('loadedmetadata', async () => {
      const d = await (await import('./captura.js')).duracionReal(v);
      ini.max = fin.max = d; fin.value = Math.min(d, maxSeg);
      pintar('fin'); v.currentTime = 0;
    });
    v.addEventListener('error', () => cerrar({ inicio: 0, fin: maxSeg, voz: false })); // si no se puede previsualizar, el vídeo entero
    ini.addEventListener('input', () => pintar('ini'));
    fin.addEventListener('input', () => pintar('fin'));
    capa.querySelector('.r-no').addEventListener('click', () => cerrar(null));
    capa.querySelector('.r-si').addEventListener('click', () => cerrar({ inicio: +ini.value, fin: +fin.value, voz: capa.querySelector('.r-voz').checked }));
    v.src = url;
  });
}

// Con varias personas en el vídeo: se muestra el fotograma con cada una numerada y se toca a quién copiar (hasta «max»).
// El orden en que se tocan es el orden de las pistas: la primera es la que va al personaje abierto.
// Devuelve la lista de centros (en la imagen), o null si se cancela.
export function elegirPersonas({ imagen, aspecto, personas, max = 3, gamaBaja = false }) {
  return new Promise((resolver) => {
    const capa = document.createElement('div');
    capa.className = 'recorte-capa';
    capa.innerHTML = `
      <div class="recorte-caja" role="dialog" aria-label="Elegir a quién copiar">
        <h2>Hay ${personas.length} personas: ¿a quién copio?</h2>
        <div class="personas" style="aspect-ratio:${aspecto}"><img alt="Fotograma del vídeo" src="${imagen}"></div>
        <p class="ayuda r-info">Toca a la persona (o su número). Puedes tocar hasta ${max}: la primera se copia a este personaje y las otras se guardan para usarlas después. La app las sigue aunque se crucen.</p>
        <p class="ayuda r-aviso" ${gamaBaja ? '' : 'hidden'}>Este teléfono es de gama baja: cada persona de más hace el análisis bastante más lento. Con una sola va mucho más rápido.</p>
        <div class="fila-botones p-numeros"></div>
        <div class="fila-botones"><button class="boton r-no">Cancelar</button><button class="boton principal r-si" disabled>Copiar</button></div>
      </div>`;
    document.body.appendChild(capa);
    const zona = capa.querySelector('.personas'), nums = capa.querySelector('.p-numeros'), ok = capa.querySelector('.r-si');
    const cerrar = (r) => { capa.remove(); resolver(r); };
    const elegidas = []; // índices en orden de toque
    const orden = [...personas].sort((a, b) => a.centro.x - b.centro.x);
    const cajas = [], botones = [];
    const pintar = () => {
      orden.forEach((p, i) => {
        const k = elegidas.indexOf(i);
        cajas[i].classList.toggle('elegida', k >= 0); botones[i].classList.toggle('principal', k >= 0);
        cajas[i].textContent = k >= 0 ? `${i + 1}→${k + 1}` : i + 1;
        botones[i].textContent = k >= 0 ? `Persona ${i + 1} · copia nº ${k + 1}` : 'Persona ' + (i + 1);
      });
      ok.disabled = !elegidas.length;
      ok.textContent = elegidas.length > 1 ? `Copiar a ${elegidas.length} personas` : 'Copiar';
    };
    const tocar = (i) => { const k = elegidas.indexOf(i); if (k >= 0) elegidas.splice(k, 1); else if (elegidas.length < max) elegidas.push(i); pintar(); };
    orden.forEach((p, i) => {
      const { x0, y0, x1, y1 } = p.caja;
      const caja = document.createElement('button');
      caja.className = 'persona-caja'; caja.setAttribute('aria-label', 'Persona ' + (i + 1));
      Object.assign(caja.style, { left: `${Math.max(0, x0) * 100}%`, top: `${Math.max(0, y0) * 100}%`, width: `${(Math.min(1, x1) - Math.max(0, x0)) * 100}%`, height: `${(Math.min(1, y1) - Math.max(0, y0)) * 100}%` });
      caja.addEventListener('click', () => tocar(i)); zona.appendChild(caja); cajas.push(caja);
      const b = document.createElement('button'); b.className = 'boton';
      b.addEventListener('click', () => tocar(i)); nums.appendChild(b); botones.push(b);
    });
    pintar();
    capa.querySelector('.r-no').addEventListener('click', () => cerrar(null));
    ok.addEventListener('click', () => cerrar(elegidas.map((i) => orden[i].centro)));
  });
}
// compatibilidad: elegir una sola persona
export async function elegirPersona(datos) { const r = await elegirPersonas({ ...datos, max: 1 }); return r ? r[0] : null; }
