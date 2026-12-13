const KEY='stock-command-record-edits-v1';
let current={},connected=false;
try{const r=await fetch('/api/course/state',{cache:'no-store',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error();const value=await r.json();if(!value||typeof value!=='object'||Array.isArray(value))throw Error();current=value;connected=true;}catch{try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))current=v;}catch{}}
export function readEdits(){return structuredClone(current);}
async function request(url,body,contentType='application/json'){
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':contentType},body:contentType==='application/json'?JSON.stringify(body):body});const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||data.error||'保存失败，请刷新后重试。');return data;
}
export async function saveEdit(id,patch,stock={}){
 if(!connected)throw Error('数据服务未连接，请用桌面入口启动新版服务。');
 const response=await request('/api/course/records/'+encodeURIComponent(id),{patch,revision:current.__revision});const changed=response.state.__revision!==current.__revision;current=response.state;
 sessionStorage.setItem('course-last-record',JSON.stringify(response.record));return changed;
}
export function applyEdits(rows){return rows.filter(row=>!current[row.id]?.deleted).map(original=>{const row={...original},edit=current[row.id];if(edit?.profile){row.profile={...edit.profile};for(const [field,key] of Object.entries({name:'股票简称',englishName:'英文名',industryCode:'行业编码',industry:'行业编码',industryName:'行业二级类',industryMajor:'行业大类',city:'城市',province:'省份',exchange:'上市交易所'}))row[field]=edit.profile[key];}if(edit?.company){row.company=edit.company;if(row.profile)row.profile={...row.profile,'机构名称':edit.company};}return row;}).sort((a,b)=>current.__order?(current.__order.indexOf(a.id)-current.__order.indexOf(b.id)):0);}
export function mountRecordEditor(host,getData){
 const panel=document.createElement('details');panel.className='record-editor';
 panel.innerHTML='<summary>数据维护 · 修改 / 删除 / 恢复</summary><form><label>选择股票 <select aria-label="维护股票"></select></label><label>公司全称 <input aria-label="公司全称" maxlength="200" required></label><div><button type="submit">保存修改</button> <button type="button" data-delete>删除股票</button></div><p role="status"></p></form><label>已删除股票 <select aria-label="已删除股票"></select></label> <button type="button" data-restore>恢复股票</button><p>更改、操作记录和 new_stocks.txt 保存在本地 Java 服务端；原始资料保留。</p>';
 host.querySelector('.rw-heading').after(panel);
 const selects=panel.querySelectorAll('select'),input=panel.querySelector('input'),status=panel.querySelector('[role=status]'),rows=getData();
 const edits=readEdits();
 const history=document.createElement('section');history.className='record-history';history.setAttribute('aria-label','修改记录');
 const title=document.createElement('h3');title.textContent='修改记录';history.append(title);
 const note=document.createElement('p');note.textContent='从启用记录功能后开始保存，按最新时间排列；此前的操作无法追溯。记录保存在本地服务端，可跨浏览器读取。';history.append(note);
 const entries=Array.isArray(edits.__history)?edits.__history:[];
 if(!entries.length){const empty=document.createElement('p');empty.textContent='暂无操作记录。修改、删除或恢复股票后会显示在这里。';history.append(empty);}
 else{const list=document.createElement('ol');list.style.cssText='max-height:360px;overflow:auto;padding-left:24px';
 for(const entry of [...entries].sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))){const item=document.createElement('li');item.style.cssText='padding:12px 0;border-bottom:1px solid #46566b;overflow-wrap:anywhere';
 const heading=document.createElement('strong');heading.textContent=entry.action+' · '+entry.code+' '+entry.name;
 const time=document.createElement('div');time.textContent=new Date(entry.time).toLocaleString('zh-CN',{hour12:false});
 const diff=document.createElement('div');diff.textContent='修改前：'+(entry.before||'（空）')+' → 修改后：'+(entry.after||'（空）');item.append(heading,time,diff);list.append(item);}history.append(list);}

 const tools=document.createElement('section');tools.className='course-tools';tools.innerHTML='<h3>课程资料操作</h3><label>按中文简称定位 <input data-name placeholder="例如 乐鑫科技"></label><button type="button" data-find-name>读取并选择股票</button><p><a href="/api/course/export" download="new_stocks.txt">下载 new_stocks.txt</a></p><label>位置 pos（从 1 开始） <input type="number" min="1" value="1" data-position></label><button type="button" data-read>读取完整记录</button><label>导入 stocks.txt（与现有行情代码对应） <input type="file" accept=".txt,text/plain" data-import></label><p>导入后以文件中的股票为有效集合；原始行情保留，不认识的新代码会拒绝导入。</p><button type="button" data-migrate>迁移此浏览器的旧修改</button><details><summary>完整记录与历史行情 / 最近操作结果</summary><pre data-record style="white-space:pre-wrap;max-height:440px;overflow:auto"></pre></details>';
 panel.append(tools);
 const output=tools.querySelector('[data-record]');try{const last=sessionStorage.getItem('course-last-record');if(last)output.textContent=JSON.stringify(JSON.parse(last),null,2);}catch{}
 tools.querySelector('[data-find-name]').onclick=async()=>{try{const name=tools.querySelector('[data-name]').value.trim();const r=await fetch('/api/course/record?name='+encodeURIComponent(name));if(!r.ok)throw Error('查找失败：未找到该中文简称。');const row=await r.json();selects[0].value=row.id;input.value=row.company;output.textContent=JSON.stringify(row,null,2);output.parentNode.open=true;status.textContent='已定位，可修改全称或删除这只股票。';}catch(e){status.textContent=e.message;}};
 tools.querySelector('[data-read]').onclick=async()=>{try{const r=await fetch('/api/course/record?pos='+tools.querySelector('[data-position]').value);if(!r.ok)throw Error('查找失败：请检查位置是否在有效记录范围内。');output.textContent=JSON.stringify(await r.json(),null,2);output.parentNode.open=true;}catch(e){status.textContent=e.message;}};
 tools.querySelector('[data-import]').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(!confirm('以这个文件作为有效股票集合导入？原始行情保留，未列出的股票会标记为删除。'))return;try{await request('/api/course/import',await file.text(),'text/plain;charset=UTF-8');location.reload();}catch(err){status.textContent=err.message;}};
 tools.querySelector('[data-migrate]').onclick=async()=>{try{const old=JSON.parse(localStorage.getItem(KEY)||'{}');const count=Object.keys(old).filter(k=>!k.startsWith('__')).length;if(!count){status.textContent='此浏览器没有旧修改。';return;}if(!confirm('迁移 '+count+' 条旧修改？服务端已有修改优先，旧浏览器记录保留备份。'))return;await request('/api/course/migrate',old);location.reload();}catch(e){status.textContent=e.message;}};
 if(!connected){status.textContent='当前未连接新版 Java 数据服务；仅展示浏览器备份，维护操作暂不可用。';panel.querySelectorAll('button').forEach(b=>b.disabled=true);}
 panel.append(history);
 const maintenance=document.createElement('div');maintenance.className='record-maintenance';while(panel.children[1]&&panel.children[1]!==tools)maintenance.append(panel.children[1]);const layout=document.createElement('div');layout.className='record-layout';panel.insertBefore(layout,tools);layout.append(maintenance,tools);

 for(const row of rows){const option=new Option(row.code+' '+row.name,row.id);selects[edits[row.id]?.deleted?1:0].add(option);}
 function change(){const row=rows.find(r=>r.id===selects[0].value);input.value=edits[row?.id]?.company||row?.company||'';panel.querySelector('[data-delete]').disabled=!row;panel.querySelector('[type=submit]').disabled=!row;}
 selects[0].onchange=change;change();panel.querySelector('[data-restore]').disabled=!selects[1].value;
 async function commit(id,patch){try{if(!await saveEdit(id,patch,rows.find(row=>row.id===id))){status.textContent='内容没有变化，无需保存。';return;}location.hash='data';location.reload();}catch(e){status.textContent=e.message;}}
 maintenance.querySelector('form').onsubmit=e=>{e.preventDefault();if(!input.value.trim()){input.setCustomValidity('请输入公司全称');input.reportValidity();return;}commit(selects[0].value,{company:input.value.trim()});};input.oninput=()=>input.setCustomValidity('');
 panel.querySelector('[data-delete]').onclick=()=>{if(confirm('删除所选股票及其行情？可以从“已删除股票”恢复。'))commit(selects[0].value,{deleted:true});};
 panel.querySelector('[data-restore]').onclick=()=>commit(selects[1].value,{deleted:false});
}

export function applyGraphEdits(packed,stocks){
 const active=new Map(stocks.map(s=>[s.id,s])),nodes=new Map(packed.entities.map(e=>[e.id,{...e}]));
 const keys={'机构':'机构名称','上市交易所':'上市交易所','行业编码':'行业编码','行业大类':'行业大类','行业二级类':'行业二级类','省份':'省份','城市':'城市','地址':'地址','主营业务':'主营业务'};
 const triples=[];
 for(const original of packed.triples){const stock=active.get(original.source);if(original.sourceType==='股票简称'&&!stock)continue;const t={...original};if(stock){t.sourceName=stock.name;const key=keys[t.targetType],value=key?stock.profile?.[key]:null;if(value!=null&&value!==t.targetName){t.target='edited_'+stock.id+'_'+t.targetType;t.targetName=value;nodes.set(t.target,{id:t.target,name:value,type:t.targetType,index:nodes.size});}nodes.set(stock.id,{...nodes.get(stock.id),name:stock.name});}triples.push(t);}
 const used=new Set(triples.flatMap(t=>[t.source,t.target]));return{triples,entities:[...nodes.values()].filter(e=>used.has(e.id)||active.has(e.id))};
}
