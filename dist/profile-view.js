import { loadData,DEFAULT_DATE } from './data-model.js';
import { getProfile,getHistory,getQuote } from './research-data.js';
import { createCandleChart } from './candle-chart.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const valid=n=>n!=null&&n!==''&&Number.isFinite(Number(n));
const price=n=>valid(n)?Number(n).toFixed(2):'—';
const num=n=>valid(n)?Number(n).toLocaleString('zh-CN',{maximumFractionDigits:2}):'—';
const delta=(n,unit='')=>valid(n)?(n>0?'+':'')+price(n)+unit:'—';
const present=v=>v!=null&&String(v).trim()!==''&&v!=='--';
function contact(value,type){
  if(!present(value))return '—';
  const text=String(value).trim();
  if(type==='mail'&&/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(text)){
    return '<a href="mailto:'+esc(encodeURIComponent(text).replace('%40','@'))+'">'+esc(text)+'</a>';
  }
  if(type==='web'&&!/[\s\\]/.test(text)&&/^(https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#].*)?$/i.test(text)){
    try{
      const url=new URL(/^https?:\/\//i.test(text)?text:'https://'+text);
      if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password){
        return '<a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer">'+esc(text)+'</a>';
      }
    }catch{/* Display malformed source values as text. */}
  }
  return esc(text);
}
function pair(name,value,type=''){return '<div><dt>'+esc(name)+'</dt><dd>'+contact(value,type)+'</dd></div>';}

export function createProfileView(host,{onDate,onStock,onSort,onSearch,onGraph,onData,onSource}={}){
  const data=loadData(),stocks=data.stocks,byId=new Map(stocks.map(s=>[s.id,s]));
  const root=document.createElement('div');root.className='pf-view';
  root.innerHTML='<header class="pf-head"><div><span class="pf-kicker">EQUITY RESEARCH</span><h1>个股研究</h1></div><div class="pf-selector"><label>研究股票<select class="pf-stock" aria-label="研究股票"></select></label><label>行情日期<select class="pf-date" aria-label="个股行情日期"></select></label></div></header>'+
    '<div class="pf-top"><section class="pf-identity"><div class="pf-idline"><b></b><span></span></div><h2></h2><p></p><div class="pf-tags"></div></section><section class="pf-quote"><div class="pf-quote-date"></div><div class="pf-price"><strong></strong><span></span></div><p></p></section></div>'+
    '<div class="pf-main"><div class="pf-chart-host"></div><aside class="pf-panel pf-data"><div class="pf-panel-title"><h2>当日行情</h2><span class="pf-status"></span></div><dl class="pf-quote-fields"></dl><div class="pf-last"></div><div class="pf-tools"><button type="button" data-go="sort">同行业排序</button><button type="button" data-go="search">查找此股</button><button type="button" data-go="graph">知识图谱</button><button type="button" data-go="source">查看读取源码</button></div></aside></div>'+
    '<section class="pf-panel pf-dossier"><div class="pf-panel-title"><h2>公司档案</h2><span class="pf-ind"></span></div><dl class="pf-company-fields"></dl><div class="pf-text-fields"></div></section>';
  host.append(root);
  const $=s=>root.querySelector(s),select=$('.pf-stock'),dates=$('.pf-date');
  if(onData){const raw=document.createElement('button');raw.type='button';raw.dataset.go='data';raw.textContent='原始行情';$('.pf-tools').append(raw);}
  select.replaceChildren(...stocks.map(s=>new Option(s.code+' · '+s.name,s.id)));
  dates.replaceChildren(...[...data.dates].reverse().map(d=>new Option(d,d)));
  const chart=createCandleChart($('.pf-chart-host'));
  let id=null,date=DEFAULT_DATE,industry='',cachedSignature='';
  function context(){return {selectedId:id,industry:byId.get(id)?.industry||industry,date};}
  function draw(){
    if(!id||!byId.has(id))return;
    const signature=id+'|'+date;if(cachedSignature===signature)return;cachedSignature=signature;
    select.value=id;dates.value=date;
    const company=getProfile(id),history=getHistory(id,date),quote=getQuote(id,date),raw=company?.profile||{},start=history[0],last=history.at(-1);
    const display=company||byId.get(id),cutoff=last?.date||null;
    $('.pf-idline b').textContent=display.code;$('.pf-idline span').textContent=display.exchange||'';
    $('.pf-identity h2').textContent=display.name;$('.pf-identity p').textContent=display.company||display.englishName||'';
    $('.pf-tags').innerHTML=[display.industryCode||display.industry,display.industryName,display.city].filter(present).map(x=>'<span>'+esc(x)+'</span>').join('');
    $('.pf-quote-date').textContent=date+' / 收盘';
    $('.pf-price strong').textContent=price(quote?.close);
    const change=$('.pf-price span');change.className=valid(quote?.returnPct)?quote.returnPct>0?'pf-up':quote.returnPct<0?'pf-down':'':'';
    change.textContent=quote?delta(quote.change)+' / '+delta(quote.returnPct,'%'):'当日无行情';
    $('.pf-quote p').textContent=cutoff?'截至 '+date+' 已收录 '+history.length+' 个交易日':'截至 '+date+' 未收录该股票的成交记录';
    $('.pf-status').textContent=quote?'有记录':'无记录';
    $('.pf-quote-fields').innerHTML=pair('开盘价',price(quote?.open))+pair('最高价',price(quote?.high))+pair('最低价',price(quote?.low))+pair('收盘价',price(quote?.close))+pair('成交量',num(quote?.volume))+pair('成交额',num(quote?.amount))+pair('换手率',valid(quote?.turnover)?price(quote.turnover)+'%':'—')+pair('涨跌幅',delta(quote?.returnPct,'%'));
    $('.pf-last').textContent=!quote&&cutoff?'最近一条记录为 '+cutoff+'，收盘 '+price(last.close)+'。':cutoff?'行情区间 '+start.date+' — '+cutoff:'此日期之前没有历史行情。';
    $('.pf-tools [data-go=sort]').disabled=!quote;
    $('.pf-ind').textContent=display.code;
    const fields=[
      ['机构名称',display.company],['英文名称',display.englishName],['股票代码',display.code],['交易所',display.exchange],
      ['上市日期',display.listedDate],['行业编码',display.industryCode||display.industry],
      ['行业大类',display.industryMajor],['行业二级类',display.industryName],['省份',display.province],['城市',display.city],
      ['法定代表人',raw.法人],['联系电话',raw.电话],['官方网站',raw.网址,'web'],['电子邮箱',raw.邮箱,'mail'],['注册地址',raw.地址]
    ];
    $('.pf-company-fields').innerHTML=fields.map(([k,v,type])=>pair(k,v,type)).join('');
    const long=['主营业务','经营范围'];
    $('.pf-text-fields').innerHTML=long.map(name=>'<div><h3>'+name+'</h3><p>'+esc(present(raw[name])?raw[name]:'未收录')+'</p></div>').join('');
    chart.update(history,{key:id,date,nextTradingDate:display.history?.find(r=>r.date>date)?.date||null});
  }
  function update(next={}){
    if(data.dates.includes(next.date))date=next.date;
    if(next.industry)industry=next.industry;
    if(next.selectedId&&byId.has(next.selectedId))id=next.selectedId;
    else if(!id||(next.industry&&byId.get(id)?.industry!==next.industry)){
      id=(stocks.find(s=>s.industry===industry)||stocks[0])?.id;
      if(id)onStock?.(id);
    }
    draw();
  }
  function stockChanged(){id=select.value;industry=byId.get(id)?.industry;draw();onStock?.(id);}
  function dateChanged(){date=dates.value;draw();onDate?.(date);}
  function click(e){const b=e.target.closest('[data-go]');if(!b||b.disabled)return;if(b.dataset.go==='source'){onSource?.({id:'read'});return;}({sort:onSort,search:onSearch,graph:onGraph,data:onData}[b.dataset.go])?.(context());}
  select.addEventListener('change',stockChanged);dates.addEventListener('change',dateChanged);root.addEventListener('click',click);
  return {update,pause(){},destroy(){chart.destroy();root.remove();}};
}
