/* REDLINE-X advanced AI traffic. Standalone: no game globals are read or written here.
   RedlineTraffic.create({THREE,scene}) -> {setRoads,setObstacles,update,...}
   Road: {p:[[x,y,z],...], hw: half width, lim: m/s, reg: region name}  (world coordinates) */
(function(root){
'use strict';
const H=Math.hypot,clamp=(v,a,b)=>v<a?a:v>b?b:v,TAU=Math.PI*2;
const LEVELS=[0,170,300,450];           /* off, medium, high, extreme (vehicles around the camera) */

/* ---------------- road graph ---------------- */
function segDist(px,pz,s){const dx=s.b[0]-s.a[0],dz=s.b[2]-s.a[2],t=clamp(((px-s.a[0])*dx+(pz-s.a[2])*dz)/(dx*dx+dz*dz||1),0,1);
 return{t,d:H(px-s.a[0]-dx*t,pz-s.a[2]-dz*t),y:s.a[1]+(s.b[1]-s.a[1])*t}}
const lerp3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

function buildGraph(roads,rounds){
 let segs=[];
 for(const r of roads)for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i];if(H(a[0]-b[0],a[2]-b[2])>.05)segs.push({a,b,hw:r.hw,lim:r.lim,reg:r.reg,ring:0})}
 /* roundabouts: clip roads at the circle, then add a one-way ring through the clip points */
 for(const rb of rounds||[]){const[cx,cz]=rb.c,R=rb.r,out=[],hits=[];
  for(const s of segs){const dx=s.b[0]-s.a[0],dz=s.b[2]-s.a[2],fx=s.a[0]-cx,fz=s.a[2]-cz,A=dx*dx+dz*dz,B=2*(fx*dx+fz*dz),C=fx*fx+fz*fz-R*R,D=B*B-4*A*C;
   const ia=C<0,ib=H(s.b[0]-cx,s.b[2]-cz)<R;
   if(D<=0){if(!ia)out.push(s);continue}
   const t1=(-B-Math.sqrt(D))/(2*A),t2=(-B+Math.sqrt(D))/(2*A);
   if(ia&&ib)continue;
   const hit=t=>{const q=lerp3(s.a,s.b,t);hits.push({a:Math.atan2(q[2]-cz,q[0]-cx),y:q[1]});return q};
   let used=false;
   if(!ia&&t1>0&&t1<1){out.push(Object.assign({},s,{b:hit(t1)}));used=true}
   if(!ib&&t2>0&&t2<1){out.push(Object.assign({},s,{a:hit(t2)}));used=true}
   if(!used&&!ia&&!ib)out.push(s)}
  if(hits.length){const ang=[];for(const h of hits)if(!ang.some(v=>Math.abs(Math.atan2(Math.sin(v-h.a),Math.cos(v-h.a)))<.12))ang.push(h.a);
   for(let i=0;i<20;i++){const a=-Math.PI+i*TAU/20;if(!ang.some(v=>Math.abs(Math.atan2(Math.sin(v-a),Math.cos(v-a)))<.2))ang.push(a)}
   ang.sort((a,b)=>b-a);const y=hits[0].y,pt=a=>[cx+R*Math.cos(a),y,cz+R*Math.sin(a)];
   for(let i=0;i<ang.length;i++)out.push({a:pt(ang[i]),b:pt(ang[(i+1)%ang.length]),hw:rb.hw||5,lim:8,reg:rb.reg,ring:1})}
  segs=out}
 /* split at crossings and T junctions (same height only) */
 const C=40,grid=new Map(),cells=(s,f)=>{for(let x=Math.floor((Math.min(s.a[0],s.b[0])-5)/C);x<=Math.floor((Math.max(s.a[0],s.b[0])+5)/C);x++)for(let z=Math.floor((Math.min(s.a[2],s.b[2])-5)/C);z<=Math.floor((Math.max(s.a[2],s.b[2])+5)/C);z++)f(x+','+z)};
 segs.forEach((s,i)=>{s.cut=[];cells(s,k=>{let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(i)})});
 const done=new Set(),glue=[];
 for(const list of grid.values())for(let m=0;m<list.length;m++)for(let n=m+1;n<list.length;n++){
  const i=list[m],j=list[n],key=i*131072+j;if(done.has(key))continue;done.add(key);const s=segs[i],q=segs[j];
  const rx=s.b[0]-s.a[0],rz=s.b[2]-s.a[2],ux=q.b[0]-q.a[0],uz=q.b[2]-q.a[2],den=rx*uz-rz*ux;
  if(Math.abs(den)>1e-6){const t=((q.a[0]-s.a[0])*uz-(q.a[2]-s.a[2])*ux)/den,u=((q.a[0]-s.a[0])*rz-(q.a[2]-s.a[2])*rx)/den;
   if(t>=0&&t<=1&&u>=0&&u<=1){const p=lerp3(s.a,s.b,t),w=lerp3(q.a,q.b,u);if(Math.abs(p[1]-w[1])<2){s.cut.push([t,p]);q.cut.push([u,p])}continue}}
  for(const[one,two]of[[s,q],[q,s]])for(const e of[one.a,one.b]){const r=segDist(e[0],e[2],two);
   if(r.d<Math.min(4,two.hw*.6)&&Math.abs(r.y-e[1])<2){const p=lerp3(two.a,two.b,r.t);two.cut.push([r.t,p]);glue.push([e,p])}}}
 /* merge points into nodes */
 const nodes=[],ng=new Map();
 const nodeAt=p=>{const x=Math.floor(p[0]/8),z=Math.floor(p[2]/8);
  for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const n of ng.get((x+i)+','+(z+j))||[])if(H(n.x-p[0],n.z-p[2])<2.6&&Math.abs(n.y-p[1])<2)return n;
  const n={id:nodes.length,x:p[0],y:p[1],z:p[2],links:new Map(),up:null};nodes.push(n);const k=x+','+z;if(!ng.has(k))ng.set(k,[]);ng.get(k).push(n);return n};
 const find=n=>{while(n.up)n=n.up;return n};
 const raw=[];
 for(const s of segs){const pts=[[0,s.a],...s.cut,[1,s.b]].sort((a,b)=>a[0]-b[0]).map(c=>nodeAt(c[1]));
  for(let i=1;i<pts.length;i++)if(pts[i]!==pts[i-1])raw.push([pts[i-1],pts[i],s])}
 for(const[e,p]of glue){const a=find(nodeAt(e)),b=find(nodeAt(p));if(a!==b&&H(a.x-b.x,a.z-b.z)<5)b.up=a}
 const link=(a,b,s)=>{if(a===b)return;const o=a.links.get(b);if(o){if(s.hw>o.hw){o.hw=s.hw;o.lim=s.lim}return}
  const l={hw:s.hw,lim:s.lim,reg:s.reg,ring:s.ring,from:a};a.links.set(b,l);b.links.set(a,l)};
 for(const[a,b,s]of raw)link(find(a),find(b),s);
 /* collapse very short links between junctions, drop tiny dead-end stubs */
 const merge=(a,b)=>{a.links.delete(b);b.links.delete(a);for(const[c,l]of b.links){c.links.delete(b);if(c!==a&&!a.links.has(c)){if(l.from===b)l.from=a;a.links.set(c,l);c.links.set(a,l)}}b.links.clear();b.up=a};
 for(let pass=0;pass<4;pass++)for(const a of nodes)for(const[b,l]of[...a.links]){if(!a.links.has(b))continue;
  const d=H(a.x-b.x,a.z-b.z);if(!l.ring&&d<9&&a.links.size>2&&b.links.size>2&&![...a.links.values(),...b.links.values()].some(k=>k.ring))merge(a,b);
  else if(!l.ring&&d<16&&a.links.size===1&&b.links.size>2){a.links.delete(b);b.links.delete(a)}}
 /* chain degree-2 nodes into directed edges */
 const edges=[],seen=new Set(),isJ=n=>{if(n.links.size!==2)return n.links.size>0;const[x,y]=[...n.links.values()];return x.ring!==y.ring||Math.abs(x.hw-y.hw)>2.5};
 const pair=(a,b)=>a.id<b.id?a.id*131072+b.id:b.id*131072+a.id;
 const mk=(pts,from,to,info)=>{const c=[0];for(let i=1;i<pts.length;i++)c.push(c[i-1]+H(pts[i][0]-pts[i-1][0],pts[i][2]-pts[i-1][2]));
  const n=info.ring?1:info.hw>=7.8?2:1,e={id:edges.length,p:pts,c,L:c[c.length-1],from,to,hw:info.hw,lim:info.lim,reg:info.reg,ring:info.ring,n,rev:null,t0:0,t1:0,cars:[],penalty:0};
  edges.push(e);from.out.push(e);to.inn.push(e);return e};
 for(const n of nodes){n.out=[];n.inn=[]}
 const walk=a=>{for(const[b,l]of a.links){if(seen.has(pair(a,b)))continue;const pts=[[a.x,a.y,a.z]];let p=a,q=b,info={hw:l.hw,lim:l.lim,reg:l.reg,ring:l.ring};const forward=!l.ring||l.from===a;
   for(;;){seen.add(pair(p,q));pts.push([q.x,q.y,q.z]);if(isJ(q)||q===a)break;let nx=null;for(const k of q.links.keys())if(k!==p)nx=k;if(!nx||seen.has(pair(q,nx)))break;info.hw=Math.min(info.hw,q.links.get(nx).hw);p=q;q=nx}
   if(q===a&&pts.length<4)continue;
   if(info.ring){forward?mk(pts,a,q,info):mk(pts.slice().reverse(),q,a,info)}
   else{const f=mk(pts,a,q,info),g=mk(pts.slice().reverse(),q,a,info);f.rev=g;g.rev=f}}};
 for(const n of nodes)if(isJ(n))walk(n);
 for(const n of nodes)if(n.links.size)walk(n);
 /* strongly connected part id, so destinations are always reachable */
 let comp=0;for(const n of nodes)n.comp=-1;
 for(const n of nodes){if(n.comp>=0||!n.links.size)continue;const st=[n];n.comp=comp;while(st.length){const a=st.pop();for(const b of a.links.keys())if(b.comp<0){b.comp=comp;st.push(b)}}comp++}
 /* junctions: stop-line distance, ring priority, signals */
 const live=nodes.filter(n=>n.out.length||n.inn.length);
 for(const n of live){n.junction=n.links.size>2;n.hold=new Map();n.queue=[];n.sig=null;n.isRing=[...n.links.values()].some(l=>l.ring)}
 for(const e of edges){const n=e.from,a=dirAt(e,Math.min(6,e.L/2));let t=0;
  if(n.junction&&!e.ring)for(const q of [...n.out,...n.inn]){if(q===e||q===e.rev)continue;const b=dirAt(q,q.from===n?Math.min(6,q.L/2):Math.max(q.L-6,q.L/2));if(Math.abs(a[0]*b[1]-a[1]*b[0])>.35)t=Math.max(t,q.hw+(n.isRing?1:2))}
  else if(n.junction)t=3;
  e.t0=Math.min(t,e.L*.4)}
 for(const e of edges){if(e.rev)e.t1=e.rev.t0;else e.t1=e.to.junction?Math.min(3,e.L*.4):0}
 const big=[];
 for(const n of live){if(n.isRing||n.links.size<4||n.inn.some(e=>e.L<45))continue;
  if(big.some(m=>H(m.x-n.x,m.z-n.z)<110))continue;
  const a0=dirAt(n.inn[0],n.inn[0].L-1);const g=n.inn.map(e=>{const d=dirAt(e,Math.max(0,e.L-e.t1-1));return Math.abs(d[0]*a0[0]+d[1]*a0[1])>.65?0:1});
  if(g.includes(0)&&g.includes(1)){n.sig={group:new Map(n.inn.map((e,i)=>[e,g[i]])),off:(n.id*7.3)%28};big.push(n)}}
 return{nodes:live,edges,signals:big}}

