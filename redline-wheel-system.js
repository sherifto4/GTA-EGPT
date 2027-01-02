/* REDLINE-X shared GLB wheel rig. Visual articulation consumes signed vehicle speed and steering input. */
export function wheelSpinDelta(speed,dt,radius,axisSign=1){
 if(!Number.isFinite(speed)||speed===0||!Number.isFinite(dt)||dt<=0||!Number.isFinite(radius)||radius<=0)return 0;
 return -(axisSign<0?-1:1)*speed*dt/radius;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const STEER_LIMITS={sports:.56,car:.48,taxi:.48,police:.54,bus:.34,emergency:.36,truck:.32};
const WHEEL_NAME=/(wheel|tire|tyre|rim)/i;
const LOD_OR_COLLISION=/(^|[_ .-])(lod[12]?|col|collision)([_ .-]|$)/i;
function wheelRole(name){
 const n=name.toLowerCase();
 if(/steering/.test(n)||/steering/.test(n.replace(/[_ -]/g,'')))return null;
 if(/col|collision/.test(n)||/_lod[12]?$/i.test(n))return null;
 if(/front|(^|[_-])f[lr]($|[_-])/i.test(n))return'front';
 if(/rear|(^|[_-])r[lr]($|[_-])/i.test(n))return'rear';
 return'unknown';
}
export function createWheelRig(THREE,root,entry={}){
 if(!root)return{wheels:[],steer:0,steerLimit:0,entry};
 root.updateMatrixWorld(true);
 const found=[];
 root.traverse(node=>{
  const name=node.name||'';
  if(!WHEEL_NAME.test(name)||/steering/i.test(name)||LOD_OR_COLLISION.test(name))return;
  if(!node.isMesh&&!node.children?.length)return;
  const world=new THREE.Vector3();node.getWorldPosition(world);
  found.push({node,name,world,role:wheelRole(name)});
 });
 if(!found.length)return{wheels:[],steer:0,steerLimit:STEER_LIMITS[entry.class]||.48,entry};
 const minZ=Math.min(...found.map(w=>w.world.z)),maxZ=Math.max(...found.map(w=>w.world.z));
 const middle=(minZ+maxZ)/2,centerX=found.reduce((sum,w)=>sum+w.world.x,0)/found.length;
 const wheels=[];
 for(const item of found){
  const node=item.node,parent=node.parent;if(!parent)continue;
  const worldBox=new THREE.Box3().setFromObject(node),size=worldBox.getSize(new THREE.Vector3());
  const radius=Math.max(size.y,size.z)*.5;
  if(!Number.isFinite(radius)||radius<.04)continue;
  const rootQ=root.getWorldQuaternion(new THREE.Quaternion()),nodeQ=node.getWorldQuaternion(new THREE.Quaternion());
  const axis=new THREE.Vector3(1,0,0).applyQuaternion(nodeQ);
  const vehicleX=new THREE.Vector3(1,0,0).applyQuaternion(rootQ);
  const axisSign=Math.sign(axis.dot(vehicleX))||1;
  let pivot,baseY;
  const baseQuaternion=node.quaternion.clone(),baseScale=node.scale.clone();
  if(node.userData.redlineWheelSpinNode&&parent.userData.wheelPivot){pivot=parent;baseY=pivot.position.y}
  else{const localPosition=node.position.clone();pivot=new THREE.Group();pivot.name=(node.name||'wheel')+'__REDLINE_PIVOT';pivot.position.copy(localPosition);pivot.userData.wheelPivot=true;parent.remove(node);node.position.set(0,0,0);parent.add(pivot);pivot.add(node);node.userData.redlineWheelSpinNode=true;baseY=pivot.position.y}
  const role=item.role==='front'||item.role==='rear'?item.role:(item.world.z>=middle?'front':'rear');
  const side=item.world.x>=centerX?1:-1,travelIndex=role==='front'?(side>0?0:1):(side>0?2:3);
  wheels.push({node,pivot,baseQuaternion,baseScale,baseY,radius,axisSign,front:role==='front',side,travelIndex,spin:0,suspension:0});
 }
 const className=entry.class||'car';
 return{wheels,steer:0,steerLimit:STEER_LIMITS[className]||.48,entry,forwardAxis:'+Z'};
}
export function updateWheelRig(rig,{speed=0,steer=0,dt=0,wheelTravel=null}={}){
 if(!rig?.wheels?.length||!Number.isFinite(dt)||dt<=0)return;
 const h=Math.min(dt,.1),target=clamp(Number(steer)||0,-1,1)*rig.steerLimit;
 rig.steer+=(target-rig.steer)*(1-Math.exp(-12*h));
 const travel=Array.isArray(wheelTravel)?wheelTravel:null;
 for(let i=0;i<rig.wheels.length;i++){
  const w=rig.wheels[i];
  w.spin+=wheelSpinDelta(Number(speed)||0,h,w.radius,w.axisSign);
  w.node.quaternion.copy(w.baseQuaternion);
  const spinQ=new w.node.quaternion.constructor().setFromAxisAngle(new w.node.position.constructor(1,0,0),w.spin);
  w.node.quaternion.multiply(spinQ);
  w.pivot.rotation.y=w.front?rig.steer:0;
  const desired=travel?clamp(Number(travel[w.travelIndex])||0,-.08,.08):0;
  w.suspension+=(desired-w.suspension)*(1-Math.exp(-18*h));
  w.pivot.position.y=w.baseY+w.suspension;
 }
}
