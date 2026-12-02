# RIMOWA Power Cabin · Interactive 3D concept

An interactive 3D model of the **RIMOWA Power Cabin**, our Group 5 innovation for Marketing Management at IE University. The concept is a luxury cabin case built around one removable 99 Wh battery that comes out in five seconds.

![The Power Cabin in the 3D viewer](docs/preview.jpg)

## What you can do

- **Explore**: rotate and zoom the case, then click any part (or its number) to see what it does. The ten components are the grooved shell, the Power Module, the eject button, the wireless charging pad, the USB-C ports, the telescopic handle, the wheels, the TSA locks, the corner guards and the side handle.
- **Colours and editions**: switch between the **Original** (anodised aluminium, €1,490) and the **Essential** (polycarbonate, €990), each in four colours.
- **Exploded view**: pull the case apart with a slider to see how the parts fit together. You can also extend the telescopic handle.
- **How it works**: a five-step animated walkthrough:
  1. charging a phone and other devices,
  2. ejecting the module in five seconds,
  3. putting it in the security tray,
  4. using it in the seat pocket,
  5. clicking it back in.
- **Specs**: the key figures from our marketing plan.

![The how-it-works walkthrough](docs/how-it-works.jpg)

## Run it

Download or clone the repo, then open `index.html` in Chrome, Edge, Firefox or Safari. There is nothing to install or build.

The model is generated in code with WebGL 2, so the project has no libraries, no 3D files and no build step.

## Put it online with GitHub Pages

1. Create a new public repository on GitHub, for example `rimowa-power-cabin`.
2. Upload everything in this folder: `index.html`, `style.css`, `.nojekyll`, `README.md`, and the `src` and `docs` folders. Keep the folder structure as it is. To upload in the browser, use **Add file → Upload files** and drag the files and folders in.
3. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, then **Save**.
4. After a minute or two, your site is live at `https://<your-username>.github.io/rimowa-power-cabin/`.

Tip for the presentation: add `#how` to the end of the link to open straight into the how-it-works walkthrough.

## Project structure

```
index.html        page layout and side panel
style.css         styling, in our presentation colours
src/math.js       matrix and vector helpers
src/geometry.js   procedural shapes (rounded boxes, cylinders)
src/renderer.js   WebGL 2 renderer: metal and plastic shading, grooves, shadows, click picking
src/model.js      the Power Cabin itself: parts, sizes, editions and colours
src/app.js        camera, animations, how-it-works steps and the panel
docs/             screenshots for this README
```

To change a colour, a price or a component description, edit `src/model.js`. To change the walkthrough text, edit the `STEPS` list in `src/app.js`.

## Credits

Concept by Group 5: Mikel Dalle, Luca Niedrau, Marc Antonius, Youri Leclercq, Jose Prieto, Anton Form, Alan Nomdedeu.

This is a student concept for a university course. It is not affiliated with, endorsed by or connected to RIMOWA or LVMH. RIMOWA is a trademark of its owner. The 3D model is a simplified visualisation, not a real product design.
