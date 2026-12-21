# Requests para WSL 2 y Ubuntu x64

La aplicación de escritorio se abre mediante WSLg. Comprueba que tu organización permite ejecutar aplicaciones Linux en WSL. El paquete contiene Electron y el motor HTTP. No hace falta instalar Node.js para usarlo.

## Descargar e instalar

Descarga el [paquete Linux x64](https://github.com/julipj/requests-desktop/releases/download/v1.0.0-rc.7-wsl.1/Requests-1.0.0-rc.7-linux-x64.tar.gz) y su [suma SHA-256](https://github.com/julipj/requests-desktop/releases/download/v1.0.0-rc.7-wsl.1/Requests-1.0.0-rc.7-linux-x64.tar.gz.sha256). Guarda los dos archivos juntos en una carpeta vacía dentro de tu directorio personal de Ubuntu y abre allí una terminal WSL. Continúa solo si la verificación da OK.

```bash
sha256sum -c Requests-1.0.0-rc.7-linux-x64.tar.gz.sha256
tar -xzf Requests-1.0.0-rc.7-linux-x64.tar.gz
cd Requests-1.0.0-rc.7-linux-x64
./requests --check
```

La comprobación informa de bibliotecas ausentes y no instala paquetes. Para iniciar sin instalar, usa `./requests` o `./requests --demo` para el perfil de pruebas. Abre la aplicación como usuario normal.

Para instalarla solo en tu cuenta de Ubuntu, desde la misma carpeta ejecuta lo siguiente.

```bash
./install.sh
~/.local/bin/requests-desktop --demo
```

El instalador copia la aplicación a `~/.local/opt/requests-desktop/1.0.0-rc.7` y crea el enlace `~/.local/bin/requests-desktop`. No requiere sudo ni instala dependencias del sistema. Para abrir tu espacio de trabajo usa `~/.local/bin/requests-desktop` sin argumentos.

## Requisitos

- Ubuntu x64 con WSLg, GTK 3, NSS, GBM y ALSA. El lanzador identifica bibliotecas ausentes.
- D-Bus, libsecret y un servicio de secretos desbloqueable como GNOME Keyring. Ubuntu puede pedirte crear o desbloquear el llavero. Usa una contraseña segura y conserva el acceso a ese llavero.
- Para abrir enlaces de OAuth hace falta un navegador y un gestor de enlaces compatible con `xdg-open`. Verifica también el retorno a localhost y la conexión a la VPN de tu organización.

Si TI autoriza la instalación en Ubuntu 24.04, los paquetes habituales son `gnome-keyring libsecret-1-0 dbus-daemon xdg-utils libgtk-3-0t64 libnss3 libgbm1 libasound2t64`. La aplicación conserva el aislamiento de Chromium. Si la política impide el arranque, consulta con TI.

## Datos

El perfil de Linux es independiente del de Windows. Para trasladar datos utiliza una copia completa protegida por contraseña e impórtala desde **Import → Import full backup**. La restauración sustituye los espacios de trabajo del destino. Los archivos locales y certificados deben seleccionarse de nuevo. Evita compartir directamente la base SQLite entre ambos sistemas.

## Compilación y pruebas

Con las dependencias de desarrollo instaladas, ejecuta `npm run prepare:wsl` en la raíz del proyecto. El empaquetado usa Bash y Python 3. Desde Windows utiliza la distribución Ubuntu de WSL, configurable mediante `WSL_BUILD_DISTRO`. El paquete y su suma se generan en `release/wsl`.

Para ejecutar las pruebas desde Ubuntu con el paquete instalado, usa Node.js para Linux y un llavero de prueba desbloqueado. Desde la raíz del proyecto ejecuta lo siguiente.

```bash
export RELAY_BINARY="$HOME/.local/bin/requests-desktop"
node tests/checks/wsl-check.cjs
node tests/checks/chain-check.cjs
node tests/checks/navigation-check.cjs
```
