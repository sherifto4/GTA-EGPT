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

`physics-profiles.json` records geometry-derived AABB dimensions, provisional axle/wheel estimates, frontal AABB upper bounds, and explicit confidence/status metadata for all nine registered models. See `VEHICLE_GEOMETRY_REPORT.md` for the full measurement ledger, source file hashes/sizes, current profile values, and remaining verification work.

Measurement notes:
- GLB dimensions are derived from POSITION accessor bounds and primary-scene node hierarchy transforms. Transforming accessor bounding-box corners is conservative under rotation and is not equivalent to transforming every vertex.
- The vehicle forward direction is provisionally recorded as +Z based on named front/rear wheel-node positions; confirm in runtime.
- Wheelbase, front/rear track, and wheel radius are explicitly marked `estimated-unverified` with low confidence. Do not treat these as measured geometry until per-wheel world centres and radial mesh bounds are documented.
- Frontal area is width × height of the axis-aligned bounding rectangle. It is an upper bound, not a silhouette-area measurement.
- The GLB files do not contain verified mass distribution; centre of gravity is explicitly marked unavailable.
- The fire-engine overall bounds include its ladder/upper equipment in the primary scene, so its bounding-box height and frontal-area upper bound are not body-only measurements.

Run asset and profile checks with:

```sh
node --experimental-default-type=module --test tests/vehicle-assets.test.js tests/vehicle-physics.test.js
```

See [VEHICLE_GEOMETRY_REPORT.md](VEHICLE_GEOMETRY_REPORT.md) for the full per-vehicle geometry/physics table and verification ledger.
