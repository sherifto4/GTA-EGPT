# GTA-EGPT Vehicle Geometry and Physics Inspection Ledger

Inspection date: 2027-01-02  
Repository: https://github.com/sherifto4/GTA-EGPT  
Branch: `vehicle-glb-assets`  
Status: PARTIAL — this ledger deliberately separates geometry-derived values from provisional physics estimates.

## 1. Source GLB inventory

All nine files are GLB 2.0. For each, the binary header declared total length matched the retrieved byte count. JSON chunk and scene/node/mesh/accessor structures were parsed.

| Asset | Bytes | Git blob SHA |
|---|---:|---|
| `school-bus.glb` | 6,645,720 | `d66052a2441832035e87f4a3a555a4dec7a4b6ca` |
| `fire-engine.glb` | 11,879,400 | `1e54cfd3e62102d2f4c54f1fa0994a2a84e47576` |
| `police-pursuit-saloon.glb` | 9,403,392 | `346e798cce92461bdedb6aa16eddb4a3e6de8ce6` |
| `city-taxi.glb` | 8,369,788 | `d1f31967e5a68e68717f298adeb325a8c85f95d4` |
| `champagne-grand-coupe.glb` | 6,745,844 | `89053a473251a6c20a5018f3b7b03d86e3cb1756` |
| `silver-long-tail.glb` | 6,884,164 | `ee123ac3deb51ca19f3f1b0c52c769a5bae30e78` |
| `orange-track-special.glb` | 6,826,424 | `3f71d3630c182ada1479969fb248eba8c661d8b2` |
| `slate-shark-supercar.glb` | 6,355,044 | `69ac44c1768f36779bdb9744e8ae44095d502538` |
| `steel-blue-fastback.glb` | 6,610,820 | `c6fcb1d71ec349318c02dbe341d53355ddda02f3` |

## 2. Geometry bounds

Dimensions are in metres and shown as width × height × length. These are geometry-derived primary-scene axis-aligned bounds. POSITION accessor bounds were transformed through the scene node hierarchy. Because the method transforms accessor bounding-box corners rather than every vertex, rotations can make the result conservative; treat the values as geometry bounds, not certified exact body dimensions.

| Vehicle ID | Width | Height | Length | Width × height AABB (m²) |
|---|---:|---:|---:|---:|
| `champagne-grand-coupe` | 2.304 | 1.247 | 4.942 | 2.872 |
| `silver-long-tail` | 2.216 | 1.105 | 5.229 | 2.450 |
| `orange-track-special` | 2.143 | 1.280 | 4.755 | 2.744 |
| `slate-shark-supercar` | 2.290 | 1.134 | 4.333 | 2.597 |
| `steel-blue-fastback` | 2.252 | 1.241 | 4.561 | 2.795 |
| `city-taxi` | 2.105 | 1.620 | 4.811 | 3.411 |
| `school-bus` | 3.040 | 3.139 | 9.520 | 9.543 |
| `fire-engine` | 3.120 | 4.727 | 12.071 | 14.749 |
| `police-pursuit-saloon` | 2.165 | 1.886 | 5.046 | 4.084 |

Forward direction recorded in current profiles: +Z, inferred from named wheel-node front/rear layout. Confirm orientation visually in the runtime before using it as a hard engine-wide convention.

## 3. Wheel and axle measurements

The current profile contains provisional values below. They are NOT verified geometry measurements. Keep them marked low-confidence until wheel centre positions and wheel mesh radial bounds are extracted reproducibly from each GLB and checked against the collision/visual meshes.

| Vehicle ID | Wheelbase m (provisional) | Front track m (provisional) | Rear track m (provisional) | Wheel radius m (provisional) |
|---|---:|---:|---:|---:|
| `champagne-grand-coupe` | 2.840 | 1.701 | 1.647 | 0.175 |
| `silver-long-tail` | 2.640 | 1.631 | 1.627 | 0.175 |
| `orange-track-special` | 2.640 | 1.741 | 1.707 | 0.175 |
| `slate-shark-supercar` | 2.640 | 1.631 | 1.667 | 0.175 |
| `steel-blue-fastback` | 2.740 | 1.661 | 1.727 | 0.175 |
| `city-taxi` | 2.860 | 1.600 | 1.600 | 0.175 |
| `school-bus` | 5.820 | 2.000 | 2.060 | 0.309 |
| `fire-engine` | 6.725 | 2.190 | 2.190 | 0.309 |
| `police-pursuit-saloon` | 2.980 | 1.600 | 1.600 | 0.175 |

