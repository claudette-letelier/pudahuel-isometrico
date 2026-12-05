# Pudahuel Isométrica

Maqueta isométrica interactiva de la comuna de **Pudahuel** (Región Metropolitana, Chile), recortada por su límite comunal: el casco de Las Barrancas, las poblaciones, la industria, el aeropuerto, el valle agrícola, los cerros del poniente y la Laguna Carén. Ubica instituciones, colegios, lugares de memoria e hitos de la ciudad sobre datos reales, sin base de datos y sin instalar nada.

**Verla en línea:** [claudette-letelier.github.io/pudahuel-isometrico](https://claudette-letelier.github.io/pudahuel-isometrico/)

Sigue la metodología y la estética de [Talca Isométrica](https://github.com/eduramirezh/talca-isometrica), que sirve de referencia visual y técnica.

## Qué tiene

- **122 lugares** en 8 capas (tribunales, notarial y registral, orden y seguridad, gobierno local, cultura, colegios, historia, hitos de la ciudad), cada uno con ficha, dirección y fuente, y un enlace propio (`#municipalidad`, `#plaza`…).
- **Recorridos** (el casco de Las Barrancas, iglesias y cementerio, la comuna de hoy) y **9 sectores** para revisar la maqueta por partes (`#sector-casco`, `#sector-cerros`…).
- **~62.000 edificios:** huellas de OpenStreetMap y de Microsoft Global ML Building Footprints, y casas generadas frente a la calle donde el censo muestra viviendas y no hay huella.
- **Barrios** con techos y patios según su tipo (casco antiguo, población, villa), calles con veredas, pasos de cebra y autos estacionados, árboles de vereda y usos de suelo (canchas, estadio, parques, el persa de Teniente Cruz).
- **Hitos modelados a mano** en el casco y en Pudahuel Sur: la Plaza de Armas, Bomberos, colegios, el CESFAM Gustavo Molina, la esquina de La Estrella con Laguna Sur y otros (`js/hitos.js`).
- **Casas pareadas en Pudahuel Sur:** hileras de casas gemelas de dos pisos en lotes de 6 m frente a cada calle, con su cajón de madera, cobertizo y reja (`js/pareadas.js`).
- **Relieve real** con exageración logarítmica, y la cobertura de CONAF y la pendiente pintadas sobre él: pradera en el llano, matorral y bosque en las laderas.
- **Vistas:** pixel art al acercarse, modo noche, giro en 90°, nombres de calles y diseño para móvil.

## Ver en local

La página pide sus datos con `fetch`, así que necesita un servidor estático (desde `file://` no carga):

```bash
python -m http.server 8765
```

y abrir <http://localhost:8765>. Los datos procesados ya están en `data/`; no hace falta correr el pipeline para verla ni para cambiar el dibujo.

**Controles:** arrastrar para mover, rueda o pellizco para acercar; flechas para mover, `+` y `−` para el zoom, `Q` y `E` para girar, `N` para volver al norte, `Esc` para cerrar la ficha.

## Estructura

```
index.html              la página
css/styles.css          estilos de la interfaz
js/app.js               interfaz: capas, fichas, recorridos, sectores y enlaces (#id)
js/map.js               el motor (three.js r128, cámara ortográfica): relieve, manzanas, calles, edificios, árboles, pines
js/hitos.js             hitos modelados a mano en el casco y en Pudahuel Sur
js/pareadas.js          casas pareadas de Pudahuel Sur, en lotes a lo largo de cada manzana
vendor/three.min.js     three.js r128
data/scene.json         la escena: límite, relieve, manzanas, calles, edificios, casas, cobertura, árboles
data/places.json        capas, lugares, recorridos y sectores (las fichas se corrigen aquí)
data/usos.json          usos de suelo del casco (canchas, estadio, skatepark, parques)
pipeline/               arma data/scene.json desde las fuentes (Python, biblioteca estándar)
scripts/                satelite.py (revisión satelital de un spot) y los que arman data/places.json, data/city.json y data/usos.json desde OpenStreetMap
```

El sistema de coordenadas tiene su origen en la Plaza de Armas de Pudahuel, en metros, con x al este e y al norte (`loc()` en `pipeline/build_scene.py`).

## Regenerar los datos

Las fuentes crudas van en `data/raw/` (no versionado):

```bash
python scripts/build_city.py      # OpenStreetMap vía Overpass -> data/city.json, data/places.json
python pipeline/fetch_cover.py    # CONAF 2019 y áreas verdes MINVU–INE -> data/raw/cl/
python pipeline/fetch_ml.py       # huellas de Microsoft -> data/raw/
python pipeline/fetch_rural.py    # invernaderos, potreros y canteras de OSM -> data/raw/rural.json
python pipeline/build_scene.py    # todo lo anterior + censo + relieve -> data/scene.json
python scripts/build_usos.py      # usos de suelo del casco -> data/usos.json
```

Al cambiar `js/` o `data/`, sube los números de versión (`?v=`) de `index.html` y `js/app.js` para que el navegador no use la copia anterior.

## Fuentes

- **Manzanas:** Censo de Población y Vivienda 2017, Instituto Nacional de Estadísticas (vía jiboncom/chile_geojson), más las manzanas con viviendas del Censo 2024 (INE, CC BY-SA 4.0). Comuna 13124.
- **Calles, parques, agua, vía férrea, aeropuerto, huellas de edificios y límite comunal:** © colaboradores de OpenStreetMap, ODbL.
- **Huellas por satélite:** Microsoft Global ML Building Footprints, ODbL.
- **Relieve:** SRTM de 1 segundo de arco (tesela S34W071), Terrain Tiles de AWS; modelo de superficie abierto y suavizado, y exagerado en la maqueta.
- **Campo y cerros:** Catastro de Uso de Suelo y Vegetación de CONAF, Región Metropolitana, 2019. **Plazas:** Catastro Nacional de Áreas Verdes 2023, MINVU–INE.
- **Fichas:** Municipalidad de Pudahuel, SERNAC, directorio de notarías, Servicio de Registro Civil y Plan Municipal de Cultura 2024–2027.

Si una ficha está mal, el dato se corrige en `data/places.json`.
