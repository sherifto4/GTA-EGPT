/* REDLINE-X GLB vehicle renderer.
 * Loads real repository models on demand; no procedural vehicle fallback.
 * Wheel/door animation is enabled only when matching nodes exist in a GLB.
 */
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

const BASE='https://raw.githubusercontent.com/sherifto4/GTA-EGPT/vehicle-glb-assets/assets/vehicles/';
const FILES={
 'school-bus':'school-bus.glb',
 'fire-engine':'fire-engine.glb',
 'police-pursuit-saloon':'police-pursuit-saloon.glb',
 'city-taxi':'city-taxi.glb',
 'champagne-grand-coupe':'champagne-grand-coupe.glb',
 'silver-long-tail':'silver-long-tail.glb',
 'orange-track-special':'orange-track-special.glb',
 'slate-shark-supercar':'slate-shark-supercar.glb',
 'steel-blue-fastback':'steel-blue-fastback.glb'
};
const SEDANS=['champagne-grand-coupe','silver-long-tail','police-pursuit-saloon','slate-shark-supercar','steel-blue-fastback'];
function modelKey(car){
 const n=car.type|0;
 if(n===1)return 'city-taxi';
 if(n===2)return 'steel-blue-fastback';
 if(n===3)return 'orange-track-special';
 if(n===4)return car.id%2?'fire-engine':'police-pursuit-saloon';
 if(n===5)return 'school-bus';
 return SEDANS[(Math.abs(car.id||0)+Math.floor((car.trips||0)*.37))%SEDANS.length];
}
function loadAsync(loader,url){return new Promise((resolve,reject)=>loader.load(url,resolve,undefined,reject))}
export function createVehicleRenderer(THREE,scene,options={}){
 const loader=new GLTFLoader(),loaded=new Map(),pending=new Map(),failed=new Set(),instances=new Map();
 const maxVisible=Math.max(12,Math.min(48,options.maxVisible||30));
 const wheelRE=/wheel|tyre|tire|rim/i,doorRE=/door/i,hoodRE=/hood|bonnet/i,trunkRE=/trunk|boot/i;
 let lastDraw=0;
 async function load(key){
  if(loaded.has(key))return loaded.get(key);
  if(failed.has(key))return null;
  if(pending.has(key))return pending.get(key);
  const task=loadAsync(loader,BASE+FILES[key]).then(g=>{
   const source=g.scene||g.scenes?.[0];if(!source)throw new Error('GLB has no scene: '+key);
   source.updateMatrixWorld(true);
   const bounds=new THREE.Box3().setFromObject(source),size=new THREE.Vector3(),center=new THREE.Vector3();
   bounds.getSize(size);bounds.getCenter(center);
   const horizontal=Math.max(size.x,size.z),target=key==='school-bus'?9.5:key==='fire-engine'?7.4:4.5;
   if(!Number.isFinite(horizontal)||horizontal<.01)throw new Error('Invalid model bounds: '+key);
   const pivot=new THREE.Group(),model=source;
   model.position.set(-center.x,-bounds.min.y,-center.z);
   if(size.x>size.z)model.rotation.y=Math.PI/2;
   pivot.add(model);pivot.scale.setScalar(target/horizontal);
   const rec={key,scene:pivot,animations:g.animations||[],wheels:[],doors:[],hoods:[],trunks:[],wheelRadius:Math.max(.22,Math.min(.55,(size.y||1)*.16))};
   pivot.updateMatrixWorld(true);
   model.traverse(o=>{
    const name=(o.name||'').toLowerCase();
    if(wheelRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);rec.wheels.push({node:o,base:o.rotation.clone(),front:p.z>0})}
    if(doorRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);rec.doors.push({node:o,base:o.rotation.clone(),side:p.x<0?-1:1})}
    if(hoodRE.test(name))rec.hoods.push({node:o,base:o.rotation.clone()});
    if(trunkRE.test(name))rec.trunks.push({node:o,base:o.rotation.clone()});
    if(o.isMesh){o.castShadow=true;o.receiveShadow=true}
   });
   loaded.set(key,rec);return rec;
  }).catch(e=>{failed.add(key);console.warn('[REDLINE vehicles] failed to load',key,e);return null}).finally(()=>pending.delete(key));
  pending.set(key,task);return task;
 }
 function createInstance(car,rec){
  const group=new THREE.Group(),model=rec.scene.clone(true);group.add(model);scene.add(group);
  const wheels=[],doors=[],hoods=[],trunks=[];
  model.traverse(o=>{
   const name=(o.name||'').toLowerCase();
   if(wheelRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);wheels.push({node:o,base:o.rotation.clone(),front:p.z>0})}
   if(doorRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);doors.push({node:o,base:o.rotation.clone(),side:p.x<0?-1:1})}
   if(hoodRE.test(name))hoods.push({node:o,base:o.rotation.clone()});
   if(trunkRE.test(name))trunks.push({node:o,base:o.rotation.clone()});
  });
  let mixer=null;if(rec.animations.length){mixer=new THREE.AnimationMixer(model);for(const clip of rec.animations)mixer.clipAction(clip).play()}
  const v={group,wheels,doors,hoods,trunks,mixer,spin:0,key:rec.key,lastSeen:Date.now()};instances.set(car,v);return v;
 }
 function removeUnused(active){const now=Date.now();for(const [car,v] of instances)if(!active.has(car)){v.group.visible=false;if(now-v.lastSeen>12000){scene.remove(v.group);instances.delete(car)}}}
 function draw(cars,focus,radius,dt){
  const active=new Set(),visible=cars.filter(c=>!c.ext&&Math.hypot(c.x-focus.x,c.z-focus.z)<=radius)
    .sort((a,b)=>Math.hypot(a.x-focus.x,a.z-focus.z)-Math.hypot(b.x-focus.x,b.z-focus.z)).slice(0,maxVisible);
  for(const car of visible){
   const key=modelKey(car);let rec=loaded.get(key),inst=instances.get(car);
   if(!rec){load(key);if(inst){inst.group.visible=false;instances.delete(car);scene.remove(inst.group)}continue}
   if(inst&&inst.key!==key){scene.remove(inst.group);instances.delete(car);inst=null}
   if(!inst)inst=createInstance(car,rec);
   active.add(car);inst.lastSeen=Date.now();inst.group.visible=true;
   inst.group.position.set(car.x,car.dy+.015,car.z);
   inst.group.rotation.set(car.rx||0,car.h||0,car.rz||0,'YXZ');
   inst.spin+=Math.max(0,car.v||0)*Math.min(dt||0,.05)/rec.wheelRadius;
   const steer=car.turn?Math.max(-.55,Math.min(.55,car.turn.t*.32)):0;
   for(const w of inst.wheels){w.node.rotation.copy(w.base);w.node.rotation.x+=inst.spin;if(w.front)w.node.rotation.y+=steer}
   if(inst.mixer)inst.mixer.update(Math.min(dt||0,.05));
  }
  removeUnused(active);lastDraw=visible.length;
 }
 function setPart(car,part,open){
  const v=instances.get(car);if(!v)return false;
  const list=part==='doors'?v.doors:part==='hood'?v.hoods:part==='trunk'?v.trunks:[];
  if(!list.length)return false;
  for(const p of list){p.node.rotation.copy(p.base);const sign=p.side||1;if(open){if(part==='doors')p.node.rotation.y+=.85*sign;else p.node.rotation.x+=(part==='hood'?.55:-.55)}}
  return true;
 }
 return{draw,setPart,loadAll:()=>Promise.all(Object.keys(FILES).map(load)),get loaded(){return [...loaded.keys()]},get failed(){return [...failed]},get visible(){return lastDraw},get count(){return instances.size}};
}
