import {mountRecordEditor} from './record-edits.js';
import {getOriginalStocks} from './research-data.js';
import {createDataView} from './data-view.js';
import {createProfileView} from './profile-view.js';

export function createResearchView(host,nav={}){
 host.innerHTML=`<div class="rw-shell"><header class="rw-heading"><div><h1>市场研究</h1><p>筛选全市场，点击股票展开研究。列表与行情，同屏联动。</p></div><div class="rw-modes" role="group" aria-label="研究布局"><button data-mode="browse" aria-pressed="true">浏览数据</button><button data-mode="split" aria-pressed="false" disabled>联动研究</button><button data-mode="focus" aria-pressed="false" disabled>专注个股</button></div></header><div class="rw-stage" data-layout="browse"><section class="rw-data" aria-label="市场数据"></section><div class="rw-divider" role="separator" tabindex="0" aria-label="调整列表宽度，左右方向键调整" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="52" aria-valuenow="38"></div><section class="rw-detail" aria-label="个股研究详情" hidden><div class="rw-detail-bar"><span class="rw-selected" aria-live="polite">个股研究</span><div><button class="rw-prev" type="button" title="筛选结果中的上一只">上一只</button><button class="rw-next" type="button" title="筛选结果中的下一只">下一只</button><button class="rw-close" type="button" aria-label="收起个股研究">收起</button></div></div><div class="rw-profile"></div></section></div></div>`;
 mountRecordEditor(host,getOriginalStocks);
 const $=s=>host.querySelector(s),stage=$('.rw-stage'),detail=$('.rw-detail'),divider=$('.rw-divider');
 let context={},mode='browse',opener=null,animation;
 const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.body.classList.contains('motion-paused');
 function animate(){animation?.cancel();if(motion())animation=detail.animate([{opacity:.45,transform:'translateX(18px)',clipPath:'inset(0 0 0 5%)'},{opacity:1,transform:'translateX(0)',clipPath:'inset(0)'}],{duration:440,easing:'cubic-bezier(.16,1,.3,1)'});}
 function caption(){const name=$('.pf-identity h2').textContent;if(name)$('.rw-selected').textContent=name+' · 个股研究';}
 function layout(next){mode=next;stage.dataset.layout=mode;detail.hidden=mode==='browse';$('.rw-data').hidden=mode==='focus';for(const b of host.querySelectorAll('[data-mode]')){b.setAttribute('aria-pressed',String(b.dataset.mode===mode));b.disabled=b.dataset.mode!=='browse'&&!context.selectedId;}if(mode!=='browse'){profile.update(context);caption();animate();}}
 function open(c){opener=document.activeElement;context={...context,...c};nav.onStock?.(context.selectedId);if(c.date)nav.onDate?.(c.date);profile.update(context);layout(mode==='focus'?'focus':'split');data.select(context);caption();detail.scrollTop=0;if(innerWidth<=1050)detail.scrollIntoView({block:'start',behavior:motion()?'smooth':'auto'});}
 const data=createDataView($('.rw-data'),{...nav,onProfile:open,onIndustry:industry=>{context.industry=industry;nav.onIndustry?.(industry);},onStock:id=>{context.selectedId=id;nav.onStock?.(id);},onDate:date=>{context.date=date;nav.onDate?.(date);if(mode!=='browse')profile.update(context);}});
 const profile=createProfileView($('.rw-profile'),{...nav,onStock:id=>{context.selectedId=id;nav.onStock?.(id);data.select(context);caption();},onDate:date=>{context.date=date;nav.onDate?.(date);data.select(context);},onData:c=>{context={...context,...c};layout('browse');data.update({...context,dataTab:'history',filterStock:c.selectedId});}});
 const observer=new MutationObserver(()=>{for(const b of host.querySelectorAll('.rw-prev,.rw-next'))b.disabled=!data.canStep();});observer.observe(host.querySelector('.dv-table'),{childList:true,subtree:true});
 host.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>layout(b.dataset.mode));
 function close(){layout('browse');if(opener?.isConnected)opener.focus({preventScroll:true});}
 $('.rw-close').onclick=close;$('.rw-prev').onclick=()=>data.step(-1);$('.rw-next').onclick=()=>data.step(1);
 function keydown(e){if(e.key==='Escape'&&!e.defaultPrevented&&!host.querySelector('dialog[open]'))close();}
 host.addEventListener('keydown',keydown);
 function width(value){const v=Math.max(30,Math.min(52,value));stage.style.setProperty('--rw-list-width',v+'%');divider.setAttribute('aria-valuenow',String(Math.round(v)));}
 divider.onpointerdown=e=>{if(e.button!==0)return;divider.setPointerCapture(e.pointerId);stage.classList.add('rw-resizing');e.preventDefault();};
 divider.onpointermove=e=>{if(!divider.hasPointerCapture(e.pointerId))return;const r=stage.getBoundingClientRect();width((e.clientX-r.left)/r.width*100);};
 divider.onpointerup=e=>{if(divider.hasPointerCapture(e.pointerId))divider.releasePointerCapture(e.pointerId);};
 divider.onlostpointercapture=()=>stage.classList.remove('rw-resizing');
 divider.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();width(e.key==='Home'?38:Number(divider.getAttribute('aria-valuenow'))+(e.key==='ArrowRight'?2:-2));}};
 return {update(c={}){const {openProfile,...next}=c;context={...context,...next};data.update(next);if(openProfile)open(context);else if(mode!=='browse'){profile.update(context);caption();}for(const b of host.querySelectorAll('[data-mode]'))b.disabled=b.dataset.mode!=='browse'&&!context.selectedId;},pause(){animation?.cancel();profile.pause?.();},destroy(){observer.disconnect();host.removeEventListener('keydown',keydown);data.destroy();profile.destroy();host.replaceChildren();}};
}


