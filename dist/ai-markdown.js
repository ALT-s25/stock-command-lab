export function renderAnswer(target,text,onSource){
 target.replaceChildren();target.classList.add('ai-rich');
 function inline(el,s){for(const part of s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[S\d+\])/g)){let n;if(/^\*\*/.test(part)){n=document.createElement('strong');n.textContent=part.slice(2,-2);}else if(part.startsWith('`')){n=document.createElement('code');n.textContent=part.slice(1,-1);}else if(/^\[S\d+\]$/.test(part)){n=document.createElement('button');n.className='ai-citation';n.textContent=part;n.onclick=()=>onSource?.(part.slice(1,-1));}else n=document.createTextNode(part);el.append(n);}}
 let list=null,code=null;
 for(const line of text.split('\n')){
 if(line.startsWith('```')){if(code){code=null;}else{code=document.createElement('pre');target.append(code);}list=null;continue;}
 if(code){code.textContent+=line+'\n';continue;}
 if(!line.trim()){list=null;continue;}
 const h=line.match(/^#{1,6}\s+(.+)/),li=line.match(/^\s*(?:[-*]|\d+[.)])\s+(.+)/);
 if(li){const kind=/^\s*\d/.test(line)?'ol':'ul';if(!list||list.tagName.toLowerCase()!==kind){list=document.createElement(kind);target.append(list);}const e=document.createElement('li');inline(e,li[1]);list.append(e);continue;}
 list=null;const e=document.createElement(h?'h3':'p');inline(e,h?h[1]:line);target.append(e);
 }
}
