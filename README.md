# Alan: Ping Pong Master

Réplica en código del sitio de Wix `pottdelfina.wixsite.com/alan`, sin depender de Wix.
Sitio estático (HTML, CSS y JavaScript sin librerías) + base de datos gratuita en Supabase.

## Páginas

| Archivo | Qué es |
|---|---|
| `index.html` | Inicio: hero, La Victoria Legendaria, Ranking Global, Win Rate, Top Oponentes, formulario Registrar Desafío y llamado final |
| `calendario.html` | Turnos para reservar un partido con el Maestro |
| `admin.html` | Administración (no aparece en el menú): jugadores, puntaje inicial, avatares, partidos, horarios, reservas y contraseña |

## Cómo se calcula todo

- **Puntaje del ranking** = puntos iniciales del jugador + 3 puntos por cada partido ganado (el valor se cambia en `admin.html`). El ranking se ordena solo.
- **Win Rate** = (partidos ganados iniciales + ganados registrados) ÷ (jugados iniciales + registrados), según "¿Quién ganó?".
- **Top Oponentes** = los 3 rivales con más puntaje.
- Cada envío del formulario "Registrar Desafío" (con la contraseña de administrador) suma un partido. Si el contrincante no existe, se crea con el avatar elegido.

## Editar contenido

- **Textos fijos** (títulos, la crónica, etc.): directamente en `index.html` y `calendario.html`.
- **Imágenes**: carpeta `img/`. Para cambiar una, reemplazá el archivo con el mismo nombre.
- **Colores y tipografías**: al principio de `css/styles.css` (variables `--accent`, `--bg`, etc.).
- **Jugadores, avatares, puntajes, horarios y reservas**: desde `admin.html`, sin tocar código.

## Base de datos (Supabase, gratis)

1. Crear un proyecto en supabase.com.
2. En **SQL Editor**, pegar todo `supabase/schema.sql` y ejecutarlo.
3. En **Project Settings → API**, copiar la *Project URL* y la *anon public key* en `js/config.js`.

Sin esos datos el sitio funciona en **modo demo** (los datos quedan solo en el navegador; contraseña `admin`).

Seguridad: el público solo puede leer el ranking y reservar turnos libres. Todo lo demás pasa por funciones que exigen la contraseña de administrador (guardada encriptada).

## Probar en la computadora

```
python3 -m http.server 8080
```
y abrir http://localhost:8080

## Publicar

Cualquier hosting estático gratuito sirve (GitHub Pages, Netlify, Cloudflare Pages). No hay paso de compilación: se publica la carpeta tal cual.
