# Requests · Seguridad y recuperación

En Ubuntu bajo WSL 2, Requests necesita un llavero accesible por Secret Service y libsecret. El lanzador comprueba las bibliotecas y la aplicación rechaza el almacenamiento básico sin protección. Conserva el llavero de Linux y su contraseña junto con el acceso a tu perfil. Para pasar de Windows a Linux usa una copia completa cifrada con contraseña. La base local por sí sola depende del almacenamiento seguro del sistema de origen. Consulta la [guía de WSL](WSL.md).

## Perfiles de Windows

Las instalaciones nuevas utilizan `%APPDATA%\Requests` y la demo utiliza `%APPDATA%\Requests Demo`. Si ya existe `relay.db` en la carpeta correspondiente de Relay, la aplicación sigue usando esa carpeta para conservar la clave de Windows y la base cifrada juntas. Las extensiones `.relay` y `.relaybackup` siguen siendo compatibles. Cierra Relay antes de ejecutar Requests con el mismo perfil.

## Copia completa manual

En la barra superior, pulsa el icono de base de datos **Full backup**. En **Export all data**, escribe y confirma una contraseña exclusiva de al menos 12 caracteres. Guarda el archivo con **Save encrypted backup** en una ubicación autorizada fuera del equipo. La aplicación no conserva esa contraseña. Si se pierde, el archivo no se podrá recuperar.

En otro perfil, utiliza **Import → Import full backup**, introduce la contraseña, pulsa **Choose backup** y selecciona el archivo. Tras verificarlo, Requests muestra la fecha, los espacios y el número de resultados. **Replace and restore** reemplaza los espacios actuales. Puedes cancelar antes de confirmar. Una vez restaurados, Requests recarga la interfaz. Importa únicamente archivos de confianza. Una copia puede contener scripts, configuración de red y credenciales.

El archivo contiene el estado de todos los espacios de trabajo, incluidos borradores persistidos, colecciones, carpetas, entornos, datos guardados de runners, secretos, cookies, ajustes del perfil y resultados disponibles. Los cuerpos omitidos por las preferencias y los registros eliminados no se pueden reconstruir. Los adjuntos y certificados referenciados fuera de Requests requieren nueva selección. Tampoco se transfieren el perfil de Chromium, la geometría de la ventana ni las preferencias de desplazamiento de cada equipo.

| Formato | Alcance | Restauración |
|---|---|---|
| .relaybackup | Perfil completo con historial | Portátil, sustituye los espacios después de confirmar |
| .relay | Un workspace de hasta 256 MiB | Portátil, importa una copia adicional |
| .db | Base local de Windows | Misma cuenta y equipo, desde Preferences → Storage |

La copia completa cifra cada registro con AES-256-GCM. La clave procede de PBKDF2-SHA256 con 600.000 iteraciones y una sal aleatoria de 16 bytes. Cada registro tiene un contador único dentro del archivo y hay un registro final autenticado obligatorio. La exportación escribe primero un archivo provisional cifrado. Importar exige que todos los registros se autentiquen y que los resultados coincidan con el índice. La aplicación prepara los registros cifrados en una tabla temporal y realiza el cambio definitivo dentro de una transacción SQLite. El límite es de 512 MiB por registro, incluido el documento conjunto de configuración de los espacios, no por archivo total.

Se conserva una copia local anterior a la sustitución en **before-restore.db**. Para volver atrás, utiliza **Preferences → Storage → Restore backup** y selecciona ese archivo en la carpeta de datos de Requests. La siguiente sustitución puede reemplazar esa copia. No hay sincronización Git ni copias programadas. El respaldo previo al cambio de versión se llama **before-update.db**.

## Modelo de protección

El contenido de los documentos de SQLite se protege con la API asíncrona de safeStorage. La estructura de la base y los identificadores técnicos siguen visibles. En Windows, DPAPI vincula el acceso al contexto del usuario. Otros procesos con los permisos de esa cuenta pueden acceder a los datos. Consulta [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage).

Las peticiones y respuestas completas pueden incluir secretos. El resumen del historial y los mensajes nuevos de la consola enmascaran patrones conocidos y valores privados reconocidos. La detección es parcial. El detalle original de la petición sigue disponible. Revisa cada exportación JSON, CSV y HTML antes de compartirla. Para uso laboral, emplea exclusivamente destinos aprobados por TI.

**Preferences → Workspace → Block requests and runners that use scripts** bloquea envíos con scripts en la selección. Está desactivado inicialmente para mantener la compatibilidad con las colecciones existentes. Sin ese bloqueo, los scripts pueden leer variables y enviar tráfico. El permiso de scripts para pm.vault sigue siendo independiente y está desactivado por defecto. El aviso de importación cuenta scripts y busca llamadas explícitas adicionales. No evalúa la intención del código.

## Verificaciones reproducibles

- `npm test` comprueba, entre otros casos, alteraciones, truncamiento, reordenación de registros, índices incompletos y errores simulados de escritura.
- `node tests/checks/backup-check.cjs` prueba la exportación y restauración en dos perfiles temporales del mismo equipo, incluida una contraseña incorrecta, cancelación y recuperación de datos Unicode. Queda validar la transferencia física a otro equipo.
- `node tests/checks/security-check.cjs` comprueba el bloqueo de scripts, un envío permitido, el enmascaramiento y el registro de red de Chromium en un perfil temporal. Registra el inicio, una espera corta y acciones de interfaz y usa una petición local de control. El resultado no cubre todas las conexiones de Node, otros procesos, el navegador de OAuth o una futura distribución con actualizaciones activas.
- `npm audit` y `npm audit --omit=dev` deben repetirse antes de publicar. La última revisión registró diez alertas moderadas asociadas al mismo [aviso de glob](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g). Los comandos de empaquetado comprueban que las rutas de compilación habituales no contienen llaves. La protección es una mitigación mientras se actualizan las dependencias del empaquetador.
- Después de empaquetar en release/<versión>, ejecuta `npm run inventory`. Produce dependencies.cdx.json con el inventario npm de compilación y ejecución, packaged-modules.json con las versiones y licencias de los módulos identificables de app.asar y SHA256SUMS.txt. Se comprueba que esas versiones aparecen en el archivo de bloqueo. Los hashes permiten comparar archivos y no acreditan el editor.

La revisión de licencias abarca las declaraciones del archivo de bloqueo. Se contrastaron los textos MIT de stack-trace y valid-url, sin campo de licencia, y Apache-2.0 de curl-to-postmanv2. Hay paquetes con licencias alternativas y la fuente Inter está bajo OFL-1.1. El inventario npm no desglosa todos los componentes nativos de Chromium, Electron o NSIS. Conserva los avisos de terceros y revisa sus obligaciones antes de distribuir externamente.

## Revisión de la RC5

El 16 de diciembre de 2026 se actualizaron las copias afectadas de semver 7 a 7.8.6 por el [aviso de node-semver](https://github.com/advisories/GHSA-rfgr-cjwv-66j6). Después del cambio, `npm audit --omit=dev` notificó cero incidencias y la auditoría completa mantuvo los diez avisos moderados de glob. Esta clasificación de npm no cubre por sí sola el contenido final de Electron ni todos los paquetes que Vite incorpora al frontend.
