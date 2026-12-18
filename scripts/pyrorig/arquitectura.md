# PYRORIG · Arquitectura de producción por lotes

Base qrpido/qrpido · piro/integracion-ronda2 · e0f51c34e9d11355969c4ebb49a152b24e6bafe2.
Destino pyrorig/estudio-local. Cada lote posterior parte del SHA confirmado del anterior. Sin despliegue de Hosting.

## Contratos del estudio

- pyrorig.html contiene la estructura. ui/ controla presentación y gestos. app.mjs abre la sesión e inyecta las operaciones. Azul identifica edición y naranja abre tareas de KATU.
- core/ valida las obras. storage/ conserva IndexedDB. La revisión protege la edición simultánea. Las copias PYRORIG/4 incluyen elenco y recursos. El lector conserva formatos anteriores.
- factory/ recibe píxeles del original. Una vista vincula imagen, tamaño y pivotes. La ausencia de una articulación interrumpe la cadena. Las 16 conexiones posibles representan el modelo bípedo de referencia.
- render/ recibe la escena y un reloj común. El exportador requiere renderFrame y pistas. Falta integrar esas entradas en la interfaz.
- connectors/katu.mjs solicita tareas por MessageChannel. El tablero pertenece a KATU. Drive, Firebase y transportes entre dispositivos quedan fuera del motor gráfico.

## Entregas

| Lote | Fuentes de ingeniería | Resultado |
|---|---|---|
| 01 · Base incluida | Plantilla maestra, export master y PRY-09 a PRY-11 | Obras, copias, piezas, registro, elenco y esqueleto por vista |
| 02 · Rostro incluido | Fábrica, certificador, ojos-integridad y manos-boca | Molde, mandíbula, trufa, ojos y visemas con escala y origen comunes |
| 03 · Cuerpo | Compositor, cadera, suelo, manos y guía 360 | Secuencia articulada con pies estables y muñecas conectadas |
| 04 · Escenas | Universo, dirección, timeline, híbrido y compositor | Guion, tomas, actuación, mirada, sincronía y cámara |
| 05 · Salida | Export master, editor y producción | Mezcla, fotogramas y corto reproducible |
| 06 · Distribución | Adaptadores de KATU | Aplicación instalada, intercambio local y recuperación tras cierre |

Los lotes 03 a 06 están pendientes. Se aíslan funciones de red de los HTML históricos antes de incorporar cálculos. Drive transporta paquetes y Git conserva versiones.

## Operación

Node 20 o superior. El responsable de integración ejecuta node scripts/pyrorig/verificar.mjs sobre el conjunto. El diagnóstico en pantalla es opcional. Para abrir el estudio se usa node scripts/pyrorig/servir.mjs y http://127.0.0.1:8765/pyrorig.html. Cambiar de origen, puerto o perfil crea otro espacio de almacenamiento.

El paquete JSON contiene rutas, contenido base64 y SHA-256. El publicador verifica el paquete y el padre, crea un árbol y un commit, y registra la rama sin forzar. Las credenciales se quedan en Apps Script.

## Lote 02 · Rostro por vista

Base de código 5536a5a. La posición de una capa se calcula restando su pivote escalado al anclaje común. El factor de escala pertenece al grupo boca, ojos o cejas. Nunca se deriva de la altura del visema. El área de mandíbula recorta el dibujo y la trufa se excluye de toda superposición facial. Se conserva la base limpia. Las ilustraciones con rasgos ya pintados necesitan separar previamente dichas capas.

En Piezas, preparar las formas como PNG y asignar el mismo punto anatómico a cada variante. En Personajes, abrir una vista y Editar rostro. Para hocico dibujar primero la trufa fija y la mandíbula. Elegir capas, ajustar sus anclas y ensayar una frase. Aplicar a la ficha y guardar el personaje. La vista conserva la referencia exacta de cada recurso con su huella. El ensayo es fonético y sin sonido. Los rectángulos no sustituyen una máscara alfa dibujada a mano.

