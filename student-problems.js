/* 원장님이 보낸 개별 문제. 학생 본인 화면에서만 실행한다. */
(() => {
  'use strict';

  const states = [
    ['solved', '혼자 풀었어요'],
    ['stuck', '아직 막혀 있어요'],
    ['helped', '도움받아 풀었어요']
  ];
  const reasons = ['문제의 뜻', '개념·공식', '첫 식 세우기', '풀이 방법 선택',
    '식과 식 연결', '계산·부호', '경우 나누기', '답 확인', '시간 부족', '그 밖의 이유'];
  const shortState = {solved:'혼자 해결', stuck:'막힘', helped:'도움받아 해결'};
  const delay = 20000;
  let active;

  function el(tag, cls, value) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value != null) n.textContent = value;
    return n;
  }
  function lineIcon(name) {
    const paths = {
      zoom:'M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M7.5 10.5h6M10.5 7.5v6',
      refresh:'M20 10a8.2 8.2 0 1 0-.7 6M20 4v6h-6',
      done:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M7.8 12.1l2.8 2.9 5.7-6'
    };
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg'), path = document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('class','sp-icon');
    svg.setAttribute('aria-hidden','true');
    path.setAttribute('d',paths[name]);
    svg.append(path);
    return svg;
  }
  function button(cls, text, click) {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', click);
    return b;
  }
  function say(node, text, cls = '') {
    node.className = ('sp-notice ' + cls).trim();
    node.textContent = text;
  }
  function radioGroup(title, name, items, value) {
    const field = el('fieldset'), grid = el('div','sp-choices');
    field.append(el('legend','',title), grid);
    for (const [key, label] of items) {
      const choice = el('label','sp-choice'), input = el('input');
      input.type = 'radio';
      input.name = name;
      input.value = key;
      input.checked = key === value;
      choice.append(input, label);
      grid.append(choice);
    }
    return field;
  }
  async function picture(block, p, ready) {
    block.replaceChildren(el('p','sp-hint','문제 그림을 불러오고 있어요.'));
    function failed() {
      if (!block.isConnected) return;
      block.replaceChildren(el('p','sp-error','그림을 불러온 뒤에 풀이를 보낼 수 있어요.'),
        button('','그림 다시 불러오기', () => picture(block,p,ready)));
    }
    let src;
    try {
      src = p.image || await p.fetchImage();
    } catch { return failed(); }
    if (!block.isConnected) return;
    if (!/^https:\/\/[^\s]+$/i.test(src) && !/^data:image\/(jpeg|png|gif|webp);base64,[a-z0-9+/=]+$/i.test(src)) {
      return failed();
    }
    const img = el('img','sp-picture');
    img.alt = '선생님이 보내신 문제 그림';
    img.referrerPolicy = 'no-referrer';
    const open = button('sp-enlarge','', () => {
      const big = el('dialog','sp-dialog');
      big.setAttribute('aria-label','문제 크게 보기');
      const close = button('', '그림 닫기', () => big.close());
      big.append(close, img.cloneNode());
      block.append(big);
      big.addEventListener('close', () => big.remove(), {once:true});
      big.showModal();
    });
    const zoom = el('span','','문제 크게 보기');
    zoom.prepend(lineIcon('zoom'));
    open.append(img,zoom);
    img.onload = () => {
      if (!block.isConnected) return;
      block.replaceChildren(open);
      ready();
    };
    img.onerror = failed;
    img.src = src;
  }
  function draftFor(result) {
    const reason = result?.reason || '';
    const main = reasons.find(r => reason === r || reason.startsWith(r+' · '));
    return {
      state:result?.state || '', reason:main || (reason ? '그 밖의 이유' : ''),
      detail:main ? reason.slice(main.length+3) : reason, memo:result?.memo || ''
    };
  }
  function answerOf(draft) {
    const {state,reason,detail,memo} = draft;
    const text = detail.trim();
    const joined = reason === '그 밖의 이유' ? text : [reason,text].filter(Boolean).join(' · ');
    return {state,reason:state === 'solved' ? '' : joined, memo:memo.trim()};
  }
  function resultBlock(result) {
    const n = el('div','sp-record');
    const head = el('div','sp-record-head');
    head.append(lineIcon('done'),el('strong','','보낸 기록 · ' + shortState[result.state]));
    if (result.at) head.append(el('p','sp-hint',result.at));
    n.append(head);
    if (result.reason) n.append(el('p','sp-record-reason','막힌 곳 · ' + result.reason));
    if (result.memo) n.append(el('p','sp-record-memo',result.memo));
    return n;
  }

  function mount(api, init, valid) {
    const root = el('section'), lead = el('div','sp-lead'), heading = el('strong');
    const preview = el('small'), caption = el('span','sp-label');
    const box = el('div','sp-box'), list = el('div','sp-list'), content = el('div','sp-content');
    const status = el('p','sp-notice'), counter = el('span','sp-hint');
    const bar = el('div','sp-row sp-bar');
    const refresh = button('', '새 문제 확인', () => load(true));
    const toggle = button('sp-banner', '', () => expand(box.hidden));
    root.id = 'student-problems';
    root.hidden = true;
    root.setAttribute('aria-label','선생님이 보낸 문제');
    box.id = 'sp-body';
    box.hidden = true;
    toggle.setAttribute('aria-controls',box.id);
    preview.setAttribute('aria-live','polite');
    status.setAttribute('role','status');
    lead.append(heading, preview);
    toggle.append(lead,caption);
    refresh.prepend(lineIcon('refresh'));
    bar.append(counter, refresh);
    box.append(bar,status,list,content);
    root.append(toggle,box);
    document.querySelector('.academy-brand').after(root);

    const controller = new AbortController();
    const drafts = new Map(), pending = new Map();
    let rows = [], selected, timer, busy = false, sending = false;
    let failures = 0, ready = false, closed = false, revision = 0;
    const live = () => !closed && valid();
    const current = () => rows.find(r => r.id === selected);
    function expand(open) {
      box.hidden = !open;
      // 길게 펼친 문제의 선택지와 전송 단추 위로 학생 메뉴가 겹치지 않도록 한다.
      const nav = document.getElementById('student-home-nav');
      if (nav) {
        if (open) root.before(nav);
        nav.classList.toggle('sp-in-flow',open);
      }
      drawHeader();
      if (open) {
        if (!content.childElementCount) drawProblem();
        load(true);
      }
    }
    document.addEventListener('click', e => {
      if (!box.hidden && e.target.closest('[data-sh="nav"]')) expand(false);
    }, {capture:true,signal:controller.signal});
    function drawHeader() {
      const waiting = rows.filter(p => !p.result);
      const recent = waiting[0] || rows[0];
      const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
      set(heading, waiting.length ? '선생님이 보낸 문제 · 새 문제 '+waiting.length+'개' : '선생님이 보낸 문제');
      set(preview, recent ? (waiting.length ? '' : '보낸 기록 · ') + recent.title :
        (failures ? '문제 목록을 확인하지 못했어요.' : '지금은 도착한 문제가 없어요.'));
      set(caption, box.hidden ? (waiting.length ? '풀기' : '열기') : '접기');
      toggle.setAttribute('aria-expanded',String(!box.hidden));
      set(counter, '전체 '+rows.length+'문제 · 보낸 기록 '+(rows.length-waiting.length)+'개');
      root.hidden = !rows.length && !failures && box.hidden;
    }
    function drawList() {
      list.replaceChildren();
      list.hidden = rows.length < 2;
      if (list.hidden) return;
      for (const p of rows) {
        const option = button('sp-option','', () => select(p.id));
        option.setAttribute('aria-current',String(p.id === selected));
        option.dataset.status = drafts.has(p.id) ? 'editing' : (p.result ? 'done' : 'new');
        option.disabled = sending;
        option.append(el('span','',p.title),el('span','sp-label',
          drafts.has(p.id) ? '작성 중' : (p.result ? shortState[p.result.state] : '새 문제')));
        list.append(option);
      }
    }
    function select(id) {
      if (sending || !live()) return;
      selected = id;
      drawList();
      drawProblem();
      content.scrollIntoView({block:'nearest'});
    }
    function drawProblem(saved) {
      content.replaceChildren();
      const p = current();
      content.hidden = !p;
      if (!p || box.hidden) return;
      const problem = el('div','sp-problem');
      if (p.at) problem.append(el('time','', p.at + '에 받은 문제'));
      problem.append(el('h2','sp-prompt',p.title));
      if (p.note) problem.append(el('p','sp-sheet',p.note));
      const block = el('div','sp-figure sp-image-pending');
      if (p.image || typeof p.fetchImage === 'function') problem.append(block);
      content.append(problem);
      if (p.result) content.append(resultBlock(p.result));
      if (p.result && !drafts.has(p.id)) {
        if (saved) {
          const done = el('p','sp-notice sp-saved', '선생님께 보냈어요. 다시 풀고 기록을 바꿀 수 있어요.');
          done.setAttribute('role','status');
          content.append(done);
        }
        content.append(button('', '다시 풀고 기록 수정하기', () => {
          drafts.set(p.id, draftFor(p.result));
          drawList();
          drawProblem();
        }));
        const next = rows.find(r => !r.result);
        if (next) content.append(button('sp-action', '다음 문제 풀기', () => select(next.id)));
      } else {
        content.append(makeForm(p));
      }
      if (block.isConnected) {
        const send = content.querySelector('button[type=submit]');
        if (send) send.disabled = true;
        picture(block,p,() => {
          block.classList.remove('sp-image-pending');
          if (send) send.disabled = false;
        });
      }
    }
    function makeForm(p) {
      const draft = drafts.get(p.id) || draftFor(p.result);
      const form = el('form','sp-form');
      form.autocomplete = 'off';
      const outcome = radioGroup('어떻게 풀었나요?', 'sp-state', states, draft.state);
      const where = radioGroup('어디에서 막혔나요?', 'sp-reason', reasons.map(r=>[r,r]), draft.reason);
      const extra = el('label'), extraTitle = el('span','sp-title');
      const detail = el('textarea');
      detail.maxLength = 40;
      detail.rows = 2;
      detail.placeholder = '예) 분모가 0이 되는 값이 헷갈려요.';
      detail.value = draft.detail;
      extra.append(extraTitle,detail);
      const solution = el('label'), solutionTitle = el('span','sp-title');
      const memo = el('textarea');
      memo.rows = 3;
      memo.maxLength = 240;
      memo.placeholder = '예) 첫 식은 2x + 3 = 11이고, 답은 x = 4예요.';
      memo.value = draft.memo;
      solution.append(solutionTitle,memo);
      const info = el('p','sp-notice');
      info.setAttribute('role','status');
      const send = el('button','sp-action',p.result ? '수정한 기록 보내기' : '선생님께 보내기');
      send.type = 'submit';
      const cancel = button('', '수정 취소', () => {
        drafts.delete(p.id);
        drawList();
        drawProblem();
      });
      form.append(outcome, where, extra, solution, info, send);
      if (p.result) form.append(cancel);
      const adapt = () => {
        const needReason = ['helped','stuck'].includes(draft.state);
        where.hidden = !needReason;
        extra.hidden = !needReason || !draft.reason;
        const other = draft.reason === '그 밖의 이유';
        extraTitle.textContent = other ? '어려웠던 점을 한마디로 적어 주세요' : '조금 더 설명할까요? (선택)';
        detail.maxLength = other ? 40 : 40 - draft.reason.length - 3;
        solutionTitle.textContent = '답이나 첫 식, 풀이' + (draft.state === 'stuck' ? ' (선택)' : ' 중 하나') + ' · 240자 이내';
      };
      adapt();
      form.addEventListener('input', () => {
        if (sending) return;
        draft.state = form.elements.namedItem('sp-state').value;
        draft.reason = form.elements.namedItem('sp-reason').value;
        draft.detail = detail.value;
        draft.memo = memo.value;
        const firstEdit = !drafts.has(p.id);
        drafts.set(p.id,draft);
        if (firstEdit) drawList();
        say(info,'');
        adapt();
      });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        if (!live() || sending || p.id !== selected || !form.isConnected || content.querySelector('.sp-image-pending')) return;
        const answer = answerOf(draft);
        function invalid(msg,node) {
          say(info,msg,'sp-error');
          node.focus();
        }
        if (!answer.state) return invalid('어떻게 풀었는지 골라 주세요.',outcome.querySelector('input'));
        if (answer.state !== 'solved' && !draft.reason)
          return invalid('어디에서 막혔는지 골라 주세요.',where.querySelector('input'));
        if (answer.state !== 'solved' && !answer.reason)
          return invalid('어려웠던 점을 짧게 적어 주세요.',detail);
        if (answer.reason.length > 40)
          return invalid('설명은 '+detail.maxLength+'자 이내로 줄여 주세요.',detail);
        if (answer.state !== 'stuck' && !answer.memo)
          return invalid('답이나 첫 식, 풀이 중 하나를 적어 주세요.',memo);
        if (answer.memo.length > 240) return invalid('풀이를 240자 이내로 줄여 주세요.',memo);
        sending = true;
        revision++;
        drawList();
        for (const input of form.elements) input.disabled = true;
        say(info,'전송 중이에요. 확인될 때까지 기다려 주세요.');
        let saved = false;
        try {
          const response = await api.send(p.id, answer);
          if (!live()) return;
          if (response?.ok !== true) throw new Error();
          const result = {...answer, at:response.at || ''};
          current().result = result;
          pending.set(p.id, {result, time:Date.now()});
          drafts.delete(p.id);
          saved = true;
        } catch {
          if (!live()) return;
          say(info,'전송을 확인하지 못했어요. 쓴 내용은 이 화면에 남아 있어요. 연결을 확인한 뒤 다시 보내 주세요.','sp-error');
          send.textContent = '다시 보내기';
        } finally {
          sending = false;
          if (live()) {
            drawHeader();
            drawList();
            if (saved) drawProblem(true);
            else for (const input of form.elements) input.disabled = false;
            schedule();
          }
        }
      });
      return form;
    }

    function schedule() {
      clearTimeout(timer);
      if (live() && !document.hidden) timer = setTimeout(() => load(false), delay * 2 ** Math.min(failures,4));
    }
    function merge(items) {
      if (!Array.isArray(items)) throw new Error();
      const next = [], known = new Set();
      for (const raw of items) {
        if (!/^[a-f0-9]{32}$/.test(raw?.id) || known.has(raw.id)) continue;
        known.add(raw.id);
        const item = {...raw, title:String(raw.title || '수학 한 문제')};
        if (item.result && !states.some(s=>s[0] === item.result.state)) item.result = null;
        // 전송 직후 오래된 조회 결과가 돌아와도 방금 받은 저장 확인이 사라지지 않게 한다.
        const just = pending.get(item.id);
        if (just) {
          const same = ['state','reason','memo'].every(k => (item.result?.[k] || '') === just.result[k]);
          if (same || Date.now()-just.time > delay*3) pending.delete(item.id);
          else item.result = just.result;
        }
        next.push(item);
      }
      for (const id of drafts.keys()) if (!known.has(id)) drafts.delete(id);
      for (const id of pending.keys()) if (!known.has(id)) pending.delete(id);
      const prev = current(), changed = JSON.stringify(rows) !== JSON.stringify(next);
      if (!changed) return;
      rows = next;
      if (!current() || (box.hidden && !drafts.has(selected))) {
        selected = (rows.find(p=>!p.result) || rows[0])?.id;
      }
      drawList();
      if (JSON.stringify(prev) !== JSON.stringify(current())) drawProblem();
    }
    async function load(manual) {
      if (!live() || busy || sending || document.hidden) return;
      busy = true;
      const started = revision;
      refresh.disabled = true;
      if (manual) say(status,'새 문제를 확인하고 있어요.');
      try {
        if (!ready) { await init(); ready = true; }
        if (!live()) return;
        const items = await api.list();
        if (!live() || started !== revision) return;
        merge(items);
        failures = 0;
        say(status,manual && !items.length ? '아직 받은 문제가 없어요.' : '');
      } catch {
        if (!live() || started !== revision) return;
        failures++;
        say(status,'문제 목록을 갱신하지 못했어요. 잠시 뒤 자동으로 다시 확인할게요.','sp-error');
      } finally {
        busy = false;
        if (live()) {
          if (started !== revision) say(status,'');
          refresh.disabled = false;
          drawHeader();
          schedule();
        }
      }
    }
    const resume = () => {
      clearTimeout(timer);
      if (!document.hidden) load(false);
    };
    document.addEventListener('visibilitychange',resume,{signal:controller.signal});
    window.addEventListener('online',resume,{signal:controller.signal});
    window.addEventListener('pageshow',e => {if(e.persisted) resume();},{signal:controller.signal});
    load(false);
    return {
      live,
      dispose() {
        closed = true;
        controller.abort();
        document.getElementById('student-home-nav')?.classList.remove('sp-in-flow');
        clearTimeout(timer);
        drafts.clear();
        pending.clear();
        rows = [];
        root.remove();
      }
    };
  }
  function stop() {
    active?.dispose();
    active = undefined;
  }
  function start(api, init) {
    if (active?.live()) return;
    stop();
    const owner = SID;
    const valid = () => SID === owner && !!window.ME_DATA?.[owner] && !window.ME_DATA[owner].닫힘 &&
      !IS_DEMO && !TEACHER && !BOARD_MODE;
    if (valid()) active = mount(api,init,valid);
  }
  window.StudentProblems = {start,stop};
})();
