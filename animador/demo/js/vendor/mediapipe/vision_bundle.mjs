// Demo web de Animador: la captura con cámara (MediaPipe, ~40 MB) no va en la
// demo para que cargue rápido. Este sustituto hace que la app avise con claridad
// en vez de fallar en silencio. La captura en vivo está en la app completa.
const aviso = () => {
  throw new Error("La captura con cámara está en la app completa. En esta demo puedes dibujar, moldear y animar; únete como tester desde la tienda NEONPLAY para probarla.");
};
export const FilesetResolver = { forVisionTasks: aviso };
export const PoseLandmarker = { createFromOptions: aviso };
export const HandLandmarker = { createFromOptions: aviso };
export const FaceLandmarker = { createFromOptions: aviso };
