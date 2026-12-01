# PowerCool — Guía de uso

PowerCool es la aplicación interna de la empresa para llevar el registro de **clientes**, **equipos de aire acondicionado**, **servicios** (mantenimientos y abonos) y **repuestos**. Funciona en la computadora, en la tablet y en el celular.

---

## 1. Entrar y salir

### Primer ingreso
1. Un administrador tiene que haber creado tu cuenta. No hay registro libre.
2. En la pantalla de inicio, toca **«Activar acceso por email»**.
3. Escribe tu nombre y tu correo y toca **«Recibir enlace de activación»**.
4. Abre el correo que te llega y toca el enlace.
5. Elige tu **código personal** (mínimo 8 caracteres). Ese código es tu contraseña.

### Ingresos siguientes
Escribe tu correo y tu código y toca **«Ingresar»**.

### Salir
- En la computadora: el ícono de salida al lado de tu nombre, abajo a la izquierda.
- En el celular: **«Salir»**, arriba a la derecha.

### Si aparece «No se pudo validar tu sesión»
Suele ser un problema de conexión. Toca **«Reintentar»**. Si sigue igual, toca **«Cerrar sesión»** y vuelve a ingresar.

---

## 2. Qué puede hacer cada rol

| Rol | Puede ver | Puede cargar y modificar |
| --- | --- | --- |
| **Administrador** | Todo | Todo, incluidos usuarios y permisos |
| **Propietario** | Todo | Todo; administra roles excepto el de Administrador |
| **Técnico** | Panel, equipos, servicios, calendario | Equipos y servicios |
| **Solo lectura** | Panel y equipos | Nada |

Los permisos de cada rol los puede ajustar un administrador. Si una pantalla dice **«Sin acceso»**, tu rol no la tiene habilitada: pídele acceso a un administrador.

Nadie puede cambiar su propio rol.

---

## 3. Panel

Es la pantalla de inicio. Muestra:
- Cantidad de equipos, clientes activos, mantenimientos pendientes y repuestos con stock bajo.
- **Mantenimientos pendientes**, del más próximo al más atrasado.
- **Servicios completados** por mes.
- **Actividad reciente**.

La campana abre las **alertas internas**: equipos críticos, mantenimientos de los próximos 14 días y stock bajo.

---

## 4. Clientes

### Buscar
Escribe en el buscador (nombre, contacto, correo, teléfono o ciudad) o filtra por estado y ciudad.

### Crear o modificar un cliente
1. Toca **«Nuevo cliente»**, o **«Editar»** en un cliente.
2. Completa los datos. Solo el nombre es obligatorio.
3. Toca **«Crear cliente»** o **«Guardar cambios»**.

Si cierras el formulario con la tecla Escape después de escribir, PowerCool **no borra lo escrito**: te avisa. Para descartar, usa **«Cancelar»**.

### Importar clientes desde Excel (CSV)
1. En Excel, guarda la planilla como **«CSV (delimitado por comas)»** o **«CSV UTF-8»**. Sirven tanto la coma como el punto y coma.
2. La primera fila tiene que tener los títulos. La columna **nombre** es obligatoria. También se reconocen: email (o correo), telefono, direccion, ciudad, latitud y longitud.
3. Toca **«Importar CSV»** y elige el archivo.
4. PowerCool muestra una **revisión** antes de guardar:
   - cuántos clientes se van a agregar;
   - cuáles ya existen: mismo nombre y correo. **No se modifican**;
   - qué filas tienen errores y por qué (por ejemplo, «Fila 4: el correo no es válido»).
5. Toca **«Importar N clientes»**.

La importación **solo agrega clientes nuevos**: nunca modifica ni borra clientes existentes. El límite es 1 MB o 1.000 filas por archivo.

### Exportar
**«Exportar CSV»** descarga los clientes que estás viendo, con los filtros aplicados. El archivo se abre en Excel con las tildes correctas.

---

## 5. Equipos

### Registrar un equipo
**Equipos → «+ Nuevo equipo»**. Elige el cliente, completa marca y modelo, y toca **«Guardar equipo»**.

