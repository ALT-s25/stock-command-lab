import {assessment,cumulativeTail,priceComparison} from './trade-assessment.mjs';
import {drawTree} from './trade-tree-view.mjs';
import {decimal} from './trade-core.mjs';
const $=id=>document.getElementById(id),worker=new Worker(new URL('./trade-worker.mjs',import.meta.url),{type:'module'});
let result=null,step=0,timer=null,loaded=false;
const money=v=>decimal(v,10000n),esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function pause(){document.body.classList.remove('playing');clearInterval(timer);timer=null;$('play').textContent='播放';}
function busy(v){$('run').disabled=v||!loaded;$('file').disabled=v;$('mode').disabled=v;$('tradeId').disabled=v;$('pickTrade').disabled=v||!loaded;}
function load(file){pause();loaded=false;result=null;$('output').hidden=true;$('error').textContent='';$('status').textContent='正在解析交易文件…';busy(true);worker.postMessage({type:'load',file});}
function run(){pause();const id=$('tradeId').value.trim();if(!/^\d+$/.test(id)){$('error').textContent='请输入数字交易 ID。';return;}$('error').textContent='';$('output').hidden=true;busy(true);$('status').textContent='后台计算中，正在生成算法步骤…';worker.postMessage({type:'evaluate',id,mode:$('mode').value});}
let choicePage=0;
function choices(){worker.postMessage({type:'choices',query:$('tradeFilter').value.trim(),page:choicePage});}
$('pickTrade').onclick=()=>{$('tradePicker').hidden=!$('tradePicker').hidden;$('pickTrade').setAttribute('aria-expanded',String(!$('tradePicker').hidden));if(!$('tradePicker').hidden)choices();};
$('tradeFilter').oninput=()=>{choicePage=0;choices();};
$('tradePrev').onclick=()=>{choicePage--;choices();};$('tradeNext').onclick=()=>{choicePage++;choices();};
$('tradeChoices').onchange=()=>{if(!$('tradeChoices').value)return;$('tradeId').value=$('tradeChoices').value;$('tradePicker').hidden=true;$('pickTrade').setAttribute('aria-expanded','false');$('tradeId').focus();};
worker.onmessage=({data})=>{
 if(data.type==='choices'){choicePage=data.page;$('tradeChoices').replaceChildren(...data.items.map(r=>new Option(r.id+' · '+r.stock+' · '+r.date,r.id)));$('tradeChoices').selectedIndex=-1;$('tradePage').textContent=`共 ${data.total} 笔 · 第 ${data.page+1}/${Math.max(1,Math.ceil(data.total/100))} 页`;$('tradePrev').disabled=data.page===0;$('tradeNext').disabled=(data.page+1)*100>=data.total;}

 if(data.type==='loaded'){choicePage=0;$('tradePicker').hidden=true;$('pickTrade').setAttribute('aria-expanded','false');loaded=true;busy(false);$('status').textContent=`${data.name} · 已加载 ${data.count.toLocaleString()} 笔交易` ;if(data.custom||!$('tradeId').value)$('tradeId').value=data.first;run();}
 if(data.type==='error'){$('error').textContent=data.message;$('status').textContent=loaded?'数据已加载，可更换交易 ID 重试。':'请重新选择交易文件。';busy(false);}
 if(data.type==='result'){result=data.result;result.frames=result.animation.frames;step=0;busy(false);$('status').textContent=`已加载 ${result.count.toLocaleString()} 笔 · 同股同日 ${result.dayCount.toLocaleString()} 笔 · 目标是该日第 ${result.index+1} 笔（文件顺序）`;
  const r=result;$('identity').textContent=`${r.target.stock} / ${r.target.date} / 交易 ${r.target.id}`;
  const detail=assessment(r);$('decision').textContent=detail.title;$('decision').dataset.result=r.success===null?'unknown':r.success?'success':'failure';$('explanation').textContent=detail.explanation;
  $('difference').textContent=detail.difference;$('deviation').textContent=detail.percentage;
  $('totalTurnover').textContent=money(r.pair[1]);$('calculationScope').textContent=`${r.target.stock} · ${r.target.date} · 第 1—${r.index+1} 笔`;
  $('targetSize').textContent=`${r.target.volume.toLocaleString()} 股 / ${money(r.target.turnover)}`;
  $('calculationEquation').textContent=`VWAP = ${money(r.pair[1])} ÷ ${r.pair[0].toLocaleString()} = ${decimal(r.pair[1],r.pair[0]*10000n)}`;
  const chart=priceComparison(r);$('priceComparison').innerHTML=chart?`<svg viewBox="0 0 600 150" role="img" aria-label="成交价 ${money(r.target.price)}，VWAP ${decimal(r.pair[1],r.pair[0]*10000n)}，成交价${detail.relation}基准"><line x1="48" x2="552" y1="73" y2="73" stroke="#637b96" stroke-width="2"/><line x1="${chart.averagePosition*6}" x2="${chart.pricePosition*6}" y1="73" y2="73" stroke="#f3cb80" stroke-width="4"/><path d="M${chart.pricePosition*6} 40V73" stroke="#f3cb80"/><circle cx="${chart.pricePosition*6}" cy="73" r="6" fill="#f3cb80"/><text x="${chart.pricePosition*6}" y="27" text-anchor="middle" fill="#f3cb80">成交价 ${money(r.target.price)}</text><path d="M${chart.averagePosition*6} 73V101" stroke="#a6cee9"/><circle cx="${chart.averagePosition*6}" cy="73" r="4" fill="#a6cee9"/><text x="${chart.averagePosition*6}" y="120" text-anchor="middle" fill="#a6cee9">VWAP ${decimal(r.pair[1],r.pair[0]*10000n)}</text><text x="48" y="94" fill="#b8cadd" font-size="11">${chart.low.toFixed(4)}</text><text x="552" y="94" text-anchor="end" fill="#b8cadd" font-size="11">${chart.high.toFixed(4)}</text></svg>`:'<p>累计成交量为零，暂无可比较的 VWAP。</p>';
  const inTree=r.index<r.animation.records.length;$('seeTarget').disabled=!inTree;$('targetHint').textContent=inTree?'浅绿色边框标出目标交易所在叶子或工作块。':'目标不在前 8 笔教学区间内；请在累计记录中查看，不将样例树冒充完整交易区间。';
  $('price').textContent=money(r.target.price);$('vwap').textContent=decimal(r.pair[1],r.pair[0]*10000n);$('volume').textContent=r.pair[0].toLocaleString();
  $('check').textContent=`顺序校验通过。CPU 计算及步骤采集耗时 ${r.elapsed.toFixed(2)} ms，不用于 NPU 性能比较。`;
  $('records').innerHTML=cumulativeTail(r).map(t=>`<tr ${t.id===r.target.id?'class=target-record':''}><td>${esc(t.id)}${t.id===r.target.id?' · 目标':''}</td><td>${t.volume}</td><td>${money(t.price)}</td><td>${money(t.turnover)}</td><td>${t.cumulativeVolume}</td><td>${t.vwap}</td></tr>`).join('');
  $('seek').max=r.frames.length-1;$('output').hidden=false;render();
 }
};
worker.onerror=()=>{pause();busy(false);$('error').textContent='计算线程无法启动，请通过项目启动入口打开页面后重试。';};
function render(){
 if(!result)return;const f=result.frames[step],p=result.frames[step-1];$('phase').textContent=f.title;$('instruction').textContent=f.note;$('counter').textContent=`${step+1} / ${result.frames.length}`;$('seek').value=step;
 $('prev').disabled=step===0;$('next').disabled=step===result.frames.length-1;
 document.querySelectorAll('#code li').forEach((el,i)=>el.classList.toggle('active',i===f.line-1));

 drawTree($('scene'),result.animation,f,{metric:Number($('metric').value),target:result.index});
 $('operations').replaceChildren(...f.ops.map(o=>{const li=document.createElement('li');const m=Number($('metric').value),fmt=v=>m===0?v.toString():money(v),label=id=>id>=result.animation.n?'叶 '+(id-result.animation.n):'节点 '+id;li.textContent=o.kind==='zero'?'根前缀 ← 0':`${label(o.to)}：${fmt(o.a[m])}${o.b?' + '+fmt(o.b[m]):''} = ${fmt(o.value[m])}${o.trade?'（交易 '+o.trade+'）':''}`;return li;}));
 $('sampleScope').textContent=`教学树：同股同日的前 ${result.animation.records.length} 笔真实交易，完整显示全部节点。${result.index<result.animation.records.length?'包含当前目标交易。':'当前目标不在教学区间内；上方评估仍使用全部相关记录。'}`;
 $('windowNote').textContent=f.phase==='read'?'正在读取高亮节点，目标节点尚未写入。':f.ops.length?'本步写入已完成；下一步进入后续计算。':'蓝色 S 为子树和，金色 P 为排他前缀；两者分开保留。';
}
$('seeRecords').onclick=()=>{$('recordDetails').open=true;$('recordDetails').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});};
$('seeTarget').onclick=()=>{pause();step=result.frames.length-1;render();const node=$('scene').querySelector('[data-target=true]');node?.scrollIntoView({block:'center',inline:'center'});};
$('metric').onchange=()=>{pause();render();};
$('run').onclick=run;$('tradeId').onkeydown=e=>{if(e.key==='Enter'&&!$('run').disabled)run();};$('file').onchange=e=>{if(e.target.files[0])load(e.target.files[0]);};$('mode').onchange=run;
$('play').onclick=()=>{if(timer){pause();return;}if(!result)return;if(step===result.frames.length-1)step=0;render();$('play').textContent='暂停';document.body.classList.add('playing');timer=setInterval(()=>{if(step<result.frames.length-1){step++;render();}if(step===result.frames.length-1)pause();},Number($('speed').value));};
$('prev').onclick=()=>{pause();step=Math.max(0,step-1);render();};$('next').onclick=()=>{pause();step=Math.min(result.frames.length-1,step+1);render();};$('reset').onclick=()=>{pause();step=0;render();};$('seek').oninput=e=>{pause();step=Number(e.target.value);render();};$('speed').onchange=()=>{if(timer){pause();$('play').click();}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});window.addEventListener('pagehide',()=>{pause();worker.terminate();});load();

