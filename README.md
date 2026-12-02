# Termap

Editor de territorios y personas con polígonos editables, conteos por grupo, área y perímetro, y exportación KML.

## Ejecutar

Abre `index.html` en un navegador moderno. También funciona en GitHub Pages desde la raíz de la rama `main`. No necesita npm, compilación ni servidor. Las bibliotecas están incluidas; el fondo de OpenStreetMap requiere internet.

## Grupos

- Anciano: azul (`#0288d1`).
- Ministerial: morado (`#9c27b0`).
- Precursor: naranja (`#ea580c`).
- Publicador: verde (`#15803d`).

Una persona puede tener varios grupos. Su punto combina esos colores. Los conteos por grupo se solapan y el total cuenta personas únicas. Los filtros muestran personas que pertenezcan a cualquiera de los grupos marcados. El KML exporta cada persona una sola vez y solo incluye las categorías seleccionadas en su descripción.

## Datos iniciales

La aplicación se distribuye vacía: no incluye puntos, nombres ni polígonos. Usa **Importar copia** con tu archivo JSON para cargar tu mapa. También puedes dibujar territorios y añadir personas manualmente.

## Datos y copias

Los datos se guardan automáticamente en `localStorage` con la clave exclusiva `termap-data-v2`. En visitas posteriores, Termap recupera únicamente su propia copia. No lee ni migra automáticamente datos del editor anterior o de Territorios Norte.

Entre navegadores o dispositivos usa Exportar copia e Importar copia. Una importación guarda los datos solo en ese navegador; no los sube a GitHub ni los incorpora al código público. Las copias que Termap ya tenga guardadas se conservan al actualizar la aplicación.

El esquema JSON 2 usa `groups` como lista por persona. Se aceptan copias del esquema 1 (campo `group`) y se convierten automáticamente al esquema 2. No hace falta borrar datos. La importación reemplaza los datos tras confirmación. Las copias nuevas con varios grupos se deben abrir en Termap, no en el editor antiguo.

El navegador comparte almacenamiento entre rutas del mismo origen `https://ismigaz.github.io`, pero cada aplicación lee únicamente sus propias claves. No borres los datos del sitio si quieres conservar tus mapas locales.

## Código

- `index.html`: interfaz.
- `style.css`: estilos adaptables.
- `src/app.js`: mapa, formularios, filtros, persistencia y exportación.
- `src/geometry.js`: grupos, validación, geometría y generación de KML.
- `src/data.js`: estructura inicial vacía.
- `vendor/`: Leaflet 1.9.4 y Leaflet-Geoman Free 2.18.3, con sus licencias.

Las medidas son aproximaciones sobre una esfera terrestre, sin elevación del terreno. Los puntos no se sincronizan con Google Maps ni con otros navegadores.

## Versión anterior

Termap se independizó del editor que ocupaba temporalmente `ismigaz/territorios-norte-app`. La versión anterior del editor está conservada allí en el commit `0875051cb76b1d138cdfef3645647cce0b18604c`. La app original de Territorios Norte se restaura desde `af4d41fc06fdbcc66fa81d4f42d2f311a5b55324`.
