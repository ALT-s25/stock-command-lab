import {mountCourseGraph} from './course-graph.js';
import {createLessonView} from './lesson-view.js';
import {loadData,DEFAULT_INDUSTRY,DEFAULT_DATE} from './data-model.js';
import {createAIView} from './ai-view.js';
import {createMarketView} from './market-view.js';
import {createSearchView} from './search-view.js';
import {createSortView} from './sort-view.js';
import {createResearchView} from './research-view.js';
import {createGraphView} from './graph-view.js';
import {createSourceViewer} from './source-viewer.js';

const $=id=>document.getElementById(id);
const data=loadData();
const research={industry:DEFAULT_INDUSTRY,date:DEFAULT_DATE,selectedId:null,entityId:null,targetId:null,sourceId:null,relationId:null};
const viewNames=['market','data','profile','search','sort','graph','ai','lessons'];
const controllers={};
let activeView='market',toastTimer;

function selectStock(id){
  if(id==null){research.selectedId=null;return;}
  const stock=data.stocks.find(row=>row.id===id);
  if(stock)Object.assign(research,{selectedId:id,industry:stock.industry,entityId:id,targetId:null,sourceId:null,relationId:null});
}
function updateResearch(patch={}){
  if(patch.date&&data.dates.includes(patch.date))research.date=patch.date;
  if(patch.industry&&data.industries.some(row=>row.id===patch.industry))research.industry=patch.industry;
  if(Object.hasOwn(patch,'selectedId'))selectStock(patch.selectedId);
  if(Object.hasOwn(patch,'entityId'))Object.assign(research,{targetId:null,sourceId:null,relationId:null});
  for(const key of ['entityId','targetId','sourceId','relationId'])if(Object.hasOwn(patch,key))research[key]=patch[key];
}
function pauseAll(){Object.values(controllers).forEach(controller=>controller.pause?.());}
function showView(view,patch={}){
  if(view==='profile'){view='data';patch={...patch,openProfile:true};}
  if(!viewNames.includes(view))view='market';
  pauseAll();if(activeView!==view)sourceViewer.close();updateResearch(patch);
  const switched=activeView!==view;
  activeView=view;document.body.dataset.view=view;
  document.body.classList.remove('result-mode');
  for(const key of viewNames)$(key+'Workspace').hidden=key!==view;
  document.querySelectorAll('.main-tabs button[data-view]').forEach(button=>{
    const selected=button.dataset.view===view;button.classList.toggle('active',selected);
    if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  });
  if(window.location.hash!=='#'+view)window.history.replaceState(null,'','#'+view);
  const context={...research};
  if(view==='data')for(const key of ['dataTab','filterStock','filterDate','filterIndustry','openProfile'])if(Object.hasOwn(patch,key))context[key]=patch[key];
  if(view==='lessons')context.lesson=patch.lesson;
  controllers[view].update(context);
  if(switched){document.documentElement.scrollTop=0;document.body.scrollTop=0;}
}
function toast(message){
  $('toast').textContent=message;$('toast').classList.add('visible');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3500);
}
const sourceViewer=createSourceViewer({onPause:pauseAll});
function openSource(selection){pauseAll();return sourceViewer.open(selection||{});}
function navigationFor(source){
  const fromActive=callback=>value=>{if(activeView===source)callback(value);};
  return {
    onDate:fromActive(date=>{if(data.dates.includes(date))research.date=date;}),
    onIndustry:fromActive(industry=>{if(data.industries.some(row=>row.id===industry)){research.industry=industry;research.selectedId=null;}}),
    onStock:fromActive(selectStock),
    onLesson:fromActive(lesson=>showView('lessons',{lesson})),
    onSort:fromActive(context=>showView('sort',context)),
    onSearch:fromActive(context=>showView('search',context)),
    onProfile:fromActive(context=>showView('profile',context)),
    onGraph:fromActive(context=>showView('graph',context)),
    onData:fromActive(context=>showView('data',{...context,dataTab:context?.dataTab||'history',filterStock:context?.filterStock??context?.selectedId})),
    onFrame:fromActive(frame=>sourceViewer.follow(frame)),
    onSource:fromActive(openSource)
  };
}
controllers.lessons=createLessonView($('lessonsWorkspace'));
controllers.market=createMarketView($('marketWorkspace'),navigationFor('market'));
controllers.search=createSearchView($('searchWorkspace'),navigationFor('search'));
controllers.sort=createSortView($('sortWorkspace'),navigationFor('sort'));
controllers.data=createResearchView($('dataWorkspace'),navigationFor('data'));
controllers.ai=createAIView($('aiWorkspace'),navigationFor('ai'));
controllers.graph=createGraphView($('graphWorkspace'),navigationFor('graph'));
mountCourseGraph($('graphWorkspace'),navigationFor('graph'));

document.querySelectorAll('.main-tabs button[data-view]').forEach(button=>button.onclick=()=>showView(button.dataset.view));
$('homeBrand').onclick=event=>{event.preventDefault();showView('market');};
$('helpButton').onclick=()=>{pauseAll();$('helpDialog').showModal();};
$('sourceButton').onclick=()=>openSource();
$('fullscreenButton').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
  catch{toast('当前浏览器无法进入全屏模式');}
};
document.addEventListener('fullscreenchange',()=>{$('fullscreenButton').setAttribute('aria-label',document.fullscreenElement?'退出全屏':'全屏研究台');});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseAll();});
window.addEventListener('hashchange',()=>showView(window.location.hash.slice(1)));
window.addEventListener('pagehide',pauseAll);
showView(window.location.hash.slice(1)||'market');

import './search-pickers.js';

import './course-index.js';
