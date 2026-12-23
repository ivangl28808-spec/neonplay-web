// Guía de consulta: tutoriales interactivos arriba y explicación de cada herramienta en temas plegables.

import { TUTORIALES } from './tutorial.js';

const TEMAS = [
  ['Curso de la app', [
    ['estudio', 'El estudio y los modos', `
      <ul><li><b>Estudio</b> (abajo): eliges el modo arriba (Cuadros, Pixel art, Marioneta, 3D). Cada modo guarda sus proyectos por separado.</li>
      <li><b>Nuevo</b> crea un proyecto vacío del modo. <b>Bocetos</b> abre la biblioteca: vacíos (storyboard, hojas de giro, lienzos), básicos (plantillas y esqueletos) y complejos (personajes y modelos CC0).</li>
      <li><b>Tutorial</b> lanza el tutorial interactivo de ese modo.</li>
      <li>Mantén el dedo en los <b>⋮</b> de un proyecto para renombrarlo, duplicarlo o borrarlo.</li></ul>`],
    ['ajustes', 'Ajustes y temas', `
      <ul><li><b>Temas</b>: Mesa de luz (el de la app), Grafito, Storyboard, Claro, Sakura, Neón, Pixel retro y Alto contraste.</li>
      <li><b>Zurdo</b>: pasa las barras de tamaño y opacidad al otro lado. <b>Nombres bajo los iconos</b> para aprender.</li>
      <li><b>Valores por defecto</b> de cada modo: fps, lienzo, paleta, sensibilidad 3D…</li>
      <li><b>Copia de seguridad</b>: guarda todos tus proyectos en un archivo .json y restáuralos en otro teléfono.</li></ul>`],
  ]],
  ['Pixel art', [
    ['pincel', 'Lápiz, borrador y pixel perfect', `
      <ul><li>El botón de la izquierda cambia el <b>tamaño</b> (1 a 4 px). Toca el lápiz otra vez para opciones.</li>
      <li><b>Pixel perfect</b> quita las esquinas dobles en líneas de 1 px (como en Aseprite).</li>
      <li><b>Espejo</b>: lo que dibujas se copia al otro lado (horizontal y/o vertical).</li></ul>`],
    ['relleno', 'Cubeta, cuentagotas y recolorear', `
      <ul><li><b>Cubeta</b>: zona conectada o <b>todo ese color</b> en la capa (tócala otra vez).</li>
      <li>Mantén pulsado un color de la paleta → <b>Recolorear el sprite</b> cambia ese color en todos los fotogramas.</li>
      <li>El <b>cuentagotas</b> añade el color a la paleta si no estaba.</li></ul>`],
    ['sombra', 'Sombreado, trama y formas', `
      <ul><li><b>Sombra</b>: cambia cada pixel por el color vecino más oscuro (o claro) de tu paleta con tono parecido.</li>
      <li><b>Trama</b> (Más): pinta en patrón ajedrez, 25 %, 75 % o líneas para degradados retro.</li>
      <li><b>Formas</b>: línea, rectángulo y elipse, con o sin relleno.</li></ul>`],
    ['varita', 'Automático', `
      <ul><li><b>Contorno</b> de 1 px con el color actual. <b>Sombras</b> con luz arriba-izquierda. <b>Limpiar</b> pixeles sueltos.</li>
      <li><b>Pixelar foto</b>: convierte una imagen a tu lienzo y paleta, con trama Floyd-Steinberg opcional.</li>
      <li>Animaciones: <b>Respirar</b>, <b>Rebote</b>, <b>Desplazar en bucle</b> y <b>Parpadeo</b>.</li></ul>`],
    ['cuadricula', 'Tiles, sellos y lienzo', `
      <ul><li><b>Sello</b>: tiles CC0 del pack 1-bit de Kenney, o tu propia selección. Se alinea a la rejilla.</li>
      <li><b>Vista de mosaico</b> (Lienzo): repite el dibujo alrededor para ver si el tile tiene cortes. <b>Desplazar</b> mueve la capa con vuelta.</li>
      <li><b>Scale2x</b> duplica el tamaño suavizando diagonales. Cambiar tamaño recorta o amplía desde el centro.</li></ul>`],
    ['exportar', 'Exportar para juegos', `
      <ul><li>Elige la <b>escala</b> (×1 a ×16): los pixeles salen nítidos.</li>
      <li><b>Hoja de sprites + JSON</b> con las medidas de cada fotograma, <b>GIF</b> (respeta la duración de cada fotograma) o PNG sueltos.</li></ul>`],
  ]],
  ['Cuadro por cuadro', [
    ['pincel', 'Dibujar y pinceles', `
      <ul><li><b>Barras de la izquierda</b>: tamaño (arriba) y opacidad (abajo).</li>
      <li>Toca el <b>pincel otra vez</b> para ver los 19 pinceles por categorías. Con el <b>estabilizador</b> suavizas el temblor del dedo.</li>
      <li><b>Crear pincel (+)</b>: eliges la punta (círculo, grano, carbón, cerdas, puntos, estrella…), dureza, flujo, espaciado, dispersión, variaciones y presión. Se guarda en «Míos».</li>
      <li><b>Exportar e importar</b>: cada pincel se guarda como archivo <b>.json</b> para compartirlo. Con la flecha importas los que te pasen.</li></ul>`],
    ['mano', 'Gestos', `
      <ul><li><b>Dos dedos</b>: pellizcar para zoom, arrastrar para mover el lienzo.</li>
      <li><b>Toque con 2 dedos</b>: deshacer. <b>Con 3</b>: rehacer.</li>
      <li>El <b>porcentaje</b> de arriba vuelve a encuadrar el lienzo.</li></ul>`],
    ['lazo', 'Selección, formas y dedo', `
      <ul><li><b>Selección</b> (lazo o rectángulo): rodea, luego un dedo mueve y dos dedos giran y escalan. Arriba: voltear, dejar copia, borrar, cancelar y ✓ aplicar. «Transformar toda la capa» está en sus opciones.</li>
      <li><b>Formas</b>: línea, rectángulo o elipse arrastrando. Opciones: relleno y proporción fija (cuadrado, círculo, ángulos de 15°).</li>
      <li><b>Dedo</b>: difumina el color. La barra de abajo es la fuerza.</li>
      <li><b>Borrador</b>: duro, suave o pixel (toca el borrador otra vez).</li></ul>`],
    ['guias', 'Guías: simetría, cuadrícula y autoformas', `
      <ul><li><b>Simetría</b>: espejo ↔, espejo ↕, 4 lados, o radial (de 2 a 16 copias, con espejo tipo caleidoscopio).</li>
      <li><b>Cuadrícula</b> para medir y para pixel art.</li>
      <li><b>Autoformas</b>: al terminar un trazo deja el dedo quieto y se vuelve una línea recta o un círculo. Moviendo el dedo lo ajustas.</li>
      <li>Las guías <b>no salen</b> al exportar.</li></ul>`],
    ['relleno', 'Relleno y colores base', `
      <ul><li><b>Bote</b>: toca otra vez para ver las opciones. <b>Tolerancia</b>: cuánto se parecen los colores. <b>Cerrar huecos</b>: para que el color no se escape por aberturas pequeñas. <b>Meter bajo la línea</b>: evita bordes blancos.</li>
      <li><b>Mirar todas las capas</b>: puedes tener las líneas en una capa y pintar en otra de abajo (recomendado).</li>
      <li><b>Colores base automáticos</b> (asistente): rellena de golpe todas las zonas cerradas en una capa nueva.</li></ul>`],
    ['capas', 'Capas', `
      <ul><li>Hasta 10 capas, cada una con su opacidad, y se pueden ocultar.</li>
      <li><b>Modos de mezcla</b>: multiplicar (sombras), trama (luces), superponer, añadir, oscurecer y aclarar.</li>
      <li><b>Bloquear transparencia</b>: pintas solo encima de lo que ya hay en la capa (perfecto para sombras sin salirte).</li>
      <li>Duplicar, fusionar con la de abajo, limpiar y renombrar.</li></ul>`],
    ['cebolla', 'Fotogramas y papel cebolla', `
      <ul><li>Tira de abajo: toca un fotograma para ir a él. Toca el actual o <b>mantenlo pulsado</b> para insertar, duplicar, copiar, pegar o borrar.</li>
      <li><b>Papel cebolla</b>: anterior en rojo, siguiente en verde. «Dar la vuelta» sirve para ciclos.</li>
      <li><b>12 fps</b> es lo típico para practicar.</li></ul>`],
    ['plantilla', 'Plantillas de práctica', `
      <ul><li>Guías debajo de tu dibujo con <b>transparencia y difuminado</b>: líneas, círculos, perspectiva, cabeza, cuerpo…</li>
      <li>Las de <b>animación</b> (pelota, péndulo, caminar, salto) cambian en cada fotograma y te dicen qué pose toca.</li>
      <li>También puedes usar una <b>imagen de tu galería</b>, y moverla, escalarla, girarla o ponerla en espejo.</li></ul>`],
  ]],
  ['Animación con huesos', [
    ['hueso', 'Ideas básicas', `
      <ul><li><b>Pieza</b>: una imagen (brazo, cabeza…). <b>Punto de giro</b>: el círculo sobre el que gira.</li>
      <li><b>Padre</b>: la pieza a la que está unida. Si mueves el brazo, el antebrazo lo sigue.</li>
      <li><b>Clave</b> (rombo): una pose guardada en un fotograma. La app <b>interpola</b> los fotogramas entre claves.</li>
      <li><b>Montar</b> es preparar el muñeco y <b>Animar</b> es ponerle poses en el tiempo.</li></ul>`],
    ['hueso', 'Esqueletos listos', `
      <ul><li>Humano de perfil, humano de frente, perro o gato, ave, pez, serpiente, bicho de 8 patas, monstruo de 4 brazos y tentáculo.</li>
      <li>Traen <b>límites de giro naturales</b> (por ejemplo, una rodilla de perfil solo se dobla de 0° a 150°) y <b>roles</b> para los movimientos automáticos.</li>
      <li>Puedes juntar varios en la misma marioneta.</li></ul>`],
    ['editar', 'Crear tu esqueleto', `
      <ol><li>Activa <b>dibujar huesos</b> (botón del hueso en la columna derecha, en Montar).</li>
      <li>Arrastra de la articulación a la punta. Empieza en la <b>punta azul</b> de otro hueso para encadenarlo.</li>
      <li>Ponle <b>límites de giro</b> y <b>roles</b> si quieres usar movimientos automáticos.</li>
      <li><b>Duplicar en espejo</b> (menú ⋯ de la pieza) crea el brazo o la pata del otro lado.</li></ol>`],
    ['pincel', 'Vestir con tus dibujos', `
      <ol><li>Montar → <b>+</b> → <b>«Dibujar las piezas a mi estilo»</b>: se crea una animación cuadro por cuadro con cada pieza en su capa, en su sitio.</li>
      <li>Dibuja encima (o borra la muestra y dibuja de cero) en la capa de cada pieza.</li>
      <li>Vuelve a la marioneta → <b>+</b> → <b>«Traer mis dibujos»</b>. Las piezas se reemplazan y la animación se mantiene.</li></ol>
      También puedes cambiar el dibujo de una pieza por una imagen de la galería (menú ⋯).`],
    ['unir', 'Montar', `
      <ul><li>Arrastra una pieza para colocarla y el <b>círculo</b> para mover su punto de giro.</li>
      <li><b>Unir</b> y <b>Soltar</b>: elige su padre. <b>Rol</b>: para los movimientos automáticos. <b>Flechas</b>: delante o detrás.</li>
      <li>Menú <b>⋯</b>: límite de giro, cambiar dibujo, dibujos alternativos, duplicar en espejo, bloquear, ocultar y borrar.</li></ul>`],
    ['mano', 'Animar: modos de pose', `
      <ul><li><b>Auto</b>: la pieza raíz se mueve y las demás giran.</li>
      <li><b>Arrastrar mano o pie</b>: mueves la mano y el brazo entero se acomoda respetando los límites.</li>
      <li><b>Girar</b>, <b>Mover</b> y <b>Escalar</b> para control fino.</li>
      <li>Cada cambio crea o actualiza la <b>clave</b> de esa pieza en el fotograma actual. Las flechas junto al rombo saltan entre claves.</li></ul>`],
    ['curva', 'Curvas de movimiento', `
      <ul><li><b>Suave</b>: arranca y frena (lo más natural). <b>Lineal</b>: velocidad constante (máquinas, ciclos).</li>
      <li><b>Arranque lento</b> (algo que empieza a caer), <b>Frenado lento</b> (algo que se detiene), <b>Rebote</b> (se pasa y vuelve) y <b>Mantener</b> (cambio brusco, sin intermedios).</li>
      <li>La curva va de esa clave a la siguiente. Se cambia con el botón de la curva o manteniendo pulsado un rombo en la hoja de claves.</li></ul>`],
    ['varita', 'Herramientas de apoyo', `
      <ul><li><b>Fijar</b> (chincheta): la pieza se queda en su sitio al mover el cuerpo (pies en el suelo, manos apoyadas).</li>
      <li><b>Trayectoria</b>: dibuja el camino de la pieza. Busca arcos suaves.</li>
      <li><b>Fantasma</b>: clave anterior en rojo y siguiente en verde. <b>Suelo</b>: línea de referencia.</li>
      <li><b>Hoja de claves</b>: arrastra rombos para cambiar el ritmo de cada pieza.</li>
      <li><b>Poses</b>: guarda posturas y ponlas en cualquier fotograma. <b>Espejo</b>: cambia izquierda por derecha.</li>
      <li><b>Cerrar ciclo</b>: une el final con el principio para que el bucle no salte. <b>Estirar</b> (en «fps»): toda la animación más lenta o más rápida.</li>
      <li><b>Cambiar dibujo</b>: dibujos alternativos por fotograma (bocas para hablar, ojos que parpadean, manos abiertas o cerradas).</li>
      <li><b>Onda</b> y <b>Balanceo</b>: colas, pelo, capas y tentáculos que se mueven solos o siguen al cuerpo con retraso.</li></ul>`],
    ['varita', 'Movimientos automáticos', `
      <ul><li>Humano: caminar, correr, saltar, respirar, saludar, marchar y bailar. Monstruo: además, rugir.</li>
      <li>Cuadrúpedo: caminar, trotar, galopar y mover la cola. Ave: aletear, planear y caminar. Pez: nadar. Serpiente: reptar. Bicho: caminar. Tentáculo: ondear.</li>
      <li>Se aplican desde el fotograma actual y luego puedes retocar cada pose.</li></ul>`],
    ['exportar', 'Exportar', `
      <ul><li><b>GIF</b>, <b>vídeo</b> (MP4 o WebM según el teléfono) y <b>hoja de sprites</b> (PNG + JSON con las medidas, para juegos con canvas o Three.js).</li>
      <li><b>A cuadro por cuadro</b>: la marioneta pasa a una animación normal para dibujarle encima (expresiones, efectos, polvo…).</li>
      <li>Los archivos van a <b>Documentos/Animador</b>. Con «Compartir» los mandas a la galería, Drive o WhatsApp.</li></ul>`],
  ]],
  ['Modelado 3D anime (por niveles)', [
    ['varita', 'Cómo funciona el creador', `
      <ul><li>Crea un proyecto <b>3D</b> y toca <b>«Crear un personaje anime»</b> (o menú ⋯). Arriba eliges <b>Modelar</b> o <b>Animar</b>.</li>
      <li>Pestañas: <b>Personaje</b> (listos, al azar, proporción, altura, piel), <b>Cuerpo</b>, <b>Cara</b>, <b>Pelo</b>, <b>Ropa</b>, <b>Accesorios</b>, <b>Piezas</b> y <b>Estilo</b>.</li>
      <li><b>Toca una parte del personaje</b> y se abre su pestaña. La cámara se acerca sola a la cara y al pelo.</li>
      <li>El personaje nace con <b>huesos estándar</b>: se anima al momento y los movimientos automáticos funcionan.</li></ul>`],
    ['cubo', 'Nivel 1 · Proporciones y silueta', `
      <ul><li>La altura se mide en <b>cabezas</b>: chibi 2–3, juvenil 4–5,5, anime 5,5–6,5, estilizado 7–8.</li>
      <li><b>Silueta</b>: hombros anchos + cadera estrecha = fuerte; al revés = suave. Prueba que tu personaje se reconozca solo por su sombra.</li></ul>`],
    ['cubo', 'Nivel 2 · La cara', `
      <ul><li>Ojos a <b>media altura</b> de la cabeza. Grandes y redondos = joven y tierno; finos = serio o adulto.</li>
      <li>Las <b>expresiones</b> cambian ojos, cejas y boca a la vez. El <b>rubor</b> da calidez.</li></ul>`],
    ['cubo', 'Nivel 3 · Pelo, ropa y color', `
      <ul><li>El <b>peinado</b> es la firma del personaje; se construye por <b>mechones</b>.</li>
      <li>Regla de color <b>60-30-10</b>: principal, secundario y acento. Los accesorios cuentan la historia del personaje.</li></ul>`],
    ['cubo', 'Nivel 4 · Modelar con piezas', `
      <ul><li>Pestaña <b>Piezas</b>: agrega esfera, cápsula, caja, cilindro, cono, aro o gota.</li>
      <li>Toca la pieza en el dibujo y arrástrala. Arriba eliges <b>Mover</b>, <b>Girar</b>, <b>Escalar</b> o <b>Estirar</b> en un eje.</li>
      <li><b>Simetría</b>: crea la copia en el otro lado (en el hueso opuesto si es de brazo o pierna).</li>
      <li>Cada pieza va <b>pegada a un hueso</b>: elige cuál (al cambiarlo, la pieza no salta de sitio).</li></ul>`],
    ['cubo', 'Nivel 5 · Optimizar y exportar', `
      <ul><li><b>Calidad</b>: baja para juegos móviles (menos de 8.000 triángulos es muy bueno).</li>
      <li><b>Optimizar al exportar</b> une las piezas de cada hueso: el juego dibuja más rápido.</li>
      <li>El look anime (toon + contorno) se ve en GIF, vídeo y sprites. En el GLB van colores normales, con el código para activar el toon en Three.js.</li></ul>`],
    ['info', 'Lo que el creador no hace (todavía)', `
      <ul><li>No es un escultor tipo Blender: no se mueven vértices sueltos. Para detalles muy concretos combina piezas.</li>
      <li>La ropa no tiene tela simulada y el pelo largo puede atravesar el cuerpo en poses extremas.</li>
      <li>Los modelos cargados desde archivo (GLB o FBX) se animan, pero no se pueden modelar aquí.</li></ul>`],
  ]],
  ['Esculpir en 3D', [
    ['cubo', 'Anatomía por bloques y planos', `
      <ul><li>Empieza con <b>Maniquí de bloques</b> (hombre o mujer) o <b>Mano por bloques</b>: las masas del cuerpo vienen sin fundir.</li>
      <li><b>Añadir forma → Mover un bloque</b>: toca un bloque y arrástralo, agrándalo o gíralo. Con la simetría X su gemelo del otro lado se mueve en espejo. Las formas nuevas también salen en pareja.</li>
      <li>Cuando te gusten las proporciones, <b>Malla → Remallar</b> lo funde en una pieza.</li>
      <li>Talla con el pincel <b>Plano duro</b>: corta a un plano fijo y deja aristas marcadas, como el modelado de anatomía por planos. Con «Restar» rellena hasta el plano.</li>
      <li><b>Malla → Facetar</b> deja la escultura con pocos polígonos y caras planas (estilo low poly). Subdividir o Remallar la vuelven a suavizar.</li></ul>`],
    ['mano', 'Pinceles de escultura', `
      <ul><li>Un dedo <b>sobre el modelo</b> esculpe; <b>fuera</b> gira la cámara; dos dedos acercan y mueven. Barras: tamaño y fuerza.</li>
      <li><b>Dibujar</b> levanta, <b>Arcilla</b> añade capas planas, <b>Inflar</b> hincha, <b>Aplanar</b> allana, <b>Suavizar</b> relaja, <b>Pellizcar</b> afila, <b>Agarrar</b> estira zonas, <b>Cincel</b> hace surcos, <b>Capa</b> sube a altura fija.</li>
      <li><b>+ / −</b> invierte el pincel. <b>Simetría</b> en X, Y y Z.</li></ul>`],
    ['cubo', 'Malla: subdividir y remallar', `
      <ul><li><b>Subdividir</b> (Loop) multiplica por 4 los triángulos para detalles finos.</li>
      <li><b>Remallar</b> rehace la malla con triángulos parejos y <b>funde las piezas añadidas</b> (como el remallado por vóxeles de los programas profesionales). Pierde detalle fino: úsalo al principio.</li>
      <li><b>Añadir forma</b>: esfera, cubo, cilindro, cápsula, toro o cono; muévela, escálala, gírala y remalla.</li></ul>`],
    ['hueso', 'Huesos y pesos (para animar la escultura)', `
      <ul><li>Botón <b>Huesos</b>: elige una plantilla (humano, cuadrúpedo, cadena o un solo hueso). Se ajusta al tamaño del modelo.</li>
      <li>Arrastra las <b>articulaciones</b> al centro de cada zona; la del otro lado se mueve en espejo. <b>Añadir</b> crea un hueso al final del elegido; <b>Nombre</b> lo renombra (usa nombres como LeftArm para que funcionen los movimientos automáticos).</li>
      <li><b>Pesos</b>: se calculan solos. <b>Ver pesos</b> los muestra (rojo = se mueve con el hueso). <b>Pintar peso</b> suma o resta; <b>Auto pesos</b> recalcula.</li>
      <li><b>Probar</b> mueve el hueso elegido. <b>Animar</b> abre el editor de animación 3D con poses, arrastre de manos y pies, claves y movimientos automáticos (caminar, correr, saludar, ondear, caminar a 4 patas).</li>
      <li>Desde el editor 3D, en (i) → «Volver a la escultura» cambias forma o huesos; al volver a Animar las claves se conservan.</li></ul>`],
    ['candado', 'Máscara, color y exportar', `
      <ul><li>La <b>máscara</b> protege zonas. Puedes invertirla, suavizar su borde o <b>extruir</b> lo no enmascarado.</li>
      <li><b>Pintar</b> colorea los vértices (material «Colores pintados»). Materiales de vista: arcilla, cerámica, piel, plastilina.</li>
      <li>Exporta <b>GLB</b>, <b>OBJ</b> con colores o <b>STL</b> para impresión 3D, o úsala en un proyecto de animación 3D.</li></ul>`],
  ]],
  ['Animación 3D', [
    ['cara', 'Cara: expresiones y boca que habla', `
      <ul><li>Botón de la <b>carita</b>. Si tu modelo no trae formas faciales, toca «Crear la cara» y marca 4 puntos: centro de la boca, su esquina izquierda, la ceja izquierda y el ojo izquierdo (el lado derecho se calcula en espejo).</li>
      <li>Se crean 8 formas: abrir la boca, sonrisa, boca triste, labios en «O», cejas arriba, de enojo, tristes y entrecerrar los ojos.</li>
      <li><b>Expresiones</b> listas y deslizadores: cada cambio es una clave en el fotograma actual.</li>
      <li><b>Hablar</b> mueve la boca sola; <b>Hablar con un audio</b> sigue el volumen de tu voz. <b>Parpadear</b> añade parpadeos.</li>
      <li>Si el modelo no tiene interior de boca ni labios separados, al abrir la boca baja la mandíbula pero los labios no se separan.</li></ul>`],
    ['onda', 'Físicas: pelo, colas y ropa', `
      <ul><li>Anima primero el cuerpo. Luego toca el primer hueso de la cadena (base del pelo, de la cola…), abre <b>Físicas</b> (la onda) y elige el tipo: pelo, cola, ropa, orejas o gelatina.</li>
      <li>Ajusta rigidez, frenado y peso y toca <b>Simular</b>: se crean claves en todos los fotogramas.</li>
      <li>Si tu modelo no tiene huesos en el pelo, usa <b>Añadir huesos de pelo</b> en esta misma hoja; para colas, créalos en Esculpir → Huesos.</li></ul>`],
    ['varita', 'Copiar el movimiento de un vídeo', `
      <ul><li><b>Movimientos → Copiar el movimiento de un vídeo</b>: elige un vídeo de la galería o <b>graba con la cámara</b>, y luego cómo copiarlo (moviéndose, en el sitio, de cintura para arriba o en espejo). Las claves empiezan en el fotograma actual.</li>
      <li><b>Avatar en directo</b>: tu modelo te copia con la cámara frontal, como un VTuber. Toca <b>Grabar</b> y, al parar, lo grabado se analiza a fondo (manos, cara, pies) y queda como animación.</li>
      <li><b>Con dos cámaras</b>: graba el mismo movimiento con dos móviles a la vez (uno de frente y otro de lado) y elige los dos vídeos. La app los sincroniza sola y combina lo mejor de cada uno: sale más preciso.</li>
      <li>Si en el vídeo salen <b>varias personas</b>, la app te enseña un fotograma con cada una numerada: toca a quién copiar y la seguirá todo el vídeo.</li>
      <li>Para <b>arreglar una pose</b> que salió mal: corrígela en un fotograma y en el menú ⋮ toca <b>Propagar el último arreglo</b> (±6, ±12 o ±24 fotogramas): el cambio se reparte suave a los vecinos, sin saltos.</li>
      <li>Antes de analizar puedes <b>elegir el tramo</b> del vídeo. Y en <b>Exportar → BVH</b> te llevas solo el movimiento a Blender, Cascadeur, MotionBuilder…</li>
      <li>Desde otra app (galería, WhatsApp, Telegram…) también puedes mandar un vídeo con <b>Compartir → Animador</b>. Las redes sociales que solo comparten el enlace no sirven: guarda antes el vídeo.</li>
      <li>Para que salga bien: cámara quieta y a la altura del pecho, cuerpo entero a la vista, buena luz, una sola persona y ropa que no tape brazos ni piernas. Empieza y acaba de pie.</li>
      <li>Graba <b>de frente o de tres cuartos</b>. De lado, el brazo y la pierna del otro lado quedan tapados y salen mal (en las pruebas, el doble de error).</li>
      <li>Lo que va de lado o arriba-abajo sale mejor que lo que va hacia la cámara. Copia también la muñeca y los dedos si las manos se ven bien. Si tu modelo tiene formas de cara (las que crea la herramienta Cara o las estándar de los avatares VRM), copia también los gestos: boca, sonrisa, cejas y parpadeos.</li></ul>`],
    ['cubo', 'Optimizar y exportar tu modelo', `
      <ul><li><b>⋮ → Optimizar modelo</b>: menos triángulos para que vaya fluido en el móvil. «Para móvil» (20 %) es el recomendado. Conserva huesos, pesos, texturas y tu animación. <b>Volver al modelo original</b> lo deshace.</li>
      <li><b>Exportar</b>: GLB animado (juegos), Personaje con huesos (GLB) sin animación (para animar en otro programa), OBJ y STL con la pose del fotograma actual (Blender, impresión 3D).</li></ul>`],
    ['mano', 'Poses rápidas, luz y calco', `
      <ul><li><b>Poses</b> (mano, columna derecha): biblioteca de poses (básicas, movimiento, acción, quieto, expresivas), <b>pose en espejo</b>, <b>Mis poses</b> guardadas, <b>giro preciso</b> con deslizadores X/Y/Z y <b>manos</b> (abierta, relajada, puño, señalar) en modelos con dedos.</li>
      <li><b>Escena</b> (bombilla): estilo de vista normal, maniquí, dibujo, silueta o alambre; dirección, altura e intensidad de la luz, contraluz, luz ambiente, <b>sombras reales</b>, <b>lente</b> (ángulo de visión) y cámaras guardadas.</li>
      <li><b>Exportar → Calcar en 2D</b>: la animación 3D se vuelve una referencia para dibujar cuadro por cuadro.</li></ul>`],
    ['cubo', 'Modelos', `
      <ul><li><b>Muñeco 3D de ejemplo</b>: ya trae huesos con nombres estándar (Hips, Spine, LeftArm…).</li>
      <li><b>Tus modelos</b>: GLB o GLTF con todo dentro (Blender, Meshy, Tripo, Sketchfab) y FBX (Mixamo). Para posarlos tienen que traer <b>huesos (rig)</b>; si no traen, solo se mueve el modelo entero.</li>
      <li>Si el modelo trae <b>animaciones</b>, aparecen en la varita: puedes verlas y <b>convertirlas en claves</b> para retocarlas.</li></ul>`],
    ['mano', 'Cámara y poses', `
      <ul><li><b>Un dedo en el vacío</b>: girar la cámara. <b>Dos dedos</b>: acercar y mover. <b>Toque con 2 dedos</b>: deshacer.</li>
      <li><b>Un dedo en una esfera</b>: posar esa articulación. Modos: <b>Girar</b> (libre), <b>Eje X/Y/Z</b> (preciso), <b>Mano/pie</b> (arrastrar mano o pie) y <b>Mover</b> (la cadera, para subir, bajar o desplazar el cuerpo).</li>
      <li><b>Anillos de giro</b> (como en Maya o Blender): al elegir una articulación aparecen anillos rojo (eje X), verde (Y) y azul (Z), y uno exterior celeste para girar de frente a la cámara. Arrastra el dedo a lo largo de un anillo y gira solo en ese eje.</li>
      <li>Columna derecha: encuadrar, vistas (frente, lado, arriba…), mostrar articulaciones, suelo y fantasma.</li></ul>`],
    ['clave', 'Claves y tiempo', `
      <ul><li>Cada pose crea una <b>clave</b> para ese hueso en el fotograma actual. Las esferas amarillas tienen clave aquí.</li>
      <li>Curvas: suave, lineal, arranque lento, frenado lento, rebote y mantener.</li>
      <li>Menú ⋯: clave a todos, quitar claves, volver al reposo, copiar y pegar pose, <b>cerrar ciclo</b> y cambiar de modelo.</li>
      <li>Para juegos se suele usar 24 o 30 fps.</li></ul>`],
    ['exportar', 'Exportar a tu juego', `
      <ul><li><b>GLB animado</b>: modelo + animación en un solo archivo. En Three.js se carga con <b>GLTFLoader</b> y se reproduce con <b>AnimationMixer</b> (el código está en la hoja de exportar).</li>
      <li><b>GIF, vídeo y sprites</b> se renderizan desde la cámara actual: elige el ángulo antes. Los sprites sirven para usar un personaje 3D en un juego 2D.</li></ul>`],
  ]],
  ['Consejos de animación', [
    ['bombilla', 'Los principios que más se notan', `
      <ul><li><b>Anticipación</b>: antes de saltar, agacharse. Antes de lanzar, echar el brazo atrás.</li>
      <li><b>Arcos</b>: brazos, cabezas y colas se mueven en curvas (usa la trayectoria).</li>
      <li><b>Timing</b>: más fotogramas = más lento y pesado. Menos = rápido y ligero.</li>
      <li><b>Frenar y arrancar</b>: casi nada empieza o para de golpe (curva suave).</li>
      <li><b>Seguimiento</b>: el pelo, la ropa y la cola llegan después que el cuerpo (balanceo secundario).</li>
      <li><b>Aplastar y estirar</b>: una pelota se aplasta al chocar y se estira al ir rápido.</li></ul>`],
    ['info', 'Problemas frecuentes', `
      <ul><li><b>La pieza gira desde un sitio raro</b>: en Montar, mueve su círculo (punto de giro).</li>
      <li><b>El brazo no sigue al cuerpo</b>: en Montar, <b>Unir</b> el brazo al torso.</li>
      <li><b>El movimiento automático no hace nada</b>: las piezas necesitan <b>rol</b> (botón de la etiqueta).</li>
      <li><b>La rodilla se dobla al revés</b>: pon un <b>límite de giro</b>.</li>
      <li><b>El bucle da un salto</b>: usa <b>Cerrar ciclo</b>.</li>
      <li><b>El color se sale</b>: sube «Cerrar huecos» en el bote.</li></ul>`],
  ]],
];

