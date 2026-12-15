(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.QuestionInboxCore=api;})(globalThis,function(){
  'use strict';
  const time=v=>Number.isFinite(Date.parse(v))?Date.parse(v):0;
  // 같은 보관함을 쓰더라도 개별 문제와 풀이 기록은 질문·답장 목록에 섞지 않는다.
  function isPenRecord(row){
    if (!row || /^pen_/i.test(row.card||'') || row.type==='개별 문제') return true;
    const t=String(row.rawText||row.text||row.답||'').trim();
    if (/^[^가-힣\s]{0,8}\s*개별풀이(?:\s|$)/u.test(t)) return true;
    // 이전 형식의 정적 답변은 카드 번호와 유형이 빠질 수 있다.
    return t.startsWith('{') && /"key"\s*:/.test(t) && /"title"\s*:/.test(t) && /"at"\s*:/.test(t);
  }
  const clean=v=>String(v||'').replace(/\s*\[카드:[^\]]+\]\s*$/,'').replace(/^🙋(?:자유)?질문(?:사진)?\s*[—-]?\s*/,'').trim();
  const answerId=v=>(String(v||'').match(/^\[질문ID:(q-[a-f0-9]{16})\]\r?\n/)||[])[1]||'';
  const answerText=v=>String(v||'').replace(/^\[질문ID:q-[a-f0-9]{16}\]\r?\n/,'');
  function questionId(q){
    const value=String(q.at||'').trim()+'\n'+String(q.rawText??q.text??'').trim();
    let a=2166136261,b=3339675911;
    for(const ch of value){a=Math.imul(a^ch.codePointAt(0),16777619)>>>0;b=Math.imul(b^ch.codePointAt(0),2246822519)>>>0;}
    return 'q-'+a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0');
  }
  function tagAnswer(id,text){return /^q-[a-f0-9]{16}$/.test(id)?`[질문ID:${id}]\n${answerText(text)}`:String(text||'');}
  function replyId(r){return 'r-'+questionId({at:r.at,text:r.text??r.답??''}).slice(2);}
  function coalesceQuestions(questions){
    questions=questions.filter(q=>!isPenRecord(q));
    const photoOnly=q=>/^🙋(?:자유)?질문사진\s/.test(String(q.text||''));
    const body=q=>clean(q.text).replace(/\s*(?:\[사진\]|📷)\s*$/,'').replace(/[「」]/g,'').replace(/\s+/g,' ').trim();
    const photos=questions.filter(photoOnly),texts=questions.filter(q=>!photoOnly(q)),used=new Set();
    const candidates=p=>texts.filter(q=>{
      const delta=time(q.at)-time(p.at),pb=body(p),qb=body(q);
      return /\[사진\]/.test(q.text||'')&&!!p.photo&&time(q.at)&&time(p.at)&&delta>=0&&delta<=120000&&pb&&
        (/^🙋자유질문/.test(p.text)===/^🙋자유질문/.test(q.text))&&(qb===pb||(String(clean(p.text).replace(/\s*📷\s*$/,'')).length>=120&&qb.startsWith(pb)));
    });
    const result=texts.map(q=>{
      const matches=photos.filter(p=>{const cs=candidates(p);return cs.length===1&&cs[0]===q;});
      if(matches.length!==1)return {...q};
      const p=matches[0];used.add(p);
      return {...q,photo:q.photo||p.photo,questionAliases:[...(q.questionAliases||[]),questionId(p)],photoRecord:p};
    });
    return result.concat(photos.filter(p=>!used.has(p)).map(p=>({...p})));
  }
  function build(cards,questions,replies){
    const groups=new Map();
    function identity(key,title){
      if(key==='free')return {id:'free',title:'자유질문 · 숙제 질문',card:cards.find(c=>c.key==='free')};
      const hash=String(key||'').split('.')[1];
      const matches=cards.filter(c=>c.key!=='free'&&((hash&&c.key.split('.')[1]===hash)||(!hash&&title&&c.title===title)));
      // A historical card may change position; only a unique match is safe.
      const card=matches.length===1&&(!title||matches[0].title===title)?matches[0]:null;
      return {id:card?.key||key||'type:'+title,title:title||card?.title||'이전 질문',card};
    }
    function get(key,title){const meta=identity(key,title);if(!groups.has(meta.id))groups.set(meta.id,{...meta,questions:[],replies:[]});return groups.get(meta.id);}
    questions.forEach((q,i)=>{
      if(isPenRecord(q))return;
      const raw=String(q.text||''),key=(raw.match(/\[카드:([^\]]+)\]/)||[])[1]||(/^🙋자유질문/.test(raw)?'free':'');
      const title=(raw.match(/「([^」]+)」/)||[])[1]||'';
      const g=get(key||(!title?'unlinked:'+i:''),title);
      g.questions.push({...q,rawText:raw,text:clean(raw),kind:'question'});
    });
    [...cards.flatMap(c=>(c.replies||[]).filter(r=>!isPenRecord(r)).map(r=>({card:c.key,type:c.key==='free'?'':c.title,text:r.답,at:r.at}))),...replies].forEach(r=>{
      if(isPenRecord(r)||!r.text)return;
      const g=get(r.card,r.type),stamp=time(r.at);
      if(!g.replies.some(x=>x.text===r.text&&(time(x.at)===stamp||String(x.at).slice(0,10)===String(r.at).slice(0,10))))g.replies.push({...r,kind:'reply'});
    });
    return [...groups.values()].map(g=>{
      g.questions.sort((a,b)=>time(a.at)-time(b.at));g.replies.sort((a,b)=>time(a.at)-time(b.at));
      const q=g.questions.at(-1),r=g.replies.at(-1);
      g.waiting=!!q&&(!r||(time(q.at)>0&&time(r.at)>0&&time(q.at)>time(r.at)));
      g.updated=Math.max(time(q?.at),time(r?.at));
      g.preview=clean(q?.text||answerText(r?.text)).replace(/(?:✍IMG|🎬VIDEO)\s+\S+/g,'').replace(/https?:\/\/\S+/g,'첨부 자료');
      return g;
    }).sort((a,b)=>b.updated-a.updated);
  }
  function problems(cards,questions,replies,links={}){
    const grouped=build(cards,coalesceQuestions(questions),replies),rows=[],byId=new Map(),unlinked=[];
    grouped.forEach(g=>g.questions.forEach(q=>{
      const id=questionId(q);if(byId.has(id))return;
      const key=(q.rawText.match(/\[카드:([^\]]+)\]/)||[])[1]||(g.id==='free'?'free':g.card?.key||g.id);
      const row={...g,id,groupId:g.id,questions:[q],replies:[],replyKey:key,question:q,updated:time(q.at),unlinked:false,uncertain:false};
      byId.set(id,row);(q.questionAliases||[]).forEach(alias=>byId.set(alias,row));rows.push(row);
    }));
    grouped.forEach(g=>{
      const own=rows.filter(r=>r.groupId===g.id),loose=[];
      g.replies.forEach(r=>{
        const explicit=answerId(r.text),reviewed=links[replyId(r)],ids=explicit?[explicit]:Array.isArray(reviewed)?reviewed:[];
        if(ids.length){
          const targets=[...new Set(ids.map(id=>byId.get(id)))];
          if(targets.every(Boolean)){targets.forEach(target=>{if(!target.replies.some(old=>replyId(old)===replyId(r)))target.replies.push(r);});return;}
          loose.push(r);return;
        }
        // Historical answers have only a card/type key. Never guess between multiple questions.
        const eligible=own.filter(q=>time(q.question.at)&&time(r.at)&&time(q.question.at)<=time(r.at));
        const only=eligible.length===1?eligible[0]:null;
        if(only){only.replies.push(r);return;}
        loose.push(r);
      });
      if(loose.length){
        own.filter(r=>!r.replies.length).forEach(r=>r.uncertain=true);
        unlinked.push({...g,id:'unlinked:'+g.id,questions:[],replies:loose,unlinked:true,waiting:false,updated:Math.max(...loose.map(r=>time(r.at)))});
      }
    });
    rows.forEach(r=>{r.replies.sort((a,b)=>time(a.at)-time(b.at));r.waiting=!r.replies.length&&!r.uncertain;r.updated=Math.max(r.updated,...r.replies.map(a=>time(a.at)));});
    return {items:rows.sort((a,b)=>b.updated-a.updated),unlinked:unlinked.sort((a,b)=>b.updated-a.updated)};
  }
  return {build,problems,coalesceQuestions,isPenRecord,time,clean,questionId,replyId,answerId,answerText,tagAnswer};
});
