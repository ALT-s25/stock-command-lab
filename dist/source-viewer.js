import {SOURCE_CATALOG} from './source-catalog.js';
import {createSourceCodeModel,findSourceMatches,renderSourceLine,copySourceRange} from './source-code-model.js';

const groups={
  sequential:'查找',binary:'查找',bst:'查找',btree:'查找',trie:'查找',hashLinear:'查找',hashChain:'查找',
  insert:'排序',quick:'排序',merge:'排序',heap:'排序',bf:'文本与规则',entity:'文本与规则',relation:'文本与规则',
  neighbors:'知识图谱',graphExpand:'知识图谱',graphPath:'知识图谱'
};
const graphEntries=new Set(['neighbors','graphExpand','graphPath']);
const baseName=path=>path.split(/[\\/]/).pop();
const sourceFiles=section=>section?.files||((typeof section?.code==='string')?[section]:[]);
const fileId=f=>[f.path,f.startLine||1,f.endLine||''].join(':');
const locationId=loc=>[loc.entryId,loc.edition,fileId(loc.file)].join('|');
const option=(value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;return o;};
function button(label,dataset={},className=''){
  const b=document.createElement('button');b.type='button';b.textContent=label;
  Object.assign(b.dataset,dataset);if(className)b.className=className;return b;
}
let viewerSerial=0;

