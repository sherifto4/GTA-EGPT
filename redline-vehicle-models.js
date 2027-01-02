/* REDLINE-X GLB vehicle manager.
 * Original GLB meshes/materials are cloned; no procedural vehicle fallback.
 * AI instances never autoplay GLB clips, so interactive parts stay at rest.
 */
export function createVehicleManager({THREE, GLTFLoader, scene, maxActive=22}) {
  const ROOT='https://raw.githubusercontent.com/sherifto4/GTA-EGPT/main/assets/vehicles/';
  const files=[
    'champagne-grand-coupe.glb','silver-long-tail.glb','orange-track-special.glb',
    'slate-shark-supercar.glb','steel-blue-fastback.glb','city-taxi.glb',
    'school-bus.glb','fire-engine.glb','police-pursuit-saloon.glb'
  ];
  const loaded=new Map(),pending=new Map(),active=new Map(),pool=[];
  const loader=new GLTFLoader();
  const typeFiles={0:[0,1,2,3,4,8],1:[5],2:[5],3:[2,3],4:[7],5:[6]};
  const patterns={
    wheel:/(wheel|tire|tyre|rim)/i,door:/(door|porte|tuer)/i,
    hood:/(hood|bonnet|engine.?cover)/i,trunk:/(trunk|boot|tailgate)/i,
    window:/(window|glass|windscreen|windshield)/i,
    steering:/(steering.?wheel|steer.?wheel|volant)/i
  };
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function choose(car){const a=typeFiles[car.type]||typeFiles[0];return a[Math.abs((car.id||1)*37+car.type*11)%a.length]}
  function classify(root){
    const parts={wheels:[],doors:[],hood:[],trunk:[],windows:[],steering:[],other:[]};
    root.updateMatrixWorld(true);
    root.traverse(o=>{
      if(!o.isObject3D||o===root)return;
      const n=(o.name||'').trim();
      if(!n)return;
      const p=new THREE.Vector3();o.getWorldPosition(p);
      const entry={node:o,basePosition:o.position.clone(),baseRotation:o.rotation.clone(),baseQuaternion:o.quaternion.clone(),name:n};
      if(patterns.wheel.test(n))parts.wheels.push({...entry,front:p.z>0});
      if(patterns.door.test(n))parts.doors.push({...entry,side:p.x<0?-1:1});
      if(patterns.hood.test(n))parts.hood.push(entry);
      if(patterns.trunk.test(n))parts.trunk.push(entry);
      if(patterns.window.test(n))parts.windows.push(entry);
      if(patterns.steering.test(n))parts.steering.push(entry);
    });
    const report={};
    for(const [k,v] of Object.entries(parts))report[k]=v.length?'detected':'unsupported';
    return {parts,report};
  }
  function load(index){
    if(loaded.has(index))return Promise.resolve(loaded.get(index));
    if(pending.has(index))return pending.get(index);
    const p=loader.loadAsync(ROOT+files[index]).then(g=>{
      const root=g.scene||g.scenes?.[0];if(!root)throw new Error('GLB scene missing');
      root.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3());
      const length=Math.max(size.z,size.x,.01),target=[4.5,5,5.2,4.8,4.7,4.5,9.5,7.4,4.6][index];
      root.scale.multiplyScalar(target/length);root.updateMatrixWorld(true);
      const b=new THREE.Box3().setFromObject(root),center=b.getCenter(new THREE.Vector3());
      root.position.x-=center.x;root.position.y-=b.min.y;root.position.z-=center.z;
      const data={root,animations:g.animations||[]};loaded.set(index,data);return data;
    }).catch(e=>{console.error('[Vehicle GLB]',files[index],e);return null}).finally(()=>pending.delete(index));
    pending.set(index,p);return p;
  }
  function make(index){
    const base=loaded.get(index);if(!base)return null;
    const modelRoot=base.root.clone(true),root=new THREE.Group();root.add(modelRoot);
    const {parts,report}=classify(modelRoot);
    root.userData.vehicle=true;root.userData.vehicleFeatureReport=report;
    scene.add(root);
    // Deliberately no AnimationMixer autoplay: AI doors/windows must remain closed.
    return {root,parts,index,spin:0,lastHeading:null,mode:'ai'};
  }
  function sync(cars,dt,focusX,focusZ,radius){
    const visible=cars.filter(c=>!c.dead&&!c.ext&&Math.hypot(c.x-focusX,c.z-focusZ)<radius)
      .sort((a,b)=>Math.hypot(a.x-focusX,a.z-focusZ)-Math.hypot(b.x-focusX,b.z-focusZ)).slice(0,maxActive);
    const wanted=new Set(visible);
    for(const [car,v] of active)if(!wanted.has(car)){v.root.visible=false;active.delete(car);pool.push(v)}
    for(const c of visible){
      let v=active.get(c);
      if(!v){const index=choose(c);if(!loaded.has(index)){load(index);continue}
        v=pool.pop()||make(index);if(!v)continue;
        if(v.index!==index){scene.remove(v.root);v=make(index);if(!v)continue}
        v.root.visible=true;v.mode='ai';active.set(c,v)}
      v.root.position.set(c.x,c.dy||c.y||0,c.z);
      v.root.rotation.order='YXZ';v.root.rotation.set(c.rx||0,c.h||0,c.rz||0);
      let dh=0;if(v.lastHeading!==null)dh=Math.atan2(Math.sin((c.h||0)-v.lastHeading),Math.cos((c.h||0)-v.lastHeading));
      v.lastHeading=c.h||0;
      const steer=dt>0?clamp(dh/dt*.08,-.45,.45):0,speed=clamp(c.v||0,0,45);
      for(const w of v.parts.wheels){w.node.rotation.copy(w.baseRotation);w.node.rotation.x-=speed*dt*.7;if(w.front)w.node.rotation.y+=steer}
      // AI mode explicitly restores every detected interactive part to its GLB rest pose.
      for(const key of ['doors','hood','trunk','windows','steering'])for(const p of v.parts[key])p.node.rotation.copy(p.baseRotation);
    }
  }
  function setPart(car,part,open){
    const v=active.get(car);if(!v||v.mode!=='player')return false;
    const key=({doors:'doors',hood:'hood',trunk:'trunk',windows:'windows'})[part],list=key&&v.parts[key];
    if(!list?.length)return false;
    for(const p of list){p.node.rotation.copy(p.baseRotation);
      if(open){if(part==='doors')p.node.rotation.y+=.85*p.side;else if(part==='hood')p.node.rotation.x+=.55;else if(part==='trunk')p.node.rotation.x-=.55;else p.node.position.y+=.18}}
    return true;
  }
  function setMode(car,mode){const v=active.get(car);if(!v||!['ai','player'].includes(mode))return false;v.mode=mode;
    if(mode==='ai')for(const key of ['doors','hood','trunk','windows','steering'])for(const p of v.parts[key]){p.node.position.copy(p.basePosition);p.node.rotation.copy(p.baseRotation)}
    return true}
  function getFeatures(car){const v=active.get(car);return v?{...v.root.userData.vehicleFeatureReport}:null}
  function dispose(){for(const v of [...active.values(),...pool])scene.remove(v.root);active.clear();pool.length=0}
  return {sync,setPart,setMode,getFeatures,loadAll:()=>Promise.all(files.map((_,i)=>load(i))),dispose,files};
}
