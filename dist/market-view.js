import {loadData, getRows} from './data-model.js';
import {detailChart} from './charts.js';

const number = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const escape = v => String(v ?? '').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const finite = n => typeof n==='number' && Number.isFinite(n);
const short = n => n >= 1e8 ? number.format(n/1e8)+' 亿' : n >= 1e4 ? number.format(n/1e4)+' 万' : number.format(n);
const pct = v => finite(v) ? (v>0?'+':'')+v.toFixed(2)+'%' : '—';
const tone = v => finite(v)&&v!==0 ? (v>0?'up':'down') : 'flat';
const percentOf=(part,whole)=> whole ? (part*100/whole).toFixed(1)+'%' : '0%';
function sectorBook(data,date){
  const rows=getRows('ALL',date);
  const byId=new Map(data.industries.map(s=>[s.id,{...s,rows:[],volume:0,changeSum:0,changeCount:0,changePct:null}]));
  const counts={up:0,down:0,flat:0,missing:0};let volume=0;
  for(const r of rows){
    const group=byId.get(r.industry);if(!group)continue;
    group.rows.push(r);group.volume+=r.volume;volume+=r.volume;
    if(finite(r.changePct)){group.changeSum+=r.changePct;group.changeCount++;counts[tone(r.changePct)]++;}
    else counts.missing++;
  }
  for(const s of byId.values()){
    s.changePct=s.changeCount?s.changeSum/s.changeCount:null;
    s.rows.sort((a,b)=>b.volume-a.volume||a.code.localeCompare(b.code));
  }
  return {rows,byId,volume,counts};
}
function worst(row,side){
 const areas=row.map(i=>i.area),sum=areas.reduce((a,b)=>a+b,0);
 const side2=side*side;
 return Math.max(side2*Math.max(...areas)/(sum*sum),sum*sum/(side2*Math.min(...areas)));
}
// Areas are allocated before the visual gutters are applied. Zero-volume
// records remain in the chooser/list and consume no area.
function treemap(items,w,h){
 const total=items.reduce((s,it)=>s+Math.max(0,it.volume),0);
 if(total<=0||w<1||h<1)return [];
 const entries=items.filter(it=>it.volume>0).sort((a,b)=>b.volume-a.volume||a.id.localeCompare(b.id))
   .map(it=>({it,area:it.volume*w*h/total}));
 let x=0,y=0,width=w,height=h,idx=0;const result=[];
 while(idx<entries.length){
   const row=[entries[idx++]], side=Math.min(width,height);
   while(idx<entries.length&&worst([...row,entries[idx]],side)<=worst(row,side))row.push(entries[idx++]);
   const sum=row.reduce((a,b)=>a+b.area,0),vertical=width>=height;
   const thickness=sum/(vertical?height:width);let pos=vertical?y:x;
   row.forEach(({it,area},index)=>{
     const length=index===row.length-1?(vertical?y+height:x+width)-pos:area/thickness;
     result.push(vertical?{it,x,y:pos,w:thickness,h:length}:{it,x:pos,y,w:length,h:thickness});pos+=length;
   });
   if(vertical){x+=thickness;width=Math.max(.00001,width-thickness);}else{y+=thickness;height=Math.max(.00001,height-thickness);}
 }
 return result;
}
const mapColor=change=>{
 if(!finite(change)||change===0)return ['#444942','#b9c3b0'];
 const up=change>0, scale=Math.min(1,Math.abs(change)/6);
 const start=up?[89,67,57]:[43,66,56],end=up?[158,66,52]:[29,113,78];
 const channels=start.map((c,i)=>Math.round(c+(end[i]-c)*Math.sqrt(scale)));
 return ['rgb('+channels.join(',')+')',up?'#ffd1b7':'#bee9c5'];
};
const icon=(d)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="'+d+'"/></svg>';
const arrow=icon('m9 5 7 7-7 7');
const tmpl=()=>`<div class="mk-view">
  <section class="mk-overview" aria-label="市场概览"><header class="mk-intro"><div><p class="mk-kicker"><i></i> MARKET / 行情分析</p><h1>市场全景<span>洞察行业，深入个股</span></h1></div>
  <div class="mk-date"><label for="mk-trade-date">历史交易日</label><div><button type="button" data-do="prev" aria-label="上一个交易日">${arrow}</button><select id="mk-trade-date" data-field="date"></select><button type="button" data-do="next" aria-label="下一个交易日">${arrow}</button></div></div></header>
  <section class="mk-readouts" aria-label="全市场统计">
  <div class="mk-kpi mk-source"><span>有效行情</span><strong data-out="count"></strong><small data-out="coverage"></small></div>
  <div class="mk-kpi mk-volume"><span>成交量合计</span><strong data-out="volume"></strong><small>按原表数值汇总</small></div>
  <div class="mk-kpi mk-breadth"><div class="mk-breadth-stats"><div><span><i class="mk-dot mk-up"></i>上涨</span><strong data-out="up"></strong></div><div><span><i class="mk-dot mk-down"></i>下跌</span><strong data-out="down"></strong></div><div><span><i class="mk-dot mk-flat"></i>平盘</span><strong data-out="flat"></strong></div></div><div class="mk-breadth-line"><i></i><i></i><i></i></div><small class="mk-missing"></small></div></section>
  </section><div class="mk-timeline"><div><span>交易日探索</span><output class="mk-date-preview"></output></div><input class="mk-date-track" type="range" min="0" step="1" aria-label="预览历史交易日，松开后切换"><div class="mk-date-ends"></div></div><div class="mk-workspace"><section class="mk-panel mk-main"><div class="mk-panel-head"><div class="mk-map-breadcrumb"><button type="button" class="mk-home" data-do="home">全部行业</button><span class="mk-crumb"></span></div><label class="mk-select-label"><span>定位行业</span><select data-field="industry" aria-label="定位行业"></select></label></div>
  <div class="mk-map-heading"><div><p class="mk-kicker mk-view-id"></p><h2 class="mk-map-title"></h2></div><div class="mk-map-tools"><div class="mk-chip"><i></i><span class="mk-map-count"></span></div><button type="button" class="mk-focus-toggle" data-do="focus" aria-pressed="false">专注地图</button></div></div>
  <div class="mk-map-wrap"><div class="mk-map" aria-label="行业与个股成交量矩形图"></div><div class="mk-tooltip" role="status" hidden></div></div>
  <div class="mk-legend"><div><b>面积</b> <span class="mk-area-note">成交量</span><em></em><b>颜色</b> <span class="mk-color-note"></span></div><div class="mk-scale"><i></i><span>跌</span><i></i><span>平</span><i></i><span>涨</span></div></div></section>
  <aside class="mk-panel mk-side"><div class="mk-panel-head"><span class="mk-sidebar-title"><i></i>行业档案</span><span class="mk-sector-code"></span></div>
  <div class="mk-sector-head"><h2></h2><div class="mk-sector-numbers"></div></div>
  <div class="mk-list-caption"><span>成分股票</span><span>成交量 ↓</span></div><div class="mk-stocks" aria-label="行业股票列表"></div>
  <div class="mk-detail"><div class="mk-detail-head"><div><span class="mk-stock-code"></span><h3></h3></div><div class="mk-stock-price"><strong></strong><span></span></div></div>
  <div class="mk-chart-head"><span>收盘价 / 成交量</span><button type="button" data-do="range" aria-label="切换图表的历史区间"></button></div><div class="mk-chart"></div></div>
  <div class="mk-open-actions"><button type="button" data-do="profile">K 线研究</button><button type="button" data-do="graph">关系图谱</button><button type="button" data-do="sort">进入排序</button><button type="button" data-do="search">进入查找</button></div></aside></div>
  </div>`;
