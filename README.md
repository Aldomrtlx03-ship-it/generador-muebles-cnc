# Generador de muebles CNC

Aplicación web estática: no necesita servidor propio, base de datos, claves ni compilación.

## Publicarla
- **Netlify:** entra a app.netlify.com/drop y arrastra esta carpeta descomprimida.
- **Vercel:** ejecuta `vercel` dentro de la carpeta, o importa un repositorio que la contenga. Sin comando de build.
- **GitHub Pages:** sube el contenido a un repositorio y activa Settings > Pages.
- **Hosting tradicional:** copia todo dentro de `public_html`.

`index.html` debe quedar en la raíz, junto a `core.js`, `app.js` y `lib/`. Publícala con HTTPS: el botón "Copiar DXF" lo requiere.

## Probarla en tu computadora
Abre `index.html` con doble clic, o ejecuta `python3 -m http.server` en la carpeta y entra a http://localhost:8000

## Archivos
- `index.html`: página y estilos
- `app.js`: interfaz, vista 3D y descargas
- `core.js`: muebles, compensación de fresa, acomodo en placas, DXF/SVG
- `lib/`: three.js 0.147 (licencia MIT, incluida)

## Datos y privacidad
Los diseños se guardan solo en el navegador de cada usuario. La tipografía se carga de Google Fonts; sin conexión se usa la del sistema.

## Aviso
Los vectores deben revisarse en el programa CAM y probarse con una unión antes de cortar. La app no calcula resistencia ni capacidad de carga.
