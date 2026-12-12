# GEOKATU EDT · Entrega de código AU3
Fecha: 12 de diciembre de 2026. Base: `8dc49be2f6e08a4df13ff6d8f8d3cf41bf741316`, rama `rescate-mapas`. Candidato: `ace7230cd27578f8`.

**Alcance:** código y pruebas en GitHub; no es una publicación en producción. No se cambian el portal activo, sus rutas, credenciales, permisos, workflows ni facturación. DUO y GEOKATU Core permanecen en pausa.

## Qué contiene
- **AU3-104/204/305:** riel horizontal de tickets y panel único con Objetivo, Elementos y Bitácora. Conserva selección, cara y posición al volver. El progreso por aprobaciones se presenta separado de la actividad. Las pruebas de interfaz cubrieron 360, 390 y 412 px en temas claro y oscuro con teclado simulado.
- **AU3-105/106:** Cuenta filtra evidencia, elementos, bitácora y acuses al proyecto autorizado. Distingue una entrega recibida de una aprobada o no confirmada. No proyecta identificadores internos de usuarios. «Comprobar entrega» recupera un acuse ya persistido tras volver a abrir el navegador, sin reenviar el resultado. Si no existe acuse, no repite la operación.
- **AU3-202/203:** una transacción reserva ticket y recursos declarados por el servidor; un choque confirmado permite tomar otro ticket asignado. Solo el titular del acceso vigente puede reclamar o liberar su propia reserva. Se mantienen los recibos y la versión de la skill anterior. Una pérdida de respuesta no se interpreta como éxito.
- **AU3-304:** parche aislado de preórdenes, no aplicado a WhatsApp. Mantiene «pendiente» hasta recibir acuse correlacionado, hace visible el rechazo y no duplica el intento local. Falta conectar el transporte comercial real del acuse.

## Evidencia y reproducción
- `public/edt/v-ace7230cd27578f8/`: activos con versión nueva. La portada candidata y su manifiesto se conservan en [la carpeta de esta entrega](./candidato-ace7230cd27578f8/); `live:false`.
- `node --test scripts/edt/au3/cola-operativa.test.mjs scripts/edt/au3/datos-riel.test.mjs`: cuatro casos de cola y dos de lectura/acceso. 
- `python scripts/edt/au3/probar-riel.py` y las otras pruebas Python de esa carpeta usan Playwright/Chromium con un fixture local. Si Chromium no está gestionado por Playwright, pasar la ruta a `EDT_CHROMIUM`.
- Con Firebase Admin instalado en `functions-edt` y emulador Firestore local en 19085, `FIRESTORE_EMULATOR_HOST=127.0.0.1:19085 node scripts/edt/au3/reservas-firestore.mjs` verifica choque, salto a otro ticket, liberación, revocación y recibo único recuperable. No acredita Firebase Auth ni App Check reales.
- Para el contrato de AU3-304, aplicar el parche a una copia aislada del archivo base y pasar su ruta con `EDT_AU3_WA_APP` a `node --test scripts/edt/au3/preorden-contract.test.cjs`. No aplicar el parche al módulo comercial activo.
- La misión original se conserva con sus 24 tickets; no se reimportó ni se marcaron aceptaciones adicionales. La evidencia histórica está en E34 y en las notas de AU3.

## Qué falta para publicar
Las tres funciones iniciales ya fueron creadas en Firebase desde Acode. En la comprobación de hoy, la web oficial aún devolvía 404 en las tres rutas de Cuenta y Agente; una llamada directa anónima devolvía 403 de Google antes de la validación de sesión. Esos códigos no prueban permisos efectivos de una cuenta autorizada. Falta confirmar el acceso existente, ejecutar AU3-107 con dos cuentas y un agente real, y luego completar el corte acotado AU3-108 y la verificación `/edt` de AU3-109. No se declara el piloto real superado.
