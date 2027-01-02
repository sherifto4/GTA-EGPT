/* Egypt world road provider. City/region road assembly is kept outside the main HTML. */
(function(root){
'use strict';
function createEgyptRoads(ctx){
 const {gates,LINKS,NILE,nileL,PATH,yAt,clamp,MEGA,NS_}=ctx;

 const R=[],road=(a,b,hw,lim,reg)=>{const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/14));R.push({p:Array.from({length:n+1},(_,i)=>[a[0]+(b[0]-a[0])*i/n,0,a[1]+(b[1]-a[1])*i/n]),hw,lim,reg})};
 for(const r of[-256,-140,-70,0,70,140,256]){const e=Math.abs(r)===140?150:256;road([-e,r],[e,r],6,11,'cairo');road([r,-e],[r,e],6,11,'cairo')}
 for(const g of gates){const a=g.sg*140,b=g.sg*g.end;g.onX?road([a,g.c],[b,g.c],6,11,'cairo'):road([g.c,a],[g.c,b],6,11,'cairo')}
 for(const s of LINKS)road([s[0],s[1]],[s[2],s[3]],Math.min(s[4]||7,8.3),13,'nile');
 for(const s of NILE.segs)road([s[0],s[1]],[s[2],s[3]],8,12,'nile');
 for(const r of R)if(r.reg==='nile')for(const p of r.p){const[lx,lz]=nileL(p[0],p[2]);if(Math.abs(lx-44)<40&&lz>-700&&lz<-330)p[1]=NILE.deck(lz/1.25+470)*NS_}
 const d=[];for(let i=0;i<PATH.length;i+=4)d.push(PATH[i]);if(d[d.length-1]!==PATH[PATH.length-1])d.push(PATH[PATH.length-1]);
 for(let i=1;i<d.length;i++)R.push({p:[d[i-1],d[i]].map(q=>[q.x,yAt(q.s),q.z]),hw:4.8+5*clamp((d[i].s-20)/100,0,1),lim:20,reg:'desert'});
 if(MEGA){R.push(...MEGA.aiRoads);
  /* join the link road to the Nile ring it stops just short of */
  const L=MEGA.aiRoads[MEGA.aiRoads.length-1].p,top=L[0][2]<L[L.length-1][2]?L[0]:L[L.length-1];let best=null,bd=25;for(const s of LINKS){const dx=s[2]-s[0],dz=s[3]-s[1],u=clamp(((top[0]-s[0])*dx+(top[2]-s[1])*dz)/(dx*dx+dz*dz||1),0,1),x=s[0]+dx*u,z=s[1]+dz*u,d=Math.hypot(x-top[0],z-top[2]);if(d<bd){bd=d;best=[x,z]}}
  if(best)road(best,[top[0],top[2]],6,13,'nile')}
 return R
}
root.RedlineCityData={createEgyptRoads};
})(typeof window!=='undefined'?window:globalThis);
