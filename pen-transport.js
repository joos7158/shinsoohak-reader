/* 화면 펜 개별 문제. 개인 오답노트의 비공개 자료와 확인된 풀이만 사용한다. */
(() => {
 'use strict';
 const enc=new TextEncoder(), dec=new TextDecoder();
 const unpack=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const pack=a=>btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
 const stamp=()=>new Date(Date.now()+32400000).toISOString().slice(0,19).replace('T',' ');
 let opt, bank=new Map(), photos=new Map(), revision=0;
 function init(conf) {
   revision++;opt=null;bank.clear();photos.clear();
   if(!conf.enabled||!conf.sid||!conf.base||!conf.post)throw Error('학생 화면에서 다시 열어 주세요.');
   opt=conf;
 }
 async function fetchData(mode,id){
   const conf=opt;
   const url=new URL(conf.base,location.href);
   url.searchParams.set('mode',mode);url.searchParams.set('t',conf.sid);url.searchParams.set('_',Date.now());
   if(id)url.searchParams.set('id',id);
   const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),30000);
   try{
     const r=await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
     if(!r.ok||conf!==opt)throw Error('연결을 다시 확인해 주세요.');
     const j=await r.json();if(j.err||conf!==opt)throw Error('자료를 확인할 수 없습니다.');
     return j;
   }finally{clearTimeout(timer)}
 }
 async function photo(uid,file){
   const rev=revision;
   if(bank.get(uid)?.file!==file)throw Error();
   if(photos.has(uid))return photos.get(uid);
   const {video,mime}=await fetchData('replyVideo',file);
   if(!video||!/^video\/(webm|mp4)$/.test(mime)||rev!==revision)throw Error();
   const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';
   const src=URL.createObjectURL(new Blob([unpack(video)],{type:mime}));
   try{
     await new Promise((resolve,reject)=>{
        const t=setTimeout(()=>reject(Error('그림을 불러오지 못했습니다.')),14000);
        v.onloadeddata=()=>{clearTimeout(t);resolve()};v.onerror=()=>{clearTimeout(t);reject(Error())};v.src=src;v.load();
     });
     if(rev!==revision||v.videoWidth*v.videoHeight>6000000)throw Error();
     const c=document.createElement('canvas'); c.width=v.videoWidth;c.height=v.videoHeight;
     c.getContext('2d').drawImage(v,0,0);
     const data=c.toDataURL('image/png');
     if(photos.size>=5)photos.delete(photos.keys().next().value);
     photos.set(uid,data); return data;
   }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(src)}
 }
 function cryptoKey(key){return crypto.subtle.importKey('raw',unpack(key),{name:'AES-GCM'},false,['encrypt','decrypt'])}
 async function answers(){
    const q=(await fetchData('questions')).questions;
    if(!Array.isArray(q))throw Error();
    return q.map(r=>/^🙋개별풀이 ([a-f0-9]{32}) ([A-Za-z0-9_-]{45,2400})$/.exec(String(r.text||'').trim())).filter(Boolean);
 }
 async function list(){
   const rev=revision, cards=(await fetchData('replies')).replies;
   if(!Array.isArray(cards)||rev!==revision)throw Error();
   const next=new Map();
   for(const r of cards.slice().reverse()){
     const m=/^pen_([a-f0-9]{32})$/.exec(r.card), t=/^([^\n]+)\n🎬VIDEO ([a-zA-Z0-9_-]{10,200})$/.exec(r.text);
     if(!m||!t)continue;
     try{
       const info=JSON.parse(t[1]);if(!/^[A-Za-z0-9_-]{43}$/.test(info.key))continue;
       next.set(m[1],{...info,file:t[2]});
     }catch{}
   }
   if(next.size===0){bank=next;return []}
   const results=await answers();if(rev!==revision)throw Error();
   const seen=new Map();
   // 다시 읽어 확인한 암호문만 같은 기기에 보관한다. 서버의 최근 30건 밖으로 밀려도 기존 풀이를 지우지 않는다.
   let confirmed={};
   try{confirmed=JSON.parse(localStorage.getItem('pen-receipts-v1')||'{}')||{}}catch{}
   for(const uid of next.keys()){
     const prev=confirmed[uid];if(typeof prev==='string'&&prev.length<2400)results.unshift([null,uid,prev]);
   }
   for(const [,uid,s] of results.reverse()){
     if(!next.has(uid)||seen.has(uid))continue;
     try{
       const raw=unpack(s);
       const payload=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12),additionalData:enc.encode(uid)},await cryptoKey(next.get(uid).key),raw.slice(12));
       const a=JSON.parse(dec.decode(payload));if(['solved','helped','stuck'].includes(a.state)){
          seen.set(uid,a);confirmed[uid]=s;
       }
     }catch{}
   }
   if(rev!==revision)throw Error();bank=next;
   try{localStorage.setItem('pen-receipts-v1',JSON.stringify(Object.fromEntries(Object.entries(confirmed).slice(-100))))}catch{}
   return Array.from(next,([id,m])=>({id,title:m.title,note:m.note,at:m.at,fetchImage:()=>photo(id,m.file),result:seen.get(id)||null}));
 }
 async function send(uid,a){
   const conf=opt, entry=bank.get(uid);
   if(!entry||!['solved','stuck','helped'].includes(a.state))throw Error('문항을 다시 확인해 주세요.');
   const msg={state:a.state,at:stamp(),reason:String(a.reason||'').trim(),memo:String(a.memo||'').trim()};
   if((msg.state==='stuck'?!msg.reason:!msg.memo)||msg.reason.length>40||msg.memo.length>240)throw Error('풀이를 확인해 주세요.');
   const iv=crypto.getRandomValues(new Uint8Array(12)), key=await cryptoKey(entry.key);
   const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(uid)},key,enc.encode(JSON.stringify(msg)));
   const data=pack(new Uint8Array([...iv,...new Uint8Array(ct)]));
   if(conf!==opt)throw Error();
   await conf.post('🙋개별풀이 '+uid+' '+data);
   // 기존 기록 전송은 응답 본문을 볼 수 없다. 같은 학생의 장부에서 동일한 기록을 다시 읽어야 성공이다.
   for(const wait of [600,1600,3200]){
      await new Promise(r=>setTimeout(r,wait));
      if(conf!==opt)throw Error();
      if((await answers()).some(([,k,s])=>k===uid&&s===data))return {ok:true,at:msg.at};
   }
   throw Error('아직 저장을 확인하지 못했어요. 다시 확인해 주세요.');
 }
 window.PenApi={init,list,send};
})();
