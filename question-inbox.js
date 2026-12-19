/* Each question owns its answer area. Existing upload, pen and send paths are reused. */
(() => {
  'use strict';
  let panel,entry,filter='all',search='',questions=[],replies=[],busy=false,loaded=false,error='',visible=false,openedOnce=false;
  const opened=new Set(),composers=new Map(),C=window.QuestionInboxCore;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function cards(){const d=window.ME_DATA?.[SID]||{};return [...(d.오답||[]).map((o,i)=>({...o,id:'t'+i})),...(d.복습대기||[]).map((o,i)=>({...o,id:'w'+i}))].map(o=>({key:ckey(o.id,o.유형),id:'card_'+o.id,title:o.유형,replies:o.답변||[]})).concat({key:'free',id:'card_free',title:'자유질문 · 숙제 질문',replies:d.자유답변||[]});}
  const data=()=>C.problems(cards(),questions,replies,window.QUESTION_INBOX_LINKS?.replies||{});
  const fresh=r=>!TEACHER&&isFresh(r.at)&&!seenGet().includes(replySig(r.text,r.at));
  const status=g=>g.replies.length?(g.replies.some(fresh)?'새 답변':'답변 있음'):g.uncertain?'연결 확인 필요':'답변 대기';
  function mount(){
    if(typeof SID==='undefined'||!SID||!window.ME_DATA?.[SID]||window.ME_DATA[SID].닫힘||!C)return false;
    if(panel)return panel.isConnected;
    const app=document.getElementById('app');if(!app)return false;
    panel=document.createElement('section');panel.id='question-inbox';panel.hidden=true;panel.setAttribute('aria-label','문제별 질문과 답변');app.before(panel);
    entry=document.createElement('button');entry.className='qi-entry';entry.innerHTML=icon('message')+'문제별 질문 · 답변 확인'+icon('next');entry.onclick=()=>{const nav=document.querySelector('#student-home-nav [data-tab="questions"]');if(nav)nav.click();else setVisible(true);};app.before(entry);
    new MutationObserver(()=>{entry.hidden=app.hidden||visible;}).observe(app,{attributes:true,attributeFilter:['hidden']});
    panel.addEventListener('click',onClick);
    panel.addEventListener('input',e=>{if(e.target.id==='qi-search'){search=e.target.value;drawBody();}});
    panel.addEventListener('toggle',e=>{const el=e.target;if(el.matches('details[data-question]')){if(el.open)opened.add(el.dataset.question);else opened.delete(el.dataset.question);}},true);
    return true;
  }
  function setVisible(on){
    if(!mount())return false;const wasVisible=visible;visible=on;panel.hidden=!on;document.body.classList.toggle('question-inbox-open',on);entry.hidden=on||document.getElementById('app').hidden;
    if(on){document.getElementById('app').hidden=true;draw();if((!loaded||!wasVisible)&&!busy)refresh();}return true;
  }
  function showVideos(){
    if(typeof SID==='undefined'||!SID||!window.ME_DATA?.[SID]||window.ME_DATA[SID].닫힘)return false;
    filter='video';search='';
    if(!setVisible(true))return false;
    panel.scrollIntoView({block:'start'});
    return true;
  }
  const paths={
    message:'M6 18H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-8l-5 4z M7 9h10 M7 13h6',
    plus:'M5 12h14M12 5v14', search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6', back:'M10 5l-7 7 7 7M3 12h18',
    down:'M6 9l6 6 6-6', next:'M9 6l6 6-6 6', check:'M4 13l5 5L20 6',
    play:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M10 8.5l5 3.5-5 3.5z'
  };
  function icon(name){
    return `<svg class="qi-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
  }
  function draw(){
    panel.innerHTML=`<header class="qi-heading">
      <div><h1>문제별 질문과 답변</h1><p>궁금했던 문제와 선생님의 풀이를 다시 볼 수 있어요.</p></div>
      <button data-qi="ask" class="qi-primary">${icon('plus')}새 질문 하기</button>
    </header>
    <div class="qi-controls">
      <label class="qi-search" for="qi-search">${icon('search')}
        <input id="qi-search" type="search" aria-label="질문과 답변 검색" placeholder="질문, 유형, 풀이 제목 검색" value="${esc(search)}">
      </label>
      <button data-qi="refresh" ${busy?'disabled':''}>${icon('refresh')}${busy?'불러오는 중…':'새로고침'}</button>
      <button data-qi="back">${icon('back')}오답노트로</button>
    </div><div id="qi-body"></div>`;
    drawBody();
  }
  // 개인 문제용 영상은 C.problems에서 제외된다. 질문 번호가 없는 수업 영상도 포함한다.
  function videoKey(r){
    const text=C.answerText(r.text).replace(/✍IMG\s+https?:\/\/\S+/g,'');
    const id=text.match(/🎬VIDEO ([\w-]{10,200})/);
    if(id)return 'private:'+id[1];
    const url=text.match(/https?:\/\/[^\s"'<>]+/)?.[0];
    if(!url)return '';
    const drive=url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
    if(drive)return 'drive:'+drive[1];
    return /🎬|영상|동영상/.test(text)||/youtu\.be\/|youtube\.com\/|[.](mp4|webm)([?#]|$)/i.test(url)?url:'';
  }
  function videoRows(groups){
    const videos=new Map();
    for(const g of groups)for(const r of g.replies){
      const key=videoKey(r);
      if(key&&(!videos.has(key)||C.time(r.at)>C.time(videos.get(key).r.at)))videos.set(key,{g,r});
    }
    return [...videos.values()].sort((a,b)=>C.time(b.r.at)-C.time(a.r.at));
  }
  function empty(message){
    const title=busy?'최근 기록을 확인하고 있어요':error?'기록을 확인하지 못했어요':message;
    const help=busy?'':error?'새로고침을 눌러 다시 확인해 주세요.':search.trim()?'다른 검색어로 찾아보세요.':'';
    return `<div class="qi-empty">${icon(filter==='video'?'play':'message')}<h2>${title}</h2>${help?`<p>${help}</p>`:''}</div>`;
  }
  function videoList(rows){
    if(!rows.length)return empty(search.trim()?'검색한 풀이 영상이 없어요':'아직 받은 풀이 영상이 없어요');
    return `<section class="qi-video-list" aria-label="선생님 풀이 영상">${rows.map(({g,r})=>
      `<article class="qi-video-card card">
        ${answerList({replies:[r]},true)}
        ${g.question?`<details class="qi-related"><summary>관련 질문 보기</summary>
          <div class="qi-message">${esc(g.question.text)}</div>${window.QuestionPhoto?.html(g.question)||''}</details>`:''}
      </article>`
    ).join('')}</section>`;
  }
  function separate(groups,expand){
    if(!groups.length)return '';
    return `<section class="qi-unlinked"><h2>따로 받은 답변 <span>${groups.reduce((n,g)=>n+g.replies.length,0)}</span></h2>
      <p>수업 중 받은 풀이와 어떤 질문의 답인지 확인이 필요한 기록이에요.</p>
      ${groups.map((g,i)=>`<details class="qi-old-answer" ${expand&&!i?'open':''}>
        <summary>${esc(g.title)} · 답변 ${g.replies.length}개</summary>${answerList(g)}
      </details>`).join('')}</section>`;
  }
  function drawBody(){
    const {items,unlinked}=data(),query=search.trim().toLocaleLowerCase();
    const videos=videoRows([...items,...unlinked]);
    const matches=(g,answers)=>!query||[g.title,...g.questions.map(q=>q.text),
      ...answers.map(r=>C.answerText(r.text).replace(/🎬VIDEO [\w-]+/g,''))].join(' ').toLocaleLowerCase().includes(query);
    const counts={all:items.length,video:videos.length,new:items.filter(g=>g.replies.some(fresh)).length,
      answered:items.filter(g=>g.replies.length).length,waiting:items.filter(g=>g.waiting).length,uncertain:items.filter(g=>g.uncertain).length};
    const shown=items.filter(g=>(filter==='all'||filter==='new'&&g.replies.some(fresh)||filter==='answered'&&g.replies.length||
      filter==='waiting'&&g.waiting||filter==='uncertain'&&g.uncertain)&&matches(g,g.replies));
    const loose=filter==='all'||filter==='uncertain'?unlinked.filter(g=>matches(g,g.replies)):[];
    if(!openedOnce&&shown.length){opened.add((shown.find(g=>g.replies.some(fresh))||shown[0]).id);openedOnce=true;}
    const filters=[['all','전체 문제'],['video','풀이 영상'],['new','새 답변'],['answered','답변 있음'],['waiting','답변 대기'],
      ...(counts.uncertain?[['uncertain','연결 확인']]:[])];
    const list=filter==='video'?videoList(videos.filter(({g,r})=>matches(g,[r]))):
      `<div class="qi-problem-list">${shown.map((g,i)=>problem(g,i)).join('')||
        (loose.length?'':empty(query||filter!=='all'?'조건에 맞는 문제가 없어요':'아직 질문 기록이 없어요'))}</div>${separate(loose,!shown.length)}`;
    const info=error?esc(error):busy?'최근 질문과 답변을 확인하고 있어요.':IS_DEMO?'미리보기 · 실제 질문을 보내지 않아요.':
      filter==='video'&&videos.length?'최근에 받은 풀이 영상부터 보여 드려요.':'';
    panel.querySelector('#qi-body').innerHTML=`<div class="qi-filters" aria-label="문제 필터">
      ${filters.map(([id,label])=>`<button data-qi="filter" data-filter="${id}" aria-pressed="${filter===id}">${id==='video'?icon('play'):''}${label} <b>${counts[id]}</b></button>`).join('')}
      </div><p class="qi-load" role="status">${info}</p>${list}`;
    composers.forEach((host,id)=>{const slot=panel.querySelector(`[data-composer="${id}"]`);if(slot)slot.append(host);});
    if(window.renderMathInElement)renderMathInElement(panel.querySelector('#qi-body'),{delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],throwOnError:false});
  }
  function problem(g,i){
    const q=g.question,has=g.replies.length>0,tone=has?(g.replies.some(fresh)?'qi-new':'qi-answered'):g.uncertain?'qi-check':'qi-wait';
    return `<details class="qi-problem card ${has?'has-answer':''}" data-question="${g.id}" ${opened.has(g.id)?'open':''}><summary><span class="qi-number">질문 ${String(i+1).padStart(2,'0')}</span><span class="qi-problem-title"><strong>${esc(window.QUESTION_INBOX_LINKS?.labels?.[g.id]||q.text.replace(/^「[^」]*」\s*[—-]?\s*/,'')||g.title)}</strong><span>${esc(g.title)} · ${esc(fmtAt(q.at))}</span></span><span class="qi-problem-state">${g.replies.some(videoKey)?`<span class="qi-has-video">${icon('play')}영상</span>`:''}<span class="qi-status ${tone}">${status(g)}</span><b>${has?`답변 ${g.replies.length}개 보기`:g.uncertain?'이전 답변 확인':'질문 내용 보기'} <span class="qi-chevron" aria-hidden="true">${icon('down')}</span></b></span></summary><div class="qi-problem-body"><div class="qi-question"><div class="qi-question-label">내가 질문한 문제</div><div class="qi-message">${esc(q.text)}</div>${window.QuestionPhoto?.html(q)||''}${g.card?`<button data-qi="original" data-id="${g.id}" class="qi-context">${g.card.key==='free'?'이어서 질문하기':'관련 오답 카드 보기'} ${icon('next')}</button>`:''}</div><section class="qi-inline-answers" aria-label="이 문제의 답변"><h3>선생님 답변 <span>${g.replies.length}</span></h3>${has?answerList(g):g.uncertain?'<div class="qi-uncertain"><b>이전 답변의 문제 연결을 확인하고 있어요</b><p>아래 ‘따로 받은 답변’에서 기존 답변을 볼 수 있어요.</p></div>':'<div class="qi-waiting"><b>아직 이 문제의 답변이 없어요</b><p>선생님이 답하면 이 자리에 표시돼요.</p></div>'}</section>${TEACHER?`<button class="qi-primary" data-qi="reply-question" data-id="${g.id}">이 문제에 답하기</button><div data-composer="${g.id}"></div>`:''}</div></details>`;
  }
  function answerList(g,video=false){
    return [...g.replies].reverse().map(r=>{
      const sig=replySig(r.text,r.at),unread=fresh(r);
      return `<div class="reply qi-reply" data-sig="${sig}">
        <div class="rh"><b>${video?icon('play')+'선생님 풀이':'선생님 답변'}</b>
          ${unread?'<span class="qi-status qi-new">새 답변</span>':''}<time>${esc(fmtAt(r.at))}</time>
        </div>${replyBody(r.text)}
        ${!TEACHER?`<button class="qi-read" data-qi="read" data-sig="${sig}">${icon('check')}${unread?'이 답변 읽음으로 표시':'확인한 답변'}</button>`:''}
      </div>`;
    }).join('');
  }
  async function refresh(){
    if(busy)return;if(IS_DEMO||!QPHOTO||SID.length<12){loaded=true;draw();return;}
    busy=true;error='';draw();
    const result=await Promise.allSettled(['questions','replies'].map(async mode=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{const r=await fetch(QPHOTO+'?t='+encodeURIComponent(SID)+'&mode='+mode+'&_='+Date.now(),{signal:controller.signal});if(!r.ok)throw new Error('HTTP');const j=await r.json();if(!Array.isArray(j[mode]))throw new Error('shape');return j[mode];}finally{clearTimeout(timer);}}));
    if(result[0].status==='fulfilled')questions=result[0].value;if(result[1].status==='fulfilled')replies=result[1].value;
    error=result.some(r=>r.status==='rejected')?'최근 기록 일부를 불러오지 못했어요. 보관된 답변을 먼저 보여드려요. 새로고침해 주세요.':'';
    busy=false;loaded=!error;if(visible)draw();
  }
  function original(id,ask=false){
    setVisible(false);const nav=document.querySelector('#student-home-nav [data-tab="notebook"]');if(nav)nav.click();
    document.getElementById('app').hidden=false;entry.hidden=false;const el=document.getElementById(id);if(!el)return;
    if(TEACHER&&!el.querySelector('.tbox')){const c=cards().find(c=>c.id===id);if(c)teacherTools(el,c.key.split('.')[0],c.key.split('.')[1]||'');}
    if(ask&&!TEACHER&&!IS_DEMO)askOpen(id.replace(/^card_/,''));window.nbReveal?.(el,false);el.scrollIntoView({block:'start',behavior:'smooth'});if(typeof markNew==='function')markNew();
  }
  function compose(id){
    if(!TEACHER)return;const g=data().items.find(g=>g.id===id);if(!g)return;
    const slot=panel.querySelector(`[data-composer="${id}"]`);if(!slot)return;
    let host=composers.get(id);
    if(!host){const key=/^(?:free|[tw]\d+\.[a-f0-9]{4})$/.test(g.replyKey)?g.replyKey:'free';host=document.createElement('div');host.className='qi-composer card';host.id='qi-compose-'+id;host.innerHTML=`<span class="badge">${esc(g.title)}</span>`;slot.append(host);composers.set(id,host);teacherTools(host,key,'',{...g.question,text:g.question.rawText,card:key,type:g.title});}
    else slot.append(host);
    host.querySelector('textarea')?.focus();
  }
  function bindReply(cid,id){
    if(!TEACHER||!/^q-[a-f0-9]{16}$/.test(id))return;
    const host=document.getElementById(cid),q=host?.querySelector(`[data-qi-question="${id}"]`);if(!q)return;
    host.dataset.questionId=id;
    host.querySelectorAll('[data-qi-question]').forEach(el=>el.classList.toggle('qi-selected-question',el===q));
    let label=host.querySelector('.qi-reply-target');
    const ta=document.getElementById('tr_'+cid);if(!label&&ta){label=document.createElement('p');label.className='qi-reply-target';ta.before(label);}
    if(label)label.textContent='선택한 질문에 답변합니다: '+q.querySelector('.qi-question-copy').textContent.trim();
    if(ta){ta.maxLength=1900;ta.focus();}
  }
  function onClick(e){
    const b=e.target.closest('[data-qi]');if(!b||b.disabled)return;const action=b.dataset.qi;
    if(action==='filter'){filter=b.dataset.filter;drawBody();panel.querySelector(`[data-filter="${filter}"]`)?.focus();}
    else if(action==='refresh')refresh();
    else if(action==='ask')original('card_free',true);
    else if(action==='back'){setVisible(false);const nav=document.querySelector('#student-home-nav [data-tab="notebook"]');if(nav)nav.click();else{document.getElementById('app').hidden=false;entry.hidden=false;}}
    else if(action==='original'){const g=data().items.find(g=>g.id===b.dataset.id);if(g?.card)original(g.card.id,g.card.key==='free');}
    else if(action==='reply-question')compose(b.dataset.id);
    else if(action==='read'&&!TEACHER&&!IS_DEMO){const y=scrollY;seenAdd(b.dataset.sig);drawBody();window.scrollTo({top:y,behavior:'instant'});}
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-qi-bind]');if(b)bindReply(b.dataset.cid,b.dataset.qiBind);});
  window.QuestionInbox={setVisible,showVideos,refresh,original,bindReply};document.addEventListener('DOMContentLoaded',mount);
})();
