(() => {
'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const icons={
 collision:'M12 3 2 21h20ZM12 9v5m0 3v.1',
 reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2c-1.2.9-2 1-2 2.8M12 17v.2',
 box:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',
 layers:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
 expand:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
 down:'m6 9 6 6 6-6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 focus:'M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m12-6v4a2 2 0 0 1-2 2h-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 stand:'m12 2 8.7 5v10L12 22l-8.7-5V7ZM8 12h8',
 back:'M5 5v14m14 0L9 12l10-7Z',next:'M19 5v14M5 19l10-7L5 5Z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',play:'M7 4v16l12-8Z',
 timeline:'M3 4v16M7 6h5m-1 6h9M7 18h8',
 angles:'m3 18 14-14M3 18h18M10 11a10 10 0 0 1 3 7',
 motion:'M2 8h7m-5 5h6m-8 5h5m6-14 9 7-9 8v-5H9m4-10v4',
 stance:'M2 9l10-5 10 5-10 5ZM4 14v4m16-4v4M2 20h20',
 shape:'M4 4h16v16H4zM9 4v4m6-4v3M4 10h3m-3 5h4',
 pulse:'M2 12h5l3-9 4 18 3-9h5',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',close:'M5 5l14 14M5 19 19 5'
};
function icon(k){return '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[k]+'"/></svg>'}
all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
const {frame,move,order,names,patterns,defaults,clamp,wrap,rad}=Hex;
const s={...defaults},view=createView($('#scene')),cam=view.camera,layers=view.layers,initialLayers={...layers};
let playing=true,phase=.16,selected=null,dirty=true,walking='Tripod',last=0,lastRead=0;
let travel={x:0,y:0,a:0};
function change(){dirty=true}
function gaitIcon(k){
  const offsets=patterns[k].offset;
  const swing={Tripod:[1,3,5],Wave:[1],Ripple:[3,5],Tetrapod:[0,3]}[k];
  let svg='<svg aria-hidden="true" viewBox="0 0 38 40"><path d="M19 10 26 15v10l-7 5-7-5V15Z" fill="currentColor" opacity=".11"/>';
  offsets.forEach((_,i)=>{
    const x=19+15*Math.cos(Hex.angle(i)),y=20-17*Math.sin(Hex.angle(i)),raised=swing.includes(i);
    svg+='<path d="M19 20L'+x+' '+y+'" stroke="currentColor" stroke-opacity=".38" stroke-width="1.6"/><circle cx="'+x+'" cy="'+y+'" r="3.1" fill="'+(raised?'white':'currentColor')+'" stroke="currentColor" stroke-width="1.4"/>';
  });
  return svg+'<rect x="14" y="12" width="10" height="16" rx="4" fill="currentColor"/></svg>'
}
for(const k of Object.keys(patterns).slice(0,4)){
  const btn=document.createElement('button');btn.innerHTML=gaitIcon(k)+k;btn.dataset.gait=k;
  btn.onclick=()=>{walking=k;setGait(k)};$('#gaits').append(btn);
}
const fields=[
 ['motion','stroke','Step length',0,140,1,'mm'],
 ['motion','lift','Step height',0,90,1,'mm'],
 ['motion','hz','Cycle rate',.1,2,.05,'Hz'],
 ['motion','direction','Direction',-180,180,1,'°'],
 ['motion','turn','Turn per stance',-35,35,1,'°'],
 ['stance','height','Hip height',55,180,1,'mm'],
 ['stance','radius','Foot radius',170,330,.1,'mm'],
 ['stance','pitch','Pitch',-20,20,1,'°'],
 ['stance','roll','Roll',-20,20,1,'°'],
 ['geometry','body','Coxa mount radius',80,155,.1,'mm'],
 ['geometry','coxa','Coxa',30,80,.1,'mm'],
 ['geometry','femur','Femur',50,130,.01,'mm'],
 ['geometry','tibia','Tibia to tip',65,165,.01,'mm'],
 ['geometry','offset','Tip offset',0,30,.01,'°'],
 ['geometry','plate','Base thickness',2,16,.1,'mm'],
 ['geometry','hipDepth','Hip below plate top',0,30,.1,'mm']
];
const sync=[];
fields.forEach(([section,key,name,min,max,step,unit])=>{
  const cell=document.createElement('div');cell.className='field';
  const common=' min="'+min+'" max="'+max+'" step="'+step+'"';
  cell.innerHTML='<div><label for="'+key+'">'+name+'</label><span class="value"><input aria-label="'+name+' in '+unit+'" type="number"'+common+'>'+unit+'</span></div><input type="range" id="'+key+'"'+common+'>';
  $('#'+section).append(cell);
  const [n,r]=cell.querySelectorAll('input'),digits=(String(step).split('.')[1]||'').length;
  const update=()=>{
    r.value=s[key];n.value=Number(s[key].toFixed(digits));n.style.width=(n.value.length+.35)+'ch';
    r.style.setProperty('--fill',100*(s[key]-min)/(max-min)+'%');change()
  };
  r.oninput=()=>{s[key]=+r.value;update()};
  n.onchange=()=>{if(n.value!=='')s[key]=+clamp(+n.value,min,max).toFixed(digits);update()};
  n.onkeydown=e=>{if(e.key==='Enter')n.blur()};
  n.onfocus=()=>{n.style.width='6ch';n.select()};n.onblur=update;
  cell.ondblclick=e=>{if(e.target===r){s[key]=defaults[key];update()}};
  sync.push(update);update();
});
$('#cadDimensions').onclick=()=>{
  for(const [section,key] of fields)if(section==='geometry')s[key]=defaults[key];
  layers.cad=view.hasCAD;sync.forEach(fn=>fn());change();
};
const layerNames={grid:'Ground grid',labels:'Leg labels',support:'Support polygon',trails:'Foot paths',skeleton:'Joint skeleton',cad:'CAD meshes'};
for(const k in layers){
  const l=document.createElement('label');l.innerHTML='<input type="checkbox">'+layerNames[k];
  const box=l.firstChild;box.checked=layers[k];box.onchange=()=>{layers[k]=box.checked;change()};sync.push(()=>box.checked=layers[k]);$('#layerList').append(l)
  if(k==='cad'){box.id='cadLayer';box.disabled=!view.hasCAD}
}
function showLayers(on){$('#layerList').hidden=!on;$('#layers').setAttribute('aria-expanded',on)}
$('#layers').onclick=()=>showLayers($('#layerList').hidden);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#layerList,#layers'))showLayers(false)});
function select(i){selected=i===selected?null:i;change()}
const rows=[],jointRows=[];
$('#joints').innerHTML='<div class="joint"><span>Leg</span><span>Coxa</span><span>Femur</span><span>Knee</span><span>Lift</span><span>State</span></div>';
for(const i of order){
  const row=document.createElement('div');row.className='row';
  row.innerHTML='<button title="Highlight '+names[i]+'">'+names[i]+'</button><div class="bar"></div>';
  row.firstChild.onclick=()=>select(i);$('#rows').append(row);rows[i]=row;
  const j=document.createElement('button');j.className='joint';j.innerHTML='<span>'+names[i]+'</span>'+'<span></span>'.repeat(5);
  j.onclick=()=>select(i);$('#joints').append(j);jointRows[i]=j
}
function setGait(name){
  s.gait=name;const {duty,offset}=patterns[name];
  all('[data-gait]').forEach(b=>{const on=b.dataset.gait===name;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on)});
  $('#stand').setAttribute('aria-pressed',name==='Stand');
  all('#motion input').forEach(el=>el.disabled=name==='Stand');
  rows.forEach((row,i)=>{
    const a=offset[i],b=a+duty,bar=row.lastChild;
    function part(x,y){return '<b style="left:'+x*100+'%;width:'+(y-x)*100+'%"></b>'}
    bar.innerHTML=part(a,Math.min(b,1))+(b>1+1e-8?part(0,b-1):'');
  });change();status()
}
function status(){
  const pause=!playing||s.gait==='Stand';
  $('#running').classList.toggle('off',pause);
  $('#running').textContent=s.gait==='Stand'?'Standing':playing?'Running':'Paused';
  const p=$('#play');p.innerHTML='<i>'+icon(pause?'play':'pause')+'</i>';
  p.title=(pause?'Play':'Pause')+' (space)';p.setAttribute('aria-label',pause?'Play':'Pause');
}
function run(on){playing=on;if(on&&s.gait==='Stand')setGait(walking);status();change()}
$('#play').onclick=()=>run(!playing||s.gait==='Stand');
$('#stand').onclick=()=>setGait(s.gait==='Stand'?walking:'Stand');
function advance(dt){
  const t=dt/patterns[s.gait].duty,p=move(s,t,[0,0,0]),a=travel.a;
  travel.x+=p[0]*Math.cos(a)-p[1]*Math.sin(a);
  travel.y+=p[0]*Math.sin(a)+p[1]*Math.cos(a);
  travel.a-=t*s.turn*rad;
  phase=wrap(phase+dt);change()
}
function step(by){run(false);if(s.gait==='Stand')setGait(walking);advance(by/120)}
$('#back').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
const scrub=$('#scrub');
function seek(e){
  const b=e.currentTarget.getBoundingClientRect(),p=clamp((e.clientX-b.left)/b.width,0,1-1e-8);advance(p-phase);
}
for(const el of [scrub,$('#trace')]){
  el.onpointerdown=e=>{run(false);el.setPointerCapture(e.pointerId);seek(e)};
  el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))seek(e)};
}
function tab(name){
  all('[data-panel]').forEach(b=>{const on=b.dataset.panel===name;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);$('#'+b.dataset.panel).hidden=!on});
  $('.legend').hidden=name!=='timeline';$('#angleHint').hidden=name!=='joints';change()
}
all('[data-panel]').forEach(b=>b.onclick=()=>tab(b.dataset.panel));
const inspector=createCollisionUI({
  s,change,pause:()=>run(false),choose:i=>{selected=i;change()},
  inspect:(name,p)=>{run(false);walking=name;setGait(name);advance(p-phase)}
});
function activeCamera(k){all('[data-view]').forEach(b=>{const on=b.dataset.view===k;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on)});change()}
function setView(k){
  const [yaw,pitch]={Orbit:[16,34],Side:[90,0],Top:[0,90],Front:[180,0]}[k];
  Object.assign(cam,{yaw,pitch,x:0,y:0,zoom:1});activeCamera(k)
}
all('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
function zoom(by){cam.zoom=clamp(cam.zoom*by,.45,4);change()}
$('#zoomIn').onclick=()=>zoom(1.2);$('#zoomOut').onclick=()=>zoom(1/1.2);
$('#fit').onclick=()=>{Object.assign(cam,{x:0,y:0,zoom:1});change()};
const pad=$('#overlay'),pointers=new Map();
let dragged=false,orig=null;
function distance(){const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
pad.onpointerdown=e=>{
  pad.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  orig=[e.clientX,e.clientY];dragged=pointers.size>1;
};
pad.onpointermove=e=>{
  const prev=pointers.get(e.pointerId);if(!prev)return;
  const dx=e.clientX-prev.x,dy=e.clientY-prev.y,d=pointers.size===2?distance():0;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(Math.hypot(e.clientX-orig[0],e.clientY-orig[1])>3)dragged=true;
  if(d){zoom(distance()/d);return}
  if(e.shiftKey||e.buttons===2){cam.x+=dx;cam.y+=dy}
  else if(dragged){cam.yaw-=dx*.4;cam.pitch=clamp(cam.pitch+dy*.36,0,90);activeCamera('Orbit')}
  change()
};
pad.oncontextmenu=e=>e.preventDefault();
pad.onpointerup=e=>{
  pointers.delete(e.pointerId);
  if(!dragged){const r=pad.getBoundingClientRect();select(view.hit(e.clientX-r.left,e.clientY-r.top)??null)}
};
pad.onlostpointercapture=e=>pointers.delete(e.pointerId);
pad.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0014))};
function expand(on){
  $('#scene').classList.toggle('expanded',on);$('#expand').title=on?'Exit expanded view':'Expand view';
  $('#expand').setAttribute('aria-label',$('#expand').title);$('#expand').innerHTML='<i>'+icon(on?'close':'expand')+'</i>';change()
}
$('#expand').onclick=()=>expand(!$('#scene').classList.contains('expanded'));
$('#help').onclick=()=>$('#guide').showModal();$('#close').onclick=()=>$('#guide').close();
document.addEventListener('keydown',e=>{
  if($('#guide').open)return;
  if(e.key==='Escape'){showLayers(false);expand(false);selected=null;change();return}
  if(e.target.closest('input,select,summary')||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='Space'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
  if(e.code==='Space')$('#play').click();else if(e.key==='ArrowRight')step(1);
  else if(e.key==='ArrowLeft')step(-1);else if(e.code==='KeyS')$('#stand').click();else return;
  e.preventDefault()
});
$('#reset').onclick=()=>{
  inspector.reset();
  Object.assign(s,defaults);Object.assign(layers,initialLayers);walking=s.gait;sync.forEach(fn=>fn());
  travel={x:0,y:0,a:0};phase=.16;selected=null;$('#speed').value='1';setGait(walking);run(true);setView('Orbit');tab('timeline');
  all('details').forEach(d=>d.open=false);$('aside').scrollTop=0
};
function metrics(f,clear,original){
  return [['Commanded speed',f.speed.toFixed(1)+' mm/s'],['Feet in stance',f.count+' / 6'],['Static margin',f.margin===null?'No polygon':f.margin.toFixed(1)+' mm'],['Reach reserve',f.slack.toFixed(1)+' mm'],[original?'CAD bracket clearance':'Est. bracket clearance',clear.toFixed(2)+' mm']];
}
let previousModel='';
function analyze(){
  const model=JSON.stringify(s);if(model===previousModel)return;
  previousModel=model;
  const frames=Array.from({length:120},(_,i)=>frame(s,i/120));
  const sets=[frames.map(f=>f.margin),frames.map(f=>f.slack)];
  const vals=sets.flat().filter(x=>x!==null);
  const bottom=Math.floor(Math.min(0,...vals)/10)*10,top=Math.ceil(Math.max(10,...vals)/10)*10;
  const y=v=>100*(top-v)/(top-bottom);
  $('#graphMax').textContent=top+' mm';$('#graphMin').textContent=bottom+' mm';
  let svg='<path d="M0 '+y(0)+'H120" stroke="#d27a65" stroke-width="1" vector-effect="non-scaling-stroke"/>';
  sets.forEach((a,i)=>{
    const val=i===0&&a.includes(null)?null:Math.min(...a),j=a.indexOf(val);
    const button=$(i?'#minSlack':'#minMargin');
    button.innerHTML=(i?'Min. reach reserve':'Min. static margin')+' <b class="'+(val===null||val<0?'bad':'')+'">'+(val===null?'No polygon':val.toFixed(1)+' mm')+'</b>';
    button.onclick=()=>{run(false);advance(j/120-phase)};
    const color=i?'#119480':'#6953e5';
    let path='',start=true;
    for(let t=0;t<=120;t++){
      const v=a[t%120];if(v===null){start=true;continue}
      path+=(start?'M':'L')+t+' '+y(v).toFixed(3);start=false;
    }
    svg+='<path d="'+path+'" stroke="'+color+'" stroke-width="2" vector-effect="non-scaling-stroke" fill="none"/>';
  });
  $('#trace').innerHTML=svg;
}
function readout(f){
  const original=HexCAD.available&&HexCAD.matches(s);
  const clear=original?HexCAD.clearance(f):Math.min(...f.legs.map(l=>l.hip[2]-21*l.up[2]));
  const mode=$('#displayMode');
  $('#cadLayer').disabled=!original||!view.hasCAD;
  mode.hidden=original&&layers.cad;
  mode.textContent=!view.hasCAD?'Schematic · CAD unavailable':!original?'Schematic · edited geometry':'Schematic';
  const bad=f.legs.filter(l=>!l.ok);
  let warning=f.manual?'Joint test · ground ignored':bad.length?'Out of reach · '+bad.map(l=>names[l.i]).join(', '):f.margin===null||f.margin<0?'Center outside support area':clear<0?'Bracket below ground':'';
  if(f.hits.length)warning='';
  $('#warning').hidden=!warning;$('#warning').textContent=warning;
  const values=f.manual?[['Joint test','In air'],['Bracket clearance',clear.toFixed(2)+' mm']]:metrics(f,clear,original);
  values.push(['Colliding pairs',original?f.hits.length:'CAD required']);
  $('#metrics').innerHTML=values.map(([k,v])=>'<div class="metric"><span>'+k+'</span><b>'+v+'</b></div>').join('');
  $('#save').disabled=!!f.manual;
  scrub.setAttribute('aria-valuenow',Math.round(phase*100));
  f.legs.forEach((l,i)=>{
    const collision=f.hits.some(h=>h.a.leg===l||h.b.leg===l);
    const j=jointRows[i];j.classList.toggle('selected',selected===i);j.classList.toggle('bad',!l.ok||collision);
    const a=[...l.angles.map(v=>v.toFixed(1)+'°'),(Math.abs(l.tip[2])<1e-6?0:l.tip[2]).toFixed(1)+' mm',collision?'Collision':!l.ok?'Limit':l.stance?'Stance':'Swing'];
    a.forEach((v,k)=>j.children[k+1].textContent=v)
  })
}
$('#save').onclick=()=>{
  const lines=['gait,phase,time_s,leg,scheduled_contact,reachable,coxa_deg,femur_deg,knee_from_flat_deg,tip_x_mm,tip_y_mm,tip_z_mm,reach_reserve_mm,static_margin_mm,cad_bracket_clearance_mm,collision_pairs,'+Object.keys(s).slice(1).join(',')];
  for(let t=0;t<120;t++){
    const f=frame(s,t/120);
    const clearance=HexCAD.available&&HexCAD.matches(s)?HexCAD.clearance(f):null;
    const hits=clearance===null?null:HexCollision.pairs(HexCAD.transforms(s,f));
    for(const l of f.legs){
      const pairs=hits===null?'unchecked':hits.filter(h=>h.a.leg===l||h.b.leg===l)
        .map(h=>HexCollision.id(h.a)+'/'+HexCollision.id(h.b)).join('|')||'none';
      lines.push([s.gait,t/120,t/120/s.hz,names[l.i],l.stance,l.ok,...l.angles,...l.tip,l.slack,f.margin,clearance,pairs,...Object.values(s).slice(1)].map(x=>typeof x==='number'?+x.toFixed(5):x).join(','))
    }
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));a.download='hexxer-'+s.gait.toLowerCase()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
new ResizeObserver(change).observe($('#scene'));
function tick(now){
  const dt=last?Math.min(.1,(now-last)*.001):0;last=now;
  const refresh=dirty;
  if(playing&&s.gait!=='Stand'&&!$('#guide').open)advance(dt*s.hz*+$('#speed').value);
  if(dirty){
    const f=inspector.update(frame(s,phase),phase,playing,selected);view.draw(s,f,travel,selected);
    $('#cursor').style.left=phase*100+'%';
    if(!$('#analysis').hidden){analyze();$('#marker').style.left=phase*100+'%'}
    f.legs.forEach((l,i)=>{rows[i].classList.toggle('contact',l.stance);rows[i].classList.toggle('selected',selected===i)});
    if(refresh||now-lastRead>60){readout(f);lastRead=now}dirty=false;
  }
  requestAnimationFrame(tick)
}
setGait(walking);setView('Orbit');tab('timeline');requestAnimationFrame(tick);
})();
