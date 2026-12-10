# Preflight local de dependencias de Firebase Functions

Desde la raíz del checkout revisado `qrpido/qrpido`, rama `rescate-mapas`, con Node 22 y npm disponibles:

```sh
node tools/infra/preflight-functions.mjs --project geo-katu --codebase edt
node tools/infra/preflight-functions.mjs --project geo-katu --codebase edt --install
node --test tools/infra/preflight-functions.test.mjs
```

Sin `--install` solo inspecciona: no escribe ni usa red. Con `--install`, `npm ci` usa el lock y comprueba motores, deshabilita scripts de instalación y prescinde de la configuración y credenciales npm heredadas. Puede descargar del registro público npm. Prepara todos los codebases elegidos antes de sustituir sus `node_modules` y los demás no reciben cambios. Solo para mantenimiento local autorizado de dos codebases, repite explícitamente `--codebase default`; eso no autoriza un despliegue múltiple. No instala Firebase CLI ni usa cuentas Google.

En un entorno sin red se puede añadir `--offline-cache /ruta/absoluta/a/cache-npm` junto con `--install`: solo usa una copia del contenido cacheado local, exige el mismo lock e integridad y no modifica la caché original. Si falta algún paquete, detiene la preparación.

Se limita a codebases autónomos con Node major exacto y lock npm v3, URLs HTTPS del registro público, integridad SHA-512 y sin workspaces, symlinks de origen o overrides de configuración local. No convertir dependencias privadas, paquetes con scripts imprescindibles o locks incompatibles en una instalación válida: revisar y corregir en un cambio independiente. `--ignore-scripts` no garantiza que el código descargado sea seguro para ejecutar ni prueba imports en runtime. Un corte de proceso puede dejar una carpeta temporal dentro del codebase; conservar cualquier `previous` hasta verificar y recuperar el directorio anterior. No ejecutar en paralelo con otro instalador ni sobre archivos no confiables.

La prueba de catálogo 1.2 cubre solo dependencias. El deploy separado exige el proyecto explícito, el selector exacto, inventario, permisos, secreto y aprobación correspondiente. Este preflight no valida IAM/Drive/secreto ni despliega.
