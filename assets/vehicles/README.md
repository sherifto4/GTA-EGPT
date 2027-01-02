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
4. The player loader and traffic model manager read the same manifest. Do not add model filenames to the main HTML or vehicle manager.

## Separation rules

- City files describe roads, lanes, spawn regions, and traffic routes. They must not own or embed vehicle models.
- The vehicle registry describes available models and their metadata.
- The vehicle manager loads and instances models independently of any city.
- Physics profiles will be attached to each manifest entry in the vehicle-physics phase; city expansion must not require changing vehicle assets or model loading.

The runtime uses real GLB assets only. No procedural replacement vehicle is provided when a GLB is unavailable; failed assets are logged rather than silently replaced.
