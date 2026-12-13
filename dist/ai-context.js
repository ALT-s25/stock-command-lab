import {queryCourseGraph} from './course-graph.js';
import {loadResearchData,getQuote,getHistory} from './research-data.js';
export function collectEvidence(question,context={}){
 const d=loadResearchData(),date=context.date||d.metadata.latestDate;
 const retrieved=queryCourseGraph(question);
 const matched=d.stocks.filter(s=>question.includes(s.name)||question.includes(s.code));
 const chosen=matched.length?matched.slice(0,3):!retrieved.records.length&&(!question||/这|当前|所选|上述/.test(question))?d.stocks.filter(s=>s.id===context.selectedId):[];
 const evidence=[{id:'S1',title:'数据范围',kind:'scope',text:JSON.stringify({来源:d.metadata.source,起止:[d.metadata.earliestDate,d.metadata.latestDate],股票数:d.stocks.length,研究日期:date,说明:'历史课设数据，非实时行情；成交量单位未提供'})}];
 function add(title,kind,text,stockId){evidence.push({id:'S'+(evidence.length+1),title,kind,text:JSON.stringify(text),stockId,date});}
 for(const s of chosen){
 add(s.name+' · 公司资料','profile',{代码:s.code,名称:s.name,公司:s.company,行业:s.industryName,城市:s.city,主营业务:s.profile?.['主营业务']},s.id);
 add(s.name+' · '+date,'quote',getQuote(s.id,date)||{说明:'该日无行情记录'},s.id);
 add(s.name+' · 最近20个交易日','history',getHistory(s.id,date).slice(-20),s.id);
 add(s.name+' · 图谱直接关系','graph',d.triples.filter(t=>t.source===s.id||t.target===s.id).slice(0,20).map(t=>({id:t.id,主体:t.sourceName,关系:t.relation,客体:t.targetName})),s.id);
 }
 if(!chosen.length){const industry=d.industries.find(x=>question.includes(x.name)||question.includes(x.id));if(industry){const stocks=d.stocks.filter(s=>s.industryCode===industry.id);add(industry.name+' · 当日样本','industry',{说明:'该行业全部样本，不代表全市场',股票:stocks.map(s=>({代码:s.code,名称:s.name,行情:getQuote(s.id,date)}))});}}
 let graph=retrieved;
 if(!graph.records.length&&context.priorQuestion&&/这|上述|它|他们|继续|依据/.test(question))graph=queryCourseGraph(context.priorQuestion);
 add('图谱检索结果','graph-result',{匹配实体:graph.entities,匹配股票数:graph.records.length,说明:graph.records.length?'依据现有双向图谱，不代表全市场；最多提供前 20 只的完整属性。':'图谱未匹配。请明确说明当前图谱未收录，再按问题提供一般知识或追问。',records:graph.records.slice(0,20)});
 return evidence;
}
