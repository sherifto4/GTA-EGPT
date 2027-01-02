import test from 'node:test';
import assert from 'node:assert/strict';
import {createVehiclePhysics} from '../redline-vehicle-physics.js';
import {readFile} from 'node:fs/promises';
const data=JSON.parse(await readFile(new URL('../assets/vehicles/physics-profiles.json',import.meta.url),'utf8'));
const physics=createVehiclePhysics({profiles:data.vehicles});
test('every enabled GLB vehicle has exactly one physics profile',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../assets/vehicles/vehicle-manifest.json',import.meta.url),'utf8'));
 const enabled=manifest.vehicles.filter(v=>v.enabled!==false);
 assert.deepEqual(data.vehicles.map(v=>v.id).sort(),enabled.map(v=>v.id).sort());
});
test('physics profiles are unique and all are addressable',()=>assert.equal(physics.ids().length,data.vehicles.length));
test('throttle produces forward displacement and wheel rotation',()=>{
 const s=physics.createState('champagne-grand-coupe');
 for(let i=0;i<120;i++)physics.step(s,{throttle:1,steer:0,brake:0},1/60);
 assert.ok(s.z>0);assert.ok(s.speed>1);assert.ok(s.wheelRotation>0);
});
test('braking reduces forward speed',()=>{
 const s=physics.createState('champagne-grand-coupe');
 for(let i=0;i<90;i++)physics.step(s,{throttle:1},1/60);
 const before=s.speed;
 for(let i=0;i<90;i++)physics.step(s,{brake:1},1/60);
 assert.ok(s.speed<before);
});
test('steering changes heading without non-finite state',()=>{
 const s=physics.createState('champagne-grand-coupe');
 for(let i=0;i<120;i++)physics.step(s,{throttle:.6,steer:.5},1/60);
 assert.notEqual(s.heading,0);
 for(const k of ['x','z','heading','vx','vy','yawRate','wheelRotation'])assert.ok(Number.isFinite(s[k]),k);
});
