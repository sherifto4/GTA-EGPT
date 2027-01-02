/* REDLINE-X unified vehicle dynamics core.
   Deterministic SI-unit dynamic bicycle model. It owns velocity, yaw rate and world integration.
   AI systems provide controls; renderers consume the returned state. */
export function createVehiclePhysics({profiles}={}){
 if(!Array.isArray(profiles)||!profiles.length)throw new TypeError('Vehicle physics profiles are required');
 const byId=new Map();
 for(const p of profiles){if(!p?.id||byId.has(p.id))throw new Error('Invalid or duplicate vehicle physics profile');for(const k of ['massKg','maxEngineForceN','maxBrakeForceN','wheelbaseM','trackWidthM','wheelRadiusM','frontCorneringStiffnessNPerRad','rearCorneringStiffnessNPerRad'])if(!(Number.isFinite(p[k])&&p[k]>0))throw new Error('Invalid '+k+' in '+p.id);byId.set(p.id,Object.freeze({...p}))}
 const profile=id=>{const p=byId.get(id);if(!p)throw new Error('Unknown vehicle physics profile: '+id);return p};
 function createState(id,initial={}){
  const p=profile(id);return{id,x:initial.x||0,z:initial.z||0,heading:initial.heading||0,vx:initial.vx||0,vy:initial.vy||0,yawRate:initial.yawRate||0,wheelRotation:initial.wheelRotation||0,steerAngle:0,frontWheelSteer:0,acceleration:0,physicsProfile:id}
 }
 function step(state,controls={},dt,surface={}){
  const p=profile(state.physicsProfile);if(!Number.isFinite(dt)||dt<=0)return state;
  const total=Math.min(dt,.1),steps=Math.max(1,Math.ceil(total/.01)),h=total/steps;
  const throttle=Math.max(-1,Math.min(1,Number(controls.throttle)||0)),brake=Math.max(0,Math.min(1,Number(controls.brake)||0)),steer=Math.max(-1,Math.min(1,Number(controls.steer)||0));
  const grip=Math.max(.05,Math.min(2,Number(surface.grip)||1)),grade=Number(surface.grade)||0;
  const a=p.wheelbaseM*.5,b=p.wheelbaseM-a,iz=p.massKg*(p.wheelbaseM*p.wheelbaseM+p.trackWidthM*p.trackWidthM)/12;
  const steerTarget=steer*p.maxSteerAngleRad,steerRate=Number(controls.steerRate)||2.8;
  const oldSpeed=Math.hypot(state.vx,state.vy);
  for(let i=0;i<steps;i++){
   state.steerAngle+=Math.max(-steerRate*h,Math.min(steerRate*h,steerTarget-state.steerAngle));
   const v=Math.max(Math.abs(state.vx),.5),frontSlip=Math.atan2(state.vy+a*state.yawRate,v)-state.steerAngle,rearSlip=Math.atan2(state.vy-b*state.yawRate,v);
   const normal=p.massKg*9.81*Math.max(.5,Math.cos(grade)),mu=p.tireFriction*grip;
   const fyFront=Math.max(-mu*normal*.58,Math.min(mu*normal*.58,-p.frontCorneringStiffnessNPerRad*frontSlip));
   const fyRear=Math.max(-mu*normal*.42,Math.min(mu*normal*.42,-p.rearCorneringStiffnessNPerRad*rearSlip));
   const direction=Math.abs(state.vx)>.08?Math.sign(state.vx):Math.sign(throttle)||1;
   const drive=throttle*p.maxEngineForceN;
   const braking=brake*p.maxBrakeForceN*direction;
   const rolling=Math.abs(state.vx)>.08?p.rollingResistance*normal*direction:0;
   const aero=.5*1.225*p.dragCoefficient*p.frontalAreaM2*state.vx*Math.abs(state.vx);
   const fx=drive-braking-rolling-aero-p.massKg*9.81*Math.sin(grade);
   const ax=(fx-fyFront*Math.sin(state.steerAngle))/p.massKg+state.yawRate*state.vy;
   const ay=(fyRear+fyFront*Math.cos(state.steerAngle))/p.massKg-state.yawRate*state.vx;
   const yawAcc=(a*fyFront*Math.cos(state.steerAngle)-b*fyRear)/iz;
   state.vx+=ax*h;state.vy+=ay*h;state.yawRate+=yawAcc*h;
   state.vx=Math.max(-65,Math.min(65,state.vx));state.vy=Math.max(-18,Math.min(18,state.vy));state.yawRate=Math.max(-3.5,Math.min(3.5,state.yawRate));
   state.heading+=state.yawRate*h;
   const sh=Math.sin(state.heading),ch=Math.cos(state.heading);
   state.x+=(sh*state.vx+ch*state.vy)*h;state.z+=(ch*state.vx-sh*state.vy)*h;
   state.wheelRotation+=state.vx/p.wheelRadiusM*h;
   state.frontWheelSteer=state.steerAngle;
   state.acceleration=ax;
  }
  state.speed=Math.hypot(state.vx,state.vy);state.longitudinalSpeed=state.vx;state.lateralSpeed=state.vy;
  state.surfaceGrip=grip;state.profile=p.id;state.deltaSpeed=state.speed-oldSpeed;
  return state
 }
 return Object.freeze({profile,createState,step,ids:()=>[...byId.keys()]})
}
