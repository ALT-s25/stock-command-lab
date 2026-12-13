const numeric = v => v != null && v !== '' && Number.isFinite(Number(v));
const price = v => numeric(v) ? Number(v).toFixed(2) : '—';
const integer = v => numeric(v) ? Number(v).toLocaleString('zh-CN',{maximumFractionDigits:0}) : '—';
const maxMin = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const svgN = n => n.toFixed(2);
const maColors = {5:'#e9ca82',10:'#92d3d7',20:'#baa3df'};
const periodLabels = {day:'日K',week:'周K',month:'月K'};
const asDate = date => new Date(date + 'T00:00:00Z');
function periodKey(date,period) {
  if(period==='month')return date.slice(0,7);
  if(period==='week'){
    const monday=asDate(date);
    monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    return monday.toISOString().slice(0,10);
  }
  return date;
}

export function aggregateBars(history,period='day'){
  const bars=[];let current=null;
  for(const row of history||[]){
    if(!/^\d{4}-\d\d-\d\d$/.test(row.date)||![row.open,row.high,row.low,row.close].every(numeric))continue;
    const key=periodKey(row.date,period);
    if(!current||key!==current.key){
      current={key,start:row.date,end:row.date,open:+row.open,high:+row.high,low:+row.low,close:+row.close,volume:numeric(row.volume)?+row.volume:null,days:1};
      bars.push(current);
    }else{
      current.high=Math.max(current.high,+row.high);current.low=Math.min(current.low,+row.low);
      current.end=row.date;current.close=+row.close;current.days++;
      current.volume=current.volume!=null&&numeric(row.volume)?current.volume+(+row.volume):null;
    }
  }
  return bars;
}
export function movingAverage(bars,n){
  let total=0;
  return bars.map((bar,i)=>{
    total+=bar.close;if(i>=n)total-=bars[i-n].close;
    return i>=n-1?total/n:null;
  });
}
function field(label,value){return '<span><small>'+label+'</small><b>'+value+'</b></span>';}

