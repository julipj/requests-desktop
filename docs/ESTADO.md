# Requests 1.0.0-rc.7 · Estado de Windows

La transición de Relay a Requests se comprobó con un perfil aislado, un secreto de prueba, una copia de recuperación cifrada y dos inicios de Requests. Los perfiles de Relay conservan su ubicación original, también en modo demo. Consulta [Seguridad y recuperación](SEGURIDAD.md).

La candidata incorpora importación de OpenAPI y Swagger desde archivos o texto, navegación por espacio de trabajo, generación visual de tests, búsqueda y selección de datos del runner, exportación de iteraciones fallidas, comparación de ejemplos guardados, variables sin resolver, arrastre de archivos, pegado de cURL, navegación de menú con teclado y deshacer en la sesión. Al cambiar de versión se crea una copia local antes de abrir el perfil. Una prueba de migración anterior usó los ejecutables desempaquetados de 0.14 y una candidata previa, con datos ficticios. El instalador local sigue sin firmar. Consulta [Distribución](DISTRIBUCION.md) para el proceso de firma y los controles pendientes.

Revisión del 16 de diciembre de 2026. La casilla indica que se ha implementado el flujo. La evidencia de las pruebas y las limitaciones se detallan por separado.

## Comprobaciones de la candidata

- 105 pruebas de Node superadas sin omisiones. Newman 6.2.1 y Relay coincidieron en seis peticiones de referencia, incluidos cuerpos, cookies, autorización y entorno final.
- El ejecutable de Windows usa Electron 45.7.0. En una versión anterior se comprobó la correspondencia del contenido del instalador con el ejecutable desempaquetado. El instalador local se identifica como NotSigned.
- La auditoría de producción de npm no notificó vulnerabilidades. La auditoría completa indicó diez avisos moderados de la cadena de herramientas que usa glob. Revisa las versiones de electron-builder y sus dependencias antes de distribuir. El cambio de versión mayor de glob rompe la API con callbacks que utilizan estas herramientas. Evita directorios de compilación con llaves y revisa el contenido de app.asar.
- Se ha migrado la persistencia a safeStorage asíncrono con operaciones en serie. Se verificó la restauración completa en dos perfiles aislados, la cancelación, la contraseña errónea y la conservación de secretos e historial. Consulta [Seguridad y recuperación](SEGURIDAD.md).

## Funcionalidad disponible

- [x] Cliente local de un usuario, sin cuenta. Perfiles de trabajo separados con colecciones, entornos, cookies, runners e historial.
- [x] Colecciones y carpetas, duplicación, arrastre, favoritos, papelera, configuración heredada y ejemplos de respuesta.
- [x] Importación de JSON v2.1, entornos y globals mediante archivos o texto, vista previa antes de importar y exportación. Se conservan únicamente los valores exportados. Los globals con la misma clave se actualizan.
- [x] Importación cURL en el campo URL o en Import. Generación básica de cURL para cabeceras explícitas, cuerpo raw y Bearer. No reproduce todos los helpers de autenticación ni adjuntos.
- [x] Parámetros, cabeceras, edición en bloque, raw, JSON, XML, HTML, texto, URL-encoded, formularios multipart y binarios. Tiempo de espera, redirecciones, TLS, selector de protocolo, proxy y certificado de cliente.
- [x] Sin autenticación, herencia, Basic, API Key, Bearer, Digest, OAuth 2.0, JWT y AWS Signature. Visibilidad temporal de contraseñas y secretos.
- [x] Sugerencias con 118 nombres dinámicos del SDK, variables de entorno, colección y globales. Creación de variables sin salir de Basic Auth. Sugerencias de cabeceras y de scripts.
- [x] Guardado explícito de peticiones, duplicación, guardado en otra carpeta, recuperación de borradores y descarte. Send utiliza el borrador. Runner y exportación utilizan la versión guardada.
- [x] Variables y autocompletado, scripts JavaScript antes y después de enviar, snippets, tests, consola y lectura de valores de la respuesta.
- [x] Runners guardados por colección, pasos de carpetas seleccionables, orden personalizable, iteraciones, delay, CSV y JSON con vista previa, selección de entorno, variables persistentes opcionales, pausa, cancelación y resultados por iteración. Selección de pasos fallidos y exportación JSON o CSV.
- [x] Historial por petición y fecha, filtros de método, código, colección, entorno, fecha y texto en cuerpos. Comparación de dos respuestas, cabeceras o peticiones, recuperación de copia y preparación de reenvío en una pestaña independiente.
- [x] Respuestas con código, duración, tamaño, tiempos de red cuando están disponibles, cookies, cabeceras, JSONPath, tabla, vista previa de imágenes y descarga. Una ruta simple puede generar un script de extracción.
- [x] SQLite con documentos cifrados mediante safeStorage, límite de registros configurable, omisión opcional de cuerpos de respuesta y copia/restauración local.
- [x] Temas oscuro y claro, búsqueda Ctrl K, pestañas fijables, atajos, paneles ajustables, menús con teclado y diálogos Radix.
- [x] Ejecutable Windows x64 y paquete NSIS sin firma.

