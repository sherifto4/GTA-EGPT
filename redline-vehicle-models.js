/* REDLINE-X GLB vehicle manager. Real models only; no procedural vehicle fallback. */
export function createVehicleManager({THREE, GLTFLoader, scene, maxActive=22}) {
  const ROOT='https://raw.githubusercontent.com/sherifto4/GTA-EGPT/main/assets/vehicles/';
  const files=[
    'champagne-grand-coupe.glb','silver-long-tail.glb','orange-track-special.glb',
    'slate-shark-supercar.glb','steel-blue-fastback.glb','city-taxi.glb',
    'school-bus.glb','fire-engine.glb','police-pursuit-saloon.glb'
  ];
  const loaded=new Map(),pending=new Map(),active=new Map(),pool=[];
  const loader=new GLTFLoader();
  const typeFiles={
    0:[0,1,2,3,4,8], 1:[5], 2:[5], 3:[2,3], 4:[7], 5:[6]
  };
  const wheelRx=/(wheel|tire|tyre|rim)/i,doorRx=/door/i,hoodRx=/(hood|bonnet)/i,trunkRx=/(trunk|boot)/i,windowRx=/(window|windshield|windscreen)/i,steerRx=/(steering.?wheel|steer.?wheel)/i;
  function choose(car){
    const a=typeFiles[car.type]||typeFiles[0];
    return a[Math.abs((car.id||1)*37+car.type*11)%a.length];
  }
  function load(index){
    if(loaded.has(index))return Promise.resolve(loaded.get(index));
    if(pending.has(index))return pending.get(index);
    const p=loader.loadAsync(ROOT+files[index]).then(g=>{
      const root=g.scene;
      root.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3());
      const length=Math.max(size.z,size.x,0.01);
      const target=[4.5,5.0,5.2,4.8,4.7,4.5,9.5,7.4,4.6][index];
      root.scale.multiplyScalar(target/length);
      root.updateMatrixWorld(true);
      const b=new THREE.Box3().setFromObject(root),center=b.getCenter(new THREE.Vector3());
      root.position.x-=center.x; root.position.y-=b.min.y; root.position.z-=center.z;
      const wheels=[];
      root.traverse(o=>{
        if(!o.isObject3D||!wheelRx.test(o.name||''))return;
        const p=new THREE.Vector3();o.getWorldPosition(p);
        wheels.push({node:o,front:p.z>0,base:o.rotation.clone()});
      });
      const model={root,wheels,animations:g.animations||[]};
      loaded.set(index,model);pending.delete(index);return model;
    }).catch(e=>{pending.delete(index);console.error('[Vehicle GLB]',files[index],e);return null});
    pending.set(index,p);return p;
  }
  function make(index){
    const base=loaded.get(index);if(!base)return null;
    const modelRoot=base.root.clone(true);
    const root=new THREE.Group();root.add(modelRoot);
    const wheels=[],doors=[],hoods=[],trunks=[],windows=[],steering=[];
    modelRoot.updateMatrixWorld(true);
    modelRoot.traverse(o=>{
      const name=(o.name||'').replace(/[\\s_-]+/g,'');
      const p=new THREE.Vector3();o.getWorldPosition(p);
      if(wheelRx.test(name))wheels.push({node:o,front:p.z>0,base:o.rotation.clone()});
      if(doorRx.test(name))doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()});
      if(hoodRx.test(name))hoods.push({node:o,base:o.rotation.clone()});
      if(trunkRx.test(name))trunks.push({node:o,base:o.rotation.clone()});
      if(windowRx.test(name))windows.push({node:o,base:o.position.clone()});
      if(steerRx.test(name))steering.push({node:o,base:o.rotation.clone()});
    });
    root.userData.vehicle=true;
    scene.add(root);
    const mixer=base.animations.length?new THREE.AnimationMixer(root):null;if(mixer)for(const clip of base.animations)mixer.clipAction(clip).play();
    return {root,wheels,doors,hoods,trunks,windows,steering,index,spin:0,lastHeading:null,mixer,features:{wheels:wheels.length,doors:doors.length,hood:hoods.length,trunk:trunks.length,windows:windows.length,steeringWheel:steering.length}};
  }
  function sync(cars,dt,focusX,focusZ,radius){
    const visible=cars.filter(c=>!c.dead&&!c.ext&&Math.hypot(c.x-focusX,c.z-focusZ)<radius)
      .sort((a,b)=>Math.hypot(a.x-focusX,a.z-focusZ)-Math.hypot(b.x-focusX,b.z-focusZ))
      .slice(0,maxActive);
    const wanted=new Set(visible);
    for(const [car,v] of active)if(!wanted.has(car)){v.root.visible=false;active.delete(car);pool.push(v)}
    for(const c of visible){
      let v=active.get(c);
      if(!v){
        const index=choose(c),cached=loaded.get(index);
        if(!cached){load(index);continue}
        v=pool.pop()||make(index);
        if(!v)continue;
        if(v.index!==index){scene.remove(v.root);v=make(index);if(!v)continue}
        v.root.visible=true;active.set(c,v);
      }
      v.root.position.set(c.x,c.dy||c.y||0,c.z);
      v.root.rotation.order='YXZ';v.root.rotation.set(c.rx||0,c.h||0,c.rz||0);
      let dh=0;if(v.lastHeading!==null){dh=Math.atan2(Math.sin((c.h||0)-v.lastHeading),Math.cos((c.h||0)-v.lastHeading))}v.lastHeading=c.h||0;
      const steer=dt>0?THREE.MathUtils.clamp(dh/dt*.08,-.45,.45):0;
      if(v.mixer)v.mixer.update(dt);
      const speed=Math.max(0,Math.min(45,c.v||0));
      for(const w of v.wheels){w.node.rotation.copy(w.base);w.node.rotation.x-=speed*dt*.7;if(w.front)w.node.rotation.y+=steer}for(const p of v.steering){p.node.rotation.copy(p.base);p.node.rotation.y+=steer*.8}
    }
  }
  function setPart(car,part,open){
    const v=active.get(car);if(!v)return false;
    const list=part==='doors'?v.doors:part==='hood'?v.hoods:part==='trunk'?v.trunks:part==='windows'?v.windows:[];
    if(!list.length)return false;
    for(const p of list){if(part==='windows'){p.node.position.copy(p.base);p.node.position.y+=open?-.35:0;continue}p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=part==='hood'?.55:-.55}}
    return true;
  }
  function dispose(){for(const v of active.values())scene.remove(v.root);for(const v of pool)scene.remove(v.root);active.clear();pool.length=0}
  return {sync,setPart,loadAll:()=>Promise.all(files.map((_,i)=>load(i))),dispose,files};
}
