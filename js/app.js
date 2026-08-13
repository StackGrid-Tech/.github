const STORAGE_KEY = "landhold-parcels-v1";
const COLORS = ["#c4e07a", "#7ad0e0", "#e0c47a", "#e07ab4", "#9b7ae0", "#7ae09b"];

const PALETTE = {
  fillOpacity: 0.28,
  weight: 3,
};

const map = L.map("map", {
  zoomControl: true,
  attributionControl: true,
}).setView([20, 0], 3);

const layers = {
  osm: L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap",
  }),
  topo: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
    maxZoom: 17,
    attribution: "&copy; OpenStreetMap, SRTM | &copy; OpenTopoMap",
  }),
  satellite: L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      maxZoom: 19,
      attribution: "Tiles &copy; Esri",
    }
  ),
};

layers.osm.addTo(map);

const drawn = L.featureGroup().addTo(map);
const draftLayer = L.layerGroup().addTo(map);

const els = {
  drawBtn: document.getElementById("draw-btn"),
  locateBtn: document.getElementById("locate-btn"),
  drawHint: document.getElementById("draw-hint"),
  parcelCount: document.getElementById("parcel-count"),
  totalArea: document.getElementById("total-area"),
  parcelList: document.getElementById("parcel-list"),
  liveArea: document.getElementById("live-area"),
  search: document.getElementById("place-search"),
  searchBtn: document.getElementById("search-btn"),
  searchResults: document.getElementById("search-results"),
  basemap: document.getElementById("basemap"),
  exportBtn: document.getElementById("export-btn"),
  importFile: document.getElementById("import-file"),
  dialog: document.getElementById("name-dialog"),
  nameForm: document.getElementById("name-form"),
  parcelName: document.getElementById("parcel-name"),
  dialogArea: document.getElementById("dialog-area"),
};

let parcels = loadParcels();
let drawing = false;
let draftPoints = [];
let previewLatLng = null;
let pendingRing = null;

function loadParcels() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveParcels() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(parcels));
}

function geodesicAreaM2(latlngs) {
  if (!latlngs || latlngs.length < 3) return 0;
  const d2r = Math.PI / 180;
  let area = 0;
  for (let i = 0; i < latlngs.length; i += 1) {
    const p1 = latlngs[i];
    const p2 = latlngs[(i + 1) % latlngs.length];
    area +=
      (p2.lng - p1.lng) *
      d2r *
      (2 + Math.sin(p1.lat * d2r) + Math.sin(p2.lat * d2r));
  }
  area = (area * 6378137.0 * 6378137.0) / 2.0;
  return Math.abs(area);
}

function toHectares(m2) {
  return m2 / 10000;
}

function formatHa(m2) {
  const ha = toHectares(m2);
  if (ha >= 100) return `${ha.toFixed(1)} ha`;
  if (ha >= 1) return `${ha.toFixed(2)} ha`;
  return `${ha.toFixed(4)} ha`;
}

function nextColor() {
  return COLORS[parcels.length % COLORS.length];
}

function ringFromLatLngs(latlngs) {
  return latlngs.map((p) => ({ lat: p.lat, lng: p.lng }));
}

function renderDraft() {
  draftLayer.clearLayers();
  if (!draftPoints.length) return;

  const pts = previewLatLng ? [...draftPoints, previewLatLng] : draftPoints;
  L.polyline(pts, {
    color: "#c4e07a",
    weight: 3,
    dashArray: "8 6",
  }).addTo(draftLayer);

  draftPoints.forEach((p, i) => {
    L.circleMarker(p, {
      radius: i === 0 ? 8 : 5,
      color: "#1a220f",
      weight: 2,
      fillColor: i === 0 ? "#fff" : "#c4e07a",
      fillOpacity: 1,
    }).addTo(draftLayer);
  });

  if (draftPoints.length >= 3) {
    L.polygon(pts, {
      color: "#c4e07a",
      weight: 0,
      fillColor: "#c4e07a",
      fillOpacity: 0.18,
    }).addTo(draftLayer);
  }
}

function updateLiveArea() {
  const pts =
    drawing && previewLatLng && draftPoints.length >= 2
      ? [...draftPoints, previewLatLng]
      : draftPoints;
  if (!drawing || pts.length < 3) {
    els.liveArea.hidden = true;
    return;
  }
  els.liveArea.hidden = false;
  els.liveArea.textContent = formatHa(geodesicAreaM2(pts));
}