## Novedades de 0.14.0

- Ctrl+N, Ctrl+T, el botón de nueva pestaña y el menú contextual del espacio lateral crean peticiones independientes. Ctrl+S permite guardarlas en Standalone o escoger una colección. Los botones de creación de colecciones y carpetas conservan el destino y la herencia.
- La vista previa del runner numera las filas, permite saltar a una fila, ampliar la tabla y navegar por páginas de hasta 250 filas en función del número de columnas. La paginación no modifica las iteraciones. El CSV usa UTF-8 y admite coma, punto y coma o tabulador.
- Las métricas se calculan sobre los resultados filtrados y cada intento cuenta por separado. Los informes incluyen todas las páginas del filtro. El HTML incluye URL y sustituciones identificables por intento. Omite cuerpos completos, cabeceras completas y mensajes de error libres. El CSV sí incluye URL y motivo del fallo. Revisar cualquier archivo antes de compartirlo.
- `node tests/checks/runner-ui-check.cjs` prueba el flujo independiente, la navegación de 301 filas y una ejecución de 127 peticiones con la última fila editada.

## Novedades de 0.13.0

- Clic derecho sobre una carpeta para asignarle color local o crear un runner limitado a la carpeta y sus subcarpetas. Select all respeta el ámbito y guardar conserva la selección. Los colores no se incluyen en el JSON de colección.
- Close other tabs respeta las pestañas fijadas. Cada borrador se puede guardar o descartar. Cancel conserva la pestaña en cuestión y las que faltan por procesar.
- Ajustes y tablas más anchos, controles del panel arriba y editor ampliado para valores largos de variables, parámetros y credenciales. Ctrl+Enter confirma el valor y Escape cancela.
- Se mantiene la marca de secreto al recibir actualizaciones del motor en entornos, globales y colecciones. Los datos que hubieran perdido esa marca en versiones anteriores deben revisarse manualmente.
- Para comprobarlo con datos sintéticos, ejecutar `node tests/checks/edit-flow-check.cjs` después de compilar. Para la demo persistente, utilizar `Requests.exe --demo`.

## Novedades de 0.12.0

- Clic derecho en el entorno activo o en una opción del selector para editarlo sin cambiar el activo. El color queda en los ajustes locales de la aplicación. La prueba de escritorio compara los JSON de exportación antes y después de asignar el color.
- Las referencias de variables admiten vista previa, edición y acceso a la definición. El inspector queda después de la tabla de parámetros. Beautify formatea JSON.
- Save response conserva varias respuestas con nombre dentro de la petición. Se pueden abrir, renombrar y eliminar desde Saved responses. Al exportar la colección, revisar las cabeceras y los cuerpos guardados porque pueden contener información sensible.
- Headers destaca Location e identificadores y permite copiar o guardar el valor como variable. Probar con Customers → Create record en la demo.
- `node tests/checks/review-check.cjs` comprueba estos recorridos en un perfil temporal. Las pruebas usan la API local.

## Novedades de 0.11.0

