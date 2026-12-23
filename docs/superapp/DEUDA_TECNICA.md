# GEOKATU · Inventario de Deuda Tecnica (Auditoria real de `public/` · 10.79 MB)

Generado a partir del escaneo completo de `public/` (176.620 lineas totales). Este documento ordena los monolitos que deben desmantelarse por olas sin frenar la salida comercial de `GEO | KATU`.

## Resuelto en SA-05 (desmantelado desde cero)
1. **Oficina y Gestion fragmentadas (`373 KB` eliminables):** `public/oficina.html` (63 KB), `public/oficina.js` (276 KB, 5.913 lineas) y `public/gestion-negocio.html` (27 KB) reemplazados por el modulo nativo **`public/katu/katu-config.mjs`** dentro de KATU (sin iframes, sin `<select>`, sin CDN de Wompi).
2. **WMS partido en 3 pantallas legacy (`425 KB` eliminables):** `public/stock.html` (104 KB) + `stock.css` (33 KB) + `inventario.html` (34 KB) + `inventario.js` (79 KB) + `inventario.css` (26 KB) + `mapatienda.html` (108 KB) + `mapatienda.css` (30 KB) reemplazados por **`public/wms.html` + `public/katu/katu-wms*.{mjs,css}`** (~22 KB totales, 0 `alert/confirm`, 0 `<select>`, Kardex inmutable y bus vivo).
3. **Identidad y comunicacion inter-modulos:** unificados en **`public/katu/katu-bus.mjs`**, **`public/katu/katu-embed.js`** y portada limpia **`public/index.html`** (`GEO | KATU`).

## Backlog priorizado (Olas post-lanzamiento)
| Prioridad | Archivo(s) | Peso real | Problema tecnico | Accion planificada |
|---|---|---|---|---|
| **P1** | `public/core-db.js` | `335 KB` (6.337 l.) | Monolito acoplado a vistas legacy (`oficina`, `stock`, `inventario`, `pos`, `negocio`). | Retirar dependencias conforme POS y Catalogo migren a `public/katu/*` + Firestore REST/SDK modular. |
| **P1** | `public/pos.html` + `public/pos.js` | `245 KB` | Caja POS funcional pero pesada y sin modo `?embed=1` nativo del bus KATU. | Conectar `katu-embed.js` + `katu-bus.mjs` para recibir stock del nuevo WMS en tiempo real y luego dividir `pos.js`. |
| **P1** | `public/negocio.html` + `negocio.css` | `204 KB` | Catalogo virtual con carrito online/offline funcional, pero monolitico. | Conectar `katu-bus.mjs` (reflejar branding y precios del WMS) y separar JS/CSS en `public/katu/katu-catalogo.mjs`. |
| **P2** | `public/geo.html` + `public/motor-mapa.js` | `293 KB` | Mapa vectorial operativo en `/geo`, pero HTML de 1.559 lineas con `<script>` inline. | Extraer scripts inline de `geo.html` a `public/geo/geo-shell.mjs` y aplicar CSP estricta. |
| **P2** | `functions/index.js` | `>2.300 l.` | Mezcla Notario SUI, almacenes, logistica y webhooks Bold/Wompi en un solo archivo. | Dividir en `functions/src/{sui,pagos,billetera,almacenes}` sin tocar `functions-whatsapp/`. |
| **P3** | `public/edt/v-edt-vivo-1/app.mjs` | `218 KB` (3.992 l.) | Nucleo estable con 241 tests verdes. | Congelado por seguridad; refactor modular solo cuando termine el despliegue comercial. |
| **P3** | `public/onboarding-core.js` + `onboarding-geokatu.html` | `337 KB` | Flujo de alta antiguo redundante con la venta directa puerta a puerta (JSON 1-clic). | Evaluar reemplazo total por flujo de activacion en KATU tras los primeros 10 comercios. |
