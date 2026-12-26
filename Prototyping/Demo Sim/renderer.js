/* Small local orthographic mesh renderer. All coordinates are in millimetres. */
function createView(root){
  const {add,sub,dot,mul,cross,unit,polar,clamp,rad,rot,move,angle,patterns,target}=Hex;
  const {cos,sin,PI,hypot}=Math, tau=2*PI;
  const ground=root.querySelector('#ground'),canvas=root.querySelector('#model'),front=root.querySelector('#overlay');
  const floor=ground.getContext('2d'),ink=front.getContext('2d');
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true});
  const fallback=gl?null:canvas.getContext('2d');
  const camera={yaw:16,pitch:34,zoom:1,x:0,y:0}, layers={grid:true,labels:true,support:true,trails:false,skeleton:false};
  let width,height,dpr,scale,eye,right,up,centerX,centerY,labels=[],verts=new Float32Array(1200000),ptr=0;
  const C={silver:[.77,.79,.83],white:[.91,.92,.96],edge:[.51,.55,.62],metal:[.36,.39,.46],black:[.115,.13,.17],servo:[.175,.19,.23],dark:[.07,.075,.11],purple:[.43,.32,.95],violet:[.3,.21,.7],red:[.95,.23,.15]};
  const hasCAD=!!gl&&HexCAD.available;
  layers.cad=hasCAD;
  let program,buffer,loc={},attrib=[],buffers={};
  function bindAttributes(buf){
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    attrib.forEach((id,i)=>gl.vertexAttribPointer(id,3,gl.FLOAT,false,36,12*i));
  }
  function setup(){
    program=gl.createProgram();
    function shader(type,source){
      const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);
    }
    shader(gl.VERTEX_SHADER,`attribute vec3 p,c,n;uniform vec3 side,up,eye,origin;uniform vec4 view;
      uniform mat3 basis;uniform vec4 tint;
      varying vec3 color;
      void main(){
        vec3 point=basis*p+origin;
        vec3 normal=normalize(basis*n);
        gl_Position=vec4(dot(side,point)*view.x+view.z,dot(up,point)*view.y+view.w,-dot(eye,point)*0.001,1.);
        vec3 light=normalize(vec3(-0.42,-0.36,0.85));
        float d=dot(normal,light);
        float spec=pow(max(0.,dot(normal,normalize(light+eye))),24.);
        float rim=pow(max(0.,1.-abs(dot(normal,eye))),3.);
        color=mix(c,tint.rgb,tint.a)*(.61+.16*normal.z+.26*max(0.,d)+.08*max(0.,dot(normal,eye)))+vec3(.15*spec+.055*rim);
      }`);
    shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 color;void main(){gl_FragColor=vec4(color,1.);}`);
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    attrib=['p','c','n'].map(k=>gl.getAttribLocation(program,k));
    attrib.forEach(id=>gl.enableVertexAttribArray(id));
    for(const k of ['side','up','eye','view','origin','basis','tint'])loc[k]=gl.getUniformLocation(program,k);
    if(hasCAD)for(const [key,shells] of Object.entries(HexCAD.meshes())){
      const {vertices,indices}=HexCAD.pack(shells);
      const v=gl.createBuffer(),i=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      buffers[key]={v,i,count:indices.length};
    }
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  }
  if(gl)setup();
  function vertex(a,col,n){
    for(let j=0;j<3;j++)verts[ptr++]=a[j];
    for(let j=0;j<3;j++)verts[ptr++]=col[j];
    for(let j=0;j<3;j++)verts[ptr++]=n[j];
  }
  const faces=[];
  function face(arr,c,n){
    if(dot(n,eye)<-0.00001)return;
    if(!gl){
      const g=.68+.2*n[2]+.22*Math.max(0,dot(n,[-.42,-.36,.85]));
      faces.push({xy:arr.map(proj),z:arr.reduce((a,p)=>a+dot(p,eye),0)/arr.length,c:'rgb('+c.map(x=>Math.round(x*g*255)).join(',')+')'});return;
    }
    if(ptr+arr.length*27>verts.length){const v=new Float32Array(verts.length*2);v.set(verts);verts=v}
    for(let i=2;i<arr.length;i++){vertex(arr[0],c,n);vertex(arr[i-1],c,n);vertex(arr[i],c,n)}
  }
  function submit(parts,selected,conflicts){
    if(!gl){
      fallback.clearRect(0,0,width,height);fallback.lineWidth=.6;
      faces.sort((a,b)=>a.z-b.z);
      for(const f of faces)poly(fallback,f.xy,f.c,f.c);
      faces.length=0;return;
    }
    gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(loc.side,right);gl.uniform3fv(loc.up,up);gl.uniform3fv(loc.eye,eye);
    gl.uniform4f(loc.view,2*scale/width,2*scale/height,centerX*2/width-1,1-centerY*2/height);
    if(parts){
      gl.enable(gl.CULL_FACE);
      for(const {name,o,b,leg} of parts){
        const part=buffers[name];
        bindAttributes(part.v);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,part.i);
        gl.uniformMatrix3fv(loc.basis,false,b.flat());gl.uniform3fv(loc.origin,o);
        if(conflicts.has(HexCollision.id({name,leg})))gl.uniform4f(loc.tint,1,.12,.06,.82);
        else if(leg&&!leg.ok)gl.uniform4f(loc.tint,...C.red,.62);
        else gl.uniform4f(loc.tint,...C.purple,leg&&leg.i===selected?.30:0);
        gl.drawElements(gl.TRIANGLES,part.count,gl.UNSIGNED_SHORT,0);
      }
      gl.disable(gl.CULL_FACE);return;
    }
    bindAttributes(buffer);
    gl.uniformMatrix3fv(loc.basis,false,[1,0,0,0,1,0,0,0,1]);
    gl.uniform3f(loc.origin,0,0,0);gl.uniform4f(loc.tint,0,0,0,0);
    gl.bufferData(gl.ARRAY_BUFFER,verts.subarray(0,ptr),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,ptr/9);
    ptr=0;
  }
  const at=(o,x,y,z,u,v,w)=>[o[0]+x[0]*u+y[0]*v+z[0]*w,o[1]+x[1]*u+y[1]*v+z[1]*w,o[2]+x[2]*u+y[2]*v+z[2]*w];
  // Extruded CCW profiles in a local coordinate system.
  function prism(o,x,y,z,points,h,color,side=color,fan=false){
    const a=[],b=[];for(const [u,v] of points){a.push(at(o,x,y,z,u,v,-h/2));b.push(at(o,x,y,z,u,v,h/2))}
    if(!fan){face(b,color,z);face(a,side,mul(z,-1))}
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length,n=unit(cross(sub(a[k],a[j]),z));
      if(fan){face([add(o,mul(z,h/2)),b[j],b[k]],color,z);face([sub(o,mul(z,h/2)),a[j],a[k]],side,mul(z,-1))}
      face([a[j],a[k],b[k],b[j]],side,n);
    }
  }
  const circles={};
  function cyl(o,x,y,z,r,h,c,d=c,N=12){
    const key=r+','+N;
    const pts=circles[key]||(circles[key]=Array.from({length:N},(_,i)=>[r*cos(i*tau/N),r*sin(i*tau/N)]));
    prism(o,x,y,z,pts,h,c,d);
  }
  function box(o,x,y,z,len,w,h,c,d=c,b=1.3){
    const l=len/2,v=w/2;b=Math.min(b,v*.8,l*.8);
    prism(o,x,y,z,[[-l+b,-v],[l-b,-v],[l,-v+b],[l,v-b],[l-b,v],[-l+b,v],[-l,v-b],[-l,-v+b]],h,c,d)
  }
  function hub(o,x,y,z,col,small=false){
    const q=(u,v,w)=>at(o,x,y,z,u,v,w);
    cyl(o,x,y,z,12,2,C.dark,C.metal,20);
    cyl(q(0,0,1.5),x,y,z,10.5,1.7,C.edge,C.silver,20);
    cyl(q(0,0,2.6),x,y,z,8.8,.8,C.black,C.black,20);
    cyl(q(0,0,3.2),x,y,z,5.4,.65,col,col,16);
    cyl(q(0,0,3.8),x,y,z,2.6,.8,C.silver,C.edge,8);
    cyl(q(0,0,4.3),x,y,z,1.2,.4,C.dark,C.dark,6);
    if(!small)for(let j=0;j<4;j++)cyl(q(7.05*sin(j*PI/2),7.05*cos(j*PI/2),3.25),x,y,z,1,.7,C.silver,C.silver,6);
  }
  function robot(s,f,selected){
    let [X,Y,Z]=f.b,base=[0,0,s.height],top=add(base,mul(Z,s.hipDepth));
    // Six rounded mounting lobes with scooped sides, matching the star plate.
    const pts=[];
    for(let i=0;i<6;i++)for(const [deg,r] of [[-30,.70],[-23,.72],[-17,.76],[-12,.85],[-9,1.04],[-6,1.09],[6,1.09],[9,1.04],[12,.85],[17,.76],[23,.72]]){
      const a=(i*60+deg)*rad;pts.push([s.body*r*cos(a),s.body*r*sin(a)]);
    }
    prism(sub(top,mul(Z,s.plate/2)),X,Y,Z,pts,s.plate,C.white,C.edge,true);
    prism(sub(top,mul(Z,s.plate+.9)),X,Y,Z,pts,1.7,C.black,C.metal,true);
    const atTop=(u,v,w)=>at(top,X,Y,Z,u,v,w);
    // Direction marker and inset center emblem.
    cyl(atTop(0,0,.55),X,Y,Z,32,1,C.edge,C.edge,6);
    cyl(atTop(0,0,1.35),X,Y,Z,30.8,1,C.black,C.black,6);
    cyl(atTop(0,0,2),X,Y,Z,25,.8,C.purple,C.violet,6);
    for(let k of [-1,1])box(atTop(k*9,0,2.7),X,Y,Z,5.2,24,1,C.white);
    box(atTop(0,0,2.7),X,Y,Z,17,5,1,C.white);
    prism(atTop(0,53,1),X,Y,Z,[[-10,-6],[0,8],[10,-6],[0,-1]].reverse(),1,C.purple);
    for(let l of f.legs){
      const {hip,F,K,tip,up:z,out:x,i}=l,y=cross(z,x),e=rot(f.b,polar(angle(i))),v=cross(z,e);
      const col=!l.ok?C.red:selected===i?C.violet:C.purple;
      const h=(a,b,c)=>at(hip,x,y,z,a,b,c),p=(a,b,c)=>at(hip,e,v,z,a,b,c);
      for(let k of [-1,1]){
        cyl(p(-43,14*k,s.hipDepth+.4),e,v,z,2.9,1,C.metal,C.edge,8);
        cyl(p(-43,14*k,s.hipDepth+1),e,v,z,1.5,.5,C.dark,C.black,6);
      }
      // Vertical yaw servo, mounting tabs and C-shaped coxa yoke.
      box(p(-10,0,0),e,v,z,41,21,37,C.servo,C.black);
      box(p(-10,0,15),e,v,z,41.6,21.6,4,C.black,C.dark);
      box(p(-10,0,18),e,v,z,39,20,2.5,C.servo);
      box(p(-10,0,8),e,v,z,52,21,3,C.black);
      cyl(h(0,0,21),x,y,z,10,5,C.black,C.metal);
      for(const a of [24,-19.1])box(h(7,0,a),x,y,z,40,25,4,C.white,C.edge,4);
      box(h(25,0,2.5),x,y,z,5,25,45,C.silver,C.edge);
      hub(h(0,0,26),x,y,z,col);
      for(const k of [-1,1]){
        box(h((s.coxa+22)/2,k*13,0),x,y,z,s.coxa-10,4.5,25,C.white,C.silver,2);
        cyl(h(s.coxa,k*13,0),x,mul(z,-1),y,13,4.5,C.white,C.silver,20);
      }
      // Two opposed pitch servo cases between the parallel pitch axes.
      const u=unit(sub(K,F)),w=cross(u,y),q=(a,b,c)=>at(F,u,y,w,a,b,c);
      box(q(s.femur/2,0,0),u,y,w,s.femur-5,18,18,C.metal,C.edge);
      for(const k of [1,-1]){
        const from=k===1?0:s.femur,len=s.femur/2+8;
        const a=from+k*(len/2-10);
        box(q(a,0,0),u,y,w,len,21,21,C.servo,C.black,1.5);
        box(q(a,0,10.7),u,y,w,len-3,20.8,1.3,C.dark);
        box(q(a,0,11.6),u,y,w,len-6,17,1,C.servo,C.black);
        box(q(a,-k*10.8,0),u,y,w,len-5,1.3,17,C.servo,C.dark);
        box(q(a-k*8,0,12.2),u,y,w,3.2,16,.7,col);
        for(let j of [-1,1])box(q(s.femur/2,j*11,0),u,y,w,9,3,23,C.white,C.edge);
      }
      // The curved tibia is drawn about its effective knee-to-tip chord.
      const chord=unit(sub(tip,K)),off=s.offset*rad;
      const a=add(mul(chord,cos(off)),mul(cross(chord,y),sin(off))),normal=cross(a,y),sh=s.tibia;
      const loc=(t,j,k)=>at(K,a,y,normal,t,j,k);
      for(let k of [-1,1]){
        box(loc(9,k*13,0),a,y,normal,36,4,25,C.white,C.silver,3);
        cyl(loc(0,k*13,0),a,mul(normal,-1),y,13,4,C.white,C.silver,18);
        const axis=mul(y,k);
        if(dot(axis,eye)>-.15){
          hub(add(F,mul(axis,15)),x,mul(z,-k),axis,col);
          hub(add(K,mul(axis,15)),a,mul(normal,-k),axis,col);
        }
      }
      box(loc(24,0,0),a,y,normal,7,30,25,C.white,C.edge,2);
      // Tapered cross sections, approximating the 140/150 mm edge radii.
      function section(t){
        const d=26+(sh*cos(off)-26)*t,th=12.5*(1-t)+.7*t,b=14*(1-t)+3*t*t;
        const curve=(sh-26)**2/290*t*(1-t),mid=curve-sh*sin(off)*t;
        return [[-b+2,-th],[b-2,-th],[b,-th*.7],[b,th*.7],[b-2,th],[-b+2,th],[-b,th*.7],[-b,-th*.7]].map(([j,k])=>loc(d,j,k+mid));
      }
      let prev=section(0);
      for(let j=1;j<=9;j++){
        const curr=section(j/9);
        for(let k=0;k<8;k++){
          const h=(k+1)%8,quad=[prev[k],prev[h],curr[h],curr[k]];
          const n=unit(cross(sub(prev[h],prev[k]),sub(curr[k],prev[k])));
          face(quad,j===9?C.black:k===4?C.white:k%2===0?C.silver:C.edge,n);
        }
        prev=curr;
      }
      face(prev,C.black,a);
    }
  }
  function proj(p){return [centerX+scale*dot(p,right),centerY-scale*dot(p,up)]}
  function poly(c,a,fill,stroke,close=true){
    if(!a.length)return;
    c.beginPath();c.moveTo(...a[0]);for(let i=1;i<a.length;i++)c.lineTo(...a[i]);
    if(close)c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.stroke()}
  }
  function ellipse(c,p,r,col,stroke,line=1){
    c.beginPath();c.ellipse(...proj(p),r*scale,Math.max(1.5,r*scale*eye[2]),0,0,tau);
    if(col){c.fillStyle=col;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke()}
  }
  function shadow(p,r,alpha){
    const [x,y]=proj([p[0],p[1],0]),w=r*scale;
    floor.save();floor.translate(x,y);floor.scale(1,Math.max(.08,eye[2]));
    const grad=floor.createRadialGradient(0,0,0,0,0,w);grad.addColorStop(0,'rgba(24,28,45,'+alpha+')');grad.addColorStop(1,'rgba(24,28,45,0)');
    floor.fillStyle=grad;floor.fillRect(-w,-w,w*2,w*2);floor.restore()
  }
  function background(s,f,travel){
    floor.clearRect(0,0,width,height);
    const plane=p=>[p[0],p[1],0];
    if(layers.grid){
      const {x,y,a}=travel,cs=cos(a),sn=sin(a),size=50;
      const pitch=Math.max(.02,eye[2]),extent=Math.min(4400,Math.max(width,height)/scale/pitch);
      const w=(u,v)=>proj([(u-x)*cs+(v-y)*sn,-(u-x)*sn+(v-y)*cs,0]);
      for(let j=0;j<2;j++){
        const u=j?y:x,v=j?x:y;
        for(let i=Math.floor((u-extent)/size);i<=(u+extent)/size;i++){
          const g=i*size;floor.lineWidth=i%5===0?1.15:.8;
          poly(floor,j?[w(v-extent,g),w(v+extent,g)]:[w(g,v-extent),w(g,v+extent)],null,i%5===0?'#a2acc143':'#a8b2c83d',false)
        }
      }
      floor.globalCompositeOperation='destination-in';
      const gradient=floor.createRadialGradient(width/2,height*.54,0,width/2,height*.54,hypot(width,height)*.55);
      gradient.addColorStop(0,'#000');gradient.addColorStop(.63,'#000c');gradient.addColorStop(1,'#0001');
      floor.fillStyle=gradient;floor.fillRect(0,0,width,height);floor.globalCompositeOperation='source-over';
    }
    shadow([0,0,0],s.body*1.85,.19);
    for(const l of f.legs){
      shadow(l.F,75,.08);shadow(l.K,58,.085);shadow(l.tip,30,.22/(1+Math.abs(l.tip[2])/10));
    }
    if(layers.support&&f.hull.length>=3){
      floor.lineWidth=1.55;floor.setLineDash([6,4]);poly(floor,f.hull.map(proj),'#8063ef19','#7862eaca');floor.setLineDash([]);
    }
    for(const l of f.legs){
      if(layers.trails&&!f.manual){
        const trace=[];for(let j=0;j<=64;j++)trace.push(proj(target(s,l.i,j/64).foot));
        floor.lineWidth=2;poly(floor,trace,null,'#785ae9ba');
      }
      if(f.manual)continue;
      const sw=l.stance?'#7054e5':'#ea9442',c=l.ok?sw:'#e34e3d';
      ellipse(floor,plane(l.foot),13,c+'1c',c,1.6);
      ellipse(floor,plane(l.foot),4,c);
      if(!l.stance){floor.setLineDash([2,2]);poly(floor,[proj(plane(l.foot)),proj(l.foot)],null,c,false);floor.setLineDash([])}
    }
  }
  function annotations(f,selected){
    ink.clearRect(0,0,width,height);labels=[];
    for(const l of f.legs){
      if(layers.skeleton||selected===l.i){
        const points=[l.hip,l.F,l.K,l.tip].map(proj);
        ink.lineWidth=2;poly(ink,points,null,'#9e81ff',false);
        for(const p of points){ink.beginPath();ink.arc(...p,4,0,tau);ink.fillStyle='white';ink.fill();ink.strokeStyle='#6246e4';ink.stroke()}
      }
      if(!l.ok){ink.lineWidth=2;poly(ink,[proj(l.foot),proj(l.tip)],null,'#ef4838',false)}
      if(layers.labels||selected===l.i){
        const [px,py]=proj(l.tip),v=polar(angle(l.i)),dx=dot(v,right),dy=-dot(v,up);
        const [kx,ky]=proj(l.K);
        let x=px+dx*36,y=py+dy*35+Math.sign(dy)*9;
        if(dy<-.09&&eye[2]<.93){x=kx+dx*41;y=ky-13-13*scale}
        if(eye[2]<.1){x=px+dx*12;y=py+24}
        if(Math.abs(x-width/2)<166 && y>height-88){
          x=px+(dx<0?-1:1)*36;y=py+2;
        }
        if(x>width-76&&y>height-178&&width<=560){x=px-32;y=py+23}
        for(let j=0;j<6 && labels.some(([u,w])=>Math.abs(u-x)<42&&Math.abs(w-y)<24);j++)y+=25;
        const c=(!l.ok||f.hits.some(h=>h.a.leg===l||h.b.leg===l)?'#da4938':l.stance?'#7055de':'#db7928');
        labels.push([x,y,l.i,px,py]);
        ink.beginPath();ink.roundRect(x-19,y-11,38,22,7);
        ink.fillStyle=selected===l.i?'#6448df':'#ffffffef';ink.fill();
        ink.lineWidth=1;ink.strokeStyle=selected===l.i?'#6448df':'#d5d8e2';ink.stroke();
        ink.beginPath();ink.arc(x-10,y,3,0,tau);ink.fillStyle=selected===l.i?'white':c;ink.fill();
        ink.font='600 11px "Segoe UI", sans-serif';ink.textBaseline='middle';ink.textAlign='center';
        ink.fillStyle=selected===l.i?'white':'#343743';ink.fillText(Hex.names[l.i],x+4,y+.3);
      }
    }
    for(const {point} of f.hits){
      const pos=proj(point);
      ink.beginPath();ink.arc(...pos,8,0,tau);ink.lineWidth=5;ink.strokeStyle='white';ink.stroke();
      ink.lineWidth=2.5;ink.strokeStyle='#df2f25';ink.stroke();
      ink.beginPath();ink.arc(...pos,3,0,tau);ink.fillStyle='#df2f25';ink.fill();
    }
    if(width>=530){
      const o=[55,height-51];ink.lineWidth=1.75;
      [[0,'X','#d75e68'],[1,'Y','#229c81'],[2,'Z','#5086db']].forEach(([j,name,c])=>{
        if(hypot(right[j],up[j])<.08)return;
        const point=k=>[o[0]+right[j]*k,o[1]-up[j]*k];
        poly(ink,[o,point(24)],null,c,false);
        ink.fillStyle=c;ink.font='600 11px Segoe UI, sans-serif';ink.textAlign='center';ink.textBaseline='middle';ink.fillText(name,...point(34));
      });
    }
  }
  function draw(s,f,travel,selected){
    width=root.clientWidth;height=root.clientHeight;if(!width||!height)return;
    dpr=Math.min(2,window.devicePixelRatio||1);
    for(const [el,ctx] of [[ground,floor],[canvas,fallback],[front,ink]]){
      if(el.width!==Math.round(width*dpr)||el.height!==Math.round(height*dpr)){
        el.width=Math.round(width*dpr);el.height=Math.round(height*dpr);if(ctx)ctx.setTransform(dpr,0,0,dpr,0,0);
      }
    }
    const a=camera.yaw*rad,p=camera.pitch*rad;
    right=[cos(a),sin(a),0];eye=[sin(a)*cos(p),-cos(a)*cos(p),sin(p)];up=cross(eye,right);
    const fitR=Math.max(245,s.radius+s.stroke*.44,s.body+s.coxa+s.femur);
    const spanY=fitR*2*sin(p)+(s.height+38)*cos(p);
    scale=camera.zoom*Math.max(.18,Math.min((width-105)/(fitR*2),(height-(p>1.1?166:143))/spanY));
    centerX=width*.5+camera.x;centerY=height*.49+camera.y+scale*(s.height*.54)*cos(p);
    const parts=layers.cad&&hasCAD&&HexCAD.matches(s)?HexCAD.transforms(s,f):null;
    background(s,f,travel);
    if(!parts)robot(s,f,selected);
    submit(parts,selected,f.conflicts);annotations(f,selected);
  }
  function hit(x,y){return labels.find(([a,b,i,c,d])=>Math.abs(a-x)<22&&Math.abs(b-y)<14||hypot(c-x,d-y)<14)?.[2]}
  return {camera,layers,draw,hit,hasCAD};
}
