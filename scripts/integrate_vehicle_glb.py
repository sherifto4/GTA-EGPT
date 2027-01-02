from pathlib import Path
import re

path = Path("REDLINE-X-EGYPT-WORLD-v35.html")
source = path.read_text(encoding="utf-8")

def replace_once(old, new, label):
    global source
    if new in source:
        return
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"{label}: expected one anchor, found {count}")
    source = source.replace(old, new, 1)

# Keep the existing AI traffic GLB integration idempotent.
patches = [
(
"const THREE=await import('three').catch(e=>{document.body.innerHTML='<p style=\"padding:20px\">تعذر تحميل Three.js، تأكد من اتصال الإنترنت.</p>';throw e});",
"const THREE=await import('three').catch(e=>{document.body.innerHTML='<p style=\"padding:20px\">تعذر تحميل Three.js، تأكد من اتصال الإنترنت.</p>';throw e});\nconst {GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');\nconst {createVehicleManager}=await import('./redline-vehicle-models.js');"
),
(
"const scene=new THREE.Scene();scene.fog=new THREE.Fog(0xbcd9ec,350,900);",
"const scene=new THREE.Scene();scene.fog=new THREE.Fog(0xbcd9ec,350,900);\nconst vehicleManager=createVehicleManager({THREE,GLTFLoader,scene,maxActive:22});"
),
(
"if(T&&!meshes)initMeshes();",
"/* Real GLB vehicles are drawn by vehicleManager; skip procedural vehicle meshes. */"
),
(
"AI.update(dt,{x:fx,z:fz,radius:driving?340:clamp(sph.r*1.2,340,800),player:driving?player:null,dynamic:dyn,ground:groundAI,draw:driving?320:sph.r<2000?Math.max(420,sph.r*1.6):0});",
"AI.update(dt,{x:fx,z:fz,radius:driving?340:clamp(sph.r*1.2,340,800),player:driving?player:null,dynamic:dyn,ground:groundAI,draw:0});\n  vehicleManager.sync(AI.cars,dt,fx,fz,driving?320:Math.max(420,sph.r*1.6));"
),
(
"if(FLEET){for(const p of PAINTS)p.envMapIntensity=night?.35:1.4;\n   for(const f of FLEET){const c=f.ai;if(!c){f.m.visible=false;continue}f.m.position.set(c.x,c.dy,c.z);f.m.rotation.order='YXZ';f.m.rotation.set(c.rx,c.h,c.rz);\n    f.m.visible=driving?Math.hypot(c.x-player.x,c.z-player.z)<220:sph.r<2000}}",
"if(FLEET)for(const f of FLEET)f.m.visible=false;"
)
]
for old, new in patches:
    replace_once(old, new, "traffic integration")

# Replace the old three-model embedded/base64 loader with all nine repository GLBs.
start = source.find("async function loadCairoCars(){")
end = source.find("function placeFleet(){", start)
if start < 0 or end < 0:
    raise SystemExit("Could not locate Cairo vehicle loader boundaries")

