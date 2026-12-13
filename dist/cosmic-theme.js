const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function surface(parent,cls){const c=document.createElement('canvas');c.className=cls;c.setAttribute('aria-hidden','true');parent.append(c);return c;}
const space=surface(document.querySelector('.world'),'cosmic-space'),ctx=space.getContext('2d');
let w=innerWidth,h=innerHeight,dpr=Math.min(devicePixelRatio,1.6),pointer={x:0,y:0},enabled=true;
const stars=Array.from({length:150},(_,i)=>({x:Math.sin(i*178.3)*.5+.5,y:Math.cos(i*61.9)*.5+.5,z:.2+(i%17)/17}));
function resize(){w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio,1.6);space.width=w*dpr;space.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);}resize();addEventListener('resize',resize);
addEventListener('pointermove',e=>{pointer.x=e.clientX/w-.5;pointer.y=e.clientY/h-.5;},{passive:true});
let core,coreCtx,cw=0,ch=0;
function mount(){const welcome=document.querySelector('.ai-welcome');if(welcome&&!welcome.querySelector('.neural-core')){core=surface(welcome,'neural-core');welcome.prepend(core);coreCtx=core.getContext('2d');}if(welcome?.querySelector('.neural-core')&&core!==welcome.querySelector('.neural-core')){core=welcome.querySelector('.neural-core');coreCtx=core.getContext('2d');cw=0;ch=0;}if(core&&!core.isConnected){core=null;coreCtx=null;}}
new MutationObserver(mount).observe(document.querySelector('.app-shell'),{childList:true,subtree:true});mount();
function render(now){const t=reduced.matches||!enabled?0:now*.00013;ctx.clearRect(0,0,w,h);
 for(const p of stars){const x=p.x*w+pointer.x*p.z*18,y=(p.y*h+t*p.z*5)%h;ctx.fillStyle=`rgba(154,211,255,${.12+p.z*.45})`;ctx.beginPath();ctx.arc(x,y,.3+p.z,0,7);ctx.fill();}
 for(let lane=0;lane<4;lane++){ctx.beginPath();for(let x=0;x<=w;x+=12){const y=h*.2+Math.sin(x/w*5+t+lane*.23)*60+lane*20; x?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.strokeStyle=`rgba(80,150,255,${.025+lane*.008})`;ctx.lineWidth=1;ctx.stroke();}
 if(coreCtx&&core?.isConnected){const rect=core.getBoundingClientRect();if(cw!==rect.width||ch!==rect.height){cw=rect.width;ch=rect.height;core.width=cw*dpr;core.height=ch*dpr;coreCtx.setTransform(dpr,0,0,dpr,0,0);}const c=coreCtx;c.clearRect(0,0,cw,ch);const r=Math.min(cw*.28,ch*.37),cx=cw/2,cy=ch/2;const glow=c.createRadialGradient(cx,cy,0,cx,cy,r*1.65);glow.addColorStop(0,'#206b8c26');glow.addColorStop(.6,'#163c7720');glow.addColorStop(1,'#00000000');c.fillStyle=glow;c.fillRect(0,0,cw,ch);
 const project=(x,y,z)=>{const a=t+pointer.x*.1,xx=x*Math.cos(a)+z*Math.sin(a),zz=-x*Math.sin(a)+z*Math.cos(a),yy=y*.84-zz*.42;return {x:cx+xx*r,y:cy+yy*r,z:zz};};
 for(let ring=0;ring<3;ring++){c.beginPath();for(let i=0;i<=120;i++){const a=i/120*Math.PI*2;let p=project(Math.cos(a)*(1.25+ring*.06),Math.sin(a)*Math.sin(ring+1)*.65,Math.sin(a)*Math.cos(ring+1)*1.25);i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);}c.strokeStyle=['#66d9ef75','#7b91ff60','#c5eaff35'][ring];c.lineWidth=.8;c.stroke();}
 for(let row=1;row<15;row++){const lat=row/15*Math.PI;let prev;for(let col=0;col<=30;col++){const lon=col/30*Math.PI*2,p=project(Math.sin(lat)*Math.cos(lon),Math.cos(lat),Math.sin(lat)*Math.sin(lon));if(prev){c.beginPath();c.moveTo(prev.x,prev.y);c.lineTo(p.x,p.y);c.strokeStyle=`rgba(72,190,223,${.04+(p.z+1)*.07})`;c.lineWidth=.5;c.stroke();}c.beginPath();c.arc(p.x,p.y,p.z>0?1.4:.7,0,7);c.fillStyle=p.z>0?'#a4f1ff':'#417b9a';c.fill();prev=p;}}
 }
 if(!document.hidden)requestAnimationFrame(render);}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)requestAnimationFrame(render);});requestAnimationFrame(render);
const toggle=document.createElement('button');toggle.className='motion-toggle';toggle.type='button';toggle.textContent='动态 开';toggle.setAttribute('aria-pressed','true');toggle.title='切换环境动效';toggle.onclick=()=>{enabled=!enabled;document.body.classList.toggle('motion-paused',!enabled);toggle.textContent=enabled?'动态 开':'动态 关';toggle.setAttribute('aria-pressed',String(enabled));};document.querySelector('.header-tools').prepend(toggle);
