/* OAuth PKCE for a static site. Only a short-lived PKCE challenge is stored.
   The access key and online context exist only in this page's memory. */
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
  async function post(path,body,signal,key){
    const headers={'Content-Type':'application/json'};
    if(key)headers.Authorization='Bearer '+key;
    const response=await fetch(api+path,{method:'POST',headers,body:JSON.stringify(body),
      mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});
    if(!response.ok)throw Error(String(response.status));
    const data=await response.json();
    if(data.error)throw Error(String(data.error.code));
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
  function disconnect(){authTask?.abort();token='';clear();}
  async function ask(system,question,signal){
    if(!token)throw Error('401');
    const seq=generation;
    const current={role:'user',content:question};
    const data=await post('chat/completions',{
      model:'openrouter/free',provider:{max_price:{prompt:0,completion:0,request:0}},
      messages:[{role:'system',content:system},...conversation,current],
      max_tokens:420,stream:false
    },signal,token);
    const answer=data.choices?.[0]?.message?.content;
    if(typeof answer!=='string'||!answer.trim()||seq!==generation||signal.aborted)throw Error('empty');
    const content=answer.trim().slice(0,4000);
    conversation=[...conversation,current,{role:'assistant',content}].slice(-6);
    return content;
  }
  window.addEventListener('pagehide',disconnect);
  window.cyberOnline=Object.freeze({connect,finish,ask,disconnect,clear,returning,connected:()=>!!token});
})();
