# EDT R11 · Reserva para una etapa posterior de Hosting

Estos archivos son **inertes**. No están bajo el directorio Hosting `public`
y este commit no los enruta ni los publica. Incorporar el código a GitHub no
activa Functions, permisos, secret, Drive ni un vínculo de Dot.

- `overlay-web/public/edt/` conserva los diez archivos candidatos exactos.
  Aplicarlos a las rutas relativas de Hosting solo después de verificar que
  las seis Functions estén desplegadas en **geo-katu** y de autorizar por
  separado la publicación web. Todavía no copiar a `public/`: actualizar
  migración compartida antes de tener su ruta autenticada interrumpiría el
  alta de nuevas raíces.
- `rewrites-propuestos.json` son los seis rewrites ya revisados, no la
  configuración efectiva. Añadirlos solo durante la etapa posterior,
  conservando `cleanUrls`, `trailingSlash` y rutas anteriores. No poner
  `pinTag`, ni publicar Hosting a la vez que Functions.
- `laboratorio/R11-06-bitacora-solo-lab.diff` parte de la terminal local
  de laboratorio, no del `public/edt.html` actual. No aplicarlo a producción
  ni reemplazar ese HTML entero. Adaptar y verificar un parche quirúrgico
  separado antes de promover.
- El servidor autorizado usa las reglas de cliente preexistentes y
  comprobaciones de propietario. Los recibos y el vínculo Drive no requieren
  permisos nuevos para el navegador: no concederles lecturas ni listados.
  No desplegar reglas de prueba.
- El handoff copia texto fijo que la persona puede revisar y pegar
  manualmente. No enlaza Dot, no envía contenido ni pasa datos del proyecto.

Una primera publicación de Functions es una acción manual independiente.
Requiere revisar inventario/IAM, acceso por archivo, revocación y HMAC
administrado. Se mantiene el workflow existente, exclusivamente de Hosting.
