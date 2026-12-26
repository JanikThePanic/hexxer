// Run from this folder with node --test kinematics.test.js
const {test}=require('node:test');
const assert=require('node:assert/strict');
const H=require('./kinematics.js');
const D=H.defaults;
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const distance=(a,b)=>Math.hypot(...H.sub(a,b));

test('CAD geometry and neutral standing pose',()=>{
  const s={...D,gait:'Stand'},f=H.frame(s,0);
  near(distance(f.legs[0].hip,f.legs[3].hip),216.6);
  near(distance(f.legs[0].hip,f.legs[1].hip),108.3);
  near(f.margin,s.radius*Math.cos(Math.PI/6));
  near(f.speed,0);
  for(const l of f.legs){
    near(l.angles[0],0);near(l.angles[1],-1.13967,.001);near(l.angles[2],85.71643,.001);
    near(l.tip[2],0);near(Math.hypot(...l.tip),227.3);
  }
});

test('each of 120 cycle samples has the correct contact count, including phase boundaries',()=>{
  for(const [gait,count] of Object.entries({Tripod:3,Wave:5,Ripple:4,Tetrapod:4,Stand:6})){
    for(let j=0;j<120;j++){
      const f=H.frame({...D,gait},j/120);
      assert.equal(f.count,count,gait+' '+j);
      assert.ok(f.margin>0);assert.ok(f.slack>0);
    }
  }
});

test('ripple never swings neighboring legs together',()=>{
  for(let j=0;j<120;j++){
    const f=H.frame({...D,gait:'Ripple'},j/120);
    const [a,b]=f.legs.filter(l=>!l.stance);
    const separation=Math.abs(a.i-b.i);
    assert.ok(Math.min(separation,6-separation)>=2);
  }
});

test('FK recovers requested tips and preserves rigid links while tilting, steering and turning',()=>{
  for(const gait in H.patterns){
    const s={...D,gait,pitch:6,roll:-4,direction:55,turn:9};
    for(let j=0;j<120;j++)for(const l of H.frame(s,j/120).legs){
      near(distance(l.hip,l.F),s.coxa);near(distance(l.F,l.K),s.femur);near(distance(l.K,l.tip),s.tibia);
      assert.ok(l.ok);near(distance(l.foot,l.tip),0);
    }
  }
});

test('contact remains fixed in world coordinates when translating and turning together',()=>{
  for(const gait of ['Wave','Tripod','Ripple','Tetrapod']){
    const s={...D,gait,turn:-17,direction:32};
    const {duty,offset}=H.patterns[gait];
    for(let i=0;i<6;i++){
      const start=H.target(s,i,offset[i]).foot;
      for(let j=0;j<80;j++){
        const p=H.target(s,i,offset[i]+duty*j/80);
        assert.ok(p.stance);near(distance(H.move(s,j/80,p.foot),start),0);
      }
    }
  }
});

test('each foot trajectory is continuous at toe-off and touchdown',()=>{
  for(const gait in H.patterns){
    const s={...D,gait,turn:10};
    const {duty,offset}=H.patterns[gait];
    for(let i=0;i<6;i++)for(const t of [offset[i],offset[i]+duty]){
      near(distance(H.target(s,i,t-1e-8).foot,H.target(s,i,t+1e-8).foot),0,.0001);
    }
  }
});

test('extreme extension and folding are flagged and never counted as support',()=>{
  for(const settings of [{height:180,radius:330},{height:55,radius:170,femur:50,tibia:165}]){
    const f=H.frame({...D,gait:'Stand',...settings},0);
    assert.ok(f.slack<0);assert.equal(f.count,0);assert.equal(f.margin,null);
    for(const l of f.legs){assert.ok(!l.ok);assert.ok(l.angles.every(Number.isFinite));assert.ok(distance(l.foot,l.tip)>0)}
  }
});

test('signed margin distinguishes inside, outside and inadequate contact',()=>{
  near(H.support([[-1,-1],[1,-1],[1,1],[-1,1],[0,0]]).margin,1);
  assert.ok(H.support([[2,2],[3,2],[3,3]]).margin<0);
  assert.equal(H.support([[1,0],[2,0],[3,0]]).margin,null);
});
