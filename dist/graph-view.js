import {loadResearchData, getHistory, getQuote} from './research-data.js';
import {createCandleChart} from './candle-chart.js';
import {createGraphText} from './graph-text.js';
import {createSpatialLayout,projectSpatialLayout,unprojectSpatialPoint} from './graph-layout.js';

const DEFAULT_HOPS=2,DEFAULT_CAP=48;
const homeAngle=()=>({yaw:-.26,pitch:.21});

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short = (value,n) => { const chars=Array.from(value||''); return chars.length>n?chars.slice(0,n-1).join('')+'…':value; };
const fold = value => String(value||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
const color = {'股票简称':'#e4ee9c','机构':'#8dd8bd','上市交易所':'#ebb982','行业编码':'#80bfc4','行业大类':'#86cba8','行业二级类':'#6cd8ad','省份':'#afbbec','城市':'#a4bdeb','地址':'#aab6a2','主营业务':'#d6cb8b'};
const options = values => values.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
const svgNS='http://www.w3.org/2000/svg';
const svg=(tag,attrs={})=>{const node=document.createElementNS(svgNS,tag);for(const [key,val] of Object.entries(attrs))node.setAttribute(key,val);return node;};
const elText=(tag,attrs,text)=>{const el=svg(tag,attrs);el.textContent=text;return el;};
const format = value => Number(value||0).toLocaleString('zh-CN');
function pickerMarkup(role,title){
  return '<form class="gx-picker" data-picker="'+role+'"><label>'+title+'<input type="search" placeholder="名称 / 代码 / ID" autocomplete="off" aria-autocomplete="list" role="combobox" aria-expanded="false"></label><button type="submit">'+(role==='center'?'定位':'查找路径')+'</button><div class="gx-hits" role="listbox" hidden></div></form>';
}
function createPicker(form, entities, accept, announce) {
  const inp=form.querySelector('input'),box=form.querySelector('[role=listbox]'),abort=new AbortController(),opts={signal:abort.signal};
  let matches=[],cursor=-1,max=12,focusTimer,query='';
  const close=()=>{box.hidden=true;inp.setAttribute('aria-expanded','false');cursor=-1;};
  box.id='gx-hits-'+form.dataset.picker;inp.setAttribute('aria-controls',box.id);
  function rank(v,q){return v.key===q||v.idKey===q||v.code===q?0:v.key.startsWith(q)||v.code?.startsWith(q)?1:v.key.includes(q)||v.idKey.includes(q)?2:-1;}
  function draw(){
    if(!query||!matches.length){box.innerHTML='<span class="gx-nohit">没有匹配的实体</span>';box.hidden=!query;inp.setAttribute('aria-expanded',String(!!query));return;}
    box.innerHTML=matches.slice(0,max).map((x,i)=>'<button type="button" role="option" aria-selected="'+(cursor===i)+'" data-id="'+esc(x.id)+'"><span>'+esc(short(x.name,27))+'</span><small>'+esc(x.type)+'</small></button>').join('')+
    (matches.length>max?'<button type="button" class="gx-morehits" data-more>继续显示 · '+max+' / '+matches.length+'</button>':'');
    box.hidden=false;inp.setAttribute('aria-expanded','true');
  }
  function search(){
    query=fold(inp.value);cursor=-1;max=12;matches=query?entities.map(x=>({x,r:rank(x,query)})).filter(o=>o.r>=0).sort((a,b)=>a.r-b.r).map(o=>o.x):[];draw();
  }
  function choose(e){if(!e)return;inp.value=e.name;close();accept(e.id);}
  inp.addEventListener('input',search,opts);inp.addEventListener('focus',()=>{clearTimeout(focusTimer);if(inp.value)search();},opts);
  form.addEventListener('focusout',()=>{clearTimeout(focusTimer);focusTimer=setTimeout(()=>{if(!form.contains(document.activeElement))close();},100);},opts);
  inp.addEventListener('keydown',evt=>{if(evt.key==='Escape'){close();return;}if(!['ArrowUp','ArrowDown'].includes(evt.key)||!matches.length)return;
    evt.preventDefault();cursor=Math.min(matches.length-1,Math.max(0,cursor+(evt.key==='ArrowDown'?1:-1)));max=Math.max(max,cursor+1);draw();box.querySelector('[aria-selected=true]')?.scrollIntoView?.({block:'nearest'});},opts);
  box.addEventListener('click',evt=>{const b=evt.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-more')){max+=30;draw();return;}choose(matches.find(x=>x.id===b.dataset.id));},opts);
  form.addEventListener('submit',evt=>{evt.preventDefault();if(query!==fold(inp.value))search();if(!matches.length){announce('请输入库内实体的名称、股票代码或 ID');return;}choose(matches[Math.max(0,cursor)]);},opts);
  return {set(v){inp.value=v;query='';matches=[];close();},close,destroy(){clearTimeout(focusTimer);abort.abort();}};
}

function arrange(records,center,pathNodes) {
  const pos=new Map(),cx=490,cy=262;
  if(pathNodes?.length){
    const count=pathNodes.length,span=Math.min(770,Math.max(215,(count-1)*190));
    pathNodes.forEach((id,i)=>pos.set(id,[count===1?cx:cx-span/2+span*i/(count-1),cy+(count>2&&i%2?-39:0)]));return pos;
  }
  const levels=new Map(records.map(x=>[x.id,x])),children=new Map();
  for(const r of records){if(r.id===center)continue;const p=levels.has(r.parentId)?r.parentId:center;
    if(!children.has(p))children.set(p,[]);children.get(p).push(r.id);}
  pos.set(center,[cx,cy]);const first=children.get(center)||[],depthTwo=records.some(r=>r.depth>1);
  if(!depthTwo&&first.length>35){
    let index=0,ring=0;
    while(index<first.length){const count=Math.min(32+ring*16,first.length-index),rx=228+ring*95,ry=118+ring*51;
      for(let i=0;i<count;i++){const a=-Math.PI/2+2*Math.PI*(i+.5*(ring%2))/count;pos.set(first[index+i],[cx+Math.cos(a)*rx,cy+Math.sin(a)*ry]);}
      index+=count;ring++;}
    return pos;
  }
  const fill=first.map(id=>Math.max(1,Math.sqrt((children.get(id)||[]).length)*.87)),weight=fill.reduce((a,b)=>a+b,0)||1;
  let angle=-Math.PI/2-Math.PI*fill[0]/weight;
  first.forEach((id,i)=>{
    const sweep=2*Math.PI*fill[i]/weight,a=angle+sweep/2;
    const rx=depthTwo?177:Math.max(265,Math.min(378,190+first.length*11)),ry=depthTwo?94:Math.max(145,Math.min(184,105+first.length*7));
    pos.set(id,[cx+Math.cos(a)*rx,cy+Math.sin(a)*ry]);const second=children.get(id)||[];
    second.forEach((child,j)=>{const arc=a+(j-(second.length-1)/2)*Math.min(.23,sweep*.84/Math.max(1,second.length));const band=Math.floor(j/32);
      pos.set(child,[cx+Math.cos(arc)*(386+band*65),cy+Math.sin(arc)*(195+band*33)]);});angle+=sweep;
  });return pos;
}
// Settle a bounded spring layout once. The animation interpolates the settled
// coordinates, so an idle graph, a hidden tab and reduced motion cost no frames.
function settleNetwork(anchors,edges,center,compact) {
  const particles=new Map(),cell=compact?68:108;
  let index=0;
  for(const [id,[x,y]] of anchors){
    const angle=index++*2.399963,hub=id===center;
    particles.set(id,{id,x:hub?x:x+Math.cos(angle)*21,y:hub?y:y+Math.sin(angle)*17,
      tx:hub?x:x+Math.sin(angle)*45,ty:hub?y:y+Math.cos(angle)*30,vx:0,vy:0,hub});
  }
  const pairs=edges.map(e=>[particles.get(e.source),particles.get(e.target)]).filter(([a,b])=>a&&b);
  const nodes=[...particles.values()];
  for(let tick=0;tick<(nodes.length>180?24:65);tick++){
    const grid=new Map();
    for(const n of nodes){
      const gx=Math.floor(n.x/cell),gy=Math.floor(n.y/cell);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        for(const m of grid.get((gx+dx)+','+(gy+dy))||[]){
          const x=n.x-m.x,y=n.y-m.y,d=Math.max(.5,Math.hypot(x,y));
          if(d>=cell)continue;
          const repel=(cell-d)*.13/d;
          n.vx+=x*repel;n.vy+=y*repel;m.vx-=x*repel;m.vy-=y*repel;
        }
      }
      const key=gx+','+gy;
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(n);
    }
    for(const [a,b] of pairs){
      const x=b.x-a.x,y=b.y-a.y,d=Math.max(1,Math.hypot(x,y));
      const pull=(d-(a.hub||b.hub?(compact?115:167):(compact?70:105)))*.025/d;
      a.vx+=x*pull;a.vy+=y*pull;b.vx-=x*pull;b.vy-=y*pull;
    }
    for(const n of nodes){
      if(n.hub){n.vx=n.vy=0;continue;}
      n.vx=(n.vx+(n.tx-n.x)*.022)*.67;n.vy=(n.vy+(n.ty-n.y)*.028)*.67;
      n.x+=n.vx;n.y+=n.vy;
    }
  }
  return new Map(nodes.map(n=>[n.id,[n.x,n.y]]));
}

export function createGraphView(host,{onStock=()=>{},onProfile=()=>{},onSource=()=>{},onFrame=()=>{}}={}){
  const data=loadResearchData(),entities=data.entities,triples=data.triples;
  const byId=new Map(entities.map(x=>[x.id,x])),byEdge=new Map(triples.map(x=>[x.id,x])),stocks=new Map(data.stocks.map(x=>[x.id,x]));
  const incident=new Map(entities.map(e=>[e.id,[]]));triples.forEach(e=>{incident.get(e.source)?.push(e);incident.get(e.target)?.push(e);});
  const indexed=entities.map(x=>({...x,key:fold(x.name),idKey:fold(x.id),code:stocks.get(x.id)?.code||''}));
  const types=[...new Set(entities.map(x=>x.type))],relations=[...new Set(triples.map(x=>x.relation))];
  const root=document.createElement('section');root.className='gx-view';host.replaceChildren(root);
  root.innerHTML=`
    <header class="gx-head"><div><div class="gx-eyebrow"><i></i> RESEARCH / KNOWLEDGE GRAPH</div><h1>知识图谱</h1></div><div class="gx-totals"><span><b>${format(entities.length)}</b> 个实体</span><span><b>${format(triples.length)}</b> 条三元组</span></div></header>
    <nav class="gx-tabs" aria-label="知识图谱工作区"><button type="button" data-tab="recommend" aria-pressed="false">股票推荐</button><button type="button" data-tab="graph" aria-pressed="true">关系探索</button><button type="button" data-tab="text" aria-pressed="false">文本分析</button></nav>
    <div class="gx-graph">
      <div class="gx-controls">${pickerMarkup('center','中心实体')}<label>探索深度<select data-field="hops"><option value="1">一跳邻域</option><option value="2" selected>两跳邻域</option></select></label><details class="gx-filters"><summary>筛选</summary><div><label>关系<select data-field="rel"><option value="">全部关系</option>${options(relations)}</select></label><label>节点类型<select data-field="type"><option value="">全部类型</option>${options(types)}</select></label></div></details><button type="button" class="gx-path-toggle" data-action="path-toggle" aria-expanded="false">⌁　最短路径</button></div>
      <div class="gx-path-tools" hidden><div><span>路径起点</span><b class="gx-path-start"></b></div><span class="gx-path-arrow">⟶</span>${pickerMarkup('target','路径终点')}<button type="button" data-action="exit-path">返回邻域</button><p>在当前关系过滤下按无向边计算最少跳数。三元组保留原始方向。</p></div>
      <div class="gx-message" role="status" aria-live="polite"></div>
      <div class="gx-main"><article class="gx-canvas-panel"><header class="gx-panel-head"><div class="gx-stage-heading"><strong class="gx-stage-focus"></strong><span class="gx-stage-title">实体邻域</span></div><span class="gx-stage-count"></span><div class="gx-layout" role="group" aria-label="图谱布局"><button type="button" data-layout="spatial" aria-pressed="true">空间</button><button type="button" data-layout="force" aria-pressed="false">力导向</button><button type="button" data-layout="radial" aria-pressed="false">放射</button></div></header>
       <div class="gx-diagram"><svg class="gx-svg" viewBox="0 0 980 600" preserveAspectRatio="xMidYMid meet" aria-label="股票知识图谱。选择节点或关系查看原始记录。" role="group" tabindex="0"><defs><marker id="gx-direction" viewBox="0 0 8 8" markerWidth="5" markerHeight="5" refX="7" refY="4" orient="auto"><path d="M1 1 7 4 1 7" fill="none" stroke="currentColor" stroke-width="1.3"/></marker></defs><g class="gx-world"><g class="gx-links"></g><g class="gx-points"></g><g class="gx-label-guides" aria-hidden="true" pointer-events="none"></g></g></svg>
        <div class="gx-legend" aria-label="节点图例"></div><div class="gx-zoom" role="group" aria-label="图谱缩放"><button type="button" data-action="minus" aria-label="缩小图谱">−</button><button type="button" data-action="reset" title="复位视角和节点位置">100%</button><button type="button" data-action="plus" aria-label="放大图谱">＋</button></div><div class="gx-orbit-controls" role="group" aria-label="空间视角"><button type="button" data-action="orbit-left" title="向左旋转" aria-label="向左旋转">↶</button><button type="button" data-action="orbit-right" title="向右旋转" aria-label="向右旋转">↷</button><button type="button" data-action="tilt-up" title="抬高视角" aria-label="抬高视角">↑</button><button type="button" data-action="tilt-down" title="降低视角" aria-label="降低视角">↓</button></div></div>
       <div class="gx-gesture"></div>
       <footer class="gx-canvas-foot"><span class="gx-caption"></span><button type="button" data-action="more" hidden>再展开 24 个</button><button class="gx-code" data-action="source" type="button">⌘　查看 C++</button></footer></article>
       <aside class="gx-inspector"></aside></div>
      <section class="gx-evidence"><header><div class="gx-eyebrow">EVIDENCE</div><h2 class="gx-evidence-title">三元组证据</h2><span class="gx-evidence-count"></span></header><div class="gx-ledger"></div><button type="button" data-action="more-evidence" hidden>显示更多证据</button></section>
    </div><div class="gx-text" hidden></div><dialog class="gx-chart-dialog" aria-labelledby="gx-chart-title"><header><h2 id="gx-chart-title"></h2><button type="button" data-action="close-chart" aria-label="关闭 K 线">关闭</button></header><div class="gx-chart-slot"></div></dialog>`;
  const $=s=>root.querySelector(s),abort=new AbortController(),listen=(el,evt,fn,more={})=>el.addEventListener(evt,fn,{signal:abort.signal,...more});
  const state={center:'',selected:'',edge:'',layout:'spatial',target:'',rel:'',type:'',hops:DEFAULT_HOPS,cap:DEFAULT_CAP,rows:8,date:null,industry:null,mode:'graph',path:null,expand:null};
  let seq=0,pending=false,alive=true,lastPositions=new Map(),evidence=[],graphResult=null,drag=null,movedUntil=0,camera={k:1,x:0,y:0},lastExternal='';
  const neighborCache=new Map(),pendingNeighbors=new Set(),failedNeighbors=new Set(),pins=new Map();
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let motionFrame=0,poseFrame=0,poseGoal=null,suspended=false,deferred=false,imposedRelation=false,hovered=null,explicitFocus=false,layoutTarget=null,currentEdges=[],edgeViews=new Map(),nodeViews=new Map(),chart=null;
  let textView=null,narrow=false,viewportWidth=980,viewportHeight=600;
  const spatialPins=new Map(),materials=new Map();
  let labelAnchors=new Set(),overlayBoxes=[],angle=homeAngle(),spatialModel=null,projection=null,projectedEdges=new Map(),nodePaintOrder='',edgePaintOrder='';
  const defs=$('.gx-svg defs');
  for(const [index,type] of types.entries()){
    const id='gx-material-'+index,g=svg('radialGradient',{id,cx:'32%',cy:'25%',r:'82%',fx:'29%',fy:'21%'});
    for(const [offset,fill] of [['0%','#f2f2d8'],['28%',color[type]||'#b8cfae'],['70%','#3b504a'],['100%','#121e20']])g.append(svg('stop',{offset,'stop-color':fill}));
    defs.append(g);materials.set(type,'url(#'+id+')');
  }
  function clearPins(){pins.clear();spatialPins.clear();}

  const notify=(msg='')=>{$('.gx-message').textContent=msg;};
  const run=req=>window.NativeEngine.run(req);
  const nativeInput={entities:entities.map(({id,name,type})=>({id,name,type})),triples:triples.map(({id,source,target,relation})=>({id,source,target,relation}))};
  function clearImposedRelation(){
    if(!imposedRelation)return;
    imposedRelation=false;state.rel='';$('[data-field=rel]').value='';
    $('.gx-path-tools').hidden=true;$('[data-action=path-toggle]').setAttribute('aria-expanded','false');
  }
  function centerOn(id){if(!byId.has(id))return;clearImposedRelation();state.center=id;state.selected=id;state.rows=8;state.cap=DEFAULT_CAP;state.path=null;state.target='';state.edge='';clearPins();
    centerPicker.set(byId.get(id).name);targetPicker.set('');resetCamera();if(stocks.has(id))onStock(id);void fetchGraph();}
  const centerPicker=createPicker($('[data-picker=center]'),indexed,centerOn,notify);
  const targetPicker=createPicker($('[data-picker=target]'),indexed,id=>{state.target=id;state.path=null;state.rows=8;state.selected=state.center;state.edge='';clearPins();resetCamera();void fetchGraph();},notify);
  function setBusy(busy){
    $('.gx-main').setAttribute('aria-busy',String(busy));
    for(const panel of ['.gx-diagram','.gx-inspector','.gx-ledger'])$(panel).inert=busy;
  }
  function resumeInteraction(){
    if(!suspended||document.hidden||root.closest('[hidden]'))return;
    suspended=false;
    if(deferred)queueMicrotask(()=>{
      if(alive&&!suspended&&deferred&&graphResult&&state.mode==='graph'){
        deferred=false;redraw();
      }
    });
  }
  for(const event of ['pointerdown','keydown','click','change','submit','wheel']){
    listen(root,event,resumeInteraction,{capture:true,passive:true});
  }
  async function fetchGraph(){
    if(!state.center||state.mode!=='graph')return;
    $('[data-field=type]').disabled=Boolean(state.target);$('[data-field=hops]').disabled=Boolean(state.target);
    const token=++seq,pathMode=Boolean(state.target);pending=true;setBusy(true);explicitFocus=false;hovered=null;graphResult=null;state.expand=null;state.path=null;$('.gx-path-start').textContent=byId.get(state.center)?.name||'';
    $('.gx-stage-title').textContent=pathMode?'最短路径':'实体邻域';$('.gx-stage-count').textContent='C++ 计算中';notify('');
    const req=pathMode?{type:'graphPath',fromId:state.center,toId:state.target}:{type:'graphExpand',entityId:state.center,hops:state.hops};
    try{
      const result=await run({...req,...nativeInput,...(state.rel?{relations:[state.rel]}:{}),nodeLimit:entities.length,trace:false});
      if(!alive||token!==seq)return;pending=false;setBusy(false);graphResult=result;
      if(pathMode)state.path=result;else state.expand=result;
      if(pathMode&&result.status!=='found')notify(result.status==='limit-reached'?'本次遍历达到了节点上限。':'当前关系过滤下，两端之间没有连通路径。');
      if(suspended||state.mode!=='graph'){deferred=true;return;}
      deferred=false;redraw();
    }catch(e){if(token!==seq||!alive)return;pending=false;setBusy(false);notify('C++ 查询未完成 · '+e.message);redraw();}
  }
  function graphSlice(){
    const r=graphResult;if(!r)return {records:[],edges:[],total:0,shown:0,path:false};
    if(state.path){
      const ids=r.pathNodeIds||[];return {records:(ids.length?ids:[state.center,state.target].filter((id,i,a)=>id&&a.indexOf(id)===i)).map((id,i)=>({id,depth:i})),edges:(r.pathEdgeIds||[]).map(id=>byEdge.get(id)).filter(Boolean),total:ids.length,shown:ids.length,path:true,pathNodes:ids.length?ids:[...new Set([state.center,state.target])]};
    }
    const raw=r.depths||[],all=new Map(raw.map(x=>[x.id,x])),satisfies=x=>x.id!==state.center&&(!state.type||byId.get(x.id)?.type===state.type);
    const candidates=raw.filter(satisfies),first=candidates.filter(x=>x.depth<=1),buckets=new Map();
    for(const rec of candidates){
      if(rec.depth<=1)continue;
      if(!buckets.has(rec.parentId))buckets.set(rec.parentId,[]);
      buckets.get(rec.parentId).push(rec);
    }
    const priority=['行业二级类','行业编码','城市','机构','省份','行业大类','上市交易所'];
    const weight=id=>{const i=priority.indexOf(byId.get(id)?.type);return i<0?priority.length:i;};
    const branches=[...buckets].sort(([a],[b])=>weight(a)-weight(b)).map(([,list])=>list);
    const chosen=first.slice(0,state.cap);
    for(let i=0;chosen.length<Math.min(candidates.length,state.cap);i++){
      for(const list of branches){if(list[i])chosen.push(list[i]);if(chosen.length===state.cap)break;}
    }
    const kept=new Set([state.center]);
    for(let rec of chosen){while(rec&&!kept.has(rec.id)){kept.add(rec.id);rec=all.get(rec.parentId);}}
    const records=raw.filter(x=>kept.has(x.id)),edges=(r.edgeIds||[]).map(id=>byEdge.get(id)).filter(e=>e&&kept.has(e.source)&&kept.has(e.target));
    return {records,edges,total:candidates.length,shown:chosen.length,path:false,connector:records.length-1-chosen.length};
  }
  function updateCamera(){
    const cx=viewportWidth/2,cy=viewportHeight/2;
    $('.gx-world').setAttribute('transform','translate('+camera.x+' '+camera.y+') translate('+cx+' '+cy+') scale('+camera.k+') translate('+(-cx)+' '+(-cy)+')');
    $('[data-action=reset]').textContent=Math.round(camera.k*100)+'%';
    for(const v of nodeViews.values())v.hit.setAttribute('r',Math.max(16/camera.k,v.radius*(lastPositions.get(v.g.dataset.id)?.[3]||1)+6/camera.k));
    placeLabels();
  }
  function resetCamera(){stopMotion();angle=homeAngle();camera={k:1,x:0,y:0};updateCamera();}
  function zoom(factor,px=viewportWidth/2,py=viewportHeight/2){
    const next=Math.max(.45,Math.min(4.4,camera.k*factor)),ratio=next/camera.k,cx=viewportWidth/2,cy=viewportHeight/2;
    camera.x=(px-cx)-(px-cx-camera.x)*ratio;camera.y=(py-cy)-(py-cy-camera.y)*ratio;camera.k=next;updateCamera();
  }
  function svgCoordinates(evt){
    const r=$('.gx-svg').getBoundingClientRect(),scale=Math.min(r.width/viewportWidth,r.height/viewportHeight)||1;
    return [(evt.clientX-r.left-(r.width-viewportWidth*scale)/2)/scale,(evt.clientY-r.top-(r.height-viewportHeight*scale)/2)/scale];
  }
  // Dimming and selection never request another layout or move a node.
  function paintFocus(){
    const edge=byEdge.get(state.edge)||byEdge.get(hovered?.edge);
    const selection=hovered?.node&&!state.edge?hovered.node:state.selected,focusNodes=new Set();
    const focusMode=Boolean(edge||hovered||explicitFocus||selection!==state.center);
    if(edge){focusNodes.add(edge.source);focusNodes.add(edge.target);}
    else {
      focusNodes.add(selection);
      for(const e of currentEdges)if(e.source===selection||e.target===selection){focusNodes.add(e.source);focusNodes.add(e.target);}
    }
    for(const [id,v] of nodeViews){
      v.g.classList.toggle('gx-muted',focusMode&&!focusNodes.has(id));
      v.g.classList.toggle('gx-endpoint',Boolean(edge&&focusNodes.has(id)));
      v.g.classList.toggle('gx-selected',id===state.selected&&!state.edge);
      v.g.setAttribute('aria-pressed',String(id===state.selected&&!state.edge));
    }
    for(const e of currentEdges){
      const v=edgeViews.get(e.id);
      if(!v)continue;
      const hit=edge?e.id===edge.id:e.source===selection||e.target===selection;
      v.g.classList.toggle('gx-muted',focusMode&&!hit);
      v.g.classList.toggle('gx-locked',e.id===state.edge);
      v.g.setAttribute('aria-pressed',String(e.id===state.edge));
      v.line.classList.toggle('is-active',hit);
    }
    placeLabels();
  }
  function placeLabels(){
    if(!nodeViews.size)return;
    const used=overlayBoxes.map(b=>[b.left,b.top,b.right,b.bottom]),edge=byEdge.get(state.edge||hovered?.edge);
    const focusIds=new Set([state.selected,state.center,hovered?.node,edge?.source,edge?.target]);
    const scale=camera.k,cx=viewportWidth/2,cy=viewportHeight/2;
    const screen=([x,y])=>[cx+camera.x+(x-cx)*scale,cy+camera.y+(y-cy)*scale];
    const rank=([id,v])=>id===state.center?0:focusIds.has(id)?1:labelAnchors.has(id)?2:v.g.dataset.role==='company'?3:4;
    const order=[...nodeViews].sort((a,b)=>rank(a)-rank(b));
    const disks=[];
    for(const [id,v] of order){const p=lastPositions.get(id);if(!p)continue;const [x,y]=screen(p);
      disks.push({x,y,r:v.radius*(p[3]||1)*scale*(id===state.center?1.15:1)+2});}
    const spatial=state.layout==='spatial',limit=narrow?11:Math.min(24,Math.floor(viewportWidth/42));
    const overlapsLabel=b=>used.some(c=>b[0]<c[2]+4&&b[2]>c[0]-4&&b[1]<c[3]+2&&b[3]>c[1]-2);
    const overlapsNode=b=>disks.some(({x,y,r})=>{
      const dx=Math.max(b[0]-x,0,x-b[2]),dy=Math.max(b[1]-y,0,y-b[3]);return dx*dx+dy*dy<r*r;
    });
    for(const [id,v] of order){
      const p=lastPositions.get(id);if(!p)continue;
      const [px,py]=screen(p),size=v.radius*(p[3]||1)*scale;
      const isHub=id===state.center,critical=focusIds.has(id)||Boolean(state.path),key=labelAnchors.has(id);
      const sp=projection?.byId.get(id),hint=sp?.label;
      const allow=!v.g.classList.contains('gx-muted')&&(!spatial||!hint||hint.visible!==false||key);
      const wanted=critical||(allow&&used.length-overlayBoxes.length<limit);
      const name=short(byId.get(id)?.name,isHub?15:narrow?8:10);
      if(v.name.textContent!==name)v.name.textContent=name;
      // CJK names, ASCII codes and entity-type text have different widths.
      const nameSize=isHub?23:16,typeText=v.type?byId.get(id).type:'';
      const width=Math.max(18,Array.from(name).reduce((w,c)=>w+(c.charCodeAt(0)>255?nameSize:nameSize*.69),0),typeText.length*13);
      const ascent=isHub?21:15,descent=v.type?23:5;
      const choices=[];
      if(spatial&&Number.isFinite(hint?.x)&&Number.isFinite(hint?.y))choices.push([(hint.x-sp.sx)*scale,(hint.y-sp.sy)*scale,hint.anchor||'middle']);
      const gaps=critical||key?[6,13,22,34,50,72,98]:[5,12,22];
      for(const gap of gaps){
        const d=size+gap,sideBaseline=ascent*.32-(v.type?8:0);
        if(isHub)choices.push([0,d+ascent,'middle'],[0,-d-descent,'middle']);
        choices.push([d,sideBaseline,'start'],[-d,sideBaseline,'end'],[0,d+ascent,'middle'],[0,-d-descent,'middle'],
          [d*.82,-d*.62,'start'],[-d*.82,-d*.62,'end'],[d*.82,d*.62+ascent*.6,'start'],[-d*.82,d*.62+ascent*.6,'end']);
      }
      let choice=null;
      if(wanted)for(const [dx,dy,a] of choices){
        const left=px+dx-(a==='middle'?width/2:a==='end'?width:0),b=[left,py+dy-ascent,left+width,py+dy+descent];
        if(b[0]<3||b[2]>viewportWidth-3||b[1]<3||b[3]>viewportHeight-3||overlapsLabel(b)||overlapsNode(b))continue;
        choice={dx,dy,a,b};break;
      }
      const pos=choice||{dx:0,dy:size+ascent+5,a:'middle'};
      v.g.classList.toggle('gx-label-suppressed',!choice);
      v.labels.setAttribute('transform','translate('+(pos.dx/scale).toFixed(2)+' '+(pos.dy/scale).toFixed(2)+') scale('+(1/scale).toFixed(4)+')');
      for(const t of v.labels.children)t.setAttribute('text-anchor',pos.a);
      v.leader.setAttribute('visibility','hidden');
      if(choice){
        used.push(choice.b);
        const x=Math.max(choice.b[0],Math.min(px,choice.b[2]))-px,y=Math.max(choice.b[1],Math.min(py,choice.b[3]))-py,len=Math.hypot(x,y);
        if(len>size+(critical||key?13:21)&&!v.g.classList.contains('gx-muted')){
          // Finish against the nearest edge of the text box. A short elbow
          // distinguishes a label guide from a directed data relationship.
          const stub=Math.min(10,len*.18),horizontal=Math.abs(x)>=Math.abs(y);
          const bx=x-(horizontal?Math.sign(x)*stub:0),by=y-(horizontal?0:Math.sign(y)*stub);
          const extent=(size+2)/Math.max(1,Math.hypot(bx,by));
          v.leader.setAttribute('transform','translate('+p[0]+' '+p[1]+')');
          v.leader.setAttribute('d','M'+(bx*extent/scale)+' '+(by*extent/scale)+' L'+(bx/scale)+' '+(by/scale)+' L'+(x/scale)+' '+(y/scale));
          v.leader.setAttribute('visibility','visible');
        }
      }
    }
    for(const e of currentEdges){
      const v=edgeViews.get(e.id);if(!v?.mid)continue;
      const [x,y]=screen(v.mid),w=e.relation.length*14,b=[x-w/2,y-13,x+w/2,y+2];
      const on=e.id===state.edge||e.id===hovered?.edge;
      const sparse=Boolean(state.path)||currentEdges.length<=(narrow?4:10);
      const allowed=(on||sparse)&&!overlapsNode(b)&&!overlapsLabel(b)&&!v.g.classList.contains('gx-muted');
      v.label.setAttribute('transform','translate('+v.mid.join(' ')+') scale('+(1/scale).toFixed(4)+')');
      v.label.setAttribute('x',0);v.label.setAttribute('y',0);v.g.classList.toggle('gx-label-suppressed',!allowed);
      if(allowed)used.push(b);
    }
  }
  function keyAttributes(records,edges,path){
    const result=new Set();
    if(path||!stocks.has(state.center))return result;
    const categories={'上市交易所':'交易所','行业二级类':'细分行业','行业编码':'细分行业','行业大类':'行业大类','城市':'城市','省份':'省份'};
    const shared=new Map(records.filter(r=>r.depth===1&&categories[byId.get(r.id)?.type]).map(r=>[r.id,new Set()]));
    for(const e of edges){
      if(e.source!==state.center&&stocks.has(e.source))shared.get(e.target)?.add(e.source);
      if(e.target!==state.center&&stocks.has(e.target))shared.get(e.source)?.add(e.target);
    }
    const candidates=[...shared].filter(([,neighbors])=>neighbors.size>0).sort(([a,aa],[b,bb])=>
      bb.size-aa.size||Number(byId.get(b).type==='行业二级类')-Number(byId.get(a).type==='行业二级类'));
    const picked=new Set();
    for(const [id] of candidates){const group=categories[byId.get(id).type];if(picked.has(group))continue;
      picked.add(group);result.add(id);if(result.size===5)break;}
    return result;
  }
  function cameraOptions(){
    return {width:viewportWidth,height:viewportHeight,yaw:angle.yaw,pitch:angle.pitch,zoom:1,panX:0,panY:0,
      pins:spatialPins,reservedBoxes:overlayBoxes,labelFontSize:16,priorityIds:[...labelAnchors],focusIds:[state.selected,...(state.edge?[byEdge.get(state.edge)?.source,byEdge.get(state.edge)?.target]:[])].filter(Boolean),labelLimit:narrow?9:18};
  }
  function projectScene(){
    projection=projectSpatialLayout(spatialModel,cameraOptions());
    projectedEdges=new Map(projection.edges.map(e=>[e.id,e]));
    return new Map(projection.nodes.map(p=>[p.id,[p.sx,p.sy,p.screenZ,p.r/p.radius,p.opacity]]));
  }
  function applyView(){
    if(!spatialModel||state.layout!=='spatial')return;
    if(motionFrame)window.cancelAnimationFrame(motionFrame);motionFrame=0;
    root.dataset.yaw=angle.yaw.toFixed(3);root.dataset.pitch=angle.pitch.toFixed(3);
    layoutTarget=projectScene();positionMarks(layoutTarget);paintFocus();
  }
  const boundYaw=v=>Math.max(-1.32,Math.min(1.32,v)),boundPitch=v=>Math.max(-.69,Math.min(.82,v));
  function setAngle(yaw,pitch){angle={yaw:boundYaw(yaw),pitch:boundPitch(pitch)};applyView();}
  function stepAngle(dYaw,dPitch){
    if(state.layout!=='spatial'||!spatialModel)return;
    const base=poseGoal||angle,from={...angle},to={yaw:boundYaw(base.yaw+dYaw),pitch:boundPitch(base.pitch+dPitch)};
    stopMotion();
    if(reduced?.matches||!window.requestAnimationFrame){setAngle(to.yaw,to.pitch);return;}
    poseGoal=to;let start;
    const step=now=>{
      if(suspended||!alive||state.mode!=='graph'){stopPose();return;}
      if(start===undefined)start=now;
      const t=Math.min(1,(now-start)/240),eased=t*t*(3-2*t);
      setAngle(from.yaw+(to.yaw-from.yaw)*eased,from.pitch+(to.pitch-from.pitch)*eased);
      if(t<1)poseFrame=window.requestAnimationFrame(step);else{poseGoal=null;poseFrame=0;}
    };
    poseFrame=window.requestAnimationFrame(step);
  }
  function positionMarks(positions){
    lastPositions=positions;
    const spatial=state.layout==='spatial',settled=positions===layoutTarget;
    for(const [id,p] of positions){
      const v=nodeViews.get(id);if(!v)continue;
      const [x,y,z=0,s=1,opacity=1]=p;
      v.g.setAttribute('transform','translate('+x.toFixed(2)+' '+y.toFixed(2)+')');
      v.body.setAttribute('transform','scale('+s.toFixed(3)+')');
      v.g.dataset.cameraZ=z.toFixed(3);v.g.style.setProperty('--gx-depth-alpha',opacity.toFixed(3));
      v.hit.setAttribute('r',Math.max(16/camera.k,v.radius*s+6/camera.k));
    }
    // Neighborhoods paint back to front. Paths keep their native reading order.
    if(spatial&&settled&&!state.path){
      const points=$('.gx-points'),links=$('.gx-links');
      const order=[...positions.keys()].sort((a,b)=>positions.get(a)[2]-positions.get(b)[2]);
      if(order.join('|')!==nodePaintOrder){nodePaintOrder=order.join('|');for(const id of order)points.append(nodeViews.get(id).g);}
      const edgeOrder=[...projectedEdges.values()].sort((a,b)=>a.depth-b.depth);
      if(edgeOrder.map(e=>e.id).join('|')!==edgePaintOrder){edgePaintOrder=edgeOrder.map(e=>e.id).join('|');for(const e of edgeOrder){const v=edgeViews.get(e.id);if(v)links.append(v.g);}}
    }
    for(const e of currentEdges){
      const a=positions.get(e.source),b=positions.get(e.target),v=edgeViews.get(e.id);if(!a||!b||!v)continue;
      const dx=b[0]-a[0],dy=b[1]-a[1],dist=Math.max(1,Math.hypot(dx,dy));
      const start=Math.min(dist*.22,nodeViews.get(e.source).radius*(a[3]||1)+2);
      const end=Math.min(dist*.22,nodeViews.get(e.target).radius*(b[3]||1)+3);
      const sx=a[0]+start*dx/dist,sy=a[1]+start*dy/dist,ex=b[0]-end*dx/dist,ey=b[1]-end*dy/dist;
      const projected=spatial&&projectedEdges.get(e.id),bend=spatial?Math.min(21,dist*.10)*(v.turn||1):0;
      const cx=(sx+ex)/2-dy/dist*bend,cy=(sy+ey)/2+dx/dist*bend;
      const d=projected&&settled?projected.d:'M'+sx.toFixed(2)+' '+sy.toFixed(2)+' Q'+cx.toFixed(2)+' '+cy.toFixed(2)+' '+ex.toFixed(2)+' '+ey.toFixed(2);
      v.line.setAttribute('d',d);v.hit.setAttribute('d',d);
      const alpha=projected?Math.min(.79,Math.max(.14,projected.opacity)):state.path?.65:.43;
      v.g.style.setProperty('--gx-edge-alpha',alpha.toFixed(3));v.g.style.setProperty('--gx-edge-width',(state.path?2.5:1+alpha*.9)+'px');
      v.g.dataset.cameraZ=String(projected?.depth??0);
      v.mid=projected?.control&&settled?[
        (projected.start[0]+3*projected.control[0][0]+3*projected.control[1][0]+projected.end[0])/8,
        (projected.start[1]+3*projected.control[0][1]+3*projected.control[1][1]+projected.end[1])/8-5
      ]:[(sx+2*cx+ex)/4,(sy+2*cy+ey)/4-5];
      v.label.setAttribute('x',v.mid[0]);v.label.setAttribute('y',v.mid[1]);
    }
  }
  function stopPose(){if(poseFrame)window.cancelAnimationFrame(poseFrame);poseFrame=0;poseGoal=null;}
  function stopMotion(){
    if(motionFrame)window.cancelAnimationFrame(motionFrame);motionFrame=0;stopPose();
  }
  function transitionLayout(next){
    stopMotion();layoutTarget=next;const from=lastPositions;
    if(!from.size||suspended||reduced?.matches||next.size>220||!window.requestAnimationFrame){positionMarks(next);paintFocus();return;}
    const start=new Map();
    for(const [id,p] of next)start.set(id,from.get(id)||from.get(state.center)||p);
    positionMarks(start);paintFocus();
    let began=null,frame=0;
    function advance(now){
      if(suspended||!alive||state.mode!=='graph'){stopMotion();return;}
      if(began===null)began=now;
      const t=Math.min(1,(now-began)/400),k=1-(1-t)**3;
      const positions=t===1?next:new Map();
      if(t<1)for(const [id,p] of next){const a=start.get(id);positions.set(id,p.map((n,i)=>{
        const old=a[i]??(i===3||i===4?1:0);return old+(n-old)*k;
      }));}
      positionMarks(positions);if(++frame%3===0||t===1)placeLabels();
      motionFrame=t<1?window.requestAnimationFrame(advance):0;
    }
    motionFrame=window.requestAnimationFrame(advance);
  }
  function makeBody(kind,role,r){
    const body=svg('g',{class:'gx-node-body','aria-hidden':'true'});
    body.append(svg('circle',{r:r*(role==='hub'?1.9:1.50),class:'gx-node-glow'}));
    if(role==='hub'){
      body.append(svg('circle',{r:r+5,class:'gx-shell'}),svg('circle',{r,class:'gx-node-shape'}));
      body.append(svg('ellipse',{rx:r*.52,ry:r*.94,transform:'rotate(-24)',class:'gx-meridian'}));
      body.append(svg('path',{d:'M'+(-r*.88)+' '+(r*.32)+' Q0 '+(r*.76)+' '+(r*.91)+' '+(-r*.32),class:'gx-meridian'}));
      body.append(svg('ellipse',{rx:r*1.48,ry:r*.40,transform:'rotate(-28)',class:'gx-hub-orbit'}));
    }else if(kind==='股票简称'){
      body.append(svg('path',{d:'M0 '+(-r)+' L'+r+' 0 0 '+r+' '+(-r)+' 0Z',class:'gx-node-shape'}));
      body.append(svg('path',{d:'M0 '+(-r)+' L0 '+(r*.2)+' '+(-r)+' 0Z',class:'gx-facet'}));
    }else body.append(svg('circle',{r,class:'gx-node-shape'}));
    body.append(svg('circle',{r:role==='hub'?r*.15:Math.max(1.4,r*.25),class:'gx-core'}));
    return body;
  }
  function measureOverlays(){
    const canvas=$('.gx-svg').getBoundingClientRect();
    overlayBoxes=[];
    for(const sel of ['.gx-legend','.gx-zoom','.gx-orbit-controls']){
      const el=$(sel),r=el.getBoundingClientRect();if(el.hidden||!r.width||!r.height||!canvas.width)continue;
      overlayBoxes.push({left:r.left-canvas.left-5,top:r.top-canvas.top-4,right:r.right-canvas.left+5,bottom:r.bottom-canvas.top+4});
    }
  }
  function renderScene(slice){
    const {records,edges,path,pathNodes}=slice,spatial=state.layout==='spatial',compact=records.length>28;
    hovered=null;root.dataset.layout=state.layout;root.dataset.yaw=angle.yaw.toFixed(3);root.dataset.pitch=angle.pitch.toFixed(3);
    $('.gx-legend').innerHTML=path?'<span><i class="gx-key-hub"></i>起点</span><span><i class="gx-key-route"></i>最短路径</span>':'<span><i class="gx-key-hub"></i>中心实体</span><span><i class="gx-key-company"></i>股票</span><span><i class="gx-key-attribute"></i>属性</span>';
    $('.gx-orbit-controls').hidden=!spatial;labelAnchors=keyAttributes(records,edges,path);measureOverlays();
    let next;
    if(spatial){
      spatialModel=createSpatialLayout({records:records.map(r=>({...r,name:byId.get(r.id).name,type:byId.get(r.id).type})),edges,centerId:state.center,pathIds:pathNodes||[],
        width:viewportWidth,height:viewportHeight,narrow,previous:spatialModel});
      next=projectScene();
    }else{
      spatialModel=null;projection=null;projectedEdges=new Map();
      const radial=arrange(records,state.center,path?pathNodes:null);
      const flat=state.layout==='force'?settleNetwork(radial,edges,state.center,compact):radial;
      const keep=new Set(records.map(r=>r.id));
      next=new Map([...flat].filter(([id])=>keep.has(id)).map(([id,[x,y]])=>[id,[(x-490)*viewportWidth/980+viewportWidth/2,(y-262)*viewportHeight/520+viewportHeight/2,0,1,1]]));
      for(const [id,p] of pins)if(next.has(id))next.set(id,p);
    }
    const lf=document.createDocumentFragment(),nf=document.createDocumentFragment(),guides=document.createDocumentFragment();
    currentEdges=edges;nodeViews=new Map();edgeViews=new Map();nodePaintOrder=edgePaintOrder='';
    const depths=new Map(records.map(r=>[r.id,r.depth]));
    for(const [i,e] of edges.entries()){
      const title=byId.get(e.source).name+' → '+e.relation+' → '+byId.get(e.target).name;
      const g=svg('g',{'data-edge':e.id,'data-layer':Math.max(depths.get(e.source)||0,depths.get(e.target)||0),class:'gx-link',role:'button',tabindex:'0','aria-label':title});
      const line=svg('path',{class:path?'gx-path-line':'gx-edge','marker-end':'url(#gx-direction)'});
      const hit=svg('path',{class:'gx-edge-hit'}),label=elText('text',{class:'gx-edge-label','text-anchor':'middle'},e.relation);
      g.append(elText('title',{},title),line,hit,label);lf.append(g);edgeViews.set(e.id,{g,line,hit,label,turn:i%2?1:-1});
    }
    for(const rec of records){
      const ent=byId.get(rec.id);if(!ent)continue;
      const hub=ent.id===state.center,kind=ent.type,isBusiness=kind==='股票简称'||kind==='机构';
      const role=hub?'hub':isBusiness?'company':rec.depth>1?'peer':'attribute';
      const r=spatialModel?.byId.get(ent.id)?.radius??(hub?24:isBusiness?12:compact?6:9),hasType=hub||path;
      const g=svg('g',{'data-id':ent.id,'data-depth':rec.depth,'data-role':role,'data-type':kind,class:'gx-node'+(hub?' gx-hub':'')+(path?' gx-route-node':''),role:'button',tabindex:'0','aria-label':ent.name+'，'+kind});
      g.dataset.sharedHub=String(labelAnchors.has(ent.id));g.style.setProperty('--gx-node',color[kind]||'#b9cead');g.style.setProperty('--gx-node-fill',materials.get(kind)||color[kind]);
      const hit=svg('circle',{r:Math.max(r+7,16),class:'gx-hit'}),body=makeBody(kind,role,r);
      body.append(svg('circle',{r:r+6,class:'gx-halo'}));
      const labels=svg('g',{class:'gx-node-label'}),label=short(ent.name,hub?15:10);
      const name=elText('text',{class:'gx-node-name','text-anchor':'middle'},label);labels.append(name);
      if(hasType)labels.append(elText('text',{y:19,class:'gx-node-type','text-anchor':'middle'},kind));
      const leader=svg('path',{class:'gx-label-leader','data-for':ent.id,'data-role':role,visibility:'hidden',fill:'none','pointer-events':'none',stroke:color[kind]||'#b9cead','stroke-opacity':'.55','stroke-width':'1','stroke-dasharray':'4 2','stroke-linecap':'round','stroke-linejoin':'round'});
      leader.style.setProperty('--gx-node',color[kind]||'#b9cead');guides.append(leader);
      g.append(elText('title',{},ent.name+' · '+kind),hit,body,labels);
      nf.append(g);nodeViews.set(ent.id,{g,hit,body,labels,leader,name,radius:r,width:Math.max(30,label.length*(hub?23:16)),type:hasType});
    }
    $('.gx-links').replaceChildren(lf);$('.gx-points').replaceChildren(nf);$('.gx-label-guides').replaceChildren(guides);
    $('.gx-orbit-controls').hidden=!spatial;
    const filterCount=Number(Boolean(state.rel))+Number(Boolean(state.type)&&!path);
    $('.gx-filters summary').textContent='筛选'+(filterCount?' · '+filterCount:'');
    $('.gx-stage-focus').textContent=byId.get(state.center)?.name||'';
    $('.gx-gesture').textContent=spatial?'拖动节点摆放 · 拖动空白平移 · Shift 拖动空白旋转':'拖动节点摆放 · 拖动空白平移';

    transitionLayout(next);
    $('.gx-stage-count').textContent=pending?'C++ 计算中':records.length+' 个节点　/　'+edges.length+' 条连接';
    $('[data-action=more]').hidden=path||slice.shown>=slice.total;
    $('[data-action=more]').textContent='再展开 '+Math.min(24,Math.max(0,slice.total-slice.shown))+' 个';
    const caption=$('.gx-caption');
    Object.assign(caption.dataset,{shown:slice.shown,total:slice.total,connectors:slice.connector||0,omitted:Math.max(0,slice.total-slice.shown)});
    caption.textContent=path?(state.path?.status==='found'?'无向 BFS · 最短 '+state.path.distance+' 跳 · 已访问 '+format(state.path.visitedCount)+' 个实体':'当前两端未连通'):
      state.expand?state.hops+' 跳内显示 '+slice.shown+' / '+slice.total+' 个匹配实体'+(slice.connector>0?'，另含 '+slice.connector+' 个连接节点':'')+(slice.total>slice.shown?'，'+(slice.total-slice.shown)+' 个未显示':''):'等待原生查询';
  }
  function stockSummary(stock){
    if(!stock)return '';
    const date=state.date||data.dates.at(-1),quote=getQuote(stock.id,date);
    return '<div class="gx-stock-summary"><b>'+esc(stock.code)+'　'+esc(stock.exchange)+'</b><span>'+esc(stock.company)+'</span><small>'+esc(stock.city)+' · '+esc(stock.industryName)+'</small><div><time>'+esc(date)+'</time><strong>'+(quote?'收盘 '+quote.close.toFixed(2):'当日无行情')+'</strong></div></div>';
  }
  function neighborKey(entity){
    if(!stocks.has(entity.id))return entity.id;
    return (incident.get(entity.id)||[]).find(e=>e.relation==='属于行业二级类')?.target;
  }
  function inspect(){
    const entity=byId.get(state.selected);if(!entity)return;
    const stock=stocks.get(entity.id),all=incident.get(entity.id)||[],side=$('.gx-inspector'),edge=byEdge.get(state.edge);
    const neighbor=neighborKey(entity),key=neighbor||'',related=neighborCache.get(key);
    const ids=related?.filter(id=>id!==entity.id);
    const actions='<div class="gx-inspect-actions"><button type="button" data-action="recenter" '+(entity.id===state.center?'disabled':'')+'>以此为中心 ↗</button>'+
      (stock?'<button type="button" data-action="profile">公司档案 ↗</button><button type="button" data-action="candles">查看 K 线 ↗</button>':'')+'</div>';
    const selectedEdge=edge?'<div class="gx-edge-proof" data-proof="'+esc(edge.id)+'"><span>选中原始三元组</span><b>'+esc(short(byId.get(edge.source).name,30))+' <em>→ '+esc(edge.relation)+' →</em> '+esc(short(byId.get(edge.target).name,46))+'</b><code>'+esc(edge.id)+'</code><button type="button" data-action="unfocus">取消关系聚焦</button></div>':'';
    const subject=stock?'同二级行业股票':'直接关联股票';
    const resultList='<div class="gx-related"><header><b>'+subject+'</b><strong>'+(!key?'0':ids?ids.length:'…')+'</strong></header>'+
      (ids?.length?'<div>'+ids.map(id=>'<button type="button" data-related="'+esc(id)+'">'+esc(stocks.get(id)?.name||id)+'</button>').join('')+'</div>':
        '<p>'+(!key||ids?'没有关联股票':failedNeighbors.has(key)?'邻接查询未完成':'正在查询 C++ 邻接表')+'</p>')+
      (failedNeighbors.has(key)?'<button type="button" data-action="stock-neighbors">重新查询</button>':'')+
      '<button class="gx-code" type="button" data-action="neighbors-code">查看邻接查询 C++</button></div>';
    side.style.setProperty('--gx-detail',color[entity.type]||'#d7ec8e');
    side.innerHTML='<span class="gx-type">'+esc(entity.type)+'</span><h2>'+esc(entity.name)+'</h2>'+
      (!stock?'<div class="gx-id">'+esc(entity.id)+'</div>':'')+stockSummary(stock)+
      '<div class="gx-inspect-stats"><span>直接连接</span><b>'+format(all.length)+'</b></div>'+selectedEdge+actions+resultList;
    if(key&&!related&&!pendingNeighbors.has(key)&&!failedNeighbors.has(key))void teachersNeighbors(key);
  }
  function ledger(){
    const path=state.path?.status==='found',chosen=state.edge;
    evidence=path?(state.path.pathEdgeIds||[]).map(id=>byEdge.get(id)).filter(Boolean):(incident.get(state.selected)||[]).filter(e=>!state.rel||state.rel===e.relation);
    if(chosen&&evidence.some(e=>e.id===chosen)&&!path)evidence=[byEdge.get(chosen),...evidence.filter(e=>e.id!==chosen)];
    $('.gx-evidence-title').textContent=path?'路径三元组':'节点三元组';
    $('.gx-evidence-count').textContent=evidence.length+' 条原始记录';
    $('.gx-ledger').innerHTML=evidence.length?'<div class="gx-ledger-scroll"><table><thead><tr><th>起点实体</th><th>有向关系</th><th>终点实体</th><th>原始编号</th></tr></thead><tbody>'+
      evidence.slice(0,state.rows).map(e=>'<tr data-proof-row="'+esc(e.id)+'" class="'+(chosen===e.id?'gx-proof-selected':'')+'"><td><button type="button" data-reference="'+esc(e.source)+'">'+esc(byId.get(e.source)?.name||e.source)+'</button></td><td><button type="button" data-proof-edge="'+esc(e.id)+'" aria-pressed="'+(chosen===e.id)+'">'+esc(e.relation)+' →</button></td><td><button type="button" data-reference="'+esc(e.target)+'">'+esc(byId.get(e.target)?.name||e.target)+'</button></td><td><code>'+esc(e.id)+'</code></td></tr>').join('')+'</tbody></table></div>':'<p>当前条件下没有三元组。</p>';
    $('[data-action=more-evidence]').hidden=evidence.length<=state.rows;
    $('[data-action=more-evidence]').textContent='继续显示 · '+Math.min(state.rows,evidence.length)+' / '+evidence.length;
  }
  function redraw(){renderScene(graphSlice());inspect();ledger();}
  function selectNode(id){
    if(!byId.has(id))return;explicitFocus=true;hovered=null;state.selected=id;state.edge='';state.rows=8;
    if(stocks.has(id))onStock(id);paintFocus();inspect();ledger();
  }
  function focusEdge(id){
    const edge=byEdge.get(id);if(!edge)return;
    if(!edgeViews.has(id)){update({entityId:edge.source,relationId:id});return;}
    if(![edge.source,edge.target].includes(state.selected))state.selected=edge.source;
    state.edge=id;hovered=null;
    if(stocks.has(state.selected))onStock(state.selected);
    paintFocus();inspect();ledger();
  }
  function leavePath(){clearImposedRelation();state.edge='';clearPins();state.target='';state.path=null;state.selected=state.center;state.rows=8;targetPicker.set('');$('.gx-path-tools').hidden=true;
    $('[data-action=path-toggle]').setAttribute('aria-expanded','false');resetCamera();void fetchGraph();}
  function setTab(tab){
    state.mode=tab;for(const b of root.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
    const recommendation=root.querySelector('.course-graph');if(recommendation)recommendation.hidden=tab!=='recommend';
    $('.gx-graph').hidden=tab!=='graph';$('.gx-text').hidden=tab!=='text';
    if(tab==='text'){stopMotion();if(!textView)textView=createGraphText($('.gx-text'),{onSource,onFrame,onGraph:context=>{if(byEdge.has(context?.relationId)||byId.has(context?.entityId))update(context);}});textView.show();}
    else if(tab==='recommend'){stopMotion();textView?.pause();}
    else{textView?.pause();if(state.center&&!graphResult&&!pending)void fetchGraph();else if(deferred&&graphResult){deferred=false;redraw();}}
  }
  async function teachersNeighbors(key){
    if(!key||pendingNeighbors.has(key))return;
    pendingNeighbors.add(key);failedNeighbors.delete(key);
    try{
      const res=await run({type:'neighbors',entity:key,...nativeInput});
      neighborCache.set(key,res.stockIds||[]);
    }catch(e){failedNeighbors.add(key);if(alive&&neighborKey(byId.get(state.selected))===key)notify('C++ 邻接查询未完成 · '+e.message);}
    finally{
      pendingNeighbors.delete(key);
      if(alive&&state.mode==='graph'&&neighborKey(byId.get(state.selected))===key)inspect();
    }
  }
  function openCandles(){
    const stock=stocks.get(state.selected);if(!stock)return;
    const date=state.date||data.dates.at(-1),dialog=$('.gx-chart-dialog');
    $('#gx-chart-title').textContent=stock.name+' · '+stock.code;
    stopMotion();dialog.showModal();if(!chart)chart=createCandleChart($('.gx-chart-slot'));
    chart.update(getHistory(stock.id,date),{key:stock.id,date,nextTradingDate:stock.history.find(row=>row.date>date)?.date||null});
  }
  const filters=$('.gx-filters');
  listen(document,'pointerdown',e=>{if(filters.open&&!filters.contains(e.target))filters.open=false;});
  listen(filters,'keydown',e=>{if(e.key==='Escape'){e.preventDefault();filters.open=false;filters.querySelector('summary').focus();}});
  listen(root,'click',evt=>{
    const b=evt.target.closest('button'),node=evt.target.closest('.gx-node');if(node&&Date.now()>=movedUntil){selectNode(node.dataset.id);return;}
    const link=evt.target.closest('.gx-link');
    if(link&&Date.now()>=movedUntil){focusEdge(link.dataset.edge);return;}
    if(!b||!root.contains(b))return;
    if(b.dataset.layout){
      if(state.layout===b.dataset.layout)return;
      if(!['spatial','force','radial'].includes(b.dataset.layout))return;
      state.layout=b.dataset.layout;clearPins();suspended=false;
      for(const el of root.querySelectorAll('button[data-layout]'))el.setAttribute('aria-pressed',String(el===b));
      renderScene(graphSlice());return;
    }
    if(b.dataset.proofEdge){focusEdge(b.dataset.proofEdge);return;}
    if(b.dataset.tab){setTab(b.dataset.tab);return;}
    if(b.dataset.related||b.dataset.reference){centerOn(b.dataset.related||b.dataset.reference);return;}
    switch(b.dataset.action){
      case 'path-toggle': if(!$('.gx-path-tools').hidden){leavePath();break;}$('.gx-path-tools').hidden=false;b.setAttribute('aria-expanded','true');$('[data-picker=target] input').focus();break;
      case 'exit-path':leavePath();break;
      case 'more':state.cap+=24;redraw();break;
      case 'more-evidence':state.rows+=20;ledger();break;
      case 'reset':clearPins();resetCamera();if(state.layout==='spatial'&&spatialModel)applyView();else if(graphResult)renderScene(graphSlice());break;
      case 'orbit-left':stepAngle(-.18,0);break;
      case 'orbit-right':stepAngle(.18,0);break;
      case 'tilt-up':stepAngle(0,.13);break;
      case 'tilt-down':stepAngle(0,-.13);break;
      case 'minus':zoom(1/1.22);break;
      case 'plus':zoom(1.22);break;
      case 'recenter':centerOn(state.selected);break;
      case 'profile':{const s=stocks.get(state.selected);if(s)onProfile({selectedId:s.id,date:state.date,industry:s.industryCode});break;}
      case 'candles':openCandles();break;
      case 'close-chart':$('.gx-chart-dialog').close();break;
      case 'unfocus':state.edge='';explicitFocus=false;hovered=null;paintFocus();inspect();ledger();break;
      case 'source':onSource({id:state.target?'graphPath':'graphExpand'});break;
      case 'neighbors-code':onSource({id:'neighbors'});break;
      case 'stock-neighbors':void teachersNeighbors(neighborKey(byId.get(state.selected)));break;
    }
  });
  listen($('.gx-svg'),'dblclick',e=>{const n=e.target.closest('.gx-node');if(n)centerOn(n.dataset.id);});
  listen($('.gx-svg'),'keydown',e=>{const n=e.target.closest('.gx-node'),link=e.target.closest('.gx-link');if(link&&(e.key==='Enter'||e.key===' ')){e.preventDefault();focusEdge(link.dataset.edge);return;}if(n&&(e.key==='Enter'||e.key===' ')){e.preventDefault();selectNode(n.dataset.id);}
    else if(e.key==='+'||e.key==='='){e.preventDefault();zoom(1.22);}else if(e.key==='-'){e.preventDefault();zoom(1/1.22);}});
  for(const field of ['rel','type','hops'])listen($('[data-field='+field+']'),'change',e=>{state[field]=field==='hops'?Number(e.target.value):e.target.value;explicitFocus=false;if(field==='rel')imposedRelation=false;
    state.cap=DEFAULT_CAP;state.rows=8;state.selected=state.center;state.edge='';clearPins();
    if(field==='type'&&!state.target){redraw();return;}if(field==='type'&&state.target){notify('节点类型仅筛选邻域，最短路径保留所有中间实体。');return;}void fetchGraph();});
  listen($('.gx-svg'),'wheel',e=>{e.preventDefault();const [x,y]=svgCoordinates(e);zoom(Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.003),x,y);},{passive:false});
  const previewMark=e=>{
    if(drag||state.edge)return;
    const mark=e.target.closest?.('.gx-node,.gx-link'),other=e.relatedTarget?.closest?.('.gx-node,.gx-link');
    if(mark===other)return;
    const next=e.type==='pointerout'?other:mark;
    const id=next?.dataset.id,edge=next?.dataset.edge;
    if(hovered?.node===id&&hovered?.edge===edge)return;
    hovered=next?{node:id,edge}:null;paintFocus();
  };
  listen($('.gx-svg'),'pointerover',previewMark);listen($('.gx-svg'),'pointerout',previewMark);
  listen($('.gx-svg'),'pointerdown',e=>{
    if(e.button!==0)return;stopPose();
    const node=e.target.closest('.gx-node');
    if(motionFrame&&layoutTarget){stopMotion();positionMarks(layoutTarget);paintFocus();}
    const p=node&&lastPositions.get(node.dataset.id);
    drag={at:svgCoordinates(e),x:p?p[0]:camera.x,y:p?p[1]:camera.y,node:node?.dataset.id,dist:0,id:e.pointerId,orbit:!node&&e.shiftKey&&state.layout==='spatial',yaw:angle.yaw,pitch:angle.pitch,depth:p?.[2]??0};
  });
  listen($('.gx-svg'),'pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const [x,y]=svgCoordinates(e),dx=x-drag.at[0],dy=y-drag.at[1];
    drag.dist=Math.max(drag.dist,Math.hypot(dx,dy));if(drag.dist<5)return;
    const canvas=$('.gx-svg');canvas.setPointerCapture?.(e.pointerId);
    if(drag.node){
      stopMotion();
      const p=[drag.x+dx/camera.k,drag.y+dy/camera.k];
      if(state.layout==='spatial'&&spatialModel){
        spatialPins.set(drag.node,unprojectSpatialPoint(spatialModel,p[0],p[1],drag.depth,cameraOptions()));applyView();
      }else{const point=[...p,0,1,1];pins.set(drag.node,point);lastPositions.set(drag.node,point);positionMarks(lastPositions);placeLabels();}
    }else if(drag.orbit){setAngle(drag.yaw+dx*.004,drag.pitch-dy*.004);}
    else{camera.x=drag.x+dx;camera.y=drag.y+dy;updateCamera();}
  });
  const stopDrag=()=>{if(drag?.dist>=5)movedUntil=Date.now()+180;drag=null;};
  listen($('.gx-svg'),'pointercancel',stopDrag);listen($('.gx-svg'),'pointerup',stopDrag);listen($('.gx-svg'),'pointerleave',e=>{if(!$('.gx-svg').hasPointerCapture?.(e.pointerId))stopDrag();});
  const onReduced=()=>{if(reduced.matches){const goal=poseGoal;stopMotion();if(goal)angle=goal;if(graphResult&&state.mode==='graph'&&!suspended)renderScene(graphSlice());}};
  reduced?.addEventListener?.('change',onReduced);
  function update(ctx={}){
    suspended=false;const oldDate=state.date;state.date=ctx.date||state.date;state.industry=ctx.industry||state.industry;
    const ext=ctx.entityId||ctx.selectedId||'';
    const edge=byEdge.get(ctx.relationId),contextKey=edge?'edge:'+edge.id:ctx.targetId?ext+'→'+ctx.targetId:ext;
    if(edge&&(contextKey!==lastExternal||state.center!==edge.source||state.target!==edge.target||state.mode!=='graph')){
      lastExternal=contextKey;setTab('graph');state.center=edge.source;state.target=edge.target;state.selected=edge.source;state.rel=edge.relation;imposedRelation=true;state.rows=8;state.edge=edge.id;clearPins();
      centerPicker.set(byId.get(edge.source).name);targetPicker.set(byId.get(edge.target).name);$('[data-field=rel]').value=edge.relation;$('.gx-path-tools').hidden=false;$('[data-action=path-toggle]').setAttribute('aria-expanded','true');resetCamera();void fetchGraph();
    }else if(!edge&&byId.has(ext)&&byId.has(ctx.targetId)&&(contextKey!==lastExternal||state.center!==ext||state.target!==ctx.targetId||state.mode!=='graph')){
      lastExternal=contextKey;setTab('graph');state.center=ext;state.target=ctx.targetId;state.selected=ext;state.rel='';imposedRelation=false;state.rows=8;state.edge='';clearPins();
      centerPicker.set(byId.get(ext).name);targetPicker.set(byId.get(ctx.targetId).name);$('[data-field=rel]').value='';$('.gx-path-tools').hidden=false;$('[data-action=path-toggle]').setAttribute('aria-expanded','true');resetCamera();void fetchGraph();
    }else if(!edge&&byId.has(ext)&&(contextKey!==lastExternal||(ctx.entityId&&(ext!==state.center||state.mode!=='graph'||state.target||([1,2].includes(Number(ctx.hops))&&Number(ctx.hops)!==state.hops))))){
      lastExternal=contextKey;state.rel='';state.type='';state.hops=[1,2].includes(Number(ctx.hops))?Number(ctx.hops):DEFAULT_HOPS;
      $('[data-field=rel]').value='';$('[data-field=type]').value='';$('[data-field=hops]').value=String(state.hops);
      $('.gx-path-tools').hidden=true;$('[data-action=path-toggle]').setAttribute('aria-expanded','false');
      setTab('graph');centerOn(ext);
    }
    else if(!state.center){const stock=data.stocks.find(s=>s.industryCode===state.industry)||data.stocks[0];if(stock)centerOn(stock.id);}
    else if(deferred&&graphResult&&state.mode==='graph'){deferred=false;redraw();}
    else if(oldDate!==state.date&&state.selected)inspect();
  }
  const resize=()=>{
    const diagram=$('.gx-diagram'),width=Math.round(diagram.clientWidth),height=Math.round(diagram.clientHeight);
    if(width<1||height<1||(width===viewportWidth&&height===viewportHeight))return;
    stopPose();viewportWidth=width;viewportHeight=height;narrow=width<590;
    $('.gx-svg').setAttribute('viewBox','0 0 '+width+' '+height);updateCamera();
    if(graphResult&&!suspended&&state.mode==='graph')renderScene(graphSlice());
    else if(graphResult)deferred=true;
  };
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;observer?.observe($('.gx-diagram'));resize();
  return {update,pause(){suspended=true;stopPose();
    if(motionFrame&&layoutTarget){stopMotion();positionMarks(layoutTarget);paintFocus();}
    if($('.gx-chart-dialog').open)$('.gx-chart-dialog').close();
    drag=null;textView?.pause();centerPicker.close();targetPicker.close();},destroy(){alive=false;seq++;stopMotion();reduced?.removeEventListener?.('change',onReduced);chart?.destroy();observer?.disconnect();abort.abort();centerPicker.destroy();targetPicker.destroy();textView?.destroy();root.remove();}};
}
