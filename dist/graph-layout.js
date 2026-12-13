/* Graph coordinates are for spatial navigation. They do not encode trade or financial values. */
export const DEFAULT_GRAPH_CAMERA=Object.freeze({yaw:-.26,pitch:.21,zoom:1});
const FOCAL=1020;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const finite=(n,fallback)=>Number.isFinite(n)?n:fallback;
const categories={
  '股票简称':'stock','机构':'company','上市交易所':'market','行业编码':'industry','行业大类':'industry','行业二级类':'industry',
  '省份':'geography','城市':'geography','地址':'address','主营业务':'business'
};
const semanticAnchors={
  industry:[-169,-124,-142],market:[129,-139,-185],geography:[173,86,-14],address:[238,112,84],
  company:[-219,50,100],business:[-45,155,114],stock:[-45,28,76],other:[91,-36,-68]
};
// Non-coplanar cohort centroids. Membership is determined by shared graph attributes.
const cohortAnchors=[
  [-190,-88,-116],[166,85,126],[166,-121,-154],[-177,115,114],
  [6,-143,104],[-206,10,45],[103,141,-103],[225,-22,56],[-70,88,-155]
];
function hash(key){
  let h=2166136261;
  for(const c of String(key)){h^=c.codePointAt(0);h=Math.imul(h,16777619);}
  return h>>>0;
}
function sequence(i,base){
  let value=0,place=1/base;
  while(i){value+=(i%base)*place;i=Math.floor(i/base);place/=base;}
  return value;
}
// A volume-filling sequence in an ellipsoid (radius has a cubic distribution).
function inVolume(index,key){
  const z=2*sequence(index+1,2)-1,t=2*Math.PI*(sequence(index+1,3)+(hash(key)%503)/503);
  const r=Math.cbrt(.11+.89*sequence(index+1,5)),a=r*Math.sqrt(Math.max(0,1-z*z));
  return [a*Math.cos(t),a*Math.sin(t),r*z];
}
function axes(yaw,pitch){
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  return [[cy,0,sy],[sp*sy,cp,-sp*cy],[-cp*sy,sp,cp*cy]];
}
const defaultAxes=axes(DEFAULT_GRAPH_CAMERA.yaw,DEFAULT_GRAPH_CAMERA.pitch);
// Desired stock cohorts occupy opposing quadrants in the home view and different
// camera-depth planes. Convert those design coordinates to stationary world space.
const branchSeats=[
  [-213,-126,-88],[195,119,99],[194,-110,67],[-185,127,-65],
  [-18,-161,107],[32,164,-115],[-235,19,76],[238,22,-100],[-26,42,-154]
];
function homePosition([x,y,z]){
  return defaultAxes[0].map((right,i)=>x*right+y*defaultAxes[1][i]+z*defaultAxes[2][i]);
}
function rotate(n,a){
  return a.map(row=>n.x*row[0]+n.y*row[1]+n.z*row[2]);
}
function optical(node,basis){
  const [x,y,z]=rotate(node,basis),p=FOCAL/Math.max(FOCAL*.18,FOCAL-z);
  return {x:x*p,y:y*p,z,p};
}
function typeOf(n){return categories[n.type]||'other';}
function roleOf(n,center){return n.id===center?'center':typeOf(n)==='stock'?'stock':'attribute';}
function graphMeta(records,edges,centerId){
  const byId=new Map(records.map(r=>[r.id,r])),neighbors=new Map(records.map(r=>[r.id,[]]));
  for(const e of edges){if(!byId.has(e.source)||!byId.has(e.target))continue;neighbors.get(e.source).push(byId.get(e.target));neighbors.get(e.target).push(byId.get(e.source));}
  const nearStocks=records.filter(n=>n.id!==centerId&&typeOf(n)==='stock'&&(n.depth===1||neighbors.get(n.id).some(q=>q.id===centerId)));
  const assignments=new Map();let best=-1;
  if(nearStocks.length>=3){
    for(const type of ['省份','行业二级类','上市交易所','城市','行业编码']){
      const vals=new Map(),counts=new Map();
      for(const stock of nearStocks){
        const attr=neighbors.get(stock.id).find(q=>q.id!==centerId&&q.type===type);
        if(attr){vals.set(stock.id,attr.id);counts.set(attr.id,(counts.get(attr.id)||0)+1);}
      }
      if(counts.size<2||counts.size>9||vals.size<nearStocks.length*.5)continue;
      const entropy=[...counts.values()].reduce((sum,c)=>sum-c/vals.size*Math.log(c/vals.size),0);
      const score=vals.size/nearStocks.length*(entropy-.21*Math.abs(counts.size-4));
      if(score>best){best=score;assignments.clear();for(const [s,g] of vals)assignments.set(s,'attr/'+g);}
    }
  }
  for(const n of nearStocks)if(!assignments.has(n.id))assignments.set(n.id,'stock');
  const groupSizes=new Map();
  for(const g of assignments.values())groupSizes.set(g,(groupSizes.get(g)||0)+1);
  const groups=[...groupSizes].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(a=>a[0]);
  const anchors=new Map(groups.map((g,i)=>[g,groups.length===1?[0,-2,28]:cohortAnchors[i%cohortAnchors.length]]));
  const attrRoot=byId.get(centerId);
  const branches=new Map(),branchAnchors=new Map(),branchHubs=new Map();
  if(typeOf(attrRoot||{})==='stock'){
    const counts=new Map();
    for(const n of records){
      if(n.id===centerId||n.depth!==2||typeOf(n)!=='stock')continue;
      // A narrow shared attribute is more descriptive than an exchange shared by most stocks.
      const hub=neighbors.get(n.id).filter(q=>q.depth===1&&typeOf(q)!=='stock')
        .sort((a,b)=>neighbors.get(a.id).length-neighbors.get(b.id).length||a.id.localeCompare(b.id))[0];
      if(!hub)continue;
      branches.set(n.id,hub.id);counts.set(hub.id,(counts.get(hub.id)||0)+1);
    }
    const ranked=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
    ranked.forEach(([id,size],i)=>{
      const group='branch/'+id,seat=ranked.length===1?[-18,-16,35]:branchSeats[i%branchSeats.length];
      branchAnchors.set(group,homePosition(seat));
      branchHubs.set(id,{group,size});
    });
  }
  // Shared attribute nodes bridge their adjacent stocks, instead of belonging only to the first BFS parent.
  function membership(n){
    if(assignments.has(n.id))return assignments.get(n.id);
    const links=neighbors.get(n.id).filter(q=>q.id!==centerId);
    const groups=new Set(links.map(q=>assignments.get(q.id)).filter(Boolean));
    if(groups.size===1&&links.some(q=>assignments.has(q.id)))return [...groups][0];
    if(branches.has(n.id))return 'branch/'+branches.get(n.id);
    if(branchHubs.has(n.id))return branchHubs.get(n.id).group;
    return typeOf(n);
  }
  return {byId,neighbors,anchors,branchAnchors,branchHubs,membership};
}
function settle(nodes,edges,byId,centerId,aspect){
  // Resolve true 3-D crowding, then reserve sight lines in the initial camera.
  // Applying projected separation back to the camera-right/up vectors leaves a reusable world model.
  const compact=aspect<1.12,gap=compact?39:45,rounds=nodes.length>260?30:63;
  const target=new Map(nodes.map(n=>[n.id,[n.x,n.y,n.z]]));
  for(let step=0;step<rounds;step++){
    const late=step/rounds,delta=new Map(),cells=new Map();
    for(const n of nodes){
      const t=target.get(n.id),p=optical(n,defaultAxes);
      delta.set(n.id,[(t[0]-n.x)*.032*(1-late),(t[1]-n.y)*.032*(1-late),(t[2]-n.z)*.028]);
      const cx=Math.floor(p.x/gap),cy=Math.floor(p.y/gap);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        for(const prev of cells.get((cx+dx)+','+(cy+dy))||[]){
          let sx=p.x-prev.p.x,sy=p.y-prev.p.y,d=Math.hypot(sx,sy);
          if(d<1e-5){const angle=hash(n.id+prev.n.id)*.001;sx=Math.cos(angle);sy=Math.sin(angle);d=1;}
          const desired=n.id===centerId||prev.n.id===centerId?gap*1.08:
            Math.min(gap,(n.radius+prev.n.radius)*1.33+(compact?8:13));
          if(d>=desired)continue;
          const push=(desired-d)*.43/d,da=delta.get(n.id),db=delta.get(prev.n.id);
          for(let k=0;k<3;k++){
            const drift=(sx*defaultAxes[0][k]+sy*defaultAxes[1][k])*push;
            da[k]+=drift/p.p;db[k]-=drift/prev.p.p;
          }
        }
      }
      const key=cx+','+cy;if(!cells.has(key))cells.set(key,[]);cells.get(key).push({n,p});
    }
    if(late<.72)for(const e of edges){
      const a=byId.get(e.source),b=byId.get(e.target),dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.hypot(dx,dy,dz);
      const rest=a.role==='center'||b.role==='center'?210:145;
      if(d<rest*1.1)continue;
      const spring=Math.min(.022,.025*(1-late))*(d-rest)/Math.max(1,d);
      const da=delta.get(a.id),db=delta.get(b.id),weights=[dx,dy,dz*.55];
      for(let k=0;k<3;k++){da[k]+=weights[k]*spring/Math.sqrt(Math.max(1,a.degree));db[k]-=weights[k]*spring/Math.sqrt(Math.max(1,b.degree));}
    }
    for(const n of nodes){
      if(n.id===centerId)continue;
      const [dx,dy,dz]=delta.get(n.id);n.x+=clamp(dx,-14,14);n.y+=clamp(dy,-14,14);n.z+=clamp(dz,-10,10);
    }
  }
}
export function createSpatialLayout(options={}){
  const {records=[],edges:rawEdges=[],byId:entities}=options;
  const width=Math.max(160,finite(options.width,options.narrow?460:980)),height=Math.max(160,finite(options.height,600));
  const centerId=options.centerId??options.center??records[0]?.id,pathIds=options.pathIds||options.pathNodes||[];
  const recMap=new Map();
  for(const input of records){const id=input.id;if(id==null||recMap.has(id))continue;const e=entities?.get?.(id)||{};recMap.set(id,{...e,...input,id,name:input.name||e.name||String(id),type:input.type||e.type||'',depth:finite(input.depth,id===centerId?0:1)});}
  const list=[...recMap.values()].sort((a,b)=>a.depth-b.depth||String(a.id).localeCompare(String(b.id)));
  const edges=rawEdges.filter(e=>recMap.has(e.source)&&recMap.has(e.target));
  const {neighbors,anchors,branchAnchors,branchHubs,membership}=graphMeta(list,edges,centerId);
  const count=new Map(),index=new Map(),byId=new Map(),aspect=width/height;
  const stretch=clamp(aspect/1.62,.54,1.40);
  const nodes=list.map(n=>{
    const group=n.id===centerId?'root':membership(n),degree=neighbors.get(n.id).length,role=roleOf(n,centerId);
    count.set(group,(count.get(group)||0)+1);
    const radius=role==='center'?18:role==='stock'?8.0+Math.min(2.6,Math.log2(degree+1)*.8):4.3+Math.min(3.2,Math.log2(degree+1)*.92);
    const item={...n,role,group,degree,radius,x:0,y:0,z:0};
    byId.set(n.id,item);return item;
  });
  const pathMap=new Map(pathIds.map((id,i)=>[id,i]));
  for(const n of nodes){
    if(pathMap.has(n.id)&&pathIds.length>1){
      const t=pathMap.get(n.id)/(pathIds.length-1);
      n.x=(t-.5)*680*stretch;n.y=Math.sin((t-.17)*Math.PI*1.22)*-73+23;n.z=(t-.5)*84;
      continue;
    }
    if(n.id===centerId)continue;
    const category=typeOf(n),branch=branchAnchors.get(n.group),hub=branchHubs.get(n.id);
    const fallback=semanticAnchors[category],countIn=count.get(n.group);
    let anchor=branch||anchors.get(n.group)||semanticAnchors[n.group]||fallback;
    if(hub){
      // The connector lies between the stock at the centre and its outer cohort.
      // Leave the full interior for a dominant cohort when only one branch is present.
      const weight=branchAnchors.size===1?.76:.55;
      n.x=anchor[0]*weight*stretch;n.y=anchor[1]*weight;n.z=anchor[2]*weight-12;
      continue;
    }
    const onlyStocks=anchors.size===1&&anchors.has(n.group);
    const i=index.get(n.group)||0;index.set(n.group,i+1);
    const v=inVolume(i,n.group),radius=onlyStocks||branch&&branchAnchors.size===1?234:Math.min(150,50+20*Math.cbrt(countIn)*1.9);
    if(n.role==='attribute'&&anchors.has(n.group)){
      const shared=neighbors.get(n.id).length>1?.41:.21;
      anchor=anchor.map((a,k)=>a*(1-shared)+fallback[k]*shared);
    }
    n.x=(anchor[0]+v[0]*radius*1.12)*stretch;
    n.y=anchor[1]+v[1]*radius*(aspect<1.0?1.18:.78);
    n.z=branch?anchor[2]+v[2]*radius*.86:anchor[2]*.80+v[2]*radius*.86+(n.role==='stock'?43:category==='market'||category==='industry'?-38:0);
  }
  if(pathIds.length<=1)settle(nodes,edges,byId,centerId,aspect);
  const bounds={x:0,y:0};
  for(const n of nodes){const p=optical(n,defaultAxes);bounds.x=Math.max(bounds.x,Math.abs(p.x));bounds.y=Math.max(bounds.y,Math.abs(p.y));}
  return {nodes,byId,edges,centerId,pathIds:[...pathIds],width,height,bounds};
}
export const buildSpatialLayout=createSpatialLayout;

