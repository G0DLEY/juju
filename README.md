# APEX RUN — Arcade Racing

A browser-based 3D arcade racer made with procedural geometry and Three.js. No build step, local assets, or paid models are required.

## Run with VS Code Live Server

1. Open this folder in Visual Studio Code.
2. Install the **Live Server** extension if needed.
3. Right-click `index.html` and choose **Open with Live Server**.
4. The game loads Three.js and the display fonts from their CDNs, so an internet connection is required.

> Open the page through Live Server (or another local HTTP server), not directly as a `file://` URL. Browser module imports are restricted when opened directly from disk.

## Controls

- **W** or **Up Arrow** — accelerate
- **S** or **Down Arrow** — brake, then reverse
- **A / D** or **Left / Right Arrow** — steer
- **Space** — handbrake
- **Restart** — restart the countdown and race

Complete three laps, race against three AI drivers, and keep clear of the track barriers. The game includes a follow camera, speedometer, lap and position HUD, race timer, countdown, and collision response.

## Notes

- The track, cars, trees, barriers, and lights are assembled from simple Three.js geometry.
- Three.js is imported as an ES module from jsDelivr. No npm install or build step is needed.
