from pathlib import Path

path = Path("REDLINE-X-EGYPT-WORLD-v35.html")
s = path.read_text(encoding="utf-8")

def once(old, new, label):
    global s
    n = s.count(old)
    if n != 1:
        raise SystemExit(f"{label}: expected one match, found {n}")
    s = s.replace(old, new, 1)

once(
"""  const wheelRE=/wheel|tyre|tire|rim/i,doorRE=/door/i,hoodRE=/hood|bonnet/i,trunkRE=/trunk|boot/i;
  function decorateVehicle(group){""",
"""  const wheelRE=/wheel|tyre|tire|rim/i,doorRE=/door/i,hoodRE=/hood|bonnet/i,trunkRE=/trunk|boot/i;
  function wheelState(node){
    let axis=new THREE.Vector3(1,0,0),radius=.36,mesh=null;
    node.traverse(o=>{if(!mesh&&o.isMesh&&o.geometry)mesh=o});
    if(mesh){
      const g=mesh.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      const b=g.boundingBox;
      if(b){
        const d=[b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z],k=d.indexOf(Math.min(...d));
        axis.set(k===0?1:0,k===1?1:0,k===2?1:0);
        const r=d.filter((_,i)=>i!==k).sort((a,b)=>b-a);
        radius=Math.max(.16,(r[0]+r[1])*.25);
      }
    }
    const box=new THREE.Box3().setFromObject(node),size=box.getSize(new THREE.Vector3());
    radius=Math.max(radius,Math.min(size.x,size.y,size.z)*.5);
    return {base:node.rotation.clone(),baseQ:node.quaternion.clone(),axis,radius,spin:0};
  }
  function spinWheel(w,distance,steer=0){
    w.spin+=distance/Math.max(.16,w.radius);
    const spinQ=new THREE.Quaternion().setFromAxisAngle(w.axis,w.spin);
    const steerQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),w.front?steer:0);
    w.node.quaternion.copy(w.baseQ).multiply(steerQ).multiply(spinQ);
  }
  function decorateVehicle(group){""",
"wheel helper insertion")
once(
"""if(wheelRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);wheels.push({node:o,front:p.z>0,base:o.rotation.clone()})}""",
"""if(wheelRE.test(name)){const p=new THREE.Vector3();o.getWorldPosition(p);wheels.push({node:o,front:p.z>0,...wheelState(o)})}""",
"wheel part metadata")
once(
"""for(const w of k.userData.wheelParts||[]){w.node.rotation.x+=player.speed*dt/.46;if(w.front)w.node.rotation.y=car.steer*.48;}""",
"""for(const w of k.userData.wheelParts||[])spinWheel(w,player.speed*dt,car.steer*.48);""",
"player wheel update")
once(
"""ALEX.place(t);for(const w of t.m.userData.wheelParts||[]){w.node.rotation.copy(w.base);w.node.rotation.x+=Math.abs(t.speed||0)*dt/.46}""",
"""ALEX.place(t);for(const w of t.m.userData.wheelParts||[])spinWheel(w,(t.speed||0)*dt*(t.dir||1));""",
"Alexandria traffic wheel update")
once(
"""for(const w of f.m.userData.wheelParts||[]){w.node.rotation.copy(w.base);w.node.rotation.x+=Math.max(0,c.v||0)*dt/.46;if(w.front)w.node.rotation.y=(c.turn?.t||0)*.35}""",
"""for(const w of f.m.userData.wheelParts||[])spinWheel(w,(c.v||0)*dt,c.turn?.t||0);""",
"FLEET traffic wheel update")

path.write_text(s, encoding="utf-8")
print("Patched player, Alexandria, and FLEET GLB wheel animation.")

# Re-run trigger after workflow registration.
