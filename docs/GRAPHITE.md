# Relay · Graphite Classic

Seguimiento de implementación. Las casillas se cierran tras revisar el comportamiento.

## Diseño

- [x] 1. Paleta Graphite Classic, superficies, jerarquía, tipografía e iconos
- [x] 2. Inputs, contraseñas y botones con estados coherentes
- [x] 3. Selectores, menús, checkboxes, switches, fechas y números
- [x] 4. Foco, teclado, ayudas, textos largos y scroll

## Formularios

- [x] 5. Basic Auth compacto, ojo y herencia editable
- [x] 6. OAuth activo, caducidad, renovación y opciones avanzadas
- [x] 7. Mensajes de validación y recuperación
- [x] 8. Params, filas de edición y headers automáticos

## Espacio

- [x] 9. Separadores con arrastre, teclado y doble clic
- [x] 10. Persistencia lateral y vertical, ampliar y restaurar
- [x] 11. Vacío compacto y dimensiones mínimas
- [x] 12. Búsqueda, pestañas, borradores y atajos

## Variables

- [x] 13. Resaltado individual en URL, parámetros, cabeceras y autenticación
- [x] 14. Hover y teclado con ámbito, precedencia, crear y editar
- [x] 15. Vacías, ausentes, dinámicas, secretos y entorno
- [x] 16. Autocompletar sin perder cursor, menú adaptativo
- [x] 17. Resaltar variables en JSON y revisar antes de enviar

## Respuesta

- [x] 18. Estado, tiempo, tamaño y acceso a detalles de red
- [x] 19. Formato, codificación, vistas y búsqueda visible
- [x] 20. JSONPath, copiar, filtrar, enlaces y descarga
- [x] 21. Resumen y filtros de tests
- [x] 22. Vacío, errores, carga, respuestas grandes y binarios

## Diálogos

- [x] 23. Confirmaciones, formularios y herramientas con pies y márgenes unificados
- [x] 24. Import JSON y cURL, Escape y borradores
- [x] 25. Foco inicial, retorno, scroll y navegación

## Historial y runner

- [x] 26. Historial y comparación, filtros, posición y restauración
- [x] 27. Vista previa y configuración, datos y cambios pendientes
- [x] 28. Fallos, reintentos, avisos y acceso a respuesta
- [x] 29. Entornos, colecciones y ajustes

## Verificación

- [x] 30. Capturas de escritorio y ventana reducida
- [x] 31. Escalado 125 % y 150 %, tema claro y teclado
- [x] 32. Pruebas unitarias, integración y compilación Windows

## Hallazgos durante la implementación

- [x] 33. El selector de método todavía muestra un marco interior en la URL.
- [x] 34. En historial hay que compactar las acciones para que dejen sitio al cuerpo.
- [x] 35. Revisar la duplicación del entorno y la caducidad en OAuth.

- [x] 36. Aislar el estilo de las referencias vacías para que una URL con varias variables siga en una línea.

- [x] 37. Verificar los bordes de la ventana con captura nativa y zoom de Electron.
- [x] 38. Revisar la navegación en tablas con Enter y la ayuda por teclado F2.
- [x] 39. Separar visualmente el estado HTTP de los fallos de tests.

- [x] 40. Reemplazar los controles de incremento nativos y el calendario del historial.
- [x] 41. Mantener el área de pegado amplia y asegurar el contraste de la ayuda de variables.

## Evidencia y límites de la revisión

Versión 0.10.0 para Windows x64. La lista refleja las comprobaciones realizadas en escenarios concretos. Los controles de Relay siguen en inglés.

| Flujo | Comprobación reproducible |
| --- | --- |
| Graphite Classic | `npm run check:graphite` compila y ejecuta la prueba con un perfil temporal y un servidor local. Las capturas se generan en `.smoke/graphite-*.png`. |
| Espacio y teclado | A 1000 × 680 se comprueba que Password esté dentro del editor. Se arrastra la barra, se ajusta con flechas y se restaura con doble clic. Al ampliar y restaurar se conserva el tamaño. Solo se persisten preferencias de tamaño en localStorage. |
| Variables | Se comprueban referencias válidas, dinámicas, ausentes y vacías juntas, la precedencia de Environment sobre Collection, el enmascarado de secretos, F2, JSON y parámetros. El valor real del control se conserva al colorear. |
| Credenciales | La prueba de escritorio cubre Basic Auth, variables de colección y campos de contraseña. El flujo OAuth de integración usa un servidor local y prueba un fallo de revocación deliberado. |
| Resultados | Con un HTTP 200 y un test intencionadamente fallido se valida que el filtro muestre una sola aserción. También se comprueban búsqueda, tiempos, UTF-8, cuerpo vacío 204, hexadecimal y vista parcial de más de 2 MiB. |
| Diálogos | Escape en Import conserva el texto en memoria por workspace hasta importarlo, borrarlo o salir. No se guarda ese borrador en disco. La prueba comprueba retorno del foco. |
| Historial y Runner | Filtros, cambio de sección, comparación, calendario, datos, orden y repetición. Ver también `npm run smoke` y `node tests/checks/extended-check.cjs`. |
| Regresión | `npm test` con 80 pruebas de Node. `node tests/checks/parity-check.cjs --desktop` requiere la instalación local de Newman descrita en su cabecera. |
| Windows | Para ejecutar sobre el binario, establecer RELAY_BINARY a la ruta de Relay.exe y PACKAGED a 1. Se ha probado zoom de Electron al 125 % y 150 %, sin alterar el escalado global de Windows. |

