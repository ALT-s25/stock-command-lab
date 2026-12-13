// Source offsets and columns use JS string indices (UTF-16). Line numbers are
// the coordinates in the original file, including when the input is an excerpt.
const keywords=new Set(('alignas alignof and and_eq asm auto bitand bitor bool break case catch char char8_t char16_t char32_t class compl concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not not_eq nullptr operator or or_eq override private protected public register reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while xor xor_eq final').split(' '));
const types=new Set('array deque function hash json map optional pair queue set size_t string vector unordered_map unordered_set std'.split(' '));
const controls=new Set('if else for while switch catch return throw new delete sizeof alignof decltype typeid requires static_assert static_cast dynamic_cast const_cast reinterpret_cast noexcept'.split(' '));
const escapeHtml=text=>text.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const identifier=/[\p{ID_Start}_][\p{ID_Continue}]*/uy;
const digit=/(?:0[xX][\da-fA-F']+(?:\.[\da-fA-F']*)?(?:[pP][+-]?[\d']+)?|0[bB][01']+|(?:\d[\d']*(?:\.[\d']*)?|\.\d[\d']*)(?:[Ee][+-]?[\d']+)?)(?:[a-zA-Z_]\w*)?/y;
const rawStart=/(?:u8|u|U|L)?R"([^\s()\\]{0,16})\(/y;
const literalStart=/(?:u8|u|U|L)?(["'])/y;
const punctuation=/::|->\*?|\.\.\.|<=>|>>=|<<=|==|!=|<=|>=|&&|\|\||\+\+|--|<<|>>|[+*/%&|^!~<>=-]=?|[^\s]/uy;

function matchAt(regex,code,index){
  regex.lastIndex=index;
  return regex.exec(code);
}
function splitSource(code,firstLine){
  const lines=[];let offset=0;
  const breaks=/\r\n|\r|\n/g;
  function add(end,eol){
    lines.push({number:firstLine+lines.length,text:code.slice(offset,end),eol,offset,tokens:[]});
    offset=end+eol.length;
  }
  for(const m of code.matchAll(breaks))add(m.index,m[0]);
  if(offset<code.length||!lines.length)add(code.length,'');
  return lines;
}
function logicalLineEnd(code,index){
  for(let i=index;i<code.length;i++){
    if(code[i]!=='\n'&&code[i]!=='\r')continue;
    if(code[i-1]!=='\\')return i;
    if(code[i]==='\r'&&code[i+1]==='\n')i++;
  }
  return code.length;
}
function quotedEnd(code,index,quote){
  for(let i=index;i<code.length;i++){
    if(code[i]==='\\'){if(code[i+1]==='\r'&&code[i+2]==='\n')i++;i++;continue;}
    if(code[i]===quote)return i+1;
    if(code[i]==='\n'||code[i]==='\r')return i;
  }
  return code.length;
}
function tokenize(code,lines){
  const syntax=[];let start=0,line=0;
  while(start<code.length){
    while(line+1<lines.length&&start>=lines[line+1].offset)line++;
    const ch=code[start];
    if(/\s/.test(ch)){start++;continue;}
    let end=start+1,kind='',syntaxKind='punct',m;
    if(code.startsWith('//',start)){end=logicalLineEnd(code,start+2);kind='comment';}
    else if(code.startsWith('/*',start)){
      const close=code.indexOf('*/',start+2);end=close<0?code.length:close+2;kind='comment';
    }else if(ch==='#'&&!code.slice(lines[line].offset,start).trim()){
      end=logicalLineEnd(code,start+1);kind='directive';
    }else if((m=matchAt(rawStart,code,start))){
      const terminator=')'+m[1]+'"',close=code.indexOf(terminator,start+m[0].length);
      end=close<0?code.length:close+terminator.length;kind='literal';
    }else if((m=matchAt(literalStart,code,start))){
      end=quotedEnd(code,start+m[0].length,m[1]);kind='literal';
    }else if((m=matchAt(identifier,code,start))){
      end=start+m[0].length;syntaxKind='word';kind=keywords.has(m[0])?'keyword':types.has(m[0])?'type':'';
    }else if((m=matchAt(digit,code,start))){end=start+m[0].length;kind='number';}
    else if((m=matchAt(punctuation,code,start)))end=start+m[0].length;
    if(kind){
      for(let j=line;j<lines.length&&lines[j].offset<end;j++){
        const l=lines[j],a=Math.max(start-l.offset,0),b=Math.min(end-l.offset,l.text.length);
        if(a<b)l.tokens.push({start:a,end:b,kind});
      }
    }
    if(kind!=='comment'&&kind!=='directive'){
      // A single opaque token keeps punctuation in literals and numbers out of the outline.
      const opaque=kind==='literal'||kind==='number';
      syntax.push({text:opaque?'':code.slice(start,end),line:lines[line].number,type:opaque?'value':syntaxKind});
    }
    start=end;
  }
  return syntax;
}

function parseOutline(tokens){
  const out=[],stack=[],matching=new Map(),scopes=[],closeFor={'(':')','[':']','{':'}'};
  const value=i=>tokens[i]?.text||'';
  for(let i=0;i<tokens.length;i++){
    const s=value(i);
    if(Object.hasOwn(closeFor,s))stack.push(i);
    else if(stack.length&&closeFor[value(stack.at(-1))]===s){
      const j=stack.pop();matching.set(j,i);matching.set(i,j);
    }
  }
  function scopeName(a,b){
    // Take the innermost scope declaration outside template argument lists.
    let angle=0,name='';
    for(let i=a;i<b;i++){
      const t=value(i);
      if(t==='<'){angle++;continue;}if(t==='>'||t==='>>'){angle=Math.max(0,angle-(t==='>>'?2:1));continue;}
      if(angle||!['namespace','struct','class','union'].includes(t))continue;
      const parts=[];
      while(tokens[i+1]?.type==='word'){
        parts.push(value(++i));if(value(i+1)!=='::')break;i++;
      }
      if(parts.length)name=parts.join('::');
    }
    return name;
  }
  function functionName(open,statementStart){
    let end=open-1,begin=end,symbol='';
    if(value(end)===')'||value(end)===']'){
      const j=matching.get(end);
      if(j!==undefined&&value(j-1)==='operator'){begin=j-1;symbol='operator'+value(j)+value(end);}
    }
    if(!symbol&&value(end-1)==='operator'){
      begin=end-1;symbol='operator'+(tokens[end].type==='word'?' ':'')+value(end);
    }else if(!symbol){
      if(tokens[end]?.type!=='word'||keywords.has(value(end)))return null;
      if(value(begin-1)==='~')begin--;
      symbol=value(begin)+(begin===end?'':value(end));
    }
    let qualified=symbol;
    while(begin>=statementStart+2&&value(begin-1)==='::'){
      let owner=begin-2;
      if(value(owner)==='>'||value(owner)==='>>'){
        let level=value(owner)==='>>'?2:1;
        while(--owner>=statementStart&&level){const t=value(owner);if(t==='>')level++;if(t==='>>')level+=2;if(t==='<')level--;}
      }
      if(tokens[owner]?.type!=='word')break;
      qualified=value(owner)+'::'+qualified;begin=owner;
    }
    if(['.','->','=','return','throw','new','delete'].includes(value(begin-1)))return null;
    const prefix=tokens.slice(statementStart,begin).map(t=>t.text);
    if(prefix.some(t=>controls.has(t)&&t!=='decltype'&&t!=='requires')||prefix.includes('=')
      &&!prefix.includes('template')||prefix.includes('typedef')||prefix.includes('using'))return null;
    const owner=qualified.split('::').at(-2)||scopes.at(-1)?.name?.split('::').at(-1);
    if(begin===statementStart&&!symbol.startsWith('operator')&&symbol.replace(/^~/,'')!==owner)return null;
    const scope=scopes.map(s=>s.name).filter(Boolean).join('::');
    if(scope&&!qualified.startsWith(scope+'::'))qualified=scope+'::'+qualified;
    return {name:symbol,qualifiedName:qualified,line:tokens[end].line};
  }
  function bodyAfter(close){
    let trailing=false,angle=0;
    for(let j=close+1;j<tokens.length;j++){
      const s=value(j);
      if(s==='{')return j;
      if(s===':' ){
        // A constructor's braced member initializer is separate from its function body.
        for(j++;j<tokens.length;){
          const start=j;
          while(tokens[j]&&!['(','{',';',')','}'].includes(value(j)))j++;
          if(j===start||!['(','{'].includes(value(j))||!matching.has(j))return -1;
          j=matching.get(j)+1;
          if(value(j)==='...')j++;
          if(value(j)===','){j++;continue;}
          return value(j)==='{'?j:-1;
        }
      }
      if(s==='('||s==='['){if(!matching.has(j))return -1;j=matching.get(j);continue;}
      if(s==='->'||s==='requires'){
        if(s==='requires'&&value(j+1)==='requires')return -1;
        trailing=true;continue;
      }
      if(trailing){
        if(s==='<'){angle++;continue;}
        if(s==='>'||s==='>>'){angle=Math.max(0,angle-(s==='>>'?2:1));continue;}
        if(s===','&&angle)continue;
      }
      if(['=',',',';',')','}',']'].includes(s))return -1;
      if(tokens[j].type==='word'&&!['const','volatile','override','final','noexcept','throw','try','requires','mutable','constexpr'].includes(s)){
        // Words can follow a trailing return type or constraint, but never a bare call.
        if(!trailing)return -1;
      }
    }
    return -1;
  }
  let start=0;
  for(let i=0;i<tokens.length;i++){
    const t=value(i);
    if(t===';'||t==='}'){
      if(t==='}')while(scopes.length&&scopes.at(-1).end<=i)scopes.pop();
      start=i+1;continue;
    }
    if(t==='{'){
      const name=scopeName(start,i);
      if(name)scopes.push({name,end:matching.get(i)??tokens.length});
      start=i+1;continue;
    }
    if(t!=='('||!matching.has(i))continue;
    const close=matching.get(i),name=functionName(i,start);
    if(!name)continue;
    const body=bodyAfter(close),end=matching.get(body);
    if(body<0||end===undefined)continue;
    out.push({...name,startLine:tokens[start]?.line??name.line,endLine:tokens[end].line});
    i=end;start=end+1;
  }
  return out;
}

export function createSourceCodeModel(file={}){
  const code=typeof file.code==='string'?file.code:'',firstLine=Number.isInteger(file.startLine)&&file.startLine>0?file.startLine:1;
  const lines=splitSource(code,firstLine),syntax=tokenize(code,lines);
  return {firstLine,lastLine:lines.at(-1).number,lines,outline:parseOutline(syntax)};
}
export function findSourceMatches(model,query,{caseSensitive=true}={}){
  if(typeof query!=='string'||!query||/[\r\n]/.test(query))return [];
  const escaped=query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const pattern=new RegExp(escaped,caseSensitive?'gu':'giu'),out=[];
  for(const line of model.lines){
    for(const match of line.text.matchAll(pattern))out.push({line:line.number,start:match.index,end:match.index+match[0].length});
  }
  return out;
}
export function renderSourceLine(line,{matches=[],activeMatch=null}={}){
  const parts=[];
  const hits=matches.filter(m=>m.line===line.number&&Number.isInteger(m.start)&&Number.isInteger(m.end)&&
    m.start>=0&&m.end<=line.text.length&&m.start<m.end).sort((a,b)=>a.start-b.start);
  let cursor=0,tokenIndex=0;
  function span(end){
    while(cursor<end){
      while(line.tokens[tokenIndex]&&line.tokens[tokenIndex].end<=cursor)tokenIndex++;
      const token=line.tokens[tokenIndex],inside=token&&token.start<=cursor;
      const stop=Math.min(end,token?(inside?token.end:token.start):end);
      const escaped=escapeHtml(line.text.slice(cursor,stop));
      parts.push(inside?'<span class="sv-'+token.kind+'">'+escaped+'</span>':escaped);cursor=stop;
    }
  }
  for(const hit of hits){
    if(hit.start<cursor)continue;
    span(hit.start);
    const active=activeMatch?.line===hit.line&&activeMatch.start===hit.start&&activeMatch.end===hit.end;
    parts.push('<mark class="sv-find-hit'+(active?' sv-find-current':'')+'" data-start="'+hit.start+'">');
    span(hit.end);parts.push('</mark>');
  }
  span(line.text.length);return parts.join('');
}
export function copySourceRange(model,startLine,endLine=startLine){
  if(!Number.isInteger(startLine)||!Number.isInteger(endLine))return '';
  const first=Math.max(model.firstLine,Math.min(startLine,endLine)),last=Math.min(model.lastLine,Math.max(startLine,endLine));
  if(first>last)return '';
  return model.lines.slice(first-model.firstLine,last-model.firstLine+1).map(l=>l.text+l.eol).join('');
}