- Directorio de entornos a pantalla completa con búsqueda por nombre o clave, favoritos, duplicado y cambio de nombre con F2. La navegación admite etiquetas y Ctrl+B oculta el panel lateral.
- Temas con acento azul acero y editor de cookies por dominio. Raw detecta el formato sin reescribir los datos. Escoger un formato fijo desactiva la detección hasta volver a Auto.
- Ejecutar `Requests.exe --demo` abre el perfil independiente `%APPDATA%\Requests Demo`. Incluye 36 entornos, 62 peticiones, 7 runners y una API en 127.0.0.1. Los cambios se conservan al cerrar. Las peticiones de ejemplo usan el servidor local y los nombres Production son ficticios. El perfil permite editar destinos como en el modo normal.
- `node tests/checks/studio-check.cjs` prueba el recorrido con un perfil temporal después de compilar. Para probar el ejecutable empaquetado definir `RELAY_BINARY` con su ruta.

## Novedades de 0.10.0

- [x] Graphite Classic con formularios compactos, separadores de paneles y diálogos revisados.
- [x] Variables resaltadas por referencia, inspección con F2 y avisos de ámbito, valores vacíos y referencias ausentes.
- [x] Búsqueda visible, métricas de respuesta, filtros de tests y estado HTTP independiente del resultado de las aserciones.
- [x] Borradores temporales de importación, calendario de historial y controles de número del Runner.

El seguimiento y las comprobaciones se encuentran en [GRAPHITE.md](GRAPHITE.md).

## Novedades de 0.9.0

- [x] Cálculo previo de cabeceras mediante Requester.dryRun, advertencias, selección de cabeceras automáticas y codificación de partes de URL. Ajustes por paso para TLS, redirecciones, cookies, versión HTTP y tiempo de espera. cURL con Basic, Digest, Bearer, campos de formulario de texto y algunas opciones de OAuth y API Key.
- [x] Visualización hexadecimal, selección de formato y charset, XPath, HTML aislado, PDF, audio y vídeo. Extracción de variables desde el árbol JSON y apertura de enlaces como borradores.
- [x] Descubrimiento OpenID, parámetros de autorización, obtención y renovación, gestor de perfiles e inspección de claims. Edición y transferencia de cookies, vista previa por URL y borrado por dominio.
- [x] Inspector de variables y diagnóstico de ámbitos, ciclos y valores no definidos. Renombrado literal, comparación de entornos y exportación de claves sin valores.
- [x] Selección de filas y rangos, opciones de conservación, paradas por tipo de error, reintentos de lecturas, recuperación de iteraciones, informes HTML, estadísticas de tests y comparación entre ejecuciones.
- [x] Favoritos protegidos frente al límite automático, notas, etiquetas, búsqueda de contenido y cabeceras, comparación semántica y exportación de metadatos.
- [x] Importación de ZIP, conversión básica de JSON v2.0, revisión de conflictos y copia cifrada de un workspace completo.

## Novedades de 0.5.0

- [x] Cancelación de PKCE, cierre local de perfiles compartidos, revocación por token y apertura del cierre SSO en el navegador. La prueba SSO verifica la URL con navegador simulado. Falta validar la sesión en el proveedor real.
- [x] Rotación compartida entre peticiones, originales guardados y borradores. Bloqueo de perfiles retirados, de revocaciones parciales y de tokens ausentes.
- [x] Obtención de token con PFX y CA local, renovación y revocación mediante proxy HTTP CONNECT autenticado. Se probó el rechazo de un certificado sin confianza.
- [x] Módulos CommonJS locales para pm.require, copia de ID de petición y llamada de script, plantillas anidadas en Visualizer.

## Novedades de 0.4.0

- [x] Inspector con fecha local e ISO, recepción y fin, método y URL, versión HTTP, tipo, bytes descargados y tamaño decodificado. Detalle por salto con cabeceras repetidas, filtros, dirección de conexión y tiempos DNS, TCP, TLS y primer byte cuando el motor los proporciona. Se separan las llamadas de pm.sendRequest. Árbol JSON con copia de propiedades y rutas.
- [x] OAuth por entorno, renovación automática antes del envío con caducidad conocida, rotación del refresh token y perfiles locales. JWT Bearer con clave multilínea, cabeceras y payload configurables. Permite enviar en cabecera o parámetro de consulta.
- [x] Consulta y edición de variables al pasar el ratón, atajos adicionales, vault por colección y permisos de scripts, ejecución de peticiones por ID dentro de la colección y Visualizer estático. No se admiten todas las extensiones del sandbox de Postman, paquetes externos o JavaScript arbitrario en Visualizer.
- [x] Edición de celdas, tipos por columna, estadísticas globales y por petición con percentiles y gráfica. Reintento de pasos fallidos o iteraciones completas. Diario SQLite de registros pendientes para recuperar resultados entre guardados.

