import {getProfile} from './research-data.js';
import { loadData, getRows, DEFAULT_DATE } from './data-model.js';
import { detailChart } from './charts.js';

const methods = [
  ['sequential','顺序查找','SEQ','顺序扫描阵列'],
  ['binary','折半查找','BIN','区间收缩轨迹'],
  ['bst','二叉排序树','BST','二叉检索路径'],
  ['btree','三阶 B 树','B–3','多路检索路径'],
  ['trie','字典树','TRI','前缀解码路径'],
  ['hashLinear','线性探测散列','LIN','散列表探测阵列'],
  ['hashChain','链地址散列','CHN','散列桶与链节点']
];
const meta = new Map(methods.map(row => [row[0],row]));
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = (n,w=2) => String(n).padStart(w,'0');
const numeric = new Intl.NumberFormat('zh-CN');
const percent = (x,n) => 100*x/Math.max(n,1);
const hexName = text => text.split('').map(c=>c.charCodeAt(0).toString(16).padStart(4,'0').toUpperCase()).join('');
const decodeName = raw => (raw.match(/.{4}/g)||[]).map(s=>String.fromCharCode(parseInt(s,16))).join('');
const byStock = (stocks,id) => Number.isInteger(id)&&id>=0 ? stocks[id] : undefined;
const frameLabel = {init:'索引就绪',compare:'正在比较',empty:'遇到空槽',found:'目标已锁定',notFound:'检索结束'};
const svg = (title,body,w=720,h=306) => '<svg class="ix-drawing" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(title)+'"><title>'+esc(title)+'</title>'+body+'</svg>';
function flag(key,name){return '<span class="ix-legend"><i class="'+key+'"></i>'+name+'</span>';}
function bounds(w,h){return '<path class="ix-corners" d="M2 22V2h22 M'+(w-24)+' 2h22v20 M2 '+(h-22)+'v20h22 M'+(w-24)+' '+(h-2)+'h22v-20"/>';}