Se reutilizan palabraAVisemasPiro del compositor y las funciones de sello de ojos de piro-ojos-integridad. La interfaz usa ojos dibujados abiertos y cerrados. Las pupilas dinámicas y el análisis acústico quedan pendientes. Las copias con capas faciales utilizan PYRORIG/5 para que una versión antigua no pierda sus vínculos.

## L03 · Cuerpo y movimiento

En cada vista, marca pelvis y ambas cadenas de cadera, rodilla y tobillo. Prepara las piezas con el pivote proximal. Abre Cuerpo y movimiento, vincula las capas, aplica y guarda el personaje. La guía permite estudiar movimientos sin ilustración. Las vistas frontal y posterior simulan el paso en el sitio. El sentido cambia el avance y la flexión, sin reflejar el arte.

La marcha reutiliza las poses de piro-compositor y la cinemática de piro-anclaje-suelo-tobillos v1.6. El motor evalúa en segundos y devuelve puntos en el espacio de la obra. La cámara sigue la pelvis. Los pies planos toman como apoyo el último píxel con alfa de al menos 128. Sin calzado se usa el tobillo. La copia PYRORIG/6 conserva el montaje y sigue admitiendo formatos anteriores. La vista previa usa una cabeza como pieza, aún sin sincronizar las capas faciales ni la línea de tiempo.

## L04 · Actuación y objetos

Cada vista conserva un gesto por brazo. La mano natural sirve de respaldo cuando falta el dibujo específico. Para Sostener se elige una pieza con pivote en el punto de contacto y se sitúa la marca azul sobre la miniatura de la mano. El orden delante o detrás afecta solo al par mano y objeto. Los ajustes se confirman con Aplicar movimiento y Guardar personaje.

El cálculo angular de los brazos conserva las longitudes y se superpone a la marcha o a la postura quieta. Los objetos permanecen sujetos mientras dure el gesto. Las capas adicionales usan el mismo índice de piezas y la protección contra reemplazo. PYRORIG/7 añade gestos y mantiene la lectura anterior. No incluye eventos de soltar, transferencia de mano ni sincronización con diálogos.

## L05 · Expresión y voz

En Editar rostro asigna ojos abiertos, cerrados y miradas, cejas y bocas por emoción, MBP y vocales. Las variantes comparten el anclaje de su grupo. En Expresión y voz se reproducen con la vista base o con el cuerpo y una cabeza limpia, calibrada en el mismo espacio. Se conserva la máscara de la mandíbula y la zona fija de la trufa. Si falta una variante se usa la capa neutra cuando está disponible.

Cada vista admite una toma local de hasta 12 MB y 90 segundos. Web Audio aporta el reloj y la energía en ventanas de 40 ms. El texto opcional reparte visemas entre ventanas activas. Es una aproximación, sin reconocimiento de voz ni alineación fonética forzada. El audio se guarda al aplicar y guardar el personaje. PYRORIG/8 incluye los bytes de voz con SHA-256 por vista. La importación sigue leyendo versiones anteriores.

## L06 · Escenarios y cámara

Piezas → Escenarios y cámara. Cada obra contiene hasta 40 escenarios y cada escenario hasta 24 capas. Las imágenes y vistas apuntan a la biblioteca por clave. Para retirar una imagen o una vista en uso, quita antes su capa y guarda los escenarios. Guardar comprueba la revisión de la obra y sus referencias en una transacción. Cerrar descarta los cambios sin guardar. El formato PYRORIG/9 incluye los escenarios y las voces.

El centro de la composición es el origen. Los desplazamientos son fracciones del ancho y alto del cuadro. Las imágenes de fondo cubren el encuadre inicial y las demás entran con margen. Ajusta la escala del fondo si la cámara descubre bordes. Las capas se dibujan por plano y después por orden de inserción. La cámara interpola posición y zoom suavemente entre Inicio y Fin. El paralaje aplica factores de 0,08 a 1,35. Los personajes articulados avanzan en el espacio del escenario. Las vistas sin montaje corporal usan la referencia. La previsualización de escena es silenciosa, con mirada y expresión en reposo. Expresión y voz sigue disponible para ensayar el diálogo. Foto PNG exporta el cuadro actual sin controles.