function setDrawing(on) {
  drawing = on;
  draftPoints = [];
  previewLatLng = null;
  pendingRing = null;
  els.drawBtn.classList.toggle("active", on);
  els.drawBtn.textContent = on ? "Cancel drawing" : "Draw parcel";
  els.drawHint.hidden = !on;
  els.liveArea.hidden = true;
  map.getContainer().style.cursor = on ? "crosshair" : "";
  if (on) map.doubleClickZoom.disable();
  else map.doubleClickZoom.enable();
  draftLayer.clearLayers();
}

function closeDraft() {
  if (draftPoints.length < 3) return;
  pendingRing = ringFromLatLngs(draftPoints);
  const m2 = geodesicAreaM2(pendingRing);
  els.dialogArea.textContent = `Area: ${formatHa(m2)}`;
  els.parcelName.value = `Parcel ${parcels.length + 1}`;
  els.dialog.showModal();
}

function addParcel(name, ring, color) {
  const parcel = {
    id: crypto.randomUUID(),
    name: name.trim() || `Parcel ${parcels.length + 1}`,
    ring,
    color: color || nextColor(),
  };
  parcels.push(parcel);
  saveParcels();
  renderParcels();
  fitParcel(parcel);
}

function fitParcel(parcel) {
  const layer = drawn.getLayers().find((l) => l.parcelId === parcel.id);
  if (layer) map.fitBounds(layer.getBounds().pad(0.2));
}

function renderParcels() {
  drawn.clearLayers();
  parcels.forEach((parcel) => {
    const poly = L.polygon(parcel.ring, {
      color: parcel.color,
      weight: PALETTE.weight,
      fillColor: parcel.color,
      fillOpacity: PALETTE.fillOpacity,
    }).addTo(drawn);
    poly.parcelId = parcel.id;
    const m2 = geodesicAreaM2(parcel.ring);
    poly.bindPopup(`<strong>${escapeHtml(parcel.name)}</strong><br>${formatHa(m2)}`);
  });

  els.parcelCount.textContent = String(parcels.length);
  const total = parcels.reduce((sum, p) => sum + geodesicAreaM2(p.ring), 0);
  els.totalArea.textContent = formatHa(total);

  if (!parcels.length) {
    els.parcelList.innerHTML =
      '<li class="empty">No parcels yet. Draw a boundary on the map.</li>';
    return;
  }

  els.parcelList.innerHTML = parcels
    .map((p) => {
      const ha = formatHa(geodesicAreaM2(p.ring));
      return `<li class="parcel-card" data-id="${p.id}">
        <header>
          <span class="swatch" style="background:${p.color}"></span>
          <h3>${escapeHtml(p.name)}</h3>
        </header>
        <p class="area">${ha}</p>
        <footer>
          <button type="button" data-act="focus">Zoom</button>
          <button type="button" data-act="rename">Rename</button>
          <button type="button" class="danger" data-act="delete">Delete</button>
        </footer>
      </li>`;
    })
    .join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function nearFirst(latlng) {
  if (draftPoints.length < 3) return false;
  return map.latLngToLayerPoint(latlng).distanceTo(map.latLngToLayerPoint(draftPoints[0])) < 14;
}

map.on("click", (e) => {
  if (!drawing) return;
  if (nearFirst(e.latlng)) {
    closeDraft();
    return;
  }
  draftPoints.push(e.latlng);
  renderDraft();
  updateLiveArea();
});

map.on("dblclick", (e) => {
  if (!drawing) return;
  L.DomEvent.stop(e);
  closeDraft();
});

map.on("mousemove", (e) => {
  if (!drawing || !draftPoints.length) return;
  previewLatLng = e.latlng;
  renderDraft();
  updateLiveArea();
});

document.addEventListener("keydown", (e) => {
  if (!drawing) return;
  if (e.key === "Escape") setDrawing(false);
  if ((e.key === "Backspace" || e.key === "Delete") && draftPoints.length) {
    e.preventDefault();
    draftPoints.pop();
    renderDraft();
    updateLiveArea();
  }
  if (e.key === "Enter") closeDraft();
});

els.drawBtn.addEventListener("click", () => setDrawing(!drawing));
els.locateBtn.addEventListener("click", () => {
  map.locate({ setView: true, maxZoom: 16 });
});

map.on("locationfound", (e) => {
  L.circleMarker(e.latlng, {
    radius: 7,
    color: "#fff",
    fillColor: "#4aa3ff",
    fillOpacity: 1,
    weight: 2,
  })
    .addTo(map)
    .bindPopup("You are here")
    .openPopup();
});

map.on("locationerror", () => {
  window.alert("Could not read your location. Check browser permissions.");
});

els.basemap.addEventListener("change", () => {
  Object.values(layers).forEach((layer) => map.removeLayer(layer));
  layers[els.basemap.value].addTo(map);
});

async function searchPlace(query) {
  els.searchResults.hidden = true;
  els.searchResults.innerHTML = "";
  if (!query.trim()) return;
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "6");
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Search failed");
  const results = await res.json();
  if (!results.length) {
    els.searchResults.hidden = false;
    els.searchResults.innerHTML = "<li><button type='button' disabled>No places found</button></li>";
    return;
  }
  els.searchResults.hidden = false;
  els.searchResults.innerHTML = results
    .map(
      (r) =>
        `<li><button type="button" data-lat="${r.lat}" data-lon="${r.lon}">${escapeHtml(
          r.display_name
        )}</button></li>`
    )
    .join("");
}

