# GK-70 · Guía operativa Android + Google Drive OAuth (`edt-vivo`)

## 1. Decisión de empaquetado
- **Ruta rápida (Play Store v1): TWA (Trusted Web Activity)** sobre `https://www.geokatu.com/edt` usando `/edt/v-edt-vivo-1/manifest-edt.json` y `/.well-known/assetlinks.json`. Reutiliza el flujo OAuth web de `GK-61` sin abrir WebView.
- **Ruta nativa/híbrida (SQLite cifrado + futuro Bluetooth/Nearby):** módulo Android con Firebase Auth + App Check (Play Integrity) + Google Play Services `AuthorizationClient` (`drive.file` + `requestOfflineAccess(webClientId)`).
- **Regla estricta:** prohibido abrir Google OAuth en un `WebView` incrustado (`esWebViewIncrustado()` lo bloquea en cliente).

## 2. Variantes `applicationId`, Firebase y huellas
- `debug`: `com.geokatu.edt.debug` (entorno de ensayo).
- `release`: `com.geokatu.edt` (canal interno / producción Play Store).
- Registrar ambas apps Android en el proyecto Firebase `geo-katu`, descargar `google-services.json` en `app/` y separar build types en Gradle.
- Obtener huellas con `./gradlew signingReport` y en **Play Console -> Integridad de la app -> Firma de apps de Play**:
  - Registrar un cliente **OAuth Android** en Google Cloud por cada pareja `(packageName, SHA-1)` faltante: `debug`, firma local (si se distribuye) y **certificado de firma de Play App Signing** (distinguirlo de la clave de subida).
  - Registrar el **SHA-256** de firma en **Firebase App Check -> Play Integrity**.

## 3. Variables de entorno en `functions-edt` (`edtCuentaSync`)
- `EDT_DRIVE61_ON=true` (puerta maestra Drive OAuth).
- `EDT_DRIVE70_ANDROID_ON=true` (habilita canje Android en `cuenta61` y `syncDrive61`).
- `EDT_ANDROID_APP_IDS=<appIdDebug>,<appIdProd>` (IDs de app Android emitidos por Firebase `geo-katu` para validar `claim.appId` de App Check).
- Reutilizar los secretos existentes en Secret Manager (`EDT_DRIVE61_MASTER`, `EDT_DRIVE61_CLIENT_SECRET`) y el `EDT_DRIVE61_CLIENT_ID` del cliente web del servidor.

## 4. Flujo Android nativo (`AuthorizationClient` -> `/edt-api/cuenta/sync`)
1. Autenticar usuario en Firebase Auth (correo verificado) y obtener token de App Check (Play Integrity).
2. Llamar `POST /edt-api/cuenta/sync` con `Authorization: Bearer <idToken>`, `X-Firebase-AppCheck: <appCheckToken>`, **sin cabecera `Origin`**, cuerpo `{ "action": "drive61", "op": "estado" }` para recibir el `clientId` público del servidor.
3. Invocar `AuthorizationRequest.builder().setRequestedScopes(listOf(Scope("https://www.googleapis.com/auth/drive.file"))).requestOfflineAccess(webClientId).build()` vía `Identity.getAuthorizationClient(activity).authorize(req)`.
4. Enviar `serverAuthCode` una sola vez a `/edt-api/cuenta/sync` con `{ "action": "drive61", "op": "conectar", "code": serverAuthCode }`.
5. Para sincronizar o conciliar un tablero, usar `action: "drive62"` (`estado_tablero`, `activar_escritor`, `escribir_tablero`, `leer_y_conciliar`). En modo `local` el servidor rechaza red con `409 RED_PROHIBIDA`.

## 5. Plantilla Digital Asset Links (`public/.well-known/assetlinks.json`, solo si se usa TWA)
```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.geokatu.edt",
      "sha256_cert_fingerprints": ["REEMPLAZAR_CON_SHA256_PLAY_APP_SIGNING"]
    }
  }
]
```

## 6. Seguridad y verificación previa a Play Console
- Cero secretos, `client_secret`, llaves privadas ni `refresh_token` en el APK, Git o logs.
- Probar con 2 cuentas y 2 tableros nuevos: aislamiento, carpeta privada, escritura/lectura, conflicto humano, cancelación, revocación y modo local sin red.
- Completar Política de Privacidad y Declaración de Seguridad de Datos (uso limitado de `drive.file` exclusivamente para archivos creados/seleccionados por EDT).