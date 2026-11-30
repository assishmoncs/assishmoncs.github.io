# Assishmon C S — Spatial Systems & 3D Engineering Portfolio

A static engineering portfolio with a full-viewport WebGL background. Native scrolling moves the camera through folded ribbons, circuit routes, equipment frames, braided strands, exploded layers, and outgoing wavefronts. Project selection highlights corresponding switching nodes. HTML content uses CSS view timelines for perspective entrances and exits.

The scene includes a pause control, reduced-motion compositions, a shaded Canvas 2D fallback, and a static poster. The site includes interactive previews for nine projects and light and dark themes.

Domain: [assishmoncs.tech](https://assishmoncs.tech)

## File Structure

```text
portfolio/
├── CNAME
├── index.html
├── README.md
├── assets/
│   ├── favicon.ico
│   ├── profile.png
│   ├── resume.pdf
│   └── signal-field.webp
├── css/
│   └── style.css
├── data/
│   └── projects.json
├── js/
│   ├── main.js
│   ├── scene-geometry.js
│   ├── scene-renderer.js
│   ├── scene.js
│   └── theme.js
└── scripts/
    ├── check.mjs
    ├── render-projects.mjs
    └── serve.mjs
```

## Local Preview & Verification

```sh
node scripts/render-projects.mjs
node scripts/check.mjs
node scripts/serve.mjs
```

Visit `http://127.0.0.1:8000` to preview locally. No build step or package installation is required for static hosting on GitHub Pages.