function cameraOf(layout,input){
  const width=Math.max(120,finite(input.width,layout.width)),height=Math.max(120,finite(input.height,layout.height));
  const originX=finite(input.originX,width/2),originY=finite(input.originY,height/2),padX=width<550?30:50,padY=height<460?30:45;
  const yaw=finite(input.yaw,DEFAULT_GRAPH_CAMERA.yaw),pitch=finite(input.pitch,DEFAULT_GRAPH_CAMERA.pitch);
  const basis=axes(yaw,pitch);
  let ex=layout.bounds.x,ey=layout.bounds.y;
  for(const n of layout.nodes){
    const p=optical(n,basis);ex=Math.max(ex,Math.abs(p.x));ey=Math.max(ey,Math.abs(p.y));
  }
  const fitX=Math.max(35,Math.min(originX,width-originX)-padX)/Math.max(105,ex);
  const fitY=Math.max(35,Math.min(originY,height-originY)-padY)/Math.max(81,ey);
  const fit=Math.min(fitX,fitY,2.3);
  return {width,height,originX,originY,yaw,pitch,
    zoom:clamp(finite(input.zoom,1),.05,15),panX:finite(input.panX,0),panY:finite(input.panY,0),fit};
}
function projected(n,c,basis){
  const o=optical(n,basis),k=c.fit*c.zoom;
  return {sx:c.originX+c.panX+o.x*k,sy:c.originY+c.panY+o.y*k,screenZ:o.z,cameraZ:o.z,scale:o.p};
}
export function unprojectSpatialPoint(layout,sx,sy,screenZ,camera={}){
  const c=cameraOf(layout,camera),basis=axes(c.yaw,c.pitch),p=FOCAL/Math.max(FOCAL*.18,FOCAL-screenZ),k=c.fit*c.zoom*p;
  const a=(sx-c.originX-c.panX)/k,b=(sy-c.originY-c.panY)/k;
  const point=Array.from({length:3},(_,i)=>a*basis[0][i]+b*basis[1][i]+screenZ*basis[2][i]);
  return {x:point[0],y:point[1],z:point[2]};
}
function stringWidth(text,size){
  let width=0;
  for(const ch of text)width+=ch.codePointAt(0)>255?size:ch===' '?size*.35:/[MW@]/.test(ch)?size*.85:size*.58;
  return width;
}
function clip(text,limit){const chars=Array.from(String(text));return chars.length>limit?chars.slice(0,Math.max(2,limit-1)).join('')+'…':chars.join('');}
function intersects(a,b,pad=2){return a.left<b.right+pad&&a.right>b.left-pad&&a.top<b.bottom+pad&&a.bottom>b.top-pad;}
function diskOverlaps(box,node,pad){
  const x=node.sx-clamp(node.sx,box.left,box.right),y=node.sy-clamp(node.sy,box.top,box.bottom);
  return x*x+y*y<(node.r+pad)**2;
}
function labelsFor(nodes,layout,c,options){
  const focus=new Set(options.focusIds||[]),path=new Set(layout.pathIds),priorityIds=new Set(options.priorityIds||[]);
  const boxes=(options.reservedBoxes||[]).slice();
  const mobile=c.width<560,many=nodes.length>32,defaultSize=mobile?13:14;
  const limit=Math.max(0,Math.round(finite(options.labelLimit,Math.min(nodes.length,Math.round(9+c.width*c.height/(mobile?15000:18000))))));
  function weight(n){
    return (n.id===layout.centerId?5000:0)+(focus.has(n.id)?4000:0)+(path.has(n.id)?2000:0)+(priorityIds.has(n.id)?850:0)+(n.role==='stock'?220:0)+
      (n.depth===1?43:0)+Math.min(55,n.degree*4)+n.opacity*4;
  }
  const priority=[...nodes].sort((a,b)=>weight(b)-weight(a)||String(a.id).localeCompare(String(b.id)));
  let placed=0;
  for(const node of priority){
    const pinned=focus.has(node.id)||node.id===layout.centerId||path.has(node.id),isCenter=node.role==='center';
    const size=finite(options.labelFontSize,defaultSize)+(isCenter?3:node.role==='stock'?1:0);
    let text=clip(node.name,isCenter||focus.has(node.id)?(mobile?14:21):node.role==='stock'?12:(mobile?8:13));
    const h=size*1.2;
    let label={visible:false,text,x:node.sx,y:node.sy,anchor:'start',width:0,height:h,fontSize:size,box:null};
    node.label=label;
    if((placed>=limit&&!pinned)||node.sx<1||node.sy<1||node.sx>c.width||node.sy>c.height)continue;
    const right=node.sx<c.originX? -1:1,down=node.sy<c.originY? -1:1;
    const dirs=isCenter?[[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]:
      [[right,0],[-right,0],[right,down],[right,-down],[-right,down],[-right,-down],[0,down],[0,-down]];
    let best=null;
    for(const fallback of (pinned||node.role==='stock')?[false,true]:[false]){
      if(fallback)text=clip(text,mobile?6:9);
      const width=stringWidth(text,size)+3;
      for(const extra of pinned?[0,8,18,32]:many?[0,8]:[0,8,16]){
        for(let i=0;i<dirs.length;i++){
          const [dx,dy]=dirs[i],dist=node.r+5+extra;
          const x=node.sx+dx*dist*(dy?.78:1),centerY=node.sy+dy*(dist*(dx?.7:1)+h*.5);
          const anchor=dx===0?'middle':dx>0?'start':'end',l=x-(anchor==='middle'?width/2:anchor==='end'?width:0);
          const box={left:l,right:l+width,top:centerY-h/2,bottom:centerY+h/2};
          if(box.left<4||box.right>c.width-4||box.top<4||box.bottom>c.height-4||boxes.some(b=>intersects(b,box)))continue;
          if(nodes.some(other=>other!==node&&diskOverlaps(box,other,2)))continue;
          const score=i+extra*.35+(fallback?12:0);
          if(!best||score<best.score)best={score,visible:true,text,x,y:centerY+size*.32,anchor,width,height:h,fontSize:size,box,
            leader:extra>=18?{x1:node.sx+dx*node.r*.85,y1:node.sy+dy*node.r*.85,x2:clamp(node.sx,box.left,box.right),y2:clamp(node.sy,box.top,box.bottom)}:null};
        }
        if(best)break;
      }
      if(best)break;
    }
    if(best){delete best.score;node.label=best;boxes.push(best.box);placed++;}
  }
}
const rounded=v=>Number(v.toFixed(2));
function routedEdge(edge,source,target,scale,parallel=0){
  const dx=target.sx-source.sx,dy=target.sy-source.sy,length=Math.hypot(dx,dy);
  if(length<.001){
    const s=[source.sx,source.sy-source.r],t=[source.sx+source.r,source.sy],arc=source.r*2.6+9;
    return {d:'M'+s.join(',')+' C'+[s[0],s[1]-arc,t[0]+arc,t[1],...t].map(rounded).join(' '),start:s,end:t};
  }
  const ux=dx/length,uy=dy/length,sign=(hash(edge.relation||edge.id)%2===0?1:-1);
  const bend=Math.max(clamp(length*.10,4,28*scale),source.r+target.r+10-length)*(parallel||sign)*(source.group===target.group?.68:1);
  const a=[source.sx+dx*.31-uy*bend,source.sy+dy*.31+ux*bend];
  const b=[source.sx+dx*.71-uy*bend*.8,target.sy-dy*.29+ux*bend*.8];
  function leave(n,c,space){const vx=c[0]-n.sx,vy=c[1]-n.sy,len=Math.hypot(vx,vy)||1;const t=space/len;return [n.sx+vx*t,n.sy+vy*t];}
  const start=leave(source,a,source.r+1.2),end=leave(target,b,target.r+2);
  return {d:'M'+start.map(rounded).join(',')+' C'+[...a,...b,...end].map(rounded).join(' '),start,end,control:[a,b]};
}
export function projectSpatialLayout(layout,options={}){
  const camera=cameraOf(layout,options),basis=axes(camera.yaw,camera.pitch),focus=new Set(options.focusIds||[]),nodes=[],byId=new Map();
  // Keep small marks readable on compact screens; camera distance still controls their relative scale.
  const glyphScale=clamp(Math.sqrt(camera.fit),.75,1.18)*camera.zoom;
  for(const node of layout.nodes){
    const pin=options.pins?.get?.(node.id),source=pin&&[pin.x,pin.y,pin.z].every(Number.isFinite)?{...node,...pin}:node;
    const p=projected(source,camera,basis),depth=clamp((p.screenZ+240)/490,0,1);
    const opacity=clamp((node.role==='stock'?.72:.49)+depth*(node.role==='stock'?.25:.40)+Math.min(.07,node.degree*.006),0,1);
    const n={...source,...p,r:node.radius*glyphScale*clamp(p.scale,.66,1.55),opacity:node.role==='center'||focus.has(node.id)?1:opacity};
    nodes.push(n);byId.set(node.id,n);
  }
  labelsFor(nodes,layout,camera,options);
  nodes.sort((a,b)=>a.screenZ-b.screenZ||String(a.id).localeCompare(String(b.id)));
  const pairCounts=new Map(),edges=[];
  for(const e of layout.edges){
    const a=byId.get(e.source),b=byId.get(e.target);if(!a||!b)continue;
    const key=e.source<e.target?e.source+'|'+e.target:e.target+'|'+e.source;
    const index=pairCounts.get(key)||0;pairCounts.set(key,index+1);
    const depth=(a.screenZ+b.screenZ)/2,opacity=clamp(.24+.19*(depth+185)/370,.14,.57);
    const line=routedEdge(e,a,b,camera.zoom,index?(index%2?-1:1)*(1+index*.58):0);
    edges.push({...e,...line,depth,opacity});
  }
  edges.sort((a,b)=>a.depth-b.depth||String(a.id).localeCompare(String(b.id)));
  return {nodes,byId,edges,origin:[camera.originX+camera.panX,camera.originY+camera.panY],camera};
}
