import { createScene } from './scene.js';

const metricNames = { volume: '成交量', close: '收盘价', changePct: '涨跌幅' };
const names = { insert: '直接插入', quick: '快速排序', heap: '堆排序', merge: '归并排序' };
const pad = n => String(n).padStart(2, '0');
const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const rangeText = (lo, hi) => lo === hi ? '[' + lo + ']' : '[' + lo + ' … ' + hi + ']';
const finite = Number.isFinite;
const emptyFrame={};
const attrs=row=>'data-record="'+esc(row.id)+'" '+(row.kind==='day'?'data-day="'+esc(row.date)+'"':'data-stock="'+esc(row.id)+'"');
const shortId=row=>row.kind==='day'?'行业合计':row.code;
function valueText(row, metric) {
  const value = row?.[metric];
  if (value == null || !finite(Number(value))) return '—';
  const num = Number(value);
  if (metric === 'changePct') return (num > 0 ? '+' : '') + num.toFixed(2) + '%';
  if (metric === 'close') return num.toFixed(2);
  if (num >= 1e8) return (num / 1e8).toFixed(2) + ' 亿';
  if (num >= 1e4) return (num / 1e4).toFixed(1) + ' 万';
  return num.toLocaleString('zh-CN');
}
function cardContents(row, metric, indexLabel) {
  return '<small>' + esc(indexLabel || shortId(row)) + '</small><strong>' + esc(row.name) + '</strong><b>' + esc(valueText(row, metric)) + '</b>';
}
function passiveButton(row, metric, selectedId, cls, label) {
  return '<button type="button" class="' + cls + '" ' + attrs(row) + ' aria-pressed="' + (row.id === selectedId) + '" aria-label="' + esc(row.name + '，' + metricNames[metric] + ' ' + valueText(row,metric)) + '">' + cardContents(row,metric,label) + '</button>';
}
function resultCards(ids, rows, metric, selectedId, heading) {
  const tail=heading==='已取出',shown=ids.length>12?(tail?ids.slice(-6):ids.slice(0,6)):ids,offset=tail?ids.length-shown.length:0;
  return '<section class="ss-results"><h3>'+heading+'<small>'+ids.length+' 项'+(shown.length<ids.length?' · 显示第 '+(offset+1)+'–'+(offset+shown.length)+' 项':'')+'</small></h3><div class="ss-ranks">'+shown.map((id,i)=>rows[id]?passiveButton(rows[id],metric,selectedId,'ss-rank','№ '+pad(offset+i+1)+' / '+shortId(rows[id])):'').join('')+'</div></section>';
}
function splitBoard(frame) {
  if(frame.kind!=='split'||!Number.isInteger(frame.mid))return '';
  return '<section class="ss-detail"><h3>区间拆分</h3><div class="ss-split"><span>'+rangeText(frame.lo,frame.hi)+'</span><i></i><div><b>'+
    rangeText(frame.lo,frame.mid)+'</b><b>'+rangeText(frame.mid+1,frame.hi)+'</b></div></div></section>';
}
function recursionBelt(frame, size) {
  const nodes=frame.recursion || [];
  if(!nodes.length)return '';
  const depth=Math.max(...nodes.map(node=>node.depth));
  const blocks=nodes.map(node=>{
    const start=node.lo/size*100,width=(node.hi-node.lo+1)/size*100;
    const title='深度 ' + node.depth + '，区间 ' + rangeText(node.lo,node.hi) + (node.pivot>=0?'，轴点 '+node.pivot:'');
    return '<span class="ss-rec-node ' + (node.id===frame.nodeId?'current ': '') + (node.state==='done'?'done':'') +
      '" style="left:' + start + '%;width:' + width + '%;top:' + (node.depth*22) + 'px" title="' + esc(title) +
      '" aria-label="' + esc(title) + '">' + rangeText(node.lo,node.hi) + '</span>';
  }).join('');
  const current=nodes.find(node=>node.id===frame.nodeId);
  return '<section class="ss-detail ss-recur"><div class="ss-buf-title"><h3>递归区间</h3><small>' + (current?'当前深度 '+current.depth+' · '+rangeText(current.lo,current.hi):'共 '+nodes.length+' 个分区') + '</small></div><div class="ss-recur-scroll" tabindex="0" aria-label="递归区间图"><div style="min-width:' + Math.max(280,size*25) + 'px;height:' + ((depth+1)*22) + 'px">' + blocks + '</div></div></section>';
}

