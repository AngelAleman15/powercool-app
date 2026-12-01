# Lista de pruebas manuales

Solo incluye lo que las pruebas automatizadas **no pueden** verificar: hardware real, servicios externos reales, percepción visual o uso en campo. Todo lo demás está cubierto en `TEST_REPORT.md`.

Ejecutar en el entorno de staging aprobado (nunca con escrituras en producción, salvo la verificación final de solo lectura del punto 10). Usar las cuentas de prueba por rol.

| # | Prueba | Dispositivo / entorno | Resultado | Fecha / responsable |
| --- | --- | --- | --- | --- |
| 1 | QR con cámara física | Android (Chrome) y iPhone (Safari / app instalada) | ☐ PASS ☐ FAIL | |
| 2 | Etiqueta QR impresa | Impresora de la empresa | ☐ PASS ☐ FAIL | |
| 3 | PDF: legibilidad e impresión | Visor de PDF + impresora A4 | ☐ PASS ☐ FAIL | |
| 4 | CSV con planillas reales de la empresa | Excel en Windows (configuración regional de Uruguay) | ☐ PASS ☐ FAIL | |
| 5 | Enlace de activación por correo real | Proveedor de correo real, celular | ☐ PASS ☐ FAIL | |
| 6 | Notificaciones push con la app cerrada | Android, iPhone (app instalada), Windows | ☐ PASS ☐ FAIL ☐ BLOCKED | |
| 7 | Instalación como app (PWA) | Android e iPhone | ☐ PASS ☐ FAIL | |
| 8 | Lector de pantalla | NVDA (Windows) o VoiceOver (iPhone) | ☐ PASS ☐ FAIL | |
| 9 | Uso en campo con red lenta | Celular con datos móviles débiles | ☐ PASS ☐ FAIL | |
| 10 | Revisión con datos reales tras migrar | Producción, solo lectura | ☐ PASS ☐ FAIL | |

---

## 1. QR con cámara física
**Por qué es manual:** la cámara virtual de Chromium (automatizada) no prueba enfoque, reflejos, distancia ni la cámara trasera de un celular.

1. Imprime o muestra en otra pantalla el QR de un equipo.
2. En el celular: **Escanear → Activar cámara**. Acepta el permiso.
3. Prueba a 20 cm y a 50 cm, con luz normal y con poca luz.
4. Repite rechazando el permiso de cámara. Debe aparecer «El permiso de cámara está bloqueado…».

**Esperado:** se abre la ficha correcta en menos de 3 segundos, con la cámara trasera, y una sola vez. Al salir del escáner, la cámara se apaga (se apaga el indicador del celular).

## 2. Etiqueta QR impresa
1. **Descargar QR** desde la ficha e imprimirlo en el tamaño previsto para la etiqueta.
2. Pegarlo en un equipo real o en un objeto similar; escanearlo después de manipularlo (doblez leve, exterior).

**Esperado:** se lee sin problemas. Anotar el tamaño mínimo que funciona.

## 3. PDF: legibilidad e impresión
**Por qué es manual:** la prueba automática verifica el contenido y la descarga, no cómo se ve.

1. Ficha de un equipo con historial → **Exportar PDF** (con historial).
2. Abrirlo en el visor habitual e imprimirlo en A4.

**Esperado:** texto nítido y legible, tildes y ñ correctas, QR escaneable desde el papel, sin cortes entre páginas.

## 4. CSV con planillas reales de la empresa
1. Tomar una planilla real de clientes (una copia, en staging).
2. **Guardar como → CSV (delimitado por comas)** desde Excel en Windows.
3. **Importar CSV** y revisar el resumen antes de confirmar.
4. **Exportar CSV** y abrirlo con doble clic en Excel.

**Esperado:** la revisión reconoce las columnas y señala los problemas reales de la planilla. El CSV exportado se abre en columnas, con tildes correctas, y los teléfonos «+598…» no se convierten en fórmulas.

## 5. Enlace de activación por correo real
**Por qué es manual:** las pruebas usan un buzón local (Mailpit), no un proveedor real.

1. Un administrador crea una cuenta nueva.
2. **Activar acceso por email** con esa cuenta.
3. Abrir el correo en el celular y tocar el enlace. Definir el código.

**Esperado:** el correo llega en menos de 2 minutos y no termina en spam. El enlace abre PowerCool y permite definir el código. Si se usa dos veces, el segundo intento dice que el enlace venció.

## 6. Notificaciones push con la app cerrada
**Bloqueado hasta que exista el servidor de avisos (BR-13).** Cuando esté:

1. **Configuración → Notificaciones push → Activar** en cada dispositivo.
2. **Enviar prueba** y esperar el estado que informa el servidor.
3. Cerrar PowerCool (y en una segunda ronda, el navegador) y crear un mantenimiento que deba avisar.
4. Rechazar el permiso en un dispositivo y verificar el mensaje.
5. Cerrar sesión y confirmar que ese dispositivo deja de recibir avisos.

**Esperado:** el aviso llega con la app cerrada, sin datos personales visibles en la pantalla bloqueada y sin duplicados.

## 7. Instalación como app (PWA)
1. Android: menú de Chrome → «Instalar app». iPhone: Safari → Compartir → «Agregar a inicio».
2. Abrir desde el ícono.

**Esperado:** ícono y nombre «PowerCool» correctos; abre a pantalla completa y mantiene la sesión.

## 8. Lector de pantalla
**Por qué es manual:** las pruebas verifican nombres y etiquetas, no la experiencia de escuchar la aplicación.

Recorrer con NVDA o VoiceOver: ingresar, crear un servicio, cambiar un estado e importar un CSV hasta la revisión.

**Esperado:** cada control se anuncia con un nombre comprensible, los errores se leen en voz alta y los diálogos se pueden cerrar con Escape.

## 9. Uso en campo con red lenta
1. En el celular, con datos móviles débiles (o el modo «3G lento» del navegador), abrir una ficha por QR y registrar un servicio.
2. Cortar la red a mitad de un movimiento de inventario y reintentar.

**Esperado:** mensajes de conexión claros, sin pantallas en blanco y sin movimientos duplicados.

## 10. Revisión con datos reales tras migrar
**Solo lectura, después de aplicar las migraciones en producción.**

Con un usuario administrador: revisar el panel, 5 clientes, 5 equipos con su QR y PDF, el calendario del mes y el inventario.

**Esperado:** los números del panel coinciden con los listados, las fechas aparecen en el día correcto (hora de Uruguay) y no hay textos como «undefined» ni «Invalid Date».
