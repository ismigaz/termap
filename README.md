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

## Varias personas en una ubicación

En la ficha de una persona o en el listado del marcador, **Duplicar punto** crea otra persona con las mismas coordenadas. Se pide un nombre nuevo; las categorías se pueden cambiar antes de guardar. La persona original se conserva.

Los registros con coordenadas exactamente iguales se representan con un marcador compartido que indica el número de personas visibles. El ratón muestra nombres y grupos; en móvil se toca para abrir la lista y sus acciones. Los sectores del marcador combinan las categorías presentes. Los filtros afectan el número y colores visibles, sin modificar los registros ni los conteos totales de los territorios.

Cada persona conserva su propio identificador, nombre y categorías. Eliminar o editar una no modifica a las demás. Se siguen contando personas, no viviendas. Las copias JSON y el KML conservan un registro por persona, incluso si comparten ubicación. El esquema sigue siendo 2 y no necesita migración; los puntos importados con coordenadas iguales también se agrupan. No se agrupan automáticamente casas cercanas.

## Datos iniciales

La aplicación se distribuye vacía: no incluye puntos, nombres ni polígonos. Usa **Importar copia** con tu archivo JSON para cargar tu mapa. También puedes dibujar territorios y añadir personas manualmente.

## Datos y copias

Los datos se guardan automáticamente en `localStorage` con la clave exclusiva `termap-data-v2`. En visitas posteriores, Termap recupera únicamente su propia copia. No lee ni migra automáticamente datos del editor anterior o de Territorios Norte.

Entre navegadores o dispositivos usa Exportar copia e Importar copia. Una importación guarda los datos solo en ese navegador; no los sube a GitHub ni los incorpora al código público. Las copias que Termap ya tenga guardadas se conservan al actualizar la aplicación.

El esquema JSON 2 usa `groups` como lista por persona. Se aceptan copias del esquema 1 (campo `group`) y se convierten automáticamente al esquema 2. No hace falta borrar datos. La importación permite reemplazar o incluir los datos seleccionados. Las copias nuevas con varios grupos se deben abrir en Termap, no en el editor antiguo.

El navegador comparte almacenamiento entre rutas del mismo origen `https://ismigaz.github.io`, pero cada aplicación lee únicamente sus propias claves. No borres los datos del sitio si quieres conservar tus mapas locales.

## Borrado por inactividad

Tras 15 días completos sin uso, Termap elimina su copia local y su fecha de actividad. El plazo se renueva al abrir datos aún vigentes o al interactuar con la app (clic, teclado, formularios o desplazamiento). Una pestaña abierta sin interacción no renueva el plazo. Se comprueba antes de cargar datos, al volver a una pestaña y cada minuto mientras la app sigue ejecutándose.

Con el navegador cerrado no hay ejecución: el borrado se realiza al volver a abrir Termap, antes de mostrar la información. Los datos existentes sin fecha de actividad reciben un plazo inicial de 15 días al abrir esta versión por primera vez. No se eliminan archivos JSON exportados ni datos de otras apps. Esta función no cifra los datos ni garantiza borrado forense.

La fecha de actividad se guarda en `termap-last-activity-v1`, separada de las copias JSON; importar una copia establece una nueva actividad. El borrado se propaga a otras pestañas abiertas de Termap para que no sigan mostrando ni vuelvan a guardar la copia vencida.

## Código

- `index.html`: interfaz.
- `style.css`: estilos adaptables.
- `src/retention.js`: plazo de conservación de 15 días.
- `src/app.js`: mapa, formularios, filtros, persistencia y exportación.
- `src/geometry.js`: grupos, validación, geometría y generación de KML.
- `src/data.js`: estructura inicial vacía.
- `vendor/`: Leaflet 1.9.4 y Leaflet-Geoman Free 2.18.3, con sus licencias.

Las medidas son aproximaciones sobre una esfera terrestre, sin elevación del terreno. Los puntos no se sincronizan con Google Maps ni con otros navegadores.

## Versión anterior

Termap se independizó del editor que ocupaba temporalmente `ismigaz/territorios-norte-app`. La versión anterior del editor está conservada allí en el commit `0875051cb76b1d138cdfef3645647cce0b18604c`. La app original de Territorios Norte se restaura desde `af4d41fc06fdbcc66fa81d4f42d2f311a5b55324`.

## Verificación

Ejecuta `node tests/retention.test.cjs` para comprobar el vencimiento de 15 días y la conservación de datos de otras apps.

## Importación selectiva y borrado múltiple

