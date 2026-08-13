# Landhold

A small web app for tracing land you own on a free map and seeing the area in hectares.

## Hosted app

Use it here (served from this public GitHub branch):

**https://raw.githack.com/StackGrid-Tech/.github/cursor/land-ownership-map-fe55/index.html**

GitHub Pages is not enabled on this repository (admin access is required). After Pages is turned on in **Settings → Pages** (Deploy from a branch, `/` root), the app can also live at `https://stackgrid-tech.github.io/.github/`.

## Run locally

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