const location=(area,index)=>({area,index});
const locName=p=>({slot:'下标',left:'左段',right:'右段',out:'缓冲',rank:'结果',held:'暂存区'}[p.area])+(p.area==='held'?'':' ['+p.index+']');
function actionFor(algorithm,p,f,rows,metric){
  const A=f.active||[],held=f.held?.id,slot=i=>location('slot',i),hold=location('held',0);
  const name=id=>rows[id]?.name||'';
  const move=(id,from,to,verb)=>!rows[id]||!from||!to?null:{id,from,to,verb,text:name(id)+'　'+locName(from)+' → '+locName(to)};
  const pair=(a,b,labels)=>{
    if(!rows[a]||!rows[b])return null;
    const left=rows[a][metric],right=rows[b][metric],op=left===right?'=':left>right?'＞':'＜';
    const value=id=>Number(rows[id][metric]).toLocaleString('zh-CN',{maximumFractionDigits:6})+(metric==='changePct'?'%':'');
    return {pair:[a,b],verb:'比较',text:labels[0]+' '+name(a)+' '+value(a)+'　'+op+'　'+labels[1]+' '+name(b)+' '+value(b)};
  };
  if(f.kind==='compare'){
    if(algorithm==='heap'&&f.compareKind==='children')return pair(f.order[A[0]],f.order[A[1]],['左孩子','右孩子']);
    const i=algorithm==='heap'?A[1]:A[0];return pair(f.order[i],held,['['+i+']',algorithm==='quick'?'枢轴':'暂存']);
  }
  if(f.kind==='mergeCompare')return pair(f.leftOrder[f.li],f.rightOrder[f.ri],['左 ['+f.li+']','右 ['+f.ri+']']);
  if(f.kind==='hold')return move(held,slot(f.hole),hold,algorithm==='quick'?'提起枢轴':'提起暂存');
  if(f.kind==='move'&&p){
    const from=f.hole,to=p.hole;
    if(from===to)return {verb:'原位赋值',text:'两侧指针在下标 ['+from+'] 相遇，空位保持在原处。'};
    if(from>=0&&to>=0&&p.order?.[from]===f.order?.[to])return move(f.order[to],slot(from),slot(to),algorithm==='insert'?'右移让位':'移入空位');
  }
  if((f.kind==='place'||f.kind==='partition')&&p?.held&&p.hole>=0)return move(p.held.id,hold,slot(p.hole),algorithm==='quick'?'枢轴落位':'写回空位');
  if(f.kind==='replaceRoot')return move(f.order[0],slot(A[1]),slot(0),'末项补根');
  if(f.kind==='pick')return move(f.result.at(-1),slot(0),location('rank',f.result.length-1),'取出堆顶');
  if(f.kind==='mergePick'){
    const id=f.outOrder.at(-1),side=f.li>0&&f.leftOrder[f.li-1]===id?'left':'right';
    return move(id,location(side,(side==='left'?f.li:f.ri)-1),location('out',f.outOrder.length-1),'写入缓冲');
  }
  if(f.kind==='mergeWrite')return move(f.order[A[0]],location('out',A[0]-f.lo),slot(A[0]),'回写序列');
  return null;
}
let trailId=0;
function createTransfer(shell){
  const arrow='ss-route-arrow-'+(++trailId);
  const layer=document.createElement('div');layer.className='ss-flight-layer';layer.hidden=true;layer.setAttribute('aria-hidden','true');
  layer.innerHTML='<svg><defs><marker id="'+arrow+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1 9 5 1 9" fill="none" stroke="#e7ed96" stroke-width="1.8"/></marker></defs><path class="ss-flight-path" marker-end="url(#'+arrow+')"/><circle class="ss-route-start" r="4"/></svg><div class="ss-token ss-flight-card"></div>';
  shell.append(layer);
  const token=layer.querySelector('.ss-flight-card'),path=layer.querySelector('.ss-flight-path'),startDot=layer.querySelector('.ss-route-start');
  let running=null,target=null,source=null,mirror=null;
  function stop(){
    if(running){running.onfinish=null;running.oncancel=null;running.cancel();running=null;}
    target?.classList.remove('ss-awaiting','ss-landed');source?.classList.remove('ss-departing');
    mirror?.classList.remove('ss-awaiting','ss-landed');target=source=mirror=null;layer.hidden=true;
  }
  function measure(el){
    if(!el||el.hidden||el.closest('[hidden]'))return null;
    const r=el.getBoundingClientRect();if(r.width<1||r.height<1)return null;
    const clip=el.closest('.ss-buffer>div,.ss-viewport,.sc-viewport,.ss-ranks');
    if(clip){const c=clip.getBoundingClientRect();
      if(c.width>0&&(r.left+r.width*.52<c.left||r.left+r.width*.48>c.right||r.top+r.height*.65<c.top||r.top+r.height*.35>c.bottom))return null;}
    return r;
  }
  function fly(from,dest,depart,row,metric,action,event,duration,actualDestination){
    const to=measure(dest);if(!from||!to||!duration||!token.animate)return 0;
    const b=shell.getBoundingClientRect(),sx=from.left-b.left+from.width/2,sy=from.top-b.top+from.height/2;
    const ex=to.left-b.left+to.width/2,ey=to.top-b.top+to.height/2;
    const cx=(sx+ex)/2,cy=(sy+ey)/2-Math.min(42,Math.hypot(ex-sx,ey-sy)*.20);
    const width=Math.min(159,Math.max(80,to.width)),height=Math.min(76,Math.max(50,to.height));
    token.style.width=width+'px';token.style.height=height+'px';token.innerHTML=cardContents(row,metric);
    token.dataset.record=row.id;token.dataset.event=String(event);token.dataset.from=locName(action.from);token.dataset.to=locName(action.to);
    layer.hidden=false;token.hidden=false;layer.dataset.stage='moving';target=dest;source=depart;mirror=actualDestination!==target?actualDestination:null;mirror?.classList.add('ss-awaiting');target.classList.add('ss-awaiting');source?.classList.add('ss-departing');
    startDot.setAttribute('cx',sx);startDot.setAttribute('cy',sy);
    path.setAttribute('d','M'+sx+' '+sy+' Q'+cx+' '+cy+' '+ex+' '+ey);
    const frame=t=>{const u=1-t,x=u*u*sx+2*u*t*cx+t*t*ex,y=u*u*sy+2*u*t*cy+t*t*ey;
      return {transform:'translate('+(x-width/2)+'px,'+(y-height/2)+'px)',offset:t};};
    running=token.animate([0,.18,.39,.63,.82,1].map(frame),{duration,easing:'cubic-bezier(.33,.04,.2,1)',fill:'both'});
    running.onfinish=()=>{
      running.onfinish=running.oncancel=null;running.cancel();running=null;
      token.hidden=true;layer.dataset.stage='landed';target.classList.remove('ss-awaiting');target.classList.add('ss-landed');mirror?.classList.remove('ss-awaiting');mirror?.classList.add('ss-landed');
      source?.classList.remove('ss-departing');
    };
    running.oncancel=stop;return duration;
  }
  return {stop,measure,fly};
}