export function createSourceViewer({onPause=()=>{}}={}){
  const entries=Array.from(SOURCE_CATALOG),byId=new Map(entries.map(e=>[e.id,e])),all=byId.get('overview');
  const full=sourceFiles(all.runtime)[0],teacherFiles=sourceFiles(all.teacher),modelCache=new WeakMap();
  const dialog=document.createElement('dialog'),headingId='sv-heading-'+(++viewerSerial);
  dialog.className='sv-dialog';dialog.setAttribute('aria-labelledby',headingId);
  dialog.innerHTML=
    '<div class="sv-window"><header class="sv-header"><div><h2 id="'+headingId+'">源码工作台</h2></div><div class="sv-header-actions"><button type="button" data-action="index" aria-expanded="false">目录</button><button type="button" class="sv-dock-toggle" data-action="dock">并排阅读</button><button type="button" class="sv-close" data-action="close" title="关闭" aria-label="关闭源码工作台">×</button></div></header>'+
    '<div class="sv-layout"><aside class="sv-index"><h3>源码目录</h3><input class="sv-filter" type="search" aria-label="筛选算法或文件名" placeholder="筛选算法、文件名"><label class="sv-mobile-index">选择主题<select class="sv-topic"></select></label><nav class="sv-links" aria-label="算法与你的原始文件"></nav><p class="sv-index-empty" hidden>没有相符的算法或文件。</p></aside>'+
    '<section class="sv-panel"><header class="sv-panel-head"><div><span class="sv-context"></span><h3 class="sv-title"></h3></div><div class="sv-tabs" aria-label="源码版本"><button type="button" data-edition="teacher">你的原始代码</button><button type="button" data-edition="runtime">运行适配代码</button></div></header>'+
    '<div class="sv-open-tabs" role="group" aria-label="已打开的文件"></div>'+
    '<div class="sv-execution"><span class="sv-execution-label"></span><button type="button" data-action="follow">跟随步骤</button></div>'+
    '<div class="sv-tools"><details class="sv-file-tools"><summary>文件与函数</summary><div class="sv-fields"><label>源文件<select class="sv-file"></select></label><label>函数跳转<select class="sv-function"></select></label></div></details><button type="button" data-action="find" title="Ctrl / ⌘ + F">查找</button><button type="button" data-action="goto" title="Ctrl / ⌘ + G">跳行</button><button type="button" data-action="full">完整文件</button></div>'+
    '<div class="sv-find-bar" hidden><input data-find-input class="sv-find-input" aria-label="在当前文件查找" placeholder="在当前文件查找" spellcheck="false"><button type="button" data-action="case" aria-label="区分大小写" aria-pressed="false" title="区分大小写">Aa</button><span class="sv-find-count" aria-live="polite"></span><button type="button" data-action="find-prev" aria-label="上一处命中">上一处</button><button type="button" data-action="find-next" aria-label="下一处命中">下一处</button><button type="button" data-action="hide-find" aria-label="关闭查找">×</button></div>'+
    '<form class="sv-goto-bar" hidden><label>跳到源文件第 <input data-line-input inputmode="numeric" aria-label="绝对行号" size="5"> 行</label><button data-action="go-line" type="submit">定位</button><button type="button" data-action="hide-goto">取消</button></form>'+
    '<div class="sv-reader" tabindex="0" role="region" aria-label="带行号的源代码"><pre class="sv-code"></pre></div>'+
    '<footer class="sv-footer"><span class="sv-file-info"></span><div class="sv-actions"><button type="button" data-action="copy-selection" disabled>复制所选行</button><button type="button" data-action="copy">复制所示代码</button><details class="sv-more"><summary>更多</summary><div class="sv-more-menu"><button type="button" data-action="smaller" aria-label="减小字号">A−</button><span class="sv-font-size"></span><button type="button" data-action="larger" aria-label="增大字号">A+</button><button type="button" data-action="wrap" aria-pressed="true">自动换行</button><button type="button" data-action="download">下载文件</button><a data-action="project" href="downloads/stock-research-source.zip" download>下载完整项目</a></div></details></div></footer>'+
    '<details class="sv-details"><summary>代码来源</summary><p class="sv-note"></p></details><p class="sv-status" role="status" aria-live="polite"></p></section></div></div>';
  document.body.append(dialog);
  const $=sel=>dialog.querySelector(sel),reader=$('.sv-reader'),code=$('.sv-code');
  const index=$('.sv-index'),links=$('.sv-links'),topic=$('.sv-topic'),fileSelect=$('.sv-file'),functions=$('.sv-function');
  const findInput=$('[data-find-input]'),lineInput=$('[data-line-input]'),fileTools=$('.sv-file-tools');
  const aborter=new AbortController(),listen=(node,type,fn)=>node.addEventListener(type,fn,{signal:aborter.signal});
  const states=new Map(),lastFile=new Map(),tabs=[],frames=new Map(),catalogGroups=new Map();
  let entry=all,edition='teacher',file=null,model=null,choices=[],state=null,lane='',current=null,latest=null;
  let docked=false,tracking=false,focusReturn=null,alive=true,switching=false,wrap=true,fontSize=16;
  let compact=false,indexOpen=false,expectedTop=0,expectedLeft=0,executionKey='',matched=[],currentMatch=-1,findOpen=false,goOpen=false;
  const activeLoc=()=>file?{entryId:entry.id,edition,file}:null;
  const key=()=>file?locationId(activeLoc()):'';
  const action=name=>$('[data-action="'+name+'"]');
  const status=msg=>{$('.sv-status').textContent=msg;};
  const isFull=f=>Boolean(f&&f.path===full.path&&f.startLine===full.startLine&&f.endLine===full.endLine);
  const segmentLabel=f=>baseName(f.path)+(f.startLine&&!isFull(f)?' · L'+f.startLine+'–'+f.endLine:'');
  const accurateStage=s=>s?.frame?.sourceFocus||s?.stage||s?.frame?.stage||s?.frame?.phase||s?.frame?.kind;
  const withGraphEntry=s=>graphEntries.has(s.id)&&!s.frame&&!s.stage?{...s,stage:s.id,functionEntry:true}:s;
  const sameSlot=(a,b)=>a&&b&&fileId(a)===fileId(b);
  const rememberKey=(id,version)=>id+'|'+version;
  const positionLine=line=>code.querySelector('[data-line="'+Number(line)+'"]');
  const getModel=f=>{if(!modelCache.has(f))modelCache.set(f,createSourceCodeModel(f));return modelCache.get(f);};

  function compactMode(){
    return docked||(dialog.clientWidth||dialog.getBoundingClientRect().width||window.innerWidth)<=760;
  }
  function setIndex(open){
    indexOpen=open;dialog.dataset.indexOpen=String(open);index.hidden=!open;
    action('index').setAttribute('aria-expanded',String(open));
  }
  function mountDirectory(){
    function add(group,label,dataset,search){
      if(!catalogGroups.has(group)){
        const section=document.createElement('section');section.className='sv-index-group';
        const title=document.createElement('h4');title.textContent=group;section.append(title);links.append(section);
        catalogGroups.set(group,section);
      }
      const b=button(label,dataset);b.dataset.search=search.toLocaleLowerCase();catalogGroups.get(group).append(b);
    }
    for(const e of [all,...entries.filter(e=>e!==all)]){
      add(e===all?'项目':groups[e.id]||'课程文件',e.title,{entry:e.id},[e.title,e.id,...sourceFiles(e.teacher).map(f=>f.title),...sourceFiles(e.runtime).map(f=>f.title)].join(' '));
      topic.append(option(e.id,e.title));
    }
    for(const f of teacherFiles)add('你的原始文件',f.title||baseName(f.path),{filePath:f.path},f.path);
  }
  function filterDirectory(){
    const term=$('.sv-filter').value.trim().toLocaleLowerCase();let any=false;
    for(const section of catalogGroups.values()){
      let visible=false;for(const b of section.querySelectorAll('button')){b.hidden=!b.dataset.search.includes(term);visible||=!b.hidden;}
      section.hidden=!visible;any||=visible;
    }
    $('.sv-index-empty').hidden=any;
  }
  function clearExecution(){
    for(const el of code.querySelectorAll('.sv-executing'))el.classList.remove('sv-executing');
    executionKey='';
  }
  function manual(){
    if(tracking){tracking=false;clearExecution();}
    updateExecutionLabel();
  }
  function saveReading(){
    if(!state)return;
    state.top=reader.scrollTop;state.left=reader.scrollLeft;
    state.query=findInput.value;state.hit=currentMatch;state.findOpen=findOpen;
  }
  function scrollToPosition(top,left=reader.scrollLeft){
    reader.scrollTop=top;reader.scrollLeft=left;expectedTop=reader.scrollTop;expectedLeft=reader.scrollLeft;
  }
  function reveal(line,force=false){
    const el=positionLine(line);if(!el)return;
    const r=reader.getBoundingClientRect(),p=el.getBoundingClientRect();
    if(force||p.top<r.top||p.bottom>r.bottom)scrollToPosition(Math.max(0,reader.scrollTop+p.top-r.top-reader.clientHeight*.20));
  }
  function visibleLine(){
    if(!model)return null;
    const executing=code.querySelector('.sv-executing');if(tracking&&executing)return +executing.dataset.line;
    if(state.lead!==null)return state.lead;
    const top=reader.getBoundingClientRect().top;
    const row=Array.from(code.children).find(r=>r.getBoundingClientRect().bottom>top);
    return row?+row.dataset.line:model.firstLine;
  }
  function drawTabs(){
    const children=tabs.map(loc=>{
      const id=locationId(loc),holder=document.createElement('span');holder.className='sv-open-tab';
      holder.dataset.active=String(id===key());
      const b=button(segmentLabel(loc.file),{tab:id});b.title=byId.get(loc.entryId).title+' · '+(loc.edition==='teacher'?'你的原稿':'运行适配')+' · '+loc.file.path;
      b.setAttribute('aria-pressed',String(id===key()));
      const x=button('×',{closeTab:id});x.className='sv-close-tab';x.setAttribute('aria-label','关闭 '+b.textContent);
      holder.append(b,x);return holder;
    });
    $('.sv-open-tabs').replaceChildren(...children);
    $('.sv-open-tabs').hidden=!tabs.length;
  }
  function rememberTab(loc){
    if(!tabs.some(t=>locationId(t)===locationId(loc))){tabs.push(loc);if(tabs.length>6)tabs.shift();}
  }
  function drawSelection(){
    const a=state?.anchor,b=state?.lead,has=Number.isInteger(a)&&Number.isInteger(b);
    const low=Math.min(a,b),high=Math.max(a,b);
    for(const row of code.children){
      const n=+row.dataset.line,selected=has&&n>=low&&n<=high;
      row.classList.toggle('sv-selected-line',selected);
      const num=row.firstElementChild;if(num){num.setAttribute('aria-pressed',String(selected));num.tabIndex=n===(has?b:model?.firstLine)?0:-1;}
    }
    dialog.dataset.hasSelection=String(has);
    action('copy-selection').disabled=!has;
    action('copy-selection').title=has?'复制第 '+low+'–'+high+' 行':'点击行号选中，Shift 点击扩展到多行';
  }
  function selectLine(n,extend=false,{scroll=true}={}){
    if(!model||n<model.firstLine||n>model.lastLine)return false;
    manual();if(!extend||state.anchor===null)state.anchor=n;state.lead=n;
    drawSelection();if(scroll)reveal(n,true);
    status(state.anchor===n?'已定位第 '+n+' 行。':'已选择第 '+Math.min(n,state.anchor)+'–'+Math.max(n,state.anchor)+' 行。');
    return true;
  }
  function paintMatches(){
    if(!model)return;
    const perLine=new Map();
    for(const match of matched){if(!perLine.has(match.line))perLine.set(match.line,[]);perLine.get(match.line).push(match);}
    for(const row of code.children){
      const line=model.lines[+row.dataset.line-model.firstLine],items=perLine.get(line.number);
      if(items||row.dataset.hasMatch==='true'){
        row.querySelector('code').innerHTML=renderSourceLine(line,{matches:items||[],activeMatch:matched[currentMatch]});
        row.dataset.hasMatch=String(Boolean(items));
      }
    }
  }
  function updateMatches({restore=false,scroll=true}={}){
    const query=findOpen?findInput.value:'';
    matched=model&&query?findSourceMatches(model,query,{caseSensitive:state.caseSensitive}):[];
    currentMatch=matched.length?(restore?Math.max(0,Math.min(state.hit,matched.length-1)):0):-1;
    paintMatches();showMatchCount();if(scroll&&currentMatch>=0)reveal(matched[currentMatch].line);
  }
  function showMatchCount(){
    $('.sv-find-count').textContent=!findInput.value?'':matched.length?(currentMatch+1)+' / '+matched.length:'0 处';
    action('find-prev').disabled=action('find-next').disabled=!matched.length;
  }
  function nextMatch(delta){
    if(!matched.length)return;
    manual();currentMatch=(currentMatch+matched.length+delta)%matched.length;
    paintMatches();showMatchCount();reveal(matched[currentMatch].line,true);
  }
  function showFind(open,focus=true){
    if(open&&!model)return;
    if(open){manual();showGo(false,false);}
    findOpen=open;$('.sv-find-bar').hidden=!open;action('find').setAttribute('aria-expanded',String(open));
    updateMatches({restore:true,scroll:false});
    if(focus){if(open){findInput.focus();findInput.select();}else reader.focus({preventScroll:true});}
  }
  function showGo(open,focus=true){
    if(open&&!model)return;
    if(open){manual();if(findOpen)showFind(false,false);}
    goOpen=open;$('.sv-goto-bar').hidden=!open;action('goto').setAttribute('aria-expanded',String(open));
    if(open){lineInput.value='';lineInput.placeholder=model.firstLine+'–'+model.lastLine;}
    if(focus)(open?lineInput:reader).focus({preventScroll:true});
  }
  function setFont(value){
    fontSize=Math.max(14,Math.min(22,value));dialog.style.setProperty('--sv-code-size',fontSize+'px');
    $('.sv-font-size').textContent=fontSize+' px';action('smaller').disabled=fontSize===14;action('larger').disabled=fontSize===22;
  }
  function renderLocation(loc){
    saveReading();file=loc?.file||null;model=file?getModel(file):null;
    if(loc){entry=byId.get(loc.entryId);edition=loc.edition;}
    const section=entry[edition],base=sourceFiles(section);
    choices=base.slice();if(file&&!choices.some(f=>sameSlot(f,file)))choices.push(file);
    fileSelect.replaceChildren(...choices.map((f,i)=>option(String(i),edition==='runtime'?f.title+' · '+segmentLabel(f):f.title||baseName(f.path))));
    fileSelect.disabled=choices.length<2&&Boolean(file);fileSelect.value=file?String(choices.findIndex(f=>sameSlot(f,file))):'';
    topic.value=entry.id;dialog.dataset.entry=entry.id;dialog.dataset.edition=edition;dialog.dataset.file=file?.path||'';
    dialog.dataset.fileStart=model?String(model.firstLine):'';dialog.dataset.fileEnd=model?String(model.lastLine):'';
    $('.sv-title').textContent=entry.title;
    $('.sv-context').textContent=lane?'对比组 '+lane.toUpperCase():'';
    for(const b of $('.sv-tabs').querySelectorAll('button')){
      b.disabled=!sourceFiles(entry[b.dataset.edition]).length;b.setAttribute('aria-pressed',String(b.dataset.edition===edition));
    }
    for(const b of links.querySelectorAll('button')){
      const active=b.dataset.entry===entry.id||(edition==='teacher'&&file&&b.dataset.filePath===file.path);
      if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    }
    const notes=entry.notes?([].concat(entry.notes)):[];
    $('.sv-note').textContent=[edition==='teacher'?'你提供的原始文件。':'当前系统编译使用的 C++ 实现。',section?.note,...notes].filter(Boolean).join(' ');
    functions.replaceChildren(option('','选择函数'));functions.disabled=!model?.outline.length;
    for(const f of model?.outline||[])functions.append(option(String(f.line),(f.qualifiedName||f.name)+'() · L'+f.line));
    if(functions.disabled)functions.replaceChildren(option('','此处无函数定义'));
    state=null;matched=[];currentMatch=-1;executionKey='';status('');
    if(file){
      const id=locationId(loc);rememberTab(loc);lastFile.set(rememberKey(entry.id,edition),file);
      if(!states.has(id))states.set(id,{top:0,left:0,anchor:null,lead:null,query:'',hit:-1,caseSensitive:false,findOpen:false});
      state=states.get(id);
      code.innerHTML=model.lines.map(line=>'<span class="sv-line" data-line="'+line.number+'"><button type="button" class="sv-line-no" aria-label="选择第 '+line.number+' 行" title="单击选择一行，Shift 点击连续选择">'+line.number+'</button><code>'+renderSourceLine(line)+'</code></span>').join('');
      $('.sv-file-info').textContent=baseName(file.path)+' · L'+model.firstLine+'–'+model.lastLine;
      $('.sv-file-info').title=file.path;
      reader.setAttribute('aria-label',(file.title||file.path)+'，'+model.lines.length+' 行源码');
      findInput.value=state.query;findOpen=state.findOpen;$('.sv-find-bar').hidden=!findOpen;
      action('case').setAttribute('aria-pressed',String(state.caseSensitive));
      updateMatches({restore:true,scroll:false});
    }else{
      code.textContent='从目录选择文件，或在“文件与函数”中选择源文件。';
      $('.sv-file-info').textContent='未打开文件';findInput.value='';findOpen=false;$('.sv-find-bar').hidden=true;
    }
    showGo(false,false);action('find').setAttribute('aria-expanded',String(findOpen));
    const snippet=file&&edition==='runtime'&&!isFull(file);
    action('full').hidden=!file||edition!=='runtime'||entry===all;
    action('full').textContent=snippet?'完整 core.cpp':'返回算法节选';
    action('copy').textContent=snippet?'复制节选':'复制全文';
    action('download').textContent=snippet?'下载节选':edition==='teacher'?'下载原文件':'下载完整 core.cpp';
    for(const act of ['copy','download','find','goto'])action(act).disabled=!file;
    drawTabs();drawSelection();scrollToPosition(state?.top||0,state?.left||0);updateExecutionLabel();
  }
  function choose(id,version,chosen=null){
    const e=byId.get(id)||all;
    if(!sourceFiles(e[version]).length)version=sourceFiles(e.teacher).length?'teacher':'runtime';
    const section=e[version],pool=sourceFiles(section);
    const primary=pool.find(f=>f.code===section.code)||pool[0];
    const f=chosen||lastFile.get(rememberKey(e.id,version))||primary;
    if(f)renderLocation({entryId:e.id,edition:version,file:f});else renderLocation(null);
  }
  function updateExecutionLabel(){
    if(!alive)return;
    const e=current&&byId.get(current.id),stage=accurateStage(current),focus=e?.runtime?.stages?.[stage];
    const label=$('.sv-execution-label'),toggle=action('follow');
    dialog.dataset.tracking=String(tracking);toggle.setAttribute('aria-pressed',String(tracking));
    $('.sv-execution').hidden=!current;
    if(!current){label.textContent='';toggle.disabled=true;return;}
    toggle.disabled=false;toggle.textContent=tracking?'暂停跟随':current.functionEntry?'返回函数入口':'返回运行位置';
    const group=current.lane?' · '+current.lane.toUpperCase()+' 组':'';
    if(current.functionEntry)label.textContent=(tracking?'函数入口':'手动阅读 · 函数入口')+' · '+e.title;
    else{
      const prefix=Number.isInteger(current.step)?'步骤 '+(current.step+1)+' · ':'';
      label.textContent=(tracking?'':'手动阅读 · ')+prefix+(focus?focus.label:'当前阶段暂无行号映射')+group;
    }
  }
  function applyExecution(force=false){
    updateExecutionLabel();if(!tracking||!current)return;
    const e=byId.get(current.id),stage=accurateStage(current),focus=e?.runtime?.stages?.[stage];
    if(!focus){clearExecution();return;}
    const target=sourceFiles(e.runtime).find(f=>f.path===focus.path&&(f.startLine||1)<=focus.startLine&&(f.endLine||getModel(f).lastLine)>=focus.endLine);
    if(!target){clearExecution();return;}
    if(e!==entry||edition!=='runtime'||!sameSlot(file,target))choose(e.id,'runtime',target);
    const stamp=key()+':'+stage+':'+focus.startLine+':'+focus.endLine;
    if(!force&&executionKey===stamp)return;
    clearExecution();executionKey=stamp;
    for(let line=focus.startLine;line<=focus.endLine;line++)positionLine(line)?.classList.add('sv-executing');
    reveal(focus.startLine,force);status((current.functionEntry?'函数入口':'运行位置')+' · L'+focus.startLine+'–'+focus.endLine);
  }
  function follow(selection={}){
    if(!alive||!byId.has(selection.id))return;
    latest=selection;frames.set(selection.id+':'+(selection.lane||''),selection);
    if(!dialog.open||(lane&&lane!==selection.lane))return;
    current=selection;
    applyExecution();
  }
  function setDocked(value){
    docked=value;dialog.dataset.docked=String(docked);
    document.body.classList.toggle('source-docked',docked);
    switching=true;
    if(dialog.open){if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
    if(docked&&typeof dialog.show==='function')dialog.show();
    else if(!docked&&typeof dialog.showModal==='function')dialog.showModal();
    else dialog.setAttribute('open','');
    switching=false;
    compact=compactMode();setIndex(!compact);fileTools.open=!compact;
    action('dock').textContent=docked?'展开工作台':'并排阅读';
  }
  function restoreFocus(){const dest=focusReturn;focusReturn=null;if(dest?.isConnected)dest.focus({preventScroll:true});}
  function close(){
    saveReading();document.body.classList.remove('source-docked');
    if(!dialog.open)return;
    if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');restoreFocus();
  }
  function open(selection={}){
    if(!alive)return;
    if(typeof selection==='string')selection={id:selection};onPause();
    if(!dialog.open)focusReturn=document.activeElement;
    lane=selection.lane||'';
    const request=withGraphEntry(selection),id=byId.has(request.id)?request.id:all.id;
    const hasPosition=Boolean(request.stage||request.frame);
    current=hasPosition?request:request.id?frames.get(id+':'+lane)||null:latest;
    const primary=hasPosition?'runtime':'teacher';
    tracking=Boolean(hasPosition&&(request.edition||primary)==='runtime');
    const previous=activeLoc();
    if(!request.id&&!hasPosition&&previous)choose(previous.entryId,previous.edition,previous.file);
    else choose(id,request.edition||primary);
    setDocked(Boolean(selection.docked||selection.stage||selection.frame));
    applyExecution(true);$('.sv-close').focus({preventScroll:true});
  }
  function switchFile(loc,collapse=false){
    manual();choose(loc.entryId,loc.edition,loc.file);
    if(collapse&&compactMode())setIndex(false);
  }
  function closeTab(id){
    const i=tabs.findIndex(t=>locationId(t)===id);if(i<0)return;
    const active=id===key();tabs.splice(i,1);
    if(active){manual();const loc=tabs[Math.min(i,tabs.length-1)];if(loc)switchFile(loc);else renderLocation(null);}
    else drawTabs();
  }
  function fullFile(){
    if(!file||edition!=='runtime')return;
    const loc=visibleLine(),wasFull=isFull(file),id=entry.id;
    const prior=tabs.slice().reverse().find(t=>t.entryId===id&&t.edition==='runtime'&&!isFull(t.file));
    const base=entry.runtime,primary=sourceFiles(base).find(f=>f.code===base.code)||sourceFiles(base)[0];
    const target=wasFull?prior?.file||primary:full;
    if(!target)return;manual();choose(id,'runtime',target);
    if(Number.isInteger(loc)&&loc>=model.firstLine&&loc<=model.lastLine){selectLine(loc);}
    else if(!wasFull)reveal(model.firstLine,true);
  }
  async function copyText(selection=false){
    if(!file||(selection&&state.anchor===null))return;
    const text=selection?copySourceRange(model,state.anchor,state.lead):file.code,id=key();
    const message=selection?'已复制选中行。':isFull(file)||edition==='teacher'?'已复制全文。':'已复制所示节选。';
    try{
      if(!navigator.clipboard?.writeText)throw Error();
      await navigator.clipboard.writeText(text);if(alive&&id===key())status(message);return;
    }catch{
      if(!alive||id!==key())return;
      const old=document.activeElement,area=document.createElement('textarea');area.className='sv-copy-area';area.value=text;dialog.append(area);
      area.select();let ok=false;try{ok=!!document.execCommand?.('copy');}catch{}
      area.remove();old?.focus({preventScroll:true});status(ok?message:'浏览器未允许复制，可选择代码文本后复制。');
    }
  }
  function downloadFile(){
    if(!file)return;
    const direct=edition==='teacher'||isFull(file),name=baseName(file.path),anchor=document.createElement('a');
    const url=direct?null:URL.createObjectURL(new Blob([file.code],{type:'text/plain;charset=utf-8'}));
    anchor.href=url||file.path;anchor.download=direct?name:name.replace(/(\.[^.]+)?$/,(_,ext)=>'.L'+model.firstLine+'-'+model.lastLine+(ext||'.txt'));
    dialog.append(anchor);anchor.click();anchor.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),1500);
    status('已请求下载 '+anchor.download+'。');
  }
  listen(dialog,'click',event=>{
    const b=event.target.closest('button');
    if(!b||b.disabled){if(event.target===dialog)close();return;}
    if(b.classList.contains('sv-line-no')){selectLine(+b.parentElement.dataset.line,event.shiftKey,{scroll:false});return;}
    if(b.dataset.entry){switchFile({entryId:b.dataset.entry,edition},true);return;}
    if(b.dataset.filePath){switchFile({entryId:all.id,edition:'teacher',file:teacherFiles.find(f=>f.path===b.dataset.filePath)},true);return;}
    if(b.dataset.edition){switchFile({entryId:entry.id,edition:b.dataset.edition});return;}
    if(b.dataset.tab){const loc=tabs.find(t=>locationId(t)===b.dataset.tab);if(loc)switchFile(loc);return;}
    if(b.dataset.closeTab){closeTab(b.dataset.closeTab);return;}
    switch(b.dataset.action){
      case 'close':close();break;
      case 'index':setIndex(!indexOpen);if(indexOpen)$('.sv-filter').focus({preventScroll:true});break;
      case 'dock':setDocked(!docked);if(tracking)applyExecution(true);break;
      case 'follow':
        if(tracking){manual();}else if(current){tracking=true;applyExecution(true);}
        break;
      case 'find':showFind(!findOpen);break;
      case 'hide-find':showFind(false);break;
      case 'find-next':nextMatch(1);break;
      case 'find-prev':nextMatch(-1);break;
      case 'case':
        if(state){state.caseSensitive=!state.caseSensitive;b.setAttribute('aria-pressed',String(state.caseSensitive));updateMatches();}
        break;
      case 'goto':showGo(!goOpen);break;
      case 'hide-goto':showGo(false);break;
      case 'full':fullFile();break;
      case 'copy-selection':void copyText(true);break;
      case 'copy':void copyText();break;
      case 'download':downloadFile();break;
      case 'wrap':wrap=!wrap;dialog.dataset.wrap=String(wrap);b.setAttribute('aria-pressed',String(wrap));break;
      case 'smaller':setFont(fontSize-1);break;
      case 'larger':setFont(fontSize+1);break;
    }
  });
  listen($('.sv-filter'),'input',filterDirectory);
  listen(topic,'change',()=>switchFile({entryId:topic.value,edition},true));
  listen(fileSelect,'change',()=>switchFile({entryId:entry.id,edition,file:choices[Number(fileSelect.value)]}));
  listen(functions,'change',()=>{if(functions.value)selectLine(Number(functions.value));});
  listen(findInput,'input',()=>{if(model){manual();updateMatches();}});
  listen($('.sv-goto-bar'),'submit',e=>{
    e.preventDefault();if(!model)return;
    const v=lineInput.value.trim(),line=Number(v);
    if(!/^\d+$/.test(v)||!Number.isSafeInteger(line)||line<model.firstLine||line>model.lastLine){
      status('当前所示代码范围为 L'+model.firstLine+'–'+model.lastLine+'。'+(edition==='runtime'&&!isFull(file)?'其他行可在「完整 core.cpp」中定位。':''));lineInput.focus();return;
    }
    showGo(false,false);selectLine(line);reader.focus({preventScroll:true});
  });
  listen(reader,'wheel',()=>{if(tracking)manual();});
  listen(reader,'touchmove',()=>{if(tracking)manual();});
  listen(reader,'scroll',()=>{
    if(tracking&&(Math.abs(reader.scrollTop-expectedTop)>1||Math.abs(reader.scrollLeft-expectedLeft)>1))manual();
    expectedTop=reader.scrollTop;expectedLeft=reader.scrollLeft;
  });
  listen(dialog,'keydown',e=>{
    // The simulation handles these keys on document. Preserve native scrolling/selection in this reader.
    e.stopPropagation();
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&['f','g'].includes(e.key.toLowerCase())){
      e.preventDefault();if(e.key.toLowerCase()==='f')showFind(true);else showGo(true);return;
    }
    if(e.key==='Enter'&&e.target===findInput){e.preventDefault();nextMatch(e.shiftKey?-1:1);return;}
    if(e.key==='Escape'){
      e.preventDefault();if(findOpen)showFind(false);else if(goOpen)showGo(false);
      else if($('.sv-more').open){$('.sv-more').open=false;$('.sv-more summary').focus();}
      else if(indexOpen&&compactMode()){setIndex(false);action('index').focus();}
      else close();return;
    }
    if(e.target.classList?.contains('sv-line-no')&&['ArrowUp','ArrowDown'].includes(e.key)&&model){
      e.preventDefault();const n=Math.max(model.firstLine,Math.min(model.lastLine,+e.target.parentElement.dataset.line+(e.key==='ArrowUp'?-1:1)));
      selectLine(n,e.shiftKey);positionLine(n)?.firstElementChild?.focus({preventScroll:true});return;
    }
    if(reader.contains(e.target)&&[' ','PageUp','PageDown','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key))manual();
  });
  listen(dialog,'cancel',e=>{e.preventDefault();if(findOpen)showFind(false);else if(goOpen)showGo(false);else close();});
  listen(dialog,'close',()=>{if(!switching&&!dialog.open){document.body.classList.remove('source-docked');restoreFocus();}});
  function adaptWidth(){
    if(!dialog.open)return;
    const next=compactMode();if(next&&!compact){setIndex(false);fileTools.open=false;}
    compact=next;
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(adaptWidth):null;
  observer?.observe(dialog);listen(window,'resize',adaptWidth);
  mountDirectory();dialog.dataset.wrap=String(wrap);setFont(fontSize);
  return {open,follow,close,destroy(){if(!alive)return;close();alive=false;aborter.abort();observer?.disconnect();dialog.remove();}};
}
