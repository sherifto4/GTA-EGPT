from pathlib import Path

path = Path("REDLINE-X-EGYPT-WORLD-v35.html")
source = path.read_text(encoding="utf-8")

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
    if new in source:
        continue
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"Expected exactly one match or an already-applied patch, found {count}: {old[:100]}")
    source = source.replace(old, new, 1)

path.write_text(source, encoding="utf-8")
print("Integrated GLB vehicle manager into the main game HTML.")
