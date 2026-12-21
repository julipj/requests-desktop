# Distribución de Requests

Para Linux x64 en Ubuntu con WSLg, sigue la [guía de compilación y verificación](WSL.md#compilación-y-pruebas). Publica el archivo `.tar.gz` y su `.sha256` desde `release/wsl`. El paquete de WSL tiene su propia etiqueta para identificar el código probado sin modificar la entrega anterior de Windows.

## Windows x64

## Preparación

Usa Node 22.22.2 o una versión compatible con `module.registerHooks`. En Windows ejecuta `npm ci`, `npx --no-install install-electron --no`, `npm test` y `npm run build`. El adaptador de Faker se carga únicamente al importar el catálogo de generadores del SDK de Postman. Las pruebas recorren el catálogo, aunque los valores aleatorios generados pueden tener formatos distintos a versiones anteriores.

Antes de subir código, revisa `git diff --cached` y ejecuta `npm run check:git`. La comprobación revisa los nombres y contenidos del índice y del historial local. Sus patrones detectan algunas credenciales comunes. Revisa manualmente los datos de ejemplo y evita guardar exportaciones de trabajo dentro del repositorio. Usa las carpetas ignoradas `exports/`, `backups/` y `certs/` para los archivos locales. Los informes del runner, los JSON y los CSV pueden contener datos en claro.

## Preparar GitHub sin publicar

1. Ejecuta `npm run check:git` y revisa también los autores y sus correos. Para distribuir una copia desde un historial nuevo, usa `npm run bundle:source` con los cambios confirmados. Extrae el ZIP en una carpeta nueva e inicializa allí el repositorio con la identidad elegida. Conserva el repositorio original. La copia contiene únicamente el árbol confirmado, sin la carpeta .git.
2. En un checkout limpio de Windows, instala las dependencias y ejecuta `npm run prepare:windows`. El comando corre las pruebas, construye la aplicación y prepara los archivos de descarga. Para regenerarlos a partir del paquete local de la misma versión usa `npm run bundle:windows`.
3. Prueba el ZIP extraído con `Requests.exe --demo` y el instalador en un equipo autorizado. Comprueba los inventarios y los hashes. El ZIP requiere permiso para ejecutar programas y usa el mismo perfil que la instalación normal.
4. Al publicar la candidata, crea una versión preliminar en GitHub con la etiqueta `v1.0.0-rc.7` asociada al código probado. Adjunta exclusivamente los cinco archivos de `release/1.0.0-rc.7/downloads/`. Conserva los archivos generados fuera de Git. GitHub ofrece automáticamente el código fuente del tag.
5. El proyecto figura como privado y sin licencia de redistribución concedida en package.json. Para una publicación pública, decide los permisos del código propio y revisa las licencias y avisos de los componentes incluidos.

## Prueba local

`npm run package -- --config.directories.output=release/1.0.0-rc.7` genera una compilación de pruebas sin firma ni actualizaciones automáticas. Para probarla con datos ficticios usa `release\1.0.0-rc.7\win-unpacked\Requests.exe --demo`. El perfil de demostración se guarda separado del normal.

Para verificar la candidata desde PowerShell con perfiles temporales ejecuta

```powershell
$env:PACKAGED = "1"
$env:RELAY_BINARY = "release/1.0.0-rc.7/win-unpacked/Requests.exe"
npm run inventory
node tests/checks/security-check.cjs
node tests/checks/backup-check.cjs
node tests/checks/candidate-check.cjs
node tests/checks/runner-ui-check.cjs
node tests/checks/smoke.cjs
node tests/checks/extended-check.cjs
node tests/checks/edit-flow-check.cjs
node tests/checks/upgrade-check.cjs
```

La última prueba requiere el ejecutable anterior en `release/0.14.0/win-unpacked/Requests.exe`. Comprueba los datos del perfil y la copia SQLite bajo la misma cuenta Windows. Al detectar otra versión, Requests reemplaza `before-update.db` en la carpeta del perfil. Para recuperar esa copia usa Preferences → Storage. Para cambiar de equipo, guarda previamente una copia portátil cifrada.

## Firma y distribución administrada

1. Confirma con TI el editor autorizado, el certificado de firma de código y si admiten un canal de actualizaciones propio. La aprobación depende de las políticas de la empresa. [Microsoft explica el comportamiento de SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation).
2. Configura `RELAY_PUBLISHER` con el nombre del editor del certificado y `RELAY_UPDATE_URL` con el directorio HTTPS del canal. Usa `RELAY_CERT_SHA1` para seleccionar la huella en el almacén de Windows. La alternativa es `WIN_CSC_LINK` más `WIN_CSC_KEY_PASSWORD` mediante el almacén de secretos del sistema de compilación. Mantén las claves privadas fuera de Git.
3. Ejecuta `npm run release:windows`. Este comando exige firma, genera los archivos en `release/signed/<versión>` y comprueba Authenticode, editor y sello de tiempo del ejecutable e instalador. Se detiene si falta algún requisito. La huella identifica el certificado. La firma usa SHA-256.
4. Antes de distribuir, prueba instalación, arranque, actualización, recuperación y desinstalación en un Windows limpio y autorizado. Valida el editor del instalador y comprueba que una actualización con editor incorrecto se rechaza. Usa dos versiones estables consecutivas para la prueba del canal estable.
5. Publica el instalador firmado y su archivo de bloques en el canal autorizado. Publica el manifiesto de actualización al final. El comando de compilación no publica archivos. En la distribución configurada se comprueban actualizaciones al iniciar y cada seis horas. Se descargan automáticamente para instalar al salir. Preferences muestra el estado.
