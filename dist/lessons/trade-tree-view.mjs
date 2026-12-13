import {decimal} from './trade-core.mjs';
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function drawTree(svg,tree,frame,{metric=0,target=-1}={}){
 const {n,nodes,groups,mode}=tree,depth=Math.log2(n),height=160+depth*145+110;
 svg.setAttribute('viewBox',`0 0 1100 ${height}`);
 const pos=id=>{const d=Math.floor(Math.log2(id));return{x:550/(2**d)+(id-2**d)*1100/(2**d),y:52+d*145};};
 const fmt=p=>p==null?'—':metric===0?p[0].toString():decimal(p[1],10000n,2);
 const active=new Set(frame.ops.flatMap(o=>[o.to,...o.from])),written=new Set(frame.ops.map(o=>o.to));
 let s='<defs><marker id="goldArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#ffd18a"/></marker><marker id="blueArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#8bc8ff"/></marker></defs>';
 for(const node of nodes){if(node.id===1)continue;const a=pos(Math.floor(node.id/2)),b=pos(node.id);s+=`<path d="M${a.x},${a.y+36} L${b.x},${b.y-36}" class="tree-branch"/>`;}
 // Only dependencies emitted by the executing algorithm can create a colored arrow.
 for(const op of frame.ops)for(const from of op.from){if(from===op.to)continue;const a=pos(from),b=pos(op.to),down=b.y>a.y,sibling=a.y===b.y,blue=op.kind==='sum'||op.kind==='prefix'&&from===op.to-1;
  const path=sibling?`M${a.x+54},${a.y} Q${(a.x+b.x)/2},${a.y-65} ${b.x-58},${b.y}`:`M${a.x},${a.y+(down?38:-38)} L${b.x},${b.y+(down?-42:42)}`;
  s+=`<path class="tree-transfer" d="${path}" stroke="${blue?'#8bc8ff':'#ffd18a'}" marker-end="url(#${blue?'blueArrow':'goldArrow'})"/>`;
  if(frame.phase==='read'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)s+=`<circle r="4" fill="${blue?'#8bc8ff':'#ffd18a'}"><animateMotion dur="0.65s" repeatCount="1" fill="freeze" path="${path}"/></circle>`;
 }
 for(const node of nodes){const {id,lo,hi}=node,{x,y}=pos(id),leaf=id>=n,i=id-n,blank=leaf&&!groups[i],isTarget=leaf&&groups[i]?.some(r=>r.id===tree.records[target]?.id);
  const label=leaf?(blank?'补零':mode==='scan'?`交易 ${groups[i][0].id}`:`工作块 ${i+1}`):`节点 ${id} · [${lo},${hi}]`;
  const stroke=isTarget?'#d9e9a2':active.has(id)?'#ffd18a':'#46627e';
  s+=`<g class="tree-node${active.has(id)?' active-node':''}" data-node="${id}" data-target="${!!isTarget}"><rect x="${x-59}" y="${y-37}" width="118" height="78" rx="9" fill="${blank?'#172332':'#1b3048'}" stroke="${stroke}" stroke-width="${active.has(id)||isTarget?2:1}"/><text class="node-label" x="${x}" y="${y-20}">${escape(label+(isTarget?' · 目标':''))}</text><text class="sum-value" x="${x}" y="${y+2}">S ${fmt(frame.sums[id])}</text><text class="prefix-value" x="${x}" y="${y+25}">${mode==='scan'?'P '+fmt(frame.prefix[id]):written.has(id)&&frame.phase==='write'?'已写入':'局部 / 区间和'}</text></g>`;
  if(leaf){
   if(mode==='scan'&&i<tree.records.length)s+=`<text class="result-label" x="${x}" y="${y+68}">含本笔 ${fmt(frame.inclusive[i])}</text>`;
   if(mode==='reduce'&&groups[i])s+=`<text class="result-label" x="${x}" y="${y+65}">${groups[i].map(r=>escape(metric===0?r.volume:decimal(r.turnover,10000n,2))).join(' + ')}</text><text class="node-label" x="${x}" y="${y+86}">${groups[i].length} 笔原始交易</text>`;
  }
 }
 s+=`<text class="tree-caption" x="550" y="${height-16}">${frame.line===6?'从根向下分发前缀：左继承，右加左子树和':frame.line===4||frame.line===2?'由叶向根逐层合并：同一层可并行，层间有依赖':'完整保留所有节点，逐步读取、计算、写入'}</text>`;
 svg.innerHTML=s;
}
