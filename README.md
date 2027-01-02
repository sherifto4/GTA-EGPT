# REDLINE-X / GTA-EGPT

Browser-based 3D open-world driving game project.

**Start here:** [PROJECT_MAP.txt](PROJECT_MAP.txt) — the central architecture map and contributor guide. It explains the project files, system responsibilities, vehicle asset registry, data flow, workflows, current status, and development rules.

Vehicle assets are stored independently in [assets/vehicles/](assets/vehicles/), with [vehicle-manifest.json](assets/vehicles/vehicle-manifest.json) as the single vehicle catalogue.

Important: the GLB vehicle registry and rendering integration are implemented on the `vehicle-glb-assets` branch. A fully unified realistic vehicle physics replacement is still planned work and must not be described as completed until implemented and tested.
