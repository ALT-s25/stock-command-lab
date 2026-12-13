// The slider indexes every native event. Only neighboring windows occupy memory.
export const WINDOW_LENGTH = 80;
const CACHE_LIMIT = 3;

export function createTraceWindows(request, run) {
  const cache = new Map();
  const loading = new Map();
  let totals = null;
  let totalEvents = 0, result = [], chapters = [], disposed = false;
  const startOf = index => Math.floor(index / WINDOW_LENGTH) * WINDOW_LENGTH;

  function touch(start) {
    const page = cache.get(start);
    if (page) { cache.delete(start); cache.set(start, page); }
    return page;
  }
  function peek(index) {
    const start = startOf(index);
    return touch(start)?.[index - start] ?? null;
  }
  function fetchPage(index) {
    const start = startOf(index);
    if (disposed) return Promise.resolve(null);
    if (touch(start)) return Promise.resolve(peek(index));
    if (!loading.has(start)) {
      const promise = Promise.resolve().then(() => {
        if (disposed) return null;
        return run({...request, traceOffset:start, traceLimit:WINDOW_LENGTH});
      }).then(response => {
        if (disposed || !response) return null;
        const frames = response.frames, count = response.totalEvents;
        if (!response.traceWindow || !Number.isInteger(count) || count < 1 ||
            start >= count || response.windowStart !== start ||
            frames?.length !== Math.min(WINDOW_LENGTH, count-start) ||
            frames.some((frame,i) => frame.event !== start+i+1)) {
          throw new Error(response.error || '未能读取连续的 C++ 排序事件。');
        }
        if (!totalEvents) {
          chapters = (response.chapters || []).map(ch => ({
            ...ch,start:ch.startOffset,end:ch.endOffset-1
          }));
        }
        totalEvents = count;
        result = response.result;totals={comparisons:response.comparisons,moves:response.moves};
        cache.set(start, frames);
        if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
        return frames;
      }).finally(() => loading.delete(start));
      loading.set(start, promise);
    }
    return loading.get(start).then(frames => frames?.[index-start] ?? null);
  }
  function warm(index) {
    const next = startOf(index) + WINDOW_LENGTH;
    if (next < totalEvents && next - index <= 12 && !cache.has(next) && !loading.has(next)) {
      // A foreground step retries a failed speculative read.
      fetchPage(next).catch(() => {});
    }
  }
  return {peek, fetch:fetchPage, warm,
    get totalEvents(){ return totalEvents; },
    get result(){ return result; },
    get totals(){ return totals; },
    get chapters(){ return chapters; },
    dispose(){ disposed=true; cache.clear(); loading.clear(); result=[]; chapters=[]; }
  };
}

// Keep a separate motion interval and reading interval, including at 4× speed.
export function timingFor(frame,speed) {
  let motion=480, still=550, minimum=230;
  if (['compare','mergeCompare'].includes(frame.kind)) {
    motion=420; still=760; minimum=235;
  } else if (['hold','move','place','pick','replaceRoot','partition','mergePick','mergeWrite'].includes(frame.kind)) {
    motion=710; still=500; minimum=295;
  }
  return {duration:Math.round(Math.max(minimum,motion/speed)),
          dwell:Math.round(Math.max(180,still/speed))};
}

