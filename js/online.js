/*The access key and online context exist only in this page's memory. */
(() => {
  'use strict';
  const slot='cybertron.oauth.v1', api='https://openrouter.ai/api/v1/';
  let token='', conversation=[], generation=0, authTask;
  const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const nonce=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
  const callback=()=>location.origin+location.pathname;
  const supported=()=>window.isSecureContext && (location.protocol==='https:' || ['localhost','127.0.0.1'].includes(location.hostname)) && !!window.crypto?.subtle;
  async function connect(){
    if(!supported())throw Error('https');
    const verifier=nonce(), state=nonce();
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
    sessionStorage.setItem(slot,JSON.stringify({verifier,state,path:location.pathname,expires:Date.now()+600000}));
    const params=new URLSearchParams({callback_url:callback(),code_challenge:encode(new Uint8Array(digest)),
      code_challenge_method:'S256',state,key_label:'Cybertron OS',expiration:'1-hour'});
    location.assign('https://openrouter.ai/auth?'+params);
  }
  // Only surface response text. Never display raw provider errors, reasoning or auth payloads.
  function problem(code,wait=0) {
    const err=new Error(String(code));
    err.retryAfter=wait;
    return err;
  }
  function waitTime(response){
    const header=response.headers?.get('Retry-After');
    if(!header)return 0;
    const seconds=Number(header);
    return Math.max(0,Number.isFinite(seconds)?seconds*1000:(Date.parse(header)||0)-Date.now());
  }
  function failure(body,status,delay=0){
    const source=body?.error||body?.choices?.[0]?.error||{};
    const code=Number(source.code)||status||502;
    const type=source.metadata?.error_type;
    const msg=String(source.message||'');
    if(code===404 && /privacy|data policy|data collection/i.test(msg))return problem('privacy');
    if(type==='context_length_exceeded')return problem('context');
    if(type==='max_tokens_exceeded')return problem('length');
    if(type==='provider_unavailable')return problem('502',delay);
    return problem(code,delay);
  }
  async function post(path,body,signal,key){
    const headers={'Content-Type':'application/json'};
    if(key)headers.Authorization='Bearer '+key;
    let response;
    try{
      response=await fetch(api+path,{method:'POST',headers,body:JSON.stringify(body),
        mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});
    }catch{throw problem(signal.aborted?'abort':'network');}
    if(!response.ok){
      const error=await response.json?.().catch(()=>null);
      throw failure(error,response.status,waitTime(response));
    }
    if(body.stream && response.body?.getReader && /text\/event-stream/i.test(response.headers?.get('content-type')||''))return response;
    let data;
    try{data=await response.json();}catch{throw problem('invalid');}
    if(data?.error)throw failure(data,null,waitTime(response));
    return data;
  }
  const params=new URLSearchParams(location.search);
  const returning=params.has('code')||params.has('error');
  if(returning)window.history.replaceState(null,'',location.pathname+'#comms');
  async function finish(){
    if(!returning)return false;
    const pending=JSON.parse(sessionStorage.getItem(slot)||'null');
    sessionStorage.removeItem(slot);
    if(!supported() || !pending || pending.path!==location.pathname || pending.expires<Date.now() ||
        !params.get('code') || !params.get('state') || params.get('state')!==pending.state)throw Error('state');
    authTask=new AbortController();
    const timeout=setTimeout(()=>authTask.abort(),18000);
    try{
      const data=await post('auth/keys',{code:params.get('code'),code_verifier:pending.verifier,code_challenge_method:'S256'},authTask.signal);
      if(!data.key || typeof data.key!=='string' || authTask.signal.aborted)throw Error('auth');
      token=data.key;
      return true;
    }finally{clearTimeout(timeout);authTask=null;}
  }
  function clear(){generation++;conversation=[];}
  function disconnect(){authTask?.abort();token='';blockedUntil=0;clear();}
  function contentOf(value){
    if(typeof value==='string')return value;
    if(!Array.isArray(value))return '';
    return value.filter(p=>p && ['text','output_text'].includes(p.type)&&typeof p.text==='string').map(p=>p.text).join('');
  }

  async function readAnswer(data,notify,signal){
    let text='',finish='',done=false;
    function consume(event){
      const choice=event?.choices?.[0];
      if(event?.error || choice?.error || choice?.finish_reason==='error')throw failure(event);
      if(!choice)return;
      if(choice.finish_reason)finish=choice.finish_reason;
      if(finish==='content_filter'||choice.message?.refusal||choice.delta?.refusal)throw problem('refused');
      const part=contentOf((choice.delta||choice.message)?.content);
      if(part){
        text+=part;
        if(text.length>6000){text=text.slice(0,6000);finish='length';done=true;}
        if(text.trim())notify(text);
      }
    }
    if(data?.body?.getReader){
      const reader=data.body.getReader(),decoder=new TextDecoder();
      let pending='';
      function line(str){
        const clean=str.trim();
        if(!clean.startsWith('data:'))return;
        const payload=clean.slice(5).trim();
        if(!payload)return;
        if(payload==='[DONE]'){done=true;return;}
        let event;
        try{event=JSON.parse(payload);}catch{throw problem('invalid');}
        consume(event);
      }
      try{
        while(!done){
          const chunk=await reader.read();
          if(signal.aborted)throw problem('abort');
          pending+=decoder.decode(chunk.value,{stream:!chunk.done});
          const lines=pending.split('\n');pending=lines.pop();
          for(const row of lines){line(row);if(done)break;}
          if(chunk.done){if(!done&&pending)line(pending);break;}
          if(pending.length>262144)throw problem('invalid');
        }
        if(!done && !finish && text.trim())throw problem('interrupted');
      }finally{reader.cancel().catch(()=>{});}
    }else consume(data);
    if(!text.trim())throw problem(finish==='length'?'length':'empty');
    if(finish==='length')throw problem('length');
    return text.trim();
  }

  function delay(ms,signal){
    return new Promise((resolve,reject)=>{
      if(signal.aborted){reject(problem('abort'));return;}
      const cancel=()=>{clearTimeout(timer);reject(problem('abort'));};
      const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);
      signal.addEventListener('abort',cancel,{once:true});
    });
  }
  let blockedUntil=0;
  async function ask(system,question,signal,onText=()=>{},onRetry=()=>{}){
    if(!token)throw problem('401');
    if(Date.now()<blockedUntil)throw problem('429',blockedUntil-Date.now());
    const seq=generation,current={role:'user',content:question};
    const messages=[{role:'system',content:system},...conversation,current];
    let displayed=false;
    for(let attempt=0;attempt<2;attempt++){
      if(seq!==generation||signal.aborted||!token)throw problem('abort');
      try{
        const data=await post('chat/completions',{
          model:'openrouter/free',
          provider:{max_price:{prompt:0,completion:0,request:0}},
          messages,max_tokens:attempt?3072:1536,stream:attempt===0
        },signal,token);
        const answer=await readAnswer(data,text=>{
          if(signal.aborted||seq!==generation)throw problem('abort');
          displayed=true;onText(text);
        },signal);
        if(seq!==generation||signal.aborted)throw problem('abort');
        conversation=[...conversation,current,{role:'assistant',content:answer.slice(0,950)}].slice(-6);
        return answer;
      }catch(error){
        if(signal.aborted||seq!==generation)throw problem('abort');
        if(error.message==='429'||error.retryAfter>6000){
          blockedUntil=Date.now()+(error.retryAfter||0);
          throw error;
        }
        // One bounded retry without streaming. Never switch model, provider or payment tier.
        if(displayed||attempt||!['empty','invalid','length','502','503','504'].includes(error.message))throw error;
        const pause=Math.max(1500,error.retryAfter||0);
        onRetry(error.message,pause);
        await delay(pause,signal);
      }
    }
  }
  window.addEventListener('pagehide',disconnect);
  window.cyberOnline=Object.freeze({connect,finish,ask,disconnect,clear,returning,connected:()=>!!token});
})();