Named wheel-node inventory notes available from inspection:
- School bus: `Wheel_Front_L`, `Wheel_Front_R`, `Wheel_Rear_L`, `Wheel_Rear_R`.
- Fire engine: `Wheel_1_Left`, `Wheel_1_Right`, `Wheel_2_Left`, `Wheel_2_Right`, `Wheel_3_Left`, `Wheel_3_Right`.
- The other seven assets expose named wheel/tire nodes in the inspected primary scene; per-node transformed centres and wheel-mesh radii still need a complete reproducible report before promoting the provisional values.
- School bus and fire engine also contain separately named body/equipment components; inspect each model's full hierarchy before enabling articulation. Presence of a node does not by itself prove that the runtime currently animates it.

## 4. Frontal area and centre of gravity

- `frontalAreaM2` is currently width × height of the primary-scene world AABB. It is a bounding-rectangle upper bound, not a projected silhouette area or aerodynamic measurement.
- Fire engine bounds include upper ladder/equipment geometry; its overall height and AABB area are not body-only values.
- Centre of gravity is unavailable for all nine assets. GLB geometry does not encode verified mass distribution. No visual centroid is presented as a physical centre of gravity.

## 5. Current physics profile values

All units are SI. Existing vehicle-specific dynamics are retained as configured values; they are not claimed to have been measured from the GLB.

| Vehicle ID | Mass kg | Engine force N | Brake force N | Max steer rad | Front cornering N/rad | Rear cornering N/rad | Rolling resistance | Cd | Tyre friction |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `champagne-grand-coupe` | 1580 | 7600 | 12500 | 0.520 | 118000 | 132000 | 0.310 | 0.310 | 1.000 |
| `silver-long-tail` | 1710 | 8200 | 13800 | 0.490 | 126000 | 140000 | 0.300 | 0.310 | 1.000 |
| `orange-track-special` | 1420 | 9800 | 15500 | 0.580 | 145000 | 152000 | 0.320 | 0.310 | 1.000 |
| `slate-shark-supercar` | 1490 | 9400 | 15000 | 0.560 | 138000 | 148000 | 0.310 | 0.310 | 1.000 |
| `steel-blue-fastback` | 1650 | 7900 | 13000 | 0.500 | 120000 | 132000 | 0.300 | 0.310 | 1.000 |
| `city-taxi` | 1540 | 6500 | 14200 | 0.480 | 104000 | 118000 | 0.320 | 0.310 | 1.000 |
| `school-bus` | 11200 | 18500 | 52000 | 0.340 | 260000 | 300000 | 0.720 | 0.310 | 1.000 |
| `fire-engine` | 8200 | 24000 | 46000 | 0.360 | 245000 | 280000 | 0.680 | 0.310 | 1.000 |
| `police-pursuit-saloon` | 1680 | 9000 | 14500 | 0.540 | 132000 | 142000 | 0.300 | 0.310 | 1.000 |

Suspension values currently present in profiles: travel 0.180 m, spring 38000 N/m, damper 4200 Ns/m. These are configuration values, not GLB-derived measurements.

## 6. Confidence and verification matrix

| Quantity | Current classification | Confidence / limitation |
|---|---|---|
| GLB version and declared byte length | validated | High |
| Primary-scene POSITION bounds | geometry-derived AABB | Medium; accessor-corner transform may be conservative |
| Forward axis | inferred +Z | Medium; runtime visual confirmation required |
| Wheelbase | provisional estimate | Low; axle-centre extraction not fully evidenced |
| Front/rear track | provisional estimate | Low; per-wheel centre positions not fully evidenced |
| Wheel radius | provisional estimate | Low; reproducible radial bounds not yet recorded |
| Frontal area | AABB upper bound | Medium; not silhouette area |
| Centre of gravity | unavailable | No mass-distribution data |
| Mass/engine/brake/tyre/suspension settings | configured physics values | Not inferred from GLB |

## 7. Next verification tasks before Phase 1 can be called complete

1. Record every wheel node's full hierarchy path and world-space centre for all nine models.
2. Derive each wheel radius from the wheel mesh's radial cross-section in the correct local axle plane; distinguish visual LOD from collision geometry.
3. Derive front/rear axle centres and track widths from those wheel centres. For multi-axle fire engine, document axle grouping rather than silently averaging.
4. Recompute world bounds from transformed POSITION vertices (including all primitives) or document a validated exact-extrema method; handle sparse accessors and unsupported component types explicitly.
5. Inspect all separately articulated components and identify pivot/origin nodes.
6. Run Node tests and inspect GitHub Actions results. Then perform visual loading checks in the browser and on the target Android device.

