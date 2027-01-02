/* REDLINE-X GLB traffic renderer. Manifest-driven; no procedural fallback vehicles. */
import {createWheelRig,updateWheelRig} from './redline-wheel-system.js';
const TARGET_LENGTH={'champagne-grand-coupe':4.5,'silver-long-tail':5,'orange-track-special':5.2,'slate-shark-supercar':4.8,'steel-blue-fastback':4.7,'city-taxi':4.5,'school-bus':9.5,'fire-engine':7.4,'police-pursuit-saloon':4.6};
const INDEX={'champagne-grand-coupe':0,'silver-long-tail':1,'orange-track-special':2,'slate-shark-supercar':3,'steel-blue-fastback':4,'city-taxi':5,'school-bus':6,'fire-engine':7,'police-pursuit-saloon':8};
export function createVehicleManager({THREE,GLTFLoader,scene,maxActive=22,manifestUrl=new URL('./assets/vehicles/vehicle-manifest.json',import.meta.url).href}){
 const loader=new GLTFLoader(),loaded=new Map(),pending=new Map(),active=new Map(),pools=new Map();
 let entries=[],ready=null,started=false,loadedRegistry=false;
 const doorRx=/door/i,hoodRx=/(hood|bonnet)/i,trunkRx=/(trunk|boot)/i;
 const typeClasses={0:['car','sports','police'],1:['taxi'],2:['taxi','car'],3:['sports','car'],4:['emergency','police'],5:['bus']};
 function registry(){
  if(!ready)ready=fetch(manifestUrl).then(r=>{if(!r.ok)throw new Error('Vehicle manifest HTTP '+r.status);return r.json()}).then(data=>{
   if(!Array.isArray(data.vehicles))throw new Error('Invalid vehicle manifest');
   entries=data.vehicles.filter(v=>v&&v.file&&v.id&&v.enabled!==false).map(v=>({...v,roles:v.roles||['traffic','player'],class:v.class||'car',targetLength:v.targetLength||TARGET_LENGTH[v.id]}));
   return data;
  }).catch(e=>{ready=null;console.error('[Vehicle registry]',e);throw e});
  return ready;
 }
 const url=e=>new URL(e.file,manifestUrl).href;
 async function load(e){
  if(loaded.has(e.id))return loaded.get(e.id);if(pending.has(e.id))return pending.get(e.id);
  const p=loader.loadAsync(url(e)).then(g=>{
   const root=g.scene||g.scenes?.[0];if(!root)throw new Error('GLB has no scene: '+e.file);
   root.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),longest=Math.max(size.x,size.z);
   if(!Number.isFinite(longest)||longest<.01)throw new Error('Invalid GLB bounds: '+e.file);
   root.scale.multiplyScalar((Number(e.targetLength)||longest)/longest);root.updateMatrixWorld(true);
   const b=new THREE.Box3().setFromObject(root),center=b.getCenter(new THREE.Vector3());root.position.x-=center.x;root.position.y-=b.min.y;root.position.z-=center.z;
   const model={root,animations:g.animations||[],entry:e};loaded.set(e.id,model);pending.delete(e.id);return model;
  }).catch(err=>{pending.delete(e.id);console.error('[Vehicle GLB]',e.file,err);return null});
  pending.set(e.id,p);return p;
 }
 function make(e){
  const base=loaded.get(e.id);if(!base)return null;
  const root=new THREE.Group(),modelRoot=base.root.clone(true);root.add(modelRoot);
  const wheelRig=createWheelRig(THREE,root,e),doors=[],hoods=[],trunks=[];root.updateMatrixWorld(true);
  root.traverse(o=>{const n=o.name||'',p=o.getWorldPosition(new THREE.Vector3());
   if(doorRx.test(n))doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()});
   if(hoodRx.test(n))hoods.push({node:o,base:o.rotation.clone()});
   if(trunkRx.test(n))trunks.push({node:o,base:o.rotation.clone()});
  });
  root.userData.vehicle=true;scene.add(root);
  const mixer=base.animations.length?new THREE.AnimationMixer(root):null;if(mixer)for(const clip of base.animations)mixer.clipAction(clip).play();
  return{root,wheelRig,doors,hoods,trunks,entry:e,mixer};
 }
 function choose(car){
  const allowed=typeClasses[car.type]||typeClasses[0],candidates=entries.filter(e=>allowed.includes(e.class));
  const pool=candidates.length?candidates:entries;return pool.length?pool[Math.abs((car.id||1)*37+(car.type||0)*11)%pool.length]:null;
 }
 function take(e){const a=pools.get(e.id),v=a?.pop();if(v){v.root.visible=true;return v}return make(e)}
 function release(v){v.root.visible=false;let a=pools.get(v.entry.id);if(!a)pools.set(v.entry.id,a=[]);a.push(v)}
 function sync(cars,dt,x,z,radius){
  if(!started){started=true;registry().then(()=>loadedRegistry=true).catch(()=>{});return}
  if(!loadedRegistry)return;
  const visible=cars.filter(c=>!c.dead&&!c.ext&&Math.hypot(c.x-x,c.z-z)<radius).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)).slice(0,maxActive),wanted=new Set(visible);
  for(const[c,v]of active)if(!wanted.has(c)){active.delete(c);release(v)}
  for(const c of visible){
   const e=choose(c);if(!e)continue;let v=active.get(c);
   if(v&&v.entry.id!==e.id){active.delete(c);release(v);v=null}
   if(!v){if(!loaded.has(e.id)){load(e);continue}v=take(e);if(!v)continue;active.set(c,v)}
   v.root.position.set(c.x,c.dy??c.y??0,c.z);v.root.rotation.order='YXZ';v.root.rotation.set(c.rx||0,c.h||0,c.rz||0);
   if(v.mixer)v.mixer.update(dt);
   updateWheelRig(v.wheelRig,{speed:Number(c.longitudinalSpeed??c.speed??c.v??0),steer:Number(c.frontWheelSteer??c.steerAngle??c.steer??c.turn?.t??0),dt,wheelTravel:c.gp?.travel||c.wheelTravel||null});
  }
 }
 function setPart(car,part,open){
  const v=active.get(car);if(!v)return false;const list=part==='doors'?v.doors:part==='hood'?v.hoods:part==='trunk'?v.trunks:[];
  if(!list.length)return false;for(const p of list){p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=part==='hood'?.55:-.55}}return true;
 }
 function nearby(x,z,radius){const out=[];for(const[car,v]of active){const d=Math.hypot(v.root.position.x-x,v.root.position.z-z);if(v.root.visible&&d<radius)out.push({car,root:v.root,entry:v.entry,modelIndex:INDEX[v.entry.id]??0,distance:d})}return out.sort((a,b)=>a.distance-b.distance)}
 function remove(car){const v=active.get(car);if(!v)return false;active.delete(car);release(v);return true}
 async function loadAll(){await registry();return Promise.all(entries.map(load))}
 function dispose(){for(const v of active.values())scene.remove(v.root);for(const a of pools.values())for(const v of a)scene.remove(v.root);active.clear();pools.clear()}
 return{sync,setPart,loadAll,dispose,registry,nearby,remove,get entries(){return entries.slice()},files:()=>entries.map(e=>e.file)};
}
