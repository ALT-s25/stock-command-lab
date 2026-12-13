const lessons=[['quick','快排填坑','partition.html'],['heap','堆调整','heap-adjust.html'],['btree','B 树分裂','btree-lesson.html'],['merge','归并合并','merge-lesson.html'],['trade','交易评估 · 并行算法','trade.html']];
export function createLessonView(host){
 host.innerHTML=`<section class="lv-shell"><header class="lv-head"><div><h1>教学动画</h1><p>原理与计算过程同步展示，可播放、回退和跳步。</p></div><div class="lv-quick" hidden><label>快排演示 <select aria-label="快排教学范围"><option value="quick">一趟划分</option><option value="quick-full">完整递归</option></select></label></div></header><nav class="lv-tabs" aria-label="选择教学动画">${lessons.map(([id,name])=>`<button type="button" data-lesson="${id}" aria-pressed="false">${name}</button>`).join('')}</nav><p class="lv-note">排序与树结构使用教学样例；交易评估使用课程 trades.txt，支持导入和真实交易 ID 查询。</p><div class="lv-frames"></div></section>`;
 const frames=new Map(),observers=new Map();let selected='';
 function pause(){for(const frame of frames.values()){try{const button=frame.contentDocument?.getElementById('play');if(button?.textContent.includes('暂停'))button.click();}catch{}}}
 function open(id){if(!['quick','quick-full','heap','btree','merge','trade'].includes(id))id='quick';pause();selected=id;
  const key=id==='quick-full'?'quick':id,definition=lessons.find(x=>x[0]===key);
  for(const [k,f] of frames)f.hidden=k!==id;
  let frame=frames.get(id);
  if(!frame){frame=document.createElement('iframe');frame.title=definition[1]+'教学演示';frame.className='lv-frame';frame.src='lessons/'+definition[2]+(id==='quick-full'?'?mode=full':'');frames.set(id,frame);frame.onload=()=>{const doc=frame.contentDocument,main=doc?.querySelector('main');if(!main)return;const resize=()=>{frame.style.height=Math.ceil(main.getBoundingClientRect().height+36)+'px';};const observer=new ResizeObserver(resize);observer.observe(main);observers.set(id,observer);resize();};host.querySelector('.lv-frames').append(frame);}frame.hidden=false;
  host.querySelectorAll('[data-lesson]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lesson===key)));
  host.querySelector('.lv-quick').hidden=key!=='quick';host.querySelector('.lv-quick select').value=key==='quick'?id:'quick';
 }
 host.querySelectorAll('[data-lesson]').forEach(b=>b.onclick=()=>open(b.dataset.lesson));host.querySelector('select').onchange=e=>open(e.target.value);
 return {update(context={}){const requested=context.lesson;if(requested||!selected)open(requested||'quick');},pause,destroy(){pause();for(const o of observers.values())o.disconnect();host.replaceChildren();}};
}