function matrix(rows,frame,result,mode,viewKey){
  const hash=mode!=='sequential',buckets=result.buckets||[];
  const total=hash?buckets.length:rows.length, columns=hash?25:20;
  const divisions=Math.ceil(total/columns), width=716,height=300,left=44,top=14;
  const cellW=(width-left-16)/columns,cellH=Math.min(22,(height-top-12)/divisions);
  const end=frame.kind==='found',active=new Set(frame.active||[]),seen=new Set(frame.visited||[]);
  const slotsSeen=new Set();
  if(hash)for(const step of result.frames.slice(0,viewKey+1)){if(Number.isInteger(step.slot)&&step.slot>=0)slotsSeen.add(step.slot);}
  let art=bounds(width,height),items='';
  for(let r=0;r<divisions;r++){
    art+='<text class="ix-axis-text" x="8" y="'+(top+r*cellH+cellH*.62)+'">'+pad(r*columns,3)+'</text>';
    for(let c=0;c<columns;c++){
      const i=r*columns+c;if(i>=total)break;
      const b=buckets[i],isActive=hash?frame.slot===i:active.has(i);
      const isSeen=hash?slotsSeen.has(i):seen.has(i);
      const isHit=end&&(hash?result.hitSlot===i:result.found===i);
      let status=isHit?'hit':isActive?'active':isSeen?'visited':hash&&b?.records.length?'occupied':'idle';
      const x=left+c*cellW,y=top+r*cellH;
      const description=hash?'槽 '+i+' · '+b.records.length+' 条记录'+(mode==='hashLinear'&&b.records.length?' · 插入探测 '+b.probeLength+' 次':''):(i+1)+' · '+rows[i].code+' '+rows[i].name;
      const tileW=cellW-3,tileH=cellH-3;
      const load=hash?(mode==='hashChain'?b.records.length:b.probeLength):0;
      items+='<g class="ix-cell '+status+'" data-load="'+Math.min(4,load)+'"><title>'+esc(description)+'</title><rect x="'+x+'" y="'+y+'" width="'+tileW+'" height="'+tileH+'"/>';
      if(isActive||isHit)items+='<path d="M'+(x+3)+' '+(y+tileH-3)+'L'+(x+tileW-3)+' '+(y+3)+'" class="ix-cross"/>';
      else if(hash&&b?.records.length>1)items+='<line class="ix-bucket-depth" x1="'+(x+2)+'" x2="'+(x+tileW-2)+'" y1="'+(y+tileH-3)+'" y2="'+(y+tileH-3)+'"/>';
      items+='</g>';
    }
  }
  return svg(hash?'散列桶分布与当前探测位置':'顺序表访问记录',art+items,width,height);
}
function binaryMap(rows,frame,result,index){
  const probes=result.frames.slice(0,index+1).filter(f=>f.kind==='compare');
  const display=probes.length?probes:[{range:[0,rows.length-1],mid:null,active:[]}];
  const height=Math.max(145,display.length*51+20),width=716,n=rows.length;
  let art=bounds(width,height);
  display.forEach((s,i)=>{
    const y=16+i*51,[lo,hi]=s.range,left=110,trackW=472;
    const sx=left+trackW*lo/n,sw=Math.max(3,trackW*(hi-lo+1)/n);
    const pos=s.mid==null?null:left+(s.mid+.5)/n*trackW;
    const current=i===display.length-1,stock=byStock(rows,s.active[0]);
    art+='<g class="ix-probe '+(current&&frame.kind==='found'?'hit':current?'active':'')+'"><text x="10" y="'+(y+11)+'" class="ix-axis-text">P'+pad(i+1)+'</text><text x="45" y="'+(y+11)+'" class="ix-interval">'+lo+'–'+hi+'</text><rect x="'+left+'" y="'+y+'" width="'+trackW+'" height="14" class="ix-track"/><rect x="'+sx+'" y="'+y+'" width="'+sw+'" height="14" class="ix-span"/>';
    if(pos!=null)art+='<path class="ix-marker" d="M'+pos+' '+(y-3)+'v20"/><text x="'+left+'" y="'+(y+33)+'" class="ix-node-caption">'+esc(stock?.name)+' · '+esc(stock?.code)+'</text><text x="596" y="'+(y+11)+'" class="ix-interval">中点 '+s.mid+'</text>';
    art+='</g>';
  });
  return '<div class="ix-scroll-heading">完整区间轨迹 <b>'+probes.length+' 轮</b></div><div class="ix-range-scroll" tabindex="0" aria-label="全部已访问的折半区间">'+svg('折半查找的候选区间和中点',art,width,height)+'</div>';
}
const treeCache=new WeakMap();
function overviewTree(result){
  if(treeCache.has(result))return treeCache.get(result);
  const nodes=new Map(result.nodes.map(item=>[item.id,item])),levels=new Map();
  const queue=[result.root],seen=new Set(queue);
  for(let i=0;i<queue.length;i++){
    const node=nodes.get(queue[i]);if(!node)continue;
    if(!levels.has(node.depth))levels.set(node.depth,[]);
    levels.get(node.depth).push(node);
    for(const id of node.children||[])if(!seen.has(id)&&nodes.has(id)){seen.add(id);queue.push(id);}
  }
  const positions=new Map(),depths=[...levels.keys()].sort((a,b)=>a-b);
  depths.forEach((d,di)=>{
    const values=levels.get(d);
    values.forEach((node,i)=>positions.set(node.id,[16+(di/Math.max(1,depths.length-1))*656,9+(i+.5)/values.length*92]));
  });
  let graph='';
  for(const edge of result.edges||[]){
    const a=positions.get(edge.source),b=positions.get(edge.target);
    if(a&&b)graph+='<path d="M'+a.join(' ')+' L'+b.join(' ')+'"/>';
  }
  graph='<g class="ix-tree-edges">'+graph+'</g><g class="ix-tree-dots">'+[...positions.values()].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="1.9"/>').join('')+'</g>';
  const value={nodes,positions,graph};treeCache.set(result,value);return value;
}
function routeMap(rows,frame,result,index,algorithm,field){
  const {nodes,positions,graph}=overviewTree(result);
  if(!nodes.size)return '<p class="ix-empty">索引为空</p>';
  const route=[result.root],missing=[];
  for(const f of result.frames.slice(0,index+1)){
    if(f.kind==='compare'&&nodes.has(f.nodeId)&&route.at(-1)!==f.nodeId)route.push(f.nodeId);
    if(f.kind==='compare'&&f.exists===false)missing.push(f);
  }
  const trie=algorithm==='trie',bt=algorithm==='btree',last=route.at(-1);
  const highlighted=route.map(id=>positions.get(id)).filter(Boolean);
  let overlay=highlighted.length?'<path class="ix-tree-trail" d="M'+highlighted.map(p=>p.join(' ')).join(' L')+'"/>':'';
  overlay+=highlighted.map(([x,y],i)=>'<circle class="ix-tree-mark '+(i===highlighted.length-1?'current':'')+'" cx="'+x+'" cy="'+y+'" r="'+(i===highlighted.length-1?4.4:2.8)+'"/>').join('');
  const total=trie?(nodes.get(result.root)?.totalNodes||nodes.size):nodes.size;
  const nodeBlocks=route.map((id,i)=>{
    const node=nodes.get(id),records=node.recordIndices||[],stock=byStock(rows,records[0]);
    let title=trie?id===result.root?'ROOT':node.label:bt?node.keys.join(' · '):stock?.[field];
    let detail=trie?(id===result.root?'起点':field==='name'?(decodeName(node.prefix)||'编码前缀'):node.prefix):records.map(idx=>field==='name'?rows[idx].code:rows[idx].name).join(' / ');
    return '<li class="ix-route-node '+(id===last?'current':'')+'" data-node="'+id+'"><small>层 '+node.depth+'</small><b>'+esc(title)+'</b><span>'+esc(detail)+'</span></li>';
  }).join('');
  const absent=missing.length?'<li class="ix-route-node absent"><small>分支不存在</small><b>'+esc(missing.at(-1).prefix)+'</b></li>':'';
  return '<div class="ix-scroll-heading">'+(trie?'相关分支概览':'完整树形概览')+'<b>'+nodes.size+(trie?' / '+total:'')+' 个节点</b></div>'+
    '<div class="ix-tree-overview">'+svg('树索引与本次路径',graph+overlay,688,110)+'</div><div class="ix-scroll-heading">访问路径 <b>'+route.length+' 个节点</b></div><div class="ix-path-scroll" tabindex="0" aria-label="完整访问路径，可水平滚动"><ol>'+nodeBlocks+absent+'</ol></div>';
}
function hashDetails(rows,frame,result,index,mode){
  const buckets=result.buckets;
  const probes=result.frames.slice(0,index+1).filter(item=>item.kind==='compare'||item.kind==='empty');
  const slot=frame.kind==='found'?result.hitSlot:(probes.at(-1)?.slot??result.hashIndex);
  const bucket=buckets[slot],members=bucket?.records||[],nonempty=buckets.filter(b=>b.records.length);
  const chain=mode==='hashChain';
  const collision=chain?nonempty.filter(b=>b.records.length>1).length:nonempty.filter(b=>b.probeLength>1).length;
  const maxLength=Math.max(0,...nonempty.map(b=>chain?b.records.length:b.probeLength));
  const display=chain?members.map(id=>({id,slot,active:frame.active?.includes(id)})):probes.map(f=>({id:f.active[0],slot:f.slot,active:f===probes.at(-1)}));
  const chainHtml=display.map(p=>'<li class="'+(p.active?'lit':'')+'"><small>槽 '+p.slot+'</small><b>'+esc(rows[p.id]?.name||'空槽')+'</b></li>').join('');
  return '<div class="ix-square-legend"><span>色阶</span><i></i>1<i></i>2<i></i>3<i></i>4+ <b>'+(chain?'桶内记录':'插入探测长度')+'</b></div><div class="ix-hash-stats"><span>占用桶 <b>'+nonempty.length+' / '+buckets.length+'</b></span><span>'+(chain?'多记录桶':'发生位移的记录')+' <b>'+collision+'</b></span><span>'+(chain?'最长链':'最长成功探测')+' <b>'+maxLength+'</b></span></div>'+
    '<div class="ix-scroll-heading">H(key) = '+result.hashIndex+'<b>'+(chain?'桶内记录链':'实际探测序列')+'</b></div><small class="ix-hash-rule">Σ(byte[i] × i²) mod 397 · UTF-8 字节从 0 编号</small><div class="ix-path-scroll ix-hash-scroll" tabindex="0"><ol>'+chainHtml+(chain?'<li class="ix-null">NULL</li>':!display.length?'<li>起始槽 '+slot+'</li>':'')+'</ol></div>';
}
const NS='http://www.w3.org/2000/svg';
function graphic(name,attributes={}){
  const element=document.createElementNS(NS,name);
  for(const [key,value] of Object.entries(attributes))element.setAttribute(key,value);
  return element;
}
function visitTrail(frames,i,select){
  return frames.slice(0,i+1).filter(f=>f.kind==='compare'||f.kind==='empty').map(select).filter(v=>v!=null&&v>=0);
}
function frameDelay(f,method,speed){
  if(!f)return 600;
  let base=f.kind==='init'?680:f.kind==='found'||f.kind==='notFound'?1250:f.kind==='empty'?950:method==='sequential'?800:method==='trie'?1000:1100;
  return Math.max(f.kind==='compare'?500:360,Math.round(base/speed));
}
function mountSearchStage(stage,rows,result,method,field){
  const end=result.frames.length-1,final=result.frames[end],initial=result.frames[0],tree=['bst','btree','trie'].includes(method);
  const hash=method.startsWith('hash'),binary=method==='binary',chain=method==='hashChain';
  stage.innerHTML=tree?routeMap(rows,final,result,end,method,field):binary?binaryMap(rows,final,result,end):matrix(rows,initial,result,method,0)+(hash?hashDetails(rows,final,result,end,method):'');
  let prev=-1;
  const animations=new Set(),poses=new Map();
  const activeRail=stage.querySelector('.ix-path-scroll,.ix-range-scroll');
  function cancel(){
    for(const a of animations)a.cancel();animations.clear();
    if(activeRail?.scrollTo)activeRail.scrollTo({left:activeRail.scrollLeft,top:activeRail.scrollTop,behavior:'instant'});
  }
  function move(el,x,y,duration,stretch=1,wrap=false){
    if(!el||!Number.isFinite(x)||!Number.isFinite(y))return;
    const target='translate('+x+'px,'+y+'px) scaleX('+stretch+')';
    const source=poses.get(el);
    el.style.transform=target;poses.set(el,target);
    if(!source||source===target||!duration||!el.animate)return;
    const keyframes=wrap?[
      {transform:source,opacity:1},{offset:.35,transform:source,opacity:.15},
      {offset:.36,transform:'translate('+(x-12)+'px,'+y+'px)',opacity:.15},{transform:target,opacity:1}
    ]:[{transform:source},{transform:target}];
    const animation=el.animate(keyframes,{duration,easing:'cubic-bezier(.24,.67,.27,1)',fill:'none'});
    animations.add(animation);animation.onfinish=()=>animations.delete(animation);animation.oncancel=()=>animations.delete(animation);
  }
  function keepInView(el,vertical,motion){
    if(!el||!activeRail)return;
    const outer=activeRail.getBoundingClientRect(),inner=el.getBoundingClientRect();
    if(!outer.width||!inner.width)return;
    const start=vertical?'top':'left',finish=vertical?'bottom':'right',extent=vertical?'height':'width',scroll=vertical?'scrollTop':'scrollLeft';
    if(inner[start]>=outer[start]+1&&inner[finish]<=outer[finish]-1)return;
    const value=activeRail[scroll]+inner[start]-outer[start]-outer[extent]*.26;
    if(activeRail.scrollTo)activeRail.scrollTo({[start]:Math.max(0,value),behavior:motion?'smooth':'instant'});
    else activeRail[scroll]=Math.max(0,value);
  }
  function hide(n,hide){if(n){n.style.visibility=hide?'hidden':'';n.setAttribute('aria-hidden',String(hide));}}
  const cells=Array.from(stage.querySelectorAll('.ix-cell'));
  const cols=hash?25:20,cellW=(716-44-16)/cols,cellH=Math.min(22,(300-14-12)/Math.ceil(cells.length/cols));
  const point=i=>[44+(i%cols+.5)*cellW-1.5,14+(Math.floor(i/cols)+.5)*cellH-1.5];
  const positions=tree?overviewTree(result).positions:null;
  let probe=null,railProbe=null;
  if(cells.length||tree){
    probe=graphic('g',{class:'ix-motion-probe','aria-hidden':'true'});
    probe.append(graphic('circle',{r:tree?6.5:9}),graphic('circle',{r:tree?2.7:3.2,class:'ix-probe-core'}));
    stage.querySelector(tree?'.ix-tree-overview svg':'svg').append(probe);
  }
  const trail=stage.querySelector('.ix-tree-trail');
  const treeNodes=Array.from(stage.querySelectorAll('.ix-route-node[data-node]')),treeDots=Array.from(stage.querySelectorAll('.ix-tree-mark'));
  const matrixStatus=[],buckets=result.buckets||[],railItems=Array.from(stage.querySelectorAll('.ix-hash-scroll li:not(.ix-null)'));
  if(chain&&activeRail){
    railProbe=document.createElement('i');railProbe.className='ix-chain-probe';railProbe.setAttribute('aria-hidden','true');stage.append(railProbe);
  }
  const logs=Array.from(stage.querySelectorAll('.ix-probe'));
  let band=null,loMark=null,hiMark=null,midMark=null,readout=null;
  if(binary){
    const extra=document.createElement('div');extra.className='ix-live-range';
    extra.innerHTML='<div class="ix-live-heading"><b>候选区间</b><span></span></div><svg viewBox="0 0 716 85" role="img" aria-label="当前下界、中点和上界"><path d="M28 44H688" class="ix-bound-baseline"/><rect class="ix-moving-span" x="0" y="36" width="1" height="14"/></svg>';
    stage.prepend(extra);const canvas=extra.querySelector('svg');
    readout=extra.querySelector('span');band=canvas.querySelector('rect');
    function marker(role,text,y,labelY,anchor){
      const group=graphic('g',{class:'ix-bound','data-role':role});
      group.append(graphic('path',{d:'M0 36V'+y}));
      const label=graphic('text',{x:0,y:labelY,'text-anchor':anchor});label.textContent=text;group.append(label);
      canvas.append(group);return group;
    }
    loMark=marker('lo','L',18,15,'end');hiMark=marker('hi','R',18,15,'start');midMark=marker('mid','MID',63,79,'middle');
  }
  let chainAnchor=null,anchorFrame=0;
  function positionChain(ms=0){
    if(!railProbe)return;
    const base=stage.getBoundingClientRect(),focus=chainAnchor?.getBoundingClientRect(),matrix=probe.getBoundingClientRect();
    const origin=focus?.width?focus:matrix,rail=activeRail.getBoundingClientRect();
    hide(railProbe,!base.width||!origin.width||Boolean(focus?.width&&(focus.right<rail.left||focus.left>rail.right)));
    if(origin.width)move(railProbe,origin.left+origin.width*.5-base.left,origin.top+origin.height*.5-base.top,ms);
  }
  function alignChain(){if(!anchorFrame){anchorFrame=window.requestAnimationFrame(()=>{anchorFrame=0;positionChain();});}}
  if(railProbe){activeRail.addEventListener('scroll',alignChain,{passive:true});window.addEventListener('resize',alignChain);}
  let previousSlot=-1;
  function paint(index,duration){
    const f=result.frames[index],motion=duration>0&&index===prev+1;
    if(prev===index)return;
    for(const a of animations)a.cancel();animations.clear();
    const ms=motion?duration:0;
    const history=result.frames.slice(0,index+1);
    if(tree){
      const path=[result.root];
      for(const fr of history)if(fr.kind==='compare'&&positions.has(fr.nodeId)&&fr.nodeId!==path.at(-1))path.push(fr.nodeId);
      const coords=path.map(id=>positions.get(id)).filter(Boolean),last=coords.at(-1);
      if(trail)trail.setAttribute('d',coords.length?'M'+coords.map(p=>p.join(' ')).join(' L'):'');
      treeNodes.forEach((node,i)=>{hide(node,i>=path.length);node.classList.toggle('current',i===path.length-1);});
      treeDots.forEach((dot,i)=>{hide(dot,i>=path.length);dot.classList.toggle('current',i===path.length-1);});
      const absent=stage.querySelector('.ix-route-node.absent');hide(absent,!history.some(frame=>frame.exists===false));
      const title=stage.querySelector('.ix-path-scroll')?.previousElementSibling?.querySelector('b');if(title)title.textContent=path.length+' 个节点';
      if(last)move(probe,...last,ms);
      keepInView(treeNodes[path.length-1],false,motion);
    }else if(binary){
      const previous=history.filter(frame=>frame.kind==='compare'),latest=previous.at(-1);
      const [lo,hi]=latest?.range||[0,rows.length-1],mid=latest?.mid;
      const x=i=>28+660*(i+.5)/rows.length;
      move(band,28+660*lo/rows.length,0,ms,Math.max(2,660*(hi-lo+1)/rows.length));
      move(loMark,x(lo),0,ms);move(hiMark,x(hi),0,ms);hide(midMark,mid==null);
      if(mid!=null)move(midMark,x(mid),0,ms);
      readout.textContent='L '+lo+'  /  MID '+(mid??'—')+'  /  R '+hi;
      logs.forEach((node,i)=>{hide(node,i>=previous.length);node.classList.toggle('active',i===previous.length-1);node.classList.toggle('hit',f.kind==='found'&&i===previous.length-1);});
      const counter=stage.querySelector('.ix-scroll-heading b');if(counter)counter.textContent=previous.length+' 轮';
      keepInView(logs[previous.length-1],true,motion);
    }else{
      const visits=visitTrail(result.frames,index,fr=>hash?fr.slot:fr.active?.[0]);
      const seen=new Set(visits);
      const current=hash?(f.kind==='found'?result.hitSlot:visits.at(-1)??result.hashIndex):(f.kind==='found'?result.found:visits.at(-1));
      cells.forEach((cell,i)=>{
        const status=i===current&&f.kind==='found'?'hit':i===current?'active':seen.has(i)?'visited':hash&&buckets[i]?.records.length?'occupied':'idle';
        if(matrixStatus[i]!==status){cell.setAttribute('class','ix-cell '+status);matrixStatus[i]=status;}
      });
      const start=hash?result.hashIndex:0;
      const at=current>=0?current:start;
      move(probe,...point(at),ms,1,motion&&previousSlot>=0&&at===previousSlot+1&&Math.floor(at/cols)!==Math.floor(previousSlot/cols));
      previousSlot=at;
      if(hash){
        const slot=current>=0?current:result.hashIndex;
        const records=buckets[slot]?.records||[],key=f.active?.[0]??(f.kind==='notFound'?f.visited?.at(-1):null);
        let selected=null;
        railItems.forEach((li,i)=>{
          const isCurrent=chain?records[i]===key:i===visits.length-1;
          hide(li,!chain&&i>=visits.length);
          li.classList.toggle('lit',isCurrent);if(isCurrent)selected=li;
        });
        keepInView(selected,false,motion);
        chainAnchor=selected;positionChain(ms);
      }
    }
    stage.dataset.currentKind=f.kind;prev=index;
    if(motion&&f.kind==='found'){
      const marked=probe?.lastElementChild||midMark;
      if(marked?.animate){
        const pulse=marked.animate([{opacity:.25},{opacity:1},{opacity:.55},{opacity:1}],{duration:ms+230});
        animations.add(pulse);pulse.onfinish=()=>animations.delete(pulse);pulse.oncancel=()=>animations.delete(pulse);
      }
    }
  }
  return {paint,cancel,destroy(){
    cancel();
    if(railProbe){activeRail.removeEventListener('scroll',alignChain);window.removeEventListener('resize',alignChain);}
    if(anchorFrame)window.cancelAnimationFrame(anchorFrame);
  }};
}
function controlIcon(action){
  const paths={reset:'M3 9a7 7 0 1 1 1.8 7.4M3 3v6h6',prev:'M5 4v16m13-16L8 12l10 8z',next:'M19 4v16M6 4l10 8-10 8z',last:'M19 5v14M3 12h12m-5-5 5 5-5 5',play:'M6 4l13 8-13 8z',pause:'M8 4v16m8-16v16'};
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[action]+'"/></svg>';
}
function formatChange(n){return Number.isFinite(n)?(n>0?'+':'')+n.toFixed(2)+'%':'—';}

