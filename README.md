# Requests

**Cliente HTTP y ejecutor de colecciones para Windows x64 y Ubuntu en WSL 2.** Importa tu trabajo de Postman, prueba una API y revisa qué valores se enviaron en cada ejecución. Funciona en local, sin cuenta. La interfaz está en inglés.

[![Instalar en Windows](docs/images/setup.svg)](https://github.com/julipj/requests-desktop/releases/download/v1.0.0-rc.7/Requests-1.0.0-rc.7-windows-x64-setup.exe) [![Descargar ZIP](docs/images/zip.svg)](https://github.com/julipj/requests-desktop/releases/download/v1.0.0-rc.7/Requests-1.0.0-rc.7-windows-x64-no-install.zip)

[![Descargar para WSL](docs/images/wsl.svg)](https://github.com/julipj/requests-desktop/releases/download/v1.0.0-rc.7-wsl.1/Requests-1.0.0-rc.7-linux-x64.tar.gz) [Instalación en Ubuntu y SHA-256](docs/WSL.md)

[Entrega de Windows](https://github.com/julipj/requests-desktop/releases/tag/v1.0.0-rc.7) · [SHA-256 de Windows](https://github.com/julipj/requests-desktop/releases/download/v1.0.0-rc.7/SHA256SUMS.txt) · [Guía de uso](docs/GUIA.md) · [Seguridad y copias](docs/SEGURIDAD.md)

![Requests con una petición GET, parámetros de entorno y respuesta JSON](docs/images/client.png)

## Primeros pasos

1. En Windows, ejecuta el instalador o extrae el ZIP completo y abre `Requests.exe`. En WSL 2, sigue la [guía de Ubuntu](docs/WSL.md) y ejecuta `./requests` o instala la aplicación con `./install.sh`. Necesitarás WSLg y un llavero compatible con Secret Service.
2. En **Import**, arrastra una colección y sus entornos de Postman, pega un cURL o importa una definición OpenAPI o Swagger.
3. Selecciona el entorno en la esquina superior derecha. Revisa las variables de la URL y pulsa **Send**.
4. Abre **History** para ver la petición enviada y su respuesta, incluso si después cambias las variables.

> **Windows** · Los dos formatos están sin firmar. El ZIP también necesita permiso para ejecutar aplicaciones. Los datos se guardan en el perfil de Windows. Si ya usabas Relay, Requests conserva su carpeta de datos y sus copias cifradas.

## Prueba una colección completa

En **Runner** puedes ordenar peticiones, cargar CSV o JSON, revisar cada fila y encadenar llamadas con scripts de Postman. Filtra los fallos, repite sus iteraciones o exporta los resultados a HTML, CSV o JSON.

![Estadísticas del runner con 18 peticiones de prueba y tiempos por operación](docs/images/runner.png)

Para probarlo sin credenciales, ejecuta `Requests.exe --demo` y abre **Runners → GET → POST · Inherited auth**. El primer paso lee un perfil de una API local. El segundo envía el identificador transformado. La demo utiliza un perfil independiente.

## Datos y seguridad

- La aplicación guarda los datos localmente mediante SQLite y el almacenamiento seguro de Windows o el llavero de Linux.
- **Import → Import full backup** restaura una copia cifrada con contraseña. Guarda una copia antes de cambiar de equipo.
- Revisa los scripts antes de ejecutar una colección de terceros. Los informes exportados y el historial pueden contener información sensible.

## Desarrollo

Con Node.js 22.22.2 en Windows, ejecuta los siguientes comandos desde la raíz del proyecto.

```powershell
npm ci
npx --no-install install-electron --no
npm test
npm start
```

[Compilación y distribución](docs/DISTRIBUCION.md) · [Alcance y pruebas](docs/ESTADO.md) · [Guía completa](docs/GUIA.md)
