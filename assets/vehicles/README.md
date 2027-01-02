# Vehicle assets and registry

All source vehicle models are independent GLB files in this directory. The single catalogue is `vehicle-manifest.json`.

## Enable or disable a vehicle

Edit only its manifest entry:

- `enabled: true` — available to the player garage and eligible for traffic.
- `enabled: false` — not loaded by the player garage or traffic renderer.
- `roles` controls where an enabled model may be used: `player`, `traffic`, or both.
- `slot` is a stable, unique non-negative index. Do not renumber existing vehicles when adding or disabling another model.
- `targetLength` is the approximate in-game vehicle length in world units.

## Add a vehicle

1. Put the new `.glb` file in this directory.
2. Add one entry to `vehicle-manifest.json` with a unique `id`, filename, class, unused stable `slot`, target length, enabled flag, and roles.
3. Keep the existing slots unchanged.
4. The player loader embedded in the main HTML and the standalone traffic model manager currently read the same manifest. This is a shared catalogue, but the player loader has not yet been extracted into a common model service. Do not add new hard-coded vehicle catalogues.

## Separation rules

- City files describe roads, lanes, spawn regions, and traffic routes. They must not own or embed vehicle models.
- The vehicle registry describes available models and their metadata.
- The vehicle manager loads and instances models independently of any city.
- Physics profiles will be attached to each manifest entry (or a dedicated shared profile registry) in the vehicle-physics phase. The current player and AI still have separate non-physical movement controllers; the shared physics engine is not implemented yet. City expansion must not require changing vehicle assets or model loading.

The runtime uses real GLB assets only. No procedural replacement vehicle is provided when a GLB is unavailable; failed assets are logged rather than silently replaced.

## Geometry and physics inspection (2027-01-02)

`physics-profiles.json` now records geometry-derived dimensions, wheelbase, track widths, wheel-radius estimates, and a frontal bounding-rectangle area for each of the nine registered models.

Measurement notes:
- GLB dimensions are extracted from POSITION accessor geometry and the primary scene node hierarchy, including node transforms.
- The vehicle forward direction is recorded as +Z based on the named front/rear wheel-node positions.
- Wheel radii are marked as geometry-derived estimates from visual LOD wheel geometry, not certified tire specifications.
- Frontal area is width × height of the axis-aligned bounding rectangle. It is an upper bound, not a silhouette-area measurement.
- The GLB files do not contain verified mass distribution; centre of gravity is explicitly marked unavailable.
- The fire-engine overall bounds include its ladder/upper equipment in the primary scene, so its bounding-box height and frontal-area upper bound are not body-only measurements.

Run asset and profile checks with:

```sh
node --experimental-default-type=module --test tests/vehicle-assets.test.js tests/vehicle-physics.test.js
```
