export const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const phaseNames={
  'left-boundary':'查找左边界','right-boundary':'检查右边界','wildcard':'截取通配字符',
  'entity1':'定位起点实体','entity2':'定位终点实体','subject':'定位起点实体','object':'定位终点实体',
  'pair':'配对实体','rule-compare':'核对中间短语','found':'记录匹配','restart':'移动候选起点',
  'bf':'BF 扫描','scan':'BF 扫描','init':'准备输入','done':'执行完成','rule':'读取规则','entity':'实体识别','relation':'关系识别','next-entity':'进入下一候选区间'
};
export function stageLabel(frame){
  if(!frame)return '等待运行';
  if(frame.kind==='done')return '执行完成';
  if(frame.kind==='found')return '记录匹配';
  if(frame.kind==='restart'&&frame.sourceFocus==='bf.restart')return '候选起点后移一字节';
  if(frame.kind==='boundary-found')return frame.stage==='entity1'?'找到起点候选':frame.stage==='entity2'?'找到终点候选':
    frame.stage==='left-boundary'?'左边界已定位':frame.stage==='right-boundary'?'右边界已定位':'固定文字已定位';
  return phaseNames[frame.stage]||phaseNames[frame.kind]||'扫描窗口';
}
export function frameMessage(f,mode){
  if(!f)return '';
  if(f.kind==='done')return '扫描结束，可在下方核对全部结果。';
  if(f.kind==='init')return '原文与模式已就绪，从第一个候选位置开始。';
  if(f.clippedWildcard)return '通配范围遇到原文边界，截取实际存在的字符。';
  if(f.kind==='found')return mode==='relation'?'两个实体间的短语符合规则，记录有向三元组。':mode==='entity'?'边界与通配范围满足规则，记录实体。':'模式全部匹配，保存本次命中位置。';
  if(f.stage==='next-entity')return '从下一候选起点继续搜索边界，已提取结果保留。';
  if(f.kind==='boundary-found')return '固定模式已定位，本次匹配区间在窗口中标绿。';
  if(f.kind==='not-found')return '剩余文本中没有再找到当前固定模式。';
  if(f.kind==='attempt')return '将模式起点对准当前候选位置，开始逐字节比较。';
  if(f.kind==='mismatch')return f.reason==='text-end'?'右侧固定边界超出了文本，本次不构成匹配。':'候选短语未通过规则检查。';
  if(f.kind==='rule')return f.lengthEqual?'中间短语与规则的字节长度一致，开始核对内容。':'中间短语与规则的字节长度不同。';
  if(f.kind==='restart'||f.restart)return '本轮失配，原文候选起点后移，模式指针复位。';
  if(f.kind==='pair'||f.stage==='pair')return '已定位两端实体，准备核对中间短语。';
  if(f.kind==='wildcard'||f.stage==='wildcard')return (f.backward?'从右边界向左':'从左边界向右')+'截取第 '+numericStep(f)+' 个通配字符，本步不计入字节比较。';
  if(typeof f.match==='boolean'&&(f.kind==='compare'||f.kind==='rule-compare'))return f.match?'当前两个 UTF-8 字节相等。':'当前两个 UTF-8 字节不同，本次比较未通过。';
  return stageLabel(f)+'。';
}
function numericStep(frame){return Number.isInteger(frame.wildcardConsumed)?frame.wildcardConsumed:frame.wildcardSteps;}
function cellChar(c){return c==='\n'?'↵':c==='\t'?'⇥':c===' '?'␣':c;}
export function markOriginal(text,items,active){
  const chars=Array.from(text),marks=Array(chars.length).fill(false);
  for(const item of items)for(let i=Math.max(0,item.start);i<Math.min(chars.length,item.end);i++)marks[i]=true;
  let result='',prev='',buffer='';
  function flush(){if(!buffer)return;const s=escapeText(buffer);result+=prev==='hit'?'<mark>'+s+'</mark>':prev==='focus'?'<mark class="tx-origin-focus">'+s+'</mark>':s;buffer='';}
  for(let i=0;i<chars.length;i++){
    const type=active&&i>=active.start&&i<active.end?'focus':marks[i]?'hit':'';
    if(i&&type!==prev)flush();
    prev=type;buffer+=chars[i];
  }
  flush();return result;
}