No se han utilizado credenciales empresariales ni se ha probado una instalación sobre un perfil de trabajo. El instalador NSIS carece de firma. La prueba de zoom no sustituye a la validación en varios monitores físicos con diferentes densidades. El mecanismo de redimensión guarda dimensiones entre sesiones del mismo perfil, no el contenido de formularios.

## Segunda revisión · 0.11.0

- [x] 42. Alinear los temas claro y oscuro, incluido el marco de Windows, y probar el azul acero.
- [x] 43. Raw empieza en JSON, detecta el contenido y respeta el formato elegido.
- [x] 44. Revisar cookies con datos, edición, estados y herramientas.
- [x] 45. Navegación expandible con etiquetas y acceso al panel lateral.
- [x] 46. Vista amplia de entornos, búsqueda, renombrado y selección.
- [x] 47. Preparar una demostración aislada con datos ficticios abundantes y una API local.
- [x] 48. Probar, empaquetar y abrir la demostración en Windows.

- [x] 49. Aplicar la posición del cursor al confirmar el autocompletado antes de que empiece la siguiente edición.
- Comprobación de 0.11.0 en Windows con 83 pruebas de Node, validación de POST UTF-8 y tres ejecuciones locales de 18 peticiones en el perfil de demostración.

## Tercera revisión · 0.12.0

- [x] 50. Colores locales de entorno sin cambios en datos exportados.
- [x] 51. Beautify y jerarquía de parámetros de consulta.
- [x] 52. Acceso estable a variables desde el campo y navegación al origen.
- [x] 53. Editar el entorno activo y otras opciones con clic derecho.
- [x] 54. Guardar y consultar múltiples respuestas por petición.
- [x] 55. Destacar y copiar identificadores y Location en Headers.
- [x] 56. Ordenar las herramientas de respuesta y simplificar el control lateral.
- [x] 57. Comprobar ambos temas, persistencia, escritorio y empaquetado.
- [x] 58. Conservar tamaño, fecha y duración al abrir una respuesta guardada localmente.
- [x] 59. Ajustar el ancho del nombre de entorno y alinear las acciones de cabeceras.

Comprobado con 83 pruebas de Node y cinco recorridos de escritorio en Windows sobre el ejecutable 0.12.0. El POST de referencia devolvió `201 Created`, `Location` y `X-Resource-Id` desde la API local.

## Cuarta revisión · 0.13.0

- [x] 60. Ampliar ajustes, variables y runners en ventanas grandes y pequeñas.
- [x] 61. Colores locales de carpetas en el árbol, menú contextual y ajustes.
- [x] 62. Cerrar otras pestañas con decisiones sucesivas, guardar como y cancelación.
- [x] 63. Expandir valores largos y rediseñar la edición rápida de variables.
- [x] 64. Subir el control lateral y crear runners limitados a una carpeta.
- [x] 65. Probar, revisar ambos temas y empaquetar sin modificar la demo anterior.
- [x] 66. Conservar el tipo secreto tras ejecutar scripts o runners, verificado por ámbito y tras reabrir el entorno.

0.13.0 pasó 84 pruebas de Node y los recorridos de Windows edit-flow-check, review-check, studio-check, graphite-check, smoke y extended-check. La comprobación de hover de contraseña pasó al repetir smoke de forma aislada tras un timeout con varias ventanas abiertas.

## Quinta revisión · 0.14.0

- [x] 67. Resaltar variables sin cambiar la posición del cursor.
- [x] 68. Crear, ejecutar y guardar peticiones independientes, también desde el menú lateral.
- [x] 69. Hacer legible la opción de reintentos y navegar todo el CSV sin perder ediciones.
- [x] 70. Ampliar métricas, resultados, informes HTML y CSV.
- [x] 71. Probar con más de cien filas, repasar escritorio y empaquetar.

- [x] 72. Corregir el recorte de los controles del runner en 1030 × 720 y el contraste del informe al abrirlo en un visor oscuro.
- [x] 73. Leer CSV con coma, punto y coma o tabulador y respetar los delimitadores entre comillas.

0.14.0 pasó 86 pruebas de Node. En Windows se comprobó la navegación por 301 filas, la edición de la última de 127 filas, el valor devuelto por la API local, el informe HTML con 127 entradas y la exportación CSV. También pasaron las pruebas de escritorio smoke y extended-check en el ejecutable final.

## Candidata 1.0 · revisión previa a la distribución

