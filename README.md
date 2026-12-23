# Entrenos G+B

Web del equipo: el entrenador sube los entrenamientos y cada jugadora entra con su nombre, sube su foto y ve cuántos lleva hechos.

- `web/`: la web (HTML, CSS y JS, sin compilación). Se publica sola en GitHub Pages con cada push a `main`.
- `supabase/schema.sql`: base de datos. Las fotos se guardan ahí, nunca en este repositorio.

## Puesta en marcha

1. Crear un proyecto en Supabase.
2. En SQL Editor, ejecutar `supabase/schema.sql`.
3. Ejecutar `select gmasb.configurar('CODIGO_EQUIPO', 'CLAVE_ENTRENADOR');` con códigos propios. No subirlos al repositorio.
4. Poner la URL y la clave *publishable* en `web/config.js`.
5. Compartir con el equipo el enlace `https://…/#equipo=CODIGO_EQUIPO`.

Sin configurar, la web funciona en modo demostración y no guarda nada.