## 8. Validation command

```sh
node --experimental-default-type=module --test tests/*.test.js
```

This report does not claim that player or traffic movement uses the shared physics solver. It does not certify wheel rotation, steering, suspension, collisions, or in-game handling.


## 7. Runtime wheel-node inventory and rig convention (2027-01-02)

The GLB JSON chunks were retrieved and the primary-scene node names/transforms were inspected for all nine files. The runtime rig selects the base visual wheel nodes below and deliberately ignores their duplicated LOD1/LOD2 variants and COL collision nodes.

| Vehicle | Primary visual wheel nodes | Steering axle |
|---|---|---|
| school-bus | `Wheel_Front_L`, `Wheel_Front_R`, `Wheel_Rear_L`, `Wheel_Rear_R` | Front pair |
| fire-engine | `Wheel_1_Left`, `Wheel_1_Right`, `Wheel_2_Left`, `Wheel_2_Right`, `Wheel_3_Left`, `Wheel_3_Right` | Forward-most axle, Wheel_1 |
| police-pursuit-saloon | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` | FL/FR |
| city-taxi | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` | FL/FR |
| champagne-grand-coupe | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` | FL/FR |
| silver-long-tail | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` | FL/FR |
| orange-track-special | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` | FL/FR |
| slate-shark-supercar | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` | FL/FR |
| steel-blue-fastback | `Wheel_FL`, `Wheel_FR`, `Wheel_RL`, `Wheel_RR` | FL/FR |

Rig implementation:
- The inspected base wheel nodes use local X as the spin/axle axis. Right-side wheel nodes are rotated 180 degrees about local Y in the GLB transform hierarchy, so their local spin sign is reversed relative to the left side. The rig accounts for this using the wheel's world axle direction relative to the vehicle's +X axis.
- Steering is applied to a new parent pivot around local Y. The wheel node itself spins around local X. The vehicle body is not used as a wheel pivot.
- The runtime pivot is located at the named wheel node's transform origin. This is a source-hierarchy pivot assumption, not a separately verified tyre-centre measurement.
- Runtime wheel radius is derived from each scaled visual wheel node's world-space bounds (largest radial dimension divided by two). It is no longer the fixed `0.175`/ `0.309` animation constant. The profile ledger values above remain provisional and are not overwritten by this runtime visual estimate.
- The fire engine's six visual wheel nodes are retained. Both rear axles are treated as non-steering rear wheels; suspension probe mapping shares the corresponding rear left/right sample.
- LOD1/LOD2 and collision nodes are excluded to prevent duplicate overlapping wheels from being animated as separate visible tyres.

Integration status:
- Shared wheel rig module: `redline-wheel-system.js`.
- Traffic model integration: `redline-vehicle-models.js`.
- Player, Cairo fleet and Alexandria traffic integration: `REDLINE-X-EGYPT-WORLD-v35.html`.
- Reproducible integration script: `scripts/integrate_vehicle_glb.py`.
- Unit/regression tests: `tests/vehicle-wheel-system.test.js` and the expanded `tests/vehicle-assets.test.js`.

Known verification boundary:
- Source inspection and automated tests can confirm node inventory and signed spin mathematics, but they cannot prove correct visual wheel pivots, steering direction, ground contact, suspension appearance, or absence of mesh clipping in a running browser.
- The browser/Android drive tests for all nine models and Redmi 12C performance test remain pending. This implementation must remain marked visual-test-pending until those checks are performed.


## 8. Automated verification snapshot

- Architecture validation workflow run #29 completed SUCCESS on commit `cc5adf1`.
- GLB integration workflow run #56 completed SUCCESS on commit `37de900`; the generated main HTML was committed as `21a7ad9`.
- The integration job syntax-checked the generated inline scripts and validated all nine GLB v2 headers and manifest entries.
- The architecture job passed the wheel signed-spin, reverse-direction, frame-subdivision, asset-inventory, and renderer integration tests.
- The generated HTML was re-fetched after integration: it imports `redline-wheel-system.js`, contains three gameplay `updateWheelRig` call sites, and no longer contains the prior fixed-radius player or one-way traffic wheel expressions.

These results verify code structure and mathematical wheel-spin behavior. They do not constitute a visual drive test. Wheel pivot placement, spin-axis appearance, steering direction, suspension travel, ground contact, clipping, and Android frame-time performance still require browser/device validation.
