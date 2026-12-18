# La Quinta Pata

Archivo digital alrededor de la silla plástica Rimax. Tiene cinco rutas, todas
prerenderizadas: `/` (la portada), `/quienes-somos`, `/politicas-de-privacidad`,
`/terminos-y-condiciones` y `/memorias`, un mapa que puedes **arrastrar** (mover), donde
cualquiera puede crear **sillas** de colores con una memoria: texto, imagen, video o audio
grabado. Las sillas se **comparten entre todos los visitantes**. Al hacer clic en una, aparece
su contenido, y cualquier visitante puede **reportarla** (`/api/report` la oculta y envía un
aviso por correo).

Hecho con [Astro](https://astro.build) + React (una isla) + Tailwind + Supabase, desplegado
en Netlify.

---

## Paso 1 — Crear el backend gratis (Supabase)

Supabase guarda las memorias y los archivos para que todos los vean.

1. Entra a **<https://supabase.com>** → _Start your project_ → crea una cuenta gratis.
2. Crea un proyecto nuevo (elige cualquier nombre y contraseña; espera ~1 min).
3. En el menú izquierdo abre **SQL Editor** → _New query_ → pega TODO el contenido del
   archivo `supabase-setup.sql` → botón **Run**. Crea las tablas `memories` y `reports`, las
   políticas y el bucket público `media` (límite de 50 MB; imagen, video y audio), así que no
   hay que crearlo a mano. Es idempotente: se puede volver a correr.
   **Ojo:** el check `memories_media_url` lleva escrita la URL del proyecto
   (`https://ngowavmhrqscqzvaqzwx.supabase.co/...`); si lo corres en otro proyecto, cámbiala
   por la tuya antes de ejecutarlo.
4. Abre **Project Settings** (engranaje) → **API**. Copia dos cosas:
   - **Project URL**
   - **publishable / anon key**

> La clave pública lo es a propósito; es segura en el navegador porque las reglas (RLS)
> del paso 3 controlan qué se puede hacer.

---

## Paso 2 — Correr la página en tu computador

1. Copia el archivo `.env.example` a **`.env`**.
2. Llena las seis variables, todas obligatorias: `PUBLIC_SUPABASE_URL` (tu **Project URL**),
   `PUBLIC_SUPABASE_ANON_KEY` (tu **publishable key**), `SUPABASE_SERVICE_ROLE_KEY`,
   `RESEND_API_KEY`, `RESEND_FROM_EMAIL` y `REPORT_NOTIFY_EMAIL`. Las cuatro últimas las usa
   `src/pages/api/report.ts` y nunca llegan al navegador.
3. En una terminal, dentro de la carpeta del proyecto (este proyecto usa **pnpm**; si no lo
   tienes, instálalo con `npm install -g pnpm`):

   ```sh
   pnpm install
   pnpm dev
   ```

4. Abre la URL `http://localhost:4321` que muestra.

Luego abre `/memorias`, crea una silla y debería aparecer en el mapa.

> **Tu mapa real:** el original es `src/assets/map.webp` (5000x5000, sin pérdida), que está en
> `.gitignore`. Genera las versiones que usa la página con
> `node scripts/map-derivatives.mjs 1600 3000`, que crea `public/assets/map-1600.webp` y
> `public/assets/map-3000.webp`.

---

## Paso 3 — Publicar para todo el mundo (Netlify)

Esta versión **sí compila**, así que ya no sirve arrastrar la carpeta.

1. Sube el proyecto a GitHub.
2. Entra a **<https://app.netlify.com>** → _Add new site_ → _Import an existing project_ →
   elige el repositorio.
3. Netlify lee `netlify.toml` (`pnpm run build`, publica `dist`) y el adaptador crea la
   función de servidor sola. Netlify detecta `pnpm-lock.yaml` y usa pnpm solo.
4. En **Site settings → Environment variables** agrega las mismas seis variables del `.env`.
5. Netlify te da una URL pública tipo `https://algo.netlify.app` — compártela.

---

## Archivos del proyecto

| Archivo                          | Qué es                                                          |
| -------------------------------- | --------------------------------------------------------------- |
| `src/pages/index.astro`          | La portada                                                      |
| `src/pages/memorias.astro`       | El mapa (`/memorias`)                                           |
| `src/pages/quienes-somos.astro`  | Página de las fundadoras                                        |
| `src/pages/politicas-de-privacidad.astro`, `src/pages/terminos-y-condiciones.astro` | Páginas legales               |
| `src/pages/api/report.ts`        | Oculta una memoria reportada y envía el aviso por correo        |
| `src/layouts/Layout.astro`       | El `<html>` de la página                                        |
| `src/components/home/`           | Secciones de la portada                                         |
| `src/components/map/`            | La isla del mapa: `MapCanvas`, `MapChair`, `MapTooltip`, `MapDetail`, `AddMemoryForm`, `MapHint`, `IntroPopup`, `MapReportButton`, `VoicePlayer` |
| `src/components/`                | Piezas compartidas (cabecera, pie, botón, páginas legales...)   |
| `src/scripts/reveal.ts`          | Animación de entrada al hacer scroll                            |
| `src/lib/`                       | Clientes de Supabase (servidor y navegador), tipos, hooks (`useMemories`, `useAudioRecorder`) y utilidades |
| `src/styles/`                    | Colores del proyecto + estilos que el JS necesita               |
| `scripts/`                       | `map-derivatives.mjs`, `shot.mjs`                              |
| `.env.example`                   | Plantilla: cópiala a `.env` y pon tus llaves                    |
| `supabase-setup.sql`             | Se pega una vez en Supabase para crear la base de datos         |
| `astro.config.mjs`               | Configuración de Astro (SSR, Netlify, Tailwind, variables)      |
| `netlify.toml`                   | Le dice a Netlify cómo compilar y publicar                      |
| `public/assets/map-*.webp`       | Mapa en 1600 y 3000 px, generado desde `src/assets/map.webp`    |

## Notas / pendientes

- Sin zoom todavía (solo arrastrar) — por diseño.
- Las memorias caen en una posición al azar; todavía no hay forma de elegir dónde.
- Cualquiera puede crear memorias (sin cuentas). Se puede agregar login después.
- Videos muy grandes pueden topar el límite gratuito de Supabase (~1 GB).