function locate(e,s){const c=e.c;let lo=0,hi=c.length-1;while(hi-lo>1){const m=(lo+hi)>>1;c[m]<=s?lo=m:hi=m}return lo}
function at(e,s,out){const i=locate(e,s),a=e.p[i],b=e.p[i+1],l=e.c[i+1]-e.c[i]||1,u=(s-e.c[i])/l;
 out=out||{};out.x=a[0]+(b[0]-a[0])*u;out.y=a[1]+(b[1]-a[1])*u;out.z=a[2]+(b[2]-a[2])*u;out.dx=(b[0]-a[0])/l;out.dz=(b[2]-a[2])/l;out.slope=(b[1]-a[1])/l;return out}
function dirAt(e,s){const q=at(e,clamp(s,0,e.L));return[q.dx,q.dz]}
const offset=(e,l)=>e.ring?0:e.n===1?clamp(e.hw*.5,1.7,3.1):l?e.hw*.72:Math.max(2.4,e.hw*.29);
const lanePoint=(e,s,lat)=>{const q=at(e,s);return[q.x-q.dz*lat,q.z+q.dx*lat,q.y,q.dx,q.dz]};
const turnOf=(a,b)=>{const u=dirAt(a,Math.max(0,a.L-a.t1-2)),v=dirAt(b,Math.min(b.L,b.t0+2)),k=u[0]*v[1]-u[1]*v[0];return k>.4?1:k<-.4?-1:0};
function segCross(a,b,c,d){const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0}
const ptSeg=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1),0,1);return H(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t)};
const bez=(P,M,Q,k)=>{const j=1-k;return[j*j*P[0]+2*j*k*M[0]+k*k*Q[0],j*j*P[1]+2*j*k*M[1]+k*k*Q[1]]};
function pathsConflict(a,b){for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++){if(segCross(a[i-1],a[i],b[j-1],b[j])||ptSeg(a[i],b[j-1],b[j])<2.6||ptSeg(b[j],a[i-1],a[i])<2.6)return true}return false}

