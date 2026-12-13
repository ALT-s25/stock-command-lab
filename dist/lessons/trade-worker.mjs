import {parseTrades,evaluate} from './trade-core.mjs';
let rows=[];
self.onmessage=async({data})=>{try{
 if(data.type==='load'){
  const text=data.file?await data.file.text():await fetch('../data/trades.txt').then(r=>{if(!r.ok)throw Error('默认交易文件加载失败，请重新导入。');return r.text();});
  rows=parseTrades(text);postMessage({type:'loaded',custom:!!data.file,count:rows.length,first:rows[0].id,name:data.file?.name||'trades.txt'});
 }else if(data.type==='choices'){const found=rows.filter(r=>!data.query||r.id.includes(data.query)||r.stock.includes(data.query));const page=Math.max(0,Math.min(data.page||0,Math.ceil(found.length/100)-1));postMessage({type:'choices',page,total:found.length,items:found.slice(page*100,page*100+100).map(r=>({id:r.id,stock:r.stock,date:r.date}))});}else postMessage({type:'result',result:evaluate(rows,data.id,data.mode)});
}catch(e){postMessage({type:'error',message:e.message});}};

