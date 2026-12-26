const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const H=require('./kinematics.js');
const C=require('./cad.js');
const data=require('./cad-meshes.js');
const D=H.defaults;
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const same=(a,b,tol)=>near(Math.hypot(...H.sub(a,b)),0,tol);
const world=(part,p)=>H.add(part.o,H.rot(part.b,p));

test('offline mesh data matches all five original binary STLs',t=>{
  assert.equal(Object.keys(data.sources).length,5);
  if(!fs.existsSync(path.join(__dirname,'assets'))){
    return t.skip('This checkout contains the offline mesh cache only. Original STLs are needed for the source hash comparison.');
  }
  for(const [name,hash] of Object.entries(data.sources)){
    const b=fs.readFileSync(path.join(__dirname,'assets',name+'.STL'));
    assert.equal(createHash('sha256').update(b).digest('hex'),hash);
    assert.equal(b.length,b.readUInt32LE(80)*50+84);
  }
});

test('offline CAD cache has complete indexed meshes for all five part types',()=>{
  assert.deepEqual(Object.keys(C.meshes()).sort(),['beam','motor','plate','shin','yoke']);
  for(const shells of Object.values(C.meshes())){
    const m=C.pack(shells);
    assert.ok(m.vertices.every(Number.isFinite));
    assert.ok(m.indices.length>0 && m.indices.length%3===0);
    assert.ok(m.indices.every(i=>i<m.vertices.length/9));
  }
});

test('output horns seat on the shaft centers in the correct moving frames',()=>{
  const m=C.meshes();
  function seat(part,axis){
    const bounds=[0,1,2].map(j=>{
      const v=part.points.map(p=>p[j]);return (Math.max(...v)+Math.min(...v))/2;
    });
    // The central spline protrudes behind the disk. Measure the outer rim.
    const rim=part.points.filter(p=>Math.hypot(...H.sub(p,bounds).filter((_,i)=>i!==axis))>9);
    bounds[axis]=Math.min(...rim.map(p=>p[axis]));
    return bounds;
  }
  const [coxa,hip]=m.yoke.filter(m=>m.material==='horn');
  const knee=m.shin.find(m=>m.material==='horn');
  same(seat(coxa,2),[0,0,24.25],.05);
  same(seat(hip,1),[49,24.25,0],.05);
  same(seat(knee,1),[0,24.25,0],.05);
  const plate=m.plate[0].points.map(p=>p[2]);
  near(Math.max(...plate),0);near(Math.min(...plate),-8);
});

test('CAD connector and foot anchors follow IK while motor cases remain fixed to the plate',()=>{
  for(const gait in H.patterns){
    const s={...D,gait,pitch:6,roll:3,direction:38,turn:8};
    for(let i=0;i<120;i++){
      const f=H.frame(s,i/120),parts=C.transforms(s,f);
      assert.equal(parts.length,25);
      for(const l of f.legs){
        const [motor,yoke,beam,shin]=parts.slice(1+4*l.i,5+4*l.i);
        same(motor.b[0],H.rot(f.b,H.polar(H.angle(l.i))));
        same(world(motor,[0,0,24.25]),world(yoke,[0,0,24.25]));
        same(world(yoke,[49,24.25,0]),world(beam,[0,24.25,0]));
        same(world(beam,[81.55,24.25,0]),world(shin,[0,24.25,0]));
        same(world(shin,[107.58,0,-17.46]),l.tip,.005);
      }
    }
  }
});

test('bracket clearance uses transformed connector vertices, including pitch and roll',()=>{
  const f=H.frame(D,.2);near(C.clearance(f),82.75);
  const s={...D,roll:-5,pitch:9},g=H.frame(s,.125);
  let z=Infinity;
  for(const p of C.transforms(s,g).filter(p=>p.name==='yoke'))
    for(const v of C.meshes().yoke[0].points)z=Math.min(z,world(p,v)[2]);
  near(C.clearance(g),z);
  assert.ok(z<82.75);assert.ok(C.matches(s));assert.ok(!C.matches({...s,coxa:52}));
});
