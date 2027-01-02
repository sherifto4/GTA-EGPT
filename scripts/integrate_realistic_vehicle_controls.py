from pathlib import Path

path = Path("REDLINE-X-EGYPT-WORLD-v35.html")
source = path.read_text(encoding="utf-8")

def once(old, new, label):
    global source
    if new in source:
        return
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"{label}: expected one anchor, found {count}")
    source = source.replace(old, new, 1)

once(
    "const {createVehicleManager}=await import('./redline-vehicle-models.js');",
    "const {createVehicleManager}=await import('./redline-vehicle-models.js');\nconst {createWheelRig,updateWheelRig}=await import('./redline-wheel-system.js');",
    "shared wheel rig import",
)
once(
    "if(hit&&Math.abs(player.speed)>2){player.bumps++;hud.textContent='اصطدامات: '+player.bumps;player.speed*=-.25}}",
    "if(hit&&Math.abs(player.speed)>2){player.bumps++;hud.textContent='اصطدامات: '+player.bumps;player.speed*=-.25}\n"
    "  if(myCar?.userData?.wheelRig)updateWheelRig(myCar.userData.wheelRig,{speed:player.speed,steer:car.steer,dt});\n}",
    "player wheel update",
)

start = source.find("  function decorateVehicle(group){", source.find("async function loadCairoCars"))
end = source.find("  function cloneVehicle(model){", start)
if start < 0 or end < 0:
    raise SystemExit("decorateVehicle boundaries not found")
if "const wheelRig=createWheelRig(THREE,group" not in source[start:end]:
    decorate = """  function decorateVehicle(group){
    const wheelRig=createWheelRig(THREE,group,{class:group.userData.vehicleClass||'car'});
    const wheels=wheelRig.wheels,doors=[],hoods=[],trunks=[];
    group.updateMatrixWorld(true);
    group.traverse(o=>{
      const name=(o.name||'').toLowerCase(),p=o.getWorldPosition(new THREE.Vector3());
      if(doorRE.test(name))doors.push({node:o,side:p.x<0?-1:1,base:o.rotation.clone()});
      if(hoodRE.test(name))hoods.push({node:o,base:o.rotation.clone()});
      if(trunkRE.test(name))trunks.push({node:o,base:o.rotation.clone()});
    });
    group.userData.wheelRig=wheelRig;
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
"""
    source = source[:start] + decorate + source[end:]

once(
    "const myCar=new THREE.Group();myCar.add(new THREE.Mesh(geometry(CUR.plain),std({roughness:.4,metalness:.2})));scene.add(myCar);carList=[myCar];",
    "const myCar=new THREE.Group();myCar.visible=false;scene.add(myCar);carList=[myCar];",
    "hide procedural player placeholder until GLB loads",
)
once(
    "myCar.clear();myCar.add(models[0].clone(true));decorateVehicle(myCar);",
    "myCar.clear();myCar.add(models[0].clone(true));decorateVehicle(myCar);myCar.visible=true;",
    "show first real GLB player vehicle",
)

once(
    "const BASE='https://raw.githubusercontent.com/sherifto4/GTA-EGPT/vehicle-glb-assets/assets/vehicles/';",
    "const BASE='https://raw.githubusercontent.com/sherifto4/GTA-EGPT/main/assets/vehicles/';",
    "main branch GLB asset URL",
)
once(
    "for(const w of f.m.userData.wheelParts||[])spinWheel(w,(c.v||0)*dt,c.turn?.t||0);",
    "updateWheelRig(f.m.userData.wheelRig,{speed:Number(c.longitudinalSpeed??c.speed??c.v??0),steer:Number(c.frontWheelSteer??c.steerAngle??c.steer??c.turn?.t??0),dt,wheelTravel:c.gp?.travel||c.wheelTravel||null});",
    "AI fleet wheel update",
)

start = source.find("function updateCars(){")
end = source.find("/* ===== مرور ذكي (AI traffic) ===== */", start)
if start < 0 or end < 0:
    raise SystemExit("updateCars boundaries not found")
replacement = """function updateCars(){
 if(carMesh)carMesh.visible=false;
 if(AI)return; // GLB traffic is rendered by vehicleManager; never show legacy procedural cars.
 if(FLEET)placeFleet();
}
"""
if "never show legacy procedural cars" not in source[start:end]:
    source = source[:start] + replacement + source[end:]

once(
    "  for(const f of[...FLEET,...PARKED]){const d=Math.hypot(f.m.position.x-x,f.m.position.z-z);if(f.m.visible&&d<bd){bd=d;best=f}}\n"
    "  if(!driving&&Math.hypot(player.x-x,player.z-z)<bd)best='mine';",
    "  for(const f of[...FLEET,...PARKED]){const d=Math.hypot(f.m.position.x-x,f.m.position.z-z);if(f.m.visible&&d<bd){bd=d;best=f}}\n"
    "  for(const v of vehicleManager.nearby(x,z,bd)){if(v.distance<bd){bd=v.distance;best={m:v.root,k:v.modelIndex,ai:v.car,managed:true}}}\n"
    "  if(!driving&&Math.hypot(player.x-x,player.z-z)<bd)best='mine';",
    "nearby AI GLB vehicles",
)
once(
    "if(f.ai&&AI){AI.remove(f.ai);f.ai.owner=null;f.ai.gone=true;}scene.remove(f.m);",
    "if(f.ai&&AI){AI.remove(f.ai);f.ai.owner=null;f.ai.gone=true;}if(f.managed&&f.ai)vehicleManager.remove(f.ai);else scene.remove(f.m);",
    "remove entered AI GLB from renderer",
)

path.write_text(source, encoding="utf-8")
print("Patched HTML:", path, "lines:", len(source.splitlines()))
