/* REDLINE-X vehicle asset registry. The manifest is the only vehicle catalogue. */
export function createVehicleManager({THREE,GLTFLoader,scene,maxActive=22,manifestUrl=new URL('./assets/vehicles/vehicle-manifest.json',import.meta.url).href}){
 const loader=new GLTFLoader(),loaded=new Map(),pending=new Map(),active=new Map(),pools=new Map();
 let entries=[],registryReady=null,registryStarted=false,registryLoaded=false;
 const wheelRx=/(wheel|tire|tyre|rim)/i,doorRx=/door/i,hoodRx=/(hood|bonnet)/i,trunkRx=/(trunk|boot)/i;
 const trafficClasses={0:['car','sports','police'],1:['taxi'],2:['taxi','car'],3:['sports','car'],4:['emergency','police'],5:['bus']};
 function registry(){if(!registryReady)registryReady=fetch(manifestUrl).then(r=>{if(!r.ok)throw new Error('Vehicle manifest HTTP '+r.status);return r.json()}).then(data=>{if(!Array.isArray(data.vehicles))throw new Error('Invalid vehicle manifest');entries=data.vehicles.filter(v=>v&&v.enabled!==false&&v.file&&v.id&&v.roles?.includes('traffic'));return data}).catch(e=>{registryReady=null;console.error('[Vehicle registry]',e);throw e});return registryReady}
 function url(entry){return new URL(entry.file,manifestUrl).href}
 async function load(entry){if(loaded.has(entry.id))return loaded.get(entry.id);if(pending.has(entry.id))return pending.get(entry.id);
  const p=loader.loadAsync(url(entry)).then(g=>{const root=g.scene||g.scenes?.[0];if(!root)throw new Error('GLB has no scene: '+entry.file);root.updateMatrixWorld(true);
   const bounds=new THREE.Box3().setFromObject(root),size=bounds.getSize(new THREE.Vector3()),longest=Math.max(size.x,size.z);
   if(!Number.isFinite(longest)||longest<.01)throw new Error('Invalid GLB bounds: '+entry.file);
   root.scale.multiplyScalar((Number(entry.targetLength)||longest)/longest);root.updateMatrixWorld(true);
   const box=new THREE.Box3().setFromObject(root),center=box.getCenter(new THREE.Vector3());root.position.x-=center.x;root.position.y-=box.min.y;root.position.z-=center.z;
   const model={root,animations:g.animations||[],entry};loaded.set(entry.id,model);pending.delete(entry.id);return model
  }).catch(e=>{pending.delete(entry.id);console.error('[Vehicle GLB]',entry.file,e);return null});pending.set(entry.id,p);return p}
 function make(entry){const base=loaded.get(entry.id);if(!base)return null;const root=new THREE.Group(),modelRoot=base.root.clone(true);root.add(modelRoot);
  const wheels=[],doors=[],hoods=[],trunks=[];modelRoot.updateMatrixWorld(true);
  modelRoot.traverse(o=>{const name=o.name||'',p=new THREE.Vector3();o.getWorldPosition(p);
   if(wheelRx.test(name))wheels.push({node:o,front:p.z>0,base:o.rotation.clone()});
   if(doorRx.test(name))doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()});
   if(hoodRx.test(name))hoods.push({node:o,base:o.rotation.clone()});if(trunkRx.test(name))trunks.push({node:o,base:o.rotation.clone()})});
  root.userData.vehicle=true;scene.add(root);const mixer=base.animations.length?new THREE.AnimationMixer(root):null;if(mixer)for(const clip of base.animations)mixer.clipAction(clip).play();
  return{root,wheels,doors,hoods,trunks,entry,lastHeading:null,mixer}}
 function choose(car){const allowed=trafficClasses[car.type]||trafficClasses[0],candidates=entries.filter(e=>allowed.includes(e.class)),pool=candidates.length?candidates:entries;return pool.length?pool[Math.abs((car.id||1)*37+(car.type||0)*11)%pool.length]:null}
 function take(entry){const list=pools.get(entry.id),v=list?.pop();if(v){v.root.visible=true;return v}return make(entry)}
 function release(v){v.root.visible=false;let list=pools.get(v.entry.id);if(!list)pools.set(v.entry.id,list=[]);list.push(v)}
 function sync(cars,dt,focusX,focusZ,radius){if(!registryStarted){registryStarted=true;registry().then(()=>{registryLoaded=true}).catch(e=>console.error('[Vehicle registry]',e));return}if(!registryLoaded)return;
  const visible=cars.filter(c=>!c.dead&&!c.ext&&Math.hypot(c.x-focusX,c.z-focusZ)<radius).sort((a,b)=>Math.hypot(a.x-focusX,a.z-focusZ)-Math.hypot(b.x-focusX,b.z-focusZ)).slice(0,maxActive),wanted=new Set(visible);
  for(const[car,v]of active)if(!wanted.has(car)){active.delete(car);release(v)}
  for(const c of visible){const entry=choose(c);if(!entry)continue;let v=active.get(c);if(v&&v.entry.id!==entry.id){active.delete(c);release(v);v=null}
   if(!v){if(!loaded.has(entry.id)){load(entry);continue}v=take(entry);if(!v)continue;active.set(c,v)}
   v.root.position.set(c.x,c.dy||c.y||0,c.z);v.root.rotation.order='YXZ';v.root.rotation.set(c.rx||0,c.h||0,c.rz||0);
   const heading=c.h||0,delta=v.lastHeading===null?0:Math.atan2(Math.sin(heading-v.lastHeading),Math.cos(heading-v.lastHeading));v.lastHeading=heading;
   const steer=dt>0?THREE.MathUtils.clamp(delta/dt*.08,-.45,.45):0;if(v.mixer)v.mixer.update(dt);const speed=Math.max(0,Math.min(45,c.v||0));
   for(const w of v.wheels){w.node.rotation.copy(w.base);w.node.rotation.x-=speed*dt*.7;if(w.front)w.node.rotation.y+=steer}}
 }
 function setPart(car,part,open){const v=active.get(car);if(!v)return false;const list=part==='doors'?v.doors:part==='hood'?v.hoods:part==='trunk'?v.trunks:[];if(!list.length)return false;
  for(const p of list){p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=part==='hood'?.55:-.55}}return true}
 async function loadAll(){await registry();return Promise.all(entries.map(load))}
 function setEnabled(id,enabled){const e=entries.find(v=>v.id===id);if(!e)return false;e.enabled=!!enabled;return true}
 function dispose(){for(const v of active.values())scene.remove(v.root);for(const list of pools.values())for(const v of list)scene.remove(v.root);active.clear();pools.clear()}
 return{sync,setPart,loadAll,dispose,registry,get entries(){return entries.slice()},setEnabled,files:()=>entries.map(e=>e.file)}
}
