import {decimal} from './trade-core.mjs';
export function assessment(r){
 const [volume,turnover]=r.pair,delta=r.target.price*volume-turnover,abs=delta<0n?-delta:delta;
 const relation=delta>0n?'高于':delta<0n?'低于':'等于';
 return {relation,delta,valid:volume>0n,
  difference:volume===0n?'—':(delta>0n?'+':delta<0n?'−':'')+decimal(abs,volume*10000n,6),
  percentage:volume===0n||turnover===0n?'—':(delta>0n?'+':delta<0n?'−':'')+decimal(abs*100n,turnover,6)+'%',
  title:volume===0n?'无法评估 · 累计成交量为零':delta>0n?'评估成功 · 卖出价高于 VWAP':delta===0n?'评估失败 · 卖出价等于 VWAP':'评估失败 · 卖出价低于 VWAP',
  explanation:volume===0n?'累计成交量为零，无法计算成交量加权均价。':`按文件顺序，累计同股、同日的前 ${r.index+1} 笔（包含目标交易），共 ${volume.toLocaleString()} 股。本笔卖出价${relation}这一累计区间的成交量加权均价。${delta===0n?'课程要求严格高于才判成功，等于仍判失败。':''}`};
}
export function cumulativeTail(r){
 let v=r.pair[0]-r.records.reduce((s,t)=>s+t.volume,0n),t=r.pair[1]-r.records.reduce((s,x)=>s+x.turnover,0n);
 return r.records.map(row=>{v+=row.volume;t+=row.turnover;return{...row,cumulativeVolume:v,vwap:decimal(t,v*10000n)};});
}
export function priceComparison(r){
 if(r.pair[0]===0n)return null;
 const price=Number(r.target.price)/10000,average=Number(r.pair[1])/Number(r.pair[0])/10000;
 const padding=Math.max(Math.abs(price-average),.0001),low=Math.max(0,Math.min(price,average)-padding),high=Math.max(price,average)+padding;
 return {low,high,price,average,pricePosition:8+84*(price-low)/(high-low),averagePosition:8+84*(average-low)/(high-low)};
}
