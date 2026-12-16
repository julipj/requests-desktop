# Guía de Requests

## Probar el runner y el historial

Abre Requests con `--demo` y elige Runners → GET → POST · Inherited auth. El servidor de prueba escucha solo en el equipo local y exige el Bearer de la colección. El GET lee el perfil, un script de Postman transforma el ID y el POST envía el resultado junto con un número aleatorio. La demo conserva los cambios del usuario y añade este ejemplo una sola vez.

- **Preview** muestra la configuración guardada para una iteración sin ejecutar scripts ni enviar tráfico. Las variables generadas y las que cambian durante el run se confirman después del envío.
- **Sent request** muestra la captura al abrir un resultado o el historial. **Back to editor** vuelve a la plantilla. **Variables** identifica sustituciones en URL, cabeceras y cuerpo raw cuando los delimitadores se conservan. Ante dudas consulta directamente la captura.
- **HTML report** incluye las URL y valores identificables en cada intento nuevo, con valores de hasta 512 caracteres. Revisa los datos antes de compartir el informe. El enmascarado de secretos es parcial.
- **Environments → New folder** permite organizar los entornos. Usa el icono de carpeta en la fila para moverlos. Los grupos se guardan en Requests y quedan fuera de los JSON de Postman.

### Navegación y diagnóstico

- El contador de pestañas abre un buscador por método, nombre y URL. La rueda desplaza la tira y el botón central cierra las pestañas sin fijar.
- Arrastra entornos a una carpeta y pulsa el círculo de color para distinguirla. La vista recuerda qué grupos has plegado. Los valores de URL se pueden ampliar, copiar y revelar. La indicación de producción depende del nombre del entorno.
- **Runners** permite marcar favoritos y duplicar una configuración con el menú contextual. **Preview** reconoce posibles asignaciones anteriores con nombres literales en scripts de Postman. No predice ramas, claves calculadas ni el resultado de ejecutar un script.
- **Sent bodies** busca también dentro de las peticiones guardadas. **Export failed data** descarga las filas originales de las iteraciones fallidas del filtro actual, una vez por iteración. Revisa los datos antes de compartirlos.
- **Changes** compara la URL, las cabeceras y el cuerpo de la captura con la plantilla. **Open copy** abre la petición resuelta en Standalone. **Copy cURL** genera un comando para shell POSIX. Puede contener credenciales. Los archivos adjuntos requieren revisión manual.
- Arrastra los separadores de las tablas de parámetros, variables, datos de prueba y resultados para cambiar los anchos. Doble clic o Inicio restaura el valor inicial.

### Copia completa y privacidad

Pulsa el icono de base de datos de la barra superior para exportar todos los espacios a un archivo cifrado. Import → Import full backup permite restaurar el perfil. Consulta [Seguridad y recuperación](SEGURIDAD.md) para conocer el alcance, el bloqueo de scripts y la auditoría.

### Cambios de la candidata

- En Runner puedes arrastrar un CSV o JSON, buscar datos y seleccionar filas de varias páginas. La búsqueda excluye columnas con nombres sensibles reconocidos. Si vacías la selección vuelven a aplicarse las iteraciones configuradas. Revisa el contador antes de ejecutar. Export failed data guarda los datos disponibles de cada iteración fallida en un JSON sin cifrar.
- Arrastra colecciones, entornos o ZIP al área de trabajo para revisarlos. Al pegar cURL fuera de un editor o en la URL se crea un borrador independiente. El envío requiere una acción adicional.
- En Params, Variable inspector muestra referencias pendientes, permite crear o editar valores y filtrar por nombre. Saved responses permite comparar dos ejemplos de la petición.
- Fuera de editores y diálogos, Ctrl+Z y Ctrl+Y deshacen y rehacen cambios del espacio. El historial de edición se conserva durante la sesión, con un máximo de 15 pasos y un límite de memoria. Se desactiva si los datos de edición superan dos millones de caracteres. Se reinicia al guardar expresamente una petición, ejecutar, cambiar de espacio o actualizar credenciales. No revierte acciones enviadas a una API.

## Importar una API

En **Import**, arrastra un archivo JSON o YAML, elígelo en el explorador o pega su contenido. Se admiten definiciones OpenAPI 3.0 y 3.1 y Swagger 2.0. Antes de importar, revisa el número de peticiones y los avisos. El primer servidor se guarda como variable de colección. Si un entorno ya usa ese nombre, el importador añade un sufijo. Comprueba el destino antes del primer envío.

Las carpetas corresponden a la primera etiqueta de cada operación. Se crean ejemplos editables a partir de parámetros y esquemas. Las referencias deben estar en el propio documento. Los ejemplos generados pueden requerir cambios, en particular con esquemas compuestos, formatos binarios o serialización personalizada. Si la definición especifica varios esquemas de seguridad, revisa el primero. Configura OAuth y las credenciales por separado.

