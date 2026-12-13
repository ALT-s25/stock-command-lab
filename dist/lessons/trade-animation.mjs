const zero=()=>[0n,0n],add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
// A complete small tree, not a clipped window onto a large array.
// Operations are recorded while executing; the renderer never infers dependencies.
export function buildAnimation(records,mode){
 const scan=mode==='scan',groups=scan?records.map(r=>[r]):Array.from({length:Math.min(4,records.length)},(_,k,a)=>records.slice(Math.floor(k*records.length/Math.min(4,records.length)),Math.floor((k+1)*records.length/Math.min(4,records.length))));
 let n=1;while(n<groups.length)n*=2;
 const sums=Array(2*n).fill(null),prefix=Array(2*n).fill(null),inclusive=Array(n).fill(null),frames=[];
 const nodes=Array.from({length:2*n-1},(_,k)=>{const id=k+1,depth=Math.floor(Math.log2(id)),width=n/2**depth,lo=(id-2**depth)*width;return{id,depth,lo,hi:lo+width-1};});
 const emit=(title,note,line,ops=[],phase='write')=>frames.push({title,note,line,phase,ops,sums:sums.map(v=>v&&[...v]),prefix:prefix.map(v=>v&&[...v]),inclusive:inclusive.map(v=>v&&[...v])});
 const commit=(title,note,line,ops,apply)=>{emit('读取 · '+title,note,line,ops,'read');apply();emit('写入 · '+title,note,line,ops,'write');};
 for(let i=0;i<n;i++)sums[n+i]=scan&&groups[i]?[groups[i][0].volume,groups[i][0].turnover]:zero();
 emit(scan?'交易装入叶子，缺位补零':'交易分配给独立工作块',scan?`${records.length} 笔真实交易装入 ${n} 个叶子。每个内部节点代表连续区间的总和。`:`${records.length} 笔交易按文件顺序分给 ${groups.length} 个工作块，局部累加器从零开始。`,scan?3:1);
 if(!scan){
  for(let j=0;j<Math.max(...groups.map(g=>g.length));j++){
   const ops=groups.flatMap((g,k)=>g[j]?[{kind:'local',to:n+k,from:[],a:[...sums[n+k]],b:[g[j].volume,g[j].turnover],value:add(sums[n+k],[g[j].volume,g[j].turnover]),trade:g[j].id}]:[]);
   commit(`工作块第 ${j+1} 轮累加`,'各工作块读取自己的下一笔交易；互不读取其他块的累加器。',1,ops,()=>ops.forEach(o=>sums[o.to]=o.value));
  }
 }
 for(let depth=Math.log2(n)-1;depth>=0;depth--){
  const ops=[];for(let id=2**depth;id<2**(depth+1);id++)ops.push({kind:'sum',to:id,from:[2*id,2*id+1],a:sums[2*id],b:sums[2*id+1],value:add(sums[2*id],sums[2*id+1])});
  commit(`${scan?'上扫':'归约'} · 第 ${Math.log2(n)-depth} 层`,'同一层的左右孩子相加，写入各自父节点。本层全部完成后才能进入上一层。',scan?4:2,ops,()=>ops.forEach(o=>sums[o.to]=o.value));
 }
 if(scan){
  commit('根前缀置零','根节点之前没有任何交易，因此根的排他前缀为零。保留子树和，供下扫使用。',5,[{kind:'zero',to:1,from:[],value:zero()}],()=>prefix[1]=zero());
  for(let depth=0;depth<Math.log2(n);depth++){
   const ops=[];for(let id=2**depth;id<2**(depth+1);id++){
    ops.push({kind:'copy',to:2*id,from:[id],a:prefix[id],value:prefix[id]});
    ops.push({kind:'prefix',to:2*id+1,from:[id,2*id],a:prefix[id],b:sums[2*id],value:add(prefix[id],sums[2*id])});
   }
   commit(`下扫 · 第 ${depth+1} 层`,'左孩子的前缀 = 父前缀；右孩子的前缀 = 父前缀 + 左子树和。金色为前缀，蓝色为保留的子树和。',6,ops,()=>ops.forEach(o=>prefix[o.to]=o.value));
  }
  const ops=records.map((r,i)=>({kind:'inclusive',to:n+i,from:[n+i],a:prefix[n+i],b:sums[n+i],value:add(prefix[n+i],sums[n+i])}));
  commit('加上本笔交易','叶子前缀不含本笔；再加上叶子的原始交易，得到包含本笔的累计量。',7,ops,()=>ops.forEach(o=>inclusive[o.to-n]=o.value));
 }
 emit('计算完成',scan?'底部给出每笔交易的包含式前缀，可逐笔核对。':'根节点是这个教学区间的成交量和成交额总和。',scan?7:2);
 return{mode,n,nodes,groups,records,frames};
}
