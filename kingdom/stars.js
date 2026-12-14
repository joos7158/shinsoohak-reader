(() => {
  'use strict';
  const M = window.StarReward;
  if (!M) return;
  const image = (id, cls = '') => `<img class="${cls}" alt="" src="kingdom/art/${id}.webp">`;
  const number = n => n.toLocaleString('ko-KR');

  function create({key, preview, teacher, stamps, solved}) {
    const read = () => {
      if (preview) return;
      try { return localStorage.getItem(key); } catch { return null; }
    };
    const simulated = new Set();
    let wallet = M.read(read(),stamps(),preview ? 0 : solved());
    let volatile = false;
    const listeners = new Set();
    function sync() {
      const local = !volatile && read();
      const latest = M.read(local,stamps(),preview ? simulated.size : solved());
      wallet = M.read({ stamps: Math.max(wallet.stamps,latest.stamps),
        solved: Math.max(wallet.solved,latest.solved),
        paid: Math.max(wallet.paid,latest.paid) },0,0);
    }
    function save() {
      if (!preview) {
        try { localStorage.setItem(key, JSON.stringify(wallet)); volatile = false; }
        catch { volatile = true; }
      }
    }
    const api = {
      get paid(){ return wallet.paid; },
      get due(){ return M.balance(wallet); },
      get solved(){ return wallet.solved; },
      get available(){ return wallet.paid - (api.spent?.() || 0); },
      get preview(){ return preview; },
      get teacher(){ return teacher; },
      get volatile(){ return volatile; },
      get key(){ return key; },
      onChange(fn){ listeners.add(fn); },
      notify(){ for (const update of listeners) update(); },
      image, number
    };
    function refresh() {
      document.querySelectorAll('[data-star-panel]').forEach(el => {
        el.innerHTML = content(el.dataset.starPanel);
      });
      api.notify();
    }
    function claim() {
      sync();
      const empty = !wallet.paid;
      const amount = M.claim(wallet);
      save();
      refresh();
      if (amount) celebrate(api, amount, empty ? '첫 왕국 선물' : '모아 둔 학습 보상', '별 지갑에 모두 담았어요');
    }
    // 첫 도장과 정답이 한 번에 들어올 때 한 묶음으로 보여준다.
    let queued = false;
    function earn(e) {
      if (teacher || window.ME_DATA?.[SID]?.닫힘) return;
      if (preview && e.detail?.correct) simulated.add(e.detail.correct);
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        const prev = wallet;
        sync();
        const gain = Math.min(M.balance(wallet), M.total(wallet.stamps,wallet.solved) - M.total(prev.stamps,prev.solved));
        if (!gain) return;
        const parts = [];
        if (wallet.stamps > prev.stamps) parts.push('도장 +60');
        if (wallet.solved > prev.solved) parts.push('첫 정답 +40');
        const bonus = Math.floor(wallet.solved/3) > Math.floor(prev.solved/3);
        if (bonus) parts.push('세 문제 +100');
        wallet.paid += gain;
        save();
        refresh();
        celebrate(api,gain,bonus ? '세 문제 완성!' : wallet.solved > prev.solved ? '오답 돌파!' : '오늘의 학습 도장',parts.join(' · '));
      });
    }
    function content(kind) {
      const due = api.due, left = 3 - wallet.solved % 3;
      const coin = `<span class="sk-coin">${image('star')}<b>${number(api.available)}</b> 별</span>`;
      const take = due ? `<button type="button" data-star="claim" class="sk-gold">${image(14)}별 ${number(due)}개 받기</button>` : '';
      const enter = api.open ? `<button type="button" data-star="open" class="sk-go">왕국 꾸미기 <span>›</span></button>` : '';
      if (kind === 'small') return `<div class="sk-line">${coin}${take || '<strong>첫 정답마다 별 40개</strong>'}${enter}</div>`;
      const meter = [1,2,3].map(n=>`<i class="${n<=wallet.solved%3?'lit':''}"></i>`).join('');
      return `<section class="sk-hero">
        <div class="sk-glade" aria-hidden="true">${image(1,'sk-tree')}${image(20,'sk-castle')}${image(13,'sk-bunny')}${image(4,'sk-flowers')}<i>✦</i><i>✧</i><i>✦</i></div>
        <div class="sk-copy">
          <div class="sk-row">${coin}<span>${preview?'미리보기':'내 별 지갑'}</span></div>
          <strong class="sk-name">나의 별빛 왕국</strong>
          <div class="sk-job"><div class="sk-meter">${meter}</div>${left}문제 더 맞히면 <b>별 100개 더!</b></div>
          <div class="sk-actions">${take}${enter}${!due && kind==='home'?'<button type="button" data-sh="nav" data-tab="notebook" class="sk-study">오답 풀기</button>':''}</div>
        </div>
      </section>
      <details class="sk-help"><summary>별 모으는 법</summary>
        첫 선물 120개에 도장 하나당 60개가 더해져요. 이 기기에서 유사문제를 처음 맞힐 때마다 40개, 세 문제마다 100개를 더 받아요. 별을 써도 도장과 선물은 그대로예요.
        ${preview?'미리보기에서 받은 별은 새로고침하면 사라져요.':'별과 왕국은 이 브라우저에 저장돼요.'}
      </details>${volatile?'<div role="alert">저장 공간을 쓸 수 없어 창을 닫으면 별이 사라질 수 있어요.</div>':''}`;
    }
    api.panel = kind => `<div data-star-panel="${kind}">${content(kind)}</div>`;
    api.claim = claim;
    api.refresh = refresh;
    document.addEventListener('click',e=>{
      const el=e.target.closest('[data-star]');
      if (!el || window.ME_DATA?.[SID]?.닫힘) return;
      if (el.dataset.star==='claim') claim();
      if (el.dataset.star==='open') api.open?.();
    });
    document.addEventListener('study-reward',earn);
    window.addEventListener('storage',e=>{ if (e.key===key) { sync(); refresh(); } });
    return api;
  }

  function celebrate(api, gain, title, detail) {
    const root = document.querySelector('dialog[open].sk-palace') || document.body;
    document.querySelector('.sk-celebrate')?.remove();
    const el = document.createElement('div');
    el.className = 'sk-celebrate';
    el.setAttribute('role','status');
    el.innerHTML = `<div class="sk-radial"></div>${image(14,'sk-prize')}
      <div class="sk-grand"><strong>${title}</strong><b>+${number(gain)} <em>별</em></b><small>${detail}</small></div>
      <span class="sk-counter">${image('star')}<b></b></span>`;
    root.append(el);
    const counter = el.querySelector('.sk-counter b');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate;
    const finish = api.available;
    counter.textContent = number(finish);
    if (!reduced) {
      const start = performance.now();
      function tick(now) {
        if (!el.isConnected) return;
        const t = Math.min(1,Math.max(0,(now-start-350)/820));
        counter.textContent = number(finish - Math.ceil(gain*(1-t)**3));
        if (t<1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
      const from = el.querySelector('.sk-prize').getBoundingClientRect();
      const to = counter.getBoundingClientRect();
      const dx = to.left - from.left - from.width/2, dy = to.top - from.top - from.height/2;
      for (let i=0;i<18;i++) {
        const star = document.createElement('img');
        star.src='kingdom/art/star.webp'; star.alt=''; star.className='sk-flying';
        el.append(star);
        const a = 2*Math.PI*i/18, r = 50+Math.random()*48;
        star.animate([
          {transform:'translate(0,0) scale(.2)',opacity:0},
          {transform:`translate(${r*Math.cos(a)}px,${r*Math.sin(a)}px) rotate(155deg) scale(1.15)`,opacity:1,offset:.34},
          {transform:`translate(${dx*.48}px,${-63-r*.34}px) rotate(250deg) scale(.83)`,opacity:1,offset:.66},
          {transform:`translate(${dx}px,${dy}px) rotate(360deg) scale(.55)`,opacity:.95,offset:.92},
          {transform:`translate(${dx}px,${dy}px) scale(0)`,opacity:0}
        ],{duration:820,delay:i*26,easing:'ease-in-out',fill:'both'});
      }
    }
    setTimeout(()=>el.remove(),2750);
  }
  window.StudyStars = {create};
})();