## Pruebas ejecutadas

En 0.9.0 se repitieron las pruebas de Node, escritorio, comparación con Newman, tráfico público, volumen en Electron y recuperación. El ensayo de 10.000 solicitudes del motor y los cuerpos de hasta 50 MiB corresponden a 0.4.0.

- [x] Newman 6.2.1 y Relay coincidieron en seis envíos de una colección sintética con dos filas. Se compararon URL, método, cuerpo en bytes, autorización, tipo de contenido, cabecera personalizada, cookies, orden, número de aserciones pasadas y valor final de una variable. La prueba no acredita equivalencia general con Postman Desktop.
- [x] La prueba de escritorio ampliada verificó ZIP v2.0, vista previa sin tráfico, selección de filas 3 y 1, aislamiento de cookies, XPath, HTML sin solicitudes externas, renderizado de PDF y restauración en una copia independiente.
- [x] Cierre forzado de un perfil temporal entre las iteraciones 1 y 2. Se corrigió una carrera de inicialización de safeStorage. Al reiniciar, las rutas observadas fueron /1, /2, /2 y /3. Se conservaron tres resultados y se volvió a solicitar la fila interrumpida tras confirmación.
- [x] El sandbox expone los métodos inspeccionados en flows.test.cjs. Dos pm.sendRequest simultáneos mantuvieron la respuesta principal. Se probaron ramificación, reintentos sin repetir POST ni scripts y timeout distinto por petición.

- [x] 86 comprobaciones con Node sin fallos ni omisiones en `studio.test.mjs`, `features.test.mjs`, `transfer.test.mjs`, `template.test.mjs`, `flows.test.cjs`, `engine.test.cjs`, `editing.test.mjs` y `encoding.test.cjs`. Servidores locales con datos sintéticos. Se verifican bytes UTF-8 y longitud, caracteres combinados, caracteres no latinos, CRLF, escapado, precisión de literales JSON, adjuntos, cabeceras, formularios, rutas, cookies, ámbitos de variables, scripts, fallos y tiempo de espera.
- [x] Verificación local de cabeceras de autenticación, OAuth con PKCE simulado, intercambio y renovación, proxy HTTP y certificado de cliente PEM temporal. También se probaron HTTP/2 local, PFX, rotación de tokens, rechazo de renovación, bloqueo de una petición anidada y verificación independiente de firmas JWT HS256 y PS256. Para AWS se comprueba la generación de la cabecera.
- [x] `smoke.cjs` con Playwright en Electron, perfil aislado y API local. Incluye importación, envío, CSV, persistencia tras reinicio, filtros y comparación, cURL, edición de tests, POST Unicode desde el editor, cancelación de JSON inválido y rechazo de CSV no UTF-8.
- [x] Basic Auth desde colección sin entorno, creación de variable, resolución de secreto Unicode heredado, guardado, copia, descarte, reinicio, diferencias de URL recibida por el servidor entre Send y Runner, rechazo de CSV ambiguo, recuperación con JSON y búsqueda de resultados.
- [x] `node tests/checks/public-check.cjs` pasó cuatro comprobaciones HTTPS con datos sintéticos. Postman Echo devolvió Málaga, 東京 👋 y 001 en el POST. HTTPBin registró la redirección. PokéAPI devolvió Pikachu y JSONPlaceholder devolvió el registro esperado. No se usaron credenciales, cookies ni entornos de trabajo.
- [x] `node tests/checks/benchmark.mjs` procesó 100.000 filas CSV en 113 ms, importó 5.000 peticiones en 20 ms, invirtió su orden en 10 ms y validó 100.000 filas en 269 ms. RSS muestreada de hasta 125 MiB. Sin red, interfaz ni almacenamiento.
- [x] `node tests/checks/workspace-check.cjs` comprobó 50 pestañas, 100 operaciones de cierre y reapertura y 50.000 resúmenes de historial sintéticos con recuperación de un registro pendiente.
- [x] `node tests/checks/desktop-load.cjs` ejecutó 1.000 solicitudes locales con scripts en 48,40 s en Electron. Tras reiniciar se verificaron los 1.000 cuerpos, resultados de tests y metadatos HTTP.
- [x] `node tests/checks/load-check.cjs` verificó respuestas JSON de 1, 10 y 50 MiB y 1.000 envíos locales en 91,62 s. El proceso de Node que alojaba cliente y servidor alcanzó 502 MiB de RSS al probar los cuerpos grandes. El primer intento largo reveló un límite global de tres minutos. Se retiró ese límite manteniendo la cancelación y los tiempos máximos individuales. La repetición terminó con 10.000 de 10.000 respuestas en orden y cero errores en 924,358 s (15 min 24 s). Esta medición corresponde al motor HTTP local, sin interfaz.
- [x] Buscador y Ctrl K medidos a 1000, 1030, 1100, 1150, 1250 y 1460 px de ancho. Capturas en `.smoke`.
- [x] Ejecución de la prueba de interfaz sobre el binario empaquetado, incluidos la reordenación filtrada de 200 pasos, OAuth con renovación local, reintento de un 503, Vault, Visualizer y selección del resultado de pm.sendRequest. El instalador se genera sin instalar en el sistema del usuario.