export function createCandleChart(host){
  const root=document.createElement('section');root.className='cp-chart';
  root.innerHTML='<header class="cp-header"><h2>价格与成交量</h2><div class="cp-period" role="group" aria-label="K 线周期"></div></header><div class="cp-toolbar"><div class="cp-mas" role="group" aria-label="移动均线"></div><div class="cp-presets" role="group" aria-label="显示根数"></div></div>'+
    '<div class="cp-plot" role="group" tabindex="0" aria-label="K 线图。左右方向键浏览行情，Home 或 End 跳至首末记录。"></div>'+
    '<div class="cp-readout" aria-label="光标行情"><div class="cp-focus-date"></div><div class="cp-fields"></div></div>'+
    '<div class="cp-range"><div class="cp-window-label"></div><div class="cp-slider"><button type="button" data-zoom="out" aria-label="缩小图表">−</button><input type="range" step="1" min="0" aria-label="平移行情时间窗口"><button type="button" data-zoom="in" aria-label="放大图表">＋</button></div></div>';
  host.append(root);
  const $=s=>root.querySelector(s),plot=$('.cp-plot'),slider=$('.cp-slider input');
  $('.cp-period').innerHTML=Object.entries(periodLabels).map(([p,label])=>'<button type="button" data-period="'+p+'">'+label+'</button>').join('');
  $('.cp-mas').innerHTML=[5,10,20].map(n=>'<button type="button" data-ma="'+n+'" style="--ma:'+maColors[n]+'"><i></i>MA'+n+'</button>').join('');
  $('.cp-presets').innerHTML=[[30,'30 根'],[90,'90 根'],[0,'全部']].map(([n,t])=>'<button type="button" data-preset="'+n+'">'+t+'</button>').join('');
  let source=[],period='day',bars=[],ma={},visible=0,end=0,cursor=0,preset=90,context='';
  let geometry=null,lastWidth=0,cutoff='',nextTradingDate=null;
  const enabled=new Set([5,10,20]);
  const first=()=>Math.max(0,end-visible);
  function rebuild(){
    bars=aggregateBars(source,period);
    ma={5:movingAverage(bars,5),10:movingAverage(bars,10),20:movingAverage(bars,20)};
    visible=Math.min(bars.length,preset<0?(visible||90):(preset||bars.length));end=bars.length;cursor=Math.max(0,end-1);
  }
  function buttons(){
    root.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===period)));
    root.querySelectorAll('[data-ma]').forEach(b=>b.setAttribute('aria-pressed',String(enabled.has(+b.dataset.ma))));
    root.querySelectorAll('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',String(preset===+b.dataset.preset)));
    slider.max=Math.max(0,bars.length-visible);slider.value=first();slider.disabled=bars.length<=visible;
    $('[data-zoom=in]').disabled=visible<=Math.min(5,bars.length);
    $('[data-zoom=out]').disabled=visible>=bars.length;
    const window=bars.slice(first(),end);
    $('.cp-window-label').textContent=window.length?window[0].start+' — '+window.at(-1).end+' · '+window.length+' 根':'无可显示区间';
    slider.setAttribute('aria-valuetext',$('.cp-window-label').textContent);
  }
  function focus(){
    const bar=bars[cursor],line=plot.querySelector('.cp-crosshair');
    if(!bar||!geometry||!line){$('.cp-focus-date').textContent='暂无光标行情';$('.cp-fields').textContent='';return;}
    const {x,y,L,R,T,V}=geometry,px=x(cursor),py=y(bar.close);
    line.innerHTML='<path d="M'+svgN(px)+' '+T+'V'+V+' M'+L+' '+svgN(py)+'H'+R+'" fill="none" stroke="#cfe493" stroke-width=".9" stroke-dasharray="4 4"/><circle r="3.3" cx="'+svgN(px)+'" cy="'+svgN(py)+'" fill="#d7e995" stroke="#19251a"/>';
    let periodNote='';
    if(period!=='day'){
      const current=cursor===bars.length-1&&cutoff&&periodKey(cutoff,period)===bar.key;
      const partial=current&&nextTradingDate&&periodKey(nextTradingDate,period)===bar.key;
      periodNote=' · '+bar.days+' 个交易日'+(partial?' · 周期未结束':current&&!nextTradingDate?' · 仅统计至 '+bar.end:'');
    }
    $('.cp-focus-date').textContent=(bar.start===bar.end?bar.start:bar.start+' — '+bar.end)+' · '+periodLabels[period]+periodNote;
    $('.cp-fields').innerHTML=field('开',price(bar.open))+field('高',price(bar.high))+field('低',price(bar.low))+field('收',price(bar.close))+field('成交量',integer(bar.volume));
    plot.setAttribute('aria-label','K 线图，'+bar.end+' 收盘 '+price(bar.close)+'。左右键切换记录。');
  }
  function draw(){
    buttons();
    if(!bars.length){
      geometry=null;plot.innerHTML='<div class="cp-empty">所选日期及以前没有有效 K 线记录</div>';focus();return;
    }
    cursor=maxMin(cursor,first(),end-1);
    const sample=bars.slice(first(),end),W=Math.max(250,Math.round(plot.clientWidth||host.clientWidth||700)),H=W<480?320:378;
    const L=W<480?49:64,R=W-12,T=15,B=Math.round(H*.68),U=B+29,V=H-29;
    let lo=Math.min(...sample.map(b=>b.low)),hi=Math.max(...sample.map(b=>b.high));
    for(const n of enabled){for(const average of ma[n].slice(first(),end)){if(average!=null){lo=Math.min(lo,average);hi=Math.max(hi,average);}}}
    const pad=(hi-lo)*.075||Math.max(Math.abs(hi)*.014,.02);hi+=pad;lo-=pad;
    const space=(R-L)/visible,body=Math.max(.45,Math.min(13,space*.65)),x=i=>L+(i-first()+.5)*space,y=v=>T+(hi-v)/(hi-lo)*(B-T);
    const vols=sample.flatMap(b=>b.volume==null?[]:[b.volume]),vmax=Math.max(0,...vols);
    geometry={W,L,R,T,V,x,y,space};
    let svg='';
    for(let i=0;i<5;i++){
      const v=hi-(hi-lo)*i/4,py=svgN(y(v));
      svg+='<path class="cp-grid" d="M'+L+' '+py+'H'+R+'"/><text x="'+(L-7)+'" y="'+py+'" dominant-baseline="middle" text-anchor="end">'+price(v)+'</text>';
    }
    svg+='<text x="'+(L-7)+'" y="'+(V-3)+'" text-anchor="end">量</text><path class="cp-grid" d="M'+L+' '+V+'H'+R+'"/>';
    sample.forEach((bar,j)=>{
      const px=x(first()+j),color=bar.close>bar.open?'#ed9681':bar.close<bar.open?'#72baa1':'#d2d3bf';
      const tip=bar.end+' 开 '+price(bar.open)+' 高 '+price(bar.high)+' 低 '+price(bar.low)+' 收 '+price(bar.close);
      svg+='<g class="cp-candle" data-index="'+(first()+j)+'"><title>'+tip+'</title><path d="M'+svgN(px)+' '+svgN(y(bar.high))+'V'+svgN(y(bar.low))+'" stroke="'+color+'" stroke-width="1"/><rect x="'+svgN(px-body/2)+'" y="'+svgN(Math.min(y(bar.open),y(bar.close)))+'" width="'+svgN(body)+'" height="'+svgN(Math.max(1,Math.abs(y(bar.open)-y(bar.close))))+'" fill="'+color+'"/></g>';
      if(vmax>0&&bar.volume>0){const h=(V-U)*bar.volume/vmax;svg+='<rect class="cp-vol" x="'+svgN(px-body/2)+'" y="'+svgN(V-h)+'" width="'+svgN(body)+'" height="'+svgN(h)+'" fill="'+color+'" opacity=".62"/>';}
    });
    for(const n of enabled){
      let path='';
      for(let i=first();i<end;i++)if(ma[n][i]!=null)path+=(path?' L':'M')+svgN(x(i))+' '+svgN(y(ma[n][i]));
      if(path)svg+='<path data-average="'+n+'" d="'+path+'" fill="none" stroke="'+maColors[n]+'" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    const steps=Math.min(visible,W<480?3:5);
    for(let i=0;i<steps;i++){
      const idx=steps===1?first():first()+Math.round(i*(visible-1)/(steps-1));
      const anchor=steps===1?'middle':i===0?'start':i===steps-1?'end':'middle';
      const tick=period==='month'?bars[idx].end.slice(0,7):bars[idx].end.slice(5);
      svg+='<text x="'+svgN(x(idx))+'" y="'+(H-6)+'" text-anchor="'+anchor+'">'+tick+'</text>';
    }
    plot.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+periodLabels[period]+'与成交量"><title>'+periodLabels[period]+'与成交量</title>'+svg+'<g class="cp-crosshair" aria-hidden="true"></g></svg>';
    focus();
  }
  function moveCursor(to){
    if(!bars.length)return;
    cursor=maxMin(to,0,bars.length-1);
    if(cursor<first()){end=cursor+visible;draw();}
    else if(cursor>=end){end=cursor+1;draw();}
    else focus();
  }
  function zoom(count,newPreset){
    if(!bars.length)return;
    preset=newPreset;
    visible=maxMin(count,1,bars.length);end=maxMin(end,visible,bars.length);
    cursor=maxMin(cursor,first(),end-1);draw();
  }
  function click(e){
    const btn=e.target.closest('button');if(!btn||btn.disabled)return;
    if(btn.dataset.period){period=btn.dataset.period;rebuild();draw();}
    if(btn.dataset.ma){const n=+btn.dataset.ma;enabled.has(n)?enabled.delete(n):enabled.add(n);draw();}
    if(btn.dataset.preset!=null){const n=+btn.dataset.preset;end=bars.length;cursor=Math.max(0,end-1);zoom(n||bars.length,n);}
    if(btn.dataset.zoom){const factor=btn.dataset.zoom==='in'?.68:1.48;zoom(Math.max(Math.min(bars.length,5),Math.round(visible*factor)),-1);}
  }
  function pointer(e){
    if(!geometry||!visible)return;
    const bounds=plot.querySelector('svg')?.getBoundingClientRect();if(!bounds?.width)return;
    const px=(e.clientX-bounds.left)*geometry.W/bounds.width;
    const next=first()+maxMin(Math.floor((px-geometry.L)/geometry.space),0,visible-1);
    if(next!==cursor){cursor=next;focus();}
  }
  function key(e){
    const shift={ArrowLeft:-1,ArrowRight:1,PageUp:-visible,PageDown:visible}[e.key];
    if(shift==null&&e.key!=='Home'&&e.key!=='End')return;
    e.preventDefault();e.stopPropagation();moveCursor(e.key==='Home'?0:e.key==='End'?bars.length-1:cursor+shift);
  }
  function pan(){end=Number(slider.value)+visible;cursor=maxMin(cursor,first(),end-1);draw();}
  root.addEventListener('click',click);plot.addEventListener('pointermove',pointer);plot.addEventListener('pointerdown',pointer);plot.addEventListener('keydown',key);slider.addEventListener('input',pan);
  const observer=new ResizeObserver(()=>{const w=plot.clientWidth;if(w>0&&w!==lastWidth){lastWidth=w;draw();}});observer.observe(plot);
  return {update(history,{key='',date='',nextTradingDate:nextDate=null}={}){
    const signature=String(key)+'|'+date;
    if(signature===context&&history===source)return;
    context=signature;cutoff=date;nextTradingDate=nextDate;source=history||[];if(preset<0)preset=90;rebuild();draw();
  },destroy(){observer.disconnect();root.remove();}};
}
