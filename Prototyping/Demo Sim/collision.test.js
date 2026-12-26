const {test}=require('node:test');
const assert=require('node:assert/strict');
const H=require('./kinematics.js'),C=require('./cad.js'),D=require('./collision.js');
const standing={...H.defaults,gait:'Stand'},f=H.frame(standing,0);
const contacts=(s,f)=>D.pairs(C.transforms(s,f));
const dist=(a,b)=>Math.hypot(...H.sub(a,b));
const preview=(i,j,x)=>{
  const angles=f.legs[i].angles.slice();angles[j]=x;
  return D.pose(standing,f,i,angles);
};

test('narrow phase accepts proper intersections, excludes touching and disjoint triangles',()=>{
  const t={a:[0,0,0],b:[2,0,0],c:[0,2,0],n:[0,0,1]};
  const at=(x,d)=>D.crossing(t,[x,.1,-d],[x,.1,1],[x,1,-d],[1,0,0]);
  const p=at(.5,1);assert.ok(p&&p[0]===.5&&p[2]===0);
  assert.equal(at(.5,0),null);assert.equal(at(4,1),null);
  assert.equal(D.crossing(t,t.b,t.a,t.c,t.n),null);
});

test('all four gait cycles are free of detected intersections at default settings',()=>{
  for(const gait of Object.keys(H.patterns)){
    const s={...H.defaults,gait};
    for(let j=0;j<(gait==='Stand'?1:120);j++){
      const q=H.frame(s,j/120);
      assert.ok(q.slack>0);
      assert.equal(contacts(s,q).length,0,gait+' sample '+j);
    }
  }
});

test('reachable tripod targets can still hit the knee housing',()=>{
  const s={...H.defaults,height:100,lift:60};
  let count=0;
  for(let j=0;j<120;j++){
    const q=H.frame(s,j/120);
    assert.ok(q.slack>0);
    const hits=contacts(s,q);
    if(hits.length)count++;
    for(const h of hits){
      assert.equal(h.a.leg,h.b.leg);
      assert.equal(h.a.name,'beam');assert.equal(h.b.name,'shin');
      assert.ok(h.point.every(Number.isFinite));
    }
  }
  assert.equal(count,12);
});

test('joint preview round trips FK and keeps untouched legs fixed',()=>{
  const s={...H.defaults,roll:9,pitch:-4,turn:10};
  const q=H.frame(s,.61);
  for(const l of q.legs){
    const next=D.pose(s,q,l.i,l.angles);
    for(const k of ['F','K','tip'])assert.ok(dist(l[k],next.legs[l.i][k])<1e-8);
    assert.equal(next.legs[(l.i+1)%6],q.legs[(l.i+1)%6]);
  }
});

test('standing sweeps find neighbor and same-leg collisions in both directions',()=>{
  for(let i=0;i<6;i++)for(let j=0;j<3;j++)for(const dir of [-1,1]){
    const r=D.sweep(standing,f,i,j,dir);
    assert.ok(!r.blocked&&r.hit);
    assert.ok(Math.abs(r.angle*dir-[78.5,111.55,126.12][j])<.6);
    const {a,b}=r.hit;
    if(j===0)assert.notEqual(a.leg.i,b.leg.i);
    else assert.equal(a.leg.i,b.leg.i);
    assert.equal(contacts(standing,preview(i,j,r.angle-dir*.2)).length,0);
    assert.ok(contacts(standing,preview(i,j,r.angle)).length>0);
  }
});

test('plate and servo housing tested, fixed mounting fits excluded',()=>{
  const q=preview(0,0,145);
  const hits=contacts(standing,q);
  assert.ok(hits.some(h=>!h.a.leg&&h.b.name==='yoke'));
  assert.ok(hits.some(h=>h.a.name==='motor'&&h.b.name==='yoke'));
  assert.ok(!hits.some(h=>!h.a.leg&&h.b.name==='motor'));
  assert.ok(D.sweep(standing,q,0,0,1).blocked);
});
