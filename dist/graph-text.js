import {loadResearchData} from './research-data.js';
import {escapeText,stageLabel,frameMessage,createTextScene,groupTextEvents,comparisonMessage} from './text-scene.js';

const methods={bf:'BF 查词',entity:'识别实体',relation:'抽取关系'};
const fields={
  bf:[['pattern','匹配词']],
  entity:[['rule','通配规则']],
  relation:[['entity1','起点实体'],['entity2','终点实体']]
};
const charCount=value=>Array.from(value||'').length;
const utf8=new TextEncoder();
const numeric=x=>Number.isFinite(x)?x:'—';
function createCases(data){
  const companies=data.stocks.filter(s=>['属于行业大类','上市于'].every(r=>data.triples.some(t=>t.source===s.id&&t.relation===r))).slice(0,2).map(s=>s.name);
  if(!companies.length)return [{id:'empty',label:'空库示例',source:'教学文本（非股票事实）',entries:{bf:{text:'示例文字',pattern:'示例'},entity:{text:'示例文字',rule:'**文字'},relation:{text:'甲属于乙',entity1:'甲',between:'属于',entity2:'乙',relation:'行业大类'}}}];
  const facts=relation=>companies.map(name=>data.triples.find(t=>t.sourceName===name&&t.relation===relation));
  const make=(id,label,facts,phrase)=>{
    const [one]=facts,text=facts.map(t=>t.sourceName+phrase+t.targetName+'。').join('');
    return {id,label,source:facts.map(t=>t.sourceName).join(' / '),entries:{
      bf:{text,pattern:one.targetName},entity:{text,rule:'*'.repeat(charCount(one.sourceName))+phrase},
      relation:{text,entity1:one.sourceName,between:phrase,entity2:one.targetName,relation:one.relation}
    }};
  };
  const industry=make('industry','行业归属',facts('属于行业大类'),'属于');
  const market=make('exchange','上市交易所',facts('上市于'),'上市于');
  const miss={id:'miss',label:'未命中对照',source:industry.source,entries:{
    bf:{...industry.entries.bf,pattern:market.entries.bf.pattern},
    entity:{...industry.entries.entity,rule:market.entries.entity.rule},
    relation:{...industry.entries.relation,between:'隶属'}
  }};
  return [industry,market,miss];
}
function phasesFor(mode,v){
  if(mode==='bf')return [['compare','字符比较'],['restart','失配回退'],['found','下一处命中']];
  if(mode==='relation')return [['subject','定位起点'],['object','定位终点'],['pair','实体配对'],['rule','核验短语'],['found','记录三元组']];
  const star=v.rule.indexOf('*'),right=v.rule.slice(v.rule.lastIndexOf('*')+1);
  return [...(star>0||right?[['boundary',star>0?'定位左边界':'定位右边界']]:[]),['wildcard','通配截取'],
    ...(star>0&&right?[['verify','验证右边界']]:[]),['found','记录实体']];
}
function milestone(f,mode){
  if(f.kind==='found')return 'found';
  if(mode==='bf')return f.kind==='compare'?'compare':f.kind==='restart'?'restart':'';
  if(mode==='relation'){
    if(['boundary-found','not-found'].includes(f.kind))return f.stage==='entity1'?'subject':f.stage==='entity2'?'object':'';
    return f.kind==='pair'?'pair':f.kind==='rule'?'rule':'';
  }
  if(f.kind==='boundary-found'||(f.kind==='not-found'&&f.stage.includes('boundary')))return 'boundary';
  return f.kind==='wildcard'?'wildcard':f.sourceFocus==='entity.right-compare'?'verify':'';
}
function currentPhaseId(f,mode){
  if(!f)return '';
  const match=milestone(f,mode);if(match)return match;
  if(mode==='relation')return ({entity1:'subject',entity2:'object',pair:'pair','rule-compare':'rule'})[f.stage]||'';
  if(mode==='entity')return f.stage?.includes('boundary')?'boundary':f.stage==='wildcard'?'wildcard':'';
  return f.kind==='attempt'?'compare':'';
}
function evidenceRanges(hit,mode){
  if(!hit)return [];
  if(mode!=='relation')return [{start:hit.start,end:hit.end,role:mode==='entity'?'wildcard':'current'}];
  const left=hit.start+charCount(hit.subject),right=hit.end-charCount(hit.object);
  return [{start:hit.start,end:left,role:'subject'},{start:left,end:right,role:'predicate'},{start:right,end:hit.end,role:'object'}];
}
function renderOriginal(text,seen,current){
  const chars=Array.from(text),roles=new Array(chars.length).fill('');
  for(const r of [...seen.map(h=>({...h,role:'found'})),...current]){
    if(!Number.isInteger(r.start)||!Number.isInteger(r.end))continue;
    for(let i=Math.max(0,r.start);i<Math.min(roles.length,r.end);i++)roles[i]=r.role;
  }
  let html='';
  for(let start=0;start<chars.length;){
    let end=start+1;while(end<chars.length&&roles[end]===roles[start])end++;
    const content=escapeText(chars.slice(start,end).join('')),role=roles[start];
    html+=role?'<mark class="tx-origin-'+role+'" data-role="'+role+'" data-start="'+start+'" data-end="'+end+'">'+content+'</mark>':content;
    start=end;
  }
  return html;
}
function collectHits(mode,result,values){
  if(!result)return [];
  if(mode==='entity')return (result.entities||[]).map(e=>({...e,label:e.text}));
  if(mode==='relation')return (result.triples||[]).map(t=>({...t,label:t.subject+' → '+t.relation+' → '+t.object+'（命中短语：'+Array.from(values.text).slice(t.start+Array.from(t.subject).length,t.end-Array.from(t.object).length).join('')+'）'}));
  return (result.positions||[]).map(start=>({start,end:start+charCount(values.pattern),label:values.pattern}));
}
function tplAction(id,label,title=label){
  return '<button type="button" data-tx="'+id+'" title="'+title+'" aria-label="'+title+'">'+label+'</button>';
}
export function createGraphText(host,{onSource=()=>{},onGraph=null,onFrame=()=>{}}={}){
  const data=loadResearchData(),cases=createCases(data),drafts=new Map(),customized=new Set();
  let activeCase=cases[0],entries=activeCase.entries;
  const names=new Map();
  for(const e of data.entities){if(!names.has(e.name))names.set(e.name,[]);names.get(e.name).push(e);}
  const triples=new Map(data.triples.map(t=>[JSON.stringify([t.sourceName,t.relation,t.targetName]),t]));
  const root=document.createElement('article');
  root.className='tx-lab';
  root.innerHTML=
    '<header class="tx-head"><div><h2>文本分析</h2></div><button class="tx-source" type="button" data-tx="source">查看源代码</button></header>'+
    '<p class="tx-demo-guide"></p>'+
    '<nav class="tx-tabs" aria-label="文本算法">'+Object.entries(methods).map(([id,name])=>'<button type="button" data-method="'+id+'">'+name+'</button>').join('')+'</nav>'+
    '<div class="tx-casebar"><label>示例<select data-case aria-label="股票资料示例">'+cases.map(c=>'<option value="'+c.id+'">'+escapeText(c.label)+'</option>').join('')+'</select></label><span class="tx-case-meta"></span><button type="button" class="tx-jump-results" data-tx="results">计算结果</button></div><div class="tx-workspace">'+
    '<div class="tx-inputs"><section class="tx-original"><div class="tx-section-head"><h3>股票原文</h3><span class="tx-original-count"></span></div><div class="tx-origin" tabindex="0" data-origin-mode="playback" aria-label="原文与当前证据"></div><div class="tx-evidence-mode"><span>回放位置</span><button type="button" data-tx="follow" hidden>跟随回放</button></div></section>'+
    '<section class="tx-spec"><div class="tx-section-head"><h3 class="tx-spec-title">模式</h3><button type="button" class="tx-edit" data-tx="edit" aria-expanded="false">编辑输入</button></div><dl class="tx-spec-data"></dl></section>'+
    '<form class="tx-editor gx-text-form" hidden><label>待分析文本<textarea required name="text" maxlength="2000" rows="3"></textarea></label><div class="tx-editor-fields"></div><div class="tx-edit-foot"><span>规则用于这次抽取，可按原文修改。</span><button type="submit">运行分析</button><button type="button" data-tx="cancel">收起输入</button></div><p class="tx-validation" role="status"></p></form></div>'+
    '<section class="tx-bench"><div class="tx-bench-heading"><div><h3 class="tx-trace-title"></h3></div><div class="tx-metrics"><span>字节比较<strong class="tx-comps">0</strong></span><span>回放已发现<strong class="tx-hits">0</strong></span></div></div>'+
    '<nav class="tx-stage-nav" data-stage-nav aria-label="定位算法阶段"></nav><div class="tx-seek-status" role="status"><span></span><button type="button" data-tx="cancel-seek" hidden>取消读取</button></div>'+
    '<div class="tx-event"><strong class="tx-phase"></strong><span class="tx-reason"></span></div><div class="tx-board" aria-label="原文 T 与模式 P 字符对齐"></div><div class="tx-cursors"></div><div class="tx-granularity"><div class="tx-detail-choice" aria-label="回放粒度"><button type="button" data-detail="operation">字符与操作</button><button type="button" data-detail="byte">逐字节</button></div><details class="tx-byte-detail"><summary>字节细节</summary><p>固定文字按 UTF-8 字节比较。字符模式合并同一轮中同一对字符的连续比较。</p><p class="tx-bytes"></p></details></div>'+
    '<div class="tx-controls"><div class="tx-actions">'+tplAction('reset','从头')+tplAction('prev','上一步')+tplAction('play','播放')+tplAction('next','下一步')+tplAction('end','末帧')+'</div>'+
    '<label class="tx-slider"><span><span class="tx-step-unit">操作步骤</span> <b class="tx-step gx-frame-label"></b></span><input type="range" data-frames min="0" value="0" max="1" aria-label="操作步骤"></label>'+
    '<label class="tx-speed">速度<select aria-label="文本算法回放速度" data-speed><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label></div><div class="tx-page-note"><span class="tx-trunc" role="status"></span><button type="button" data-tx="more" hidden>载入后续步骤</button></div></section>'+
    '<section class="tx-output gx-text-result" tabindex="-1"><div class="tx-section-head"><h3>计算结果</h3><div class="tx-result-scope"><button type="button" data-scope="all">全部</button><button type="button" data-scope="seen">回放已发现</button></div><span class="tx-output-count"></span></div><div class="tx-output-status"></div><div class="tx-output-list"></div></section></div>';
  host.replaceChildren(root);
  const $=selector=>root.querySelector(selector),form=$('.tx-editor');
  $('.tx-workspace').append($('.tx-bench'));
  $('.tx-bench').insertBefore($('.tx-controls'),$('.tx-board'));
  const aborter=new AbortController(),listen=(node,type,fn)=>node.addEventListener(type,fn,{signal:aborter.signal});
  let mode='bf',result=null,hits=[],nav=[],step=0,ticket=0,timer=0,playing=false,speed=1,editing=false,started=false,alive=true,pending=false,error='',capacity=15;
  let previousOriginal='',hitsAtEvent=[],foundFrameByHit=[],textBytes=new Uint8Array(),patternBytes=new Map();
  let groups=[],detail='operation',currentPhase='result',lastRetained=null,nativeRequest=null,pagePromise=null,hasMore=false,playVersion=0,wake=null,manual=false;
  let resultScope='all',resultKey='',selectedHit=-1,seekVersion=0,seeking='',seekFeedback='';
  let phaseIndex=new Map(),frameContexts=[],stageKey='';
  const scene=createTextScene($('.tx-board'));
  function visible(){return !host.closest('[hidden]')&&!document.hidden&&!document.querySelector('dialog[open]:not([data-docked="true"])');}
  function ctx(){
    const g=groups[step],raw=g?(currentPhase==='inspect'?g.from:g.to):0,f=result?.frames?.[raw];
    return {id:mode,stage:f?.sourceFocus||f?.stage||f?.kind,frame:f,step:raw,operationStep:step,phase:currentPhase};
  }
  function pause(settle=true){
    ++seekVersion;seeking='';seekFeedback='';
    ++playVersion;playing=false;manual=false;clearTimeout(timer);if(wake)wake();scene.cancel();
    const b=$('[data-tx=play]');b.textContent='播放';b.setAttribute('aria-label','播放');
    if(settle&&alive&&groups.length)paintFrame();
  }
  function draftKey(){return activeCase.id+'|'+mode;}
  function editorValues(){return Object.fromEntries(['text',...fields[mode].map(field=>field[0])].map(k=>[k,form.elements.namedItem(k).value]));}
  function saveDraft(){if(editing)drafts.set(draftKey(),editorValues());}
  function setEditor(open,focus=true){
    editing=open;form.hidden=!open;$('[data-tx=edit]').setAttribute('aria-expanded',String(open));
    if(!open)return;
    pause();const draft=drafts.get(draftKey())||entries[mode];form.elements.namedItem('text').value=draft.text;
    $('.tx-editor-fields').innerHTML=fields[mode].map(([name,label])=>'<label>'+label+'<input required name="'+name+'" maxlength="200" value="'+escapeText(draft[name])+'"></label>').join('');
    $('.tx-validation').textContent='';if(focus)form.elements.namedItem('text').focus();
  }
  function drawInputs(){
    root.dataset.methodId=mode;
    let rules=root.querySelector('.tx-course-rules');if(!rules){rules=document.createElement('div');rules.className='tx-course-rules';root.querySelector('.tx-casebar').after(rules);}rules.hidden=mode!=='relation';rules.innerHTML='<strong>课程固定规则 · 中间短语必须完全相等</strong><dl><dt>属于行业大类</dt><dd>行业类别为 / 属于</dd><dt>所属机构</dt><dd>所属机构为 / 的公司是 / 隶属</dd><dt>具有注册地址</dt><dd>位于 / 坐落于 / 总部在</dd><dt>主营业务为</dt><dd>包括 / 专注于 / 主营业务为</dd></dl>';

    $('.tx-demo-guide').textContent=({bf:'找词：输入原文和匹配词，运行后查看全部命中位置。',entity:'找实体：输入原文和通配规则，每个 * 对应一个字符，运行后查看提取名称。',relation:'找关系：输入原文和两端实体，按任务书四组固定规则精确匹配，输出关系三元组。'})[mode];
    $('[data-case]').value=activeCase.id;
    $('.tx-case-meta').textContent=customized.has(draftKey())?'已编辑原文或规则':activeCase.source+' · 根据资料库三元组编写';
    for(const b of root.querySelectorAll('[data-method]'))b.setAttribute('aria-pressed',String(b.dataset.method===mode));
    const v=entries[mode];$('.tx-spec-title').textContent=mode==='bf'?'查找模式':mode==='entity'?'通配规则':'关系规则';
    $('.tx-spec-data').innerHTML=fields[mode].map(([name,label])=>'<div><dt>'+label+'</dt><dd>'+escapeText(v[name])+'</dd></div>').join('');
    $('.tx-trace-title').textContent=mode==='bf'?'在原文中查找「'+v.pattern+'」':mode==='entity'?'按通配规则截取实体':'从两端实体核验关系';
    $('.tx-trace-title').title=$('.tx-trace-title').textContent;
    $('.tx-original-count').textContent=charCount(v.text)+' 字符';
  }
  function paintFrame(phase='result',duration=0){
    if(!alive)return Promise.resolve();
    currentPhase=phase;
    const fs=result?.frames||[],g=groups[step],raw=g?(phase==='inspect'?g.from:g.to):0,f=fs[raw],v=entries[mode],last=groups.length-1;
    const committed=phase==='inspect'?fs[Math.max(0,g.from-1)]:f;
    const count=committed?.hits??(committed?hitsAtEvent[phase==='inspect'?Math.max(0,g.from-1):g.to]||0:0);
    const retained=f?.kind==='done'?lastRetained:null,shown=retained||f;
    const context=frameContexts[shown?.event-1]||{};
    drawOrigin(v,shown,committed,count,phase,context,Boolean(retained));
    drawStages(f,raw);
    Object.assign(root.dataset,{step:String(step),detail,phase,kind:f?.kind||'',stage:f?.stage||'',eventFrom:g?String(fs[g.from].event):'',eventTo:g?String(fs[g.to].event):''});
    $('.tx-comps').textContent=numeric(committed?.comparisons||0);
    $('.tx-hits').textContent=count;drawResults(count,phase==='result'&&f?.kind==='found'?f.hits-1:-1);
    const isComparison=g?.kind==='compare';
    $('.tx-phase').textContent=error?'计算未完成':pending?'运算中':!f?'等待运行':isComparison?phase==='inspect'?'对准字符':g.outcome==='character'?'字符匹配':g.outcome==='mismatch'?'出现失配':g.outcome==='byte'?'字节相等':'部分字节一致':stageLabel(f);
    $('.tx-reason').textContent=error||(!f?pending?'正在读取 C++ 执行记录。':'请选择并运行规则。':isComparison?comparisonMessage(g,v.text,f,phase==='inspect'):frameMessage(f,mode));
    const movement=scene.update(v.text,shown,g,{duration,phase,capacity,detail,retained:!!retained,mode,values:v,context,firstFrame:retained||(g?fs[g.from]:null)});
    const pointer=$('.tx-cursors');
    if(!shown){pointer.textContent='';$('.tx-bytes').textContent='';}
    else{
      pointer.textContent='原文 i = '+numeric(shown.ti)+'　　模式 j = '+numeric(shown.pi);
      if(isComparison&&detail==='operation')pointer.textContent+='　　本步含 '+g.byteCount+' 次字节比较';
      if(f?.kind==='wildcard')pointer.textContent+='　　本次已截取 '+f.wildcardConsumed+' / '+f.wildcardRequested+' 字符';
      if(!shown.pattern||!isComparison||phase==='inspect')$('.tx-bytes').textContent='原文、模式字节偏移　'+numeric(shown.byteTi)+' / '+numeric(shown.bytePi);
      else{
        if(!patternBytes.has(shown.pattern))patternBytes.set(shown.pattern,utf8.encode(shown.pattern));
        const p=patternBytes.get(shown.pattern),hex=n=>n===undefined?'—':'0x'+n.toString(16).toUpperCase().padStart(2,'0'),parts=[];
        for(let i=g.from;i<=g.to;i++){const b=fs[i];parts.push('T['+b.byteTi+'] '+hex(textBytes[b.byteTi])+(b.match?' = ':' ≠ ')+'P['+b.bytePi+'] '+hex(p[b.bytePi]));}
        $('.tx-bytes').textContent=parts.join('　·　');
      }
    }
    $('.tx-step').textContent=groups.length?(step+1)+' / '+groups.length+(hasMore?'（已载）':''):'0 / 0';
    $('.tx-step-unit').textContent=detail==='byte'?'原生事件':'操作步骤';
    const slider=$('[data-frames]');slider.max=Math.max(1,last);slider.value=step;slider.disabled=last<=0||pending;
    slider.setAttribute('aria-label',detail==='byte'?'原生事件':'操作步骤');
    for(const b of root.querySelectorAll('.tx-actions button')){
      const a=b.dataset.tx;b.disabled=!groups.length||pending||((a==='reset'||a==='prev')&&step===0)||(a==='end'&&step>=last)||(a==='next'&&(manual||step>=last&&!hasMore))||(a==='play'&&last<=0&&!hasMore);
      if(a==='end'){b.textContent=hasMore?'已载末步':'末步';b.setAttribute('aria-label',b.textContent);}
    }
    const playButton=$('[data-tx=play]');playButton.textContent=playing||manual?'暂停':step>=last&&last>0&&!hasMore?'重播':'播放';playButton.setAttribute('aria-label',playButton.textContent);
    for(const b of root.querySelectorAll('[data-detail]'))b.setAttribute('aria-pressed',String(b.dataset.detail===detail));
    const more=$('[data-tx=more]');more.hidden=!hasMore;more.disabled=!!pagePromise;more.textContent=pagePromise?'读取中…':'载入后续步骤';
    $('.tx-trunc').textContent=hasMore?'已载入连续事件 '+fs.length+' / '+result.totalEvents+'，播放到末端会接续读取。':'';
    if(f&&visible())onFrame(ctx());
    return movement;
  }
  function indexHits(){
    const frames=result?.frames||[];hitsAtEvent=[];foundFrameByHit=[];let cumulative=0;lastRetained=null;
    phaseIndex=new Map();frameContexts=[];let pairFrame=null,ruleFrame=null,activeBoundary=null;
    frames.forEach((f,index)=>{
      if(Number.isInteger(f.hits))cumulative=f.hits;else if(f.kind==='found')cumulative++;
      if(f.kind==='found'&&cumulative>0){foundFrameByHit[cumulative-1]=index;lastRetained=f;}
      hitsAtEvent[index]=cumulative;
      if(f.kind==='pair'){pairFrame=f;ruleFrame=null;}
      if(pairFrame&&f.kind==='rule')ruleFrame=f;
      if((f.kind==='attempt'&&f.stage?.includes('boundary'))||f.stage==='next-entity')activeBoundary=null;
      if(f.kind==='boundary-found')activeBoundary=f;
      frameContexts[index]={pairFrame,ruleFrame,activeBoundary};
      const phase=milestone(f,mode);if(phase&&!phaseIndex.has(phase))phaseIndex.set(phase,index);
    });
    lastRetained||=frames.findLast(x=>x.kind==='compare'||x.kind==='wildcard');
    groups=groupTextEvents(frames,entries[mode].text,detail,hasMore);
  }
  function containing(raw){
    const i=groups.findIndex(g=>g.from<=raw&&g.to>=raw);return i<0?Math.max(0,groups.length-1):i;
  }
  function drawOrigin(v,frame,committed,count,phase,context,retained){
    const pinned=hits[selectedHit],ranges=[];
    if(pinned)ranges.push(...evidenceRanges(pinned,mode));
    else if(frame){
      const roles={entity1:'subject',entity2:'object',relation:'predicate',wildcard:'wildcard',entity:'wildcard'};
      const add=items=>{for(const r of items||[])ranges.push({start:r.start,end:r.end,role:roles[r.role]||'current'});};
      if(frame.kind==='found'&&phase!=='inspect')ranges.push(...evidenceRanges(hits[(frame.hits||count)-1],mode));
      else{
        if(mode==='relation'&&context.pairFrame&&['pair','rule','compare','mismatch'].includes(frame.kind))add(context.pairFrame.matchedRanges);
        if(phase==='inspect'){
          if(committed?.stage===frame.stage&&committed?.offset===frame.offset)add(committed.matchedRanges);
        }else if(!['init','done','restart','not-found'].includes(frame.kind))add(frame.matchedRanges);
        if(['compare','attempt','restart','wildcard'].includes(frame.kind)&&Number.isInteger(frame.ti)&&frame.ti>=0){
          ranges.push({start:frame.ti,end:frame.ti+1,role:frame.kind==='wildcard'?'wildcard':mode==='relation'&&frame.stage==='rule-compare'?'predicate':'current'});
        }
      }
    }
    const origin=$('.tx-origin'),signature=JSON.stringify([ticket,selectedHit,count,ranges]);
    origin.dataset.originMode=pinned?'result':'playback';
    if(signature!==previousOriginal){
      previousOriginal=signature;origin.innerHTML=renderOriginal(v.text,hits.slice(0,count),ranges);
      const target=origin.querySelector('mark:not(.tx-origin-found)');
      if(target&&origin.scrollHeight>origin.clientHeight){
        const box=target.getBoundingClientRect(),view=origin.getBoundingClientRect();
        if(box.top<view.top)origin.scrollTop+=box.top-view.top;
        else if(box.bottom>view.bottom)origin.scrollTop+=box.bottom-view.bottom;
      }
    }
    $('.tx-evidence-mode span').textContent=pinned?'结果定位 · 字符 ['+pinned.start+', '+pinned.end+')':'回放位置'+(frame?(retained?' · 末步保留证据，来自事件 ':' · 原生事件 ')+frame.event:'');
    $('[data-tx=follow]').hidden=!pinned;
  }
  function phaseTarget(id,from){
    if(mode==='bf'&&id==='found')return foundFrameByHit.find(index=>index>from);
    return phaseIndex.get(id);
  }
  function drawStages(f,raw){
    const list=phasesFor(mode,entries[mode]),active=currentPhaseId(f,mode);
    const items=list.map(([id,label])=>{
      const loaded=Number.isInteger(phaseTarget(id,raw));
      const availability=loaded?'ready':hasMore&&!(id==='found'&&!hits.length)?'unloaded':'absent';
      return {id,label,availability};
    });
    const key=JSON.stringify([mode,pending,active,items]);
    if(key!==stageKey){
      stageKey=key;$('.tx-stage-nav').innerHTML=items.map(({id,label,availability})=>{
        const title=availability==='ready'?'定位至真实执行步骤':availability==='unloaded'?'读取连续事件并定位':'本次没有后续对应步骤';
        return '<button type="button" data-phase="'+id+'" data-availability="'+availability+'" aria-current="'+(id===active?'step':'false')+'" title="'+title+'"'+(pending||availability==='absent'?' disabled':'')+'>'+escapeText(label)+'</button>';
      }).join('');
    }
    const status=$('.tx-seek-status');
    status.hidden=!seeking&&!seekFeedback;
    status.querySelector('span').textContent=seeking?'正在定位'+seeking+' · 已载 '+(result?.frames?.length||0)+' / '+(result?.totalEvents||0)+' 个原生事件':seekFeedback;
    status.querySelector('button').hidden=!seeking;
  }
  async function seekEvent(resolveRaw,label){
    if(editing){saveDraft();setEditor(false);}
    pause(false);const token=seekVersion,generation=ticket;
    selectedHit=-1;seeking=label;paintFrame();
    const valid=()=>alive&&generation===ticket&&token===seekVersion&&visible()&&!editing;
    while(valid()){
      const raw=resolveRaw();
      if(Number.isInteger(raw)){
        seeking='';step=containing(raw);paintFrame();return;
      }
      if(!hasMore){seeking='';seekFeedback='本次执行没有对应的后续步骤。';paintFrame();return;}
      // Give the browser time to paint progress and dispatch a cancel or mode switch between native pages.
      await new Promise(resolve=>setTimeout(resolve,0));
      if(!valid())break;
      if(!await appendPage())break;
    }
    if(alive&&generation===ticket&&token===seekVersion){seeking='';paintFrame();}
  }
  function drawResults(seen=0,playbackHit=-1){
    const focused=selectedHit>=0?selectedHit:playbackHit;
    const visibleHits=resultScope==='all'?hits:hits.slice(0,seen);
    const key=[ticket,resultScope,visibleHits.length,seen,focused,result?.frames?.length||0,error,pending].join('|');
    if(key===resultKey)return;resultKey=key;
    const out=$('.tx-output-list');nav=[];
    for(const b of root.querySelectorAll('[data-scope]'))b.setAttribute('aria-pressed',String(b.dataset.scope===resultScope));
    $('.tx-output-count').textContent=visibleHits.length+(mode==='entity'?' 个实体':mode==='relation'?' 条三元组':' 处匹配');
    $('.tx-output-status').textContent=result?'全篇 '+hits.length+' · 当前回放已发现 '+seen:'';
    $('[data-tx=results]').textContent=result?'计算结果 '+hits.length:'计算结果';
    if(!result||!visibleHits.length){
      out.innerHTML='<p class="tx-empty">'+escapeText(error||(!result?pending?'正在读取运行结果。':'运行后在这里核对匹配。':hits.length&&resultScope==='seen'?'回放命中后会在这里列出。':'当前输入没有符合规则的结果。'))+'</p>';return;
    }
    const action=(context,label)=>{
      nav.push(context);return '<button type="button" data-graph="'+(nav.length-1)+'">'+escapeText(label)+'</button>';
    };
    const rows=visibleHits.map((h,i)=>{
      let item,links='';
      if(mode==='relation'){
        const edge=triples.get(JSON.stringify([h.subject,h.relation,h.object]));
        item='<span class="tx-subject">'+escapeText(h.subject)+'</span><b class="tx-predicate">'+escapeText(h.relation)+'</b><span class="tx-object">'+escapeText(h.object)+'</span>';
        item+='<small class="tx-rule-evidence">命中规则短语：'+escapeText(Array.from(entries[mode].text).slice(h.start+Array.from(h.subject).length,h.end-Array.from(h.object).length).join(''))+'</small>';
        if(edge&&onGraph)links=action({entityId:edge.source,targetId:edge.target,relationId:edge.id},'查看图谱关系');
        else if(!edge)links='<span>资料库无此三元组</span>';
      }else{
        item='<strong>'+escapeText(h.label)+'</strong>';
        const records=names.get(h.label)||[];
        if(onGraph)links=records.map(e=>action({entityId:e.id},records.length>1?'图谱 · '+e.type:'查看图谱实体')).join('');
        if(!records.length)links='<span>资料库无同名实体</span>';
      }
      const frame=foundFrameByHit[i];
      const jump='<button type="button" data-seek-hit="'+i+'"'+(Number.isInteger(frame)?' data-seek="'+frame+'"':'')+'>定位命中步骤</button>';
      return '<li data-hit-index="'+i+'" data-seen="'+(i<seen)+'" aria-current="'+(focused===i)+'"><div><div class="tx-result-main">'+item+'</div><small>字符 ['+h.start+', '+h.end+') · '+(i<seen?'回放已发现':'回放未到达')+'</small></div><div class="tx-result-actions"><button type="button" data-locate="'+i+'">定位原文</button>'+jump+links+'</div></li>';
    });
    out.innerHTML='<ul>'+rows.join('')+'</ul>';
  }
  function refresh(){drawInputs();paintFrame();}
  function readPage(req,offset){return window.NativeEngine.run({...req,traceOffset:offset,traceLimit:640});}
  function verifyPage(output,offset){
    if(output.error)throw Error(output.error);
    if(!Array.isArray(output.frames)||!output.frames.length||output.frames.some((f,i)=>f.event!==offset+i+1))throw Error('原生事件不连续，已停止回放。');
    if(output.windowEnd!==undefined&&output.windowEnd!==offset+output.frames.length)throw Error('原生窗口边界不一致。');
  }
  async function execute(){
    pause(false);setEditor(false);const generation=++ticket,m=mode,v={...entries[m]};
    pending=true;result=null;error='';selectedHit=-1;phaseIndex=new Map();frameContexts=[];stageKey='';step=0;groups=[];hits=[];hasMore=false;pagePromise=null;hitsAtEvent=[];foundFrameByHit=[];lastRetained=null;previousOriginal='';
    textBytes=utf8.encode(v.text);patternBytes=new Map();
    refresh();
    const req={type:m,text:v.text,trace:true};
    if(m==='bf')Object.assign(req,{pattern:v.pattern,all:true});
    if(m==='entity')req.rule=v.rule;
    if(m==='relation')Object.assign(req,{entity1:v.entity1,entity2:v.entity2,rules:[{relation:'属于行业大类',rules:['行业类别为','属于']},{relation:'所属机构',rules:['所属机构为','的公司是','隶属']},{relation:'具有注册地址',rules:['位于','坐落于','总部在']},{relation:'主营业务为',rules:['包括','专注于','主营业务为']}]});
    nativeRequest=req;
    try{
      const output=await readPage(req,0);
      if(!alive||generation!==ticket)return;
      verifyPage(output,0);result=output;hasMore=!!output.hasMore;hits=collectHits(m,result,v);indexHits();
    }catch(e){if(!alive||generation!==ticket)return;error=e.message||String(e);}
    pending=false;refresh();setEditor(true,false);
  }
  async function appendPage(){
    if(!hasMore||!result)return false;
    if(pagePromise)return pagePromise;
    const generation=ticket,offset=result.frames.length;
    const work=(async()=>{
      try{
        const output=await readPage(nativeRequest,offset);
        if(!alive||ticket!==generation)return false;
        verifyPage(output,offset);result.frames.push(...output.frames);hasMore=!!output.hasMore;
        indexHits();return true;
      }catch(e){
        if(alive&&generation===ticket){error=e.message||String(e);pause(false);}
        return false;
      }finally{
        if(alive&&generation===ticket){pagePromise=null;paintFrame();}
      }
    })();
    pagePromise=work;paintFrame();return work;
  }
  function go(n){
    pause(false);if(!groups.length)return;
    step=Math.max(0,Math.min(groups.length-1,Number(n)||0));paintFrame();
  }
  async function next(){
    if(manual)return;
    pause(false);const token=playVersion;manual=true;
    if(step>=groups.length-1&&hasMore&&!(await appendPage())){manual=false;paintFrame();return;}
    if(token!==playVersion||!alive||!visible()){if(token===playVersion)pause();return;}
    if(step+1>=groups.length){manual=false;paintFrame();return;}
    step++;await enterStep(token);
    if(alive&&token===playVersion){manual=false;paintFrame();}
  }
  function setDetail(value){
    if(!['byte','operation'].includes(value)||detail===value)return;
    pause(false);const raw=groups[step]?.to||0;detail=value;
    groups=groupTextEvents(result?.frames||[],entries[mode].text,detail,hasMore);step=containing(raw);
    $('.tx-byte-detail').open=detail==='byte';paintFrame();
  }
  function duration(base,min){return Math.max(min,Math.round(base/speed));}
  function wait(ms){
    return new Promise(resolve=>{
      wake=()=>{wake=null;timer=0;resolve();};
      timer=setTimeout(wake,ms);
    });
  }
  async function enterStep(token){
    const g=groups[step],inspect=g.kind==='compare';
    const moving=duration(inspect?340:g.kind==='restart'||g.kind==='wildcard'?480:240,inspect?145:120);
    await Promise.all([paintFrame(inspect?'inspect':'result',moving),wait(moving)]);
    if(!alive||token!==playVersion)return false;
    if(!visible()){pause();return false;}
    if(inspect)paintFrame('result');
    return true;
  }
  async function playback(){
    if(playing||manual){pause();return;}
    if(!visible()||!groups.length||pending)return;
    pause(false);
    if(step===groups.length-1&&!hasMore){step=0;paintFrame();}
    const generation=++playVersion;
    playing=true;paintFrame();
    while(alive&&playing&&generation===playVersion){
      if(!visible()){pause();return;}
      if(step+1>=groups.length){
        if(!hasMore){pause();return;}
        if(!(await appendPage())||!alive||!playing||generation!==playVersion||!visible()){if(generation===playVersion)pause();return;}
      }
      if(step+1>=groups.length)continue;
      step++;
      const g=groups[step],inspect=g.kind==='compare';
      if(!(await enterStep(generation))||!playing)return;
      const hold=g.kind==='found'?duration(1750,520):g.outcome==='mismatch'?duration(820,225):duration(inspect?680:470,150);
      await wait(hold);
    }
  }
  listen(form,'submit',e=>{
    e.preventDefault();const next={};for(const k of ['text',...fields[mode].map(f=>f[0])])next[k]=form.elements.namedItem(k).value;
    if(Object.values(next).some(x=>!x.trim())){$('.tx-validation').textContent='请填写原文和每一项规则。';return;}
    if(mode==='entity'&&!/^([^*]*)\*+([^*]*)$/u.test(next.rule)){$('.tx-validation').textContent='规则需要一组连续的 *，两侧可以填写固定文字。';return;}
    entries[mode]=next;customized.add(draftKey());drafts.delete(draftKey());void execute();
  });
  listen(root,'click',e=>{
    const b=e.target.closest('button');if(!b||!root.contains(b)||b.disabled)return;
    if(b.dataset.method){if(b.dataset.method!==mode){saveDraft();mode=b.dataset.method;void execute();}return;}
    if(b.dataset.scope){resultScope=b.dataset.scope;paintFrame();return;}
    if(b.dataset.detail){setDetail(b.dataset.detail);return;}
    if(b.dataset.phase){
      const id=b.dataset.phase,from=ctx().step;
      void seekEvent(()=>phaseTarget(id,from),b.textContent);return;
    }
    if(b.dataset.locate!==undefined){
      pause(false);selectedHit=Number(b.dataset.locate);paintFrame();$('.tx-origin').scrollIntoView?.({block:'nearest'});return;
    }
    if(b.dataset.seekHit!==undefined){
      const i=Number(b.dataset.seekHit);
      void seekEvent(()=>foundFrameByHit[i],'第 '+(i+1)+' 个命中');return;
    }
    if(b.dataset.seek!==undefined){go(containing(Number(b.dataset.seek)));return;}
    if(b.dataset.graph!==undefined){pause();const context=nav[Number(b.dataset.graph)];if(context&&onGraph)onGraph(context);return;}
    switch(b.dataset.tx){
      case 'source':{const at=ctx();pause();onSource(at);break;}
      case 'edit':saveDraft();setEditor(!editing);break;
      case 'cancel':drafts.delete(draftKey());setEditor(false);break;
      case 'follow':selectedHit=-1;paintFrame();break;
      case 'results':$('.tx-output').scrollIntoView?.({block:'nearest'});$('.tx-output').focus({preventScroll:true});break;
      case 'cancel-seek':pause(false);seekFeedback='已取消定位，回放位置保持不变。';paintFrame();break;
      case 'reset':go(0);break;
      case 'prev':go(step-1);break;
      case 'next':void next();break;
      case 'end':go(groups.length-1);break;
      case 'more':void appendPage();break;
      case 'play':void playback();break;
    }
  });
  listen($('[data-case]'),'change',e=>{
    const chosen=cases.find(c=>c.id===e.target.value);if(!chosen||chosen===activeCase)return;
    saveDraft();activeCase=chosen;entries=chosen.entries;void execute();
  });
  listen($('[data-frames]'),'input',e=>go(Number(e.target.value)));
  listen($('[data-speed]'),'change',e=>{speed=Number(e.target.value)||1;});
  listen(document,'visibilitychange',()=>{if(document.hidden)pause();});
  const resize=()=>{const w=$('.tx-board').clientWidth;if(!w)return;const slots=Math.max(5,Math.min(23,Math.floor((w-40)/43)));if(slots!==capacity){capacity=slots;paintFrame();}};
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;observer?.observe($('.tx-board'));
  refresh();
  return {show(){if(!started){started=true;void execute(true);}else paintFrame();},pause,destroy(){if(!alive)return;alive=false;ticket++;pause(false);aborter.abort();observer?.disconnect();scene.destroy();root.remove();}};
}
