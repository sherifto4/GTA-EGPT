/* REDLINE-X GLB vehicle system.
 * Original GLB assets only. Detection is per-model and every feature is optional.
 * API: createVehicleManager({THREE,GLTFLoader,scene,maxActive})
 */
export function createVehicleManager({THREE,GLTFLoader,scene,maxActive=22}) {
  const ROOT='https://raw.githubusercontent.com/sherifto4/GTA-EGPT/main/assets/vehicles/';
  const files=['champagne-grand-coupe.glb','silver-long-tail.glb','orange-track-special.glb','slate-shark-supercar.glb','steel-blue-fastback.glb','city-taxi.glb','school-bus.glb','fire-engine.glb','police-pursuit-saloon.glb'];
  const loaded=new Map(),pending=new Map(),active=new Map(),pool=[],playerVehicles=new Map();
  const loader=new GLTFLoader();
  const typeFiles={0:[0,1,2,3,4,8],1:[5],2:[5],3:[2,3],4:[7],5:[6]};
  const rx={
    wheel:/(wheel|tire|tyre|rim)/i,
    door:/(door|front.?left.?panel|front.?right.?panel|rear.?left.?panel|rear.?right.?panel)/i,
    hood:/(hood|bonnet|engine.?cover)/i, trunk:/(trunk|boot|tailgate)/i,
    window:/(window|glass.?panel|windshield|windscreen)/i,
    steering:/(steering.?wheel|steer.?wheel|volant)/i
  };
  const norm=s=>String(s||'').toLowerCase().replace(/[ _-]+/g,'');
  function classify(o) {
    const n=norm(o.name),u=o.userData||{};
    if(rx.wheel.test(n))return 'wheel';
    if(rx.door.test(n))return 'door';
    if(rx.hood.test(n))return 'hood';
    if(rx.trunk.test(n))return 'trunk';
    if(rx.window.test(n))return 'window';
    if(rx.steering.test(n))return 'steering';
    if(u.vehiclePart&&['wheel','door','hood','trunk','window','steering'].includes(u.vehiclePart))return u.vehiclePart;
    return '';
  }
  function choose(car){const a=typeFiles[car.type]||typeFiles[0];return a[Math.abs((car.id||1)*37+car.type*11)%a.length]}
  function inspect(root) {
    root.updateMatrixWorld(true);
    const parts={wheel:[],door:[],hood:[],trunk:[],window:[],steering:[],extra:[]};
    root.traverse(o=>{
      if(!o.isObject3D||o===root)return;
      const kind=classify(o);
      if(kind){const p=new THREE.Vector3();o.getWorldPosition(p);let axis=new THREE.Vector3(1,0,0),radius=.36;if(kind==='wheel'&&o.geometry){if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();const b=o.geometry.boundingBox;if(b){const d=[b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z];const k=d.indexOf(Math.min(...d));axis.set(k===0?1:0,k===1?1:0,k===2?1:0);const r=d.filter((_,i)=>i!==k).sort((a,b)=>b-a);radius=Math.max(.12,(r[0]+r[1])*.25);}}parts[kind].push({node:o,base:o.rotation.clone(),baseQ:o.quaternion.clone(),positionBase:o.position.clone(),localPosition:o.position.clone(),position:p,axis,radius,spin:0,side:p.x<0?-1:1});}
      else if(o.userData&&o.userData.vehicleMovable===true)parts.extra.push({node:o,base:o.rotation.clone(),position:o.getWorldPosition(new THREE.Vector3())});
    });
    const wheelZ=parts.wheel.map(p=>p.position.z).sort((a,b)=>a-b);
    const frontZ=wheelZ.length?wheelZ[wheelZ.length-1]:0;
    for(const p of parts.wheel)p.front=p.position.z>=frontZ-.35;
    const report={};for(const k of Object.keys(parts))report[k]=parts[k].length;
    return {parts,report};
  }
  function load(index){
    if(loaded.has(index))return Promise.resolve(loaded.get(index));
    if(pending.has(index))return pending.get(index);
    const p=loader.loadAsync(ROOT+files[index]).then(g=>{
      const root=g.scene;root.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3());
      const length=Math.max(size.z,size.x,.01),target=[4.5,5,5.2,4.8,4.7,4.5,9.5,7.4,4.6][index];
      root.scale.multiplyScalar(target/length);root.updateMatrixWorld(true);
      const b=new THREE.Box3().setFromObject(root),center=b.getCenter(new THREE.Vector3());
      root.position.x-=center.x;root.position.y-=b.min.y;root.position.z-=center.z;root.updateMatrixWorld(true);
      const inspected=inspect(root),model={root,animations:g.animations||[],...inspected};
      loaded.set(index,model);pending.delete(index);
      console.info('[REDLINE GLB inspected]',files[index],model.report);
      return model;
    }).catch(e=>{pending.delete(index);console.error('[REDLINE GLB load]',files[index],e);return null});
    pending.set(index,p);return p;
  }
  function make(index) {
    const base=loaded.get(index);if(!base)return null;
    const modelRoot=base.root.clone(true),root=new THREE.Group();root.add(modelRoot);
    const found=inspect(modelRoot);root.userData.vehicle=true;scene.add(root);
    return {root,modelRoot,index,parts:found.parts,report:found.report,spin:0,lastHeading:null,lastX:null,lastZ:null,mixer:null};
  }
  function setClosed(v) {
    for(const p of [...v.parts.door,...v.parts.hood,...v.parts.trunk,...v.parts.window]){p.node.rotation.copy(p.base);p.node.position.copy(p.positionBase);}
  }
  function setPart(car,part,open) {
    const v=active.get(car)||playerVehicles.get(car);if(!v)return false;
    const key=({doors:'door',door:'door',hood:'hood',trunk:'trunk',windows:'window',window:'window',steering:'steering',extra:'extra'})[part];
    const list=key&&v.parts[key];if(!list||!list.length)return false;
    for(const p of list){p.node.rotation.copy(p.base);p.node.position.copy(p.positionBase);if(!open)continue;
      if(key==='door')p.node.rotation.y+=.85*p.side;
      else if(key==='hood')p.node.rotation.x+=.55;
      else if(key==='trunk')p.node.rotation.x-=.55;
      else if(key==='window')p.node.position.y+=.28;
      else if(key==='steering')p.node.rotation.z+=.45;
      else p.node.rotation.x+=.35;
    }return true;
  }
  function sync(cars,dt,focusX,focusZ,radius) {
    const visible=cars.filter(c=>!c.dead&&!c.ext&&!playerVehicles.has(c)&&Math.hypot(c.x-focusX,c.z-focusZ)<radius)
      .sort((a,b)=>Math.hypot(a.x-focusX,a.z-focusZ)-Math.hypot(b.x-focusX,b.z-focusZ)).slice(0,maxActive);
    const wanted=new Set(visible);
    for(const [car,v] of active)if(!wanted.has(car)){v.root.visible=false;active.delete(car);pool.push(v)}
    for(const c of visible){
      let v=active.get(c);
      if(!v){const index=choose(c);if(!loaded.has(index)){load(index);continue;}v=pool.pop();
        if(v&&v.index!==index){scene.remove(v.root);v=null;}if(!v)v=make(index);if(!v)continue;
        v.lastX=v.lastZ=v.lastHeading=null;for(const w of v.parts.wheel){w.spin=0;w.node.quaternion.copy(w.baseQ);w.node.position.copy(w.localPosition);}
        setClosed(v);v.root.visible=true;active.set(c,v);}
      v.root.position.set(c.x,c.dy??c.y??0,c.z);v.root.rotation.order='YXZ';v.root.rotation.set(c.rx||0,c.h||0,c.rz||0);
      let dh=0;if(v.lastHeading!==null)dh=Math.atan2(Math.sin((c.h||0)-v.lastHeading),Math.cos((c.h||0)-v.lastHeading));v.lastHeading=c.h||0;
      const steer=dt>0?THREE.MathUtils.clamp(dh/dt*.08,-.45,.45):0;
      const dx=v.lastX===null?0:c.x-v.lastX,dz=v.lastZ===null?0:c.z-v.lastZ;v.lastX=c.x;v.lastZ=c.z;
      const signedDistance=dx*Math.sin(c.h||0)+dz*Math.cos(c.h||0);
      for(const w of v.parts.wheel){w.spin+=signedDistance/Math.max(.12,w.radius);const spinQ=new THREE.Quaternion().setFromAxisAngle(w.axis,w.spin),steerQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),w.front?steer:0);w.node.quaternion.copy(w.baseQ).premultiply(steerQ).multiply(spinQ);const p=w.localPosition;w.node.position.y=p.y+THREE.MathUtils.clamp((-(c.rx||0)*p.z+(c.rz||0)*p.x)*.45,-.16,.16);}
      // AI traffic never plays interactive animations.
      setClosed(v);
    }
  }
  function enterPlayer(car) {
    let v=active.get(car);
    if(v)active.delete(car);
    else {const index=choose(car);if(!loaded.has(index))return {ok:false,reason:'model-not-loaded'};v=make(index);}
    if(!v)return {ok:false,reason:'model-unavailable'};
    v.root.visible=true;v.lastHeading=null;playerVehicles.set(car,v);
    return {ok:true,features:{...v.report},unsupported:Object.keys(v.report).filter(k=>!v.report[k])};
  }
  function updatePlayer(car,input={},dt=0) {
    const v=playerVehicles.get(car);if(!v)return false;
    const distance=Number.isFinite(input.distance)?input.distance:(Number(input.speed??car.v??0)*dt);
    const steer=THREE.MathUtils.clamp(input.steer||0,-1,1)*.48;
    for(const w of v.parts.wheel){w.spin+=distance/Math.max(.12,w.radius);const spinQ=new THREE.Quaternion().setFromAxisAngle(w.axis,w.spin),steerQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),w.front?steer:0);w.node.quaternion.copy(w.baseQ).premultiply(steerQ).multiply(spinQ);}
    for(const p of v.parts.steering){p.node.rotation.copy(p.base);p.node.rotation.z+=(input.steer||0)*.55;}
    return true;
  }
  function exitPlayer(car,{restoreTraffic=true}={}) {
    const v=playerVehicles.get(car);if(!v)return false;
    playerVehicles.delete(car);setClosed(v);v.lastHeading=null;
    if(restoreTraffic){v.root.visible=true;active.set(car,v);}
    else{v.root.visible=false;pool.push(v);}
    return true;
  }
  function features(car){const v=active.get(car)||playerVehicles.get(car);return v?{...v.report}:null;}
  function dispose(){for(const v of [...active.values(),...playerVehicles.values(),...pool])scene.remove(v.root);active.clear();playerVehicles.clear();pool.length=0;}
  return {sync,setPart,enterPlayer,updatePlayer,exitPlayer,features,loadAll:()=>Promise.all(files.map((_,i)=>load(i))),dispose,files};
}
