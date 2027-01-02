# Entrenos G+B

El Strava del equipo: cada jugadora entra con su nombre, sube lo que ha entrenado (con foto o vídeo) y compite en el ranking.

- `web/`: la web (HTML, CSS y JS, sin compilación). Se publica sola en GitHub Pages con cada push a `main`.
- `web/config.js`: conexión y reglas de puntos.
- `web/cara.js`: avatares y dibujo del camino.
- `web/puntos.js`: cálculo de puntos, rachas, retos, MVP y medallas.
- `servidor/worker.js`: servidor en Cloudflare Workers. Los datos van en D1 y las fotos y los vídeos en KV, nunca en este repositorio.
- `servidor/esquema.sql`: tablas de D1.
- `supabase/schema.sql`: servidor anterior, parado desde el 31 de diciembre de 2026 por el límite de descargas. Se conserva hasta traer las fotos que quedaron allí.

Las fotos y los vídeos se abren con una dirección aleatoria que solo conoce quien tiene el código del equipo; quien reciba esa dirección puede ver el archivo.

## Puesta en marcha

1. En Cloudflare (plan gratuito), crear una base D1 y un almacén KV, y ejecutar `servidor/esquema.sql` en la consola de D1.
2. Crear un Worker con `servidor/worker.js` y conectarle la base con el nombre `DB` y el almacén con el nombre `FOTOS`.
3. Guardar en la tabla `ajustes` (`id` 1) el SHA-256 del código del equipo (`equipo`) y el de la clave del entrenador (`entrenador`). No subirlos al repositorio.
4. Poner la dirección del Worker en `web/config.js`.
5. Compartir con el equipo el enlace `https://…/#equipo=CODIGO_EQUIPO`.

Sin configurar, o añadiendo `?demo` a la dirección, la web usa datos de ejemplo y no guarda nada.
