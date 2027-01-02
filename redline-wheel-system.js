/* REDLINE-X shared GLB wheel rig: signed rolling, front steering and Ackermann geometry. */
export function wheelSpinDelta(speed,dt,radius,axisSign=1){
 if(!Number.isFinite(speed)||!Number.isFinite(dt)||dt<=0||!Number.isFinite(radius)||radius<=0)return 0;
 return -(axisSign<0?-1:1)*speed*dt/radius;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const LIMIT={sports:.56,car:.48,taxi:.48,police:.54,bus:.34,emergency:.36,truck:.32};
const NAME=/(wheel|tire|tyre|rim)/i;
const SKIP=/(^|[_ .-])(lod[12]?|col|collision)([_ .-]|$)/i;
function role(name){
 const n=name.toLowerCase().replace(/[_ -]/g,'');
 if(/steering/.test(n)||SKIP.test(name))return null;
 if(/front|fl|fr/.test(n))return'front';
 if(/rear|rl|rr/.test(n))return'rear';
 return'unknown';
}
export function createWheelRig(THREE,root,entry={}){
 const rig={wheels:[],steer:0,steerLimit:LIMIT[entry.class]||.48,wheelbase:2.7,track:1.6,entry};
 if(!root)return rig;
 root.updateMatrixWorld(true);
 const found=[];
 root.traverse(node=>{
  const name=node.name||'';
  if(!NAME.test(name)||/steering/i.test(name)||SKIP.test(name)||(!node.isMesh&&!node.children?.length))return;
  const world=node.getWorldPosition(new THREE.Vector3());
  const box=new THREE.Box3().setFromObject(node),size=box.getSize(new THREE.Vector3());
  const radius=Math.max(size.y,size.z)*.5;
  if(Number.isFinite(radius)&&radius>.04)found.push({node,world,role:role(name),radius});
 });
 if(!found.length)return rig;
 const minZ=Math.min(...found.map(w=>w.world.z)),maxZ=Math.max(...found.map(w=>w.world.z));
 const midZ=(minZ+maxZ)/2,midX=found.reduce((s,w)=>s+w.world.x,0)/found.length;
 const fronts=found.filter(w=>w.role==='front'||(w.role==='unknown'&&w.world.z>=midZ));
 const rears=found.filter(w=>w.role==='rear'||(w.role==='unknown'&&w.world.z<midZ));
 if(fronts.length&&rears.length)rig.wheelbase=Math.max(1,Math.abs(fronts.reduce((s,w)=>s+w.world.z,0)/fronts.length-rears.reduce((s,w)=>s+w.world.z,0)/rears.length));
 const left=found.filter(w=>w.world.x<midX),right=found.filter(w=>w.world.x>=midX);
 if(left.length&&right.length)rig.track=Math.max(.8,Math.abs(right.reduce((s,w)=>s+w.world.x,0)/right.length-left.reduce((s,w)=>s+w.world.x,0)/left.length));
 for(const item of found){
  const node=item.node,parent=node.parent;if(!parent)continue;
  const baseQuaternion=node.quaternion.clone();let pivot,baseY;
  if(node.userData.redlineWheelSpinNode&&parent.userData.wheelPivot){pivot=parent;baseY=pivot.position.y}
  else{
   const local=node.position.clone();pivot=new THREE.Group();pivot.name=(node.name||'wheel')+'__REDLINE_PIVOT';
   pivot.position.copy(local);pivot.userData.wheelPivot=true;parent.remove(node);node.position.set(0,0,0);parent.add(pivot);pivot.add(node);node.userData.redlineWheelSpinNode=true;baseY=pivot.position.y;
  }
  const front=item.role==='front'||(item.role==='unknown'&&item.world.z>=midZ);
  const side=item.world.x>=midX?1:-1;
  const rootQ=root.getWorldQuaternion(new THREE.Quaternion()),nodeQ=node.getWorldQuaternion(new THREE.Quaternion());
  const worldAxis=new THREE.Vector3(1,0,0).applyQuaternion(nodeQ),vehicleAxis=new THREE.Vector3(1,0,0).applyQuaternion(rootQ);
  const axisSign=Math.sign(worldAxis.dot(vehicleAxis))||1;
  rig.wheels.push({node,pivot,baseQuaternion,spinQuaternion:new THREE.Quaternion(),spinAxis:new THREE.Vector3(1,0,0),baseY,radius:item.radius,axisSign,front,side,spin:0,suspension:0});
 }
 return rig;
}
export function updateWheelRig(rig,{speed=0,steer=0,dt=0,wheelTravel=null}={}){
 if(!rig?.wheels?.length||!Number.isFinite(dt)||dt<=0)return;
 const h=Math.min(dt,.1),target=clamp(Number(steer)||0,-1,1)*rig.steerLimit;
 rig.steer+=(target-rig.steer)*(1-Math.exp(-14*h));
 const tan=Math.tan(rig.steer),travel=Array.isArray(wheelTravel)?wheelTravel:null;
 for(const w of rig.wheels){
  w.spin+=wheelSpinDelta(Number(speed)||0,h,w.radius,w.axisSign);
  w.spinQuaternion.setFromAxisAngle(w.spinAxis,w.spin);
  w.node.quaternion.copy(w.baseQuaternion).multiply(w.spinQuaternion);
  let angle=0;
  if(w.front){
   const denom=rig.wheelbase-w.side*rig.track*.5*tan;
   angle=Math.atan2(rig.wheelbase*tan,denom);
  }
  w.pivot.rotation.y=angle;
  const wanted=travel?clamp(Number(travel[w.front?(w.side>0?0:1):(w.side>0?2:3)])||0,-.08,.08):0;
  w.suspension+=(wanted-w.suspension)*(1-Math.exp(-18*h));
  w.pivot.position.y=w.baseY+w.suspension;
 }
}
