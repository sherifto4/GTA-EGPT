# Vehicle GLB assets

Place the original vehicle model files in this directory using the exact filenames listed in `vehicle-manifest.json`.

- Keep each vehicle as a binary `.glb` file.
- Do not replace models with procedural geometry.
- The game integration must load these files through Three.js GLTFLoader.
- Wheel steering, wheel rotation, doors, hood and trunk can only be enabled when the corresponding nodes exist in the model; inspect each GLB hierarchy before assigning node names.
- Keep model loading asynchronous and reuse cached GLTF scenes. Use lower-detail settings or reduced traffic counts on low-memory phones.

The files are listed here as required asset slots. The binary model files themselves are not included in this commit.
