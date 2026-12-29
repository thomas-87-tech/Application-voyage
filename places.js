// Carte des étapes (Leaflet + OpenFreeMap). Utilise state, persist, render, esc, uid d'app.js.
let map, markers, route;
const searchForm = document.getElementById("place-search");
const results = document.getElementById("place-results");
const status = document.getElementById("place-status");

if (window.L && window.maplibregl && L.maplibreGL) {
  map = L.map("map").setView([46.6, 2.4], 5);
  map.setMaxZoom(19);
  // Fond de carte OpenFreeMap : gratuit et sans clé.
  L.maplibreGL({ style: "https://tiles.openfreemap.org/styles/liberty" }).addTo(map);
  map.attributionControl.addAttribution('<a href="https://openfreemap.org">OpenFreeMap</a> &copy; OpenMapTiles, données &copy; OpenStreetMap');
  route = L.polyline([], { color: "#b85c38", weight: 2, dashArray: "6 6" }).addTo(map);
  markers = L.layerGroup().addTo(map);
  map.on("click", (e) => {
    const name = window.prompt("Nom de cette étape ?");
    if (name && name.trim()) addPlace(name.trim(), e.latlng.lat, e.latlng.lng);
  });
} else {
  status.textContent = "La carte n’a pas pu se charger. Vérifiez la connexion internet.";
}

function addPlace(name, lat, lng) {
  state.places.push({ id: uid(), name, lat: Number(lat), lng: Number(lng), nights: 1 });
  persist();
  render();
}

function renderPlaces() {
  const list = state.places;
  const total = list.reduce((sum, p) => sum + p.nights, 0);
  const { start, end } = state.trip;
  const expected = start && end ? Math.round((new Date(end) - new Date(start)) / 86400000) : null;
  document.getElementById("nights-total").textContent = !list.length ? ""
    : `${total} nuit${total > 1 ? "s" : ""} prévue${total > 1 ? "s" : ""}` +
      (expected > 0 ? ` sur ${expected}` : "");
  document.getElementById("places").innerHTML = list.length
    ? list.map((p, i) => `
      <li class="item">
        <div class="item-title">${i + 1}. ${esc(p.name)}</div>
        <div class="place-actions">
          <input type="number" min="0" max="365" value="${p.nights}" data-nights="${esc(p.id)}" aria-label="Nuits à ${esc(p.name)}"> nuit(s)
          ${removeButton("places", p.id)}
        </div>
      </li>`).join("")
    : `<li class="empty">Cherchez un lieu ou cliquez sur la carte pour ajouter une étape.</li>`;

  if (!map) return;
  markers.clearLayers();
  list.forEach((p, i) => {
    const icon = L.divIcon({ className: "pin", html: `<span>${i + 1} · ${p.nights} 🌙</span>`, iconSize: [0, 0] });
    L.marker([p.lat, p.lng], { icon, draggable: true, title: p.name })
      .bindTooltip(esc(p.name), { direction: "top", offset: [0, -14] })
      .on("dragend", (e) => {
        const pos = e.target.getLatLng();
        p.lat = pos.lat;
        p.lng = pos.lng;
        persist();
        renderPlaces();
      })
      .addTo(markers);
  });
  route.setLatLngs(list.map((p) => [p.lat, p.lng]));
}

function fitMap() {
  if (!map) return;
  map.invalidateSize();
  if (state.places.length) map.fitBounds(state.places.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 10 });
}

document.getElementById("places").addEventListener("change", (e) => {
  const place = state.places.find((p) => p.id === e.target.dataset.nights);
  if (!place) return;
  place.nights = Math.max(0, parseInt(e.target.value, 10) || 0);
  persist();
  renderPlaces();
});

searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  results.innerHTML = "";
  status.textContent = "Recherche…";
  try {
    const q = encodeURIComponent(searchForm.q.value.trim());
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=fr&q=${q}`);
    if (!res.ok) throw new Error(res.status);
    const found = await res.json();
    status.textContent = found.length ? "Choisissez le bon résultat :" : "Aucun lieu trouvé.";
    found.forEach((f) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ghost result";
      button.textContent = f.display_name;
      button.onclick = () => {
        addPlace(f.display_name.split(",")[0], f.lat, f.lon);
        results.innerHTML = status.textContent = "";
        searchForm.reset();
        fitMap();
      };
      results.append(button);
    });
  } catch {
    status.textContent = "Recherche impossible pour le moment. Vous pouvez cliquer sur la carte.";
  }
});

document.querySelectorAll(".phase").forEach((button) => {
  button.addEventListener("click", () => { if (button.dataset.phase === "avant") fitMap(); });
});

renderPlaces();
if (state.phase === "avant") fitMap();
