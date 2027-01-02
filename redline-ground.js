/* REDLINE-X universal ground contact. Standalone: reads the scene's triangles, never edits them.
   Four independent wheel probes against the real surface -> body height, pitch, roll and wheel travel. */
(function(root){
'use strict';
const FINE=8,COARSE=128,clamp=(v,a,b)=>v<a?a:v>b?b:v;
function create(){
 const meshes=new Map(),fine=new Map(),coarse=new Map(),huge=[];let queue=[],job=null,stamp=0;
 const skip=o=>o.userData&&(o.userData.vehicle||o.userData.noGround);
 const usable=o=>{if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!o.geometry||!o.geometry.attributes||!o.geometry.attributes.position)return false;
  const m=[].concat(o.material)[0];return!(m&&(m.visible===false||m.transparent&&m.depthWrite===false))};
 function bounds(o){const p=o.geometry.attributes.position,e=o.matrixWorld.elements,step=Math.max(1,Math.floor(p.count/4000));
  let g=o.geometry.boundingBox;if(!g){o.geometry.computeBoundingBox&&o.geometry.computeBoundingBox();g=o.geometry.boundingBox}
  if(!g){g={min:{x:1e9,y:1e9,z:1e9},max:{x:-1e9,y:-1e9,z:-1e9}};for(let i=0;i<p.count;i+=step){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);g.min.x=Math.min(g.min.x,x);g.max.x=Math.max(g.max.x,x);g.min.y=Math.min(g.min.y,y);g.max.y=Math.max(g.max.y,y);g.min.z=Math.min(g.min.z,z);g.max.z=Math.max(g.max.z,z)}}
  const b=[1e9,1e9,-1e9,-1e9];for(const x of[g.min.x,g.max.x])for(const y of[g.min.y,g.max.y])for(const z of[g.min.z,g.max.z]){const X=e[0]*x+e[4]*y+e[8]*z+e[12],Z=e[2]*x+e[6]*y+e[10]*z+e[14];b[0]=Math.min(b[0],X);b[1]=Math.min(b[1],Z);b[2]=Math.max(b[2],X);b[3]=Math.max(b[3],Z)}
  return b}
 /* find new and removed ground meshes. Cheap enough to call about once a second. */
 function sync(scene){stamp++;
  const walk=o=>{if(skip(o))return;if(usable(o)){let r=meshes.get(o);if(!r){o.updateWorldMatrix&&o.updateWorldMatrix(true,false);meshes.set(o,r={o,box:bounds(o),state:0,dead:false})}r.stamp=stamp}for(const c of o.children||[])walk(c)};
  walk(scene);
  for(const[o,r]of meshes)if(r.stamp!==stamp){r.dead=true;meshes.delete(o)}}
 const put=(map,k,t)=>{let l=map.get(k);if(!l)map.set(k,l=[]);l.push(t)};
 function addTri(rec,a,b,c){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz);
  if(l<1e-9||Math.abs(ny)/l<.55)return;                       /* walls and very steep faces are not ground */
  const t=[rec,a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]];
  const x0=Math.min(a[0],b[0],c[0]),x1=Math.max(a[0],b[0],c[0]),z0=Math.min(a[2],b[2],c[2]),z1=Math.max(a[2],b[2],c[2]);
  for(const[map,s]of[[fine,FINE],[coarse,COARSE]]){const i0=Math.floor(x0/s),i1=Math.floor(x1/s),j0=Math.floor(z0/s),j1=Math.floor(z1/s);
   if((i1-i0+1)*(j1-j0+1)<=48){for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)put(map,i*65536+j,t);return}}
  huge.push(t)}
 /* index nearby meshes a slice at a time so driving never stutters */
 function work(x,z,radius,budget){
  if(!job&&!queue.length){for(const r of meshes.values())if(r.state===0){const b=r.box,d=Math.hypot(Math.max(b[0]-x,0,x-b[2]),Math.max(b[1]-z,0,z-b[3]));if(d<radius){r.state=1;r.d=d;queue.push(r)}}queue.sort((a,b)=>b.d-a.d)}
  while(budget>0){
   if(!job){const r=queue.pop();if(!r)return;if(r.dead)continue;job={r,i:0}}
   const r=job.r,g=r.o.geometry,p=g.attributes.position,ix=g.index,e=r.o.matrixWorld.elements,n=ix?ix.count:p.count;
   const v=k=>{const i=ix?ix.getX(k):k,x=p.getX(i),y=p.getY(i),z=p.getZ(i);return[e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]]};
   for(;job.i+2<n&&budget>0;job.i+=3,budget--)addTri(r,v(job.i),v(job.i+1),v(job.i+2));
   if(job.i+2>=n){r.state=2;job=null}}}
 /* highest surface not above ref+up (so a car under a bridge stays under it); if the car is
    below everything, the nearest surface above lifts it out. null = nothing there yet. */
 function height(x,z,ref,up){let under=-1e9,over=1e9;const top=ref+up;
  const test=list=>{if(!list)return;for(let k=0;k<list.length;k++){const t=list[k];
    if(t[0].dead){list[k]=list[list.length-1];list.pop();k--;continue}
    const ax=t[1],az=t[3],bx=t[4]-ax,bz=t[6]-az,cx=t[7]-ax,cz=t[9]-az,d=bx*cz-cx*bz,px=x-ax,pz=z-az,u=(px*cz-cx*pz)/d,v=(bx*pz-px*bz)/d;
    if(u<-1e-6||v<-1e-6||u+v>1+1e-6)continue;
    const y=t[2]+u*(t[5]-t[2])+v*(t[8]-t[2]);if(y<=top){if(y>under)under=y}else if(y<over)over=y}};
  test(fine.get(Math.floor(x/FINE)*65536+Math.floor(z/FINE)));test(coarse.get(Math.floor(x/COARSE)*65536+Math.floor(z/COARSE)));test(huge);
  if(under>-1e9)return under;return over<ref+6?over:null}

 /* spec: {wb: wheelbase, tr: track}. Returns the pose that rests on four probed points. */
 function solve(x,z,heading,spec,ref,up,floor){
  const s=Math.sin(heading),c=Math.cos(heading),hw=spec.wb/2,ht=spec.tr/2,w=[];
  /* order: front-left(+x), front-right, rear-left, rear-right */
  for(const[f,r]of[[1,1],[1,-1],[-1,1],[-1,-1]]){const y=height(x+s*f*hw+c*r*ht,z+c*f*hw-s*r*ht,ref,up);w.push(y===null||floor!==undefined&&y<floor?ref:y)}   /* on a road, never drop through to the terrain under it */
  /* one wheel hanging over a drop (edge of a deck or kerb) must not roll the whole car over */
  const hi=Math.max(...w),lim=Math.max(spec.wb,spec.tr)*.6;for(let i=0;i<4;i++)w[i]=Math.max(w[i],hi-lim);
  const front=(w[0]+w[1])/2,rear=(w[2]+w[3])/2,left=(w[0]+w[2])/2,right=(w[1]+w[3])/2;
  let y=(front+rear)/2;
  const pitch=-Math.atan((front-rear)/spec.wb),roll=Math.atan((left-right)/spec.tr);
  /* never sink: raise the body until no wheel is under its surface by more than the tyre can absorb */
  let lift=0;const plane=(f,r)=>y+f*(front-rear)/2+r*(left-right)/2;
  const f=[1,1,-1,-1],r=[1,-1,1,-1];for(let i=0;i<4;i++)lift=Math.max(lift,w[i]-plane(f[i],r[i])-.01);
  y+=lift;
  return{y,pitch,roll,wheels:w,travel:w.map((h,i)=>h-plane(f[i],r[i]))}}

 /* smooth spring per vehicle: soft going down, firm going up, snaps after a teleport */
 function settle(state,pose,dt){
  if(state.y===undefined||Math.abs(pose.y-state.y)>2.5){state.y=pose.y;state.pitch=pose.pitch;state.roll=pose.roll;state.vy=0;return state}
  const h=Math.min(dt,.05),n=Math.ceil(h/.012)||1,k=h/n;
  for(let i=0;i<n;i++){state.vy+=((pose.y-state.y)*320-state.vy*32)*k;state.y+=state.vy*k}
  if(state.y<pose.y-.05){state.y=pose.y-.05;state.vy=Math.max(0,state.vy)}      /* no sinking */
  if(state.y>pose.y+1.2){state.y=pose.y+1.2;state.vy=Math.min(0,state.vy)}        /* bounded fall off a ledge */
  const a=1-Math.exp(-30*dt);state.pitch+=(pose.pitch-state.pitch)*a;state.roll+=(pose.roll-state.roll)*a;
  if(state.y<pose.y-.02){state.y=pose.y-.02;state.vy=Math.max(0,state.vy)}
  return state}
 return{sync,work,height,solve,settle,get size(){return{meshes:meshes.size,pending:queue.length}}}}
root.RedlineGround={create};
})(typeof window!=='undefined'?window:globalThis);