els.searchBtn.addEventListener("click", () => searchPlace(els.search.value).catch(() => {
  window.alert("Place search is unavailable right now.");
}));
els.search.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    searchPlace(els.search.value).catch(() => {
      window.alert("Place search is unavailable right now.");
    });
  }
});
els.searchResults.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-lat]");
  if (!btn) return;
  map.setView([Number(btn.dataset.lat), Number(btn.dataset.lon)], 15);
  els.searchResults.hidden = true;
});

els.parcelList.addEventListener("click", (e) => {
  const card = e.target.closest(".parcel-card");
  const act = e.target.closest("button")?.dataset.act;
  if (!card || !act) return;
  const parcel = parcels.find((p) => p.id === card.dataset.id);
  if (!parcel) return;
  if (act === "focus") fitParcel(parcel);
  if (act === "rename") {
    const name = window.prompt("Parcel name", parcel.name);
    if (name != null && name.trim()) {
      parcel.name = name.trim();
      saveParcels();
      renderParcels();
    }
  }
  if (act === "delete" && window.confirm(`Delete “${parcel.name}”?`)) {
    parcels = parcels.filter((p) => p.id !== parcel.id);
    saveParcels();
    renderParcels();
  }
});

els.nameForm.addEventListener("submit", (e) => {
  const submitter = e.submitter?.value || "cancel";
  if (submitter === "save" && pendingRing) {
    addParcel(els.parcelName.value, pendingRing);
  }
  pendingRing = null;
  setDrawing(false);
});

els.exportBtn.addEventListener("click", () => {
  const geojson = {
    type: "FeatureCollection",
    features: parcels.map((p) => ({
      type: "Feature",
      properties: { id: p.id, name: p.name, color: p.color, hectares: toHectares(geodesicAreaM2(p.ring)) },
      geometry: {
        type: "Polygon",
        coordinates: [[...p.ring.map((c) => [c.lng, c.lat]), [p.ring[0].lng, p.ring[0].lat]]],
      },
    })),
  };
  const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "landhold-parcels.geojson";
  a.click();
  URL.revokeObjectURL(a.href);
});

els.importFile.addEventListener("change", async () => {
  const file = els.importFile.files[0];
  els.importFile.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const features = data.type === "FeatureCollection" ? data.features : [data];
    features.forEach((f) => {
      if (!f?.geometry || f.geometry.type !== "Polygon") return;
      const coords = f.geometry.coordinates[0];
      const ring = coords.slice(0, -1).map(([lng, lat]) => ({ lat, lng }));
      if (ring.length < 3) return;
      addParcel(f.properties?.name || "Imported parcel", ring, f.properties?.color);
    });
  } catch {
    window.alert("Could not import that file. Use GeoJSON polygons.");
  }
});

renderParcels();
if (parcels.length) {
  map.fitBounds(drawn.getBounds().pad(0.15));
}
