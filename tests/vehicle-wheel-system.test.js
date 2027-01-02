import test from 'node:test';
import assert from 'node:assert/strict';
import {wheelSpinDelta} from '../redline-wheel-system.js';

test('wheel angular displacement is proportional to signed distance and radius',()=>{
 const radius=.32,dt=1/60,speed=12;
 const forward=wheelSpinDelta(speed,dt,radius,1);
 const reverse=wheelSpinDelta(-speed,dt,radius,1);
 assert.ok(forward<0);
 assert.ok(reverse>0);
 assert.ok(Math.abs(Math.abs(forward)-speed*dt/radius)<1e-12);
 assert.equal(wheelSpinDelta(0,dt,radius,1),0);
});

test('opposite wheel axle orientations receive opposite local spin signs',()=>{
 const left=wheelSpinDelta(10,.02,.3,1);
 const right=wheelSpinDelta(10,.02,.3,-1);
 assert.equal(left,-right);
});

test('wheel rotation is independent of frame subdivision',()=>{
 const speed=17,radius=.29,total=.8;
 const one=wheelSpinDelta(speed,total,radius,1);
 let many=0;for(let i=0;i<80;i++)many+=wheelSpinDelta(speed,total/80,radius,1);
 assert.ok(Math.abs(one-many)<1e-12);
});

test('invalid time/radius never produces a non-finite rotation',()=>{
 assert.equal(wheelSpinDelta(12,0,.3),0);
 assert.equal(wheelSpinDelta(12,.016,0),0);
 assert.equal(wheelSpinDelta(NaN,.016,.3),0);
});

test('gameplay renderers consume the shared wheel rig instead of speed-independent heuristics',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../REDLINE-X-EGYPT-WORLD-v35.html',import.meta.url),'utf8');
 const manager=await readFile(new URL('../redline-vehicle-models.js',import.meta.url),'utf8');
 assert.ok(html.includes("./redline-wheel-system.js"));
 assert.ok((html.match(/updateWheelRig\\(/g)||[]).length>=3,'player, Cairo fleet and Alexandria traffic should use the shared wheel rig');
 assert.ok(manager.includes('updateWheelRig(v.wheelRig'));
 assert.ok(!html.includes('player.speed*dt/.46'),'legacy fixed-radius player wheel animation remains');
 assert.ok(!html.includes('Math.max(0,c.v||0)*dt/.46'),'legacy one-way traffic wheel animation remains');
});
