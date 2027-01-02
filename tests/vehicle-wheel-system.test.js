import test from 'node:test';
import assert from 'node:assert/strict';
import {wheelSpinDelta} from '../redline-wheel-system.js';
import {readFile} from 'node:fs/promises';

test('signed wheel rotation follows forward and reverse travel',()=>{
 const f=wheelSpinDelta(12,1/60,.32,1),r=wheelSpinDelta(-12,1/60,.32,1);
 assert.ok(f<0);assert.ok(r>0);assert.ok(Math.abs(f+r)<1e-12);
});
test('opposite axle orientations rotate in opposite local directions',()=>{
 assert.equal(wheelSpinDelta(10,.02,.3,1),-wheelSpinDelta(10,.02,.3,-1));
});
test('wheel rotation is frame-subdivision invariant',()=>{
 const one=wheelSpinDelta(17,.8,.29,1);let many=0;
 for(let i=0;i<80;i++)many+=wheelSpinDelta(17,.01,.29,1);
 assert.ok(Math.abs(one-many)<1e-12);
});
test('invalid dt and radius produce no rotation',()=>{
 assert.equal(wheelSpinDelta(10,0,.3),0);assert.equal(wheelSpinDelta(10,.1,0),0);
 assert.equal(wheelSpinDelta(NaN,.1,.3),0);
});
test('game HTML uses the shared rig and does not show legacy procedural traffic',async()=>{
 const html=await readFile(new URL('../REDLINE-X-EGYPT-WORLD-v35.html',import.meta.url),'utf8');
 assert.ok(html.includes("./redline-wheel-system.js"));
 assert.ok(html.includes('updateWheelRig(myCar.userData.wheelRig'));
 assert.ok(html.includes('vehicleManager.nearby(x,z,bd)'));
 assert.ok(html.includes('never show legacy procedural cars'));
 assert.ok(html.includes('GTA-EGPT/main/assets/vehicles/'));
});
test('traffic renderer uses the shared wheel rig',async()=>{
 const manager=await readFile(new URL('../redline-vehicle-models.js',import.meta.url),'utf8');
 assert.ok(manager.includes("import {createWheelRig,updateWheelRig}"));
 assert.ok(manager.includes('updateWheelRig(v.wheelRig'));
 assert.ok(manager.includes('function nearby(x,z,radius)'));
});
