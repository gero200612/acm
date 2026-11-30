# Comentarios, rehacer y pedidos puntuales («en el minuto 1, zoom a la cara»)

Sale de la revisión del 30/11: el rehacer no sabía hacer cosas en un segundo puntual y el aprendizaje con
comentarios y 👍/👎 tenía agujeros. Repos: `acm` (ACM + editor, rama main) y `sincro-agents/estudio` (rama editor-acm).

## Pedidos puntuales (en un segundo del video)

- [x] 1. Estudio: `receta.puntuales` (zoom a la cara o al centro y cartel de texto en un tramo, en segundos del crudo); se pasan a segundos del video editado, la cara sale del análisis de caras del tramo y Crudo.tsx los dibuja. Tests. — hecho en sincro-agents e3392ff (rama editor-acm)
- [x] 2. Editor: el rehacer entiende pedidos con tiempo («en el minuto 1», «0:45», «del 10 al 15») — zoom, cartel y cortar un tramo — con Claude y sin Claude; pasa los segundos del video que vio la persona a segundos del crudo con el resultado anterior; recibe los comentarios por segundo de la versión.
- [x] 3. Editor: el rehacer sin Claude ya no hace lo contrario («zoom» = «sin zoom») ni cambia algo al azar cuando no entiende: avisa que no entendió. Si Claude no cambia nada, también avisa en vez de entregar lo mismo.
- [x] 4. Editor: los pedidos de rehacer se guardan en la base y se retoman si el editor se reinicia.

## ACM

- [x] 5. El rehacer manda al editor los comentarios por segundo de la versión; rechazar con comentarios en la línea de tiempo no exige escribir otra vez el motivo.
- [x] 6. Un rehacer que quedó «rehaciendo» más de 30 min muestra Reintentar.
- [x] 7. Cambiar una decisión (aprobar → retirar, o al revés) deshace lo aprendido antes en vez de sumar dos veces.
- [x] 8. Rechazar castiga solo lo que nombra el comentario (subtítulos, música, ritmo…); si no nombra nada, castiga todo a medias.
- [x] 9. Aprendizaje más prudente: más pruebas mínimas y ganadora por cota inferior (Wilson), no por tasa cruda.
- [x] 10. Al editor le llegan rechazos Y comentarios por segundo (antes 12 rechazos tapaban todos los comentarios).
- [x] 11. El dirigente vota la portada (👍/👎) desde su link.
- [x] 12. El usuario editor puede borrar comentarios.
- [x] 13. En modo automático, 1 de cada 4 recortes igual va a una persona (para seguir aprendiendo).
