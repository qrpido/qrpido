# KATU Responde · GWA-11 · Entrega 1

Paquete de integración para qrpido/qrpido, rama edt-vivo. Preparado el 22 de diciembre de 2026. Se probó localmente con datos ficticios. El ZIP no contiene credenciales. Nada está desplegado por esta entrega.

## 1. Instalar sin afectar el resto de GEOKATU

**No despliegues Hosting desde el ZIP aislado.** Contiene los archivos de WhatsApp y los dos archivos compartidos de configuración. Hosting publica el directorio public completo y podría retirar otros módulos si faltaran. Conserva tu checkout completo de GEOKATU.

1. Descomprime en una carpeta aparte. Usa la rama edt-vivo completa en una rama de trabajo. La base verificada fue f03735bf361fea8618f062e0eff069fc4d785a04. Los archivos del servidor coincidían con rescate-mapas 9783bd50c877dc843d3aaecc03ccf796375f36d0.
2. Si tienes Node, desde el paquete ejecuta `node docs/gwa11/comprobar.mjs /ruta/al/repositorio`. El verificador solo lee. Si hay diferencias, conserva los cambios posteriores y combina los bloques afectados antes de copiar. El manifiesto incluye hashes SHA-256 de base y resultado.
3. Copia las carpetas sobre el checkout, fusionando su contenido. Nunca borres public ni sustituyas directorios completos. Si trabajas con Acode o GitHub móvil, conserva exactamente estas rutas. En firebase.json solo se agrega el rewrite /api/wa/v11/**. En firestore.rules se añade el índice privado del titular y se restringen los campos de activación del bloque wa_tenants. Conserva los demás bloques del repositorio. Revisa el diff.
4. Instala dependencias en functions-whatsapp con Node 22. Para el emulador usa Java 21 y Firebase CLI. Haz la primera prueba en un proyecto de ensayo, con Google Auth, Firestore predeterminado, Hosting y facturación para Functions Gen 2. El emulador usa un proyecto demo sin credenciales reales.

```sh
cd functions-whatsapp
npm ci
npm run check
cd ..
firebase emulators:exec --only firestore --project demo-katu 'cd functions-whatsapp && GCLOUD_PROJECT=demo-katu npm run test:all'
```

El test de reglas necesita el emulador. No ejecutes la suite completa con datos de clientes. El proyecto real requiere un titular con el documento Usuarios_Admin/{uid} y rol superadmin. Usa el UID de Firebase, no el correo.

## 2. Preparar el servidor una vez

Conserva WA_VAULT_KEY si ya existe. Cambiarla sin migración interrumpe la lectura de claves y mensajes temporales. Solo para un proyecto nuevo sin clave, crea un secreto aleatorio robusto con `firebase functions:secrets:set WA_VAULT_KEY --project TU_PROYECTO` usando la entrada interactiva. Nunca lo subas al repositorio.

El paquete requiere seis funciones del codebase whatsapp en us-central1. Se mantienen waWebhook, waCredencialesApi, waPlaybookGenerarApi y waSimuladorApi. Se agregan waPortalApi y waAtender. Esta última escucha documentos de Firestore mediante Eventarc. Comprueba permisos de Eventarc y que la base sea la predeterminada. Revisa que no haya otras funciones no incluidas en ese mismo codebase antes de aceptar cambios.

Desde el checkout completo, sustituyendo TU_PROYECTO por el proyecto de ensayo, usa lo siguiente.

```sh
firebase deploy --only firestore:rules --project TU_PROYECTO
firebase deploy --only functions:whatsapp --project TU_PROYECTO
firebase deploy --only hosting --project TU_PROYECTO
```

Antes de tráfico real activa las caducidades. En Cloud Shell, revisa el alcance del script y ejecútalo con `sh docs/gwa11/ttl.sh TU_PROYECTO`. Las políticas afectan a todos los documentos del grupo que tengan el campo de vencimiento, incluidos los existentes. Verifica que no haya otra política incompatible y que las nuevas figuren activas. También puedes configurar los mismos grupos y campos en la consola de Firestore. Si omites este paso, los textos dejarán de mostrarse después de 24 h pero el cifrado podría permanecer en la base indefinidamente.

## 3. Configuración de Meta para Zamyr

1. Registra una app empresarial para prestar servicio a terceros. Completa los requisitos de Tech Provider, verificación comercial y revisión de permisos que muestre Meta. Configura privacidad, eliminación de datos, dominios permitidos, HTTPS y Facebook Login for Business con el dominio que realmente abrirán los comercios. Habilita los permisos necesarios para administrar las cuentas WhatsApp Business y enviar mensajes, entre ellos whatsapp_business_management y whatsapp_business_messaging según el producto. Revisa si la configuración exige business_management. Una app en desarrollo se limita a cuentas y activos de prueba admitidos.
2. Crea la configuración **Embedded Signup v4** con WhatsApp seleccionado. Guarda el App ID y el Configuration ID. No confundas estos valores con WABA ID ni Phone Number ID.
3. En /geokatu-whatsapp-admin abre **Global → Conexión oficial de Meta**. Introduce ambos identificadores, el App Secret y un token privado de verificación de webhook elegido por ti, de al menos 16 caracteres. El secreto y el token se cifran en la bóveda de plataforma. Guardar estos datos no constituye una prueba ante Meta. Mantén coexistencia desactivada hasta comprobarla con una cuenta apta.
4. En Meta pega como callback la URL HTTPS directa de waWebhook que devolvió el despliegue. Usa la URL global sin comercioId ni el menú técnico heredado. Introduce el mismo token de verificación. Suscribe messages para entradas y estados. Para coexistencia configura también smb_message_echoes y los demás campos que exija Meta para tu flujo. El paquete no importa historial previo ni sincroniza contactos. Revisa los requisitos de coexistencia antes de ofrecerla.
5. En cada cuenta comprueba el método de pago o línea de crédito que corresponda en Meta. El subsidio de IA es independiente de los cargos del canal. Este paquete no configura cobro consolidado de Meta ni envía plantillas de marketing.
6. Conserva la versión Graph v25.0 probada en el contrato local y comprueba su admisión en tu app. Para cambiarla se centralizó en functions-whatsapp/src/v11/graph.js.

## 4. Lo que hace el dueño

En /geokatu-whatsapp-cmv entra con Google, completa el perfil y revisa sus respuestas. En **WhatsApp → Conectar con Meta** abre la ventana de Meta, elige su negocio, concede permisos y verifica la línea con el mecanismo que Meta le muestre. Puede ser código, QR u otro paso. El titular nunca dicta un código al operador. Utiliza el navegador normal si una vista incrustada impide ventanas emergentes.

KATU recibe el código técnico OAuth y los identificadores de cuenta y línea. El servidor canjea la autorización, comprueba el número dentro del WABA, evita la doble asignación, guarda el token cifrado, suscribe la app y comprueba CONNECTED. En alta Cloud estándar, cuando hace falta registrar una línea se genera y cifra un PIN de verificación en dos pasos. Ese PIN es distinto del código de SMS. Si el número ya tenía otro PIN o necesita migración, hay que resolverlo por la vía oficial. El flujo de coexistencia identificado omite el registro ordinario. Una sesión que termina sin número no se activa.

**Alcance de este piloto**. Una línea por UID de titular y un UID por negocio. La bandeja no delega acceso a empleados. Un negocio integrado en Directorio debe tener moderación permitida. Para un negocio independiente, el alta validada reemplaza la dependencia de Directorio. El estado verificado del canal indica autorización técnica, sin sustituir la verificación jurídica del negocio. No cambies manualmente el número de una cuenta vinculada. La reasignación, desvinculación definitiva y recuperación de cuentas requieren soporte en esta entrega.

Si el flujo terminó en REGISTRO_PENDIENTE, revisa el estado en Meta y reabre la conexión con la misma línea. Si quedó una reserva incompleta, revisa wa11_accounts y wa11_numbers antes de reasignarla. Confirma propiedad, revoca permisos anteriores en Meta y separa los datos antes de cambiar de titular. No compartas PIN ni tokens por chat.

## 5. Elegir IA sin cambiar código

En **SuperAdmin → Global → Proveedor de respuestas** elige Solo reglas, OpenAI o Gemini. Introduce una clave de API con facturación propia, guarda y comprueba el proveedor que devuelve el servidor. Una clave vacía reutiliza la ya instalada para ese proveedor. La verificación consulta la disponibilidad del modelo. La primera clasificación real confirma capacidad de generar. La selección inicial sin configuración es Solo reglas.

Después abre **Clientes → Gestionar → Autorizar IA subvencionada** para cada cliente de pago o piloto. La pausa del dueño es distinta de Suspender servicio, reservada al administrador. La selección global afecta solo a comercios autorizados. No se envían preguntas a un segundo proveedor automáticamente. Las claves de la ficha heredada no cambian el proveedor de GWA-11.

| Perfil | Modelo | Entrada USD por millón | Salida USD por millón |
|---|---|---:|---:|
| OpenAI | gpt-6-luna | 0,10 | 0,50 |
| Gemini | gemini-3.5-flash-lite | 0,30 | 2,50 |

Referencias de planeación para texto estándar consultadas el 22/12/2026. Ajusta las tarifas y modelos en src/v11/router.js y sus nombres visibles si cambian. El panel usa el consumo reportado y la tasa COP de configuración. No incorpora infraestructura, caché con precio especial, impuestos, reintentos sin uso conocido ni facturación del canal. Contrasta con extractos reales. No se presupuestó un cupo gratuito.

## 6. Prueba obligatoria del piloto

- Usa la primera línea de prueba con otra cuenta de WhatsApp. Prueba primero sin IA. Aprueba horario y domicilio con datos reales. Envía «Hola, ¿a qué hora cierran y hacen domicilios?». Comprueba el texto, la recepción en la bandeja y el estado de entrega.
- Escribe «Ya pagué». Debe pedir revisión sin confirmar pago. Abre Chats, responde y devuelve el chat al asistente. Una respuesta manual requiere control humano y una ventana activa. Al perder internet no se encola el envío manual.
- Habilita un proveedor y envía una pregunta indirecta. Comprueba la ruta en el simulador y la factura del proveedor. Prueba el modo Solo reglas al desconectar IA. El simulador usa una cuota separada de 50.000 tokens por comercio y mes.
- Prueba una segunda cuenta y confirma que sus chats no se mezclan. Revisa la recepción de eventos de entrega y el vencimiento real con un mensaje de prueba. Simula una cuota agotada en ensayo y verifica que quede atención manual.
- Con coexistencia confirma en un número apto que una respuesta por WhatsApp Business genera el eco esperado y pausa el asistente. Si no llega el eco, desactiva coexistencia y no ofrezcas atención simultánea.
- Revisa la política de tratamiento de datos, los términos del proveedor y el mecanismo de retiro antes de conectar clientes. No ofrezcas atención médica, pagos confirmados por captura ni campañas con esta entrega.

Si falla el piloto, cambia a Solo reglas, pausa automatización o suspende la línea según el caso. Conserva la bóveda. Para volver a la versión previa usa el checkout completo anterior y revisa la retirada del disparador waAtender antes de restablecer el webhook antiguo. No reproduzcas envíos inciertos.

Ver docs/gwa11/ARQUITECTURA.md para límites técnicos, privacidad y pruebas.
