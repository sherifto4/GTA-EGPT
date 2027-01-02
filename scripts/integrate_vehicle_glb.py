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
"const THREE=await import('three').catch(e=>{document.body.innerHTML='<p style=\"padding:20px\">تعذر تحميل Three.js، تأكد من اتصال الإنترنت.</p>';throw e});\nconst {GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');\nconst {createVehicleManager}=await import('./redline-vehicle-models.js');\nconst {createWheelRig,updateWheelRig}=await import('./redline-wheel-system.js');"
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
    if old.startswith("if(FLEET){for(const p of PAINTS)"):
        continue  # Keep the player-enterable GLB fleet visible.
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
  const manifestUrl=new URL('./assets/vehicles/vehicle-manifest.json',import.meta.url).href;
  const response=await fetch(manifestUrl);
  if(!response.ok)throw new Error('Vehicle manifest HTTP '+response.status);
  const registry=await response.json();
  const entries=(registry.vehicles||[]).filter(v=>v&&v.enabled!==false&&v.file&&v.roles?.includes('player')).sort((a,b)=>a.slot-b.slot);
  const models=[];
  const wheelRE=/wheel|tyre|tire|rim/i,doorRE=/door/i,hoodRE=/hood|bonnet/i,trunkRE=/trunk|boot/i;
  function decorateVehicle(group){
    const doors=[],hoods=[],trunks=[];
    group.updateMatrixWorld(true);
    const entry=group.userData.vehicleEntry||group.children.find(o=>o.userData?.vehicleEntry)?.userData.vehicleEntry||{};
    const wheelRig=createWheelRig(THREE,group,entry);
    group.traverse(o=>{
      const name=(o.name||'').toLowerCase();
      if(doorRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()})}
      if(hoodRE.test(name))hoods.push({node:o,base:o.rotation.clone()});
      if(trunkRE.test(name))trunks.push({node:o,base:o.rotation.clone()});
    });
    group.userData.wheelRig=wheelRig;
    group.userData.wheelParts=wheelRig.wheels;
    group.userData.wheels=wheelRig.wheels.map(w=>w.node);
    group.userData.vehicleParts={doors,hoods,trunks};
    group.userData.setPart=(part,open)=>{
      const list=part==='doors'?doors:part==='hood'?hoods:part==='trunk'?trunks:[];
      for(const p of list){p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=(part==='hood'?.55:-.55)}}
      return list.length>0;
    };
    return group;
  }
  function cloneVehicle(model){const group=new THREE.Group();group.add(model.clone(true));return decorateVehicle(group)}
  for(const entry of entries){
    const i=entry.slot,file=entry.file;
    const gltf=await loader.loadAsync(new URL(file,manifestUrl).href),model=gltf.scene||gltf.scenes?.[0];
    if(!model)throw new Error('GLB scene missing: '+file);
    await fixTextures({scene:model,parser:gltf.parser}).catch(e=>console.warn('[REDLINE] Texture repair skipped:',file,e));
    model.traverse(o=>{if(o.isMesh){o.material=Array.isArray(o.material)?o.material.map(carPaint):carPaint(o.material);o.castShadow=true;o.receiveShadow=true}});
    model.updateMatrixWorld(true);
    const initial=new THREE.Box3().setFromObject(model),size=initial.getSize(new THREE.Vector3());
    if(!Number.isFinite(size.x+size.y+size.z)||Math.max(size.x,size.z)<.01)throw new Error('Invalid GLB bounds: '+file);
    if(size.x>size.z)model.rotation.y=Math.PI/2;
    model.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x,-bounds.min.y,-center.z);
    const root=new THREE.Group();root.add(model);root.scale.setScalar(entry.targetLength/Math.max(size.x,size.z));
    root.userData.vehicleEntry=entry;decorateVehicle(root);models[i]=root;
  }
  // One active player root; the nine source models are shared as immutable templates.
  const first=entries[0];
  myCar.clear();myCar.add(models[first.slot].clone(true));decorateVehicle(myCar);
  carList=[myCar];carI=0;car.kind=first.slot;
  // Traffic gets independent instances selected only from enabled registry entries.
  FLEET=[...cars,...ringCars].map((c,i)=>{const entry=entries[i%entries.length],m=cloneVehicle(models[entry.slot]);scene.add(m);return{c,m,k:entry.slot}});
  FLEET.models=models;FLEET.decorate=decorateVehicle;
  if(carMesh){scene.remove(carMesh);carMesh.geometry.dispose();carMesh=null}
  refreshPlayerCarButton();syncPartButtons();
  window.REDLINE_APPLY_ALEX=city=>{for(let i=0;i<city.traffic.length;i++){const entry=entries[(i+5)%entries.length],t=city.traffic[i],m=t.m;m.clear();m.add(models[entry.slot].clone(true));decorateVehicle(m)}};
  if(ALEX)window.REDLINE_APPLY_ALEX(ALEX);
  console.info('[REDLINE] Loaded '+entries.length+' enabled GLB vehicles from vehicle-manifest.json');
}
'''
source = source[:start] + new_loader + source[end:]
replace_once(
"const m=new THREE.MeshPhysicalMaterial({map:old.map,normalMap:old.normalMap,metalness:.45,roughness:.28,\n    clearcoat:1,clearcoatRoughness:.03,envMap:carEnv,envMapIntensity:1.4});",
"const m=new THREE.MeshPhysicalMaterial().copy(old);\n  m.metalness=old.metalness??.45;m.roughness=old.roughness??.28;\n  m.clearcoat=1;m.clearcoatRoughness=.03;m.envMap=carEnv;m.envMapIntensity=1.4;",
"preserve original GLB material colors and maps"
)

replace_once(
"const m=FLEET.models[f.k].clone();m.traverse(o=>{if(o.isMesh)o.castShadow=true});myCar.add(m);",
"const m=FLEET.models[f.k].clone();m.traverse(o=>{if(o.isMesh)o.castShadow=true});myCar.add(m);FLEET.decorate(myCar);",
"player model swap"
)
replace_once(
"scene.remove(f.m);for(const l of[FLEET,PARKED]){const i=l.indexOf(f);if(i>=0)l.splice(i,1)}",
"if(f.ai&&AI){AI.remove(f.ai);f.ai.owner=null;f.ai.gone=true;}scene.remove(f.m);for(const l of[FLEET,PARKED]){const i=l.indexOf(f);if(i>=0)l.splice(i,1)}",
"remove AI ghost when player enters a traffic vehicle"
)
replace_once(
"const G_SPEC=[{wb:2.7,tr:1.75},{wb:2.7,tr:1.75},{wb:3.3,tr:1.9},{wb:1.9,tr:1.36},{wb:4.6,tr:2.1},{wb:6,tr:2.24}];  /* car taxi micro tuk truck bus */",
"const G_SPEC=[{wb:2.7,tr:1.75},{wb:2.7,tr:1.75},{wb:3.3,tr:1.9},{wb:1.9,tr:1.36},{wb:4.6,tr:2.1},{wb:6,tr:2.24}];  /* car taxi micro tuk truck bus */\nconst PLAYER_G_SPEC=[G_SPEC[0],G_SPEC[0],G_SPEC[0],G_SPEC[0],G_SPEC[0],G_SPEC[1],G_SPEC[5],G_SPEC[4],G_SPEC[0]];",
"vehicle-specific player ground profiles"
)
replace_once(
"const pose=GR.solve(player.x,player.z,player.h,G_SPEC[0],ref,up,floor);",
"const pose=GR.solve(player.x,player.z,player.h,PLAYER_G_SPEC[car.kind]||G_SPEC[0],ref,up,floor);",
"player ground profile"
)
replace_once(
"const q=GR.solve(m.position.x,m.position.z,m.rotation.y,G_SPEC[0],m.position.y,1.2);",
"const q=GR.solve(m.position.x,m.position.z,m.rotation.y,PLAYER_G_SPEC[p.k]||G_SPEC[0],m.position.y,1.2);",
"parked vehicle ground profile"
)
replace_once(
"updateWheelRig(k.userData.wheelRig,{speed:player.speed,steer:car.steer,dt,wheelTravel:gPlayer.travel||null});",
"for(const w of k.userData.wheelParts||[]){w.node.rotation.x+=player.speed*dt/.46;if(w.front)w.node.rotation.y=car.steer*.48;}",
"player wheel animation"
)

replace_once(
"const spec=()=>SPECS[carI===0?car.kind:carI<3?carI:0];",
"const spec=()=>SPECS[([0,0,2,2,0,1,2,0,2][carI===0?car.kind:carI]??0)];",
"vehicle-specific driving specs"
)
replace_once(
"button('غيّر العربية',()=>{const count=Math.min(9,carList.length);carList[carI].visible=false;carI=(carI+1)%count;car.kind=carI;carList[carI].visible=true});",
"const PLAYER_CAR_NAMES=['Champagne Grand Coupe','Silver Long Tail','Orange Track Special','Slate Shark Supercar','Steel Blue Fastback','City Taxi','School Bus','Fire Engine','Police Pursuit Saloon'];\nlet playerGarageButton=null;\nfunction refreshPlayerCarButton(){if(playerGarageButton)playerGarageButton.textContent='السيارة: '+(PLAYER_CAR_NAMES[car.kind??0]||'تحميل السيارات')+' · تغيير'}\nfunction selectPlayerCar(index){if(!FLEET?.models?.[index])return false;carList[carI].visible=false;myCar.clear();myCar.add(FLEET.models[index].clone(true));FLEET.decorate(myCar);carList=[myCar];carI=0;car.kind=index;myCar.visible=true;refreshPlayerCarButton();syncPartButtons();return true}\nplayerGarageButton=button('تحميل السيارات...',()=>selectPlayerCar(((car.kind??0)+1)%PLAYER_CAR_NAMES.length));",
"named nine-car player garage"
)
replace_once(
"f.m.rotation.set(c.rx,c.h,c.rz);",
"f.m.rotation.set(c.rx,c.h,c.rz);updateWheelRig(f.m.userData.wheelRig,{speed:c.v||0,steer:c.turn?.t||0,dt,wheelTravel:c.gp?.travel||null});",
"traffic wheel spin and front steering"
)
control_start = source.find("ctrl.append(exit,camBtn,gearBtn,fix,full,dn,up);")
control_end = source.find("addEventListener('resize'", control_start)
if control_start < 0 or control_end < 0:
    raise SystemExit("Could not locate driving control panel")
clean_controls = """ctrl.append(exit,camBtn,gearBtn,fix,full,dn,up);
const partButtons={};
for(const [part,label] of [['doors','الأبواب'],['hood','الكبوت'],['trunk','الشنطة']]){
  let open=false;
  const b=document.createElement('button');
  b.textContent=label;
  b.onclick=()=>{const v=carList[carI],ok=v?.userData?.setPart?.(part,!open);if(ok)open=!open};
  partButtons[part]=b;
  ctrl.appendChild(b);
}
function syncPartButtons(){
  const v=carList[carI];
  for(const part of Object.keys(partButtons))partButtons[part].style.display=v?.userData?.vehicleParts?.[part]?.length?'':'none';
}
"""
source = source[:control_start] + clean_controls + source[control_end:]

replace_once(
"ALEX=r.value;ALEX.city.rotation.y=ROT;",
"ALEX=r.value;if(window.REDLINE_APPLY_ALEX)window.REDLINE_APPLY_ALEX(ALEX);ALEX.city.rotation.y=ROT;",
"apply GLB models when Alexandria city is created"
)
replace_once(
"console.info('[REDLINE] Loaded '+entries.length+' enabled GLB vehicles from vehicle-manifest.json');",
"window.REDLINE_APPLY_ALEX=city=>{for(let i=0;i<city.traffic.length;i++){const t=city.traffic[i],m=t.m;m.clear();m.add(models[(i+5)%models.length].clone(true));decorateVehicle(m)}};if(ALEX)window.REDLINE_APPLY_ALEX(ALEX);\n  console.info('[REDLINE] Loaded '+entries.length+' enabled GLB vehicles from vehicle-manifest.json');",
"replace Alexandria traffic with GLB models"
)
replace_once(
"ALEX.place(t);for(const w of t.m.userData.wheelParts||[]){w.node.rotation.copy(w.base);w.node.rotation.x+=Math.abs(t.speed||0)*dt/.46}\n    t.m.visible=",
"ALEX.place(t);updateWheelRig(t.m.userData.wheelRig,{speed:(t.speed||0)*(t.dir||1),steer:0,dt});\n    t.m.visible=",
"animate Alexandria GLB traffic wheels"
)
replace_once(
"if(ALEX)for(const t of ALEX.traffic)t.m.visible=false;",
"/* Alexandria traffic remains visible with its GLB replacements. */",
"keep Alexandria GLB traffic visible"
)
replace_once(
"carList[carI].visible=false;carI=0;myCar.visible=true}",
"carList[carI].visible=false;carI=0;myCar.visible=true;refreshPlayerCarButton();syncPartButtons()}",
"refresh selected vehicle after entering a traffic car"
)
replace_once(
"near=findCar();enter.style.display=near?'block':'none'}",
"near=findCar();enter.style.display=near?'block':'none';syncPartButtons()}",
"show controls only for available GLB parts"
)

# Remove Alexandria's embedded GLB payloads and procedural vehicle geometry.
# Upgrade the already-patched empty wrappers to the final neutral container name.
source = source.replace("function vehicle(){const g=new THREE.Group();scene.add(g);return g}", "function makeVehicleContainer(){const g=new THREE.Group();scene.add(g);return g}")
source = source.replace("function hero(){const g=new THREE.Group();scene.add(g);return g}", "")

def replace_region(start_marker, end_marker, replacement, label):
    global source
    if replacement.strip() and replacement.strip() in source:
        return
    start_at = source.find(start_marker)
    if start_at < 0:
        if not replacement.strip():
            return
        raise SystemExit(f"{label}: start boundary not found")
    end_at = source.find(end_marker, start_at + len(start_marker))
    if end_at < 0:
        raise SystemExit(f"{label}: end boundary not found")
    current = source[start_at:end_at]
    if replacement.strip() and replacement.strip() in current:
        return
    source = source[:start_at] + replacement + source[end_at:]

replace_region(
    "function vehicle(type,color){",
    "\nyield;\n// hero sedan (original design)",
    "function makeVehicleContainer(){const g=new THREE.Group();scene.add(g);return g}\n",
    "remove Alexandria procedural traffic vehicle geometry"
)
replace_region(
    "function hero(){",
    "\nconst traffic=[];",
    "",
    "remove Alexandria procedural hero vehicle geometry"
)
replace_region(
    "// traffic optimisation: one mesh per material in each vehicle",
    "\nconst me={m:hero(),s:-60,off:6,v:0};",
    "",
    "remove obsolete procedural vehicle geometry merger"
)
alex_loader = r'''async function loadCars(){
  const {GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');
  const loader=new GLTFLoader();
  const manifestUrl=new URL('./assets/vehicles/vehicle-manifest.json',import.meta.url).href;
  const response=await fetch(manifestUrl);
  if(!response.ok)throw new Error('Vehicle manifest HTTP '+response.status);
  const registry=await response.json();
  const entries=(registry.vehicles||[]).filter(v=>v&&v.enabled!==false&&v.file&&v.roles?.includes('player')).sort((a,b)=>a.slot-b.slot);
  if(!entries.length)throw new Error('No enabled Alexandria/player GLB vehicles in vehicle-manifest.json');
  const templates=new Map();
  function decorate(group){
    const wheels=[],doors=[],hoods=[],trunks=[];
    group.updateMatrixWorld(true);
    group.traverse(o=>{
      const name=o.name||'',p=new THREE.Vector3();o.getWorldPosition(p);
      if(/wheel|tire|tyre|rim/i.test(name))wheels.push({node:o,front:p.z>0,base:o.rotation.clone()});
      if(/door/i.test(name))doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()});
      if(/hood|bonnet/i.test(name))hoods.push({node:o,base:o.rotation.clone()});
      if(/trunk|boot/i.test(name))trunks.push({node:o,base:o.rotation.clone()});
    });
    group.userData.vehicle=true;group.userData.wheelParts=wheels;group.userData.wheels=wheels.map(w=>w.node);
    group.userData.vehicleParts={doors,hoods,trunks};
    group.userData.setPart=(part,open)=>{
      const list=part==='doors'?doors:part==='hood'?hoods:part==='trunk'?trunks:[];
      for(const p of list){p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=(part==='hood'?.55:-.55)}}
      return list.length>0;
    };
    return group;
  }
  for(const entry of entries){
    const gltf=await loader.loadAsync(new URL(entry.file,manifestUrl).href);
    const model=gltf.scene||gltf.scenes?.[0];
    if(!model)throw new Error('GLB scene missing: '+entry.file);
    model.updateMatrixWorld(true);
    let box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
    if(!Number.isFinite(size.x+size.y+size.z)||Math.max(size.x,size.z)<.01)throw new Error('Invalid GLB bounds: '+entry.file);
    if(size.x>size.z)model.rotation.y=Math.PI/2;
    model.updateMatrixWorld(true);
    box=new THREE.Box3().setFromObject(model);size=box.getSize(new THREE.Vector3());
    model.scale.multiplyScalar((Number(entry.targetLength)||4.6)/Math.max(size.x,size.z));
    model.updateMatrixWorld(true);
    box=new THREE.Box3().setFromObject(model);const center=box.getCenter(new THREE.Vector3());
    model.position.set(-center.x,-box.min.y,-center.z);
    const root=new THREE.Group();root.add(model);decorate(root);templates.set(entry.id,root);
  }
  const first=templates.get(entries[0].id);
  me.m.clear();me.m.add(first.clone(true));decorate(me.m);
  return entries.map(entry=>{const group=templates.get(entry.id).clone(true);return decorate(group)});
}
'''
replace_region(
    "async function loadCars(){",
    "\nfunction place(v)",
    alex_loader,
    "replace embedded Alexandria GLB payloads with manifest loader"
)


source = source.replace("const m=vehicle(type,color);", "const m=makeVehicleContainer();")
source = source.replace("const me={m:hero(),s:-60,off:6,v:0};", "const me={m:makeVehicleContainer(),s:-60,off:6,v:0};")
source = source.replace("// your two GLB cars, embedded\n", "")
source = source.replace("// hero sedan (original design)\n", "")


replace_once(
"const me={s:0,off:0};\nCUR={plain:[]};drawCar(0,0,-Math.PI/2,PLAYER_COL);\nconst myCar=new THREE.Group();myCar.add(new THREE.Mesh(geometry(CUR.plain),std({roughness:.4,metalness:.2})));scene.add(myCar);carList=[myCar];",
"const me={s:0,off:0};\nconst myCar=new THREE.Group();myCar.userData.vehicle=true;scene.add(myCar);carList=[myCar];",
"remove procedural player placeholder car"
)
replace_once(
"/* السيارات المتحركة: نفس الأشكال، تتحدث كل إطار */\nlet carMesh=null;\nfunction updateCars(){\n if(AI){if(carMesh)carMesh.visible=false;return}\n if(FLEET){placeFleet();return}\n CUR={plain:[]};\n for(const c of cars){const x=c.axis==='h'?c.pos:c.lane,z=c.axis==='h'?c.lane:c.pos;\n  const rot=c.axis==='h'?(c.dir>0?0:Math.PI):(c.dir>0?-Math.PI/2:Math.PI/2);drawCar(x,z,rot,c.col)}\n for(const c of ringCars)drawCar(20*Math.cos(c.a),20*Math.sin(c.a),-c.a+Math.PI/2,c.col);\n if(carMesh)fill3(carMesh.geometry,CUR.plain);\n else{carMesh=new THREE.Mesh(geometry(CUR.plain),std({roughness:.4,metalness:.2}));carMesh.castShadow=carMesh.receiveShadow=true;carMesh.frustumCulled=false;scene.add(carMesh)}}",
"let carMesh=null;\nfunction updateCars(){if(carMesh)carMesh.visible=false}",
"remove procedural traffic rendering fallback"
)


# Keep the shared physics-driven wheel rig in generated HTML as well as in the hand-edited page.
wheel_import = "const {createWheelRig,updateWheelRig}=await import('./redline-wheel-system.js');"
manager_import = "const {createVehicleManager}=await import('./redline-vehicle-models.js');"
if wheel_import not in source and manager_import in source:
    source = source.replace(manager_import, manager_import + "\n" + wheel_import, 1)

def replace_function(name, replacement):
    global source
    pattern = rf"  function {name}\(group\)\{{[\s\S]*?\n  \}}"
    source, count = re.subn(pattern, replacement, source, count=1)
    if count != 1:
        raise SystemExit(f"Could not patch generated {name}() wheel rig")

replace_function("decorateVehicle", """  function decorateVehicle(group){
    const doors=[],hoods=[],trunks=[];
    group.updateMatrixWorld(true);
    const entry=group.userData.vehicleEntry||group.children.find(o=>o.userData?.vehicleEntry)?.userData.vehicleEntry||{};
    const wheelRig=createWheelRig(THREE,group,entry);
    group.traverse(o=>{
      const name=(o.name||'').toLowerCase();
      if(doorRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()})}
      if(hoodRE.test(name))hoods.push({node:o,base:o.rotation.clone()});
      if(trunkRE.test(name))trunks.push({node:o,base:o.rotation.clone()});
    });
    group.userData.wheelRig=wheelRig;
    group.userData.wheelParts=wheelRig.wheels;
    group.userData.wheels=wheelRig.wheels.map(w=>w.node);
    group.userData.vehicleParts={doors,hoods,trunks};
    group.userData.setPart=(part,open)=>{
      const list=part==='doors'?doors:part==='hood'?hoods:part==='trunk'?trunks:[];
      for(const p of list){p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=(part==='hood'?.55:-.55)}}
      return list.length>0;
    };
    return group;
  }""")
replace_function("decorate", """  function decorate(group){
    const doors=[],hoods=[],trunks=[];
    group.updateMatrixWorld(true);
    const entry=group.userData.vehicleEntry||group.children.find(o=>o.userData?.vehicleEntry)?.userData.vehicleEntry||{};
    const wheelRig=createWheelRig(THREE,group,entry);
    group.traverse(o=>{
      const name=o.name||'',p=new THREE.Vector3();o.getWorldPosition(p);
      if(/door/i.test(name))doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()});
      if(/hood|bonnet/i.test(name))hoods.push({node:o,base:o.rotation.clone()});
      if(/trunk|boot/i.test(name))trunks.push({node:o,base:o.rotation.clone()});
    });
    group.userData.vehicle=true;group.userData.wheelRig=wheelRig;group.userData.wheelParts=wheelRig.wheels;group.userData.wheels=wheelRig.wheels.map(w=>w.node);
    group.userData.vehicleParts={doors,hoods,trunks};
    group.userData.setPart=(part,open)=>{
      const list=part==='doors'?doors:part==='hood'?hoods:part==='trunk'?trunks:[];
      for(const p of list){p.node.rotation.copy(p.base);if(open){if(part==='doors')p.node.rotation.y+=.85*(p.side||1);else p.node.rotation.x+=(part==='hood'?.55:-.55)}}
      return list.length>0;
    };
    return group;
  }""")
source = source.replace(
    "const root=new THREE.Group();root.add(model);root.scale.setScalar(entry.targetLength/Math.max(size.x,size.z));\n    decorateVehicle(root);models[i]=root;",
    "const root=new THREE.Group();root.add(model);root.scale.setScalar(entry.targetLength/Math.max(size.x,size.z));\n    root.userData.vehicleEntry=entry;decorateVehicle(root);models[i]=root;"
)
source = source.replace(
    "const root=new THREE.Group();root.add(model);decorate(root);templates.set(entry.id,root);",
    "const root=new THREE.Group();root.add(model);root.userData.vehicleEntry=entry;decorate(root);templates.set(entry.id,root);"
)
source = source.replace(
    "for(const w of k.userData.wheelParts||[]){w.node.rotation.x+=player.speed*dt/.46;if(w.front)w.node.rotation.y=car.steer*.48;}",
    "updateWheelRig(k.userData.wheelRig,{speed:player.speed,steer:car.steer,dt,wheelTravel:gPlayer.travel||null});"
)
source = source.replace(
    "for(const w of f.m.userData.wheelParts||[]){w.node.rotation.copy(w.base);w.node.rotation.x+=Math.max(0,c.v||0)*dt/.46;if(w.front)w.node.rotation.y=(c.turn?.t||0)*.35}",
    "updateWheelRig(f.m.userData.wheelRig,{speed:c.v||0,steer:c.turn?.t||0,dt,wheelTravel:c.gp?.travel||null})"
)
source = source.replace(
    "for(const w of t.m.userData.wheelParts||[]){w.node.rotation.copy(w.base);w.node.rotation.x+=Math.abs(t.speed||0)*dt/.46}",
    "updateWheelRig(t.m.userData.wheelRig,{speed:(t.speed||0)*(t.dir||1),steer:0,dt})"
)

path.write_text(source, encoding="utf-8")
print("Integrated nine GLB player vehicles and traffic fleet.")
