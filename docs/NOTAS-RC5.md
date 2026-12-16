# Relay 1.0.0-rc.5 para Windows x64

Versión preliminar del cliente HTTP local para un usuario. Incluye colecciones, entornos, historial de peticiones y respuestas, scripts Postman, OAuth 2.0 y ejecución de colecciones con datos CSV o JSON.

## Descarga

- **Instalador** · `Relay-1.0.0-rc.5-windows-x64-setup.exe`
- **Sin instalación** · `Relay-1.0.0-rc.5-windows-x64-no-install.zip`. Extrae todo el contenido antes de abrir `Relay.exe`.
- **Comprobación de integridad** · `SHA256SUMS.txt` recoge los hashes del instalador, el ZIP y los dos inventarios de dependencias.

## Cambios desde la RC4

- Actualización de semver en las dependencias del motor y el actualizador.
- Paquete descargable sin instalación y verificación del contenido del ZIP.
- Separación de pruebas, documentación y código de la aplicación.

## Antes de usarla

Esta candidata carece de firma digital y de actualización automática. Si utilizas un equipo administrado, solicita autorización a TI. El ZIP también necesita permiso para ejecutar programas. En ambas opciones los datos se guardan en el perfil local de Windows.

Para probar Relay sin credenciales reales, abre PowerShell desde la carpeta de la aplicación y ejecuta `.\Relay.exe --demo`. En Runners elige **GET → POST · Inherited auth**. El ejemplo usa un servidor de prueba local.

Si actualizas una instalación existente, guarda una copia cifrada desde **Full backup**. Revisa los scripts de las colecciones importadas y los datos sensibles de los informes antes de compartirlos.