// a qué modo pertenece cada tutorial y cada sección de la guía (para filtrar)
const MODO_TUTO = { marioneta: 'huesos', apoyo: 'huesos', esqueletoPropio: 'huesos', tresd: '3d', cuadros: 'cuadros', dibujo: 'cuadros' };
const MODO_SECCION = { 'Curso de la app': 'app', 'Pixel art': 'pixel', 'Cuadro por cuadro': 'cuadros', 'Animación con huesos': 'huesos', 'Modelado 3D anime (por niveles)': '3d', 'Animación 3D': '3d', 'Esculpir en 3D': '3d', 'Consejos de animación': 'todo' };
const modoDe = (id, t) => t.modo || MODO_TUTO[id] || (id.startsWith('anime') ? '3d' : 'app');

export function pintarGuia(cont, empezar, filtro = 'todo') {
  cont.innerHTML = '<h2>Tutoriales interactivos</h2>';
  let grupo = '';
  for (const [id, t] of Object.entries(TUTORIALES)) {
    if (filtro !== 'todo' && modoDe(id, t) !== filtro) continue;
    const g = t.grupo || { cuadros: 'Cuadro por cuadro', huesos: 'Marioneta con huesos', '3d': 'Animación 3D', pixel: 'Pixel art', app: 'Empieza aquí' }[modoDe(id, t)] || '';
    if (g !== grupo) { grupo = g; if (grupo) { const h = document.createElement('h2'); h.textContent = grupo; cont.appendChild(h); } }
    const b = document.createElement('button');
    b.className = 'tuto-carta';
    const hecho = localStorage.getItem('animador.tutoHecho.' + id);
    b.innerHTML = `<span class="ic"><svg><use href="#i-${t.icono}"/></svg></span><span><b>${t.nombre}</b><small>${t.descripcion} · ${t.duracion}</small></span>${hecho ? '<span class="hecho">✓</span>' : ''}`;
    b.addEventListener('click', () => empezar(id));
    cont.appendChild(b);
  }
  for (const [seccion, temas] of TEMAS) {
    const ms = MODO_SECCION[seccion] || 'todo';
    if (filtro !== 'todo' && ms !== 'todo' && ms !== filtro) continue;
    const h = document.createElement('h2'); h.textContent = seccion; cont.appendChild(h);
    for (const [icono, titulo, html] of temas) {
      const d = document.createElement('details');
      d.className = 'tema';
      d.innerHTML = `<summary><svg><use href="#i-${icono}"/></svg>${titulo}</summary><div>${html}</div>`;
      cont.appendChild(d);
    }
  }
}
