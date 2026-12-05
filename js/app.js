import { IsoMap, PIN_COLORS } from "./map.js?v=54";

const canvas = document.querySelector("#map");
const map = new IsoMap(canvas);
window.__map = map; // for debugging from the console (focus, carCount…), like Talca's __look
const statusEl = document.querySelector("#status");
const scaleEl = document.querySelector("#scale");
const layersEl = document.querySelector("#layers");
const toursEl = document.querySelector("#tours");
const card = document.querySelector("#card");
const search = document.querySelector("#q");

const state = {
  catalog: null,
  enabled: new Set(),
  query: "",
  tab: "lugares",
};

map.onSelect = (id) => showPlace(id, true);

function foldAccents(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function placesOf(layerId) {
  return state.catalog.places.filter((place) => place.layer === layerId);
}

function visiblePlaces() {
  const query = foldAccents(state.query.trim());
  return state.catalog.places.filter((place) => {
    if (!state.enabled.has(place.layer)) return false;
    if (!query) return true;
    return foldAccents(`${place.name} ${place.address} ${place.summary}`).includes(query);
  });
}

function renderLayers() {
  const query = state.query.trim();
  const groups = [];
  for (const layer of state.catalog.layers) {
    const items = placesOf(layer.id).filter((place) => {
      if (!query) return true;
      return foldAccents(`${place.name} ${place.address} ${place.summary}`).includes(foldAccents(query));
    });
    if (!items.length) continue;
    let group = groups.find((item) => item.name === layer.group);
    if (!group) {
      group = { name: layer.group, layers: [] };
      groups.push(group);
    }
    group.layers.push({ layer, items });
  }

  layersEl.replaceChildren();
  for (const group of groups) {
    const label = document.createElement("p");
    label.className = "group-label";
    label.textContent = group.name;
    layersEl.append(label);
    for (const { layer, items } of group.layers) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `layer${state.enabled.has(layer.id) ? " is-on" : ""}`;
      button.style.setProperty("--cc", PIN_COLORS[layer.id] || "#2F6F62");
      button.innerHTML = `<span><i class="dot" aria-hidden="true"></i>${layer.name}</span><span class="count">${items.length}</span>`;
      button.setAttribute("aria-pressed", String(state.enabled.has(layer.id)));
      button.addEventListener("click", () => {
        if (state.enabled.has(layer.id)) state.enabled.delete(layer.id);
        else state.enabled.add(layer.id);
        syncMap();
        renderLayers();
      });
      layersEl.append(button);
      if (!state.enabled.has(layer.id)) continue;
      for (const place of items) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = `place${map.selected === place.id ? " is-on" : ""}`;
        row.innerHTML = `<strong>${place.name}</strong><span>${place.address}</span>`;
        row.addEventListener("click", () => showPlace(place.id, true));
        layersEl.append(row);
      }
    }
  }
  if (!groups.length) {
    const empty = document.createElement("p");
    empty.className = "fine";
    empty.textContent = "Ningún lugar coincide con esa búsqueda.";
    layersEl.append(empty);
  }
}

function toGrid(lon, lat) {
  const [lon0, lat0] = map.city.origin;
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return [(lon - lon0) * kx, (lat - lat0) * 110950];
}

function renderTours() {
  toursEl.replaceChildren();
  const sectorLabel = document.createElement("p");
  sectorLabel.className = "group-label";
  sectorLabel.textContent = "Sectores";
  toursEl.append(sectorLabel);
  for (const sector of state.catalog.sectors || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tour";
    button.dataset.sector = sector.id;
    button.innerHTML = `<strong>${sector.name}</strong><span>${sector.summary}</span>`;
    button.addEventListener("click", () => openSector(sector));
    toursEl.append(button);
  }
  const tourLabel = document.createElement("p");
  tourLabel.className = "group-label";
  tourLabel.textContent = "Recorridos";
  toursEl.append(tourLabel);
  for (const tour of state.catalog.tours) {
    const stops = tour.stops
      .map((id) => state.catalog.places.find((place) => place.id === id))
      .filter(Boolean);
    if (!stops.length) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tour";
    button.innerHTML = `<strong>${tour.name}</strong><span>${tour.summary}</span>`;
    button.addEventListener("click", () => startTour(stops, tour.box));
    toursEl.append(button);
  }
}

let tourStops = [];
let tourIndex = 0;

function openSector(sector) {
  showPlace(null, false);
  const [x, y] = toGrid(sector.lon, sector.lat);
  map.focus(x, y, sector.zoom);
  map.setOutline(sector.box || null);
  history.replaceState(null, "", `#sector-${sector.id}`);
  for (const button of toursEl.querySelectorAll("[data-sector]")) {
    button.classList.toggle("is-on", button.dataset.sector === sector.id);
  }
}

function startTour(stops, box, index = 0) {
  tourStops = stops;
  tourIndex = Math.max(0, Math.min(stops.length - 1, index));
  map.setOutline(box || null);
  openStop();
}

function stepTour(delta) {
  const next = tourIndex + delta;
  if (next < 0 || next >= tourStops.length) return;
  tourIndex = next;
  openStop();
}

function syncTourControls(id) {
  const index = tourStops.findIndex((stop) => stop.id === id);
  const box = document.querySelector("#card-tour");
  box.hidden = index < 0;
  if (index < 0) return;
  tourIndex = index;
  document.querySelector("#tour-pos").textContent = `${index + 1} de ${tourStops.length}`;
  document.querySelector("#tour-prev").disabled = index === 0;
  document.querySelector("#tour-next").disabled = index === tourStops.length - 1;
}

