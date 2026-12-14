(() => {
  'use strict';
  const W=window.StarWorld;
  if (!W) return;
  function attach(api){
    api.invite=window.StarInvite;
    const {image,number}=api, key=api.key.replace('kingdom_stars_','kingdom_world_');
    function read(){try{return api.preview?null:localStorage.getItem(key);}catch{return null;}}
    let raw=read(), state=W.restore(raw,api.paid);
    let tab='shop', edit=null, timer, opener, temporary=false;
    const d=document.createElement('dialog');
    d.className='sk-palace';
    d.setAttribute('aria-label','나의 왕국 꾸미기');
    d.innerHTML=`<header class="sk-title">
      <button data-act="name" class="sk-rename">${image(13)}<span></span></button>
      <button data-act="earn" class="sk-purse">${image('star')}<b></b></button>
      <button data-act="night" class="sk-light"></button>
      <button data-act="close" class="sk-x" aria-label="왕국 닫기">×</button>
    </header>
    <div class="sk-body"><section class="sk-island">
      <div class="sk-map" aria-label="별빛 왕국 지도"></div>
      <div class="sk-tip" role="status"></div>
      <nav class="sk-dock" aria-label="왕국 메뉴"></nav>
    </section>
    <section class="sk-shelf" aria-label="꾸미기 도구"></section></div>`;
    document.body.append(d);
    const q=s=>d.querySelector(s),map=q('.sk-map'),shelf=q('.sk-shelf');
    const options=[['shop','상점','paint'],['bag','보관함','bag'],['land','땅 넓히기','land'],['earn','별 모으기','book']];
    const tip=text=>{clearTimeout(timer);q('.sk-tip').textContent=text;
      timer=setTimeout(()=>q('.sk-tip').textContent='',2450);};
    const current=()=>edit?.type==='shop'?edit.index+1:edit?.type==='bag'?state.bag[edit.index]:state.slots[edit?.index];
    const empty=()=>state.slots.findIndex((v,i)=>!v&&W.open(i,state.land));
    const inUse=()=>state.slots.filter(Boolean).length;
    const action=(id,label,cls='')=>`<button data-act="${id}" class="${cls}">${label}</button>`;
    const cost=n=>`<span class="sk-cost">${image('star')}${number(n)}</span>`;
    function top(){
      q('.sk-rename span').innerHTML=`${state.name} <small>✎</small><em>${api.preview?'미리보기 · ':''}${inUse()} / ${9+state.land*3}자리</em>`;
      q('.sk-purse b').textContent=number(api.available);
      q('.sk-purse').setAttribute('aria-label','별 '+number(api.available)+'개, 별 모으기');
      q('.sk-light').textContent=state.night?'낮으로':'밤으로';
      q('.sk-dock').innerHTML=options.concat(api.invite?[['invite','친구 초대','8']]:[]).map(([id,title,art])=>
        `<button data-tab-king="${id}" aria-pressed="${tab===id&&!edit}">${image(art)}${title}</button>`).join('');
    }
    function drawMap(){
      map.classList.toggle('sk-night',state.night);
      map.innerHTML=W.scene(state,true);
      showTarget();
    }
    function showTarget(){
      map.classList.toggle('sk-picking',!!edit);
      map.querySelector('.sk-ghost')?.remove();
      map.querySelectorAll('[data-lot]').forEach(b=>{
        const i=Number(b.dataset.lot);
        b.classList.toggle('sk-from',edit?.type==='move'&&edit.index===i);
        b.classList.toggle('sk-aim',edit?.to===i);
        b.classList.toggle('sk-can',!!edit&&i!==2&&(edit.type==='move'||!state.slots[i]));
      });
      if(edit){
        const v=current(), info=W.item(v);
        const cls=(v<0)!==edit.flip?'sk-flip':'';
        q(`[data-lot="${edit.to}"]`).insertAdjacentHTML('beforeend',`<img class="sk-piece sk-ghost ${cls}" src="kingdom/art/${info.id}.webp" alt="" style="width:${info.size*100/14}%">`);
      }
    }
    function paint(){
      top();drawMap();
      const save=api.preview?'미리보기에서는 저장되지 않아요.':temporary||api.volatile?'저장 공간이 부족해 창을 닫으면 사라질 수 있어요.':'이 기기에 자동으로 저장돼요.';
      const note=`<small class="sk-save">${save}</small>`;
      let body='';
      if(edit){
        const obj=W.item(current());
        const label=edit.type==='shop'?'별 '+obj.cost+'개로 놓기':edit.type==='move'&&edit.to!==edit.index&&state.slots[edit.to]?'자리 맞바꾸기':'여기 놓기';
        body=`<div class="sk-edit"><h2>${obj.name}</h2>
          <p>${edit.type==='move'?'바꿀 자리나 빈터를 눌러요.':'지도에서 원하는 빈터를 눌러요.'}</p>
          <div class="sk-rowbtn">${action('cancel','취소')}${action('flip','방향 바꾸기')}${edit.type==='move'?action('store','보관'):''}</div>
          ${action('place',label,'sk-yes')}</div>`;
      }else if(tab==='shop'||tab==='bag'){
        const shop=tab==='shop';
        const order=[6,22,15,1,3,0,13,17,11,12,21,2,8,10,4,5,7,9,14];
        const list=shop?order.map(v=>W.item(v+1)):state.bag.map(W.item);
        body=`<h2>${shop?'왕국 상점':'내 보관함'}</h2>
          <p>${shop?'소품을 고르고 놓을 자리를 눌러요.':'지도에서 소품을 누르면 옮기거나 보관할 수 있어요.'}</p>
          <div class="sk-catalog">${list.map((o,k)=>`<button data-add="${shop?o.id:k}" class="${shop&&api.available<o.cost?'sk-short':''}">${image(o.id)}<b>${o.name}</b>${shop?cost(o.cost):'<span>꺼내기</span>'}</button>`).join('')||'<p>지금은 보관한 소품이 없어요.</p>'}</div>`;
      }else if(tab==='land'){
        const price=W.expansions[state.land];
        body=`<h2>${['서쪽 꽃동산','동쪽 시냇가','왕국 완성'][state.land]}</h2>
          <p>${price?'숲을 열면 꾸밀 자리가 3칸 늘어나요.':'모든 땅이 열렸어요. 소품을 골라 봐요.'}</p>
          <div class="sk-land">${image('land')}<strong>${9+3*state.land}칸 ${price?'→ '+(12+3*state.land)+'칸':''}</strong></div>
          ${price?action('expand','별 '+price+'개로 넓히기','sk-yes'):action('shop','상점 보기','sk-yes')}`;
      }else if(tab==='name'){
        body=`<h2>왕국 이름 짓기</h2><p>열두 글자까지 쓸 수 있어요.</p>
          <input aria-label="왕국 이름" maxlength="12" value="${state.name}">
          <div class="sk-rowbtn">${action('cancel','취소')}${action('save-name','저장','sk-yes')}</div>`;
      }else if(tab==='earn'){
        body=`<h2>별 모으기</h2><p>내 도장과 실물 선물은 그대로 남아요.</p>
          <ul class="sk-list"><li>도장 하나마다 <b>+60</b></li><li>유사문제 첫 정답 <b>+40</b></li>
          <li>세 문제 완성 (${api.solved%3}/3) <b>+100</b></li></ul>
          ${api.due?action('claim','별 '+number(api.due)+'개 받기','sk-yes'):''}
          ${!api.teacher?action('study',api.preview?'오답 풀어보기':'오답노트로 이동','sk-yes'):''}`;
      }else if(tab==='invite') body=api.invite.panel(state);
      shelf.innerHTML=body+note;shelf.scrollTop=0;
      if(tab==='invite'&&!edit)api.invite.bind(shelf,state);
    }
    function burst(i){
      const b=q(`[data-lot="${i}"]`)||map;
      b.classList.add('sk-landed');
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      for(let k=0;k<16;k++){
        const s=document.createElement('i'),angle=Math.PI*k/8;
        s.className='sk-pop';s.textContent=k%3?'✦':'❀';
        s.style.color=['#fff7b8','#fff','#ffd046','#ff97dc'][k%4];
        b.append(s);
        s.animate([{opacity:0,transform:'scale(.2)'},{opacity:1,offset:.25},{opacity:0,transform:`translate(${Math.cos(angle)*78}px,${Math.sin(angle)*70-34}px) rotate(170deg)`}],{duration:740,delay:k*12,fill:'both'}).onfinish=()=>s.remove();
      }
    }
    function commit(action,msg,index){
      if(!api.preview&&!temporary&&raw!==read()){
        raw=read();state=W.restore(raw,api.paid);edit=null;paint();tip('다른 창의 꾸미기를 불러왔어요. 다시 골라 주세요.');return;
      }
      const next=W.apply(state,action,api.paid);
      if(!next){tip('지금은 이 자리에 놓을 수 없어요.');return;}
      state=next;edit=null;
      if(api.volatile)temporary=true;
      if(!api.preview&&!api.volatile){
        try{raw=JSON.stringify(state);localStorage.setItem(key,raw);temporary=false;}
        catch{temporary=true;}
      }
      api.refresh();paint();
      if(index!==undefined)burst(index);
      tip(temporary?'저장할 공간이 부족해요.':msg);
    }
    function afford(n){
      if(n<=api.available)return true;
      edit=null;tab='earn';paint();tip('별 '+(n-api.available)+'개가 더 필요해요.');return false;
    }
    function choose(i){
      if(i===2){tip('별빛 궁전은 왕국을 지키는 자리예요.');return;}
      if(edit){
        if(edit.type!=='move'&&state.slots[i]){tip('빈터의 + 표시를 눌러 주세요.');return;}
        edit.to=i;showTarget();
        if(edit.type==='move')q('[data-act="place"]').textContent=i!==edit.index&&state.slots[i]?'자리 맞바꾸기':'여기 놓기';
      }else if(state.slots[i]){
        edit={type:'move',index:i,to:i,flip:false};paint();
      }else{
        tab='shop';paint();tip('놓을 소품을 골라 주세요.');target=i;
      }
    }
    let target=-1;
    d.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      const a=b.dataset.act;
      if(a==='close'){d.close();return;}
      if(b.dataset.lot!==undefined){choose(Number(b.dataset.lot));return;}
      if(b.dataset.add!==undefined){
        const index=Number(b.dataset.add),to=target>=0&&!state.slots[target]?target:empty();
        target=-1;
        if(to<0){tab=state.land<2?'land':'bag';paint();tip('빈터가 없어요. 놓인 소품을 보관해 보세요.');return;}
        if(tab==='shop'&&!afford(W.item(index+1).cost))return;
        edit={type:tab,index,to,flip:false};paint();return;
      }
      if(b.dataset.tabKing||a==='earn'||a==='name'||a==='shop'){
        tab=b.dataset.tabKing||a;edit=null;target=-1;tip('');paint();
        if(tab==='name')q('input').select();return;
      }
      if(a==='night'){commit({type:'night'},state.night?'아침이 밝았어요!':'별이 빛나는 밤이에요.');return;}
      if(a==='cancel'){if(!edit)tab='shop';edit=null;paint();return;}
      if(a==='save-name'){const name=q('input').value;tab='shop';commit({type:'name',name},'새 이름을 붙였어요!');return;}
      if(a==='flip'){edit.flip=!edit.flip;showTarget();return;}
      if(a==='place'){commit(edit,W.item(current()).name+' 배치 완료!',edit.to);return;}
      if(a==='store'){tab='bag';commit({type:'store',index:edit.index},'보관함에 넣었어요.');return;}
      if(a==='expand'&&afford(W.expansions[state.land])){commit({type:'expand'},'새 땅이 열렸어요!  +3칸',state.land===0?5:9);return;}
      if(a==='claim'){api.claim();paint();return;}
      if(a==='study'){d.close();document.querySelector('#student-home-nav [data-tab="notebook"]')?.click();}
    });
    d.addEventListener('close',()=>{document.documentElement.classList.remove('sk-showing');opener?.focus({preventScroll:true});});
    api.spent=()=>W.spent(state);
    api.open=()=>{
      if(!d.isConnected||d.open)return;
      opener=document.activeElement;tab='shop';edit=null;target=-1;tip('');
      paint();d.showModal();document.documentElement.classList.add('sk-showing');
    };
    api.onChange(()=>{if(d.open)top();});
    window.addEventListener('storage',e=>{
      if(e.key!==key || api.preview||temporary)return;
      raw=read();state=W.restore(raw,api.paid);edit=null;target=-1;
      api.refresh();if(d.open){paint();tip('다른 창에서 바꾼 왕국을 불러왔어요.');}
    });
  }
  window.StarPalace={attach};
})();
