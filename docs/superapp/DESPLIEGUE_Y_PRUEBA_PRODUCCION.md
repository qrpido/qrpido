# GEOKATU · Shell Dual `GEO | KATU` · Despliegue Unico y Prueba en Produccion (SA-04)

## Arquitectura definitiva
- **`/` (`public/index.html`)**: Shell Dual `GEO | KATU` (arranca en **KATU**: EDT + Agente WhatsApp CMV + POS + WMS + Catalogo + Tablas/Analytics + Billetera Prepago).
- **`/geo` (`public/geo.html`)**: Mapa vectorial offline (`colombia.pmtiles`, `motor-mapa.js`) accesible para clientes verificados KYC/comercio y SuperAdmin.
- **`/edt` (`public/edt.html`)**: Preservado 100 % compatible para agentes DOT/Astra y enlaces historicos.
- **Un solo Service Worker raiz (`/sw.js` v24)**: precachea `KATU`, `GEO`, `WhatsApp CMV` y sub-ventanas desde la primera visita a `www.geokatu.com`.
- **Modelo comercial**: `$180.000 COP` instalacion + garantia operativa de `3 meses` (devolucion `60 dias calendario`) + recargas prepago de `$50.000 COP` en tokens + **hibernacion automatica a los 30 dias sin actividad** con saldo 100 % protegido.

## 1. Despliegue unico a `geo-katu` (cuando decidas publicar)

```sh
cd ~/qrpido && \
git status -sb && \
firebase use geo-katu && \
firebase deploy --only firestore:rules,hosting,functions:whatsapp
```

## 2. Activacion unica de politicas TTL (Google Cloud Shell en Chrome)

Abre `https://shell.cloud.google.com`, selecciona `geo-katu` y ejecuta:

```sh
for group in wa11_text wa11_chats wa11_receipts wa_eventos_dedupe wa_telemetria_uso wa11_signup; do
  field=expiresAt
  [ "$group" = "wa11_signup" ] && field=vence
  gcloud firestore fields ttls update "$field" \
    --collection-group="$group" \
    --database='(default)' \
    --enable-ttl \
    --project="geo-katu" \
    --async
done
gcloud firestore fields ttls list --project="geo-katu" --database='(default)'
```

## 3. Verificacion real en movil (Xiaomi Redmi Note 13)

1. Abre `https://www.geokatu.com/` (verifica el selector superior **`GEO | KATU`** arrancando en **KATU**).
2. Toca **GEO**: con cuenta verificada/SuperAdmin abre `/geo` embebido; sin verificacion muestra la puerta KYC limpia.
3. En **KATU -> panel lateral**, cambia el perfil a **Clinica / Servicios**, abre **Agente WhatsApp CMV** y carga `cmv_clinica_dental_sonrisa_pinares.json`.
4. Abre **Tablas y Analytics**: verifica las tarjetas **Billetera KATU y Garantia** y **Pulso Agente WhatsApp CMV**, mas el respaldo automatico en nube al iniciar sesion (con `X-Firebase-AppCheck`).
5. Activa **Modo avion**, recarga `https://www.geokatu.com/` y valida que **Abrir Demo Agente WhatsApp**, tarjetas Tinder, Demostrador Guiado y Tablas corran a 0 ms sin red y que el boton Atras de Android navegue dentro del cascaron.