Al importar JSON se eligen personas, territorios o ambos. Se elige Reemplazar o Incluir para los conjuntos seleccionados; lo no seleccionado se conserva. Se aceptan copias schema 1/2 y copias parciales con el conjunto seleccionado. Una lista vacía reemplaza con cero registros. No cambia el formato guardado.

«Seleccionar personas» habilita casillas en la lista. «Seleccionar visibles» respeta territorio, grupos y búsqueda. Las personas que dejan de aparecer se desmarcan para evitar borrar elementos ocultos. El borrado exige confirmación e incluye el número y una muestra de nombres; se elimina cada registro individual, sin afectar a compañeros de ubicación. Exporta una copia para conservar un respaldo.

## Agrupaciones y abanico

Leaflet.markercluster 1.5.3 se incluye localmente con su licencia MIT. Cada marcador sigue representando una ubicación exacta y puede contener varias personas. Al alejar, los marcadores cercanos se reúnen en recuadros neutros cuyo número suma personas visibles, no ubicaciones. Al tocar se acerca el mapa o se despliegan los marcadores en abanico si no se separarían con más zoom. Los filtros recalculan colores y totales. La lista puede revelar personas dentro de agrupaciones. No se modifican coordenadas, categorías, copias JSON ni el esquema 2; el fondo original se conserva.

## Territorios, importación y listado general (v2.14)

Las agrupaciones se separan por el conjunto exacto de territorios que contiene cada ubicación (incluidos bordes y superposiciones). Los puntos sin territorio se agrupan aparte. Ocultar un polígono conserva su pertenencia; editar, crear, eliminar o deshacer límites recalcula las agrupaciones. No se duplican personas en las intersecciones.

Importar ofrece Reemplazar e Incluir para personas, territorios o ambos. Lo no seleccionado siempre se conserva. Incluir omite el mismo registro con igual ID y contenido; un ID con contenido distinto se añade con un ID nuevo, sin sobrescribir lo existente. Se mantienen los límites de 20.000 personas y 1.000 territorios. El esquema sigue siendo 2 y no requiere migración.

Todas las personas, encima de los territorios, permite regresar al listado general conservando la búsqueda y los filtros de grupos.

## Visibilidad por territorio (v2.15)

Tres controles laterales: Todo, Territorio y Personas. Todo oculta ambos cuando están visibles o parcialmente ocultos (ámbar). Solo cuando ambos están ocultos (rojo), muestra ambos. Territorio conserva `hidden`; Personas usa el booleano opcional `pointsHidden`. Las copias anteriores no requieren migración: la ausencia de `pointsHidden` significa puntos visibles. Ambos estados se guardan localmente y en las copias JSON.

La ocultación de personas afecta exclusivamente a los marcadores, etiquetas y agrupaciones del mapa. La lista y los conteos completos siguen disponibles; pulsar una persona oculta explica cómo mostrarla. En intersecciones o bordes compartidos, cualquier territorio con `pointsHidden` oculta la ubicación, sin duplicar personas. Sin territorio muestra la lista de personas fuera de todos los polígonos, independientemente de la visibilidad de estos. Exportar KML mantiene sus opciones explícitas y no elimina personas por estar ocultas en el mapa.

## Nombres de territorios (v2.17)

El botón global de etiqueta muestra/oculta los nombres de todos los territorios en el mapa. Es independiente del ojo de nombres de personas y no cambia polígonos, puntos ni conteos. Usa una clase CSS en el contenedor del mapa, de modo que también se aplica al crear, editar o importar territorios. Verde indica visible; rojo tachado indica oculto. La ayuda incluye ambos iconos.

La preferencia se guarda como booleano textual en localStorage (`termap-territory-labels-visible`), por dispositivo y origen, fuera de la copia de datos. Ausente, los nombres se muestran. Se sincroniza entre pestañas y los fallos de escritura se notifican sin bloquear la vista. No requiere migración ni cambia el JSON exportado. La retención de datos de 15 días sigue funcionando; esta preferencia visual no contiene personas ni territorios y se conserva.

## Exportar nombres (v2.18)

Exportar nombres abre un texto con Copiar y Descargar TXT (UTF-8 con BOM). Comparte exactamente el filtro de la lista: territorio seleccionado / Todas las personas / Sin territorio, grupos activos y búsqueda sin distinción de tildes o mayúsculas. La exportación agrupa por territorio y luego por los grupos activos, conserva el orden de territorios de la app y ordena alfabéticamente las personas. Omite secciones vacías y añade Sin territorio cuando corresponde. En un territorio seleccionado, se exporta únicamente su sección. Un nombre aparece en cada grupo y territorio al que pertenece; el total inicial cuenta personas únicas de la lista, no apariciones. Nombres iguales con distintos ID se conservan.