/* ---------------- vehicles ---------------- */
const TYPES=[
 /* name, share, length, colours */
 {n:'car',w:.52,len:4.4,top:1,col:[0xf2f2f2,0xb9bec4,0x22262b,0xa82a24,0x2e5c94,0x6b7f4f,0xc9a227]},
 {n:'taxi',w:.18,len:4.4,top:1,col:[0xf4f4f4,0xffffff]},
 {n:'micro',w:.14,len:5.2,top:.95,col:[0xf4f4f2,0x3467b0,0xffffff]},
 {n:'tuk',w:.06,len:2.8,top:.6,col:[0xd4202a,0xe8b21c,0x1f1f24]},
 {n:'truck',w:.06,len:7.4,top:.7,col:[0x2f7d4f,0x8a5a34,0x2f6fb0,0xc8332c]},
 {n:'bus',w:.04,len:9.5,top:.75,col:[0x2477c9,0xf0f0f0,0xc0392b]}];

function geometries(T){
 const make=parts=>{const P=[],N=[],C=[],c=new T.Color();
  for(const[w,h,l,x,y,z,col]of parts){const g=new T.BoxGeometry(w,h,l).toNonIndexed();g.translate(x,y,z);c.setHex(col);
   P.push(...g.attributes.position.array);N.push(...g.attributes.normal.array);for(let i=0;i<g.attributes.position.count;i++)C.push(c.r,c.g,c.b);g.dispose()}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));return g};
 const W=0xffffff,G=0x24323f,K=0x0c0c0d,Y=0xfff2b0,R=0xff2a1f;
 const wheels=(x,zs,s)=>zs.flatMap(z=>[-x,x].map(v=>[.3,s,s,v,s/2,z,K]));
 const lights=(x,y,f,b)=>[[.35,.18,.08,-x,y,f,Y],[.35,.18,.08,x,y,f,Y],[.35,.18,.08,-x,y,b,R],[.35,.18,.08,x,y,b,R]];
 const sedan=[[1.9,.6,4.4,0,.68,0,W],[1.74,.55,2.3,0,1.24,-.25,G],[1.7,.1,1.75,0,1.56,-.3,W],...wheels(.9,[-1.4,1.4],.66),...lights(.62,.74,2.22,-2.22)];
 return[make(sedan),
  make([...sedan,[1.92,.14,3.4,0,.8,0,K],[.6,.22,.3,0,1.72,-.3,0xffc400]]),
  make([[2,1.5,5.2,0,1.15,0,W],[2.03,.55,4.1,0,1.55,-.2,G],[1.8,.7,.08,0,1.5,2.6,G],[2.04,.14,5.22,0,.9,0,0x1f5fbf],...wheels(.95,[-1.7,1.7],.7),...lights(.65,.75,2.62,-2.62)]),
  make([[1.4,.5,2.6,0,.65,-.1,W],[1.3,.8,1.2,0,1.25,-.6,G],[1.45,.12,2.2,0,1.9,-.3,0x222222],[.08,1,.08,-.6,1.4,.7,K],[.08,1,.08,.6,1.4,.7,K],...wheels(.68,[-.9],.55),[.3,.55,.55,0,.28,1.15,K],...lights(.4,.65,1.22,-1.42)]),
  make([[2.2,1.7,1.9,0,1.5,2.7,W],[2,.6,.08,0,1.9,3.66,G],[2.3,1.9,5,0,1.75,-1.1,0xd8d2c4],[2,.35,7.2,0,.75,0,0x333333],...wheels(1.05,[-2.6,-1.2,2.6],.9),...lights(.75,.9,3.67,-3.62)]),
  make([[2.4,2.3,9.5,0,1.75,0,W],[2.43,.8,8.2,0,2.25,-.2,G],[2.2,1.1,.08,0,2.15,4.76,G],...wheels(1.12,[-3,3],.95),...lights(.8,.9,4.77,-4.77)])]}