- [x] 74. Selección múltiple, búsqueda de filas, exportación de fallos y comparación de respuestas guardadas.
- [x] 75. Diagnóstico conjunto de variables, importación por arrastre, cURL, recuperación, preferencias y acciones deshacer/rehacer.
- [x] 76. Diagnóstico de red, aislamiento de credenciales, copia recuperable y pruebas de compatibilidad local.
- [x] 77. Pruebas de carga, ventanas, persistencia y migración del perfil desde 0.14.
- [x] 78. Preparar firma, actualizaciones verificadas, Git y documentación.
- [ ] 79. Verificar instalación y actualización en Windows limpio y autorización de TI.
- [ ] 80. Firmar con un certificado de confianza y verificar una actualización real desde el canal HTTPS de distribución.

Las pruebas de carga del motor alcanzaron 10.000 peticiones sin errores y 50 MiB en una respuesta. Se ejecutaron antes del último cambio de dependencias. En escritorio se recuperaron 1.000 resultados al reiniciar. La prueba de volumen independiente abrió 50 pestañas y volvió a cargar un historial sintético de 50.000 entradas. Los pasos de publicación están en DISTRIBUCION.md.

## RC.2 · Seguridad y copia completa

- [x] 81. Exportar todos los espacios y el historial disponible a un archivo cifrado con contraseña.
- [x] 82. Verificar el archivo antes de restaurar, mostrar la fecha y el recuento, pedir confirmación y guardar una copia local de recuperación.
- [x] 83. Migrar a safeStorage asíncrono, serializar operaciones SQLite y probar la recuperación.
- [x] 84. Identificar scripts al importar, ofrecer bloqueo por espacio y enmascarar secretos reconocidos en consola y resúmenes.
- [x] 85. Revisar avisos, mitigar rutas con llaves, generar inventarios y revisar licencias declaradas.
- [x] 86. Comprobar tráfico de Chromium con control local y acceso a Preferencias en tres anchuras.
- [ ] 87. Verificar traslado entre dos equipos físicos y repetir la auditoría al actualizar el empaquetador.

## Relay 1.0.0-rc.3 · Ejecución y diagnóstico

- [x] 88. Señalar línea y columna en JSON raw y mover el cursor al error.
- [x] 89. Abrir el runner y los resultados en pantalla completa de Windows, destacar la selección y previsualizar pasos por iteración.
- [x] 90. Verificar GET → script Postman → POST con Bearer heredado desde una colección y conservar el ejemplo en la demo.
- [x] 91. Esperar confirmación del motor en Pause y Resume, con Stop visible junto a ambos.
- [x] 92. Agrupar y buscar entornos en carpetas locales y editar variables directamente desde la URL.
- [x] 93. Mostrar la captura al abrir el historial y los resultados. Exportar las URL y las sustituciones identificables al informe HTML con enmascarado parcial.
- [x] 94. Desplegar las respuestas bajo su petición, vaciar la papelera con confirmación y mejorar Cookies sin datos.
- [x] 95. Revisar la composición de los formularios de autorización, las claves de JWT y sus editores JSON.

## RC4 · Pulido del flujo diario

- [x] 96. Vista lateral del runner, origen y estado de las variables, producción, pausa y búsqueda en cuerpos.
- [x] 97. Comparar plantilla y captura, copiar cURL, repetir y exportar fallos.
- [x] 98. Variables editables y expandibles, prioridad de ámbitos y carpetas persistentes.
- [x] 99. Columnas ajustables, pestañas, menús y favoritos.
- [x] 100. Formularios, autorización, progreso de tareas y ambos temas.
- [x] 101. Reducir trabajo y memoria con respuestas grandes y validar con perfiles aislados.

Verificación de RC4 en perfiles aislados. Pasaron 102 pruebas de Node, la cadena GET → POST, la selección y exportación filtrada por cuerpo, la revisión de los dos temas y la carga de 50 pestañas con 100 ciclos de cierre y reapertura. Se comprobó la primera página de un historial sintético con 50.000 resúmenes. La prueba de volumen no simula un turno completo de uso con respuestas grandes.

## Importación y navegación de escritorio

- [x] 102. Importar OpenAPI 3.0/3.1 y Swagger 2.0 desde archivo o texto, avisar de referencias externas y evitar colisiones con variables de entorno.
- [x] 103. Recorrer secciones, peticiones y registros con flechas, Alt y comandos de navegación de Windows. Recuperar la vista filtrada al volver al runner.
- [x] 104. Aumentar el contraste y el área de los controles de cierre de diálogos. Mantener el buscador dentro de la cabecera a partir de 1000 px.
- [x] 105. Generar tests de Postman editables sobre estado, tiempo y campos JSON.

La prueba `tests/checks/navigation-check.cjs` usa el perfil de demostración aislado con un servidor HTTP adicional, comprueba el destino recibido mediante dos tests generados, simula el comando de retroceso de Windows y recupera una ejecución filtrada. El botón físico del ratón queda sin verificar.