## Uso diario

- **Alt + ← / →** y las flechas de la cabecera recorren las vistas del espacio de trabajo actual. Al abrir una fila de un runner y volver, se recuperan los filtros y la página.
- **Scripts → Post-response → Add check** añade un test editable de estado, tiempo o campo JSON. Para una lista usa una ruta como `data.0.id`. En el valor esperado, escribe `42` para un número o `"42"` para una cadena. El runner ejecuta los mismos tests.


- **Import** acepta archivos JSON y ZIP con colecciones 2.0 y 2.1, entornos y globals. El lector ZIP procesa hasta 2.500 entradas y 64 MiB de JSON descomprimido. En caso de conflicto, Update collection sustituye la estructura, elimina los elementos ausentes y conserva los ajustes de peticiones con ID coincidente. Si eliges Cancel en la pregunta de actualización, se crea una copia. Los borradores pendientes impiden actualizar en el mismo sitio. La fusión de entornos conserva los secretos existentes que identifica por tipo o nombre.
- **Headers → Automatic headers → Preview generated values** calcula las cabeceras antes de scripts y redirecciones. En la URL, selecciona texto y usa Alt+E o Alt+D para codificar o decodificar. Los valores definitivos se consultan en la respuesta.
- **Authorization** permite consultar claims de JWT sin verificar la firma. En OAuth, usa Discovery and custom parameters para revisar destinos antes de aplicar la configuración del proveedor. Para autorización en navegador utiliza query. En token y renovación también puedes usar header y body. Evita poner secretos en la URL. Gestiona perfiles locales en Preferences → Workspace.
- **Params → Variable inspector** muestra los ámbitos y señala ciclos o referencias que faltan. En la edición de variables puedes comparar entornos o buscar y renombrar referencias literales. Comprueba los demás entornos y scripts antes de guardar. Export keys only genera una plantilla sin los valores.
- **Cookies → Cookie tools** consulta las cookies aplicables a la URL actual antes de scripts. Edit permite modificar la línea Set-Cookie completa. Las cookies exportadas contienen valores privados.
- **Runner → Run options** admite filas como `3,1,7-10`. La selección usa índices desde 1, mantiene el orden y elimina duplicados. Se puede descartar el cambio de cookies, omitir cuerpos en el historial o silenciar la consola. Los reintentos automáticos opcionales se hacen al finalizar, solo para GET y HEAD sin scripts activos tras 502, 503 o 504. Cada intento deja su propio resultado. No se reintenta automáticamente si Retry-After indica más de 30 segundos.
- **Runners** ofrece recuperar una ejecución interrumpida desde la primera iteración incompleta. Revisa antes de confirmar. Una escritura que el servidor procesó antes de perder la respuesta podría repetirse. Se usan configuración, datos y credenciales actuales. No se conserva el estado en memoria de los scripts. Las ramas que saltan pasos pueden parecer incompletas.
- **History** permite proteger favoritos del límite automático y añadir notas o etiquetas. El borrado manual también puede eliminar favoritos. Compare JSON by key ordena las claves y permite excluir nombres en todo el documento. Export metadata only excluye URL, cuerpos y cabeceras. Los nombres de petición siguen presentes.
- **Body** permite cambiar formato y codificación, consultar XML o HTML con XPath, ver bytes en hexadecimal y previsualizar HTML sin scripts, imágenes, PDF y multimedia compatible con Electron. La descarga conserva los bytes proporcionados por el motor.
- **Preferences → Workspace → Portable workspace** permite crear un archivo .relay cifrado con una contraseña de al menos 12 caracteres. Incluye los datos sensibles del workspace y el historial, con un límite de 256 MiB antes del cifrado. Import copy restaura una copia independiente. Adjuntos y certificados requieren volver a seleccionar archivos locales. El primer inicio en un perfil de Windows puede tardar varios segundos mientras se prepara el almacenamiento cifrado.

## Desarrollo

Usa Node.js 22.22.2 o compatible. Ejecuta `npm ci`, `npx --no-install install-electron --no` y después `npm start`. Para generar el instalador local de Windows usa `npm run package`. El cliente usa Electron, React, Vite, SQLite, Postman Runtime, Radix UI y CodeMirror.

## Flujo de trabajo