document.querySelector("#tour-prev").addEventListener("click", () => stepTour(-1));
document.querySelector("#tour-next").addEventListener("click", () => stepTour(1));

function openStop() {
  const place = tourStops[tourIndex];
  if (!place) return;
  state.enabled.add(place.layer);
  showPlace(place.id, true);
}

function showPlace(id, move) {
  map.select(id);
  if (!id) {
    card.hidden = true;
    history.replaceState(null, "", location.pathname + location.search);
    renderLayers();
    return;
  }
  const place = state.catalog.places.find((item) => item.id === id);
  if (!place) return;
  for (const button of toursEl.querySelectorAll("[data-sector]")) button.classList.remove("is-on");
  state.enabled.add(place.layer);
  document.querySelector("#card-kicker").textContent = state.catalog.layers.find((layer) => layer.id === place.layer)?.name || "";
  document.querySelector("#card-title").textContent = place.name;
  document.querySelector("#card-address").textContent = place.address;
  document.querySelector("#card-summary").textContent = place.summary;
  document.querySelector("#card-source").textContent = `Fuente: ${place.source}`;
  card.hidden = false;
  syncTourControls(place.id);
  if (move) map.focus(place.x, place.y, Math.max(map.cam.zoom, 5));
  history.replaceState(null, "", `#${place.id}`);
  syncMap();
  renderLayers();
}

function syncMap() {
  map.setPlaces(state.catalog.places, state.enabled);
  scaleEl.textContent = map.scaleLabel();
}

function setTab(name) {
  state.tab = name;
  for (const button of document.querySelectorAll(".tab")) {
    const on = button.dataset.tab === name;
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-selected", String(on));
  }
  for (const view of ["lugares", "recorridos", "acerca"]) {
    document.querySelector(`#view-${view}`).hidden = view !== name;
  }
}

function frame() {
  if (map.dirty) {
    map.draw();
    if (state.catalog) {
      scaleEl.textContent = map.scaleLabel();
    }
  }
  requestAnimationFrame(frame);
}

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => setTab(button.dataset.tab));
});
document.querySelector("#fold").addEventListener("click", () => {
  document.querySelector("#panel").classList.toggle("is-folded");
  requestAnimationFrame(() => map.resize());
});
search.addEventListener("input", () => {
  state.query = search.value;
  renderLayers();
});
document.querySelector("#card-close").addEventListener("click", () => showPlace(null, false));
document.querySelector("#north").addEventListener("click", () => map.resetNorth());
document.querySelector("#zoom-in").addEventListener("click", () => map.zoomBy(1.25));
document.querySelector("#zoom-out").addEventListener("click", () => map.zoomBy(0.8));
document.querySelector("#rot-l").addEventListener("click", () => map.rotate(-1));
document.querySelector("#rot-r").addEventListener("click", () => map.rotate(1));
document.querySelector("#night").addEventListener("click", (event) => {
  map.night = !map.night;
  event.currentTarget.setAttribute("aria-pressed", String(map.night));
  map.dirty = true;
});
document.querySelector("#labels").addEventListener("click", (event) => {
  map.labels = !map.labels;
  event.currentTarget.setAttribute("aria-pressed", String(map.labels));
  map.dirty = true;
});

window.addEventListener("keydown", (event) => {
  if (event.target.matches("input, textarea")) return;
  if (event.key === "ArrowUp") map._pan(0, -70);
  if (event.key === "ArrowDown") map._pan(0, 70);
  if (event.key === "ArrowLeft") map._pan(-70, 0);
  if (event.key === "ArrowRight") map._pan(70, 0);
  if (event.key === "+" || event.key === "=") map.zoomBy(1.2);
  if (event.key === "-" || event.key === "_") map.zoomBy(0.84);
  if (event.key === "q" || event.key === "Q") map.rotate(-1);
  if (event.key === "e" || event.key === "E") map.rotate(1);
  if (event.key === "Escape") showPlace(null, false);
  if (event.key === "n" || event.key === "N") map.resetNorth();
});

window.addEventListener("resize", () => map.resize());
map.resize();
frame();

const [city, catalog, usos] = await Promise.all([
  fetch("data/scene.json?v=2").then((response) => response.json()),
  fetch("data/places.json?v=6").then((response) => response.json()),
  fetch("data/usos.json?v=1").then((response) => response.json()).catch(() => []),
]);
city.usos = usos;

state.catalog = catalog;
for (const layer of catalog.layers) {
  if (!layer.off) state.enabled.add(layer.id);
}
map.setCity(city);
const rotParam = Number(new URLSearchParams(location.search).get("rot"));
if (rotParam) map.rotate(rotParam);
syncMap();
renderLayers();
renderTours();
statusEl.textContent = `${city.meta.buildings.toLocaleString("es-CL")} edificios · censos 2017 y 2024, SRTM y OpenStreetMap`;
const hash = location.hash.replace("#", "");
const sector = hash.startsWith("sector-")
  ? (catalog.sectors || []).find((item) => item.id === hash.slice(7))
  : null;
const tourHash = hash.match(/^recorrido-(.+?)(?:-(\d+))?$/);
const tour = tourHash ? (catalog.tours || []).find((item) => item.id === tourHash[1]) : null;
if (tour) {
  setTab("recorridos");
  const stops = tour.stops.map((id) => catalog.places.find((place) => place.id === id)).filter(Boolean);
  startTour(stops, tour.box, tourHash[2] ? Number(tourHash[2]) - 1 : 0);
} else if (sector) {
  setTab("recorridos");
  openSector(sector);
} else if (hash) {
  showPlace(hash, true);
}