new_loader = r'''async function loadCairoCars(){
  const {GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');
  const loader=new GLTFLoader();
  const BASE='https://raw.githubusercontent.com/sherifto4/GTA-EGPT/vehicle-glb-assets/assets/vehicles/';
  const FILES=[
    'champagne-grand-coupe.glb','silver-long-tail.glb','orange-track-special.glb',
    'slate-shark-supercar.glb','steel-blue-fastback.glb','city-taxi.glb',
    'school-bus.glb','fire-engine.glb','police-pursuit-saloon.glb'
  ];
  const LENGTHS=[4.5,5,5.2,4.8,4.7,4.5,9.5,7.4,4.6];
  const models=[];
  const wheelRE=/wheel|tyre|tire|rim/i,doorRE=/door/i,hoodRE=/hood|bonnet/i,trunkRE=/trunk|boot/i;
  function decorateVehicle(group){
    const wheels=[],doors=[],hoods=[],trunks=[];
    group.updateMatrixWorld(true);
    group.traverse(o=>{
      const name=(o.name||'').toLowerCase();
      if(wheelRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);wheels.push({node:o,front:p.z>0,base:o.rotation.clone()})}
      if(doorRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()})}
      if(hoodRE.test(name))hoods.push({node:o,base:o.rotation.clone()});
      if(trunkRE.test(name))trunks.push({node:o,base:o.rotation.clone()});
    });
    group.userData.wheelParts=wheels;
    group.userData.wheels=wheels.map(w=>w.node);
    group.userData.vehicleParts={doors,hoods,trunks};
    group.userData.setPart=(part,open)=>{
      const list=part==='doors'?doors:part==='hood'?hoods:part==='trunk'?trunks:[];
      for(const p of list){p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=(part==='hood'?.55:-.55)}}
      return list.length>0;
    };
    return group;
  }
  function cloneVehicle(model){const group=new THREE.Group();group.add(model.clone(true));return decorateVehicle(group)}
  for(let i=0;i<FILES.length;i++){
    const gltf=await loader.loadAsync(BASE+FILES[i]),model=gltf.scene||gltf.scenes?.[0];
    if(!model)throw new Error('GLB scene missing: '+FILES[i]);
    await fixTextures({scene:model,parser:gltf.parser});
    model.traverse(o=>{if(o.isMesh){o.material=Array.isArray(o.material)?o.material.map(carPaint):carPaint(o.material);o.castShadow=true;o.receiveShadow=true}});
    model.updateMatrixWorld(true);
    const initial=new THREE.Box3().setFromObject(model),size=initial.getSize(new THREE.Vector3());
    if(!Number.isFinite(size.x+size.y+size.z)||Math.max(size.x,size.z)<.01)throw new Error('Invalid GLB bounds: '+FILES[i]);
    if(size.x>size.z)model.rotation.y=Math.PI/2;
    model.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x,-bounds.min.y,-center.z);
    const root=new THREE.Group();root.add(model);root.scale.setScalar(LENGTHS[i]/Math.max(size.x,size.z));
    decorateVehicle(root);models.push(root);
  }
  // The player garage contains all nine independently selectable real GLB models.
  myCar.clear();myCar.add(models[0].clone());decorateVehicle(myCar);
  carList=[myCar];
  for(let i=1;i<models.length;i++){const group=cloneVehicle(models[i]);group.visible=false;scene.add(group);carList.push(group)}
  // Traffic vehicles use the same nine assets, without sharing the player's instance.
  FLEET=[...cars,...ringCars].map((c,i)=>{const m=cloneVehicle(models[i%models.length]);scene.add(m);return{c,m,k:i%models.length}});
  FLEET.models=models;FLEET.decorate=decorateVehicle;
  if(carMesh){scene.remove(carMesh);carMesh.geometry.dispose();carMesh=null}
  console.info('[REDLINE] Loaded all '+models.length+' player GLB vehicles');
}
'''
source = source[:start] + new_loader + source[end:]

replace_once(
"const m=FLEET.models[f.k].clone();m.traverse(o=>{if(o.isMesh)o.castShadow=true});myCar.add(m);",
"const m=FLEET.models[f.k].clone();m.traverse(o=>{if(o.isMesh)o.castShadow=true});myCar.add(m);FLEET.decorate(myCar);",
"player model swap"
)
replace_once(
"for(const w of k.userData.wheels||[])w.rotation.x+=player.speed*dt/.46;",
"for(const w of k.userData.wheelParts||[]){w.node.rotation.x+=player.speed*dt/.46;if(w.front)w.node.rotation.y=car.steer*.48;}",
"player wheel animation"
)