1. En Import selecciona los JSON de colección v2.1, entorno y globals o pega su contenido. Revisa los scripts antes de ejecutar. Solo se recuperan los valores presentes. Los globals importados actualizan los valores con la misma clave y conservan el resto.
2. Elige el entorno en la esquina superior derecha. El menú de tres puntos de una colección o carpeta permite editar autorización y scripts. La configuración de colecciones, carpetas y entornos se guarda automáticamente. Las peticiones se guardan con Ctrl+S.
3. En Runner selecciona las peticiones y su orden. Puedes adjuntar un CSV con cabeceras o un JSON con un array de objetos. Cada fila proporciona variables de iteración. El archivo queda guardado como datos en el runner. El runner guarda la selección de entorno. Si se ha eliminado tendrás que elegir otro antes de ejecutarlo.
4. En Scripts, Post-response, escribe por ejemplo `pm.environment.set("id", pm.response.json().id)`. En la siguiente URL usa `{{baseUrl}}/orders/{{id}}`. Para conservar los cambios al terminar activa Persist variables.
5. Cada paso aparece en History. Marca dos registros para comparar. La comparación muestra diferencias de contenido por líneas. El historial permite filtrar por fechas, colección, método, código, entorno y texto en los cuerpos. Restore as copy recupera la petición de la instantánea sin modificar su colección original. Las variables y la configuración del padre pueden haber cambiado.
6. Los adjuntos locales se vuelven a elegir en Body tras reiniciar. En OAuth 2.0 la URL de retorno PKCE es http://127.0.0.1:49173/callback.

## Edición y guardado

- Un punto naranja identifica el borrador local. Se recupera tras reiniciar. Send usa el borrador. Los runners y la exportación de la colección utilizan las peticiones guardadas. Si una petición es nueva, queda fuera de ambos hasta guardarla.
- Ctrl+S permite elegir nombre y destino al guardar por primera vez. Ctrl+Shift+S crea otra petición a partir de una ya guardada. Ctrl+D abre un duplicado editable. Ctrl+W pregunta si quieres guardar o descartar los cambios. Ctrl+Shift+T recupera una pestaña cerrada que siga en la colección.
- Escribe `{{` o usa Ctrl+Espacio en un campo compatible para ver las variables disponibles. Las flechas seleccionan, Tab o Enter insertan y Escape cancela. Cuando no hay coincidencias puedes crear la variable y marcarla como secreta. En las sugerencias se muestran nombres y ámbitos. Los valores secretos siguen formando parte de las exportaciones.
- En el runner, Ctrl+S guarda la configuración. Los CSV deben tener una cabecera con nombres distintos y el mismo número de campos en cada fila. Las columnas CSV se leen como texto. Para conservar identificadores largos en JSON, utiliza cadenas.

- Ctrl+N crea una petición, Ctrl+O importa, Ctrl+1 a Ctrl+9 cambia de pestaña, F2 enfoca el nombre y Ctrl+Alt+C abre la consola. Al pasar por una variable puedes consultar su ámbito y editar el valor. Los secretos se ocultan por defecto.

## Autenticación y scripts

En Authorization puedes heredar la configuración de una carpeta o colección. JWT Bearer permite elegir algoritmo HS, RS, PS o ES, introducir la clave y editar payload y cabeceras. Para claves privadas usa PEM PKCS#8. Para un token ya firmado usa Bearer.

En OAuth 2.0 configura Client Credentials o Authorization Code con PKCE S256. Registra la URL de retorno local exacta en el proveedor. Puedes configurar el endpoint de renovación y usar Refresh Token. Con Auto refresh activo y una caducidad conocida, Requests comprueba el token al enviar cada petición. Si el proveedor devuelve otro refresh token se guarda el nuevo. Client Credentials puede solicitar un token nuevo sin refresh token. Un Bearer pegado a mano carece de estos datos. Borrar un perfil local no revoca los permisos en el proveedor.

Los scripts pueden lanzar peticiones con `pm.sendRequest` o referirse mediante `pm.execution.runRequest` al ID de otra petición de la colección. Para un secreto local usa `{{vault:clave}}` y concede acceso a scripts de confianza si necesitan `pm.vault`. Visualizer admite plantillas estáticas con datos y bucles. El JavaScript de la plantilla no se ejecuta.

### Cierre de sesión

