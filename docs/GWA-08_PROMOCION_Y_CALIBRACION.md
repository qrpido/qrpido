# GEOKATU · Guía de Promoción, IAM y Calibración Final (GWA-08)

## 1. Checklist de IAM y Secret Manager (verificación humana en GCP)
Antes de ejecutar cualquier despliegue en producción:
1. **Cuenta de Servicio operativa**: confirmar que no posee `roles/owner`, `roles/editor` amplio ni permisos de facturación (`roles/billing.*`).
2. **Roles mínimos recomendados** para la cuenta de ejecución de `functions-whatsapp`:
   - `roles/datastore.user` (lectura/escritura controlada en Firestore)
   - `roles/secretmanager.secretAccessor` (solo sobre los 4 secretos nominales)
   - `roles/logging.logWriter`
3. **Secretos nominales en Google Cloud Secret Manager** (nunca en código, repo ni cliente):
   - `WA_META_APP_SECRET`
   - `WA_META_VERIFY_TOKEN`
   - `WA_META_ACCESS_TOKEN`
   - `GEMINI_API_KEY`

## 2. Comandos de despliegue dirigido (NO ejecutados automáticamente)
Previo a desplegar: reservar el siguiente `CHG` en `BITACORA_GEOKATU`, fusionar el bloque aditivo `firestore.wa.rules` dentro de `firestore.rules`, agregar el codebase `whatsapp` en `firebase.json` y subir los archivos nuevos a `rescate-mapas`.

```bash
# 1. Cargar secretos en Secret Manager (ejecución humana)
firebase functions:secrets:set WA_META_APP_SECRET
firebase functions:secrets:set WA_META_VERIFY_TOKEN
firebase functions:secrets:set WA_META_ACCESS_TOKEN
firebase functions:secrets:set GEMINI_API_KEY

# 2. Despliegue dirigido de reglas e índices Firestore
firebase deploy --only firestore:rules
firebase deploy --only firestore:indexes

# 3. Despliegue dirigido del codebase aislado de WhatsApp (sin tocar default ni edt)
firebase deploy --only functions:whatsapp

# 4. Hosting (solo al publicar public/geokatu-whatsapp-cmv.html y public/wa-cmv/)
firebase deploy --only hosting
```

## 3. Plan de Rollback inmediato
- **Pausa sin redespliegue**: establecer `bot_pausado_global: true` o `activo: false` en `wa_tenants/{tenantId}` (detiene el procesamiento al instante).
- **Reversión de Cloud Function**: `firebase functions:delete waWebhook --region us-central1` o revertir el commit del `CHG` reservado y reejecutar `firebase deploy --only functions:whatsapp`.
- **Reversión de reglas Firestore**: restaurar la versión previa de `firestore.rules` desde Git y ejecutar `firebase deploy --only firestore:rules`.

## 4. Calibración comercial final
Usar `config/wa_tenants.limites.calibracion.template.json` con la base medida en `GWA-07` (`411` tokens promedio por turno IA; `~2,466` tokens estimados por conversación de 6 turnos) para fijar los límites definitivos por comercio en `wa_tenants.limites` sin modificar ni redesplegar código.
