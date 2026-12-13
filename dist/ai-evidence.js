import {drawResearchGraph} from './ai-graph.js';
export function renderEvidence(host,items,nav){
 host.replaceChildren();
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const triples=items.filter(e=>e.kind==='graph').flatMap(e=>JSON.parse(e.text));
 const names=[...new Set(triples.flatMap(t=>[t.主体,t.客体]))];
 const stats=make('div',null,'ai-evidence-stats');
 for(const [n,label] of [[items.length,'引用资料'],[names.length,'关联实体'],[triples.length,'关系记录']]){const cell=make('div');cell.append(make('strong',String(n)),make('span',label));stats.append(cell);}host.append(stats);
 const tabs=make('div',null,'ai-evidence-tabs'),panel=make('div',null,'ai-evidence-panel');host.append(tabs,panel);
 function show(mode){for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===mode));panel.replaceChildren();
 if(mode==='关联子图'){
 if(!triples.length){panel.append(make('p','当前资料中没有关系记录。选择一只股票后查看其真实关联子图。','ai-empty'));return;}
 drawResearchGraph(panel,triples);
 }else if(mode==='三元组'){
 if(!triples.length)panel.append(make('p','本轮暂无关系记录。','ai-empty'));
 for(const t of triples){const row=make('div',null,'ai-triple');row.append(make('span',t.主体),make('small',t.关系),make('span',t.客体));panel.append(row);}
 }else{for(const e of items){const details=make('details'),summary=make('summary',`[${e.id}] ${e.title}`),pre=make('pre',JSON.stringify(JSON.parse(e.text),null,2));details.append(summary,pre);if(e.stockId){const b=make('button',e.kind==='graph'?'打开知识图谱':'打开个股研究');b.onclick=()=>e.kind==='graph'?nav.onGraph?.({selectedId:e.stockId,entityId:e.stockId}):nav.onProfile?.({selectedId:e.stockId,date:e.date});details.append(b);}panel.append(details);}}
 }
 for(const name of ['资料','关联子图','三元组']){const b=make('button',name);b.type='button';b.onclick=()=>show(name);tabs.append(b);}show(triples.length?'关联子图':'资料');
}
