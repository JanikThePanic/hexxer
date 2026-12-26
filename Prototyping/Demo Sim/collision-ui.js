/* Collision inspector. Scans run in short batches, without a server or worker. */
function createCollisionUI({s,change,pause,choose,inspect}){
  const $=q=>document.querySelector(q),D=HexCollision,H=Hex;
  const gaitNames=Object.keys(H.patterns).filter(x=>x!=='Stand'),samples=120;
  const axes=['Coxa','Femur','Knee'];
  const describe=h=>D.label(h.a)+' × '+D.label(h.b);
  const fmt=a=>a.toFixed(1)+'°';
  const ui=$('#collisions'),legPick=$('#legPick'),note=$('#checkNote');
  let limits=false,leg=0,preview=null,source='',scanKey='',generation=0,results=[],poseKey='',lastMessage='';
  let currentHit=0,lastPairs='',previousContacts=[];
  for(const i of H.order)legPick.add(new Option(H.names[i],i+''));
  const rows=gaitNames.map(name=>{
    const row=document.createElement('div');
    row.className='scanLine';
    row.innerHTML='<button class="gaitName">'+name+'</button><button class="phaseStrip" aria-label="Inspect '+name+' phase"></button><button class="summary"></button>';
    const [title,strip,summary]=row.children;
    const jump=j=>inspect(name,j/samples);
    title.onclick=summary.onclick=()=>{
      let j=results[name].findIndex(v=>v.hit);
      if(j<0)j=results[name].findIndex(v=>v.unreachable);
      jump(Math.max(j,0));
    };
    function index(e){
      const box=strip.getBoundingClientRect();
      return H.clamp(Math.floor((e.clientX-box.left)*samples/box.width),0,samples-1);
    }
    strip.onclick=e=>e.detail?jump(index(e)):summary.click();
    strip.onpointermove=e=>{
      const j=index(e),v=results[name]?.[j];
      strip.title=name+' · '+(100*j/samples).toFixed(1)+'% · '+(v?.hit|| (v?.unreachable?'Unreachable':'No crossing found'));
    };
    $('#scanRows').append(row);
    return {name,row,strip,summary,title};
  });
  function cancelScan(){
    generation++;
    scanKey='';
  }
  function message(text){
    if(text!==lastMessage){note.textContent=text;note.title=text;lastMessage=text}
  }
  function scan(){
    // Gait choice and playback rate do not change the comparison geometry.
    const key=JSON.stringify({...s,gait:null,hz:null});
    if(scanKey===key)return;
    scanKey=key;const job=++generation;
    results={};let k=0,j=0;
    for(const r of rows){
      results[r.name]=[];r.strip.replaceChildren();r.summary.textContent='Scanning…';
      r.summary.classList.remove('bad');r.summary.disabled=r.title.disabled=r.strip.disabled=true;
    }
    const settings={...s};
    function batch(){
      if(job!==generation)return;
      const end=performance.now()+9;
      do {
        const r=rows[k],data=results[r.name];
        settings.gait=r.name;
        const f=H.frame(settings,j/samples);
        const hit=D.pairs(HexCAD.transforms(settings,f),null,true)[0];
        data.push({hit:hit?describe(hit):'',unreachable:f.slack<0});
        if(++j===samples){
          const count=data.filter(v=>v.hit).length,invalid=data.filter(v=>v.unreachable).length;
          r.summary.classList.toggle('bad',count>0);
          r.summary.textContent=count?count+' / '+samples+' hit':invalid?invalid+' outside':'No hits';
          r.summary.title=count?'Go to the first collision':invalid?'Go to the first unreachable target':'Go to the start of this gait';
          for(let n=0;n<samples;n++){
            const v=data[n];if(!v.hit&&!v.unreachable)continue;
            const bar=document.createElement('i');
            bar.className=v.hit?'overlap':'outside';
            if(v.hit&&v.unreachable)bar.classList.add('both');
            bar.style.left=(100*n/samples)+'%';bar.style.width=(100/samples)+'%';
            r.strip.append(bar);
          }
          r.summary.disabled=r.title.disabled=r.strip.disabled=false;
          k++;j=0;
        }
      }while(k<rows.length&&performance.now()<end);
      if(k<rows.length)setTimeout(batch,0);
      else change();
    }
    setTimeout(batch,80);
  }
  function exit(){preview=null;poseKey='';change()}
  function mode(on){
    limits=on;exit();
    $('#compare').setAttribute('aria-pressed',!on);$('#sweep').setAttribute('aria-pressed',on);
    $('#scanRows').hidden=$('#scanKey').hidden=$('#stopOption').hidden=on;
    $('#limitRows').hidden=$('#sweepTools').hidden=!on;
    if(on){pause();cancelScan()}
  }
  $('#compare').onclick=()=>mode(false);
  $('#sweep').onclick=()=>mode(true);
  $('#restoreCheck').onclick=()=>$('#cadDimensions').click();
  $('#backPose').onclick=exit;
  legPick.onchange=()=>{leg=+legPick.value;choose(leg);exit()};
  $('#impact').onclick=()=>{pause();currentHit++;change()};
  function limitControls(f,key){
    if(poseKey===key)return;
    poseKey=key;
    const panel=$('#limitRows');panel.replaceChildren();
    const base=f.legs[leg].angles;
    const travel=Array.from({length:samples},(_,j)=>H.solve(s,leg,j/samples).angles);
    axes.forEach((label,j)=>{
      const row=document.createElement('div');row.className='limitLine';
      row.innerHTML='<span>'+label+'</span><button></button><input type="range" aria-label="'+label+' test angle" step="0.1"><button></button><output></output><span class="travel"></span>';
      const [,min,input,max,output,range]=row.children;
      const values=travel.map(v=>v[j]);
      range.textContent=s.gait==='Stand'?'Stand '+fmt(base[j]):fmt(Math.min(...values))+' to '+fmt(Math.max(...values));
      range.title=H.names[leg]+' · '+s.gait+' cycle range';
      const lo=D.sweep(s,f,leg,j,-1),hi=D.sweep(s,f,leg,j,1);
      input.min=Math.floor(Math.min(-180,base[j],lo.angle??0));
      input.max=Math.ceil(Math.max(180,base[j],hi.angle??0));
      const mark=a=>100*(a-input.min)/(input.max-input.min)+'%';
      row.style.setProperty('--lo',mark(lo.angle??+input.min));
      row.style.setProperty('--hi',mark(hi.angle??+input.max));
      row.style.setProperty('--start',mark(Math.min(...values)));
      row.style.setProperty('--end',mark(Math.max(...values)));
      function test(value){
        preview={j,value};change();
      }
      input.oninput=()=>test(+input.value);
      for(const [btn,result] of [[min,lo],[max,hi]]){
        btn.disabled=result.angle===null||!!result.blocked;
        btn.textContent=result.blocked?'At hit':result.angle===null?'None':fmt(result.angle);
        btn.title=result.hit?describe(result.hit):'No intersection detected through a full rotation';
        btn.onclick=()=>test(result.angle);
      }
      row.update=()=>{
        const value=preview?.j===j?preview.value:base[j];
        input.value=value;output.textContent=fmt(value);
        row.classList.toggle('testing',preview?.j===j);
        min.classList.toggle('testing',preview?.j===j&&value===lo.angle);
        max.classList.toggle('testing',preview?.j===j&&value===hi.angle);
      };
      panel.append(row);
    });
  }
  function update(f,phase,playing,selected){
    const valid=HexCAD.available&&HexCAD.matches(s);
    const key=JSON.stringify(s)+'/'+phase;
    if(source!==key){source=key;preview=null}
    if(!valid||ui.hidden){
      if(scanKey)cancelScan();
      if(limits)mode(false);
    }
    if(!ui.hidden){
      $('#noCheck').hidden=valid;$('#checks').hidden=!valid;
      if(valid){
        if(limits&&playing&&s.gait!=='Stand')mode(false);
        if(limits){
          if(selected!==null&&selected!==leg){leg=selected;exit()}
          legPick.value=leg;
          limitControls(f,key+'/'+leg);
          for(const r of $('#limitRows').children)r.update();
          $('#backPose').disabled=!preview;
          if(preview){
            const a=f.legs[leg].angles.slice();a[preview.j]=preview.value;
            f=D.pose(s,f,leg,a);
            f.hull=[];f.margin=null;f.manual=true;f.speed=0;
          }
        }else{
          scan();
          for(const r of rows){
            r.row.classList.toggle('current',s.gait===r.name);
            r.strip.style.setProperty('--pos',(phase*100)+'%');
          }
        }
      }
    }
    const hits=valid?D.pairs(HexCAD.transforms(s,f)):[];
    const desc=hits.map(describe);
    if(playing&&s.gait!=='Stand'&&$('#stopOnHit').checked&&desc.some(x=>!previousContacts.includes(x)))pause();
    previousContacts=desc;
    f.hits=hits;f.conflicts=new Set();
    for(const h of hits){f.conflicts.add(D.id(h.a));f.conflicts.add(D.id(h.b))}
    const badge=$('#hitCount'),impact=$('#impact');
    const pairs=desc.join(' | ');if(lastPairs!==pairs){lastPairs=pairs;currentHit=0}
    const current=hits.length?desc[currentHit%hits.length]:'';
    badge.hidden=impact.hidden=!hits.length;badge.textContent=hits.length;
    if(hits.length){
      impact.textContent=current+(hits.length>1?' · '+(currentHit%hits.length+1)+'/'+hits.length:'');
      impact.title=(hits.length>1?'Pause and cycle through contacts. ':'Pause here. ')+pairs;
    }
    if(!ui.hidden&&valid){
      message(limits?((current?current+' · ':'')+'CAD contact bounds in air · No servo stops · '+s.gait+' range at right')
        :(current||'120 samples per gait. Click a result for the first hit or a strip to inspect a phase.'));
    }
    return f;
  }
  return {update,reset:()=>{leg=0;mode(false);cancelScan();$('#stopOnHit').checked=false;previousContacts=[]}};
}

