/* Offline display meshes. Assemble in the same body/leg frames used by IK. */
const HexCAD = (() => {
  const H=typeof module==='undefined'?Hex:require('./kinematics.js');
  const data=typeof module==='undefined'?
    (typeof HexMeshes==='undefined'?null:HexMeshes):require('./cad-meshes.js');
  const {add,sub,mul,cross,unit,dot,rot,polar,angle,rad}=H;
  const colors={alloy:[.82,.845,.89],case:[.155,.17,.215],steel:[.56,.59,.64],horn:[.27,.29,.34]};
  const fields=['body','coxa','femur','tibia','offset','hipDepth','plate'];
  function matches(s){
    return fields.every(k=>Math.abs(s[k]-H.defaults[k])<(k==='offset'?.005:.00001));
  }
  function decode([material,n,base64]){
    const str=atob(base64),v=new DataView(new ArrayBuffer(str.length));
    for(let i=0;i<str.length;i++)v.setUint8(i,str.charCodeAt(i));
    const points=[],indices=[];
    for(let p=0;p<n*6;p+=6)points.push([0,2,4].map(j=>v.getInt16(p+j,true)/200));
    for(let p=n*6;p<str.length;p+=2)indices.push(v.getUint16(p,true));
    return {points,indices,material};
  }
  let cached;
  function meshes(){
    if(!cached)cached=Object.fromEntries(Object.entries(data.parts).map(([name,parts])=>[name,parts.map(decode)]));
    return cached;
  }
  function transforms(s,f){
    const z=f.b[2],plate=add([0,0,s.height],mul(z,s.hipDepth));
    const result=[{name:'plate',o:plate,b:f.b}];
    for(const leg of f.legs){
      const {hip,F,K,out,tip,i}=leg,baseX=rot(f.b,polar(angle(i))),y=cross(z,out);
      const u=unit(sub(K,F)),d=unit(sub(tip,K)),a=s.offset*rad;
      const shinX=add(mul(d,Math.cos(a)),mul(cross(d,y),Math.sin(a)));
      result.push(
        {name:'motor',o:hip,b:[baseX,cross(z,baseX),z],leg},
        {name:'yoke',o:hip,b:[out,y,z],leg},
        {name:'beam',o:F,b:[u,y,cross(u,y)],leg},
        {name:'shin',o:K,b:[shinX,y,cross(shinX,y)],leg});
    }
    return result;
  }
  // Minimum height is attained at a vertex, even for a tilted plate and yawed leg.
  function clearance(f){
    const points=meshes().yoke[0].points;
    let min=Infinity;
    for(const l of f.legs){
      const x=l.out[2],y=cross(l.up,l.out)[2],z=l.up[2];
      for(const p of points)min=Math.min(min,l.hip[2]+x*p[0]+y*p[1]+z*p[2]);
    }
    return min;
  }
  // Share vertices across smooth faces, but retain hard edges at housing seams.
  function pack(shells){
    const attributes=[],elements=[];
    for(const {points,indices,material} of shells){
      const groups=points.map(()=>[]);
      for(let j=0;j<indices.length;j+=3){
        const ids=indices.slice(j,j+3),[a,b,c]=ids.map(i=>points[i]);
        const normal=unit(cross(sub(b,a),sub(c,a)));
        if(dot(normal,normal)<.5)continue;
        for(const id of ids){
          let g=groups[id].find(v=>dot(v.normal,normal)>.85);
          if(!g){
            g={normal,index:attributes.length/9};
            groups[id].push(g);attributes.push(...points[id],...colors[material],0,0,0);
          }
          for(let k=0;k<3;k++)attributes[g.index*9+6+k]+=normal[k];
          elements.push(g.index);
        }
      }
    }
    if(attributes.length/9>=65536)throw Error('CAD part exceeds the 16-bit vertex limit');
    return {vertices:new Float32Array(attributes),indices:new Uint16Array(elements)};
  }
  return {available:!!data,meshes,pack,transforms,matches,clearance};
})();
if(typeof module!=='undefined')module.exports=HexCAD;
