# Entrenos G+B

El Strava del equipo: cada jugadora entra con su nombre, sube lo que ha entrenado (con foto o vídeo) y compite en el ranking.

- `web/`: la web (HTML, CSS y JS, sin compilación). Se publica sola en GitHub Pages con cada push a `main`.
- `web/config.js`: conexión y reglas de puntos.
- `web/cara.js`: avatares y dibujo del camino.
- `web/puntos.js`: cálculo de puntos, rachas, retos, MVP y medallas.
- `supabase/schema.sql`: base de datos y almacén. Las fotos y los vídeos se guardan ahí, nunca en este repositorio.

Las fotos y los vídeos se abren con una dirección aleatoria que solo conoce quien tiene el código del equipo; quien reciba esa dirección puede ver el archivo.

## Puesta en marcha

1. Crear un proyecto en Supabase.
2. En SQL Editor, ejecutar `supabase/schema.sql`.
3. Ejecutar `select gmasb.configurar('CODIGO_EQUIPO', 'CLAVE_ENTRENADOR');` con códigos propios. No subirlos al repositorio.
4. Poner la URL y la clave *publishable* en `web/config.js`.
5. Compartir con el equipo el enlace `https://…/#equipo=CODIGO_EQUIPO`.

Sin configurar, o añadiendo `?demo` a la dirección, la web usa datos de ejemplo y no guarda nada.
