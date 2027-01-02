# REDLINE-X / GTA-EGPT

Browser-based 3D open-world driving game project.

**Start here:** [PROJECT_MAP.txt](PROJECT_MAP.txt) — the central architecture map and contributor guide. It explains the project files, system responsibilities, vehicle asset registry, data flow, workflows, current status, and development rules.

Vehicle assets are stored independently in [assets/vehicles/](assets/vehicles/), with [vehicle-manifest.json](assets/vehicles/vehicle-manifest.json) as the single vehicle catalogue. Per-vehicle SI physics parameters are in [physics-profiles.json](assets/vehicles/physics-profiles.json). The shared dynamics core is [redline-vehicle-physics.js](redline-vehicle-physics.js); it is currently a tested foundation and is not yet connected to live gameplay.

City registry metadata is in [assets/cities/city-manifest.json](assets/cities/city-manifest.json). The shared Egypt traffic road builder has been extracted to [cities/egypt/roads.js](cities/egypt/roads.js), dispatched by [redline-city-registry.js](redline-city-registry.js). This is a partial city extraction; most world geometry and some regional setup remain in the main HTML.

Important: the GLB vehicle registry and rendering integration are implemented on the `vehicle-glb-assets` branch. A fully unified realistic vehicle physics replacement is still planned work and must not be described as completed until implemented and tested.
