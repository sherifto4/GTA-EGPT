import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../redline-city-registry.js';
import '../cities/egypt/roads.js';
const manifest=JSON.parse(await readFile(new URL('../assets/cities/city-manifest.json',import.meta.url),'utf8'));
test('city manifest registers a unique enabled Egypt world entry',()=>{
 const registry=globalThis.RedlineCityRegistry.create().loadData(manifest);
 assert.equal(registry.list().length,1);
 assert.equal(registry.get('egypt-world').id,'egypt-world');
});
test('city registry dispatches road construction to the external Egypt module',()=>{
 const registry=globalThis.RedlineCityRegistry.create().loadData(manifest);
 registry.register('egypt-world',globalThis.RedlineCityData.createEgyptRoads);
 const roads=registry.buildRoads('egypt-world',{
  gates:[],LINKS:[],NILE:{segs:[],deck:()=>0},nileL:()=>[0,0],
  PATH:[{x:0,z:0,s:0},{x:30,z:0,s:20}],yAt:()=>0,
  clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),MEGA:null,NS_:1
 });
 assert.ok(roads.length>=15);
 assert.ok(roads.some(r=>r.reg==='cairo'));
 assert.ok(roads.some(r=>r.reg==='desert'));
});
