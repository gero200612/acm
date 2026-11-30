# Prueba de diciembre: cuentas compradas, cuenta propia y lo que le falta a ACM

Reemplaza la parte de cuentas de `2026-11-16-posse-prueba-diciembre.md` y `2026-11-16-prueba-general-produccion.md`: en vez de 8 cuentas,
la prueba arranca con **una cuenta comprada y una propia**, casi sin pauta. El editor y el Estudio corren en la laptop (editor-local.acm.ar).

## 1. Cuenta comprada (la clave de la prueba)

Regla: la cuenta comprada **nunca** toca la app de Tech Provider («Homero Sincro», portfolio Sincro). Va por la app aparte **ACM Pruebas**
(id 1185182010537172, modo desarrollo, sin portfolio, sin permisos de anuncios). Si Meta la baja, no arrastra a Tech Provider.

- [ ] Comprar la cuenta (IG o FB, 2.000 a 5.000 seguidores, más de 1 año, contenido político/argentino). Guardar en un lugar seguro quién la vendió, cuándo y qué se pagó
- [ ] Cambiar mail, teléfono y contraseña de la cuenta a datos del equipo, y activar la verificación en dos pasos
- [ ] Darle rol de tester (o administrador) en ACM Pruebas al perfil de Facebook que administra la página (developers.facebook.com → ACM Pruebas → Roles)
- [ ] Sacar el token de la página con ese perfil en el Explorador de la API de Graph, app «ACM Pruebas», y pasarlo a token de larga duración
- [ ] En ACM → Cuentas → «Cuentas de prueba aisladas»: agregar la red y conectarla A MANO con el número de página y el token (nunca con el botón «Conectar con Facebook», que usa Tech Provider). «Probar conexión»
- [ ] Asignarle su público y comprobar que el planificador le pone como mucho 1 video por día y que no aparece en Pauta, campañas ni links del dirigente
- [ ] Contenido: siempre versiones distintas de las de la cuenta propia (ACM ya no deja el mismo video en dos cuentas de la misma red) y nada de publicar al mismo horario
- [ ] Nunca pautar desde la cuenta comprada ni sumarla a un portfolio comercial
- [ ] Plan B: si Meta la limita o la cierra, anotar fecha y motivo acá; ACM la va a mostrar «con error». No se reemplaza por otra comprada sin volver a decidirlo
- [ ] Alternativa sin ninguna conexión (si se prefiere): «Agregar cuenta a mano» en la misma sección; se sube desde el celular y los números se cargan en «Cargar datos»

## 2. Cuenta propia

- [ ] Crear (o usar) la cuenta propia del espacio de Posse y conectarla con el botón «Conectar con Facebook» (esta sí va por Tech Provider)
- [ ] Asignarle su público; revisión manual (pasa a automática sola con 19 de 20)

## 3. Prueba en producción con varias cuentas (lo que nunca se probó de verdad)

- [ ] Publicación real en Instagram y Facebook desde ACM (una edición aprobada por cuenta, separadas 3 h) y verla en la red
- [ ] Métricas reales a las 24 y 48 h en el Resumen; la comparación de hermanas (memoria) corre sola después de 48 h
- [ ] El planificador llena un día solo con las 2 cuentas: una edición por red, horario y público correctos
- [ ] Rehacer con tiempo con un crudo real («en el 0:12, zoom a la cara», «del 10 al 15 cortá») y revisar que el zoom caiga en la cara
- [ ] Los 6 estilos de portada con crudos reales; 👍/👎 desde el panel y desde el link del dirigente
- [ ] Comparar cuenta comprada vs propia cada lunes: vistas, likes, comentarios y seguidores (informe semanal)

## 4. Lo que le falta a ACM

- [ ] Servidor para el editor y el Estudio (hoy en la laptop: si se apaga, no se edita). Mientras tanto, que la laptop no se suspenda
- [ ] Bucket R2 `acm-media` (sin él, el rehacer no puede bajar el crudo: «el crudo no está en el almacenamiento en la nube»)
- [ ] Música con licencia en el Estudio (o decidir que va sin música)
- [ ] Alertas por Telegram (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID) para «cuenta con error», «falta material» y caídas del editor
- [x] Pushear la rama `editor-acm` de sincro-agents (Estudio: puntuales, estilos de portada, letras). Es un servicio aparte: NO se mergea a `dev` — pusheada 70f43cb (30/11)
- [ ] Copia de seguridad de la base del editor (~/.cache/acm-local/editor) y de la de ACM antes de arrancar
- [x] Ajuste de seguridad: a quien no es general, una cuenta a mano responde «no existe» (antes decía «se carga a mano»)
- [ ] TikTok: esperar la aprobación (hasta entonces publica en privado); Google/YouTube: respuesta esperada entre el 16 y el 30/12
- [ ] Autorización de Meta para anuncios políticos y consulta legal del padrón (solo si se va a pautar)
- [ ] Formatos de portada que faltan: etiqueta del barrio («[MARTÍNEZ]») y series con capítulos («CAPÍTULO 4 …»)
