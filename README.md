# Landhold

A small web app for tracing land you own on a free map and seeing the area in hectares.

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080
```

Then visit http://localhost:8080.

## How to use

1. Search for a place or jump to your location.
2. Choose **Draw parcel** and click along the boundary.
3. Close the shape by double-clicking, pressing Enter, or clicking the first point.
4. Name the parcel. Area is stored locally in the browser.

Basemaps: OpenStreetMap, OpenTopoMap, and Esri World Imagery. Place search uses OpenStreetMap Nominatim. Export and import GeoJSON to back up parcels.
