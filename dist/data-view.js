import {loadData, DEFAULT_DATE} from './data-model.js';
import {loadResearchData, getQuote} from './research-data.js';
import {aggregateBars} from './candle-chart.js';

const definitions={
  stocks:{title:'股票资料',english:'EQUITIES',fields:[
    ['code','证券代码'],['name','股票简称'],['industryName','所属行业'],['exchange','交易所'],['city','城市'],['listedDate','上市日期'],['close','收盘价','price'],['returnPct','涨跌幅','percent']]},
  history:{title:'历史行情',english:'QUOTES',fields:[
    ['date','交易日'],['code','证券代码'],['name','股票简称'],['open','开盘价','price'],['close','收盘价','price'],['high','最高价','price'],['low','最低价','price'],['volume','成交量','num'],['amount','成交额','num'],['turnover','换手率','percent'],['returnPct','涨跌幅','percent'],['change','涨跌额','signed']]},
  entities:{title:'知识实体',english:'ENTITIES',fields:[
    ['id','实体 ID'],['name','实体名称'],['type','实体类型'],['degree','关联三元组','num']]},
  triples:{title:'关系三元组',english:'RELATIONS',fields:[
    ['id','记录 ID'],['sourceName','主体'],['relation','关系'],['targetName','客体'],['targetType','客体类型']]}
};
const tabs=Object.keys(definitions);
const modes={'stocks':'stocks','stock':'stocks','history':'history','quotes':'history','entity':'entities','entities':'entities','triples':'triples','relations':'triples'};
const nfmt=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:6}),collator=new Intl.Collator('zh-CN',{numeric:true});
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,'');
const opt=(key,text)=>'<option value="'+esc(key)+'">'+esc(text)+'</option>';
const comma=n=>nfmt.format(n);
const sign=n=>(n>0?'+':'')+n.toFixed(2);
const icon=(d)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="'+d+'"/></svg>';
const iconKey={stocks:'M4 18h16M5 14l4-4 3 2 6-8M15 4h3v3',history:'M4 18h17M8 6v9m-2-7h4v4H6zm10-5v10m-2-7h4v4h-4z',entities:'M12 3l7 4v9l-7 5-7-5V7zm-7 4 7 5 7-5m-7 5v9',triples:'M7 6h10m-9 1 8 10M7 6a2 2 0 1 0-4 0 2 2 0 1 0 4 0zm14 0a2 2 0 1 0-4 0 2 2 0 1 0 4 0zm-2 12a2 2 0 1 0-4 0 2 2 0 1 0 4 0z'};
const rawHistory=[['date','交易日期'],['open','开盘价'],['close','收盘价'],['high','最高价'],['low','最低价'],['volume','成交量'],['amount','成交额'],['turnover','换手率'],['returnPct','涨跌幅'],['change','涨跌额']];
const empty=(tab,size=25)=>({search:'',industry:'',type:'',relation:'',stock:'',from:'',to:'',sort:tab==='history'?'date':'',desc:tab==='history',page:1,size});
function shown(value,fmt,key){
  if(value==null||value==='')return '<span class="dv-null">—</span>';
  if(fmt==='price')return Number(value).toFixed(2);
  if(fmt==='num')return comma(value);
  if(fmt==='percent'||fmt==='signed'){
    const numeric=Number(value),signed=key==='returnPct'||key==='change';
    return '<span'+(signed?' class="'+(numeric>0?'dv-up':numeric<0?'dv-down':'dv-neutral')+'"':'')+'>'+(signed?sign(numeric):numeric.toFixed(2))+(fmt==='percent'?'%':'')+'</span>';
  }
  return esc(value);
}
function compare(a,b,desc){
  if(a==null||a==='')return b==null||b===''?0:1;
  if(b==null||b==='')return -1;
  const cmp=typeof a==='number'&&typeof b==='number'?a-b:collator.compare(String(a),String(b));
  return desc?-cmp:cmp;
}
function downloadCsv(headers,records,filename){
  const cell=value=>{
    const safe=typeof value==='string'&&/^[\s]*[=+@-]/.test(value)?"'"+value:String(value??'');
    return '"'+safe.replace(/"/g,'""')+'"';
  };
  const lines=[headers.map(cell).join(',')];
  for(const record of records)lines.push(record.map(cell).join(','));
  const blob=new Blob(['\uFEFF',lines.join('\r\n'),'\r\n'],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob),anchor=document.createElement('a');
  anchor.href=url;anchor.download=filename;document.body.append(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function base(){
 return `<div class="dv-view">
 <header class="dv-intro"><div><p class="dv-kicker"><i></i> DATA ARCHIVE</p><h1>数据总览</h1></div><div class="dv-span"><span>行情覆盖区间</span><strong data-output="range"></strong></div></header>
 <div class="dv-tabs" role="group" aria-label="选择数据表"></div>
 <section class="dv-quote-preview" aria-label="所选股票的日 K 线"></section>
 <section class="dv-panel" aria-label="数据记录"><header class="dv-board-head"><div><p class="dv-kicker dv-board-kicker"></p><h2 class="dv-table-title"></h2></div><div class="dv-file-actions"><button type="button" data-act="source">读取数据源码</button><button type="button" data-act="export" class="dv-primary">${icon('M12 3v11m-4-4 4 4 4-4m-11 4v5h14v-5')}导出 CSV</button></div></header>
 <div class="dv-controls"></div><div class="dv-status"><div class="dv-matches" aria-live="polite"></div><div class="dv-filter-note"></div></div>
 <div class="dv-table-scroll" role="region" tabindex="0" aria-label="可横向滚动的数据表"><table class="dv-table"><thead></thead><tbody></tbody></table></div>
 <footer class="dv-footer"><label>每页 <select data-field="size" aria-label="每页记录数"><option>25</option><option>50</option><option>100</option></select> 条</label><div class="dv-page-controls"><button type="button" data-act="first">首页</button><button type="button" data-act="prev">上一页</button><span class="dv-page"></span><button type="button" data-act="next">下一页</button><button type="button" data-act="last">末页</button></div></footer></section>
 <dialog class="dv-dialog" aria-labelledby="dv-detail-title"><div class="dv-dialog-head"><div><p class="dv-kicker dv-dialog-type"></p><h2 id="dv-detail-title"></h2></div><button type="button" data-act="close" aria-label="关闭详情">关闭</button></div><div class="dv-dialog-body"></div></dialog></div>`;
}
export function createDataView(host,{onDate,onStock,onIndustry,onProfile,onGraph,onSource}={}){
  host.insertAdjacentHTML('beforeend',base());const el=host.lastElementChild,$=selector=>el.querySelector(selector);
  const basic=loadData(),filters=Object.fromEntries(tabs.map(t=>[t,empty(t)]));
  let shared={date:basic.defaultDate||DEFAULT_DATE,industry:basic.defaultIndustry||'',selectedId:null},tab='stocks',research=null,stockIndex,entityIndex,stockSources,sourceCache,book,all,visible=[],currentRows=[],prevFocus=null,searchTimer=0,disposed=false,previewId='',previewDate='';
  const dates=basic.dates,table=$('.dv-table'),scroll=$('.dv-table-scroll'),modal=$('.dv-dialog'),ctrl=$('.dv-controls'),nav=$('.dv-tabs');
  function initialize(){
    if(research)return;
    research=loadResearchData();
    stockIndex=new Map(research.stocks.map(s=>[s.id,s]));entityIndex=new Map(research.entities.map(e=>[e.id,e]));
    const degree=new Map(),industriesOf=new Map();
    for(const t of research.triples){
      const industry=stockIndex.get(t.source)?.industryCode;
      for(const id of new Set([t.source,t.target])){
        degree.set(id,(degree.get(id)||0)+1);
        if(industry){if(!industriesOf.has(id))industriesOf.set(id,new Set());industriesOf.get(id).add(industry);}
      }
    }
    stockSources=research.stocks.map(s=>({id:s.id,code:s.code,name:s.name,englishName:s.englishName,company:s.company,industry:s.industryCode,industryName:s.industryName,exchange:s.exchange,city:s.city,listedDate:s.listedDate,stock:s,searchKey:clean([s.code,s.name,s.id,...Object.values(s.profile)].join(' '))}));
    all={
      stocks:[],
      history:null,
      entities:research.entities.map(e=>({...e,degree:degree.get(e.id)||0,industries:industriesOf.get(e.id)||new Set(),searchKey:clean([e.id,e.name,e.type].join(' '))})),
      triples:research.triples.map(t=>({...t,industry:stockIndex.get(t.source)?.industryCode||'',searchKey:clean([t.id,t.source,t.target,t.sourceName,t.targetName,t.relation,t.sourceType,t.targetType].join(' '))}))
    };
    sourceCache={stockCount:research.stocks.length,historyCount:research.stocks.reduce((s,r)=>s+r.history.length,0),dates:research.dates||dates,industryTypes:research.industries.length,entityTypes:[...new Set(research.entities.map(r=>r.type))],relations:[...new Set(research.triples.map(r=>r.relation))]};
    const counts={stocks:sourceCache.stockCount,history:sourceCache.historyCount,entities:all.entities.length,triples:all.triples.length};
    const sub={stocks:sourceCache.industryTypes+' 个行业',history:sourceCache.dates.length+' 个交易日',entities:sourceCache.entityTypes.length+' 种实体类型',triples:sourceCache.relations.length+' 种关系'};
    nav.innerHTML=tabs.map(t=>'<button type="button" data-act="tab" data-tab="'+t+'" aria-pressed="false"><span class="dv-tab-mark">'+icon(iconKey[t])+'</span><span class="dv-tab-top"><strong>'+definitions[t].title+'</strong><small>'+definitions[t].english+'</small></span><b>'+comma(counts[t])+'</b><span class="dv-tab-foot">'+sub[t]+'</span></button>').join('');
    $('[data-output=range]').textContent=dates[0]+' — '+dates.at(-1);
  }
  function refreshSnapshot(){
    if(book===shared.date&&all.stocks.length)return;
    book=shared.date;all.stocks=stockSources.map(s=>{
      const q=getQuote(s.id,shared.date);return {...s,quote:q,close:q?.close??null,returnPct:q?.returnPct??null};
    });
  }
  function historyRows(){
    if(all.history)return;const rows=[];
    for(const s of research.stocks)for(const d of s.history){
      rows.push({...d,id:s.id+'@'+d.date,stockId:s.id,industry:s.industryCode,industryName:s.industryName,code:s.code,name:s.name});
    }
    all.history=rows;
  }
  function stockOptions(){return research.stocks.map(s=>opt(s.id,s.code+' '+s.name)).join('');}
  const field=(name,label,options)=>'<label class="dv-filter"><span>'+label+'</span><select data-field="'+name+'">'+options+'</select></label>';
  function controls(){
    const f=filters[tab],isHistory=tab==='history',isStocks=tab==='stocks';
    const options=basic.industries.map(i=>opt(i.id,i.id+' '+i.name)).join('');
    const choices=[field('industry',tab==='entities'?'关联行业':'行业',opt('','全部行业')+options)];
    if(isStocks)choices.push(field('date','行情快照',[...dates].reverse().map(d=>opt(d,d)).join('')));
    if(isHistory){
      choices.push(field('stock','股票',opt('','全部股票')+stockOptions()));
      choices.push('<label class="dv-filter"><span>起始日期</span><input type="date" data-field="from" min="'+dates[0]+'" max="'+dates.at(-1)+'"></label><label class="dv-filter"><span>结束日期</span><input type="date" data-field="to" min="'+dates[0]+'" max="'+dates.at(-1)+'"></label>');
    }
    if(tab==='entities')choices.push(field('type','实体类型',opt('','全部类型')+sourceCache.entityTypes.map(t=>opt(t,t)).join('')));
    if(tab==='triples')choices.push(field('relation','关系',opt('','全部关系')+sourceCache.relations.map(t=>opt(t,t)).join('')));
    const placeholder={stocks:'代码、股票名或资料关键词',history:'股票、日期或行情数值',entities:'实体名称、类型或 ID',triples:'主体、关系或客体'};
    ctrl.innerHTML='<label class="dv-filter dv-search"><span>关键词</span><div>'+icon('M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 5 5')+'<input type="search" autocomplete="off" data-field="search" placeholder="'+placeholder[tab]+'"></div></label>'+choices.join('')+'<button type="button" data-act="reset" class="dv-reset">重置筛选</button>';
    for(const input of ctrl.querySelectorAll('[data-field]'))input.value=input.dataset.field==='date'?shared.date:f[input.dataset.field]||'';
    $('[data-field=size]').value=String(f.size);
  }
  function header(){
    el.dataset.table=tab;
    for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
    $('.dv-board-kicker').textContent=definitions[tab].english+' / 数据表';
    $('.dv-table-title').textContent=definitions[tab].title;
  }
  function preview(){
    const host=$('.dv-quote-preview');host.hidden=tab!=='stocks'&&tab!=='history';if(host.hidden)return;
    const stock=stockIndex.get(previewId||shared.selectedId)||stockIndex.get(shared.selectedId)||research.stocks[0],date=previewDate||shared.date;
    if(!stock){host.hidden=true;return;}
    const bars=aggregateBars(stock.history.filter(r=>r.date<=date).slice(-36),'day'),latest=bars.at(-1);
    const X=560,Y=104,pad=8,top=8,bottom=70;
    let chart='';
    if(latest){
      const highest=Math.max(...bars.map(b=>b.high)),lowest=Math.min(...bars.map(b=>b.low)),difference=highest-lowest||Math.max(highest*.01,.01);
      const y=v=>top+(highest-v)/difference*(bottom-top),step=(X-2*pad)/bars.length,bw=Math.min(10,Math.max(2,step*.62)),maximum=Math.max(1,...bars.map(b=>b.volume||0));
      const data=bars.map((b,i)=>{
        const x=pad+(i+.5)*step,high=y(b.high),low=y(b.low),open=y(b.open),close=y(b.close),volumeHeight=(b.volume||0)/maximum*16,cls=b.close>b.open?'up':b.close<b.open?'down':'even';
        return '<g class="dv-candle-'+cls+'"><title>'+esc(b.end+' 开 '+b.open+' 高 '+b.high+' 低 '+b.low+' 收 '+b.close+' 成交量 '+b.volume)+'</title><line x1="'+x+'" x2="'+x+'" y1="'+high+'" y2="'+low+'"/><rect x="'+(x-bw/2)+'" y="'+Math.min(open,close)+'" width="'+bw+'" height="'+Math.max(1,Math.abs(open-close))+'"/><rect class="dv-vbar" x="'+(x-bw/2)+'" y="'+(Y-3-volumeHeight)+'" width="'+bw+'" height="'+volumeHeight+'"/></g>';
      }).join('');
      chart='<svg viewBox="0 0 '+X+' '+Y+'" preserveAspectRatio="none" role="img" aria-label="'+esc(stock.name+'，最近 '+bars.length+' 根真实日 K 线')+'"><path class="dv-gridline" d="M0 10H560M0 40H560M0 70H560M0 82H560"/>'+data+'</svg><div class="dv-plot-dates"><span>'+bars[0].start+'</span><span>'+latest.end+'</span></div>';
    }else chart='<span class="dv-no-chart">所选日期及以前没有行情</span>';
    const q=getQuote(stock.id,date);
    host.dataset.stock=stock.id;host.dataset.date=date;
    host.innerHTML='<div class="dv-quote-name"><p class="dv-kicker">日 K 线 / '+bars.length+' 条</p><h2>'+esc(stock.name)+'</h2><span>'+esc(stock.code+' · '+stock.industryCode)+'</span></div><div class="dv-preview-plot">'+chart+'</div><div class="dv-close"><small>快照收盘 · '+esc(date)+'</small><strong>'+(q?Number(q.close).toFixed(2):'—')+'</strong><span class="'+(q&&q.returnPct>0?'dv-up':q&&q.returnPct<0?'dv-down':'dv-neutral')+'">'+(q&&Number.isFinite(q.returnPct)?sign(q.returnPct)+'%':q?'涨跌幅缺失':'当日无报价')+'</span></div><button type="button" data-act="chart-profile">K 线研究</button>';
  }
  function matches(row,f,q){
    if(f.industry&&(tab==='entities'?!row.industries.has(f.industry):row.industry!==f.industry))return false;
    if(tab==='entities'&&f.type&&row.type!==f.type||tab==='triples'&&f.relation&&row.relation!==f.relation)return false;
    if(tab==='history'&&(f.stock&&row.stockId!==f.stock||f.from&&row.date<f.from||f.to&&row.date>f.to))return false;
    if(!q)return true;
    if(!row.searchKey&&tab==='history')row.searchKey=clean([row.stockId,row.code,row.name,row.industry,row.industryName,...rawHistory.map(([k])=>row[k])].join(' '));
    return (row.searchKey||'').includes(q);
  }
  function filter(){
    if(tab==='stocks')refreshSnapshot();if(tab==='history')historyRows();
    const f=filters[tab],q=clean(f.search),invalid=tab==='history'&&f.from&&f.to&&f.from>f.to;
    visible=invalid?[]:all[tab].filter(r=>matches(r,f,q));
    if(f.sort)visible.sort((a,b)=>compare(a[f.sort],b[f.sort],f.desc));
    const count=visible.length,total=all[tab].length;
    $('.dv-matches').innerHTML='匹配 <strong>'+comma(count)+'</strong> / '+comma(total)+' 条记录';
    const note=$('.dv-filter-note');note.textContent=invalid?'起始日期晚于结束日期':(tab==='stocks'?'行情快照 '+shared.date:tab==='history'?'成交量与成交额保留原表单位':tab==='entities'?'关联数按原始三元组统计':'主体、关系、客体依原表对应');
    note.classList.toggle('dv-invalid',Boolean(invalid));
    for(const dateInput of ctrl.querySelectorAll('input[type=date]'))dateInput.setAttribute('aria-invalid',String(Boolean(invalid)));
    $('[data-act=export]').disabled=!count;
    page();
  }
  function head(){
    table.dataset.table=tab;
    const f=filters[tab];
    table.tHead.innerHTML='<tr>'+definitions[tab].fields.map(([key,label])=>'<th scope="col" aria-sort="'+(f.sort===key?(f.desc?'descending':'ascending'):'none')+'"><button type="button" data-act="sort" data-key="'+key+'">'+label+'<span aria-hidden="true">'+(f.sort===key?(f.desc?'↓':'↑'):'↕')+'</span></button></th>').join('')+'<th scope="col">操作</th></tr>';
  }
  function page(){
    head();const f=filters[tab],n=visible.length,last=Math.max(1,Math.ceil(n/f.size));f.page=Math.min(last,Math.max(1,f.page));
    currentRows=visible.slice((f.page-1)*f.size,f.page*f.size);
    const actions=tab==='stocks'||tab==='history'?'K 线研究':'图谱',action=actions==='K 线研究'?'research':'graph';
    table.tBodies[0].innerHTML=currentRows.length?currentRows.map((row,index)=>{
      const active=(tab==='stocks'?row.id:tab==='history'?row.stockId:tab==='entities'?row.id:row.source)===shared.selectedId;
      return '<tr data-row="'+index+'"'+(active?' class="dv-selected"':'')+'>'+definitions[tab].fields.map(([key,,fmt])=>{
        let cls=fmt?'dv-numeric':key==='code'||key==='id'||key==='date'||key==='listedDate'?'dv-mono':'';
        if(key==='targetName'||key==='sourceName'||key==='name'||key==='industryName')cls+=' dv-long';if(key==='relation')cls+=' dv-relation';
        const content=key==='name'&&(tab==='stocks'||tab==='history')?'<button type="button" data-act="preview" title="查看 '+esc(row.name)+' 的 K 线预览">'+esc(row.name)+'</button>':'<span title="'+esc(row[key])+'">'+shown(row[key],fmt,key)+'</span>';
        return '<td class="'+cls+'">'+content+'</td>';
      }).join('')+'<td class="dv-row-actions"><button type="button" data-act="details">字段</button><button type="button" data-act="'+action+'">'+actions+'</button></td></tr>';
    }).join(''):'<tr><td colspan="'+(definitions[tab].fields.length+1)+'" class="dv-empty">没有匹配记录</td></tr>';
    $('.dv-page').textContent=f.page+' / '+last;['first','prev'].forEach(k=>$('[data-act='+k+']').disabled=f.page<=1);['next','last'].forEach(k=>$('[data-act='+k+']').disabled=f.page>=last);
    scroll.scrollTop=0;
  }
  function raw(row){
    if(tab==='stocks')return [['公司资料',Object.entries(row.stock.profile)],['快照行情 · '+shared.date,row.quote?rawHistory.map(([k,label])=>[label,row.quote[k]]):[['状态','该交易日没有行情记录']]]];
    if(tab==='history')return [['股票',[['股票简称',row.name],['证券代码',row.code],['行业编码',row.industry]]],['历史行情',rawHistory.map(([k,label])=>[label,row[k]])]];
    if(tab==='entities')return [['实体',[['实体 ID',row.id],['名称',row.name],['类型',row.type],['关联三元组',row.degree]]]];
    return [['三元组',[['记录 ID',row.id],['主体 ID',row.source],['主体',row.sourceName],['主体类型',row.sourceType],['关系',row.relation],['客体 ID',row.target],['客体',row.targetName],['客体类型',row.targetType]]]];
  }
  function stockFor(row){return stockIndex.get(tab==='stocks'?row.id:tab==='history'?row.stockId:tab==='triples'?row.source:row.id);}
  function openDialog(title,type,groups,row){
    prevFocus=document.activeElement;$('.dv-dialog-type').textContent=type;$('#dv-detail-title').textContent=title;
    $('.dv-dialog-body').innerHTML=groups.map(([name,entries])=>'<section><h3>'+esc(name)+'</h3><dl>'+entries.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v??'—')+'</dd>').join('')+'</dl></section>').join('');
    if(typeof modal.showModal==='function'){try{modal.showModal();}catch{modal.setAttribute('open','');}}else modal.setAttribute('open','');$('[data-act=close]').focus();
  }
  function close(){if(!modal.open&&!modal.hasAttribute('open'))return;if(typeof modal.close==='function')modal.close();else modal.removeAttribute('open');prevFocus?.focus?.({preventScroll:true});}
  function inspect(row){
    const title=tab==='triples'?row.sourceName+' / '+row.relation:tab==='history'?row.name+' / '+row.date:row.name;
    openDialog(title,definitions[tab].title,raw(row),row);
  }
  function exportRows(){
    const cols=definitions[tab].fields;let headers,records;
    if(tab==='stocks'){
      const fields=[...new Set(research.stocks.flatMap(s=>Object.keys(s.profile)))];
      headers=['证券代码',...fields,'快照交易日',...rawHistory.slice(1).map(([,s])=>s)];
      records=visible.map(r=>[r.code,...fields.map(k=>r.stock.profile[k]),shared.date,...rawHistory.slice(1).map(([k])=>r.quote?.[k])]);
    }else if(tab==='history'){
      headers=['证券代码','股票简称','行业编码','行业名称',...rawHistory.map(([,s])=>s)];
      records=visible.map(r=>[r.code,r.name,r.industry,r.industryName,...rawHistory.map(([k])=>r[k])]);
    }else if(tab==='entities'){
      headers=cols.map(([,s])=>s);records=visible.map(r=>cols.map(([k])=>r[k]));
    }else{
      const fields=[['id','记录 ID'],['source','主体 ID'],['sourceName','主体'],['sourceType','主体类型'],['relation','关系'],['target','客体 ID'],['targetName','客体'],['targetType','客体类型']];
      headers=fields.map(([,s])=>s);records=visible.map(r=>fields.map(([k])=>r[k]));
    }
    downloadCsv(headers,records,definitions[tab].title+'_'+(tab==='stocks'?shared.date+'_':'')+visible.length+'条.csv');
  }
  function notifyStock(s,date){
    if(!s)return {};shared={date,industry:s.industryCode,selectedId:s.id};onIndustry?.(shared.industry);onStock?.(s.id);onDate?.(date);return {...shared};
  }
  function navigateRecord(row,act){
    const s=stockFor(row),date=tab==='history'?row.date:shared.date;
    if(act==='research'){if(s)onProfile?.(notifyStock(s,date));return;}
    const entityId=tab==='triples'?row.target:row.id,context=s?notifyStock(s,date):{...shared};
    onGraph?.({...context,entityId,query:entityIndex.get(entityId)?.name||'',...(tab==='triples'?{sourceId:row.source,targetId:row.target,relationId:row.id}: {})});
  }
  function chooseTab(next){
    if(!modes[next])return;tab=modes[next];clearTimeout(searchTimer);header();controls();filter();preview();
  }
  function click(e){
    const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;const act=b.dataset.act,f=filters[tab],r=currentRows[Number(b.closest('tr[data-row]')?.dataset.row)];
    if(act==='tab'){chooseTab(b.dataset.tab);return;} if(act==='close'){close();return;}
    if(act==='preview'&&r){
      const s=stockFor(r);previewId=s.id;previewDate=tab==='history'?r.date:shared.date;
      const selected=notifyStock(s,previewDate);preview();if(host.closest('.rw-shell'))onProfile?.(selected);
      for(const tr of table.tBodies[0].querySelectorAll('tr[data-row]')){const rec=currentRows[Number(tr.dataset.row)];tr.classList.toggle('dv-selected',(rec.stockId||rec.id)===s.id);}
      return;
    }
    if(act==='chart-profile'){
      const chart=$('.dv-quote-preview'),s=stockIndex.get(chart.dataset.stock);if(s)onProfile?.(notifyStock(s,chart.dataset.date));return;
    }
    if(act==='details'&&r){inspect(r);return;}if((act==='research'||act==='graph')&&r){navigateRecord(r,act);return;}
    if(act==='sort'){f.desc=f.sort===b.dataset.key?!f.desc:['volume','amount','close','returnPct','turnover','degree','date'].includes(b.dataset.key);f.sort=b.dataset.key;f.page=1;filter();if(e.detail===0)table.tHead.querySelector('[data-key="'+f.sort+'"]')?.focus({preventScroll:true});return;}
    if(act==='reset'){Object.assign(f,empty(tab,f.size));controls();filter();return;}
    if(act==='export'){clearTimeout(searchTimer);filter();if(visible.length)exportRows();return;}
    if(act==='source'){
      if(onSource){onSource({id:'read'});return;}
      openDialog('数据来源','数据总览',[['课设数据',[['资料','用户提供的公司资料、交易行情、知识实体和关系三元组。'],['行情日期',dates[0]+' 至 '+dates.at(-1)],['缺失行情','所选日期没有记录的股票保留在资料表，行情字段显示为空。']]]],null);return;
    }
    if(['first','prev','next','last'].includes(act)){f.page=act==='first'?1:act==='last'?Math.ceil(visible.length/f.size):f.page+(act==='next'?1:-1);page();}
  }
  function change(e){
    const k=e.target.dataset.field;if(!k||k==='search')return;const f=filters[tab],v=e.target.value;
    if(k==='date'){shared.date=v;previewDate='';onDate?.(v);}else if(k==='size'){f.size=Number(v);}else{f[k]=v;}
    if(k==='stock'&&v){previewId=v;previewDate=f.to||shared.date;}
    if(k==='to'&&f.stock)previewDate=v||shared.date;
    if(k==='date'||k==='stock'||k==='to')preview();
    f.page=1;filter();
  }
  function input(e){if(e.target.dataset.field!=='search')return;const f=filters[tab];f.search=e.target.value;f.page=1;$('[data-act=export]').disabled=false;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(!disposed)filter();},90);}
  function escapeDialog(e){if(e.key==='Escape'&&modal.hasAttribute('open')){e.preventDefault();close();}}
  el.addEventListener('click',click);el.addEventListener('input',input);el.addEventListener('change',change);el.addEventListener('keydown',escapeDialog);
  modal.addEventListener('click',e=>{if(e.target===modal)close();});
  function update(ctx={}){
    initialize();if(dates.includes(ctx.date))shared.date=ctx.date;if(ctx.industry)shared.industry=ctx.industry;if(Object.hasOwn(ctx,'selectedId'))shared.selectedId=ctx.selectedId;
    const tableId=modes[ctx.dataTab||ctx.tab];if(tableId)tab=tableId;
    if(ctx.filterStock&&stockIndex.has(ctx.filterStock)){
      tab='history';Object.assign(filters.history,empty('history',filters.history.size),{stock:ctx.filterStock});
    }
    if(ctx.filterDate&&dates.includes(ctx.filterDate)){
      tab='history';Object.assign(filters.history,empty('history',filters.history.size),{from:ctx.filterDate,to:ctx.filterDate,industry:ctx.filterIndustry||''});
    }
    if(!previewId||Object.hasOwn(ctx,'selectedId'))previewId=ctx.selectedId||'';
    previewDate='';clearTimeout(searchTimer);header();controls();filter();preview();
  }
  function select(ctx){
    const previousDate=shared.date,top=scroll.scrollTop,left=scroll.scrollLeft;
    Object.assign(shared,{selectedId:ctx.selectedId,date:ctx.date||shared.date});
    if(previousDate!==shared.date){controls();filter();}
    else for(const tr of table.tBodies[0].querySelectorAll('tr[data-row]')){const row=currentRows[Number(tr.dataset.row)];tr.classList.toggle('dv-selected',(row.stockId||row.id)===shared.selectedId);}
    scroll.scrollTop=top;scroll.scrollLeft=left;
  }
  function step(direction){
    if(tab!=='stocks'&&tab!=='history')return;
    const seen=new Set();const candidates=visible.filter(r=>{const id=r.stockId||r.id;if(seen.has(id))return false;seen.add(id);return true;});
    if(!candidates.length)return;
    const index=candidates.findIndex(r=>(r.stockId||r.id)===shared.selectedId);
    const row=candidates[index<0?(direction>0?0:candidates.length-1):(index+direction+candidates.length)%candidates.length];
    const rowIndex=visible.indexOf(row);filters[tab].page=Math.floor(rowIndex/filters[tab].size)+1;page();
    navigateRecord(row,'research');
  }
  return {update,select,step,canStep(){return (tab==='stocks'||tab==='history')&&visible.length>0;},destroy(){disposed=true;clearTimeout(searchTimer);if(modal.open)close();el.remove();research=null;all=null;visible=[];currentRows=[];}};
}


