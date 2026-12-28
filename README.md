# inventario

Inventario de colección: cómics en inglés (también calificados por CGC), videojuegos, LEGO, coleccionables, vinilos y Blu-ray. Se escanea el código de barras con la cámara del celular, se agrega el artículo y, en cómics, cada serie muestra los números que faltan.

Esta etapa no incluye precios de mercado.

## Ponerlo en Railway

1. En Railway, crea un proyecto con **Deploy from GitHub repo** y elige este repositorio.
2. En el mismo proyecto agrega una base de datos **PostgreSQL**.
3. En el servicio de la app, abre **Variables** y agrega:

   | Variable | Valor |
   | --- | --- |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `APP_PASSWORD` | La contraseña con la que vas a entrar, de 8 caracteres o más |
   | `SESSION_SECRET` | Texto aleatorio de 32 caracteres o más (`openssl rand -hex 32`) |
   | `GCD_USER` y `GCD_PASSWORD` | Opcionales. Correo y contraseña de una cuenta gratuita de Grand Comics Database, para identificar más cómics por hora |
   | `METRON_TOKEN` | Opcional. Segunda fuente de cómics |
   | `DISCOGS_TOKEN` | Opcional. Identifica vinilos |
   | `SCANDEX_TOKEN` | Opcional, recomendada. Identifica videojuegos |
   | `RETAILERAPI_KEY` | Opcional, recomendada. Identifica lanzamientos recientes y otros productos |

4. Aplica los cambios. Las tablas se crean solas en cada arranque.
5. En **Settings**, sección **Networking**, usa **Generate Domain**. Abre esa dirección en el celular y agrégala a la pantalla de inicio.

La cámara solo funciona con HTTPS, que Railway ya incluye.

### Claves de las fuentes

- **Grand Comics Database (cómics):** funciona sin clave, con 30 consultas por hora. Con una cuenta gratuita de [comics.org](https://www.comics.org) sube a unas 2,000 al día: usa una contraseña que no tengas en otro sitio.
- **Metron:** crea una cuenta en [metron.cloud](https://metron.cloud), abre tu perfil, entra a **API Tokens** y usa **Generate Token**. Se muestra una sola vez.
- **Discogs:** con tu cuenta, genera un token personal en [discogs.com/settings/developers](https://www.discogs.com/settings/developers).
- **ScanDex (videojuegos):** crea una cuenta en [scandex.gamery.app](https://scandex.gamery.app/account) y copia tu clave personal. Es gratuita por ahora.
- **LEGO, Blu-ray, coleccionables y juegos que ScanDex no conoce** usan UPCitemdb y después ProductGuru, sin clave. UPCitemdb cuenta 100 consultas al día por dirección IP, y la de Railway puede estar compartida con otras apps, así que su cupo puede aparecer agotado.

- **RetailerAPI:** crea una cuenta gratuita en [app.retailerapi.com](https://app.retailerapi.com/signup) y genera una clave en **API Keys**. Se consulta al final y su plan gratuito da 1,000 consultas al mes. Con un código nuevo puede tardar hasta un minuto.

- **IGDB (portadas de videojuegos):** es opcional y gratuita para uso no comercial. En [dev.twitch.tv/console/apps](https://dev.twitch.tv/console/apps), con la verificación en dos pasos activada en tu cuenta de Twitch, registra una aplicación de tipo **Confidential** y copia su **Client ID** y un **Client Secret** en `TWITCH_CLIENT_ID` y `TWITCH_CLIENT_SECRET`.

### Fotos y portadas

Cada artículo muestra tu foto si le pusiste una, si no la portada que encuentre la app y, si tampoco hay, una dibujada. Las fotos se guardan reducidas en PostgreSQL. Las portadas se buscan solas, de a pocas, al agregar un artículo y al abrir el inicio: IGDB para juegos, Grand Comics Database y Metron para cómics, Cover Art Archive para vinilos (sin clave) y RetailerAPI para lo demás.

### Cómo se organiza

El inicio muestra los últimos 6 artículos y, por tipo, separadores para entrar: videojuegos por consola y género, cómics por editorial, artista de portada y serie, vinilos por género y artista, Blu-ray por género y formato. La búsqueda combina palabras: `dc artgerm batman`.

Estos datos se completan solos, también para lo ya guardado: Wikidata y Wikipedia dan género y sinopsis de juegos y películas sin clave (IGDB los complementa si está configurada), MusicBrainz da el género de los vinilos sin clave, y Grand Comics Database da editorial y artista de los cómics, sin clave. Metron los complementa si está configurada. El artista de una variante se toma del nombre que le da Metron; si no lo dice, queda sin artista.

Si ninguna fuente conoce el código, los datos se capturan una vez y quedan guardados con él. Los videojuegos se pueden buscar por nombre en Wikidata, que no pide clave.

### Comprobar la conexión

Cada vez que la app arranca consulta una vez cada fuente y escribe el resultado en los logs del despliegue, en líneas que empiezan con `[fuentes]`. Nunca escribe las claves. Gasta una consulta de cada cupo por arranque.

## Desarrollo

Necesita Node 22 y PostgreSQL.

```sh
npm install
cp .env.example .env.local   # y completa los valores
node --env-file=.env.local scripts/migrate.mjs
npm run dev
```

Pruebas (usa una base aparte, porque la vacían):

```sh
export TEST_DATABASE_URL=postgres://postgres@localhost:5432/scaneo_test
npm run typecheck
npm test
npm run build && npm run test:e2e   # necesita Google Chrome; simula la cámara y las fuentes
```