replace_once(
"const spec=()=>SPECS[carI===0?car.kind:carI<3?carI:0];",
"const spec=()=>SPECS[([0,0,2,2,0,1,2,0,2][carI===0?car.kind:carI]??0)];",
"vehicle-specific driving specs"
)
replace_once(
"button('غيّر العربية',()=>{ensureAlex();carList[carI].visible=false;carI=(carI+1)%carList.length;carList[carI].visible=true});",
"button('غيّر العربية',()=>{const count=Math.min(9,carList.length);carList[carI].visible=false;carI=(carI+1)%count;car.kind=carI;carList[carI].visible=true});",
"nine-car garage selector"
)
replace_once(
"if(FLEET)for(const f of FLEET)f.m.visible=false;",
"if(FLEET){for(const p of PAINTS)p.envMapIntensity=night?.35:1.4;\n   for(const f of FLEET){const c=f.ai;if(!c){f.m.visible=false;continue}f.m.position.set(c.x,c.dy,c.z);f.m.rotation.order='YXZ';f.m.rotation.set(c.rx,c.h,c.rz);\n    f.m.visible=driving?Math.hypot(c.x-player.x,c.z-player.z)<220:sph.r<2000}}",
"keep enterable fleet visible"
)


replace_once(
"f.m.rotation.set(c.rx,c.h,c.rz);",
"f.m.rotation.set(c.rx,c.h,c.rz);for(const w of f.m.userData.wheelParts||[]){w.node.rotation.copy(w.base);w.node.rotation.x+=Math.max(0,c.v||0)*dt/.46;if(w.front)w.node.rotation.y=(c.turn?.t||0)*.35}",
"traffic wheel spin and front steering"
)
replace_once(
"ctrl.append(exit,camBtn,gearBtn,fix,full,dn,up);",
"ctrl.append(exit,camBtn,gearBtn,fix,full,dn,up);\nconst partButtons={};\nfor(const [part,label] of [['doors','الأبواب'],['hood','الكبوت'],['trunk','الشنطة']]){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{const v=carList[carI],state=v.userData.partState||(v.userData.partState={});state[part]=!state[part];v.userData.setPart?.(part,state[part])};partButtons[part]=b;ctrl.appendChild(b)}\\nfunction syncPartButtons(){const v=carList[carI];for(const part of Object.keys(partButtons))partButtons[part].style.display=v?.userData.vehicleParts?.[part]?.length?'':'none'}",
"conditional moving-body controls"
)
# Repair any earlier duplicate/literal-newline controls from an interrupted integration attempt.
bad_controls = r"""\\nconst partButtons={};\\nfor(const [part,label] of [['doors','الأبواب'],['hood','الكبوت'],['trunk','الشنطة']]){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{const v=carList[carI],state=v.userData.partState||(v.userData.partState={});state[part]=!state[part];v.userData.setPart?.(part,state[part])};partButtons[part]=b;ctrl.appendChild(b)}\\nfunction syncPartButtons(){const v=carList[carI];for(const part of Object.keys(partButtons))partButtons[part].style.display=v?.userData.vehicleParts?.[part]?.length?'':'none'}"""
if bad_controls in source:
    source = source.replace(bad_controls, "", 1)
simple_controls = """const partButtons=[['الأبواب','doors'],['الكبوت','hood'],['الشنطة','trunk']].map(([label,part])=>{let open=false;const b=document.createElement('button');b.textContent=label;b.onclick=()=>{const k=carList[carI],ok=k?.userData?.setPart?.(part,!open);if(ok)open=!open;else b.textContent=label+' · غير متاح'};ctrl.appendChild(b);return b});"""
if simple_controls in source:
    source = source.replace(simple_controls, "", 1)

replace_once(
"near=findCar();enter.style.display=near?'block':'none'}",
"near=findCar();enter.style.display=near?'block':'none';syncPartButtons()}",
"show controls only for available GLB parts"
)

path.write_text(source, encoding="utf-8")
print("Integrated nine GLB player vehicles and traffic fleet.")
