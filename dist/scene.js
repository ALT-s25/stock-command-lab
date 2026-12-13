const NS = 'http://www.w3.org/2000/svg';
const ol = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1});
const vol = v => v >= 1e8 ? ol.format(v/1e8)+' 亿' : v >= 1e4 ? ol.format(v/1e4)+' 万' : ol.format(v);
const svg = (k, a={}) => {
  const el=document.createElementNS(NS,k);
  for(const [name,value] of Object.entries(a)) el.setAttribute(name,String(value));
  return el;
};
const setText=(p,selector,text)=>{const node=p.querySelector(selector);if(node.textContent!==String(text))node.textContent=text;};
const ellipsePoint=(x,y,rx,ry,t)=>[x+rx*Math.cos(t), y+ry*Math.sin(t)];
function path(parent,d,cls){const p=svg('path',{d,class:cls});parent.append(p);return p;}
function ellipse(parent,cx,cy,rx,ry,cls){const p=svg('ellipse',{cx,cy,rx,ry,class:cls});parent.append(p);return p;}
function line(parent,x,y,xx,yy,cls){return path(parent,'M'+x+' '+y+'L'+xx+' '+yy,cls);}
function ovalArc(x,y,rx,ry,start,end){
  const a=ellipsePoint(x,y,rx,ry,start),b=ellipsePoint(x,y,rx,ry,end);
  return 'M'+a+' A'+rx+','+ry+' 0 '+(end-start>Math.PI?'1':'0')+' 1 '+b;
}
function dashboardFloor(){
 const board=svg('svg',{viewBox:'0 0 1000 600',class:'sc-floor','aria-hidden':'true'});
 const back=svg('g',{class:'sc-grid'});board.append(back);
 for(let i=-10;i<=10;i++)line(back,500+i*20,160,500+i*111,552,'');
 for(let i=0;i<8;i++){const y=169+Math.pow(i/7,1.85)*365;line(back,35,y,965,y,'');}
 const floor=svg('g',{class:'sc-orbit'});board.append(floor);
 [1,.91,.72,.48].forEach((f,i)=>ellipse(floor,500,323,405*f,144*f,'sc-orbitline sc-orbitline-'+i));
 for(let i=0;i<102;i++){
   const t=i*Math.PI*2/102,a=ellipsePoint(500,323,401,142,t),b=ellipsePoint(500,323,i%6===0?415:407,i%6===0?148:145,t);
   line(floor,...a,...b,i%6===0?'sc-major':'sc-tick');
 }
 [[.13,.41],[1.01,1.29],[2.65,3.06],[4,4.21],[5.4,5.85]].forEach(([a,b])=>path(floor,ovalArc(500,323,405,144,a,b),'sc-bright-arc'));
 const center=svg('g',{class:'sc-core'});floor.append(center);
 [[115,40],[103,36],[76,25]].forEach(([rx,ry],i)=>ellipse(center,500,323,rx,ry,'sc-centerline sc-centerline-'+i));
 path(center,'M465 319L482 308H518L535 319L519 331H482Z','sc-coreplate');
 path(center,'M482 311H496L487 321H473ZM498 311H511L501 324H488ZM514 311H525L515 324H504Z','sc-coremark');
 for(let i=0;i<4;i++){const t=i*Math.PI/2+.32; path(center,ovalArc(500,323,111,38,t,t+.45),'sc-bright-arc');}
 const podium=svg('g',{class:'sc-podiums'});board.append(podium);
 [[500,345,1],[260,394,2],[740,394,3]].forEach(([x,y,rank])=>{
   const height=rank===1?72:rank===2?48:31,w=94;
   path(podium,'M'+(x-w)+' '+(y-height)+'l32 -14 h'+(w*2-64)+'l32 14 -32 15 H'+(x-w+32)+'Z','sc-pod-top');
   path(podium,'M'+(x-w)+' '+(y-height)+'l32 15 h'+(w*2-64)+'l32 -15 v'+height+' l-32 14 h-'+(w*2-64)+'l-32 -14Z','sc-pod-front');
   path(podium,'M'+(x-w+33)+' '+(y-height+19)+'h'+(w*2-66),'sc-pod-light');
   const t=svg('text',{x,y:y+1,'text-anchor':'middle'});t.textContent=String(rank).padStart(2,'0');podium.append(t);
 });
 return board;
}
function overviewSpot(i,n){
 if(n===1)return {x:500,y:217,scale:1.1};
 if(n<=8){
   const t=-Math.PI/2+2*Math.PI*i/n;
   return {x:500+Math.cos(t)*327,y:248+Math.sin(t)*151,scale:.91+.09*Math.sin(t)};
 }
 const back=Math.ceil(n/2),front=n-back;
 const rear=i<back,idx=rear?i:i-back,count=rear?back:front;
 const t=rear?Math.PI+(idx+.3)/(count-.4)*Math.PI:(idx+.25)/(count-.5)*Math.PI;
 return {x:500+Math.cos(t)*414,y:249+Math.sin(t)*157,scale:.72+.05*Math.sin(t)};
}
function treeSpot(slot,count){
 const level=Math.floor(Math.log2(slot+1)),first=2**level-1,levels=Math.floor(Math.log2(Math.max(count,1)))+1;
 return {x:35+(slot-first+.5)*930/(2**level),y:94+level*(levels<4?119:92),scale:levels<4?.95:level<3?.83:.65};
}
function denseLayout(count,overview){
 const width=overview?Math.ceil(count/5)*187+34:Math.max(650,Math.ceil(count/2)*158+48);
 const spots=new Array(count);
 if(overview){
   const columns=Math.ceil(count/5);
   for(let i=0;i<count;i++)spots[i]={x:110+(i%columns)*187,y:60+Math.floor(i/columns)*94,scale:.95};
   return {width,height:495,spots};
 }
 let leaf=0;
 function branch(slot,depth){
   const child=2*slot+1;
   let x;
   if(child>=count){x=103+158*leaf++;}
   else{
     const left=branch(child,depth+1);
     x=child+1<count?(left+branch(child+1,depth+1))/2:left;
   }
   spots[slot]={x,y:99+depth*89,scale:.90};
   return x;
 }
 branch(0,0);
 return {width,height:99+Math.floor(Math.log2(count))*89+150,spots};
}
function put(el,x,y,s=1){el.style.setProperty('--sc-x',x+'px');el.style.setProperty('--sc-y',y+'px');el.style.setProperty('--sc-s',s);}
function makeCard(onSelect){
 const b=document.createElement('button');
 b.type='button';b.className='sc-card';b.innerHTML='<span class="sc-pylon" aria-hidden="true"><i></i><b></b></span><span class="sc-card-frame"><span class="sc-card-face"><span class="sc-id"></span><strong class="sc-name"></strong><span class="sc-measure"><span class="sc-qty"></span><i class="sc-volbar"></i></span></span><i class="sc-corner"></i></span><span class="sc-flag"></span>';
 b.onclick=()=>onSelect?.(b._row.id);
 return b;
}
export function createScene(host,{onSelect}={}){
 host.classList.add('stock-scene');
 const el=document.createElement('div');el.className='sc-world';el.dataset.mode='overview';
 const floor=dashboardFloor(),wires=svg('svg',{viewBox:'0 0 1000 600',class:'sc-wires','aria-hidden':'true'});
 const cards=document.createElement('div');cards.className='sc-cards';
 const hole=document.createElement('div');hole.className='sc-hole';hole.innerHTML='<span>空位</span>';
 const dock=document.createElement('div');dock.className='sc-dock';dock.innerHTML='<i></i><span>临时寄存</span>';
 const marker=document.createElement('div');marker.className='sc-sector-id';
 const resultStrip=document.createElement('div');resultStrip.className='sc-result-strip';resultStrip.innerHTML='<i></i><span>已选取</span>';
 const viewport=document.createElement('div');viewport.className='sc-viewport';
 const surface=document.createElement('div');surface.className='sc-surface';
 const panbar=document.createElement('div');panbar.className='sc-panbar';panbar.hidden=true;
 const cue=document.createElement('span');cue.textContent='滚动浏览全部节点';
 function panButton(text,label,direction){
   const button=document.createElement('button');button.type='button';button.textContent=text;
   button.setAttribute('aria-label',label);
   button.onclick=()=>{viewport.scrollLeft+=direction*viewport.clientWidth*.72;};
   return button;
 }
 panbar.append(panButton('←','向左浏览节点',-1),cue,panButton('→','向右浏览节点',1));
 el.append(floor,wires,hole,dock,marker,resultStrip,cards);surface.append(el);viewport.append(surface);host.append(viewport,panbar);
 viewport.onkeydown=e=>{
   if(e.target!==viewport || !layout || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.stopPropagation();e.preventDefault();
   if(e.key==='ArrowLeft'||e.key==='ArrowRight')viewport.scrollLeft+=(e.key==='ArrowRight'?1:-1)*viewport.clientWidth*.35;
   else viewport.scrollTop+=(e.key==='ArrowDown'?1:-1)*viewport.clientHeight*.35;
 };
 const cardById=new Map();
 let layout=null,layoutKey='',lastStep=null,scale=1;
 function resize(){
   const bounds=host.getBoundingClientRect();
   if(layout){
     scale=Math.max(.83,Math.min(1,(bounds.height-38)/layout.height));
     surface.style.width=Math.max(bounds.width,Math.ceil(layout.width*scale))+'px';
     surface.style.height=Math.max(0,bounds.height-38,Math.ceil(layout.height*scale))+'px';
     el.style.transform='scale('+scale+')';
   }else{
     scale=Math.min(bounds.width/1000,bounds.height/565);
     el.style.transform='translate(-50%, -50%) scale('+scale+')';
     surface.style.width='';surface.style.height='';
   }
 }
 const observer=new ResizeObserver(resize);observer.observe(host);resize();
 function update(state){
   const {rows=[],frame={},selectedId,mode='overview'}=state, f=frame||{},n=rows.length;
   const saved=new Set(rows.map(r=>r.id));
   for(const [id,b] of cardById)if(!saved.has(id)){b.remove();cardById.delete(id);}
   const order=Array.isArray(f.order)?f.order:rows.map((_,i)=>i);
   const output=Array.isArray(f.result)?f.result:Array.isArray(f.output)?f.output:[];
   const bySlot=new Map();order.forEach((id,slot)=>{if(id>=0)bySlot.set(id,slot);});
   const active=new Set(f.active||[]),held=typeof f.held==='number'?f.held:f.held?.id;
   const size=Number.isInteger(f.heapSize)?f.heapSize:n;
   el.dataset.mode=mode;el.dataset.playing=state.playing?'yes':'no';
   const overview=mode==='overview',result=mode==='result',heap=!overview&&!result;
   const metric=state.metric||'volume',label={volume:'成交量',close:'收盘价',changePct:'涨跌幅'}[metric];
   const metricText=value=>metric==='volume'?vol(value):metric==='changePct'?(value>0?'+':'')+value.toFixed(2)+'%':value.toFixed(2);
   const stockMax=Math.max(1,...rows.map(r=>Math.abs(Number(r[metric])||0)));
   const externalResults=heap&&Boolean(state.externalResults);
   const small=host.clientWidth>0&&host.clientWidth<690;
   const nextKey=(n>15||(n>0&&heap&&(small||state.compact)))&&!result?[state.industry,mode,n].join('/'):'';const changed=nextKey!==layoutKey;
   if(changed){
     layoutKey=nextKey;layout=nextKey?denseLayout(n,overview):null;lastStep=null;
     host.classList.toggle('sc-dense',!!layout);panbar.hidden=!layout;
     if(layout){viewport.tabIndex=0;viewport.setAttribute('role','region');viewport.setAttribute('aria-label',rows[0]?.kind==='day'?'可滚动的交易日节点图':'可滚动的股票节点图');}
     else{viewport.removeAttribute('tabindex');viewport.removeAttribute('role');viewport.removeAttribute('aria-label');}
     el.style.width=layout?layout.width+'px':'';el.style.height=layout?layout.height+'px':'';
     wires.setAttribute('viewBox',layout?'0 0 '+layout.width+' '+layout.height:'0 0 1000 600');
     resize();viewport.scrollTop=0;viewport.scrollLeft=0;
   }
   const heapSpot=slot=>layout&&heap?layout.spots[slot]:treeSpot(slot,n);
   const rootX=layout&&heap?heapSpot(0).x:500;
   const dockX=layout&&heap?rootX+193:825;
   const resultY=layout&&heap?layout.height-54:487;
   resultStrip.style.left=layout&&heap?(rootX-340)+'px':'';resultStrip.style.top=layout&&heap?(resultY-1)+'px':'';
   marker.textContent=overview?(rows[0]?.kind==='day'?'交易日扫描  /  ':'输入扫描  /  ')+String(n).padStart(2,'0'):'';
   const positions=layout&&overview?layout.spots:rows.map((_,i)=>overviewSpot(i,n));
   const wireFrag=document.createDocumentFragment();
   if(overview&&!layout){
     positions.forEach(({x,y,scale},i)=>{
       const rx=x-500,ry=y+88*scale-323;
       const startX=500+rx*.33,startY=323+ry*.33,endX=500+rx*.96,endY=323+ry*.96;
       line(wireFrag,startX,startY,endX,endY,rows[i]?.id===selectedId?'sc-selected-line':'sc-networkline');
     });
   }else if(heap){
     for(let s=1;s<size;s++){
       const p=(s-1)>>1,a=heapSpot(p),b=heapSpot(s),y1=a.y+28*a.scale,y2=b.y-32*b.scale;
       const direction=b.x<a.x?-1:1,middle=y1+(y2-y1)*.46, bend=Math.min(16,Math.abs(b.x-a.x)*.28);
       const d='M'+a.x+' '+y1+'V'+(middle-7)+'L'+(a.x+bend*direction)+' '+(middle+4)+'H'+(b.x-bend*direction)+'L'+b.x+' '+(middle+15)+'V'+y2;
       const sibling=active.has(s)&&f.compareKind==='children';
       path(wireFrag,d,active.has(s)&&active.has(p)||sibling?(f.kind==='compare'?'sc-tree-compare':'sc-tree-move'):'sc-treewire');
     }
   }
   wires.replaceChildren(wireFrag);
   hole.hidden=!(heap&&Number.isInteger(f.hole)&&f.hole>=0);
   if(!hole.hidden){const p=heapSpot(f.hole);put(hole,p.x,p.y,p.scale);}
   dock.hidden=!(heap&&held!=null&&held>=0);
   if(!dock.hidden)put(dock,dockX,84,.9);
   resultStrip.hidden=!(heap&&output.length)||externalResults;
   rows.forEach((row,i)=>{
     let b=cardById.get(row.id);
     if(!b){b=makeCard(onSelect);cardById.set(row.id,b);cards.append(b);}
     b._row=row;b.dataset.record=row.id;
     const slot=bySlot.get(i),rank=output.indexOf(i),holding=heap&&held===i,extracted=rank>=0;
     let p=positions[i],flag='',status='';
     if(result){
       const podiums=[{x:500,y:226,scale:1.19},{x:260,y:297,scale:1},{x:740,y:314,scale:.96}];
       p=podiums[rank]||{x:500,y:460,scale:.6};flag=rank>=0?'TOP '+String(rank+1).padStart(2,'0'):'';status='winner';
     }else if(heap){
       if(extracted){p={x:rootX-170+rank*172,y:resultY,scale:.82};flag='TOP '+String(rank+1).padStart(2,'0');status='winner';}
       else if(holding){p={x:dockX,y:90,scale:.84};flag='暂存';status='held';}
       else if(slot!=null){p=heapSpot(slot);if(active.has(slot)){status=f.kind==='compare'?'compare':'moving';flag=f.kind==='compare'?'比较':f.kind==='move'||f.kind==='replaceRoot'?'移入':f.kind==='place'?'就位':'';}}
     }
     b.dataset.slot=slot==null?'':String(slot);
     b.hidden=result?rank<0||rank>=3:heap?(externalResults&&extracted||!extracted&&!holding&&(slot==null||slot>=size)):false;
     b.dataset.status=status;b.dataset.selected=row.id===selectedId?'yes':'no';b.dataset.rank=rank>=0?String(rank+1):'';
     const value=Number(row[metric])||0;
     b.setAttribute('aria-pressed',String(row.id===selectedId));b.setAttribute('aria-label',row.name+'，'+label+' '+metricText(value));
     setText(b,'.sc-id',(heap&&!extracted&&Number.isInteger(slot)?'['+slot+']　':'')+(row.kind==='day'?'行业合计':row.code));setText(b,'.sc-name',row.name);setText(b,'.sc-qty',metricText(value));setText(b,'.sc-flag',flag);
     b.style.setProperty('--sc-volume',Math.max(.03,Math.abs(value)/stockMax));b.style.zIndex=String(5+Math.floor(p.y/10));
     put(b,p.x,p.y,p.scale);
   });
   if(layout&&heap&&(changed||lastStep!==f)){
     const target=heapSpot((f.active||[]).find(slot=>slot>=0&&slot<n)??0);
     const x=target.x*scale,y=target.y*scale,w=viewport.clientWidth,h=viewport.clientHeight;
     if(w>0&&(changed||x<viewport.scrollLeft+80*scale||x>viewport.scrollLeft+w-80*scale))viewport.scrollLeft=x-w/2;
     if(h>0&&(y<viewport.scrollTop+50*scale||y>viewport.scrollTop+h-50*scale))viewport.scrollTop=y-h/2;
     lastStep=f;
   }
 }
 return {update,destroy(){observer.disconnect();cardById.clear();viewport.remove();panbar.remove();host.classList.remove('stock-scene','sc-dense');}};
}
