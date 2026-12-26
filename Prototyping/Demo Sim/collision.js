/* Interference checks on the rigid groups in cad.js, in millimetres. */
const HexCollision=(()=>{
  const H=typeof module==='undefined'?Hex:require('./kinematics.js');
  const CAD=typeof module==='undefined'?HexCAD:require('./cad.js');
  const {sub,add,rot,unit,cross,dot,rad,mul}=H;
  const labels={plate:'Plate',motor:'Coxa servo',yoke:'Connector',beam:'Femur',shin:'Tibia'};
  const label=p=>p.leg?H.names[p.leg.i]+' '+labels[p.name].toLowerCase():labels[p.name];
  const id=p=>p.leg?H.names[p.leg.i]+'-'+p.name:p.name;
  const eps=0.001;
  // A tree in the link's own frame is reusable across poses and all six legs.
  function tree(tris){
    let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const t of tris)for(let j=0;j<3;j++){
      if(t.lo[j]<lo[j])lo[j]=t.lo[j];
      if(t.hi[j]>hi[j])hi[j]=t.hi[j];
    }
    const d=mul(sub(hi,lo),.5),o=mul(add(lo,hi),.5);
    if(tris.length<=6)return {o,d,tris,size:0};
    const k=d.indexOf(Math.max(...d)),cut=tris.length>>1;
    tris.sort((a,b)=>a.mid[k]-b.mid[k]);
    return {o,d,size:d[k],l:tree(tris.slice(0,cut)),r:tree(tris.slice(cut))};
  }
  const cache={};
  function build(name,axis=-1){
    const key=name+axis;
    if(cache[key])return cache[key];
    const tris=[];
    for(const m of CAD.meshes()[name]){
      // Fasteners and output hardware mate with the corresponding shafts.
      if(!['case','alloy'].includes(m.material))continue;
      const {indices,points}=m;
      for(let i=0;i<indices.length;i+=3){
        const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
        const n=unit(cross(sub(b,a),sub(c,a)));
        if(dot(n,n)<.5)continue;
        const lo=[],hi=[],mid=[];
        for(let j=0;j<3;j++){
          lo.push(Math.min(a[j],b[j],c[j]));hi.push(Math.max(a[j],b[j],c[j]));
          mid.push((lo[j]+hi[j])*.5);
        }
        // In a shared hinge frame, discard only triangles entirely beyond the
        // servo's axial extent. There is no relative motion along the shaft.
        if(axis>=0&&(hi[axis]<-20.1-eps||lo[axis]>20.55+eps))continue;
        tris.push({a,b,c,n,lo,hi,mid});
      }
    }
    return cache[key]=tree(tris);
  }
  const world=(p,v)=>[0,1,2].map(j=>p.o[j]+p.b[0][j]*v[0]+p.b[1][j]*v[1]+p.b[2][j]*v[2]);
  function relative(a,b){
    const delta=sub(b.o,a.o);
    const o=a.b.map(x=>dot(x,delta)),basis=b.b.map(y=>a.b.map(x=>dot(x,y)));
    return {o,b:basis,abs:basis.map(q=>q.map(Math.abs))};
  }
  // Test the box projections along both links' sets of local axes. Additional
  // false positives from the broad phase are resolved at triangle level.
  function overlaps(a,b,t){
    const R=t.b,A=t.abs,q=b.o,r=a.d,s=b.d;
    const x=t.o[0]-a.o[0]+R[0][0]*q[0]+R[1][0]*q[1]+R[2][0]*q[2];
    if(Math.abs(x)>r[0]+A[0][0]*s[0]+A[1][0]*s[1]+A[2][0]*s[2]+eps)return false;
    const y=t.o[1]-a.o[1]+R[0][1]*q[0]+R[1][1]*q[1]+R[2][1]*q[2];
    if(Math.abs(y)>r[1]+A[0][1]*s[0]+A[1][1]*s[1]+A[2][1]*s[2]+eps)return false;
    const z=t.o[2]-a.o[2]+R[0][2]*q[0]+R[1][2]*q[1]+R[2][2]*q[2];
    if(Math.abs(z)>r[2]+A[0][2]*s[0]+A[1][2]*s[1]+A[2][2]*s[2]+eps)return false;
    for(let j=0;j<3;j++)
      if(Math.abs(R[j][0]*x+R[j][1]*y+R[j][2]*z)>s[j]+A[j][0]*r[0]+A[j][1]*r[1]+A[j][2]*r[2]+eps)return false;
    return true;
  }
  const dist=(n,o,p)=>n[0]*(p[0]-o[0])+n[1]*(p[1]-o[1])+n[2]*(p[2]-o[2]);
  function segment(a,b,c,x,y,z){
    if((x>=0)===(y>=0)){
      [a,c]=[c,a];[x,z]=[z,x];
    }else if((x>=0)===(z>=0)){
      [a,b]=[b,a];[x,y]=[y,x];
    }
    return [add(a,mul(sub(b,a),x/(x-y))),add(a,mul(sub(c,a),x/(x-z)))];
  }
  // Intersect each face with the other plane. Require a crossing on both sides
  // and positive overlap on their common line, excluding mere touching.
  function crossing(t,a,b,c,n){
    const x=dist(t.n,t.a,a),y=dist(t.n,t.a,b),z=dist(t.n,t.a,c);
    if(Math.min(x,y,z)>=-eps||Math.max(x,y,z)<=eps)return null;
    const u=dist(n,a,t.a),v=dist(n,a,t.b),w=dist(n,a,t.c);
    if(Math.min(u,v,w)>=-eps||Math.max(u,v,w)<=eps)return null;
    const [p,q]=segment(a,b,c,x,y,z),[r,s]=segment(t.a,t.b,t.c,u,v,w);
    const d=sub(q,p),l=Math.hypot(...d);
    if(l<=eps)return null;
    const h=dot(sub(r,p),d)/l,k=dot(sub(s,p),d)/l;
    const lo=Math.max(0,Math.min(h,k)),hi=Math.min(l,Math.max(h,k));
    return hi-lo>eps?add(p,mul(d,(lo+hi)/2/l)):null;
  }
  function visit(a,b,t){
    if(!overlaps(a,b,t))return null;
    if(a.tris&&b.tris){
      for(const q of b.tris){
        const x=world(t,q.a),y=world(t,q.b),z=world(t,q.c);
        const n=[0,1,2].map(j=>t.b[0][j]*q.n[0]+t.b[1][j]*q.n[1]+t.b[2][j]*q.n[2]);
        for(const p of a.tris){
          const point=crossing(p,x,y,z,n);
          if(point)return point;
        }
      }
      return null;
    }
    if(!a.tris&&(b.tris||a.size>=b.size))return visit(a.l,b,t)||visit(a.r,b,t);
    return visit(a,b.l,t)||visit(a,b.r,t);
  }
  function intersect(a,b){
    const same=a.leg&&a.leg.i===b.leg?.i;
    const x=same&&a.name==='yoke'&&b.name==='beam'?1:-1;
    const y=same&&a.name==='motor'&&b.name==='yoke'?2:same&&a.name==='beam'&&b.name==='shin'?1:-1;
    const point=visit(build(a.name,x),build(b.name,y),relative(a,b));
    return point?world(a,point):null;
  }
  function pairs(parts,moving,first=false){
    const hits=[];
    for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
      const a=parts[i],b=parts[j];
      if(moving?moving.has(i)===moving.has(j):[a,b].every(p=>p.name==='plate'||p.name==='motor'))continue;
      const point=intersect(a,b);
      if(point){
        hits.push({a,b,point});
        if(first)return hits;
      }
    }
    return hits;
  }
  // Forward kinematics for a single leg. The other five keep their current
  // joint angles so the sweep can discover interference with neighbors.
  function pose(s,f,i,angles){
    const l=f.legs[i],z=l.up;
    const [yaw,pitch,bend]=angles.map(a=>a*rad);
    const out=rot(f.b,H.polar(H.angle(i)+yaw));
    const link=(length,a)=>add(mul(out,length*Math.cos(a)),mul(z,length*Math.sin(a)));
    const F=add(l.hip,mul(out,s.coxa)), K=add(F,link(s.femur,pitch));
    const tip=add(K,link(s.tibia,pitch-bend-s.offset*rad));
    const legs=f.legs.slice();
    legs[i]={...l,F,K,tip,foot:tip,out,angles,ok:true,stance:false};
    return {...f,legs};
  }
  function sweep(s,f,i,j,dir){
    const angles=f.legs[i].angles.slice(),start=angles[j];
    const parts=CAD.transforms(s,f),moving=new Set();
    for(let n=2+i*4+j;n<=4+i*4;n++)moving.add(n);
    function sample(d){
      angles[j]=start+d*dir;
      const next=CAD.transforms(s,pose(s,f,i,angles));
      for(const n of moving)parts[n]=next[n];
      return pairs(parts,moving,true)[0];
    }
    let hit=sample(0);
    if(hit)return {blocked:true,angle:start,hit};
    for(let a=1;a<=360;a++){
      hit=sample(a);
      if(!hit)continue;
      let lo=a-1,hi=a;
      for(let k=0;k<5;k++){
        const mid=(hi+lo)/2,h=sample(mid);
        if(h){hi=mid;hit=h}else lo=mid;
      }
      return {angle:start+dir*hi,hit};
    }
    return {angle:null};
  }
  return {id,label,intersect,pairs,build,crossing,pose,sweep};
})();
if(typeof module!=='undefined')module.exports=HexCollision;