const utf8=new TextEncoder();
function characterMap(s){
  const chars=Array.from(s),starts=[0];
  for(const ch of chars)starts.push(starts.at(-1)+utf8.encode(ch).length);
  return {chars,starts};
}
function contiguous(a,b){
  return b?.kind==='compare'&&a.match&&a.attempt===b.attempt&&a.sourceFocus===b.sourceFocus&&a.stage===b.stage&&
    a.pattern===b.pattern&&a.offset===b.offset&&a.byteOffset===b.byteOffset&&a.ti===b.ti&&a.pi===b.pi&&
    a.byteTi+1===b.byteTi&&a.bytePi+1===b.bytePi&&(!a.event||b.event===a.event+1);
}
export function groupTextEvents(frames,text,detail='operation',hasMore=false){
  const groups=[],t=characterMap(text),patterns=new Map();
  for(let from=0;from<frames.length;){
    const first=frames[from];let to=from;
    if(detail==='operation'&&first.kind==='compare'){
      while(to+1<frames.length&&contiguous(frames[to],frames[to+1]))to++;
    }
    const end=frames[to],n=to-from+1;
    let outcome=end.kind;
    if(first.kind==='compare'){
      const key=first.pattern||'';
      if(!patterns.has(key))patterns.set(key,characterMap(key));
      const p=patterns.get(key),ti=first.ti,pi=first.pi;
      const whole=first.byteTi===t.starts[ti]&&end.byteTi+1===t.starts[ti+1]&&
                  first.bytePi===p.starts[pi]&&end.bytePi+1===p.starts[pi+1];
      if(detail==='operation'&&hasMore&&to===frames.length-1&&end.match&&
         end.byteTi+1<t.starts[ti+1]&&end.bytePi+1<p.starts[pi+1])break;
      outcome=!end.match?'mismatch':detail==='byte'?'byte':whole?'character':'partial';
    }
    groups.push({from,to,kind:first.kind,outcome,byteCount:first.kind==='compare'?n:0});
    from=to+1;
  }
  return groups;
}
export function comparisonMessage(group,text,frame,inspect=false){
  const a=Array.from(text)[frame.ti]??'∅',b=Array.from(frame.pattern||'')[frame.pi]??'∅';
  if(inspect)return '指针对准原文「'+cellChar(a)+'」与模式「'+cellChar(b)+'」，即将比较。';
  if(group.outcome==='character')return '「'+cellChar(a)+'」与「'+cellChar(b)+'」的 '+group.byteCount+' 个 UTF-8 字节全部相等。';
  if(group.outcome==='byte')return '本步所比较的两个 UTF-8 字节相等。';
  if(group.outcome==='mismatch')return (group.byteCount>1?'前 '+(group.byteCount-1)+' 个字节相等，':'')+'当前字节不同，本轮比较失败。';
  return '本步比较了 '+group.byteCount+' 个相等字节，覆盖的是字符的一部分。';
}
const classForRole={
  'left-boundary':'tx-role-left','right-boundary':'tx-role-right',wildcard:'tx-role-wildcard',
  entity:'tx-role-wildcard',entity1:'tx-role-subject',entity2:'tx-role-object',relation:'tx-role-between'
};
function setText(el,value){if(el.textContent!==value)el.textContent=value;}
function isRange(r){return r&&Number.isInteger(r.start)&&Number.isInteger(r.end)&&r.end>=r.start;}
function excerpt(map,r){return isRange(r)?map.chars.slice(r.start,r.end).join(''):'';}
function part(role,title){
  return '<div class="tx-rule-part" data-role="'+role+'" data-state="idle"><small>'+title+'</small><strong></strong></div>';
}
function sceneHeading(name){return '<div class="tx-scene-head"><b class="tx-scene-name">'+name+'</b><span class="tx-scene-status"></span></div>';}
function byteLane(code,label){
  return '<div class="tx-byte-lane" data-role="'+code+'"><small class="tx-byte-name">'+label+'</small><b class="tx-byte-glyph"></b><span class="tx-byte-slots"></span></div>';
}
function createProcessScene(host){
  host.innerHTML='<section class="tx-mode-bf" hidden>'+sceneHeading('UTF-8 字节比较')+
    '<div class="tx-byte-pair">'+byteLane('T','原文 T')+byteLane('P','模式 P')+'</div><p class="tx-byte-shift"></p></section>'+
    '<section class="tx-mode-entity" hidden>'+sceneHeading('实体截取')+'<div class="tx-rule-rail">'+part('left','左侧固定文字')+
    '<div class="tx-rule-part" data-role="capture" data-state="idle"><small>通配槽</small><strong class="tx-capture-slots"></strong></div>'+
    part('right','右侧固定文字')+'</div><p class="tx-proof-note"></p></section>'+
    '<section class="tx-mode-relation" hidden>'+sceneHeading('关系证据')+'<div class="tx-evidence-rail">'+
    part('subject','起点实体')+part('between','两者之间的原文')+part('object','终点实体')+
    '</div><p class="tx-rule-check"></p><p class="tx-proof-note"></p></section>';
  const panels=Object.fromEntries(['bf','entity','relation'].map(type=>[type,host.querySelector('.tx-mode-'+type)]));
  const laneList=[...panels.bf.querySelectorAll('.tx-byte-lane')].map(el=>({
    glyph:el.querySelector('.tx-byte-glyph'),slots:el.querySelector('.tx-byte-slots')
  }));
  const entity=panels.entity,relation=panels.relation,slots=entity.querySelector('.tx-capture-slots');
  const refs=new Map();
  for(const el of [entity,relation])for(const box of el.querySelectorAll('.tx-rule-part'))refs.set(box.dataset.role,box);
  function showPart(role,state,value){
    const box=refs.get(role);box.dataset.state=state;
    if(value!==undefined)setText(box.querySelector('strong'),value);
  }
  function syncSlots(container,count,cls){
    while(container.children.length>count)container.lastElementChild.remove();
    while(container.children.length<count){const el=document.createElement('i');el.className=cls;container.append(el);}
    return container.children;
  }
  function byteLocation(map,offset){
    let a=0,b=map.chars.length;
    while(a<b){const m=(a+b+1)>>1;if(map.starts[m]<=offset)a=m;else b=m-1;}
    if(a===map.chars.length)return '文本末端';
    return '「'+cellChar(map.chars[a])+'」的第 '+(offset-map.starts[a]+1)+' 字节';
  }
  function bfScene(t,p,f,first,phase,group){
    const isCompare=f?.kind==='compare',complete=f?.kind==='found'||f?.kind==='boundary-found';
    const inspect=phase==='inspect',sameStep=first?.kind==='compare'&&first.attempt===f?.attempt&&first.pattern===f?.pattern&&
      first.event<=f.event&&first.ti===f.ti&&first.pi===f.pi;
    const status=!f?'等待运行':isCompare?inspect?'对准待比较字节':f.match?group?.outcome==='character'?'字符的全部字节相等':'当前字节相等':'遇到不同字节':
      f.kind==='restart'?'移动候选起点':complete?'固定文字匹配':f.kind==='not-found'?'剩余文本未命中':f.kind==='done'?'扫描结束':'对齐候选位置';
    setText(panels.bf.querySelector('.tx-scene-status'),status);
    [t,p].forEach((map,i)=>{
      const lane=laneList[i],offsetKey=i?'bytePi':'byteTi',charIndex=i?f?.pi:f?.ti;
      const idx=complete?Math.max(0,(charIndex??0)-1):charIndex??0;
      const glyph=map.chars[idx],bytes=glyph?utf8.encode(glyph):[],items=syncSlots(lane.slots,bytes.length,'tx-byte-slot');
      setText(lane.glyph,glyph?cellChar(glyph):'∅');
      const current=f?.[offsetKey],start=inspect||!sameStep?current:first[offsetKey];
      for(let j=0;j<items.length;j++){
        const el=items[j],absolute=map.starts[idx]+j,active=isCompare&&start<=absolute&&absolute<=current;
        el.dataset.state=active?(inspect?'pending':!f.match&&absolute===current?'diff':'same'):complete?'same':'idle';
        el.dataset.offset=String(absolute);el.title='字节偏移 '+absolute+'，十六进制值';setText(el,bytes[j].toString(16).toUpperCase().padStart(2,'0'));
      }
    });
    let note='';
    if(f?.kind==='restart'){
      const next=f.byteOffset;
      note='候选起点从字节 '+(next-1)+' 移到 '+next+'（'+byteLocation(t,next)+'），模式从字节 0 重新比较。';
    }else if(isCompare){
      note='候选起点 '+f.byteOffset+'　·　比较 T['+(inspect?first?.byteTi??f.byteTi:f.byteTi)+'] 与 P['+(inspect?first?.bytePi??f.bytePi:f.bytePi)+']（字节偏移）';
    }else if(complete&&isRange(f)){
      note='原文字符区间 ['+f.start+', '+f.end+')';
    }else if(f?.kind==='attempt'||f?.kind==='init')note='候选起点位于原文字节 '+f.byteOffset+'。';
    setText(panels.bf.querySelector('.tx-byte-shift'),note);
  }
  function entityScene(t,f,values,context,phase){
    const rule=values.rule||f?.pattern||'',definition=/^([^*]*)(\*+)([^*]*)$/u.exec(rule);
    const [left,stars,right]=definition?definition.slice(1):['','',''];
    const count=stars.length,backward=!left&&!!right,ranges=f?.matchedRanges||[];
    const found=f?.kind==='found'&&isRange(f.entity),wild=f?.kind==='wildcard',rightCheck=f?.sourceFocus==='entity.right-compare';
    const boundary=f?.kind==='boundary-found'?f:
      (wild||rightCheck||found)&&context.activeBoundary?.kind==='boundary-found'?context.activeBoundary:null;
    const partState=(side,literal)=>{
      if(!literal)return 'idle';
      const key=side+'-boundary',anchored=boundary?.stage===key;
      if(found||anchored)return 'done';
      if(f?.stage===key)return f.kind==='not-found'||rightCheck&&(f.kind==='mismatch'||f.kind==='compare'&&!f.match&&phase!=='inspect')?'failed':'active';
      if(rightCheck&&side==='left'&&ranges.some(r=>r.role==='left-boundary'))return 'done';
      return 'idle';
    };
    showPart('left',partState('left',left),left||'无');showPart('right',partState('right',right),right||'无');
    const capture=found?f.entity:(wild||rightCheck)?ranges.find(r=>r.role==='wildcard'):null;
    const chars=isRange(capture)?t.chars.slice(capture.start,capture.end):[];
    const offset=backward?Math.max(0,count-chars.length):0,active=wild?f.wildcardIndex:-1;
    const items=syncSlots(slots,count,'tx-capture-slot');
    // Retain long rules in the DOM, while showing the active neighborhood and both ends.
    const cursor=active>=0?active:chars.length?backward?offset:chars.length-1:backward?count-1:0;
    const start=Math.max(0,Math.min(count-8,cursor-3));
    for(let i=0;i<items.length;i++){
      const el=items[i],ch=chars[i-offset];
      el.hidden=count>12&&i!==0&&i!==count-1&&(i<start||i>=start+8);
      el.dataset.index=String(i);el.dataset.state=i===active?'current':ch!==undefined?'filled':'idle';
      el.title='第 '+(i+1)+' 个通配槽';setText(el,ch!==undefined?cellChar(ch):'＊');
    }
    showPart('capture',found?'done':wild?'active':chars.length?'done':'idle');
    const status=found?'已提取 '+chars.length+' 字符':wild?'已截取 '+chars.length+' / '+count+' 字符':
      rightCheck?'核对截取后的右侧固定文字':f?.stage==='next-entity'?'转向下一候选区间':boundary?'固定边界已定位':
      f?.stage==='left-boundary'?'在原文中查找左边界':f?.stage==='right-boundary'?'在原文中查找右边界':'通配 '+count+' 个字符';
    setText(entity.querySelector('.tx-scene-status'),status);
    let note='';
    if(found){
      note='保存「'+excerpt(t,capture)+'」，原文 ['+capture.start+', '+capture.end+')。'+(f.clippedWildcard?'遇到原文边界，实际截取 '+chars.length+' / '+count+' 字符。':'');
    }else if(wild){
      note=(backward?'向左':'向右')+'取原文第 '+(f.ti+1)+' 个字符「'+cellChar(t.chars[f.ti]||'')+'」，填入第 '+(active+1)+' 个槽。';
    }else if(rightCheck){
      note='通配范围已截取，只有右侧固定文字也匹配才记录实体。';
    }else if(count){
      note=backward?'找到右边界后向左取 '+count+' 个字符。':left?'找到左边界后向右取 '+count+' 个字符。':'从原文开头依次取 '+count+' 个字符。';
    }
    if(count>12)note+=' 当前显示第 '+(start+1)+'–'+Math.min(count,start+8)+' 槽及首尾。';
    setText(entity.querySelector('.tx-proof-note'),note);
  }
  function relationScene(t,f,context,phase){
    const r=f?.matchedRanges||[],triple=f?.kind==='found'?f.triple:null;
    const pair=f?.kind==='pair'?f:context.pairFrame?.kind==='pair'?context.pairFrame:null;
    const subject=r.find(x=>x.role==='entity1')||pair?.matchedRanges?.find(x=>x.role==='entity1');
    const object=r.find(x=>x.role==='entity2')||pair?.matchedRanges?.find(x=>x.role==='entity2');
    const paired=!!(isRange(subject)&&isRange(object));
    const between=paired?{start:subject.end,end:object.start}:null;
    const rule=f?.kind==='rule'?f:context.ruleFrame?.kind==='rule'?context.ruleFrame:null;
    const checking=f?.stage==='rule-compare',failed=checking&&phase!=='inspect'&&
      (f.kind==='mismatch'||f.kind==='rule'&&!f.lengthEqual||f.kind==='compare'&&!f.match);
    const seekSubject=f?.stage==='entity1',seekObject=f?.stage==='entity2';
    const located=f?.kind==='boundary-found'&&isRange(f);
    showPart('subject',paired?'done':seekSubject?'active':'idle',paired?excerpt(t,subject):seekSubject&&located?excerpt(t,f):'待配对');
    showPart('object',paired?'done':seekObject?'active':'idle',paired?excerpt(t,object):seekObject&&located?excerpt(t,f):'待配对');
    const relationText=paired?excerpt(t,between):'';
    showPart('between',triple?'done':failed?'failed':paired?'active':'idle',paired?relationText||'空串':'待配对');
    const state=triple?'已记录有向三元组':failed?'当前规则未通过':checking?f.kind==='rule'?'核对字节长度':'核对短语字节':
      paired?'已定位一对实体':seekSubject?'查找起点候选':seekObject?'查找终点候选':'准备定位两个实体';
    setText(relation.querySelector('.tx-scene-status'),state);
    const pattern=rule?.pattern??(checking?f.pattern:undefined);
    const ruleText=triple?'规范关系　'+triple.relation:paired&&pattern!==undefined?'字面规则「'+pattern+'」　·　中间原文 '+utf8.encode(relationText).length+' 字节 / 规则 '+utf8.encode(pattern).length+' 字节':'';
    setText(relation.querySelector('.tx-rule-check'),ruleText);
    let note='';
    if(triple)note='原文区间 ['+triple.start+', '+triple.end+')，方向从起点指向终点。';
    else if(f?.kind==='pair')note='该起点只与其后最近的一次终点出现配对。';
    else if(checking)note=f.kind==='rule'&&!f.lengthEqual?'长度不同，无需逐字节比较。':failed?'本次字面规则未匹配。':
      f.kind==='rule'?'长度相同，下一步逐字节核对。':'仅当中间原文完整匹配规则，才记录关系。';
    else if(seekSubject||seekObject)note=located?'当前找到的原文区间 ['+f.start+', '+f.end+') 尚待配对。':'正在定位原文中的'+(seekSubject?'起点':'终点')+'候选。';
    setText(relation.querySelector('.tx-proof-note'),note);
  }
  return function show(mode,t,p,f,group,{values={},context={},firstFrame,phase='result'}){
    const type=panels[mode]?mode:'bf';host.dataset.mode=type;
    for(const [name,el] of Object.entries(panels))el.hidden=name!==type;
    if(type==='bf')bfScene(t,p,f,firstFrame,phase,group);
    else if(type==='entity')entityScene(t,f,values,context,phase);
    else relationScene(t,f,context,phase);
  };
}
function trackCells(track,map,attribute){
  const fragment=document.createDocumentFragment();
  const cells=map.chars.map((ch,index)=>{
    const item=document.createElement('span');item.className='tx-unit';
    const body=document.createElement('span');body.className='tx-cell'+(attribute==='p'?' tx-p':'');
    body.dataset[attribute]=String(index);body.textContent=cellChar(ch);
    const label=document.createElement('small');label.className='tx-cell-index';label.textContent=String(index);label.setAttribute('aria-hidden','true');
    item.append(body,label);fragment.append(item);return body;
  });
  track.replaceChildren(fragment);return cells;
}
export function createTextScene(board){
  board.innerHTML='<div class="tx-mode-scene"></div><div class="tx-track-scene"><div class="tx-lane-labels"><b>T</b><b>P</b></div><div class="tx-mask">'+
    '<div class="tx-camera"><div class="tx-tape tx-tape-t"></div><i class="tx-probe tx-pointer-t" aria-hidden="true">i</i>'+
    '<div class="tx-align"><div class="tx-tape tx-tape-p"></div><i class="tx-probe tx-pointer-p" aria-hidden="true">j</i></div>'+
    '<span class="tx-verdict" aria-hidden="true"></span></div></div></div><div class="tx-position"></div>';
  const q=s=>board.querySelector(s),tapeT=q('.tx-tape-t'),tapeP=q('.tx-tape-p'),align=q('.tx-align'),camera=q('.tx-camera');
  const pointerT=q('.tx-pointer-t'),pointerP=q('.tx-pointer-p'),verdict=q('.tx-verdict'),position=q('.tx-position');
  const showProcess=createProcessScene(q('.tx-mode-scene'));
  const destinations=new Map(),animations=new Set(),dirty=new Set();
  let tText=null,pText=null,t,p,ts=[],ps=[],start=0;
  function cancel(){for(const a of animations)a.cancel();animations.clear();}
  function setPos(el,x,duration,waits){
    const old=destinations.get(el);destinations.set(el,x);
    const next='translate3d('+x.toFixed(3)+'px,0,0)';
    el.style.transform=next;
    if(!duration||old===undefined||old===x||!el.animate)return;
    const a=el.animate([{transform:'translate3d('+old.toFixed(3)+'px,0,0)'},{transform:next}],{duration,easing:'cubic-bezier(.22,.68,.18,1)'});
    animations.add(a);
    waits.push(a.finished.catch(()=>{}).finally(()=>animations.delete(a)));
  }
  function update(text,f,group,options={}){
    let {duration=0,phase='result',capacity=15,detail='operation',retained=false}=options;
    cancel();
    if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)duration=0;
    board.dataset.snap=String(!duration);
    const wait=[];
    if(tText!==text){tText=text;t=characterMap(text);ts=trackCells(tapeT,t,'t');start=0;destinations.clear();}
    const pattern=f?.pattern||'';
    const changed=pText!==pattern;
    if(changed){pText=pattern;p=characterMap(pattern);ps=trackCells(tapeP,p,'p');}
    for(const el of dirty)el.classList.remove('current','verified','wildcard','equal','unequal','pointer','partial','wild','confirmed',...Object.values(classForRole));dirty.clear();
    function mark(el,...classes){if(!el)return;el.classList.add(...classes);dirty.add(el);}
    board.dataset.phase=phase;board.dataset.outcome=phase==='inspect'?'inspect':group?.outcome||'';
    const mode=options.mode||(/^(left-boundary|right-boundary|wildcard|next-entity|entity)$/.test(f?.stage)?'entity':
      /^(entity1|entity2|pair|rule-compare|relation)$/.test(f?.stage)?'relation':'bf');
    showProcess(mode,t,p,f,group,options);
    if(!f){board.dataset.ready='false';position.textContent='运行后显示对齐的原文与模式。';return Promise.resolve();}
    board.dataset.ready='true';
    const width=q('.tx-mask').clientWidth||Math.max(240,capacity*42),n=Math.min(23,Math.max(5,Math.floor(width/42))),stride=width/n;
    board.style.setProperty('--tx-cell-width',stride+'px');
    const ti=f.ti??0,pi=f.pi??0,base=f.offset??0,compare=f.kind==='compare',wild=f.kind==='wildcard';
    const byteWidth=(map,idx)=>(map.starts[idx+1]??map.starts[idx]??0)-(map.starts[idx]??0);
    const inner=(map,idx,byte)=>{const w=byteWidth(map,idx);return w?Math.max(0,Math.min(.999,(byte-map.starts[idx])/w)):0;};
    const bfFocus=String(f.sourceFocus||'').startsWith('bf.');
    const within=bfFocus&&base>=0?inner(t,base,f.byteOffset):0;
    const anchor=base+within;
    const low=Math.min(0,Math.floor(anchor)),high=Math.max(t.chars.length,Math.ceil(anchor+p.chars.length));
    const after=['found','boundary-found','not-found','done'].includes(f.kind);
    const focus=Math.max(low,Math.min(high-1,after&&f.matchedRanges?.length?f.matchedRanges[0].start:ti));
    if(focus<start+1||focus>=start+n-2)start=Math.floor(focus-n*.33);
    start=Math.max(low,Math.min(Math.max(low,high-n),start));
    setPos(camera,-start*stride,duration,wait);setPos(align,anchor*stride,changed?0:duration,wait);
    const fracT=detail==='byte'&&compare?inner(t,ti,f.byteTi)*.55:0,fracP=detail==='byte'&&compare?inner(p,pi,f.bytePi)*.55:0;
    setPos(pointerT,(ti+fracT)*stride,duration,wait);setPos(pointerP,(pi+fracP)*stride,changed?0:duration,wait);
    setPos(verdict,Math.min(Math.max(ti,start),start+n-1)*stride,duration,wait);
    for(const target of [pointerT,pointerP])target.hidden=after||mode==='relation'&&['pair','rule','mismatch'].includes(f.kind);
    const status=phase==='inspect'?'pointer':compare?(group?.outcome==='character'?'equal':f.match?'partial':'unequal'):wild?'wild':'pointer';
    if(!after){mark(ts[ti],'current',status);mark(ps[pi],'current',status);}
    const ranges=f.kind==='done'?[]:(f.matchedRanges||[]);
    for(let i=Math.max(0,start);i<Math.min(t.chars.length,start+n);i++){
      for(const r of ranges){
        if(r.start>i||r.end<=i||Number.isInteger(r.byteStart)&&(r.byteStart>t.starts[i]||r.byteEnd<t.starts[i+1]))continue;
        const role=classForRole[r.role]||(r.role==='matched'?(classForRole[f.stage]||
          (mode==='relation'&&f.stage==='rule-compare'?'tx-role-between':null)):null);
        if(role)mark(ts[i],'verified',role);else mark(ts[i],'verified');
      }
    }
    if(String(f.sourceFocus||'').startsWith('entity.')){
      for(let j=0;j<p.chars.length;j++)if(p.chars[j]==='*')mark(ps[j],'wildcard');
    }
    for(let j=Math.max(0,Math.floor(start-anchor));j<Math.min(p.chars.length,Math.ceil(start+n-anchor));j++){
      const index=j+base;
      if(within===0&&ranges.some(r=>r.start<=index&&r.end>index&&(!Number.isInteger(r.byteStart)||
        r.byteStart<=t.starts[index]&&r.byteEnd>=t.starts[index+1])))mark(ps[j],'verified');
    }
    verdict.className='tx-verdict '+status;
    verdict.textContent=compare?(phase==='inspect'?'···':group?.outcome==='character'?'＝':f.match?'·':'≠'):wild?'＊':'';
    const a=Math.max(0,start),b=Math.max(a,Math.min(t.chars.length-1,start+n-1));
    position.textContent=(retained?'已结束 · 保留最后窗口　':'')+'T ['+a+'–'+b+'] / '+t.chars.length+' 字符　　P 起点 '+base+(within?'（字符内第 '+Math.round(within*byteWidth(t,base)+1)+' 字节）':'');
    board.dataset.offset=String(base);board.dataset.byteOffset=String(f.byteOffset??'');board.dataset.cameraStart=String(start);
    return Promise.all(wait);
  }
  return {update,cancel,destroy(){cancel();board.replaceChildren();}};
}