/* ---------------- simulation ---------------- */
function create(opt){
 const T=opt.THREE,scene=opt.scene;let seed=opt.seed||1234;
 const rnd=()=>(seed=seed*16807%2147483647)/2147483647,pick=a=>a[Math.floor(rnd()*a.length)];
 let G={nodes:[],edges:[],signals:[]},cars=[],statics=[],dynamics=[],level=2,time=0,scale=1,avg=1/30,adaptT=0,spawnT=0;
 let focus={x:0,z:0,r:330},grid=new Map(),stats={trips:0,reroutes:0,laneChanges:0,uturns:0,recycled:0};
 const CELL=48,nearCells=(x,z,r,f)=>{for(let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++)for(let j=Math.floor((z-r)/CELL);j<=Math.floor((z+r)/CELL);j++){const l=grid.get(i+','+j);if(l)for(const v of l)f(v)}};
 const index=()=>{grid=new Map();for(const e of G.edges)for(let i=1;i<e.p.length;i++){const a=e.p[i-1],b=e.p[i],k=Math.floor((a[0]+b[0])/2/CELL)+','+Math.floor((a[2]+b[2])/2/CELL);let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push({e,i})}};
 function snap(x,y,z,max,hx,hz){let best=null,bd=max;nearCells(x,z,max+30,({e,i})=>{const a=e.p[i-1],b=e.p[i],r=segDist(x,z,{a,b});
   if(Math.abs(r.y-y)>3||r.d>bd+.01)return;const dx=b[0]-a[0],dz=b[2]-a[2];if(hx!==undefined&&dx*hx+dz*hz<0)return;
   const side=((x-a[0])*-dz+(z-a[2])*dx)/(H(dx,dz)||1);if(!e.ring&&side<-.5&&hx===undefined)return;
   bd=r.d;best={e,s:e.c[i-1]+r.t*(e.c[i]-e.c[i-1]),side}});return best}

 /* A* on directed edges, travel time cost, no U turns except at dead ends */
 function route(start,goal){
  const g=new Map([[start,0]]),prev=new Map(),heap=[];
  const push=(k,v)=>{let i=heap.length;heap.push([k,v]);while(i){const p=(i-1)>>1;if(heap[p][0]<=k)break;heap[i]=heap[p];i=p}heap[i]=[k,v]};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=last[0])break;heap[i]=heap[c];i=c}heap[i]=last}return top[1]};
  push(0,start);let guard=0;
  while(heap.length&&guard++<2500){const e=pop();if(e.to===goal){const r=[e];while(prev.has(r[0]))r.unshift(prev.get(r[0]));return r}
   const dead=e.to.links.size===1;
   for(const q of e.to.out){if(q===e.rev&&!dead)continue;const c=g.get(e)+q.L/q.lim+q.penalty+(e.to.sig?6:e.to.junction?1:0);
    if(c<(g.has(q)?g.get(q):1e18)){g.set(q,c);prev.set(q,e);push(c+H(q.to.x-goal.x,q.to.z-goal.z)/22,q)}}}
  return null}
 function newDestination(car){
  const e=car.e,cand=[];
  for(let i=0;i<30&&cand.length<3;i++){const n=pick(G.nodes),d=H(n.x-e.to.x,n.z-e.to.z);
   if(n===e.to||n.comp!==e.to.comp||d<120||d>(car.home?450:900))continue;if(car.home&&!n.out.some(q=>q.reg===car.home))continue;cand.push(n)}
  for(const n of cand){const r=route(e,n);if(r&&r.length>1){car.route=r.slice(1);car.dest=n;return true}}
  const out=e.to.out.filter(q=>q!==e.rev);car.route=[out.length?pick(out):e.rev||e.to.out[0]];car.dest=car.route[0].to;return!!car.route[0]}
 function nextEdge(car){if(!car.route.length){stats.trips++;car.trips++;newDestination(car)}return car.route[0]}
 function reroute(car,avoid){if(avoid)avoid.penalty=120;stats.reroutes++;if(car.dest){const r=route(car.e,car.dest);if(r&&r.length>1){car.route=r.slice(1);return}}newDestination(car)}

 const pickType=()=>{let r=rnd();for(let i=0;i<TYPES.length;i++){r-=TYPES[i].w;if(r<=0)return i}return 0};
 function release(c){if(c.held){c.held.hold.delete(c);c.held=null}if(c.queued){const q=c.queued.queue,i=q.indexOf(c);if(i>=0)q.splice(i,1);c.queued=null}}
 function free(e,lane,s,len){for(const c of cars)if(c.e===e&&(c.lane===lane||c.from===lane)&&Math.abs(c.s-s)<(c.len+len)/2+3)return false;
  for(const o of statics)if(o.e===e&&Math.abs(o.s-s)<12)return false;return true}
 /* place a car somewhere inside the ring [r0,r1] around the focus */
 function place(car,r0,r1,region){
  for(let k=0;k<24;k++){let e,s;
   if(region){e=pick(G.edges);if(e.reg!==region)continue;s=rnd()*e.L}
   else{const a=rnd()*TAU,d=Math.sqrt(r0*r0+rnd()*(r1*r1-r0*r0)),x=focus.x+Math.cos(a)*d,z=focus.z+Math.sin(a)*d,l=grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL));
    if(!l)continue;const h=pick(l);e=h.e;s=e.c[h.i-1]+rnd()*(e.c[h.i]-e.c[h.i-1])}
   if(e.ring||e.L-e.t0-e.t1<car.len+4)continue;s=clamp(s,e.t0+car.len/2,e.L-e.t1-car.len/2-1);
   const lane=Math.floor(rnd()*e.n),q=at(e,s),d=H(q.x-focus.x,q.z-focus.z);
   if(!region&&(d<r0-25||d>r1+25))continue;if(H(q.x-focus.px,q.z-focus.pz)<25||!free(e,lane,s,car.len))continue;
   release(car);Object.assign(car,{e,s,lane,from:null,turn:null,lat:offset(e,lane),v:e.lim*.4,wait:0,route:[],dest:null,cool:rnd()*3});newDestination(car);return true}
  return false}
 function spawn(region){const t=region?0:pickType(),d=TYPES[t];
  const car={id:cars.length+1,type:t,len:d.len,color:pick(d.col),top:d.top*(.85+rnd()*.3),home:region||null,trips:0,held:null,queued:null,ext:false,x:0,y:0,z:0,h:0,pitch:0};
  if(place(car,focus.fresh?0:230,focus.r+60,region)){cars.push(car);return car}return null}

 function setRoads(roads,rounds){
  const old=cars;G=buildGraph(roads,rounds);index();cars=[];
  for(const o of statics)Object.assign(o,{e:null},snap(o.x,o.y,o.z,12));
  for(const c of old){const q=snap(c.x,c.y,c.z,14,Math.sin(c.h),Math.cos(c.h));if(!q||q.e.ring)continue;
   c.held=c.queued=null;Object.assign(c,{e:q.e,s:clamp(q.s,q.e.t0,Math.max(q.e.t0,q.e.L-q.e.t1)),lane:q.e.n>1&&q.side>q.e.hw*.5?1:0,from:null,turn:null,route:[],dest:null});c.lat=offset(q.e,c.lane);newDestination(c);cars.push(c)}}
 /* static road blocks: {x,y,z}. A lane is closed where they stand. */
 function setObstacles(list){statics=list.map(o=>Object.assign({x:o.x,y:o.y,z:o.z,len:7,v:0},snap(o.x,o.y,o.z,12)||{e:null}))}
 /* moving or parked things owned by the game (player, parked cars): {x,y,z,speed,heading} */
 function mapDynamic(list){dynamics=[];for(const o of list){const hit=[];
   nearCells(o.x,o.z,45,({e,i})=>{const a=e.p[i-1],b=e.p[i],r=segDist(o.x,o.z,{a,b});if(r.d>e.hw+1.5||Math.abs(r.y-o.y)>3)return;
    const dx=b[0]-a[0],dz=b[2]-a[2],l=H(dx,dz)||1,lat=((o.x-a[0])*-dz+(o.z-a[2])*dx)/l,prev=hit.find(h=>h.e===e);
    const v=o.speed*(Math.sin(o.heading)*dx+Math.cos(o.heading)*dz)/l,h={e,s:e.c[i-1]+r.t*(e.c[i]-e.c[i-1]),lat,d:r.d,v:Math.max(0,v),len:4.4,player:true};
    if(!prev)hit.push(h);else if(h.d<prev.d)Object.assign(prev,h)});
   dynamics.push(...hit)}}

 const lampState=(n,g)=>{const u=(time+n.sig.off)%28,p=g?(u+14)%28:u;return p<11?2:p<13?1:0};  /* 2 green 1 amber 0 red */
 function buckets(){
  for(const e of G.edges){if(e.cars.length)e.cars.length=0;e.penalty*=.999}
  for(const c of cars)c.e.cars.push(c);
  for(const o of statics)if(o.e)o.e.cars.push(o);
  for(const o of dynamics)o.e.cars.push(o)}
 const inLane=(o,e,lane)=>o.lane!==undefined?(o.lane===lane||o.from===lane):o.player?Math.abs(o.lat-offset(e,lane))<2.4:Math.abs(o.side-offset(e,lane))<2.4;
 function ahead(e,lane,s,me){let best=null,g=1e9;for(const o of e.cars){if(o===me||!inLane(o,e,lane))continue;const d=o.s-s;if(d>0&&d<g){g=d;best=o}}return{o:best,d:g}}
 function behind(e,lane,s,me){let best=null,g=1e9;for(const o of e.cars){if(o===me||!inLane(o,e,lane))continue;const d=s-o.s;if(d>=0&&d<g){g=d;best=o}}return{o:best,d:g}}
 function connector(car,e,q,lane){
  const end=e.L-e.t1,a=lanePoint(e,end,car.lat),b=lanePoint(q,q.t0,offset(q,lane)),P=[a[0],a[1]],Q=[b[0],b[1]],k=a[3]*b[4]-a[4]*b[3];
  let M=[(P[0]+Q[0])/2,(P[1]+Q[1])/2];
  if(q===e.rev){M=[M[0]+a[3]*6,M[1]+a[4]*6]}
  else if(Math.abs(k)>.3){const t=clamp(((Q[0]-P[0])*b[4]-(Q[1]-P[1])*b[3])/k,0,40);M=[P[0]+a[3]*t,P[1]+a[4]*t]}
  return{P,Q,M,y0:a[2],y1:b[2],L:Math.max(.5,(H(P[0]-Q[0],P[1]-Q[1])+H(P[0]-M[0],P[1]-M[1])+H(M[0]-Q[0],M[1]-Q[1]))/2),u:0,q,lane,t:q===e.rev?0:turnOf(e,q)}}
 function movement(car,e,q,lane){const c=connector(car,e,q,lane),p=[];for(let i=0;i<=6;i++)p.push(bez(c.P,c.M,c.Q,i/6));return p}
 /* ask to enter a junction. Returns true once the car holds a non conflicting slot. */
 function request(car,e,next,lane,dist){
  const n=e.to;const no=w=>{car.why=w;return false};car.why='ok';
  if(!car.queued){car.queued=n;n.queue.push(car)}
  car.move=car.move&&car.move.q===next&&car.move.lane===lane?car.move:{q:next,lane,from:e,path:movement(car,e,next,lane)};
  car.ready=false;
  if(n.sig){const st=lampState(n,n.sig.group.get(e));if(st===0||(st===1&&dist>car.v*1.2))return no('red')}
  /* do not block the box: the exit must have space */
  for(const o of next.cars)if(o!==car&&inLane(o,next,lane)&&o.s<next.t0+car.len+2&&o.v<3)return no('box');
  car.ready=true;
  for(const m of n.hold.values()){if(m.from===e&&m.q===next)continue;if(m.q===next&&m.lane===lane)return no('samexit');if(m.from!==e&&pathsConflict(car.move.path,m.path))return no('hold')}
  if(e.ring){/* vehicles already on the roundabout have priority */}
  else if(next.ring){for(const r of n.inn)if(r.ring){for(const o of r.cars)if(o.s>r.L-13)return no('ring');for(const r2 of r.from.inn)if(r2.ring&&r.L<10)for(const o of r2.cars)if(o.s>r2.L-9)return no('ring')}}
  else for(const o of n.queue){if(o===car)break;if(o.ready&&o.move&&o.move.from!==e&&pathsConflict(car.move.path,o.move.path))return no('queue')}
  n.queue.splice(n.queue.indexOf(car),1);car.queued=null;if(car.held)car.held.hold.delete(car);n.hold.set(car,car.move);car.held=n;return true}
 function step(car,dt){
  const e=car.e,next=nextEdge(car);if(!next){car.dead=true;return}
  const end=e.L-e.t1;let gap=1e9,lv=0,leader=null;car.cool-=dt;
  const see=(d,v,o)=>{if(d<gap){gap=d;lv=v;leader=o||null}};
  const f=ahead(e,car.lane,car.s,car);if(f.o)see(f.d-(f.o.len+car.len)/2,f.o.v,f.o);
  if(car.from!==null){const g=ahead(e,car.from,car.s,car);if(g.o)see(g.d-(g.o.len+car.len)/2,g.o.v,g.o)}
  const nl=car.turn?car.turn.lane:Math.min(car.lane,next.n-1),q=car.turn?car.turn.q:next;
  {const rest=car.turn?car.turn.L-car.turn.u:end-car.s+H(e.to.x-lanePoint(q,q.t0,0)[0],e.to.z-lanePoint(q,q.t0,0)[1])+e.t1;
   if(rest<70){let m=1e9,o2=null;for(const o of q.cars)if(o!==car&&inLane(o,q,nl)&&o.s>=q.t0-2&&o.s<m){m=o.s;o2=o}if(o2)see(rest+m-q.t0-(o2.len+car.len)/2,o2.v,o2)}}
  /* lane changes: pass slow or stopped traffic, or get ready for a turn */
  if(!car.turn&&car.from===null&&car.cool<=0&&e.n>1&&car.s>e.t0+3&&car.s<end-18){
   const t=turnOf(e,next),want=end-car.s<110&&t?(t>0?e.n-1:0):null,blocked=f.o&&f.d<45&&f.o.v<e.lim*.5&&f.o.v<car.v+3;
   const l=blocked?1-car.lane:want!==null?want:car.lane;
   if(l!==car.lane){const a=ahead(e,l,car.s,car),b=behind(e,l,car.s,car),aOK=!a.o||a.d>(a.o.len+car.len)/2+(blocked?Math.max(6,f.d-4):4),bOK=!b.o||b.d>(b.o.len+car.len)/2+3+Math.max(0,b.o.v-car.v)*1.8;
    if(aOK&&bOK){car.from=car.lane;car.lane=l;car.cool=3;stats.laneChanges++}}}
  /* junction */
  if(!car.turn&&(e.to.junction)&&car.held!==e.to){const dist=end-car.s;
   if(dist<Math.max(14,car.v*car.v/14+6)){const first=!f.o||f.d>dist||f.o===car;
    if(!(dist<22&&first&&request(car,e,next,nl,dist)))see(Math.max(0,dist)+.6,0,null)}}
  /* speed: intelligent driver model */
  const t=car.turn?car.turn.t:turnOf(e,next),slow=car.turn?(t?7:e.lim):t&&end-car.s<30?8:e.lim,v0=Math.max(2,Math.min(e.lim,slow)*car.top);
  const want=2+car.v*.8+car.v*(car.v-lv)/(2*Math.sqrt(4*7));
  let acc=4*(1-Math.pow(car.v/v0,4)-(gap<1e8?Math.pow(Math.max(0,want)/Math.max(gap,.4),2):0));
  car.lead=leader;car.gap=gap;
  car.v=Math.max(0,car.v+Math.max(-16,acc)*dt);
  const move=Math.min(car.v*dt,Math.max(0,gap-.5));if(move<car.v*dt)car.v=move/dt;
  car.wait=car.v<.4?car.wait+dt:0;
  if(car.from!==null){const to=offset(e,car.lane);car.lat+=clamp(to-car.lat,-2.6*dt,2.6*dt);if(Math.abs(to-car.lat)<.05)car.from=null}
  if(!car.turn){car.s+=move;
   if(car.held&&car.held!==e.to&&(car.held!==e.from||car.s>e.t0+car.len/2+1||car.wait>3))release(car);
   if(car.s>=end-1e-3&&(!e.to.junction||car.held===e.to)){car.s=end;car.from=null;car.turn=connector(car,e,next,nl)}}
  else{car.turn.u+=move;car.s=end+car.turn.u;
   if(car.turn.u>=car.turn.L){const{q,lane}=car.turn;const i=e.cars.indexOf(car);if(i>=0)e.cars.splice(i,1);
    car.e=q;car.lane=lane;car.lat=offset(q,lane);car.s=q.t0;car.from=null;car.turn=null;q.cars.push(car);if(car.route[0]===q)car.route.shift();else car.route=[]}}
  if(car.wait>8+car.id%7&&!car.turn&&!car.held&&e.to.junction&&end-car.s<24&&car.cool<=0){car.cool=5;
   const alt=e.to.out.filter(x=>x!==e.rev&&x!==next&&!x.cars.some(o=>o.s!==undefined&&o.s<x.t0+14&&o.v<1));
   if(alt.length){const n=pick(alt);release(car);car.move=null;car.route=[n];car.dest=n.to;stats.reroutes++}}
  if(car.wait>24&&H(car.x-focus.x,car.z-focus.z)>130||car.wait>60){car.dead=true}
  /* blocked road: wait, then turn around and find another way */
  if(car.wait>9&&!car.turn&&leader&&(leader.lane===undefined)&&e.rev){
   const other=ahead(e.rev,0,e.L-car.s-9,car);
   if(!other.o||other.d>16){release(car);e.penalty=120;const r=e.rev;const i=e.cars.indexOf(car);if(i>=0)e.cars.splice(i,1);
    const P=lanePoint(e,car.s,car.lat),s2=clamp(e.L-car.s,0,r.L),Q=lanePoint(r,s2,offset(r,0)),M=[(P[0]+Q[0])/2-P[3]*5,(P[1]+Q[1])/2-P[4]*5];
    Object.assign(car,{e:r,s:s2,lane:0,from:null,lat:offset(r,0),wait:0,v:0,route:[]});
    car.swing={P:[P[0],P[1]],M,Q:[Q[0],Q[1]],y:Q[2],u:0};r.cars.push(car);stats.uturns++;newDestination(car);stats.reroutes++}}
  }
 function pose(car,dt){
  let x,z,y,dx,dz,slope=0;
  if(car.swing){const w=car.swing;w.u+=dt/1.8;const k=Math.min(1,w.u),p=bez(w.P,w.M,w.Q,k),n=bez(w.P,w.M,w.Q,Math.min(1,k+.05)),b=bez(w.P,w.M,w.Q,Math.max(0,k-.05));x=p[0];z=p[1];y=w.y;dx=n[0]-b[0];dz=n[1]-b[1];car.v=0;if(k>=1)car.swing=null}
  else if(car.turn){const c=car.turn,k=Math.min(1,c.u/c.L),j=1-k,p=bez(c.P,c.M,c.Q,k);x=p[0];z=p[1];y=c.y0+(c.y1-c.y0)*k;dx=j*(c.M[0]-c.P[0])+k*(c.Q[0]-c.M[0]);dz=j*(c.M[1]-c.P[1])+k*(c.Q[1]-c.M[1])}
  else{const q=at(car.e,car.s);x=q.x-q.dz*car.lat;z=q.z+q.dx*car.lat;y=q.y;dx=q.dx;dz=q.dz;slope=q.slope}
  car.x=x;car.y=y;car.z=z;if(H(dx,dz)>1e-4)car.h=Math.atan2(dx,dz);car.pitch=-Math.atan(slope);car.dy=y;car.rx=car.pitch;car.rz=0}

 /* keep the population around the camera: recycle far cars, respawn out of sight */
 function populate(dt){
  spawnT-=dt;if(spawnT>0&&!focus.fresh)return;spawnT=.25;
  let len=0;nearCells(focus.x,focus.z,focus.r,({e,i})=>{if(!e.ring&&H(e.p[i][0]-focus.x,e.p[i][2]-focus.z)<focus.r)len+=(e.c[i]-e.c[i-1])*e.n});
  const want=Math.round(Math.min(LEVELS[level]*scale*Math.pow(focus.r/330,.5),len/(level===3?24:level===2?34:55)));
  let near=0;const far=[];
  for(const c of cars){if(c.home){if(c.dead&&place(c,0,0,c.home)){c.dead=false;c.wait=0;pose(c,0);stats.recycled++}continue}const d=H(c.x-focus.x,c.z-focus.z);if(d<focus.r+130&&!c.dead)near++;if(d>focus.r+130||c.dead)far.push(c)}
  let budget=focus.fresh?900:14;
  for(const c of far){if(budget<=0)break;if(near<want&&place(c,focus.fresh?0:230,focus.r+60)){c.dead=false;c.wait=0;near++;stats.recycled++;pose(c,0)}else{release(c);cars.splice(cars.indexOf(c),1)}budget--}
  let tries=0;while(near<want&&budget>0&&tries++<want*2){const c=spawn();if(c){near++;budget--;pose(c,0)}}
  if(near>want*1.15){let extra=near-want;for(let i=cars.length-1;i>=0&&extra>0;i--){const c=cars[i];if(!c.home&&H(c.x-focus.x,c.z-focus.z)>260){release(c);cars.splice(i,1);extra--}}}
  focus.fresh=false}

 /* ---------------- drawing ---------------- */
 let meshes=null,lamps=null,poles=null,dummy=null,tint=null;const MAX=900,SIGMAX=400;
 function initMeshes(){
  dummy=new T.Object3D();tint=new T.Color();const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.25});
  const inst=(g,m,n)=>{const im=new T.InstancedMesh(g,m,n);im.frustumCulled=false;im.count=0;im.instanceMatrix.setUsage(T.DynamicDrawUsage);im.setColorAt(0,tint.setHex(0xffffff));scene.add(im);return im};
  meshes=geometries(T).map(g=>inst(g,mat,MAX));
  poles=inst(new T.BoxGeometry(.25,5,.25).translate(0,2.5,0),new T.MeshStandardMaterial({color:0x2a2e33}),SIGMAX);
  lamps=inst(new T.BoxGeometry(.65,.65,.65).translate(0,5.2,0),new T.MeshBasicMaterial({toneMapped:false}),SIGMAX)}
 function draw(radius){
  const count=TYPES.map(()=>0);
  if(radius)for(const c of cars){if(c.ext||H(c.x-focus.x,c.z-focus.z)>radius)continue;const m=meshes[c.type],i=count[c.type]++;if(i>=MAX)continue;
   dummy.position.set(c.x,c.dy+.01,c.z);dummy.rotation.set(c.rx,c.h,c.rz,'YXZ');dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);m.setColorAt(i,tint.setHex(c.color))}
  meshes.forEach((m,t)=>{m.count=Math.min(count[t],MAX);m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true});
  let n=0;if(radius)for(const node of G.signals){if(H(node.x-focus.x,node.z-focus.z)>radius)continue;
   for(const e of node.inn){if(n>=SIGMAX)break;const q=lanePoint(e,Math.max(0,e.L-e.t1),e.hw+.7);
    dummy.position.set(q[0],q[2],q[1]);dummy.rotation.set(0,0,0);dummy.updateMatrix();poles.setMatrixAt(n,dummy.matrix);lamps.setMatrixAt(n,dummy.matrix);
    lamps.setColorAt(n,tint.setHex([0xff2b1f,0xffc21f,0x2bff6a][lampState(node,node.sig.group.get(e))]));n++}}
  for(const m of[poles,lamps]){m.count=n;m.instanceMatrix.needsUpdate=true}lamps.instanceColor.needsUpdate=true}

 /* o:{x,z,radius,player:{x,z}|null,dynamic:[...],draw:metres(0 = hidden),adapt:boolean} */
 function update(dt,o){
  if(!G.edges.length)return;if(T&&!meshes)initMeshes();
  const jump=H(o.x-focus.x,o.z-focus.z)>250||focus.r===undefined;
  focus.fresh=focus.fresh||jump||!cars.length;focus.x=o.x;focus.z=o.z;focus.r=o.radius;focus.px=o.player?o.player.x:1e9;focus.pz=o.player?o.player.z:1e9;
  /* lighten the load on slow devices */
  if(o.adapt!==false){avg+=(Math.min(dt,.2)-avg)*.03;adaptT+=dt;if(adaptT>4){adaptT=0;scale=clamp(scale*(avg>1/22?.85:avg<1/34?1.08:1),.3,1)}}
  if(level===0){for(const c of cars)if(!c.home)release(c);cars=cars.filter(c=>c.home)}else populate(dt);
  mapDynamic(o.dynamic||[]);
  const steps=Math.max(1,Math.ceil(Math.min(dt,.1)/.05)),h=Math.min(dt,.1)/steps;
  for(let k=0;k<steps;k++){time+=h;buckets();for(const c of cars)if(!c.swing)step(c,h);for(const c of cars)pose(c,h)}
  if(o.ground)for(const c of cars)o.ground(c);
  if(meshes)draw(o.draw)}

 return{setRoads,setObstacles,update,stats,levels:LEVELS,
  get level(){return level},set level(v){level=v;spawnT=0;if(focus)focus.fresh=true},
  get cars(){return cars},get graph(){return G},
  addLocal(region,n){let k=0,t=0;while(k<n&&t++<n*4){const c=spawn(region);if(c){pose(c,0);k++}}return cars.filter(c=>c.home===region)},
  remove(car){release(car);const i=cars.indexOf(car);if(i>=0)cars.splice(i,1)},
  route,buildGraph}}
root.RedlineTraffic={create,buildGraph,TYPES,at,offset};
})(typeof window!=='undefined'?window:globalThis);
