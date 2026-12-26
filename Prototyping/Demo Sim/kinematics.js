/* Hexxer, millimetres. X right, Y forward, Z up. Body origin at hip height. */
const Hex = (() => {
  const pi=Math.PI, rad=pi/180, {cos,sin,hypot,atan2,acos}=Math;
  const add=(a,b)=>a.map((n,i)=>n+b[i]), sub=(a,b)=>a.map((n,i)=>n-b[i]);
  const mul=(a,s)=>a.map(n=>n*s), dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  const unit=v=>mul(v,1/(hypot(...v)||1)), clamp=(x,l,h)=>Math.max(l,Math.min(x,h));
  const polar=a=>[cos(a),sin(a),0], wrap=t=>t-Math.floor(t);
  const defaults={gait:'Tripod',stroke:40,lift:20,hz:0.65,direction:0,turn:0,
    height:110,radius:227.3,roll:0,pitch:0,body:108.3,coxa:49,femur:81.55,tibia:108.99,offset:atan2(17.46,107.58)/rad,plate:8,hipDepth:8.4};
  // Clockwise around perimeter. Offsets indicate start of each leg's stance.
  const names=['L1','R1','R2','R3','L3','L2'], order=[0,5,4,1,2,3];
  const patterns={
    Tripod:{duty:1/2,offset:[0,.5,0,.5,0,.5]},
    Wave:{duty:5/6,offset:[0,3,2,1,4,5].map(x=>x/6)},
    // Stagger liftoffs so the two swinging legs are never neighbors.
    Ripple:{duty:2/3,offset:[0,3,1,5,2,4].map(x=>x/6)},
    Tetrapod:{duty:2/3,offset:[0,2,1,0,2,1].map(x=>x/3)},
    Stand:{duty:1,offset:[0,0,0,0,0,0]}
  };
  const angle=i=>(120-60*i)*rad;
  function basis(s) {
    const a=s.roll*rad,b=s.pitch*rad, x=[cos(a),0,-sin(a)],y=[sin(a)*sin(b),cos(b),cos(a)*sin(b)];
    return [x,y,cross(x,y)];
  }
  const rot=(b,[x,y,z])=>add(add(mul(b[0],x),mul(b[1],y)),mul(b[2],z));
  // Constant body twist integrated over t stance lengths, for turns with no stance slip.
  function move(s,t,[x,y,z]){
    if(s.gait==='Stand')return [x,y,z];
    const a=-s.turn*rad*t,d=s.direction*rad, dist=s.stroke*t*(a?sin(a/2)/(a/2):1);
    return [x*cos(a)-y*sin(a)+dist*sin(d-a/2),x*sin(a)+y*cos(a)+dist*cos(d-a/2),z];
  }
  function target(s,i,time){
    const {duty,offset}=patterns[s.gait],phase=wrap(time-offset[i]);
    // Snap exact 1/6-cycle transitions even when subtraction rounds down.
    const p=phase>1-1e-12?0:Math.abs(phase-duty)<1e-12?duty:phase,stance=p<duty;
    const u=stance?0:(p-duty)/(1-duty);
    const t=stance?.5-p/duty:-.5+(u*u*u*(10-15*u+6*u*u)-(1-duty)*u)/duty;
    const foot=move(s,t,mul(polar(angle(i)),s.radius));
    foot[2]=s.lift*sin(pi*u)**2;
    return {foot,stance,p};
  }
  function solve(s,i,time,b=basis(s)){
    const {foot,stance,p}=target(s,i,time), center=[0,0,s.height], a=angle(i);
    const hip=add(center,mul(rot(b,polar(a)),s.body)), delta=sub(foot,hip);
    const dx=dot(delta,b[0]),dy=dot(delta,b[1]), down=-dot(delta,b[2]), heading=atan2(dy,dx);
    const yaw=atan2(sin(heading-a),cos(heading-a)), out=rot(b,polar(heading)), up=b[2];
    const F=add(hip,mul(out,s.coxa)),x=hypot(dx,dy)-s.coxa,A=s.femur,B=s.tibia;
    const D=hypot(x,down),bend=acos(clamp((D*D-A*A-B*B)/(2*A*B),-1,1));
    const elevation=atan2(B*sin(bend),A+B*cos(bend))-atan2(down,x);
    const link=(l,r)=>add(mul(out,l*cos(r)),mul(up,l*sin(r)));
    const K=add(F,link(A,elevation)),tip=add(K,link(B,elevation-bend));
    const slack=Math.min(A+B-D,D-Math.abs(A-B)),ok=slack>=-1e-7;
    return {i,hip,F,K,tip,foot,out,up,stance,p,ok,slack,
      angles:[yaw/rad,elevation/rad,bend/rad-s.offset]};
  }
  // Monotone-chain convex hull and signed distance to the nearest supporting line.
  const turn2=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  function support(points){
    const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    function half(arr){
      const h=[];for(const p of arr){
        while(h.length>1 && turn2(h[h.length-2],h[h.length-1],p)<=0)h.pop();
        h.push(p);
      }return h.slice(0,-1);
    }
    const hull=sorted.length<=2?sorted:half(sorted).concat(half(sorted.slice().reverse()));
    const margin=hull.length<3?null:Math.min(...hull.map((a,i)=>{
      const b=hull[(i+1)%hull.length];return turn2(a,b,[0,0])/hypot(b[0]-a[0],b[1]-a[1]);
    }));
    return {hull,margin};
  }
  function frame(s,t){
    const b=basis(s), legs=names.map((_,i)=>solve(s,i,t,b));
    const points=legs.filter(l=>l.ok&&l.stance).map(l=>l.tip);
    const speed=s.gait==='Stand'?0:s.stroke*s.hz/patterns[s.gait].duty;
    return {b,legs,speed,count:points.length,...support(points),slack:Math.min(...legs.map(l=>l.slack))};
  }
  return {names,order,defaults,patterns,angle,basis,rot,move,target,solve,frame,support,
    add,sub,mul,dot,cross,unit,polar,rad,wrap,clamp};
})();
if(typeof module!=='undefined')module.exports=Hex;
