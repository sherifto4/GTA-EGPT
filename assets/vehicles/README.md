# Vehicle GLB assets

The nine original binary GLB vehicle models are stored in this directory and loaded by `redline-vehicles.js`.

## Runtime integration

- `redline-traffic.js` runs the traffic simulation and delegates vehicle rendering to `redline-vehicles.js`.
- Models are loaded lazily from this directory through Three.js GLTFLoader.
- The traffic renderer does not create procedural replacement cars. If a GLB fails to load, that vehicle is not drawn and a console warning is emitted.
- The renderer limits visible GLB instances to 30 by default for mobile performance. The traffic simulation can continue to manage more vehicles than are drawn.
- Wheels are animated when the GLB contains nodes with wheel/tire/rim names. Steering is applied to named front wheel nodes when detected.
- Door, hood and trunk controls are exposed through the traffic API as `setVehiclePart(car, part, open)`; they work only when matching named nodes exist in the GLB.

## Adding another vehicle

1. Add the binary `.glb` file here.
2. Add its filename and ID to `vehicle-manifest.json`.
3. Add the ID to the appropriate selection group in `redline-vehicles.js`.
4. Check the model's forward axis and node names before tuning steering or moving-part animation.

Keep the original GLB files. Do not replace them with procedural geometry.