- **Clear tokens** vacía los campos actuales y mantiene el perfil guardado.
- **Sign out locally** elimina el perfil de este espacio y limpia las peticiones, carpetas y borradores vinculados. Conserva el historial, los valores de variables, las cookies y las credenciales de cliente.
- **Revoke tokens** usa la Revocation URL del proveedor. Revisa cuidadosamente el destino antes de confirmar. Requests solicita primero la revocación del refresh token y después la del access token. Si falla la segunda operación, se impide reutilizar el perfil pendiente. Puedes reintentar o salir localmente. Un HTTP 200 acepta la solicitud incluso si el token ya era inválido, según [RFC 7009](https://www.rfc-editor.org/rfc/rfc7009).
- **Sign out of SSO** abre la URL de cierre de sesión de tu proveedor en el navegador con el client ID. Completa allí la confirmación. Este flujo requiere que el proveedor admita [cierre de sesión OpenID Connect](https://openid.net/specs/openid-connect-rpinitiated-1_0.html) sin id_token_hint. Requests no verifica la sesión del navegador.

En Preferences → Network puedes activar el proxy HTTP CONNECT para OAuth de forma independiente y añadir un certificado CA en PEM. La negociación TLS de OAuth mantiene la verificación activa. Los certificados de cliente del host se aplican también a la renovación y la revocación. Tras reiniciar vuelve a seleccionar los archivos.

### Scripts reutilizables

En la configuración de colección, Packages → Add module crea un módulo CommonJS. Los ficheros locales se cargan desactivados para que puedas revisarlos. Usa el nombre exacto en `pm.require("@local/helpers")`. Los módulos se guardan en el espacio local y se excluyen del JSON de colección. No se descargan dependencias automáticamente. Details permite copiar el ID y la llamada a `pm.execution.runRequest`. En Visualizer puedes anidar each, if, unless, with y else, consultar @root y subir al padre mediante ../.

## Inspección y reintentos

Consulta Request, Headers, Timing y Details para revisar cada envío. Exchange separa las peticiones de scripts de la principal. En Body puedes alternar entre Pretty y Raw. Para JSON tienes Tree, copia de valores y rutas, tabla y JSONPath. En textos de más de 2 millones de caracteres se muestra inicialmente un extracto. Puedes cargar el resto o descargar el cuerpo.

En la vista previa del runner puedes editar celdas y elegir tipo por columna. Usa texto para códigos con ceros iniciales. Retry failed repite los pasos fallidos con sus filas. Retry iterations repite la cadena de la iteración afectada. Se usan las versiones guardadas actuales y las credenciales vigentes. Comprueba los efectos de repetir operaciones de escritura antes de confirmar. Los contadores del script vuelven a empezar en cada nueva ejecución.

## Datos

La base relay.db se guarda en el directorio userData de Electron. Los documentos se cifran con safeStorage. El historial conserva URLs, peticiones, respuestas completas y datos que pueden ser sensibles. Los JSON, CSV e informes HTML se guardan sin cifrar. El borrado en History afecta a los registros filtrados. En Preferences → Storage puedes limitar el número de registros, omitir los cuerpos de respuesta y crear una copia local cifrada. Restaura bajo la misma cuenta Windows y en el mismo equipo. No confundas una exportación JSON sin cifrar con una copia de la base. Usa colecciones de confianza. Los scripts pueden leer variables y enviar peticiones.

## Verificación

- `npm test` ejecuta las pruebas con servidores locales. Para la prueba mTLS se usa OpenSSL de Git para Windows. Si falta, la prueba se marca como omitida.
- `npm run build` seguido de `npm run smoke` comprueba la interfaz con Playwright. Cada ejecución crea un perfil aislado con datos ficticios en `.smoke`.
- En PowerShell, tras el empaquetado, `$env:PACKAGED='1'` seguido de `npm run smoke` comprueba el ejecutable de `release/win-unpacked`. Para esta entrega establece también `$env:RELAY_BINARY="release/1.0.0-rc.7/win-unpacked/Requests.exe"`. Usa `Remove-Item Env:PACKAGED` para volver al modo de desarrollo.
- Las pruebas de bytes comparan el cuerpo HTTP recibido con la entrada codificada en UTF-8. Cubren métodos POST, PUT y PATCH, acentos, caracteres combinados, emojis, escapes, CRLF, formularios y JSON. Las comprobaciones previas al envío se hacen antes de los scripts. Estos pueden modificar la solicitud después.

- `node tests/checks/benchmark.mjs` mide el procesado de datos. `node tests/checks/load-check.cjs` genera tráfico exclusivamente local. `node tests/checks/workspace-check.cjs` y `node tests/checks/desktop-load.cjs` usan perfiles temporales de Electron.
- `node tests/checks/public-check.cjs` realiza cuatro comprobaciones de integración por internet con datos ficticios. Para pruebas de volumen se usa el servidor local.

- `node tests/checks/extended-check.cjs` prueba ZIP, headers sin envío, selección de filas, cookies, XPath, HTML y PDF. `node tests/checks/recovery-check.cjs` interrumpe exclusivamente la aplicación de un perfil temporal y prueba su recuperación.
- Para reproducir la comparación local, ejecuta `npm install --prefix .smoke/reference newman@6.2.1 --ignore-scripts --no-save` y luego `node tests/checks/parity-check.cjs`. Newman solo se usa como referencia en pruebas.

## Alcance actual

Cada runner opera sobre una colección y sus carpetas. El alcance comprobado y el trabajo pendiente se detallan en [ESTADO.md](ESTADO.md). Antes de usar credenciales reales, revisa la política de tu organización sobre herramientas locales, almacenamiento de respuestas y ejecutables sin firma.
