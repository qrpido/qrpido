# GEOKATU · Lista Definitiva de Archivos a Eliminar del Servidor

> **Regla de oro:** Todo queda respaldado permanentemente en el historial de GitHub (`qrpido/qrpido`). Eliminar basura de `public/` reduce el tamano de despliegue en Firebase Hosting, quita superficies obsoletas y evita que un cliente caiga en pantallas viejas.

## Grupo A · Reemplazados hoy por `SA-05` (seguros para borrar tras probar `Configuracion` y `/wms.html`)
- `public/oficina.html` (`63.4 KB`)
- `public/oficina.js` (`276.1 KB`)
- `public/gestion-negocio.html` (`27.6 KB`)
- `public/stock.html` (`104.7 KB`)
- `public/stock.css` (`33.3 KB`)
- `public/inventario.html` (`34.5 KB`)
- `public/inventario.js` (`79.1 KB`)
- `public/inventario.css` (`26.2 KB`)
- `public/mapatienda.html` (`108.5 KB`)
- `public/mapatienda.css` (`30.6 KB`)
- **Ahorro Grupo A:** ~`784 KB` de codigo legacy con `<select>`, `alert/confirm` y menus duplicados.

## Grupo B · Legados de la epoca QRpido / modulos satelite fuera de `GEO | KATU`
*(Ninguno esta referenciado en `firebase.json` ni en los 241 tests de `scripts/edt/*.test.mjs`)*
- `public/qrpido.html` (`20.8 KB`)
- `public/posven.html` (`104.9 KB`) y `public/posven.js` (`117.5 KB`)
- `public/facturaven.html` (`20.5 KB`) y `public/factura.html` (`27.2 KB`)
- `public/tento.html` (`10.8 KB`)
- `public/inyector.html` (`6.0 KB`)
- `public/pulso.html` (`34.4 KB`)
- `public/acceso.html` (`6.7 KB`)
- `public/planeador.html` (`57.6 KB`)
- `public/flota-operativa.html` (`17.9 KB`) y `public/transporte.html` (`43.4 KB`)
- `public/boveda-conductor.html` (`5.3 KB`) y `public/boveda-usuario.html` (`14.4 KB`)
- `public/inmobiliaria.html` (`32.0 KB`) y `public/inmueble.html` (`102.9 KB`)
- `public/moderacion.html` (`24.2 KB`)
- `public/terminal.html` (`52.9 KB`) y `public/terminal-shell.js` (`64.3 KB`)
- `public/edt-studio/index.html` (`13.2 KB`)
- **Ahorro Grupo B:** ~`777 KB`.

## Grupo C · Legados PIRO antiguos (~`2.5 MB` — NO tocar `public/pyrorig.html` ni `public/pyrorig/*`)
- `public/piro-fabrica.html` (`837 KB`)
- `public/piro-editor.html` (`365 KB`)
- `public/piro-compositor.js` (`368 KB`)
- `public/piro-contenido.html` (`301 KB`)
- `public/piro-estudio-png.html` (`151 KB`)
- `public/piro-edt.html` (`93 KB`)
- `public/piro-certificador-v3.js` (`91 KB`)
- `public/piro-manos-expresivas-v1.4.2.js` (`76 KB`)
- `public/piro-lab/` (carpeta completa)
- **Resguardo especial:** `public/piro-shell.html` (`127 KB`) aparece como cadena de ruta en los tests `gk33`–`gk42` (usa DOM simulado; confirmar en 1 comando antes de borrar).

## Protegidos (NO eliminar)
`public/index.html`, `public/geo.html`, `public/edt.html`, `public/edt/*`, `public/katu/*`, `public/wms.html`, `public/geokatu-whatsapp-cmv.html`, `public/geokatu-whatsapp-admin.html`, `public/wa-cmv/*`, `public/pos.html`, `public/pos.js`, `public/estilos-pos.css`, `public/negocio.html`, `public/negocio.css`, `public/oficinaempleado.html`, `public/agenda.html`, `public/kyc.html`, `public/pasarelas.html`, `public/topografia.html`, `public/topografia.js`, `public/tramites.html`, `public/pyrorig.html`, `public/pyrorig/*`, `public/terminos.html`, `public/offline.html`, `public/sw.js`, `public/firebase-config.js`, `public/motor-mapa.js`, `public/maplibre-gl.*`, `public/pmtiles.js`, `public/estilo-fresco.json`, `public/html5-qrcode.min.js`, `public/qrcode.min.js`.

## Comando seguro para ejecutar el borrado del Grupo A + Grupo B cuando des luz verde
```sh
cd ~/qrpido && git rm \
  public/oficina.html public/oficina.js public/gestion-negocio.html \
  public/stock.html public/stock.css public/inventario.html public/inventario.js public/inventario.css \
  public/mapatienda.html public/mapatienda.css \
  public/qrpido.html public/posven.html public/posven.js public/facturaven.html public/factura.html \
  public/tento.html public/inyector.html public/pulso.html public/acceso.html public/planeador.html \
  public/flota-operativa.html public/transporte.html public/boveda-conductor.html public/boveda-usuario.html \
  public/inmobiliaria.html public/inmueble.html public/moderacion.html public/terminal.html public/terminal-shell.js \
  public/edt-studio/index.html
```
*(Despues de ejecutar `git rm`, limpia las entradas viejas de `urlsToCache` en `public/sw.js` y corre `node --test scripts/edt/*.test.mjs` antes de hacer commit).*
