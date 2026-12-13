const raw=process.env.DEEPSEEK_API_KEY||'';
const key=raw.trim().replace(/^Bearer\s+/i,'').replace(/^(['"])(.*)\1$/,'$2').trim();
if(!key || /\s|[^\x21-\x7e]/.test(key)){
 console.error('KEY_FORMAT_ERROR: key is empty or contains whitespace/non-ASCII characters.');process.exitCode=1;
}else{
 process.env.DEEPSEEK_API_KEY=key;
 let canStart=true;
 try{
 const r=await fetch('https://api.deepseek.com/models',{headers:{Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(5000)});
 console.log(`DeepSeek authentication check: HTTP ${r.status}`);
 if(r.ok){console.log('Authentication passed.');}
 else if(r.status===401){console.error('KEY_REJECTED: official API rejected this key. Run reset-ai.cmd to replace it.');canStart=false;process.exitCode=1;}
 else{console.warn('AI service check is temporarily unavailable. Starting local app; retry AI later.');}
 }catch{console.warn('AI network check failed. Your saved key is unchanged. Starting local app; retry AI when the network recovers.');}
 if(canStart){console.log('Starting local app.');await import('./local-server.mjs');}
}
