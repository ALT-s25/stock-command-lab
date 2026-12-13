import { loadData, DEFAULT_DATE, DEFAULT_INDUSTRY } from './data-model.js';
import { detailChart } from './charts.js';
import { createSortScene } from './sort-scene.js';
import {buildSortDataset,getCities} from './sort-data.js';
import {createTraceWindows,describeEvent,timingFor} from './sort-playback.js';

const algorithms = {
  heap: {name:'堆排序',code:'HEAP'}, insert: {name:'直接插入排序',code:'INSERT'},
  quick: {name:'快速排序',code:'QUICK'}, merge: {name:'归并排序',code:'MERGE'}
};
const inputs={global:'全市场 / 单日股票',city:'城市 / 单日股票',industry:'行业 / 单日股票',days:'行业 / 历日合计'};
const original={insert:'global',quick:'city',heap:'industry',merge:'days'};
const metrics = {volume:'成交量',close:'收盘价',changePct:'涨跌幅'};
const eventNames = {
  init:'输入就绪',hold:'暂存记录',compare:'关键字比较',move:'搬移记录',place:'记录归位',
  built:'建堆完成',pick:'取出堆顶',replaceRoot:'末项补根',split:'划分区间',
  partition:'枢轴就位',mergeCompare:'比较两段',mergePick:'选择记录',mergeWrite:'归并回写',done:'演算完成'
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = new Intl.NumberFormat('zh-CN');
const size = (metric,value) => !Number.isFinite(value)?'—':metric==='volume'?number.format(value):metric==='changePct'?(value>0?'+':'')+value.toFixed(2)+'%':value.toFixed(2);
const opt = (value,text) => '<option value="'+esc(value)+'">'+esc(text)+'</option>';
const algoOptions=Object.entries(algorithms).map(([id,{name}])=>opt(id,name)).join('');
function symbol(name){
  const d={reset:'M3 9a7 7 0 1 1 1.8 7.4M3 3v6h6',prev:'M5 4v16M18 4L8 12l10 8z',next:'M19 4v16M6 4l10 8-10 8z',end:'M19 5v14M3 12h12m-5-5 5 5-5 5',play:'M6 4l13 8-13 8z',pause:'M8 4v16m8-16v16'};
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d[name]+'"/></svg>';
}
function transportButton(action,label){return '<button type="button" data-action="'+action+'" title="'+label+'" aria-label="'+label+'">'+symbol(action)+'</button>';}
function laneMarkup(id){
  return '<section class="sx-lane" data-lane="'+id+'"><div class="sx-lane-header"><div><span class="sx-lane-code"></span><h2 class="sx-lane-label"></h2></div><div class="sx-lane-tools"><label class="sx-lane-select"><span>算法</span><select class="sx-algorithm" aria-label="'+(id==='a'?'主算法':'对比算法')+'">'+algoOptions+'</select></label><button type="button" class="sx-source" data-action="source">本步源码</button></div></div><div class="sx-scene-shell"><div class="sx-scene"></div><div class="sx-scene-message" hidden></div></div><div class="sx-instruments"><div><span>当前累计比较</span><strong class="sx-comparisons">0</strong></div><div><span>当前累计搬移</span><strong class="sx-moves">0</strong></div><div class="sx-run-progress"><span class="sx-lane-step">0 / 0</span><progress value="0" max="1"></progress></div></div><div class="sx-frame"><b class="sx-operation"></b><p class="sx-description"></p></div></section>';
}
export function createSortView(host,{onDate=()=>{},onIndustry=()=>{},onStock=()=>{},onProfile=()=>{},onData=()=>{},onSource=()=>{},onLesson=()=>{},onFrame=()=>{}}={}){
  const data=loadData();
  const cities=getCities();
  const industries=new Map(data.industries.map(i=>[i.id,i]));
  const records=new Map(data.stocks.map(s=>[s.id,s]));
  const root=document.createElement('section');root.className='sx-page';
  root.innerHTML='<header class="sx-head"><div><span class="sx-kicker">SORT OPERATIONS</span><h1>排序分析</h1></div><div class="sx-modes" aria-label="工作模式"><button type="button" data-mode="single">算法演算</button><button type="button" data-mode="compare">双算法对比</button></div></header><div class="sx-config"><label class="sx-baseline-label">对比输入<select class="sx-baseline" aria-label="共同数据集">'+Object.entries(inputs).map(([key,title])=>opt(key,title)).join('')+'</select></label><label class="sx-city-label">城市<select class="sx-city" aria-label="城市范围">'+cities.map(city=>opt(city,city)).join('')+'</select></label><label class="sx-industry-label">行业范围<select class="sx-industry" aria-label="排序行业">'+data.industries.map(i=>opt(i.id,i.id+' · '+i.name)).join('')+'</select></label><label class="sx-date-label">交易日期<select class="sx-date" aria-label="排序日期">'+[...data.dates].reverse().map(d=>opt(d,d)).join('')+'</select></label><label>排序指标<select class="sx-metric" aria-label="排序指标">'+Object.entries(metrics).map(([id,s])=>opt(id,s)).join('')+'</select></label><label>方向<select class="sx-direction" aria-label="排序方向">'+opt('desc','降序 · 从大到小')+opt('asc','升序 · 从小到大')+'</select></label><label class="sx-task-label">输出范围<select class="sx-task" aria-label="排序输出范围">'+opt('top3','前 3 项')+opt('full','完整排序')+'</select></label></div><div class="sx-scope-line"><div><small>业务输入</small><strong class="sx-scope-text"></strong></div><div><small>有效记录</small><strong class="sx-input-count"></strong></div><div><small>排序键</small><strong class="sx-input-key"></strong></div><div><small>执行任务</small><strong class="sx-scope-note"></strong></div></div><div class="sx-work"><div class="sx-lanes">'+laneMarkup('a')+laneMarkup('b')+'</div><aside class="sx-aside"><section class="sx-guidance" aria-label="本帧说明"></section><div class="sx-profile" aria-label="所选记录详情"></div></aside></div><div class="sx-cadence"><label>播放方式<select class="sx-play-mode" aria-label="排序播放方式"><option value="round">逐轮精讲</option><option value="continuous">连续回放</option></select></label><span class="sx-chapter"></span><button type="button" data-action="next-round">下一轮</button><span role="status" class="sx-position-status"></span></div><div class="sx-transport"><strong class="sx-transport-title">执行回放</strong><div class="sx-buttons">'+transportButton('reset','重置')+transportButton('prev','上一步')+transportButton('play','播放')+transportButton('next','下一步')+transportButton('end','查看结果')+'</div><label class="sx-timeline"><span>回放进度 <b class="sx-global-step"></b></span><input class="sx-scrub" aria-label="回放进度" type="range" min="0" max="1" value="0"></label><label class="sx-speed-label">速度<select class="sx-speed" aria-label="回放速度">'+[.5,1,2,4].map(x=>opt(x,x+'×')).join('')+'</select></label></div><section class="sx-finals"><div class="sx-final-head"><h2>排序结果</h2><span class="sx-output-state"></span></div><div class="sx-results"></div><div class="sx-result-pages" hidden><button type="button" data-action="result-prev">上一页</button><span></span><button type="button" data-action="result-next">下一页</button></div></section><details class="sx-notes"><summary>计数与回放说明</summary><p>序列下标从 0 开始，结果名次从 1 开始。关键字比较和记录搬移按原始代码口径计数。归并的搬移只计回写主数组，堆排序的搬移只计堆调整中的赋值。双算法比较从同一输入开始，每次各推进一个连续的 C++ 事件，先完成的一侧停在末帧。逐轮精讲会在一轮结束时暂停。双路先参考 A 的原始轮次，A 的轮次全部完成后参考 B 的余下轮次。拖动进度条可直接查看目标事件。</p></details>';
  const playback=document.createElement('section');
  playback.className='sx-playback';playback.setAttribute('aria-label','排序回放控制');
  playback.append(root.querySelector('.sx-cadence'),root.querySelector('.sx-transport'));
  root.insertBefore(playback,root.querySelector('.sx-work'));
  root.insertBefore(root.querySelector('.sx-finals'),playback);
  const lessonButton=document.createElement('button');lessonButton.type='button';lessonButton.className='lesson-entry';lessonButton.textContent='教学动画';lessonButton.onclick=()=>onLesson(({heap:'heap',quick:'quick',merge:'merge'})[state.algos[0]]||'quick');root.querySelector('.sx-head').append(lessonButton);
  const algorithmBar=document.createElement('div');algorithmBar.className='sx-top-algorithms';
  for(const [index,originalSelect] of [...root.querySelectorAll('.sx-algorithm')].entries()){const label=document.createElement('label');label.textContent=index?'对比算法':'排序算法';const select=originalSelect.cloneNode(true);select.className='sx-top-algorithm';select.value=index?'merge':'heap';select.onchange=()=>{originalSelect.value=select.value;originalSelect.dispatchEvent(new Event('change',{bubbles:true}));};originalSelect.addEventListener('change',()=>select.value=originalSelect.value);label.append(select);algorithmBar.append(label);}
  root.querySelector('.sx-config').before(algorithmBar);
  host.replaceChildren(root);
  const $=s=>root.querySelector(s),on=(el,name,fn)=>el.addEventListener(name,fn,{signal:aborter.signal});
  const aborter=new AbortController();
  const state={mode:'single',date:DEFAULT_DATE,industry:DEFAULT_INDUSTRY,city:cities.includes('上海市')?'上海市':cities[0],baseline:'industry',requestedMetric:'volume',metric:'volume',direction:'desc',task:'top3',algos:['heap','merge'],selectedId:null};
  let dataset=null,baselineInitialized=false,daySelected=null,resultPage=0,rows=[],step=0,traces=[],maximum=0,pending=false,fault='',playing=false,timer=0,serial=0,alive=true,speed=1,profileKey='',tableKey='';
  let shown=[], rendered=[], transition=0, desired=0, locating=false, jumpTimer=0, status='', clockUntil=0, readyAt=0;
  let playMode='round', roundLimit=0;
  const nodes=Array.from(root.querySelectorAll('.sx-lane')).map(el=>({
    el,alg:el.querySelector('.sx-algorithm'),stage:el.querySelector('.sx-scene'),message:el.querySelector('.sx-scene-message'),
    code:el.querySelector('.sx-lane-code'),label:el.querySelector('.sx-lane-label'),step:el.querySelector('.sx-lane-step'),bar:el.querySelector('progress'),
    comparisons:el.querySelector('.sx-comparisons'),moves:el.querySelector('.sx-moves'),op:el.querySelector('.sx-operation'),detail:el.querySelector('.sx-description')
  }));
  const directions={heap:'desc',insert:'asc',quick:'asc',merge:'asc',compare:'desc'};
  const courseButton=document.createElement('button');courseButton.type='button';courseButton.className='lesson-entry';courseButton.textContent='恢复课程排序条件';courseButton.onclick=()=>{state.mode='single';state.requestedMetric='volume';state.task='top3';state.direction=state.algos[0]==='heap'?'desc':'asc';directions[state.algos[0]]=state.direction;load();};root.querySelector('.sx-head').append(courseButton);
  const scenes=[];const laneCount=()=>state.mode==='compare'?2:1;
  const taskFor=i=>state.mode==='single'&&state.algos[i]==='heap'&&state.task==='top3'?'top3':'full';
  const inputKind=()=>state.mode==='compare'?state.baseline:original[state.algos[0]];
  const isDays=()=>inputKind()==='days';
  const currentKey=()=>isDays()?daySelected:state.selectedId;
  const dirWord=()=>state.direction==='desc'?'降序':'升序';
  const visible=()=>!host.hidden&&!document.hidden&&!document.querySelector('dialog[open]:not([data-docked="true"])');
  function chooseStock(id,notify=true){
    const row=rows.find(r=>r.id===id);if(!row)return;
    if(isDays()){daySelected=id;state.date=row.date;if(notify)onDate(row.date);}
    else{state.selectedId=id;if(notify)onStock(id);}
    draw();
  }
  function ensureScene(i){
    if(!scenes[i])scenes[i]=createSortScene(nodes[i].stage,{onSelect:id=>chooseStock(id)});
    return scenes[i];
  }
  function scope(){
    root.dataset.mode=state.mode;
    root.querySelectorAll('.sx-modes button[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
    const kind=inputKind();
    $('.sx-baseline-label').hidden=state.mode!=='compare';$('.sx-baseline').value=state.baseline;
    $('.sx-industry-label').hidden=kind!=='industry'&&kind!=='days';
    $('.sx-city-label').hidden=kind!=='city';$('.sx-city').value=state.city;
    $('.sx-date-label').hidden=kind==='days';
    $('.sx-metric').disabled=isDays();
    $('.sx-industry').value=state.industry;$('.sx-date').value=state.date;$('.sx-metric').value=state.metric;$('.sx-direction').value=state.direction;
    const configurable=state.mode==='single'&&state.algos[0]==='heap';
    $('.sx-task').value=configurable?state.task:'full';$('.sx-task').disabled=!configurable;
    $('.sx-task-label').title=configurable?'':'当前任务对所有有效公司进行完整排序';
    const scope=kind==='global'?'全市场':kind==='city'?state.city:industries.get(state.industry)?.name||state.industry;
    $('.sx-scope-text').textContent=scope+(kind==='days'?' · 全部交易日':' · '+state.date);
    $('.sx-input-count').textContent=rows.length+(isDays()?' 个交易日':' 只股票');
    $('.sx-input-key').textContent=(isDays()?'行业成交量合计':metrics[state.metric])+' · '+dirWord();
    $('.sx-scope-note').textContent=state.mode==='compare'?'同一输入 · 双路全排':taskFor(0)==='top3'?'取前 '+Math.min(3,rows.length)+' 项':'完整排序';
    $('.sx-transport-title').textContent=state.mode==='compare'?'同步回放':'执行回放';
    nodes.forEach((n,i)=>{
      const algo=state.algos[i];n.el.hidden=i>=laneCount();n.alg.value=algo;
      n.code.textContent=(state.mode==='compare'?(i===0?'A / ':'B / '):'ALGORITHM / ')+algorithms[algo].code;
      n.label.textContent=algo==='heap'?(state.direction==='desc'?'大根堆':'小根堆')+(taskFor(i)==='top3'?' · 前 '+Math.min(3,rows.length)+' 项':' · 全量排序'):algorithms[algo].name;
    });
  }
  function cancelScenes(){
    for(const scene of scenes)scene?.pause?.();
    clockUntil=0;readyAt=0;
  }
  function pause(){
    playing=false;transition++;
    clearTimeout(timer);clearTimeout(jumpTimer);timer=0;jumpTimer=0;
    locating=false;desired=step;status='';
    cancelScenes();renderControls();
  }
  function lesson(index){
    const a=traces[0],b=traces[1];
    // Compare lanes share event numbers. Follow A's chapters, then B's remaining work.
    const reference=state.mode==='compare' && b &&
      !a?.chapters.some(ch=>ch.end>index) && b.chapters.some(ch=>ch.end>index)?1:0;
    const chapters=traces[reference]?.chapters||[];
    return {reference,chapter:chapters.find(ch=>index>=ch.start&&index<=ch.end),
            next:chapters.find(ch=>ch.start>index)};
  }
  function schedule(){
    clearTimeout(timer);if(!playing||!alive||locating)return;
    timer=setTimeout(()=>{
      if(!playing||!alive)return;
      if(!visible()){pause();return;}
      if(step>=roundLimit){
        const ended=step===maximum;
        pause();status=ended?'回放结束':'本轮已完成';renderControls();return;
      }
      goTo(step+1,'step');
    },Math.max(0,readyAt-performance.now()));
  }
  function commit(frames,index,motion,ticket){
    if(!alive||ticket!==transition||frames.some(f=>!f))return;
    locating=false;step=index;desired=index;shown=frames;
    status=motion==='seek'?'已定位事件 '+number.format(index+1):'';
    const elapsed=draw(motion);
    const now=performance.now();
    clockUntil=now+elapsed.duration;readyAt=clockUntil+elapsed.dwell;
    if(playing){
      traces.forEach((t,i)=>t.warm(Math.min(index,t.totalEvents-1)));
      schedule();
    }
  }
  function goTo(value,motion,debounce=false){
    if(!traces.length||pending)return;
    const index=Math.max(0,Math.min(maximum,Math.round(value)));
    const ticket=++transition;clearTimeout(jumpTimer);
    const positions=traces.map(t=>Math.min(index,t.totalEvents-1));
    const frames=traces.map((t,i)=>t.peek(positions[i]));
    if(frames.every(Boolean)){commit(frames,index,motion,ticket);return;}
    locating=true;desired=index;status='正在定位事件 '+number.format(index+1)+'…';renderControls();
    const read=()=>{
      if(!alive||ticket!==transition)return;
      Promise.all(traces.map((t,i)=>t.fetch(positions[i]))).then(frames=>commit(frames,index,motion,ticket)).catch(error=>{
        if(!alive||ticket!==transition)return;
        pause();status=error.message||'读取运行记录失败，请重试。';renderControls();
      });
    };
    if(debounce)jumpTimer=setTimeout(read,75);else read();
  }
  function seek(value,motion='seek',debounce=false){
    pause();goTo(value,motion,debounce);
  }
  function nextStep(){
    if(playing||locating){seek(desired+1,'step');return;}
    if(step>=maximum)return;
    // A second manual click is queued until the current move lands.
    if(clockUntil>performance.now()){
      clearTimeout(timer);
      timer=setTimeout(()=>{if(alive&&visible())goTo(step+1,'step');},clockUntil-performance.now());
    }else goTo(step+1,'step');
  }
  function play(){
    if(playing){pause();return;}
    if(!visible()||pending||!traces.length||!maximum)return;
    const from=step>=maximum?0:step;
    const {chapter,next}=lesson(from);
    const round=playMode==='round';
    roundLimit=round?((chapter?.end>from?chapter:next)?.end??maximum):maximum;
    playing=true;status='';renderControls();
    if(from!==step){goTo(from,'reset');return;}
    // Respect an unfinished manual move. Starting from a resting frame advances at once.
    readyAt=Math.max(readyAt,performance.now()+60);
    schedule();
  }
  function renderProfile(){
    const row=rows.find(r=>r.id===currentKey()),sig=[state.date,row?.id||'',state.metric,state.industry,inputKind()].join('|');
    if(sig===profileKey)return;profileKey=sig;
    const el=$('.sx-profile');
    const top='<div class="sx-intel-head"><span class="sx-kicker">MARKET INTEL</span><span>行情档案</span></div>';
    if(!row){el.innerHTML=top+'<p class="sx-profile-empty">当前范围没有可显示的行情。</p>';return;}
    if(isDays()){
      el.innerHTML='<div class="sx-intel-head"><span class="sx-kicker">DAILY VOLUME</span><span>交易日档案</span></div><div class="sx-stock-id">'+esc(state.industry)+'</div><h3>'+esc(row.date)+'</h3><p class="sx-tag">'+esc(industries.get(state.industry)?.name||state.industry)+'</p><div class="sx-volume"><span>行业成交量合计</span><b>'+size('volume',row.volume)+'</b></div><div class="sx-volume"><span>当日有效股票</span><b>'+number.format(row.stockCount)+' 支</b></div><button type="button" data-action="daily">查看当日原始行情</button>';
      return;
    }
    const change=row.changePct,cls=Number.isFinite(change)?change>0?'up':change<0?'down':'neutral':'neutral';
    el.innerHTML=top+'<div class="sx-stock-id">'+esc(row.code)+'</div><h3>'+esc(row.name)+'</h3><p class="sx-tag">'+esc(row.industry)+' / '+esc(row.industryName)+'</p><div class="sx-quote"><strong>'+size('close',row.close)+'</strong><span class="'+cls+'">'+size('changePct',change)+'</span></div><span class="sx-chart-label">收盘价 / 成交量</span><div class="sx-chart">'+detailChart(row.history.slice(-30),state.date,{width:270,height:145,label:row.name+' 近 30 条行情'})+'</div><div class="sx-volume"><span>当日成交量</span><b>'+size('volume',row.volume)+'</b></div><button type="button" data-action="profile">查看个股</button>';
  }
  function laneFrame(i){
    const trace=traces[i];
    if(!trace?.totalEvents||!shown[i])return null;
    const last=trace.totalEvents-1,index=Math.min(step,last);
    return {frame:shown[i],index,last};
  }
  function renderLane(i,motion){
    const n=nodes[i],position=laneFrame(i);
    if(!position){
      n.stage.hidden=true;n.message.hidden=false;n.message.textContent=fault||(pending?'正在生成 C++ 运行轨迹…':'该行业在所选日期没有可排序的数据。');
      n.step.textContent='0 / 0';n.bar.max=1;n.bar.value=0;n.comparisons.textContent='0';n.moves.textContent='0';n.op.textContent=pending?'准备中':'暂无轨迹';n.detail.textContent='';
      return {duration:0,dwell:0};
    }
    const {frame,index,last}=position;
    n.stage.hidden=false;n.message.hidden=true;
    const previous=rendered[i], same=previous?.index===index;
    const selected=currentKey(), beat=timingFor(frame,speed);
    let duration=0,dwell=0;
    if(!same||previous.selected!==selected){
      const effect=!same&&motion==='step'&&previous?.index===index-1?'step':motion==='reset'?'reset':'seek';
      const interval=effect==='step'?beat.duration:0;
      const used=ensureScene(i).update({rows,algorithm:state.algos[i],frame,previousFrame:previous?.frame||null,
        metric:state.metric,direction:state.direction,mode:index===last?'result':index===0?'overview':'algorithm',
        selectedId:selected,compact:state.mode==='compare',playing,motion:effect,duration:interval});
      duration=effect==='step'?Math.max(interval,typeof used==='number'?used:used?.duration||0):0;
      dwell=effect==='step'?beat.dwell:0;
      rendered[i]={index,frame,selected};
    }
    n.step.textContent=number.format(index+1)+' / '+number.format(last+1);n.bar.max=last+1;n.bar.value=index+1;
    n.comparisons.textContent=number.format(frame.comparisons);n.moves.textContent=number.format(frame.moves);
    n.op.textContent=eventNames[frame.kind]||'执行中';n.detail.textContent=describeEvent(frame,state.algos[i],rows,state.metric,state.direction,size);
    n.el.dataset.step=index;n.el.dataset.kind=frame.kind;n.el.dataset.event=frame.event;
    if(!host.hidden&&(!same||!previous.delivered)){
      onFrame({id:state.algos[i],stage:frame.sourceFocus||frame.stage||frame.phase||frame.kind,frame,step:index,lane:i===0?'a':'b'});
      rendered[i].delivered=true;
    }else if(same&&previous.delivered)rendered[i].delivered=true;
    return {duration,dwell};
  }
  function renderTable(){
    const positions=Array.from({length:laneCount()},(_,i)=>laneFrame(i));
    const ids=Array.from({length:laneCount()},(_,i)=>traces[i]?.result||[]);
    const done=positions.every(p=>p&&p.index===p.last);
    const signature=JSON.stringify([state.mode,state.metric,state.direction,state.algos,ids,done,currentKey(),resultPage,serial]);
    if(signature===tableKey)return;tableKey=signature;
    const max=Math.max(0,...ids.map(list=>list.length));
    const pages=Math.max(1,Math.ceil(max/25));resultPage=Math.max(0,Math.min(resultPage,pages-1));
    const pager=$('.sx-result-pages');pager.hidden=pages<=1;pager.querySelector('span').textContent=(resultPage+1)+' / '+pages+' 页 · '+max+' 项';
    pager.querySelector('[data-action=result-prev]').disabled=resultPage===0;pager.querySelector('[data-action=result-next]').disabled=resultPage===pages-1;
    $('.sx-output-state').textContent=(pending?'计算中':fault?'计算失败':'完整计算结果（不随回放改变）')+' · '+metrics[state.metric]+' / '+dirWord()+' · '+traces.map((t,i)=>algorithms[state.algos[i]].name+'：比较 '+(t.totals?.comparisons??'—')+' 次 / 搬移 '+(t.totals?.moves??'—')+' 次').join('；');
    if(!max){$('.sx-results').innerHTML='<p class="sx-table-empty">'+(rows.length?'正在计算排序结果…':'当前没有有效记录。')+'</p>';return;}
    const headers=ids.map((_,i)=>'<th scope="col">'+(state.mode==='compare'?(i===0?'A · ':'B · '):'')+algorithms[state.algos[i]].name+' / '+(isDays()?'交易日':'股票')+'</th><th scope="col" class="sx-numeric">'+metrics[state.metric]+'</th>').join('');
    let body='';
    for(let rank=resultPage*25;rank<Math.min(max,(resultPage+1)*25);rank++){
      body+='<tr><th scope="row">'+String(rank+1).padStart(2,'0')+'</th>';
      ids.forEach(list=>{
        const rec=rows[list[rank]];
        if(!rec){body+='<td>—</td><td class="sx-numeric">—</td>';return;}
        body+='<td><button type="button" class="sx-record" data-record="'+esc(rec.id)+'" '+(isDays()?'data-day="'+esc(rec.date):'data-stock="'+esc(rec.id))+'" aria-pressed="'+(currentKey()===rec.id)+'"><b>'+esc(rec.name)+'</b><small>'+esc(isDays()?'行业成交量合计':rec.code)+'</small></button></td><td class="sx-numeric">'+size(state.metric,rec[state.metric])+'</td>';
      });body+='</tr>';
    }
    $('.sx-results').innerHTML='<div class="sx-table-scroll"><table><thead><tr><th scope="col">名次</th>'+headers+'</tr></thead><tbody>'+body+'</tbody></table></div>';
  }
  function draw(motion='seek'){
    if(!alive)return {duration:0,dwell:0};
    const beats=nodes.slice(0,laneCount()).map((_,i)=>renderLane(i,motion));
    $('.sx-guidance').innerHTML='<div class="sx-guide-head"><span class="sx-kicker">TRACE</span><h3>本步说明</h3></div>'+nodes.slice(0,laneCount()).map((n,i)=>{
      const p=laneFrame(i);if(!p)return '<p>等待输入就绪。</p>';
      return '<div class="sx-guide-step"><small>'+(state.mode==='compare'?(i?'B · ':'A · '):'')+algorithms[state.algos[i]].name+' · 事件 '+number.format(p.frame.event)+' / '+number.format(traces[i].totalEvents)+'</small><strong>'+esc(n.op.textContent)+'</strong><p>'+esc(n.detail.textContent)+'</p></div>';
    }).join('');
    renderProfile();renderTable();renderControls();
    return {duration:Math.max(...beats.map(b=>b.duration)),dwell:Math.max(...beats.map(b=>b.dwell))};
  }
  function renderControls(){
    if(!alive)return;
    root.dataset.step=step;root.dataset.busy=String(pending||locating);root.dataset.playing=String(playing);
    const display=locating?desired:step, total=traces[0]?.totalEvents?maximum+1:0;
    const scrub=$('.sx-scrub');scrub.max=Math.max(1,maximum);scrub.value=display;scrub.disabled=!maximum||pending;
    scrub.setAttribute('aria-valuetext','事件 '+(total?display+1:0)+'，共 '+total+' 个事件');
    scrub.style.setProperty('--progress',(maximum?100*display/maximum:0)+'%');
    $('.sx-global-step').textContent=number.format(total?display+1:0)+' / '+number.format(total);
    $('.sx-speed').value=String(speed);
    const both=state.mode==='compare',{chapter,next,reference}=lesson(step);
    const mode=$('.sx-play-mode');mode.value=playMode;mode.disabled=pending;
    const referenceName=reference?'B':'A', frame=shown[reference];
    const active=chapter||next,count=traces[reference]?.chapters.length||0;
    const stage=active?(chapter?'第 ':'下一轮 ')+(active.id+1)+' / '+count+' · '+active.label:
      (eventNames[frame?.kind]||'输入序列');
    $('.sx-chapter').textContent=both?(playMode==='round'?'按 '+referenceName+' 轮次暂停 · ':'按事件同步 · '+referenceName+' / ')+stage:stage;
    const nextButton=$('[data-action=next-round]');nextButton.textContent=both?referenceName+' 下一轮':'下一轮';nextButton.disabled=!next||pending;
    $('.sx-position-status').textContent=status;
    root.querySelectorAll('.sx-buttons button').forEach(b=>{
      const a=b.dataset.action;b.disabled=!maximum||pending||((a==='prev'||a==='reset')&&display===0)||((a==='next'||a==='end')&&display>=maximum);
      if(a==='play'){
        const label=playing?'暂停':step>=maximum&&maximum?'重播':'播放';
        if(b.getAttribute('aria-label')!==label||!b.hasChildNodes()){b.title=label;b.setAttribute('aria-label',label);b.innerHTML=symbol(playing?'pause':'play');}
        b.disabled=b.disabled||locating;b.setAttribute('aria-pressed',String(playing));
      }
    });
  }
  function resolveStock(){
    if(isDays()){daySelected=rows.find(r=>r.date===state.date)?.id||rows.find(r=>r.id===daySelected)?.id||rows[0]?.id||null;return;}
    if(!rows.some(row=>row.id===state.selectedId))state.selectedId=rows[0]?.id||null;
    onStock(state.selectedId);
  }
  async function load(){
    pause();const ticket=++serial;traces.forEach(t=>t.dispose());traces=[];shown=[];rendered=[];
    step=0;desired=0;maximum=0;fault='';tableKey='';profileKey='';
    dataset=buildSortDataset({algorithm:state.algos[0],date:state.date,industry:state.industry,city:state.city,mode:state.mode,inputKind:inputKind(),metric:state.requestedMetric,direction:state.direction});
    state.metric=dataset.metric;rows=dataset.rows;resultPage=0;
    resolveStock();
    pending=rows.length>0;scope();draw();
    if(!rows.length)return;
    const values=rows.map(r=>r[state.metric]);
    traces=state.algos.slice(0,laneCount()).map((algorithm,i)=>createTraceWindows({
      type:'sort',algorithm,values,direction:state.direction,topK:taskFor(i)==='top3'?Math.min(3,rows.length):rows.length
    },req=>window.NativeEngine.run(req)));
    try{
      const frames=await Promise.all(traces.map(t=>t.fetch(0)));
      if(!alive||ticket!==serial)return;
      shown=frames;maximum=Math.max(...traces.map(t=>t.totalEvents-1));
    }catch(error){
      if(!alive||ticket!==serial)return;
      traces.forEach(t=>t.dispose());traces=[];fault=error.message||String(error);
    }
    pending=false;draw('reset');
  }
  function changeMode(mode){
    if(mode===state.mode)return;
    if(mode==='compare'&&!baselineInitialized){state.baseline=original[state.algos[0]];baselineInitialized=true;}
    state.mode=mode;state.direction=directions[mode==='compare'?'compare':state.algos[0]];
    if(mode==='compare'&&state.algos[0]===state.algos[1])state.algos[1]=state.algos[0]==='merge'?'quick':'merge';
    load();
  }
  function changeAlgorithm(i,id){
    if(!algorithms[id]||state.algos[i]===id)return;
    if(state.mode==='compare'&&state.algos[1-i]===id)state.algos[1-i]=state.algos[i];
    state.algos[i]=id;if(state.mode==='single')state.direction=directions[id];load();
  }
  on(root,'click',e=>{
    const b=e.target.closest('button');if(!b||!root.contains(b)||b.disabled)return;
    if(b.dataset.mode){changeMode(b.dataset.mode);return;}
    if(b.dataset.record||b.dataset.stock){if(b.closest('.ss-scene'))return;chooseStock(b.dataset.record||b.dataset.stock);return;}
    const action=b.dataset.action;if(!action)return;
    if(action==='source'){
      const lane=b.closest('[data-lane]').dataset.lane,i=lane==='a'?0:1,p=laneFrame(i);
      onSource({id:state.algos[i],lane,stage:p?.frame.sourceFocus||p?.frame.stage||p?.frame.phase||p?.frame.kind||'sort',frame:p?.frame,step:p?.index||0});return;
    }
    if(action==='play')play();else if(action==='reset')seek(0,'reset');else if(action==='prev')seek(desired-1);else if(action==='next')nextStep();else if(action==='end')seek(maximum);
    else if(action==='next-round'){const {next}=lesson(step);if(next)seek(next.start);}
    else if(action==='profile'&&!isDays()&&state.selectedId){const r=rows.find(row=>row.id===state.selectedId);pause();onProfile({date:state.date,industry:r?.industry||state.industry,selectedId:state.selectedId});}
    else if(action==='daily'&&isDays()){const day=rows.find(r=>r.id===daySelected);if(day){pause();onDate(day.date);onData({date:day.date,industry:state.industry,selectedId:null,dataTab:'history',filterIndustry:state.industry,filterDate:day.date});}}
    else if(action==='result-next'||action==='result-prev'){resultPage+=action==='result-next'?1:-1;renderTable();}
  });
  on(root,'change',e=>{
    const el=e.target;
    if(el.matches('.sx-algorithm')){changeAlgorithm(el.closest('[data-lane]').dataset.lane==='a'?0:1,el.value);return;}
    if(el.matches('.sx-speed')){
      // The current event keeps its motion and reading time; the next event uses this rate.
      speed=Number(el.value);
      return;
    }
    if(el.matches('.sx-play-mode')){const mode=el.value;pause();playMode=mode;renderControls();return;}
    if(el.matches('.sx-date')){state.date=el.value;onDate(state.date);load();}
    else if(el.matches('.sx-industry')){state.industry=el.value;state.selectedId=null;onIndustry(state.industry);load();}
    else if(el.matches('.sx-city')){state.city=el.value;load();}
    else if(el.matches('.sx-baseline')){state.baseline=el.value;load();}
    else if(el.matches('.sx-metric')){state.requestedMetric=el.value;load();}
    else if(el.matches('.sx-direction')){state.direction=el.value;directions[state.mode==='compare'?'compare':state.algos[0]]=el.value;load();}
    else if(el.matches('.sx-task')){state.task=el.value;load();}
  });
  on($('.sx-scrub'),'input',e=>seek(Number(e.target.value),'seek',true));
  on(document,'keydown',e=>{
    if(!visible()||e.repeat||e.altKey||e.ctrlKey||e.metaKey||/INPUT|SELECT|TEXTAREA|BUTTON|A/.test(e.target.tagName))return;
    if(e.code==='Space'){e.preventDefault();play();}
    if(e.code==='ArrowLeft'){e.preventDefault();seek(desired-1);}
    if(e.code==='ArrowRight'){e.preventDefault();nextStep();}
  });
  function update(patch={}){
    if(!alive)return;
    const date=data.dates.includes(patch.date)?patch.date:state.date;
    const selected=records.get(patch.selectedId);
    const code=industries.has(patch.industry)?patch.industry:selected?.industry||state.industry;
    const rebuild=date!==state.date||code!==state.industry;
    state.date=date;state.industry=code;
    if(Object.hasOwn(patch,'selectedId'))state.selectedId=selected?.id||null;
    if(rebuild||(!traces.length&&!pending&&!rows.length))load();else{resolveStock();draw();}
  }
  load();
  return {update,pause,destroy(){pause();alive=false;serial++;traces.forEach(t=>t.dispose());aborter.abort();scenes.forEach(scene=>scene?.destroy());host.replaceChildren();}};
}