La visibilidad del mapa y la selección de casillas para eliminar no cambian el alcance de la lista. El botón queda deshabilitado en una lista vacía. Si el portapapeles no está disponible o se deniega el permiso, selecciona el texto para copiarlo manualmente; descargar TXT sigue disponible. No hay cambios en almacenamiento ni en el esquema de las copias.

## Abanico con separación (v2.19)

El abanico utiliza `spiderfyShapePositions` de MarkerCluster para buscar posiciones visuales con 48 px de separación, dentro del mapa y dando prioridad a huecos entre marcadores y agrupaciones visibles. Solo se abre un abanico a la vez. Desde v2.20, abrir o cerrar el abanico conserva la visibilidad elegida para las etiquetas de personas y territorios; no se ocultan automáticamente. Las fichas por clic siguen disponibles. Las etiquetas de las teselas del mapa no pueden moverse individualmente.

Es una distribución de mejor esfuerzo: si la vista se satura, hay más puntos que espacio disponible o el mapa cambia mientras el abanico sigue abierto, no puede garantizar ausencia completa de cruces. No se modifican las coordenadas guardadas, las agrupaciones por territorio ni las exportaciones.

## Lista plegable y etiquetas del abanico (v2.20)

El chevrón junto al título de la lista pliega/despliega los nombres y los controles de selección múltiple. La búsqueda, los filtros y los conteos permanecen disponibles. Plegar no modifica personas, puntos del mapa ni el alcance de Exportar nombres; el estado se conserva al cambiar de territorio o filtrar durante la vista actual. Al recargar se abre de nuevo. También se revierte la ocultación automática de etiquetas al abrir el abanico, manteniendo su separación entre puntos.

## Vista inicial por concentración (v2.21)

Al abrir o importar, el encuadre usa la mayor agrupación conectada de personas cuyos puntos están visibles según los territorios. Une ubicaciones a 5 km o menos y elige el componente con más personas (cuenta también quienes comparten ubicación). La búsqueda se hace con celdas espaciales sobre coordenadas esféricas, manejando el antimeridiano y evitando que ubicaciones duplicadas multipliquen el trabajo.

Incluye los límites de los territorios visibles que contienen personas de esa concentración. Si ningún componente reúne al menos dos personas, encuadra los territorios visibles; sin territorios usa los puntos disponibles. Sin datos conserva la vista de Cúcuta. Puntos remotos, datos, selección, filtros y exportaciones no cambian; tocar el nombre de una persona en la lista sigue acercando a su ubicación original. En empates se conserva la primera concentración según el orden de los datos. No requiere migración.

## Editar nombre y ubicación (v2.22)

Editar desde la lista o la ficha de una ubicación compartida permite cambiar nombre, grupos y ubicación de una persona por su ID. El nuevo nombre se valida (sin blancos, máximo 300 caracteres). Elegir ubicación en el mapa conserva el formulario sin guardar, centra la ubicación actual y permite tocar el nuevo lugar con la vista previa blanca. Cancelar ubicación, el pin activo o Esc vuelve al mismo formulario sin cambiar la ubicación pendiente. La longitud se normaliza al mundo principal.

Solo Guardar o Enter actualiza datos; cancelar el formulario no modifica estado ni coordenadas. Mover una persona que comparte ubicación conserva a sus compañeros; reconstruye agrupaciones, etiquetas y conteos territoriales. Moverla a un punto existente agrupa automáticamente esas personas. El duplicado sigue empezando como Publicador, en las coordenadas guardadas del original. El esquema y las copias siguen siendo compatibles; no hay migración.

## Zoom más preciso (v2.23)

Los controles +/−, doble clic y teclado usan `zoomDelta: 0.25` con el ajuste existente `zoomSnap: 0.25`. La rueda usa `wheelPxPerZoomLevel: 240` (cuatro veces el desplazamiento del valor anterior por nivel) para suavizar su respuesta. El gesto de dos dedos conserva los niveles fraccionarios al terminar. No se añaden controles ni se modifican los datos o el almacenamiento.

## Zoom en octavos (v2.24)

El ajuste mínimo y el paso de los controles pasan a `zoomSnap: 0.125` y `zoomDelta: 0.125`. La rueda usa `wheelPxPerZoomLevel: 480`, con la mitad de sensibilidad que v2.23. Sin cambios en los datos guardados.
