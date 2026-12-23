# GEOKATU Super App · Despliegue Unico y Protocolo de Prueba en Produccion (SA-03)

## 1. Despliegue unico a `geo-katu` (ejecutar solo cuando decidas publicar)

```sh
cd ~/qrpido && \
git status -sb && \
firebase use geo-katu && \
firebase deploy --only firestore:rules,hosting,functions:whatsapp
```

> Si tambien cambiaste funciones de EDT en otro corte, incluye `functions:edt`. Este comando NO toca `pyrorig_proyectos` ni rompe POS/WMS.

## 2. Activacion unica de politicas TTL (obligatorio antes del primer cliente pago)

`./docs/gwa11/ttl.sh` necesita `gcloud`. Como trabajas desde celular (Alpine sin `gcloud`), abre **Google Cloud Shell** en Chrome (`https://shell.cloud.google.com`), selecciona el proyecto `geo-katu` y ejecuta:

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

## 3. Ruta de activacion asistida (enero-febrero, pre-Meta Tech Provider)

Mientras sale tu Matricula Mercantil en Camara de Comercio de Pereira y la verificacion de Meta Embedded Signup v4:

1. El comercio crea su cuenta en `www.geokatu.com/edt` (o `/geokatu-whatsapp-cmv.html`) y carga su JSON prefabricado (`geokatu_wa_perfil_v2_3`) en **Cargar respaldo**.
2. Desliza las tarjetas Tinder para aprobar sus respuestas y solicita activacion (`estado_activacion = pendiente_activacion`).
3. En `www.geokatu.com/geokatu-whatsapp-admin.html` (SuperAdmin):
   - Filtra **Pendientes**, abre **Gestionar cliente**.
   - Define explícitamente `limites.conversaciones_24h_mes` segun el plan de `$47.000 COP/mes` (ej. `500` conversaciones/mes) para que el corte suave al 100 % y la alerta del 80 % operen desde el dia 1.
   - Vincula el `phone_number_id` temporal o WABA del cliente y guarda sobre el mismo `uid`.
4. Cuando Embedded Signup v4 quede aprobado en febrero, la migracion reutiliza exactamente el mismo `uid`, los mismos playbooks y el historial de logros de `wa11_stats/{uid}_{YYYY-MM}` sin perder datos.

## 4. Primera prueba real en celular: Clinica Dental Sonrisa Pinares

1. **Con internet (primera carga para poblar cache SW):**
   - Abre `https://www.geokatu.com/edt`, inicia sesion y abre el panel lateral (icono cuadricula).
   - Cambia el perfil del proyecto a **Clinica / Servicios** y verifica que aparezcan *Memoria y Tickets*, *Tablas y Analytics*, *Agente WhatsApp CMV*, *Agenda y Citas*, *Empleados y Oficina* y *Mapa GEOKATU*.
   - Verifica en la parte inferior del panel lateral: `En linea · Cache Offline lista`.
   - Abre **Agente WhatsApp CMV**, verifica la barra compacta (`?embed=1`) sin doble cabecera invasiva.
   - Ve a **Cargar respaldo** y selecciona `cmv_clinica_dental_sonrisa_pinares.json` (22 playbooks).
   - Prueba deslizar 3 tarjetas en **Auditar (Tinder)** y pulsa **Ver demostracion en vivo**.
2. **En modo avion real (prueba de calle en local sin senal):**
   - Activa **Modo avion** en el Xiaomi Redmi Note 13.
   - Recarga `/edt`, entra en modo local, abre el panel lateral -> **Abrir Demo Agente WhatsApp** y corre el **Demostrador Guiado** + **Tarjetas Tinder** + edita una fila en **Tablas y Analytics** (verifica la grafica SVG y el estado `Offline · pendiente sync`).
   - Prueba el boton **Atras** de Android: debe cerrar el drawer o volver a EDT sin sacarte de la app.
3. **Al recuperar internet:**
   - Desactiva Modo avion y verifica que **Tablas y Analytics** pase automaticamente a `Respaldado en nube` y que la tarjeta **Pulso Agente WhatsApp CMV** muestre cuota y logros 0 PII.