## Pendiente antes de una adopción general

- [ ] Probar una muestra anonimizada de colecciones de trabajo y verificar la equivalencia de scripts, autorizaciones y runners con los resultados esperados. La compatibilidad con la API pm no es exhaustiva.
- [ ] Validar OAuth real, SSO del proveedor, proxy corporativo, HTTP/2 negociado y certificados PFX reales en un entorno autorizado. Las pruebas locales no validan la infraestructura de una empresa.
- [ ] Medir el uso sostenido de la interfaz con historiales de cuerpos grandes. La aplicación conserva en memoria los datos del runner y materializa respuestas completas.
- [ ] Probar recuperación tras fallo de disco y restauración en una instalación limpia bajo la misma cuenta. La copia SQLite depende del perfil de Windows. La copia .relay tiene pruebas locales de cifrado y restauración, pendiente de verificar entre equipos.
- [ ] Firma de código, prueba de instalación y desinstalación en un Windows limpio. La firma requiere un certificado de distribución.
- [ ] Compatibilidad Linux y colecciones v3. No se declaran compatibles en esta entrega.

## Límites operativos

La importación v2.0 cubre la estructura común de colecciones, cabeceras antiguas y autorizaciones de tipo objeto. La actualización requiere IDs estables para conservar los ajustes por petición. Los módulos de pm.require requieren una copia local. Visualizer es estático y no ejecuta JavaScript de las plantillas. El cierre de SSO depende del proveedor. La recuperación de runners reinicia la primera iteración incompleta con la configuración guardada actual. Los flujos condicionales y los scripts que dependen del estado de iteraciones anteriores requieren revisión manual.

Las validaciones previas se aplican antes de los scripts y no garantizan la validez de modificaciones posteriores. Enviar JSON inválido requiere confirmación. El formato JSON conserva los literales del documento original, pero las operaciones que convierten números a objetos JavaScript, como scripts o JSONPath, están sujetas a la precisión de JavaScript. Para identificadores grandes conviene usar cadenas.

El historial puede conservar datos sensibles. Al compartir exportaciones, comprueba los tokens y cookies. Tras reiniciar hay que seleccionar de nuevo archivos locales y certificados. Los reintentos utilizan las filas de fallos registradas desde 0.4.0, las peticiones guardadas y las credenciales vigentes. Repetir una iteración puede repetir escrituras ya realizadas. Los registros antiguos no contienen los nuevos detalles de red.

El cuerpo disponible corresponde a los datos entregados por el motor tras descompresión. No hay captura de paquetes TLS, de la representación comprimida en tránsito ni reconstrucción byte a byte del multipart enviado. El historial puede omitir cuerpos si se configura así. Los registros de consola y las exportaciones pueden contener secretos.

Quedan fuera del alcance los equipos, nube, Git, IA, protocolos distintos de HTTP, monitores y ejecución programada.
