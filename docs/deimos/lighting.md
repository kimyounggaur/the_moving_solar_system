# D07 — 같은 지형, 다른 빛

## Reproducible educational scene

`src/exploration/deimos-lighting-scene.json` is the coordinate/renderer manifest. The local WebP pair is the default WebGL-independent view; neither image is a direct flight photograph. Rebuild using `python scripts/prepare-deimos-lighting.py` with numpy, scipy, Pillow.

* Geometry source: NASA PDS dataset EAR-A-5-DDR-SHAPE-MODELS-V2.1, Viking shape product SHAPE-M2DEIMOS-200202 (5° planetocentric samples). Native shape version: `thomas-pds-v2.1-shape-m2deimos-200202:mesh-1`. A smooth interpolation of that grid and fixed teaching relief are used for the close-up.
* Geographic reference: IAU/USGS [Voltaire](https://planetarynames.wr.usgs.gov/Feature/6431), 22°N, 3.5°W (planetographic), nominal diameter 1.90 km. PDS coordinates are planetocentric. The nominal center anchors a teaching example; neither the crater depth, rim height nor exact map correspondence is measured. Distractor basin/ridge are modeled examples, not additional named craters. The real shape's 5° resolution does not justify treating these as precise reconstructions.
* Orthographic camera: 18°N, 3.5°W view direction, 5.6 km width. Fixed 720×720 image dimensions. Body axes +Y north, −X sub-Mars, −Z west at prime meridian. The projected target uses the normalized screen coordinates and body-fixed XYZ (km) in the manifest; both images use the same coordinates and geometric match region. The actual photograph pair is not precision registered or scored.
* A = normalize(−0.8, 0.4, 0.5); B = normalize(0.8, 0.4, 0.5); basis is screen right, screen up and surface-to-camera. Camera, relief, material color, light energy, ambient, gamma, shadow calculation and output dimensions are fixed. The renderer calculates shape normals and height-buffer occlusion using the same geometry. No baked observation shadows.
* The mouse/touch choice uses normalized coordinates and matching radius with 14 CSS px tolerance capped at 8% of image width. Named candidate selection gives the same fixed geometric outcome via keyboard, touchscreen or screen reader. The marker remains at the same normalized location and is initially concealed under B.
* B records `measurement.deimosLighting`, scenario `deimos-lighting`, without a photo Blob; it does not qualify for D05's direct flight capture. If a persistent D05 photo is available, its original record id is linked and its unchanged Blob appears separately.

## Actual HiRISE observations (public-domain images)

NASA/JPL-Caltech/University of Arizona, MRO HiRISE:
[release page](https://hirise.lpl.arizona.edu/releases/deimos/), February 21, 2009, 5 h 35 m apart. The enhanced-color products use near-infrared, red and blue-green channels; scale about 20 m/pixel. The first was illuminated from upper left, the second from the right. The directions and viewpoints are not identical to the teaching scene. The release was described by Alfred McEwen on March 9, 2009.

| Asset | Original product and download |
|---|---|
| hirise-a.webp | [ESP_012065_9000_COLOR.tif](https://static.uahirise.org/images/2009/deimos/ESP_012065_9000_COLOR.tif) |
| hirise-b.webp | [ESP_012068_9000_COLOR5.tif](https://static.uahirise.org/images/2009/deimos/ESP_012068_9000_COLOR5.tif) |

[HiRISE image use policy](https://www.uahirise.org/media/usage.php): images are public domain, credit requested. Locally bundled display copies are only resized (max 800 px on longest edge) and WebP-compressed; no lighting/color alterations. Rebuild these copies using `python scripts/prepare-deimos-lighting.py --hirise FIRST_TIFF SECOND_TIFF`. Failure to load a display copy leaves the description, retry button and source links visible and does not block completion.