export function createSortScene(host,{onSelect}={}) {
  const shell=document.createElement('div');shell.className='ss-scene';
  shell.innerHTML='<div class="ss-motion-note" hidden><b></b><span></span></div><div class="ss-bridge" hidden><div class="ss-bridge-slot"><small></small><b></b></div><i>→</i><div class="ss-bridge-slot"><small></small><b></b></div></div><section class="ss-navigator" hidden><div class="ss-map-head"><b>全序列索引</b><small></small></div><svg class="ss-overview-map" viewBox="0 0 900 86" preserveAspectRatio="none" role="img" aria-label="所有记录的当前键值分布"></svg><div class="ss-window"><span></span><label>定位下标 <input type="range" min="0" step="1" value="0" aria-label="全局序列下标"></label></div></section><div class="ss-heap-host"></div><div class="ss-array"><div class="ss-track-head"><span></span><small></small></div><div class="ss-viewport" tabindex="0" aria-label="可滚动的排序序列"><div class="ss-sheet"><div class="ss-slots"></div><div class="ss-moving"></div></div></div></div><div class="ss-extra"></div>';
  host.append(shell);
  const $=s=>shell.querySelector(s),heapHost=$('.ss-heap-host'),array=$('.ss-array'),viewport=$('.ss-viewport'),sheet=$('.ss-sheet'),slots=$('.ss-slots'),moving=$('.ss-moving'),extra=$('.ss-extra');
  const heap=createScene(heapHost,{onSelect});
  const cards=new Map();
  let lastState=null, previousFrame=null, previousRowIds='', lastAlgorithm='', lastWidth=0, extraMark='',windowStart=0,manualWindow=false,localHeapRoot=0,windowRound='';
  function setExtra(html){
    if(extraMark===html)return;extraMark=html;
    if(!html.includes('data-record=')){extra.innerHTML=html;return;}
    const template=document.createElement('template');template.innerHTML=html;
    const old=new Map([...extra.querySelectorAll('button[data-record]')].map(b=>[b.dataset.record,b]));
    for(const incoming of template.content.querySelectorAll('button[data-record]')){
      const keep=old.get(incoming.dataset.record);if(!keep)continue;
      for(const a of [...keep.attributes])if(!incoming.hasAttribute(a.name))keep.removeAttribute(a.name);
      for(const a of incoming.attributes)keep.setAttribute(a.name,a.value);
      if(keep.innerHTML!==incoming.innerHTML)keep.innerHTML=incoming.innerHTML;
      incoming.replaceWith(keep);old.delete(keep.dataset.record);
    }
    extra.replaceChildren(template.content);
  }
  const click = event=>{
    const button=event.target.closest('button[data-record]');
    if(button&&shell.contains(button)&&!button.closest('.ss-heap-host'))onSelect?.(button.dataset.record);
  };
  shell.addEventListener('click', click);
  function rowSprite(key,row,slot,x,y,style,info,metric,selectedId) {
    let card=cards.get(key);
    if(!card){card=document.createElement('button');card.type='button';cards.set(key,card);moving.append(card);}
    const content=cardContents(row,metric);
    if(card._content!==content){card.innerHTML=content;card._content=content;}
    card.className='ss-card '+style;card.dataset.record=row.id;
    if(row.kind==='day'){card.dataset.day=row.date;delete card.dataset.stock;}else{card.dataset.stock=row.id;delete card.dataset.day;}
    card.dataset.slot=String(slot);card.dataset.note=info;
    card.style.transform='translate('+x+'px,'+y+'px)';
    card.setAttribute('aria-pressed',String(selectedId===row.id));
    card.setAttribute('aria-label',row.name+'，'+metricNames[metric]+' '+valueText(row,metric)+(info?'，'+info:''));
  }
  function paintBuffers(f,state){
    const {lo,mid,hi}=f;
    if(!f.leftOrder){setExtra(splitBoard(f));return;}
    if(!extra.querySelector('.ss-buffers')){
      const group=(area,title)=>'<section class="ss-buffer" data-buffer="'+area+'"><h4>'+title+' <small></small></h4><div></div></section>';
      extra.innerHTML='<section class="ss-detail ss-buffers"><div class="ss-buf-title"><h3>归并缓冲区</h3><small></small></div><div class="ss-inputs">'+group('left','左输入')+group('right','右输入')+'</div>'+group('out','临时输出')+'</section>';
    }
    extraMark=null;extra.querySelector('.ss-buf-title small').textContent=rangeText(lo,hi);
    for(const [area,ids,cursor] of [['left',f.leftOrder,f.li],['right',f.rightOrder,f.ri],['out',f.outOrder,null]]){
      const section=extra.querySelector('[data-buffer="'+area+'"]'),list=section.lastElementChild;
      const focus=area==='out'&&f.kind==='mergeWrite'?f.active[0]-lo:cursor??Math.max(0,ids.length-1);
      const limit=state.compact?4:6,start=ids.length>12?Math.max(0,Math.min(ids.length-limit,focus-1)):0;
      const idsShown=ids.length>12?ids.slice(start,start+limit):ids;
      section.querySelector('small').textContent=ids.length+' 项'+(idsShown.length<ids.length?' · ['+start+'–'+(start+idsShown.length-1)+']':'')+(area==='out'?'':' · '+rangeText(area==='left'?lo:mid+1,area==='left'?mid:hi));
      const old=new Map([...list.querySelectorAll('button')].map(el=>[el.dataset.record,el]));
      if(idsShown.length)list.querySelector('.ss-empty-slot')?.remove();
      idsShown.forEach((id,j)=>{
        const row=state.rows[id],i=j+start;let token=old.get(row.id);
        if(!token){token=document.createElement('button');token.type='button';}
        old.delete(row.id);token.dataset.record=row.id;token.dataset.index=i;
        if(row.kind==='day')token.dataset.day=row.date;else token.dataset.stock=row.id;
        token.className='ss-token'+(cursor!=null&&i<cursor?' used':'')+(cursor===i?' head':'');
        const html=cardContents(row,state.metric,'['+i+'] '+shortId(row));
        if(token._html!==html){token.innerHTML=html;token._html=html;}
        token.setAttribute('aria-pressed',String(state.selectedId===row.id));
        if(list.children[j]!==token)list.insertBefore(token,list.children[j]||null);
      });
      for(const item of old.values())item.remove();
      if(!ids.length&&!list.children.length)list.innerHTML='<span class="ss-empty-slot">空</span>';
      const item=[...list.children].find(el=>+el.dataset.index===focus);
      if(item&&list.clientWidth){const left=item.offsetLeft,right=left+item.offsetWidth;
        if(left<list.scrollLeft)list.scrollLeft=left;else if(right>list.scrollLeft+list.clientWidth)list.scrollLeft=right-list.clientWidth;}
    }
  }
  function render(input) {
    lastState=input;
    const {rows=[],algorithm='heap',metric='volume',mode='overview',selectedId,compact=false}=input;
    const frame=input.frame||emptyFrame,frozen=mode==='overview',f=frozen?emptyFrame:frame;
    const rowIds=metric+'|'+input.direction+'|'+rows.map(r=>r.id).join('|'), newInput=lastAlgorithm!==algorithm||rowIds!==previousRowIds;
    const frameChanged=newInput||previousFrame!==f;
    const hasResult=mode==='result' && Array.isArray(frame.result);
    const podium=hasResult&&algorithm==='heap'&&frame.result.length<=3&&!compact;
    const results=hasResult&&!podium;
    const largeHeap=algorithm==='heap'&&rows.length>47&&!results;
    const useHeap=algorithm==='heap'&&(!results)&&!largeHeap;
    const nav=$('.ss-navigator'),range=$('.ss-window input'),n=rows.length;
    const available=host.clientWidth||580,maxFit=Math.max(3,Math.floor((available-14)/(compact?92:108)));
    const span=n<=15?n:Math.min(n,maxFit,compact?6:9),maxStart=Math.max(0,n-span);
    const ord=Array.isArray(f.order)?f.order:rows.map((_,i)=>i);
    if(newInput){windowStart=0;localHeapRoot=0;windowRound='';}
    const focus=f.active?.[0];
    // Keep neighboring slots stationary during an insertion, partition or
    // merge. A far pointer uses one of the reserved visible positions.
    const round=algorithm==='insert'&&Number.isInteger(f.hi)?'i'+f.hi:
      algorithm==='quick'&&f.range?'q'+f.range.join('-'):
      algorithm==='merge'&&Number.isInteger(f.mid)?'m'+f.lo+'-'+f.hi:'';
    const anchor=round?(algorithm==='insert'?f.hi:algorithm==='quick'?f.range[0]:f.lo):focus;
    if(!manualWindow&&frameChanged&&(!round||round!==windowRound)&&Number.isInteger(anchor)&&(anchor<windowStart||anchor>=windowStart+span))
      windowStart=Math.max(0,Math.min(maxStart,anchor-Math.floor(span/2)));
    windowRound=round;
    windowStart=Math.min(maxStart,windowStart);
    const visible=Array.from({length:span},(_,i)=>windowStart+i);
    if(!manualWindow&&n>span&&span>=3){
      const endpoints=[...new Set([...(f.active||[]),f.hole].filter(i=>Number.isInteger(i)&&i>=0&&i<n))];
      for(const i of endpoints)if(!visible.includes(i)){
        const candidates=visible.filter(j=>!endpoints.includes(j));if(!candidates.length)break;
        const swap=i<visible[0]?candidates[0]:candidates.at(-1);visible[visible.indexOf(swap)]=i;
      }
      visible.sort((a,b)=>a-b);
    }
    const runs=[];
    for(const i of visible){if(runs.length&&runs.at(-1)[1]===i-1)runs.at(-1)[1]=i;else runs.push([i,i]);}
    const displayed=runs.map(([a,b])=>rangeText(a,b)).join('、');
    shell.dataset.window=n>span&&!useHeap?displayed:'';
    nav.hidden=!n||results||useHeap;
    if(!nav.hidden){
      const values=rows.map(r=>Number(r[metric])||0),lo=Math.min(0,...values),hi=Math.max(0,...values),dy=hi-lo||1;
      const y=v=>73-(v-lo)*64/dy,base=y(0),stroke=Math.max(.8,Math.min(12,900/n*.65)),paths=['','',''];
      const high=new Set(f.active||[]),done=new Set(f.sorted||[]);
      ord.forEach((id,i)=>{if(id<0)return;const x=(i+.5)*900/n;paths[high.has(i)?2:done.has(i)?1:0]+='M'+x.toFixed(1)+' '+base.toFixed(1)+'V'+y(values[id]).toFixed(1);});
      $('.ss-overview-map').innerHTML='<path d="M0 '+base+'H900" class="ss-map-base"/>'+paths.map((d,i)=>'<path class="ss-map-bars t'+i+'" stroke-width="'+stroke+'" d="'+d+'"/>').join('')+
        runs.map(([a,b])=>'<rect class="ss-map-focus" x="'+(900*a/n)+'" y="1" width="'+((b-a+1)*900/n)+'" height="83"/>').join('');
      $('.ss-map-head small').textContent=metricNames[metric]+' · '+n+(rows[0]?.kind==='day'?' 个交易日':' 支股票');
      $('.ss-window span').textContent='下标 '+displayed+' / 0–'+(n-1);
      range.max=String(maxStart);range.value=String(windowStart);range.disabled=!maxStart;
    }
    shell.classList.toggle('ss-small',compact);shell.dataset.algorithm=algorithm;
    heapHost.hidden=!useHeap || !rows.length;array.hidden=useHeap||results||largeHeap||!rows.length;
    lastAlgorithm=algorithm;previousRowIds=rowIds;previousFrame=f;
    if(!rows.length){setExtra('<div class="ss-no-data">当日无可排序记录</div>');return;}
    if(results){setExtra(resultCards(frame.result,rows,metric,selectedId,'排序结果'));return;}
    if(largeHeap){
      const active=new Set(f.active||[]),focusId=Number.isInteger(focus)&&focus>=windowStart&&focus<windowStart+span?focus:windowStart;
      const covers=(root,index)=>index===root||index===2*root+1||index===2*root+2||(index>=4*root+3&&index<=4*root+6);
      if(newInput||f.kind==='hold'||f.kind==='pick'||!covers(localHeapRoot,focusId))localHeapRoot=focusId;
      if(f.kind==='compare'&&(f.active||[]).some(i=>!covers(localHeapRoot,i)))
        localHeapRoot=f.compareKind==='children'?Math.floor((focusId-1)/2):focusId;
      const rootSlot=localHeapRoot;
      shell.dataset.window='堆根 ['+rootSlot+']';
      const levels=[[rootSlot],[2*rootSlot+1,2*rootSlot+2],[4*rootSlot+3,4*rootSlot+4,4*rootSlot+5,4*rootSlot+6]];
      const slots=levels.map(level=>'<div class="ss-sublevel">'+level.map(i=>{
        if(i>=(f.heapSize??n))return '<i></i>';
        const r=rows[ord[i]];if(!r)return '<span class="ss-subhole" data-index="'+i+'">['+i+'] 空位</span>';
        return passiveButton(r,metric,selectedId,'ss-token'+(active.has(i)?' head':''),'['+i+'] '+shortId(r)).replace('<button ','<button data-slot="'+i+'" ');
      }).join('')+'</div>').join('');
      const held=rows[f.held?.id],heldBlock=held?'<div class="ss-local-held">暂存 '+passiveButton(held,metric,selectedId,'ss-token',shortId(held))+'</div>':'';
      setExtra('<section class="ss-subtree"><h3>局部堆树 <small>根下标 '+rootSlot+' · 有效堆 '+(f.heapSize??n)+' 项</small></h3>'+slots+heldBlock+'</section>'+(f.result?.length?resultCards(f.result,rows,metric,selectedId,'已取出'):''));
      return;
    }
    if(useHeap){
      const detached=mode==='algorithm'&&(compact||f.task==='full-sort'||(f.result?.length||0)>3);
      heap.update({...input,frame:f,externalResults:detached});
      setExtra(detached&&f.result?.length?resultCards(f.result,rows,metric,selectedId,'已取出'):'');
      return;
    }
    if(newInput){moving.replaceChildren();cards.clear();viewport.scrollLeft=0;}
    const trackWidth=viewport.clientWidth||host.clientWidth||580;
    const minW=compact?93:112,maxW=compact?128:154;
    const step=Math.min(maxW,Math.max(minW,Math.floor((trackWidth-20)/Math.max(1,span))));
    const w=span*step+20,held=f.held?.id,hole=f.hole??-1,hasHeld=Number.isInteger(held)&&!!rows[held];
    const isQuick=algorithm==='quick',isMerge=algorithm==='merge';
    const order=Array.isArray(f.order)?f.order:rows.map((_,i)=>i);
    const active=new Set(f.active||[]),sorted=new Set(f.sorted||[]);
    const nativeRange=Array.isArray(f.range)?f.range:null;
    const showPointers=isQuick&&nativeRange&&['hold','move','compare','partition'].includes(f.kind);
    const hasParking=!isMerge;
    const parkedY=11, rowY=hasParking?(compact?83:91):18;
    const h=rowY+(compact?64:74)+36+(showPointers?21:0);
    sheet.style.width=w+'px';sheet.style.height=h+'px';sheet.style.setProperty('--ss-step',step+'px');sheet.style.setProperty('--ss-row',rowY+'px');
    const head=$('.ss-track-head span'),note=$('.ss-track-head small');
    head.textContent=isQuick?'分区工作区':isMerge?'写回序列':'插入工作区';
    note.textContent=metricNames[metric]+' / '+(input.direction==='desc'?'降序':'升序')+' · '+n+(rows[0]?.kind==='day'?' 个交易日':' 支股票');
    let marks='';
    for(const [offset,i] of visible.entries()){
      let pointer='';
      if(showPointers){if(i===f.lo)pointer+='L';if(i===f.hi)pointer+=(pointer?' / ':'')+'R';}
      const prefix=algorithm==='insert'&&['hold','compare','move'].includes(f.kind)&&i<f.hi;
      const inRange=isQuick&&nativeRange&&i>=nativeRange[0]&&i<=nativeRange[1];
      const emptySlot=i===hole;
      marks+='<div data-index="'+i+'" class="ss-slot '+(offset&&i!==visible[offset-1]+1?'ss-break ':'')+(emptySlot?'hole ':'')+((prefix||inRange||sorted.has(i))?'range':'')+'" style="left:'+(10+visible.indexOf(i)*step)+'px">'+
        (emptySlot?'<em>空位</em>':'')+'<small>'+pad(i)+'</small>'+(pointer?'<b>'+pointer+'</b>':'')+'</div>';
    }
    if(hasParking){
      const rangeLabel=hasHeld?(isQuick?'轴点暂存':'待插入元素'):(isQuick&&nativeRange?'当前分区 '+rangeText(...nativeRange):algorithm==='insert'&&sorted.size?'已就位前缀 '+sorted.size+' 项':'原始输入');
      marks+='<span class="ss-parking-label">'+rangeLabel+'</span>';
    }
    slots.innerHTML=marks;
    const used=new Set();
    order.forEach((id,i)=>{
      if(!visible.includes(i)||id<0||!rows[id])return;
      // Native merge write-back can repeat a record in two slots while copying.
      const key=isMerge?'slot:'+i:'stock:'+id;used.add(key);
      const style=active.has(i)?'active':sorted.has(i)?'sorted':'';
      rowSprite(key,rows[id],i,10+visible.indexOf(i)*step,rowY,style,'',metric,selectedId);
    });
    if(hasHeld){
      const key='stock:'+held;used.add(key);
      rowSprite(key,rows[held],-1,10,parkedY,'held',isQuick?'轴点':'暂存',metric,selectedId);
    }
    for(const [key,card] of cards)if(!used.has(key)){card.remove();cards.delete(key);}
    if(frameChanged&&f.active?.length&&viewport.clientWidth>0){
      const i=visible.indexOf(f.active[0]),left=5+i*step,right=left+step+8;
      if(left<viewport.scrollLeft)viewport.scrollLeft=left;
      else if(right>viewport.scrollLeft+viewport.clientWidth)viewport.scrollLeft=right-viewport.clientWidth;
    }
    const oldTop=extra.querySelector('.ss-recur-scroll')?.scrollTop||0,oldLeft=extra.querySelector('.ss-recur-scroll')?.scrollLeft||0;
    if(isMerge)paintBuffers(f,{rows,metric,selectedId,compact});else setExtra(isQuick?recursionBelt(f,n):'');
    const rec=extra.querySelector('.ss-recur-scroll');
    if(rec){
      rec.scrollTop=oldTop;rec.scrollLeft=oldLeft;
      const node=f.recursion?.find(item=>item.id===f.nodeId);
      if(frameChanged&&node&&rec.clientHeight&&node.depth*22>rec.scrollTop+rec.clientHeight-22)rec.scrollTop=node.depth*22-rec.clientHeight+22;
    }
  }
  const transfer=createTransfer(shell),note=$('.ss-motion-note'),bridge=$('.ss-bridge');
  let rendered=null,series='',running=0,lit=[],comparisonAnimations=[];
  function cancelMotion(){
    transfer.stop();comparisonAnimations.forEach(a=>a.cancel());comparisonAnimations=[];
    lit.forEach(el=>el.classList.remove('ss-comparing'));lit=[];running=0;
  }
  function findMark(p,id,{empty=false}={}){
    if(!p)return null;
    const scope={slot:'[data-slot="'+p.index+'"]',held:'.held,[data-status=held],.ss-local-held button',left:'[data-buffer=left] button',right:'[data-buffer=right] button',out:'[data-buffer=out] button',rank:'.ss-rank,.sc-card[data-status=winner]'}[p.area];
    const record=[...shell.querySelectorAll(scope)].find(el=>el.dataset.record===id&&!el.closest('[hidden]'));
    return record||(empty&&p.area==='slot'?shell.querySelector('.ss-slot[data-index="'+p.index+'"],.ss-subhole[data-index="'+p.index+'"]'):null);
  }
  function selectedOnly(id){
    for(const b of shell.querySelectorAll('button[data-record]')){
      b.setAttribute('aria-pressed',String(b.dataset.record===id));
      if(b.classList.contains('sc-card'))b.dataset.selected=b.dataset.record===id?'yes':'no';
    }
  }
  function update(input,layoutOnly=false){
    const f=input.frame||emptyFrame,rows=input.rows||[],metric=input.metric||'volume',algo=input.algorithm||'heap';
    const key=[algo,metric,input.direction,rows.map(r=>r.id).join('|')].join('/');
    const same=series===key,prev=same?rendered?.frame:null;
    if(!layoutOnly&&same&&(prev===f||(Number.isInteger(f.event)&&prev?.event===f.event))&&input.mode===rendered?.mode){
      if(input.motion==='reset'||(input.motion==='seek'&&input.selectedId===lastState?.selectedId))cancelMotion();
      selectedOnly(input.selectedId);lastState=input;return 0;
    }
    const consecutive=same&&Number.isInteger(f.event)&&prev?.event===f.event-1&&(!input.previousFrame||input.previousFrame.event===prev.event);
    const action=actionFor(algo,consecutive?prev:null,f,rows,metric);
    const step=!layoutOnly&&input.motion==='step'&&consecutive;
    const duration=step&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?Math.max(0,Math.min(2000,input.durationMs??input.duration??610)):0;
    cancelMotion();
    const row=rows[action?.id],origin=row&&findMark(action.from,row.id);
    const oldBox=origin&&transfer.measure(origin);
    const oldWindow=shell.dataset.window||'';
    render(input);series=key;rendered=input;
    const contextChanged=oldWindow&&shell.dataset.window&&oldWindow!==shell.dataset.window;
    shell.dataset.motion=step?'step':layoutOnly?'layout':input.motion==='reset'?'reset':'seek';
    shell.dataset.event=String(f.event??0);
    const boundary=input.motion==='step'&&!consecutive&&prev&&f.event!==prev.event;
    const seeked=!layoutOnly&&prev&&!step&&(boundary||input.motion==='seek')&&prev.event!==f.event;
    const prefix=seeked?'已定位事件 '+f.event+'　·　':'';
    note.hidden=!(action||seeked||contextChanged);note.firstElementChild.textContent=action?.verb||(seeked?'定位':'局部视窗');
    note.lastElementChild.textContent=prefix+(action?.text||'')+(contextChanged?'　·　视窗 '+shell.dataset.window:'');
    bridge.hidden=true;
    if(action?.pair){
      const ids=new Set(action.pair.map(i=>rows[i]?.id));
      lit=[...shell.querySelectorAll('button[data-record]')].filter(el=>ids.has(el.dataset.record)&&!el.closest('[hidden]')&&(!el.closest('.ss-buffers')||el.classList.contains('head')));
      lit.forEach(el=>el.classList.add('ss-comparing'));
      if(duration)for(const el of lit)if(el.animate)comparisonAnimations.push(el.animate([{outlineOffset:'1px'},{outlineOffset:'4px'},{outlineOffset:'1px'}],{duration,easing:'ease-in-out'}));
      return comparisonAnimations.length?duration:0;
    }
    if(!row||!step||!duration)return 0;
    let from=oldBox||transfer.measure(findMark(action.from,row.id,{empty:true})),dest=findMark(action.to,row.id);
    const actualDestination=dest,targetBox=transfer.measure(dest);
    // A distant slot may be outside the scroll clip. Show the same native
    // transfer in a two-slot detail view instead of animating an invisible card.
    const clipH=window.innerHeight||700;
    if(!from||!targetBox||Math.hypot(from.left+from.width/2-targetBox.left-targetBox.width/2,from.top+from.height/2-targetBox.top-targetBox.height/2)<20||Math.abs((from.top+from.height/2)-(targetBox.top+targetBox.height/2))>clipH*.65){
      bridge.hidden=false;note.lastElementChild.textContent+='　·　放大起点与落点';
      const [a,b]=bridge.querySelectorAll('.ss-bridge-slot');
      a.firstElementChild.textContent=locName(action.from);b.firstElementChild.textContent=locName(action.to);
      a.lastElementChild.textContent=b.lastElementChild.textContent=row.name+'　'+valueText(row,metric);
      from=transfer.measure(a.lastElementChild);dest=b.lastElementChild;
    }
    running=transfer.fly(from,dest,origin,row,metric,action,f.event,duration,actualDestination);
    return running;
  }

  const slider=$('.ss-window input');
  slider.addEventListener('input',()=>{if(lastState){windowStart=Number(slider.value);manualWindow=true;update(lastState,true);manualWindow=false;}});
  $('.ss-overview-map').addEventListener('click',e=>{if(!lastState||!Number(slider.max))return;const rect=e.currentTarget.getBoundingClientRect();if(!rect.width)return;windowStart=Math.round(Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*Number(slider.max));manualWindow=true;update(lastState,true);manualWindow=false;});
  const observer=new ResizeObserver(()=>{
    const width=host.clientWidth;
    if(width!==lastWidth){lastWidth=width;if(lastState)update(lastState,true);}
  });
  observer.observe(host);
  return {update,pause:cancelMotion,cancelMotion,destroy(){cancelMotion();observer.disconnect();heap.destroy();shell.removeEventListener('click',click);shell.remove();cards.clear();lastState=null;}};
}
