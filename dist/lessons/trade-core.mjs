import {buildAnimation} from './trade-animation.mjs';
// Fixed-point arithmetic throughout. No floating point is used for the verdict.
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
export function parseTrades(text){
 const rows=[],ids=new Set();
 for(const [i,line] of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
  if(!line.trim())continue;
  const p=line.trim().split(/\s+/);if(p[0]==='trade_id')continue;
  if(p.length!==7||!/^\d+$/.test(p[0])||!/^\d{8}$/.test(p[2])||!p.slice(3).every(x=>/^\d+$/.test(x)))throw Error(`第 ${i+1} 行格式错误：需要 7 个字段，数值必须为非负整数。`);
  if(ids.has(p[0]))throw Error(`第 ${i+1} 行交易 ID 重复：${p[0]}`);
  ids.add(p[0]);rows.push({id:p[0],stock:p[1],date:p[2],time:p[3],volume:BigInt(p[4]),price:BigInt(p[5]),turnover:BigInt(p[6])});
 }
 if(!rows.length)throw Error('文件中没有有效交易记录。');return rows;
}
export function reducePairs(input,emit=()=>{}){
 const lanes=Math.min(8,input.length),parts=[];
 for(let k=0;k<lanes;k++){const lo=Math.floor(k*input.length/lanes),hi=Math.floor((k+1)*input.length/lanes);let p=[0n,0n];for(let i=lo;i<hi;i++)p=add(p,input[i]);parts.push(p);}
 emit('分块局部求和',parts,`将 ${input.length} 笔记录连续分成 ${lanes} 块，每块独立累计成交量和成交额。`,1);
 let a=parts,level=0;
 while(a.length>1){const b=[];for(let i=0;i<a.length;i+=2)b.push(add(a[i],a[i+1]||[0n,0n]));a=b;emit(`归约第 ${++level} 层`,a,'相邻两块相加；奇数尾块与零相加。所有块最终汇合为总量。',2);}
 return a[0]||[0n,0n];
}
export function scanPairs(input,emit=()=>{}){
 let n=1;while(n<input.length)n*=2;
 const a=Array.from({length:n},(_,i)=>input[i]?[...input[i]]:[0n,0n]);
 emit('补零到完全二叉树',a,`${input.length} 个叶子补齐到 ${n} 个，补零不改变总和。`,3);
 for(let d=1;d<n;d*=2){for(let r=2*d-1;r<n;r+=2*d)a[r]=add(a[r-d],a[r]);emit(`上扫 · 跨度 ${d}`,a,`每 ${2*d} 个位置一组：右端点累加左半区总和。`,4,d);}
 a[n-1]=[0n,0n];emit('根节点置零',a,'将根总和换为零，开始生成不含当前元素的排他前缀。',5);
 for(let d=n/2;d>=1;d/=2){for(let r=2*d-1;r<n;r+=2*d){const left=a[r-d];a[r-d]=a[r];a[r]=add(a[r],left);}emit(`下扫 · 跨度 ${d}`,a,'左孩子接收父前缀；右孩子接收父前缀 + 原左子树和。',6,d);}
 const inclusive=input.map((p,i)=>add(a[i],p));emit('转为包含当前交易的前缀',inclusive,'排他前缀 + 当前交易 = 包含当前交易的累计值。读取目标交易所在位置。',7);
 return inclusive;
}
export function evaluate(rows,id,mode='reduce'){
 const target=rows.find(r=>r.id===id);if(!target)throw Error('查找失败：没有这个交易 ID。');
 const day=rows.filter(r=>r.stock===target.stock&&r.date===target.date),index=day.indexOf(target),prefix=day.slice(0,index+1),frames=[];
 const emit=(title,a,note,line,stride=0)=>frames.push({title,note,line,stride,length:a.length,cells:a.slice(0,16).map((v,i)=>({i,v})),tail:a.length>16?{i:a.length-1,v:a.at(-1)}:null});
 const start=performance.now();
 const pair=mode==='scan'?scanPairs(day.map(r=>[r.volume,r.turnover]),emit)[index]:reducePairs(prefix.map(r=>[r.volume,r.turnover]),emit);
 const elapsed=performance.now()-start;
 const reference=prefix.reduce((a,r)=>add(a,[r.volume,r.turnover]),[0n,0n]);
 if(pair.some((v,i)=>v!==reference[i]))throw Error('算法结果与顺序校验不一致。');
 const animation=buildAnimation(prefix.slice(0,8),mode);
 return {animation,target,index,count:rows.length,dayCount:day.length,pair,elapsed,frames,verified:true,success:pair[0]===0n?null:target.price*pair[0]>pair[1],records:prefix.slice(-12)};
}
export function decimal(n,d=1n,places=4){if(d===0n)return '—';const scale=10n**BigInt(places),v=(n*scale+d/2n)/d,s=v.toString().padStart(places+1,'0');return places?s.slice(0,-places)+'.'+s.slice(-places):s;}