export function createSearchView(host,{onDate=()=>{},onStock=()=>{},onSort=()=>{},onProfile=null,onSource=()=>{},onLesson=()=>{},onFrame=()=>{}}={}){
  const data=loadData(),stocks=data.stocks, ids=new Map(stocks.map((s,i)=>[s.id,i]));
  const seed=stocks.find(s=>s.code==='300198')||stocks[0];
  let date=DEFAULT_DATE,selectedId=null,field='englishName',algorithm='bst',q=seed?.englishName||'';
  let response=null,step=0,speed=1,timer=0,playing=false,generation=0,alive=true,externalId=null,localPick=null;
  let pauseRevision=0,cacheKey='',bundlePromise=null,bundle=null,lastDrawing=null;
  let scene=null,sceneResponse=null,lastStep=-1,treeLookup=null,currentExplanation=null,phaseTimers=[];
  let quoteMap=new Map(),queryText=q,error='',pending=false,changed=false,signature='';
  const events=new AbortController(),on=(el,name,fn)=>el.addEventListener(name,fn,{signal:events.signal});
  host.innerHTML=`<div class="ix-page">
    <header class="ix-heading"><div><span class="ix-kicker">INDEX OPERATIONS</span><h1>数据查找</h1></div><div class="ix-heading-controls"><span class="ix-universe"><b>${stocks.length}</b> 家公司</span><label>行情日期<select class="ix-date" aria-label="查找行情日期"></select></label></div></header>
    <section class="ix-config"><form class="ix-form"><div class="ix-fields" aria-label="检索字段"><button type="button" data-field="englishName">英文名称 · 课程</button><button type="button" data-field="code">股票代码</button><button type="button" data-field="name">股票简称</button></div><div class="ix-query-line"><input class="ix-input" autocomplete="off" spellcheck="false" aria-label="查找目标" list="ix-stock-list" maxlength="90"><datalist id="ix-stock-list"></datalist><select class="ix-stock-picker" aria-label="展开全部股票" title="选择一只股票" style="width:44px;flex:0 0 44px;min-width:44px"><option value="">▾</option></select><button type="submit" class="ix-run">检索</button></div><small class="ix-key-help"></small></form><label class="ix-method-picker">演算方法<select class="ix-choose" aria-label="演算方法">${methods.map(m=>'<option value="'+m[0]+'">'+m[1]+'</option>').join('')}</select></label><button type="button" class="ix-jump" data-action="contrast">七种方法对比 ↓</button></section>
    <div class="ix-layout"><section class="ix-stage"><div class="ix-stage-heading"><div><span class="ix-kicker ix-method-code"></span><h2 class="ix-map-title"></h2></div><div class="ix-stage-counter"><strong class="ix-counter">00</strong><small>当前比较</small></div></div><div class="ix-operands"><div class="ix-operand-a"><small>目标键</small><b>—</b></div><strong class="ix-relation">·</strong><div class="ix-operand-b"><small>当前键</small><b>—</b></div></div><div class="ix-map"></div><div class="ix-foot-map"><div class="ix-legend-list">${flag('unused','未访问')+flag('past','已访问')+flag('focus','当前')+flag('win','命中')}</div><span class="ix-depth"></span></div></section>
    <aside class="ix-intel"><div class="ix-intel-title"><h2>当前步骤</h2><button type="button" class="ix-source" data-action="source">查看源码</button></div><div class="ix-event" aria-live="polite"><span></span><p></p></div><div class="ix-intel-body"></div></aside></div>
    <footer class="ix-transport"><div class="ix-transport-title"><b>运行轨迹</b><span class="ix-transport-method"></span></div><div class="ix-controls">${[['reset','回到起点'],['prev','上一步'],['play','播放'],['next','下一步'],['last','查看结果']].map(([key,label])=>'<button type="button" class="'+(key==='play'?'ix-play':'')+'" data-action="'+key+'" aria-label="'+label+'" title="'+label+'">'+controlIcon(key)+'</button>').join('')}</div><label class="ix-timeline"><span>演算进度 <b class="ix-step-count"></b></span><input class="ix-scrubber" type="range" min="0" max="1" value="0" aria-label="检索进度"></label><label class="ix-speed-label">速度<select class="ix-speed" aria-label="回放速度"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label></footer>
    <section class="ix-comparison" tabindex="-1"><header><div><span class="ix-kicker">SEARCH BENCHMARK</span><h2>同一目标 · 七种查找</h2></div><b class="ix-target-label"></b></header><p>本次访问数取自当前查询。成功 ASL 是该索引所有记录等概率命中时的平均查找长度。</p><div class="ix-table" role="region" aria-label="同一目标的七种原生查找比较，可横向滚动" tabindex="0"><div class="ix-compare-header"><span>算法</span><span>本次访问数</span><span>成功 ASL</span><span>计数单位</span><span>查询结果</span></div><div class="ix-methods">${methods.map(m=>'<button class="ix-method" data-method="'+m[0]+'" type="button"><span class="ix-method-name"><i>'+m[2]+'</i>'+m[1]+'</span><b data-stat="count">—</b><b data-stat="asl">—</b><span data-stat="unit"></span><span data-stat="match">—</span></button>').join('')}</div></div><p class="ix-compare-note"></p></section>
  </div>`;
  const root=host.querySelector('.ix-page'),$=cls=>root.querySelector(cls);
  const lessonLink=document.createElement('button');lessonLink.type='button';lessonLink.className='lesson-entry';lessonLink.textContent='B 树分裂教学';lessonLink.onclick=()=>onLesson('btree');root.querySelector('.ix-heading-controls').append(lessonLink);
  const input=$('.ix-input'),dateSelect=$('.ix-date'),scrub=$('.ix-scrubber'),stage=$('.ix-map'),event=$('.ix-event');
  dateSelect.replaceChildren(...[...data.dates].reverse().map(d=>new Option(d,d)));
  const stockPicker=$('.ix-stock-picker');
  stockPicker.addEventListener('change',()=>{if(stockPicker.value){input.value=stockPicker.value;input.focus();}stockPicker.value='';});
  function setDate(d){
    if(!data.dates.includes(d))return;
    date=d;dateSelect.value=d;
    quoteMap=new Map(getRows('ALL',date).map(row=>[row.id,row]));signature='';
  }
  function list(){
    $('.ix-choose').value=algorithm;
    $('.ix-fields').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.field===field)));
    $('.ix-methods').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.method===algorithm)));
    $('.ix-key-help').textContent=algorithm==='trie'?(field==='name'?'前缀匹配 · UTF-16 四位编码索引':field==='englishName'?'英文 Trie · 53 标准分支 + 标点扩展（Java）':'前缀匹配 · 可输入代码前几位'):'精确匹配 · 全市场原始记录';
    $('datalist').replaceChildren(...stocks.map(s=>new Option(field==='code'?s.name:s.code,s[field])));
    input.placeholder=field==='englishName'?'输入英文名称或 Trie 前缀':field==='code'?(algorithm==='trie'?'代码前缀，例如 688':'输入六位股票代码'):'输入股票简称';
    stockPicker.replaceChildren(new Option('▾',''),...stocks.map(s=>new Option(s.code+' · '+s.name+' · '+s.englishName,s[field])));
    stockPicker.disabled=!stocks.length;
    input.value=q;
  }
  function cancelMotion(){
    phaseTimers.forEach(clearTimeout);phaseTimers=[];
    scene?.cancel();showDecision();
  }
  function pause(){
    cancelMotion();pauseRevision++;playing=false;clearTimeout(timer);timer=0;
    const btn=$('[data-action="play"]');
    if(btn){btn.innerHTML=controlIcon('play');btn.setAttribute('aria-label','播放');btn.title='播放';}
  }
  function stockAt(f){
    if(!response)return null;
    if(f.kind==='found')return byStock(stocks,localPick??response.found);
    if(f.kind==='notFound'||f.kind==='empty')return null;
    const watched=(f.active||[]).find(i=>i>=0);
    return byStock(stocks,watched)||null;
  }
  function stockPanel(stock,f){
    const reached=!!stock&&f.kind==='found';
    const nextSignature=[stock?.id||'',date,reached,f.kind==='notFound',response?.matches?.length||0].join('|');
    if(nextSignature===signature)return;
    signature=nextSignature;const body=$('.ix-intel-body');
    if(!stock){
      body.innerHTML='<div class="ix-intel-empty"><div class="ix-no-signal" aria-hidden="true"><i></i><i></i><i></i></div><h3>'+(f.kind==='notFound'?'无匹配记录':'等候记录')+'</h3><p>'+(f.kind==='notFound'?'此检索字段中没有匹配的股票。':'访问到股票节点后显示该公司的行情。')+'</p></div>';return;
    }
    const row=quoteMap.get(stock.id),kind=Number.isFinite(row?.changePct)?Math.sign(row.changePct):0;
    let content='<div class="ix-stock-meta"><span>'+esc(stock.code)+'</span><b>'+(reached?'命中记录':'当前候选')+'</b></div><h3>'+esc(stock.name)+'</h3><p class="ix-industry">'+esc(stock.industry)+' / '+esc(stock.industryName)+'</p>';
    if(row){
      content+='<div class="ix-price"><strong>'+Number(row.close).toFixed(2)+'</strong><span class="'+(kind>0?'up':kind<0?'down':'neutral')+'">'+formatChange(row.changePct)+'</span></div><div class="ix-chart-label">收盘价 / 成交量</div><div class="ix-chart">'+detailChart(row.history.slice(-30),date,{width:280,height:138,label:stock.name+' 近 30 条行情'})+'</div><div class="ix-volume"><span>当日成交量</span><b>'+numeric.format(row.volume)+'</b></div>';
    }else content+='<div class="ix-noquote">'+date+' 无当日行情</div>';
    if(reached&&response.matches?.length>1)content+='<label class="ix-match-select">'+response.matches.length+' 条前缀匹配<select aria-label="选择匹配股票">'+response.matches.map(i=>'<option value="'+i+'"'+(i===(localPick??response.found)?' selected':'')+'>'+esc(stocks[i].code+' · '+stocks[i].name)+'</option>').join('')+'</select></label>';
    content+='<div class="ix-intel-actions"><button type="button" data-action="inspect">查看个股</button><button type="button" data-action="sort" '+(!row?'disabled':'')+'>同行业排序</button></div>';
    body.innerHTML=content;
  }
  function explain(f){
    if(!response)return {a:queryText,b:'—',sign:'',action:error||(pending?'正在建立原生索引。':'输入股票代码或简称。')};
    const key=field==='englishName'?'英文名':field==='name'?'简称':'代码',target=queryText,next=response.frames[step+1];
    const nodeId=f.nodeId,node=treeLookup?.get(nodeId),candidate=stocks[f.active?.[0]],observed=candidate?.[field];
    const targetText='目标'+key, defaultInfo={a:target,b:observed||'—',sign:'',action:'',label:targetText,other:'当前'+key};
    if(f.kind==='init'){
      const methodHint={
        sequential:'从原始顺序表下标 0 开始，逐个比较记录。',
        binary:'在按键排列的索引中定位中点，初始范围为 0 至 '+(stocks.length-1)+'。',
        bst:'从二叉排序树根节点开始，目标与节点键的大小关系决定下一条边。',
        btree:'从 B 树根节点开始，按节点中有序的键选择子区间。',
        trie:'从根节点开始，依次读取目标的'+(field==='name'?'十六进制编码位。':'字符。'),
        hashLinear:'H('+target+') = '+response.hashIndex+'，从这个桶开始顺次探测。',
        hashChain:'H('+target+') = '+response.hashIndex+'，进入该桶的记录链。'
      };
      return {...defaultInfo,action:methodHint[algorithm]};
    }
    if(f.kind==='found'){
      const hit=stocks[response.found],trie=algorithm==='trie';
      return {...defaultInfo,b:hit?.[field],sign:trie?'前缀':'=',action:trie?'前缀「'+target+'」匹配 '+response.matches.length+' 条记录。':'命中 '+hit.name+'（'+hit.code+'）。本次查找结束。'};
    }
    if(f.kind==='empty')return {...defaultInfo,b:'空槽 '+f.slot,sign:'∅',action:'探测到空槽 '+f.slot+'，此后不会出现目标。'};
    if(f.kind==='notFound')return {...defaultInfo,b:'未命中',sign:'∅',action:'本次原生查找结束，未找到「'+target+'」。'};
    if(algorithm==='trie'){
      const encoded=field==='name'?hexName(target):target;
      const symbol=encoded[f.charIndex]||'—',which=field==='name'?'编码位':'字符';
      const found=f.exists!==false;
      return {label:'目标第 '+(f.charIndex+1)+' '+which,a:symbol,other:'当前分支',b:found?(node?.label||symbol):'不存在',sign:found?'=':'∅',
        action:found?(next?.kind==='found'?'目标前缀已全部读取，收集此节点以下的匹配记录。':'已匹配前缀 '+f.prefix+'，接着读取第 '+(f.charIndex+2)+' '+which+'。'):'没有标记「'+symbol+'」的子边，查找结束。'};
    }
    if(algorithm==='btree'){
      const keys=node?.keys||[],pos=f.keyPosition??0,match=keys[pos]===target;
      const relation=match?'目标等于第 '+(pos+1)+' 个键':pos===0?'目标小于 '+keys[0]:pos===keys.length?'目标大于 '+keys.at(-1):keys[pos-1]+' < 目标 < '+keys[pos];
      return {...defaultInfo,other:'节点键',b:keys.join(' ｜ '),sign:match?'=':'分区',action:relation+'。'+(match?'在本节点命中。':next?.kind==='compare'?'沿第 '+(pos+1)+' 条子边继续。':'该方向没有子节点，查找结束。')};
    }
    const same=target===observed;
    if(algorithm==='binary'||algorithm==='bst'){
      const left=next?.kind==='compare'?(algorithm==='bst'?node?.left===next.nodeId:next.range[1]<f.mid):compareKeys(target,observed)<0;
      const sign=same?'=':left?'<':'>';
      const action=same?'两个键相等，命中当前记录。':algorithm==='binary'
        ?('目标'+(left?'小于':'大于')+'中点键，'+(next?.kind==='compare'?'保留'+(left?'左':'右')+'半区 ['+next.range.join(', ')+']。':'候选区间已空。'))
        :('目标'+(left?'小于':'大于')+'节点键，'+(next?.kind==='compare'?'沿'+(left?'左':'右')+'边进入 '+stocks[next.active[0]]?.[field]+'。':(left?'左':'右')+'孩子为空。'));
      return {...defaultInfo,other:algorithm==='binary'?'中点 '+f.mid:'节点键',sign,action};
    }
    let action;
    if(same)action='两个键相等，命中 '+candidate.name+'。';
    else if(algorithm==='sequential')action=next?.kind==='compare'?'两个键不同，移向顺序表下标 '+next.active[0]+'。':'已比较最后一条记录，查找结束。';
    else if(algorithm==='hashLinear')action='槽 '+f.slot+' 中的键不同，'+(next?.slot>=0?'沿探测序列移至槽 '+next.slot+'。':'已检查完整个探测范围。');
    else action='桶 '+f.slot+' 内的键不同，'+(next?.kind==='compare'?'沿链指针访问 '+stocks[next.active[0]]?.[field]+'。':'已到链尾，查找结束。');
    return {...defaultInfo,sign:same?'=':'≠',action};
  }
  function compareKeys(a,b){
    // std::string compares the UTF-8 bytes in the native search implementation.
    const encoder=new TextEncoder(),left=encoder.encode(String(a)),right=encoder.encode(String(b));
    for(let i=0;i<Math.min(left.length,right.length);i++)if(left[i]!==right[i])return left[i]-right[i];
    return left.length-right.length;
  }
  function showDecision(){
    root.dataset.motionPhase='decision';
    if(currentExplanation)event.querySelector('p').textContent=currentExplanation.action;
  }
  function showExplanation(f,animate,ms){
    currentExplanation=explain(f);
    const info=currentExplanation;
    const label=event.querySelector('span'),message=event.querySelector('p');
    label.textContent=error?'输入提示':pending?'构建索引':frameLabel[f.kind]||'检索中';
    $('.ix-operand-a small').textContent=info.label||'目标';
    $('.ix-operand-b small').textContent=info.other||'当前记录';
    $('.ix-operand-a b').textContent=info.a??'—';
    $('.ix-operand-b b').textContent=info.b??'—';
    const symbol=$('.ix-relation');symbol.textContent=info.sign||'·';
    if(!animate||f.kind!=='compare'){showDecision();return;}
    root.dataset.motionPhase='locate';
    message.textContent='定位'+(info.other||'当前记录')+'「'+(info.b??'—')+'」。';
    phaseTimers.push(setTimeout(()=>{
      root.dataset.motionPhase='compare';
      message.textContent='比较「'+info.a+'」与「'+info.b+'」。';
    },ms));
    phaseTimers.push(setTimeout(showDecision,Math.round(frameDelay(f,algorithm,speed)*.58)));
  }
  function draw(advance=false){
    const m=meta.get(algorithm),f=response?.frames[step]||{kind:'init',comparisons:0,visited:[],active:[]},end=response?response.frames.length-1:0;
    $('.ix-method-code').textContent='INDEX / '+m[2];$('.ix-map-title').textContent=m[3];$('.ix-counter').textContent=pad(f.comparisons||0);
    $('.ix-stage-counter small').textContent=algorithm==='trie'?(field==='name'?'累计编码位比较':'累计字符比较'):algorithm==='btree'?'累计节点访问':'累计比较';
    $('.ix-transport-method').textContent=m[1]+' · '+(field==='englishName'?'英文名':field==='name'?'简称':'代码');
    $('.ix-depth').textContent=response?'成功 ASL  '+response.asl.toFixed(2)+(field==='name'&&algorithm==='trie'?' · 编码位':''):'';
    const isNew=sceneResponse!==response;
    if(isNew){cancelMotion();scene?.destroy();sceneResponse=response;lastStep=-1;scene=null;treeLookup=null;}
    if(response&&!scene){
      scene=mountSearchStage(stage,stocks,response,algorithm,field);
      if(['bst','btree','trie'].includes(algorithm))treeLookup=overviewTree(response).nodes;
    }
    const continuous=advance&&!isNew&&lastStep+1===step&&!window.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
    const ms=continuous?Math.max(145,Math.min(330,Math.round(frameDelay(f,algorithm,speed)*.31))):0;
    if(response){scene.paint(step,ms);}else{
      const text=error||(pending?'正在构建原生索引…':'请输入检索目标');
      if(stage.textContent!==text)stage.innerHTML='<div class="ix-empty">'+esc(text)+'</div>';
    }
    if(isNew||step!==lastStep||f!==lastDrawing){
      phaseTimers.forEach(clearTimeout);phaseTimers=[];
      showExplanation(f,continuous,ms);lastDrawing=f;lastStep=step;
    }
    scrub.max=end;scrub.value=step;scrub.style.setProperty('--progress',percent(step,end)+'%');scrub.disabled=!response;
    $('.ix-step-count').textContent=pad(step)+' / '+pad(end);
    root.querySelectorAll('[data-action]').forEach(b=>{const a=b.dataset.action;if(['prev','reset'].includes(a))b.disabled=!response||step===0;else if(['next','last'].includes(a))b.disabled=!response||step>=end;else if(a==='play')b.disabled=!response||!end;});
    const play=$('[data-action="play"]');play.innerHTML=controlIcon(playing?'pause':'play');play.setAttribute('aria-label',playing?'暂停':'播放');play.title=playing?'暂停':'播放';
    stockPanel(stockAt(f),f);
    if(response)onFrame({id:algorithm,stage:f.sourceFocus||f.stage||f.phase||f.kind,frame:f,step});
  }
  function play(){
    if(!response||response.frames.length<2||host.hidden||document.hidden||document.querySelector('dialog[open]:not([data-docked="true"])'))return;
    if(playing){pause();return;}
    if(step>=response.frames.length-1){step=0;localPick=null;}
    playing=true;draw();schedule();
  }
  function schedule(){
    clearTimeout(timer);if(!playing||!alive||!response)return;
    timer=setTimeout(()=>{
      if(!alive||!playing||!response)return;
      if(host.hidden||document.hidden||document.querySelector('dialog[open]:not([data-docked="true"])')){pause();return;}
      if(step<response.frames.length-1)step++;
      if(step>=response.frames.length-1)playing=false;
      draw(true);
      if(playing)schedule();
    },frameDelay(response.frames[step],algorithm,speed));
  }
  function go(index,continuous=false){
    pause();if(!response)return;
    step=Math.max(0,Math.min(index,response.frames.length-1));localPick=null;draw(continuous);
  }
  function metrics(method){
    if(method==='trie')return field==='englishName'?'英文字符（Java）':field==='name'?'十六进制编码位':'代码字符';
    if(method==='btree')return 'B 树节点';
    if(method==='bst')return '树节点';
    if(method==='hashLinear')return '占用槽的键';
    if(method==='hashChain')return '链中记录';
    return '记录的键';
  }
  function compareTable(){
    $('.ix-target-label').textContent=(field==='englishName'?'英文名':field==='name'?'简称':'代码')+' / '+(queryText||'—');
    $('.ix-compare-note').textContent=(field==='name'?'名称字典树按 UTF-16 编码单元展开，每单元对应四个十六进制编码位。':field==='englishName'?'英文 Trie 由 Java 的 53 标准分支及标点兼容分支执行，其余六种由 C++ 执行；ASL 按原始名称计算。':'代码字典树逐字符检查。')+'字典树接受前缀；其余方法精确匹配。';
    $('.ix-methods').querySelectorAll('[data-method]').forEach(button=>{
      const key=button.dataset.method,raw=bundle?.get(key);
      button.setAttribute('aria-pressed',String(key===algorithm));
      const set=(part,value)=>button.querySelector('[data-stat='+part+']').textContent=value;
      set('unit',metrics(key));set('count',raw?.comparisons??'—');set('asl',Number.isFinite(raw?.asl)?raw.asl.toFixed(2):'—');
      let label=pending?'计算中':'—';
      if(raw?.error)label='计算失败';
      else if(raw)label=raw.found<0?'未命中':key==='trie'?'前缀命中 '+raw.matches.length:'命中';
      set('match',label);button.dataset.hit=String(raw?.found>=0);
    });
  }
  function requestBundle(target,queryField){
    const signature=queryField+'|'+target;
    if(bundlePromise&&cacheKey===signature)return bundlePromise;
    cacheKey=signature;
    const plain=stocks.map(s=>s[queryField]);
    bundlePromise=Promise.all(methods.map(async ([key])=>{
      const hex=key==='trie'&&queryField==='name';
      try{
        const request={type:'search',algorithm:key,keys:hex?plain.map(hexName):plain,target:hex?hexName(target):target};
        const r=key==='trie'&&queryField==='englishName'?await fetch('/api/course/trie',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)}).then(async r=>{if(!r.ok)throw Error('英文 Trie 服务不可用');return r.json();}):await window.NativeEngine.run(request);
        if(r.error||!r.frames?.length)throw Error(r.error||'原生索引没有返回轨迹');
        return [key,r];
      }catch(e){return [key,{error:e.message||String(e)}];}
    })).then(entries=>new Map(entries));
    return bundlePromise;
  }
  async function run({finish=false,autoplay=false}={}){
    pause();const ticket=++generation,requestedPlayback=pauseRevision;
    q=input.value.trim();queryText=q;changed=false;localPick=null;response=null;step=0;signature='';error='';pending=false;bundle=null;
    if(!q)error='请输入'+(field==='englishName'?'英文名称。':field==='name'?'股票简称。':'股票代码。');
    else if(field==='code'&&!/^\d{1,6}$/.test(q))error='代码由 1 到 6 位数字组成，精确匹配请使用完整代码。';
    if(error){compareTable();draw();return;}
    pending=true;compareTable();draw();
    const data=await requestBundle(q,field);
    if(!alive||ticket!==generation)return;
    bundle=data;pending=false;const raw=data.get(algorithm);
    if(raw.error)error=raw.error;
    else{response=raw;step=finish?raw.frames.length-1:0;}
    compareTable();draw();
    let complete=host.querySelector('.course-search-results');if(!complete){complete=document.createElement('section');complete.className='course-search-results';root.querySelector('.ix-config').after(complete);}complete.replaceChildren();const heading=document.createElement('h2');heading.textContent='查找结果 · '+(response?.matches?.length||0)+' 条匹配 · 成功 ASL '+(response?.asl?.toFixed(2)??'—');complete.append(heading);
    for(const index of response?.matches||[]){const stock=stocks[index];if(!stock)continue;const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=stock.code+' '+stock.name+' · '+stock.englishName+' · 完整资料与历史行情';details.append(summary);details.ontoggle=()=>{if(details.open&&!details.querySelector('pre')){const pre=document.createElement('pre');pre.style.cssText='max-height:450px;overflow:auto;white-space:pre-wrap';pre.textContent=JSON.stringify(getProfile(stock.id),null,2);details.append(pre);}};complete.append(details);}
    if(response&&autoplay&&requestedPlayback===pauseRevision)play();
  }
  function useMethod(method){
    if(method===algorithm&&!changed)return;algorithm=method;
    q=input.value.trim();list();run({finish:true});
  }
  function useField(next){
    if(next===field)return;
    const existing=stocks.find(s=>s[field]===input.value.trim())||byStock(stocks,response?.found)||seed;
    field=next;q=existing?.[field]||'';list();run({finish:true});
  }
  on(root,'click',e=>{
    const b=e.target.closest('button');if(!b||!root.contains(b)||b.disabled)return;
    if(b.dataset.method){useMethod(b.dataset.method);$('.ix-stage').scrollIntoView?.({block:'start'});return;}
    if(b.dataset.field){useField(b.dataset.field);return;}
    if(b.dataset.action==='source'&&field==='englishName'&&algorithm==='trie'){window.open('/source/course-EnglishTrie.java','_blank');return;}
    const a=b.dataset.action;if(!a)return;
    if(a==='contrast'){const bench=$('.ix-comparison');bench.focus({preventScroll:true});bench.scrollIntoView?.({block:'start'});return;}
    if(a==='source'){const f=response?.frames[step];onSource({id:algorithm,stage:f?.sourceFocus||f?.stage||f?.phase||f?.kind,frame:f,step});return;}
    if(a==='play'){if(changed)run({autoplay:true});else play();return;}
    if(a==='reset')go(0);if(a==='prev')go(step-1);if(a==='next')go(step+1,true);if(a==='last')go(response.frames.length-1);
    if(a==='inspect'||a==='sort'){
      const s=stockAt(response?.frames[step]||{});if(!s)return;pause();
      const context={industry:s.industry,selectedId:s.id,date};
      if(a==='inspect'){onStock(s.id);if(onProfile)onProfile(context);}else onSort(context);
    }
  });
  on(root,'change',e=>{
    if(e.target===$('.ix-choose')){useMethod(e.target.value);return;}
    if(e.target===dateSelect){setDate(e.target.value);draw();onDate(date);return;}
    if(e.target===$('.ix-speed')){cancelMotion();speed=Number(e.target.value);schedule();return;}
    if(e.target.matches('.ix-match-select select')){localPick=Number(e.target.value);onStock(stocks[localPick].id);draw();}
  });
  on($('.ix-form'),'submit',e=>{e.preventDefault();run({autoplay:true});});
  on(input,'input',()=>{changed=true;pause();});
  on(scrub,'input',()=>go(Number(scrub.value)));
  function update(params={}){
    if(!alive)return;
    if(params.date&&params.date!==date)setDate(params.date);
    if(params.selectedId&&ids.has(params.selectedId)&&params.selectedId!==externalId){
      externalId=params.selectedId;selectedId=params.selectedId;
      const s=stocks[ids.get(selectedId)];
      if(s[field]!==input.value.trim()||s[field]!==q){q=s[field];input.value=q;run({finish:true});return;}
    }
    draw();
  }
  on(document,'keydown',e=>{
    if(e.target.closest?.('.ix-path-scroll,.ix-range-scroll,.ix-table'))return;
    if(host.hidden||document.hidden||document.querySelector('dialog[open]:not([data-docked="true"])')||e.altKey||e.ctrlKey||e.metaKey||e.repeat||/INPUT|SELECT|TEXTAREA|BUTTON|A/.test(e.target.tagName)||!response)return;
    if(e.code==='Space'){e.preventDefault();play();}
    if(e.code==='ArrowLeft'){e.preventDefault();go(step-1);}
    if(e.code==='ArrowRight'){e.preventDefault();go(step+1,true);}
  });
  const motionPreference=window.matchMedia?.('(prefers-reduced-motion:reduce)');
  if(motionPreference?.addEventListener)on(motionPreference,'change',e=>{if(e.matches)cancelMotion();});
  on(document,'visibilitychange',()=>{if(document.hidden)pause();});
  setDate(date);list();run({finish:true});
  return {update,pause,destroy(){alive=false;generation++;pause();scene?.destroy();events.abort();host.replaceChildren();}};
}
