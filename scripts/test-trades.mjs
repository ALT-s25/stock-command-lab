import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseTrades,evaluate,scanPairs,reducePairs} from '../dist/lessons/trade-core.mjs';
for(let n=1;n<=130;n++){
 const input=Array.from({length:n},(_,i)=>[BigInt(i%7),BigInt(i*i)*100000000000000n]);
 const prefixes=scanPairs(input);let reference=[0n,0n];
 input.forEach((p,i)=>{reference=reference.map((v,k)=>v+p[k]);assert.deepEqual(prefixes[i],reference);});
 assert.deepEqual(reducePairs(input),reference);
}
const rows=parseTrades(readFileSync(new URL('../dist/data/trades.txt',import.meta.url),'utf8'));
for(const id of [rows[0].id,'57840',rows.at(-1).id])assert.deepEqual(evaluate(rows,id).pair,evaluate(rows,id,'scan').pair);
assert.deepEqual(evaluate(rows,'57840').pair,[690n,1998016200n]);
assert.equal(evaluate(rows,'57840').success,true);
assert.equal(evaluate(rows,rows[0].id).success,false);
const mixed=parseTrades('1 X 20261202 1 1 100 100\n2 Y 20261202 1 999 999 998001\n3 X 20261201 1 10 200 2000\n4 X 20261202 1 1 200 200');
assert.deepEqual(evaluate(mixed,'4','scan').pair,[2n,300n]);
assert.equal(evaluate(parseTrades('1 X 20261202 1 0 10 0'),'1').success,null);
assert.throws(()=>evaluate(rows,'0'),/查找失败/);
assert.throws(()=>parseTrades('bad'),/格式错误/);
assert.throws(()=>parseTrades('1 X 20261202 1 1 1 1\n1 X 20261202 1 1 1 1'),/重复/);
console.log(`PASS: ${rows.length} real records; both algorithms; 130 sizes/all prefixes; precision, stock/day filtering, zero volume and errors.`);
import {buildAnimation} from '../dist/lessons/trade-animation.mjs';
for(let size=1;size<=8;size++)for(const mode of ['reduce','scan']){
 const sample=rows.slice(0,size),tree=buildAnimation(sample,mode),final=tree.frames.at(-1);
 assert.equal(tree.nodes.length,2*tree.n-1);
 let sum=[0n,0n];sample.forEach((r,i)=>{sum=[sum[0]+r.volume,sum[1]+r.turnover];if(mode==='scan')assert.deepEqual(final.inclusive[i],sum);});assert.deepEqual(final.sums[1],sum);
 for(let i=1;i<tree.frames.length;i++){
  const f=tree.frames[i],before=tree.frames[i-1];if(f.phase!=='write'||!f.ops.length)continue;
  assert.equal(before.phase,'read');
  for(const o of f.ops){
   for(const id of [...o.from,o.to])assert.ok(id>=1&&id<2*tree.n);
   if(o.kind==='sum'){assert.deepEqual(o.a,before.sums[o.from[0]]);assert.deepEqual(o.b,before.sums[o.from[1]]);assert.deepEqual(f.sums[o.to],o.value);}
   if(o.kind==='copy'||o.kind==='prefix'){assert.deepEqual(o.a,before.prefix[o.from[0]]);if(o.kind==='prefix')assert.deepEqual(o.b,before.sums[o.from[1]]);assert.deepEqual(f.prefix[o.to],o.value);}
   if(o.b)assert.deepEqual(o.value,o.a.map((v,k)=>v+o.b[k]));
  }
 }
}
console.log('PASS: complete-tree snapshots and every recorded dependency, read/write transition and prefix (1–8 leaves, both modes).');
import {assessment,cumulativeTail,priceComparison} from '../dist/lessons/trade-assessment.mjs';
const assessmentResult=evaluate(rows,'57840');assert.equal(assessment(assessmentResult).difference,'+0.012435');assert.equal(cumulativeTail(assessmentResult).at(-1).vwap,'289.5676');assert.equal(cumulativeTail(assessmentResult).at(-1).cumulativeVolume,690n);assert.ok(priceComparison(assessmentResult).pricePosition>priceComparison(assessmentResult).averagePosition);
for(const [p,relation] of [[99n,'低于'],[100n,'等于'],[101n,'高于']]){const r={target:{price:p},pair:[10n,1000n],index:1};assert.equal(assessment(r).relation,relation);}
assert.equal(assessment({target:{price:0n},pair:[0n,0n],index:0}).valid,false);
console.log('PASS assessment precision, above/equal/below, zero volume and cumulative target.');
