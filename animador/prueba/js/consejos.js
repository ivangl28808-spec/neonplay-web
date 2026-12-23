// Consejos que aparecen una sola vez, cuando tienen sentido por lo que estás haciendo.

export const CONSEJOS = {
  autoformas: 'Truco: al terminar una línea deja el dedo quieto un momento. Se vuelve una recta o un círculo perfecto, y si mueves el dedo lo ajustas.',
  deshacerMucho: '¿Te tiembla la línea? Sube el estabilizador del pincel (toca el pincel otra vez), o haz zoom con dos dedos para dibujar más grande.',
  cebolla: 'Activa el papel cebolla (botón de los dos círculos): verás el fotograma anterior en rojo y el siguiente en verde.',
  capaColor: 'Consejo de flujo de trabajo: pon el color en una capa debajo de las líneas. Así puedes cambiar colores sin estropear el dibujo.',
  seSalio: 'El color se salió por un hueco de la línea. Toca el bote otra vez y sube "Cerrar huecos".',
  simetria: 'Para caras y objetos simétricos activa la simetría vertical en Guías: dibujas un lado y el otro se hace solo.',
  pixel: 'Lienzo pequeño: prueba el pincel "Pixel" y la cuadrícula en Guías para hacer pixel art.',
  coloresBase: 'Cuando tengas las líneas listas, usa "Colores base automáticos" en el Asistente: rellena todas las zonas de una vez.',
  seleccion: 'Con la selección puedes mover, girar, escalar o voltear una parte del dibujo: un dedo mueve y dos dedos escalan y giran.',
  zoom: 'Toca el porcentaje de arriba para volver a ver el lienzo completo.',
};

const vistos = new Set(JSON.parse(localStorage.getItem('animador.consejosVistos') || '[]'));

export function consejoVisto(id) { return vistos.has(id); }

// Devuelve el texto si hay que mostrarlo (y lo marca como visto), o null
export function consejo(id) {
  if (vistos.has(id) || !CONSEJOS[id] || localStorage.getItem('animador.consejos') === 'no') return null;
  vistos.add(id);
  localStorage.setItem('animador.consejosVistos', JSON.stringify([...vistos]));
  return CONSEJOS[id];
}

// Contador simple para detectar "muchos deshacer seguidos"
const deshechos = [];
export function anotarDeshacer() {
  const ahora = Date.now();
  deshechos.push(ahora);
  while (deshechos.length && ahora - deshechos[0] > 12000) deshechos.shift();
  return deshechos.length >= 5;
}
