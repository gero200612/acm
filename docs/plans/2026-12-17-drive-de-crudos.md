# Drive de crudos: lo que suben a una carpeta de Drive entra como crudo, sin editarse

Pedido de Gero (17/12): el equipo de Posse sube los videos a una carpeta de Drive
(«14/12», de ianfiordimondo2201, Gero es editor). Lo que se suba ahí tiene que
aparecer en ACM como crudo del proyecto, pero **sin mandarse al editor**: espera a
que alguien toque «Mandar al editor».

Decisiones:
- Solo videos (MOV/MP4/M4V/WEBM); las fotos (DNG) se ignoran.
- Se vigila la carpeta y todas las subcarpetas que cuelguen.
- Acceso con una **cuenta de servicio** de Google (`ACM_DRIVE_SA`, el JSON de la
  clave), compartida como lectora en la carpeta. No vence ni pide verificación.
- Cada proyecto tiene su carpeta (`projects.drive_carpeta`, en Ajustes).
- Cada 5 min: lista, baja lo nuevo al disco, lo sube a R2 y crea el crudo con
  estado vacío (no `en_cola`). Lo ya importado queda anotado en `drive_archivos`
  aunque después se borre el crudo: no vuelve a entrar.

## Pasos

- [x] drive.js: token de la cuenta de servicio, listado recursivo, bajada
- [x] storage.js: subir un archivo del disco a R2
- [x] server.js: columna drive_carpeta, tabla drive_archivos, ciclo cada 5 min, crudo sin editor
- [x] app.js: campo en Ajustes y marca «De Drive · sin editar» en la tarjeta
- [x] Prueba local contra un Drive simulado (la subida a R2 no se probó en local)
- [x] Cuenta de servicio creada y compartida en la carpeta (Gero) — acm-drive@acm-drive-518100 (proyecto ACM Drive), Lector
- [x] ACM_DRIVE_SA en el servidor acm y carpeta cargada en Posse — 17/12, primer crudo importado (id 74)