export function describeEvent(f,algorithm,rows,metric,direction,format) {
  const [a,b] = f.active || [];
  const held = Number.isInteger(f.held) ? f.held : f.held?.id;
  const value = id => rows[id]?.[metric];
  const who = id => rows[id] ? rows[id].name+'（'+format(metric,value(id))+'）' : '该记录';
  const record = slot => f.order?.[slot];
  const at = slot => '['+slot+'] '+who(record(slot));
  const before = (left,right) => direction === 'asc' ? value(left)<value(right) : value(left)>value(right);
  const sign = (left,right) => value(left)===value(right)?'＝':value(left)>value(right)?'＞':'＜';
  const compare = (x,y) => who(x)+' '+sign(x,y)+' '+who(y);
  const [lo,hi] = f.range || [f.lo,f.hi];
  const range = '['+lo+'…'+hi+']';
  const better = direction==='asc'?'较小':'较大';
  if(f.kind==='init')return (rows[0]?.kind==='day'?'依行业历史行情中日期首次出现的顺序载入 ':'依原始股票记录顺序载入 ')+rows.length+' 项。下标从 0 起。';
  if(f.kind==='done')return '已输出 '+(f.result?.length||0)+' 项，共比较 '+f.comparisons+' 次，搬移 '+f.moves+' 次。';
  if(algorithm==='heap'){
    if(f.kind==='hold')return '从 ['+a+'] 提起 '+who(held)+' 暂存。沿空位向下寻找落点。';
    if(f.kind==='compare'&&f.compareKind==='children'){
      const l=record(a),r=record(b),equal=value(l)===value(r),chosen=before(r,l)?b:a;
      return '比较孩子 '+compare(l,r)+'。'+(equal?'值相同，保留左孩子':'选'+better+'的孩子')+' ['+chosen+']，再与暂存记录比较。';
    }
    if(f.kind==='compare'){
      const candidate=record(b);
      return '孩子 ['+b+'] 与暂存项比较，'+compare(candidate,held)+'。'+(before(candidate,held)?'孩子应在上层，下一步将它移入空位 ['+a+']。':'暂存项已满足堆序，落入 ['+a+']。');
    }
    if(f.kind==='move')return who(record(a))+' 从孩子 ['+b+'] 上移至 ['+a+']。空位下移到 ['+b+']，暂存项继续寻找落点。';
    if(f.kind==='place')return who(record(a))+' 从暂存区落入 ['+a+']，本次堆调整结束。';
    if(f.kind==='built')return (direction==='desc'?'大根堆':'小根堆')+'建成。堆顶 '+at(0)+' 是当前'+(direction==='desc'?'最大':'最小')+'值。';
    if(f.kind==='pick')return '从堆顶取出 '+who(f.result.at(-1))+'，写入结果第 '+f.result.length+' 名。';
    if(f.kind==='replaceRoot')return who(record(0))+' 从原堆末尾 ['+b+'] 补到堆顶 [0]，对剩余 '+f.heapSize+' 项恢复堆序。';
  }
  if(algorithm==='insert'){
    if(f.kind==='hold')return '提起 ['+a+'] 的 '+who(held)+'。向左扫描有序区 [0…'+(a-1)+']，寻找插入位置。';
    if(f.kind==='compare')return '前项 ['+a+'] 与暂存项比较，'+compare(record(a),held)+'。'+(before(held,record(a))?'暂存项应在前，先把前项右移。':'前项可保持原位，将暂存项插在其右侧。');
    if(f.kind==='move')return who(record(b))+' 从 ['+a+'] 右移至 ['+b+']，给暂存项 '+who(held)+' 让出 ['+a+']。';
    if(f.kind==='place')return who(record(a))+' 落入 ['+a+']。有序前缀现在覆盖 [0…'+f.hi+']。';
  }
  if(algorithm==='quick'){
    if(f.kind==='split')return '处理分区 '+range+'，选其首项 '+at(lo)+' 作为枢轴。';
    if(f.kind==='hold')return '暂存枢轴 '+who(held)+'，在 ['+a+'] 留下空位。右指针从 ['+hi+'] 开始。';
    if(f.kind==='compare'){
      const right=a===f.hi, pass=right?before(record(a),held):before(held,record(a));
      return (right?'右':'左')+'指针 ['+a+'] 与枢轴比较，'+compare(record(a),held)+'。'+(pass?'该项应在枢轴'+(right?'左':'右')+'侧，移入空位 ['+f.hole+']。':'位置符合本侧要求，指针向'+(right?'左':'右')+'继续扫描。');
    }
    if(f.kind==='move'){
      if(a===b)return '两指针在 ['+a+'] 相遇。原程序执行同槽赋值，搬移计数加 1，记录仍在原处。';
      const from=f.hole,to=from===a?b:a;
      return who(record(to))+' 从 ['+from+'] 移入空位 ['+to+']。新的空位在 ['+from+']，接着从另一端扫描。';
    }
    if(f.kind==='partition')return '两端在 ['+a+'] 相遇。枢轴 '+who(record(a))+' 落位，分区 '+range+' 的枢轴位置确定。';
    if(f.kind==='place')return '子区间 '+range+' 仅有 '+at(a)+'，其位置已确定。';
  }
  if(algorithm==='merge'){
    if(f.kind==='split')return '把 '+range+' 分为左段 ['+lo+'…'+f.mid+'] 与右段 ['+(f.mid+1)+'…'+hi+']，先分别排序。';
    if(f.kind==='mergeCompare'){
      const l=f.leftOrder[f.li],r=f.rightOrder[f.ri],equal=value(l)===value(r);
      return '左、右段首项比较，'+compare(l,r)+'。'+(equal?'同值先取左段，保持原先顺序。':'取'+better+'的'+(before(l,r)?'左':'右')+'段首项进入输出区。');
    }
    if(f.kind==='mergePick'){
      const id=f.outOrder.at(-1),left=f.li>0&&f.leftOrder[f.li-1]===id;
      const otherEnded=left?f.ri===f.rightOrder.length:f.li===f.leftOrder.length;
      return (otherEnded?(left?'右':'左')+'段已取尽，依次接入剩余记录。':'按刚才的比较结果，')+'从'+(left?'左':'右')+'段取 '+who(id)+' 放到输出区 ['+(f.outOrder.length-1)+']。';
    }
    if(f.kind==='mergeWrite')return '从输出区 ['+(a-lo)+'] 取 '+who(record(a))+'，写回主序列 ['+a+']，搬移计数加 1。';
    if(f.kind==='place')return '区间 '+range+' 的 '+(hi-lo+1)+' 条记录已全部回写，形成一段有序序列。';
  }
  return '当前操作由 C++ 执行记录给出。';
}