### Cambiar el estado
En la lista de equipos, usa el selector de cada equipo: Operativo, Atención, Mantenimiento o Crítico.

### Ficha del equipo
Muestra los datos, el cliente, el historial de servicios y el **código QR**.
- **«Registrar servicio»** abre un servicio nuevo con ese equipo ya elegido.
- **«Exportar PDF»** descarga la ficha, con el historial si dejas marcada la opción.
- **«Descargar QR»** baja la imagen del código para imprimirla y pegarla en el equipo.

### Escanear un QR
1. Toca **«Escanear»**.
2. Toca **«Activar cámara»** y apunta al código. Se abre la ficha del equipo.
3. Si no tienes cámara o el navegador la bloquea, usa **«Leer una imagen»** con una foto del código.

Mensajes posibles:
- **«No fue generado por PowerCool»**: el código no es de un equipo de la empresa.
- **«Este equipo no existe o tu rol no tiene acceso a él»**: el equipo se borró o tu rol no lo puede ver.
- **«El permiso de cámara está bloqueado»**: habilítalo en la configuración del sitio del navegador.

---

## 6. Servicios

Un **servicio** es un **mantenimiento** (trabajo técnico) o un **abono** (cobro). Las pestañas separan Mantenimientos, Abonos e Historial.

### Crear un servicio
1. Toca **«Nuevo servicio»** y elige el tipo: Mantenimiento o Abono.
2. Elige el **cliente** y luego el **equipo**. El equipo tiene que pertenecer al cliente.
3. Completa la descripción, el monto y la moneda (en abonos el monto es obligatorio), la fecha programada y el estado.
4. Toca **«Crear servicio»**.

### Cambiar el estado
Toca la etiqueta de estado de la tarjeta (por ejemplo **«Pendiente»**) y elige el nuevo estado. Los servicios completados o cancelados pasan al **Historial**.

### Calendario
**«Ver calendario»** muestra los servicios programados por mes, semana o en lista (Agenda). Los cancelados no aparecen. Toca un servicio para ver el detalle.

---

## 7. Inventario de repuestos

- **«+ Nuevo repuesto»**: nombre, código, categoría, stock inicial y stock mínimo (números enteros).
- **Registrar movimiento**:
  - **Ingreso**: compras.
  - **Salida**: consumo.
  - **Ajuste**: correcciones.

No se puede sacar más de lo que hay en stock. Si se corta la conexión al registrar un movimiento, puedes tocar el botón otra vez: **no se duplica**.

**Últimos movimientos** muestra quién los hizo («Tú» para los tuyos). Los repuestos con stock igual o menor al mínimo se marcan **«Reponer»**.

---

## 8. Configuración

- **Alertas internas**: se calculan al abrir PowerCool. No llegan con la app cerrada.
- **Notificaciones push**: avisos en el celular o la computadora aunque PowerCool esté cerrado. Se activan **en cada dispositivo** con **«Activar notificaciones push»**, y el navegador pide permiso. Mientras el servidor de avisos no esté configurado, esta sección lo indica y no se pueden activar.
- **Avisos locales**: solo funcionan con PowerCool abierto en ese navegador.
- **Usuarios y permisos** (solo administrador y propietario): cambiar el rol de cada persona y qué módulos ve cada rol.

En iPhone o iPad, las notificaciones push solo funcionan si primero agregas PowerCool a la pantalla de inicio (Compartir → «Agregar a inicio») y lo abres desde ahí.

---

## 9. Preguntas frecuentes

**No veo el botón para crear algo.** Tu rol es de solo lectura en ese módulo. Pídele permiso a un administrador.

**Un servicio dice «Equipo no disponible».** El equipo existe, pero tu rol no tiene permiso para verlo.

**El PDF no se descarga.** Revisa que el navegador no esté bloqueando descargas. Si aparece un mensaje de error, inténtalo otra vez.

**¿Puedo usar PowerCool sin internet?** No. Necesita conexión para leer y guardar datos.
