import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

const root = new URL('../', import.meta.url);
const readJson = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const expected = {
  'school-bus': [3.04, 3.139, 9.5199],
  'fire-engine': [3.12, 4.7274, 12.0709],
  'police-pursuit-saloon': [2.1652, 1.8864, 5.0456],
  'city-taxi': [2.1052, 1.6202, 4.8109],
  'champagne-grand-coupe': [2.3036, 1.2466, 4.9418],
  'silver-long-tail': [2.2163, 1.1053, 5.2286],
  'orange-track-special': [2.1427, 1.2804, 4.7555],
  'slate-shark-supercar': [2.2903, 1.134, 4.3326],
  'steel-blue-fastback': [2.2525, 1.2407, 4.5611]
};

test('all enabled vehicle GLBs have valid v2 containers and POSITION geometry', async () => {
  const manifest = await readJson('assets/vehicles/vehicle-manifest.json');
  const enabled = manifest.vehicles.filter(v => v.enabled !== false);
  assert.equal(enabled.length, 9);
  for (const vehicle of enabled) {
    const bytes = await readFile(new URL('assets/vehicles/' + vehicle.file, root));
    assert.ok(bytes.length >= 20, vehicle.file + ' is truncated');
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF', vehicle.file);
    assert.equal(bytes.readUInt32LE(4), 2, vehicle.file + ' is not GLB v2');
    assert.equal(bytes.readUInt32LE(8), bytes.length, vehicle.file + ' declared length mismatch');
    const jsonLength = bytes.readUInt32LE(12);
    assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, vehicle.file + ' JSON chunk missing');
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength).trim());
    assert.ok(gltf.scenes?.length, vehicle.file + ' has no scenes');
    assert.ok(gltf.nodes?.length, vehicle.file + ' has no nodes');
    assert.ok(gltf.meshes?.length, vehicle.file + ' has no meshes');
    assert.ok(gltf.accessors?.some(a => a.type === 'VEC3'), vehicle.file + ' has no VEC3 accessors');
    const nodeNames = gltf.nodes.map(n => n.name || '');
    const runtimeWheels = nodeNames.filter(n => /wheel|tire|tyre|rim/i.test(n) && !/steering/i.test(n) && !/collision|^COL_/i.test(n) && !/_LOD[12]?$/i.test(n));
    assert.ok(runtimeWheels.length >= 4, vehicle.file + ' needs at least four named visual wheel nodes');
    assert.ok(runtimeWheels.every(n => !/steering/i.test(n)), vehicle.file + ' includes steering wheel in wheel rig');
    if (vehicle.id === 'fire-engine') assert.equal(runtimeWheels.length, 6, 'fire engine must preserve its three-axle six-wheel layout');
  }
});

test('geometry measurements are present, finite, and consistent with the inspected GLBs', async () => {
  const profiles = await readJson('assets/vehicles/physics-profiles.json');
  assert.equal(profiles.vehicles.length, 9);
  for (const p of profiles.vehicles) {
    const dims = p.geometry?.dimensionsM;
    assert.ok(dims, p.id + ' missing geometry dimensions');
    const actual = [dims.width, dims.height, dims.length];
    assert.deepEqual(actual, expected[p.id], p.id + ' dimensions changed without updating inspection baseline');
    for (const n of [...actual, p.wheelbaseM, p.trackWidthM, p.wheelRadiusM, p.frontalAreaM2]) assert.ok(Number.isFinite(n) && n > 0, p.id + ' has invalid geometry/physics value');
    assert.ok(dims.length > dims.width && dims.height > 0.8, p.id + ' has implausible dimensions');
    assert.ok(p.wheelRadiusM >= 0.12 && p.wheelRadiusM <= 0.8, p.id + ' wheel radius outside supported range');
    assert.ok(p.frontalAreaM2 >= 1 && p.frontalAreaM2 <= 16, p.id + ' frontal AABB area outside supported range');
    assert.equal(p.geometry.forwardAxis, '+Z');
    assert.equal(p.geometry.centerOfGravity.status, 'unavailable');
    assert.match(p.geometry.frontalAreaMethod, /upper bound/);
    assert.equal(p.geometry.dimensionsMeasurement.status, 'geometry-derived-AABB');
    assert.equal(p.geometry.wheelbaseMeasurement.status, 'estimated-unverified');
    assert.equal(p.geometry.trackMeasurement.status, 'estimated-unverified');
    assert.equal(p.geometry.wheelRadiusMeasurement.status, 'estimated-unverified');
    assert.equal(p.geometry.frontalAreaMeasurement.status, 'estimated-upper-bound');
    assert.equal(p.geometry.centerOfGravity.status, 'unavailable');
    assert.ok(p.geometry.boundsMethod.includes('accessor'));
  }
});

test('enabled manifest IDs and physics profile IDs match one-to-one', async () => {
  const manifest = await readJson('assets/vehicles/vehicle-manifest.json');
  const profiles = await readJson('assets/vehicles/physics-profiles.json');
  const enabled = manifest.vehicles.filter(v => v.enabled !== false).map(v => v.id).sort();
  const ids = profiles.vehicles.map(v => v.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.sort(), enabled);
});