export function createMarketView(host,{onDate,onIndustry,onStock,onSort,onSearch,onProfile,onGraph}={}){
  const data=loadData();host.insertAdjacentHTML('beforeend',tmpl());
  const el=host.lastElementChild,$=sel=>el.querySelector(sel);
  const dateField=$('[data-field=date]'),industryField=$('[data-field=industry]'),map=$('.mk-map'),tip=$('.mk-tooltip');
  data.dates.slice().reverse().forEach(d=>dateField.add(new Option(d,d)));
  industryField.add(new Option('全部行业','ALL'));
  data.industries.forEach(s=>industryField.add(new Option(s.id+' · '+s.name,s.id)));
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const dateTrack=$('.mk-date-track');dateTrack.max=data.dates.length-1;
  $('.mk-date-ends').textContent=data.dates[0]+'　—　'+data.dates.at(-1);
  const animations=new Set();
  const state={date:'',industry:'',selectedId:null,drill:false,full:false};
  let book,renderWidth=-1,renderHeight=-1,plotWidth=-1,refresh=0;
  const out=(k,v)=>{$('[data-out='+k+']').textContent=v;};
  function sector(){return book.byId.get(state.industry);}
  function payload(){return{date:state.date,industry:state.industry,selectedId:state.selectedId};}
  function selected(){return sector()?.rows.find(r=>r.id===state.selectedId)||null;}
  function redrawChart(){
    const row=selected(),chart=$('.mk-chart');if(!row){chart.replaceChildren();return;}
    const width=Math.max(180,chart.clientWidth||240),n=row.history.length,history=state.full?row.history:row.history.slice(-30);
    $('[data-do=range]').textContent=state.full?'全部 '+n+' 日':'近 '+Math.min(n,30)+' 日';
    $('[data-do=range]').disabled=n<=30;
    chart.innerHTML=detailChart(history,state.date,{width,height:150,label:row.name+'收盘价与成交量',color:'#cadbaf'});
    plotWidth=chart.clientWidth;
  }
  function stats(){
    const {up,down,flat,missing}=book.counts,n=book.rows.length;
    out('count',number.format(n));out('coverage','共收录 '+data.stocks.length+' 支股票');
    out('volume',short(book.volume));out('up',up);out('down',down);out('flat',flat);
    const parts=$('.mk-breadth-line').children;[up,down,flat].forEach((value,i)=>parts[i].style.width=percentOf(value,n));
    $('.mk-missing').textContent=missing?'当日有 '+missing+' 支缺少涨跌幅':'';
    const idx=data.dates.indexOf(state.date);$('[data-do=prev]').disabled=idx<=0;$('[data-do=next]').disabled=idx<0||idx===data.dates.length-1;
    dateField.value=state.date;dateTrack.value=idx;dateTrack.setAttribute("aria-valuetext",state.date);$(".mk-date-preview").textContent=state.date;
  }
  function header(){
    const s=sector(),drill=state.drill&&s;
    industryField.value=drill?s.id:'ALL';$('.mk-crumb').textContent=drill?' / '+s.id:'';
    $('.mk-home').classList.toggle('is-back',Boolean(drill));$('.mk-home').setAttribute('aria-label',drill?'返回全部行业':'当前显示全部行业');
    $('.mk-view-id').textContent=drill?'STOCK DISTRIBUTION / '+s.id:'SECTOR DISTRIBUTION';
    $('.mk-map-title').textContent=drill?s.name:'行业成交量分布';
    $('.mk-map-count').textContent=drill?s.rows.length+' 支股票':data.industries.length+' 个行业';
    $('.mk-color-note').textContent=drill?'个股当日涨跌幅':'行业内个股等权平均涨跌幅';
    $('.mk-area-note').textContent=drill?'个股成交量':'行业成交量合计';
  }
  function paintMap(){
    const w=map.clientWidth,h=map.clientHeight;if(!w||!h)return;
    const previous=new Map([...map.querySelectorAll('.mk-tile')].map(t=>[t.dataset.do+':'+t.dataset.key,{x:parseFloat(t.style.left),y:parseFloat(t.style.top),w:parseFloat(t.style.width),h:parseFloat(t.style.height)}]));
    for(const a of animations)a.cancel();animations.clear();
    renderWidth=w;renderHeight=h;
    const s=sector(),drill=state.drill&&s,items=drill?s.rows:[...book.byId.values()];
    const layout=treemap(items,w,h),fragment=document.createDocumentFragment();
    for(const {it,x,y,w:tileW,h:tileH} of layout){
      const tile=document.createElement('button');tile.type='button';tile.className='mk-tile';
      const [base,ink]=mapColor(it.changePct),active=drill?state.selectedId===it.id:state.industry===it.id;
      tile.dataset.do=drill?'pickstock':'sector';tile.dataset.key=it.id;tile.dataset.active=String(active);
      tile.setAttribute('aria-pressed',String(active));tile.setAttribute('aria-label',it.name+'，'+pct(it.changePct)+'，成交量 '+number.format(it.volume));
      const gap=Math.min(2,Math.min(tileW,tileH)*.09);
      Object.assign(tile.style,{left:x+gap*.5+'px',top:y+gap*.5+'px',width:Math.max(.1,tileW-gap)+'px',height:Math.max(.1,tileH-gap)+'px'});
      tile.style.setProperty('--mk-tile-color',base);tile.style.setProperty('--mk-tile-ink',ink);
      const code=drill?it.code:it.id,desc=drill?code:code+' / '+it.rows.length+' 支';
      const spacious=tileW>=126&&tileH>=74,regular=tileW>=59&&tileH>=43,shortOnly=tileW>=40&&tileH>=19,mini=tileW>=28&&tileH>=15;
      tile.dataset.size=spacious?'big':regular?'regular':shortOnly?'small':'micro';
      if(spacious||regular){tile.innerHTML=(spacious?'<small>'+escape(desc)+'</small>':'')+'<b>'+escape(it.name)+'</b><strong>'+pct(it.changePct)+'</strong>';}
      else if(shortOnly)tile.innerHTML='<b>'+escape(drill?it.name:code)+'</b>';
      else if(mini)tile.innerHTML='<small>'+escape(drill?it.code:code)+'</small>';
      fragment.append(tile);
    }
    map.replaceChildren(fragment);
    if(!reduced?.matches&&!document.hidden)for(const tile of map.children){
      if(!tile.animate)continue;
      const old=previous.get(tile.dataset.do+':'+tile.dataset.key),x=parseFloat(tile.style.left),y=parseFloat(tile.style.top),tw=parseFloat(tile.style.width),th=parseFloat(tile.style.height);
      if(tw<4||th<4)continue;
      const transform=old?'translate('+(old.x-x)+'px,'+(old.y-y)+'px) scale('+(old.w/tw)+','+(old.h/th)+')':'translateY(12px) scale(.97)';
      const a=tile.animate([{transform,opacity:old?1:0},{transform:'none',opacity:1}],{duration:old?440:320,easing:'cubic-bezier(.2,.75,.2,1)'});
      animations.add(a);a.onfinish=()=>animations.delete(a);
    }
    if(!layout.length){const empty=document.createElement('p');empty.className='mk-map-empty';empty.textContent='本交易日没有可按成交量绘制的记录';map.append(empty);}
    tip.hidden=true;
  }
  function sidebar(){
    const s=sector(),row=selected(),rows=s?.rows||[];
    $('.mk-sector-code').textContent=s?.id||'—';$('.mk-sector-head h2').textContent=s?.name||'选择行业';
    $('.mk-sector-numbers').innerHTML=s?'<span>当日均幅 <b class="mk-'+tone(s.changePct)+'">'+pct(s.changePct)+'</b></span><span>成交占比 <b>'+percentOf(s.volume,book.volume)+'</b></span>':'';
    const list=$('.mk-stocks'),previous=list.scrollTop,previousKey=list.dataset.sector;
    list.innerHTML=rows.map(r=>'<button type="button" data-do="pickstock" data-key="'+escape(r.id)+'" class="mk-stock" aria-pressed="'+(r.id===state.selectedId)+'"><span><b>'+escape(r.name)+'</b><small>'+escape(r.code)+'</small></span><strong>'+short(r.volume)+'</strong><i class="mk-'+tone(r.changePct)+'">'+pct(r.changePct)+'</i></button>').join('')||'<p class="mk-no-record">此行业当日无行情记录</p>';
    list.dataset.sector=state.industry;list.scrollTop=previousKey===state.industry?previous:0;
    $('.mk-detail').hidden=!row;
    if(row){$('.mk-stock-code').textContent=row.code;$('.mk-detail h3').textContent=row.name;$('.mk-stock-price strong').textContent=Number(row.close).toFixed(2);
      const change=$('.mk-stock-price span');change.className='mk-'+tone(row.changePct);change.textContent=pct(row.changePct);redrawChart();}
    $('[data-do=sort]').disabled=!rows.length;$('[data-do=search]').disabled=!rows.length;
    $('[data-do=profile]').disabled=!row;$('[data-do=graph]').disabled=!row;
  }
  function render(){stats();header();sidebar();paintMap();}
  function chooseIndustry(id){
    if(id==='ALL'){state.drill=false;header();paintMap();return;}
    const s=book.byId.get(id);if(!s)return;
    const oldIndustry=state.industry,oldId=state.selectedId;state.industry=id;state.drill=true;state.selectedId=s.rows.some(r=>r.id===oldId)?oldId:(s.rows[0]?.id||null);
    header();sidebar();paintMap();
    if(oldIndustry!==id)onIndustry?.(id);
    if(oldId!==state.selectedId)onStock?.(state.selectedId);
  }
  function chooseStock(id){
    const r=sector()?.rows.find(r=>r.id===id);if(!r||state.selectedId===id)return;
    state.selectedId=id;sidebar();paintMap();onStock?.(id);
  }
  function chooseDate(date){
    if(!data.dates.includes(date)||date===state.date)return;
    update({...payload(),date});onDate?.(date);
  }
  function click(e){
    const b=e.target.closest('button[data-do]');if(!b||b.disabled)return;
    const a=b.dataset.do,key=b.dataset.key,idx=data.dates.indexOf(state.date);
    if(a==='focus'){const focus=el.classList.toggle('mk-focused');b.setAttribute('aria-pressed',String(focus));b.textContent=focus?'退出专注':'专注地图';$('.mk-side').hidden=focus;}
    if(a==='next'||a==='prev')chooseDate(data.dates[idx+(a==='next'?1:-1)]);
    if(a==='home')chooseIndustry('ALL');if(a==='sector')chooseIndustry(key);if(a==='pickstock')chooseStock(key);
    if(e.detail===0&&(a==='sector'||a==='pickstock')){
      const selected=el.classList.contains('mk-focused')?map.querySelector('.mk-tile[data-active="true"],.mk-tile'):el.querySelector('.mk-stocks [aria-pressed="true"]');
      if(selected)selected.focus({preventScroll:true});
    }
    if(a==='sort')onSort?.(payload());if(a==='search')onSearch?.(payload());
    if(a==='profile')onProfile?.(payload());if(a==='graph')onGraph?.({...payload(),entityId:state.selectedId});
    if(a==='range'){state.full=!state.full;redrawChart();}
  }
  function showTooltip(e){
    const tile=e.target.closest('.mk-tile');if(!tile)return;
    if(e.type==='pointermove'&&e.pointerType!=='touch'){const rect=tile.getBoundingClientRect();tile.style.setProperty('--light-x',(e.clientX-rect.left)+'px');tile.style.setProperty('--light-y',(e.clientY-rect.top)+'px');}
    const it=state.drill?sector()?.rows.find(r=>r.id===tile.dataset.key):book.byId.get(tile.dataset.key);
    if(!it)return;
    if(tip.dataset.key!==it.id||tip.hidden){
      tip.innerHTML='<strong>'+escape(it.name)+'</strong><span>'+escape(state.drill?it.code:it.id+' · '+it.rows.length+' 支股票')+'</span><div>成交量 <b>'+number.format(it.volume)+'</b></div><div>'+(state.drill?'当日涨跌':'等权均幅')+' <b class="mk-'+tone(it.changePct)+'">'+pct(it.changePct)+'</b></div>';tip.dataset.key=it.id;
    }
    tip.hidden=false;
    const bounds=map.getBoundingClientRect(),b=tile.getBoundingClientRect(),x=e.type==='focusin'?b.left+b.width*.5:e.clientX,y=e.type==='focusin'?b.top+b.height*.5:e.clientY;
    const maxX=Math.max(0,bounds.width-tip.offsetWidth-5),maxY=Math.max(0,bounds.height-tip.offsetHeight-5);
    tip.style.left=Math.min(maxX,Math.max(5,x-bounds.left+13))+'px';tip.style.top=Math.min(maxY,Math.max(5,y-bounds.top+13))+'px';
  }
  function hideTooltip(){tip.hidden=true;}
  dateTrack.oninput=()=>{const date=data.dates[Number(dateTrack.value)];$('.mk-date-preview').textContent='预览 '+date;dateTrack.setAttribute('aria-valuetext',date+'，尚未切换');};
  dateTrack.onchange=()=>{chooseDate(data.dates[Number(dateTrack.value)]);stats();};
  el.addEventListener('keydown',e=>{if(e.key==='Escape'&&el.classList.contains('mk-focused')){el.classList.remove('mk-focused');$('.mk-side').hidden=false;const b=$('[data-do=focus]');b.textContent='专注地图';b.setAttribute('aria-pressed','false');b.focus();}});
  el.addEventListener('click',click);dateField.onchange=()=>chooseDate(dateField.value);industryField.onchange=()=>chooseIndustry(industryField.value);
  map.addEventListener('pointermove',showTooltip);map.addEventListener('pointerleave',hideTooltip);map.addEventListener('focusin',showTooltip);map.addEventListener('focusout',hideTooltip);
  const resize=new ResizeObserver(()=>{
    cancelAnimationFrame(refresh);refresh=requestAnimationFrame(()=>{
      if(!book)return;if(map.clientWidth!==renderWidth||map.clientHeight!==renderHeight)paintMap();
      if($('.mk-chart').clientWidth!==plotWidth&&selected())redrawChart();
    });
  });
  resize.observe(map);resize.observe($('.mk-chart'));
  function update(next={}){
    const date=data.dates.includes(next.date)?next.date:(state.date||data.defaultDate);
    if(book&&date===state.date&&(!next.industry||next.industry===state.industry)&&(!Object.hasOwn(next,'selectedId')||next.selectedId===state.selectedId))return;
    if(!book||state.date!==date){state.date=date;book=sectorBook(data,date);}
    const requested=book.byId.has(next.industry)?next.industry:state.industry;
    state.industry=book.byId.has(requested)?requested:data.defaultIndustry;
    const s=sector(),candidate=Object.hasOwn(next,'selectedId')?next.selectedId:state.selectedId;
    state.selectedId=s?.rows.some(r=>r.id===candidate)?candidate:(s?.rows[0]?.id||null);
    render();
    const normalizedIndustry=next.industry!==undefined&&next.industry!==state.industry;
    if(normalizedIndustry)onIndustry?.(state.industry);
    if(normalizedIndustry||candidate!==state.selectedId)onStock?.(state.selectedId);
  }
  return {update,destroy(){for(const a of animations)a.cancel();animations.clear();cancelAnimationFrame(refresh);resize.disconnect();el.removeEventListener('click',click);el.remove();}};
}
