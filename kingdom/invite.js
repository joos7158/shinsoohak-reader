// 초대장에는 공개해도 되는 배치 정보만 고정 길이로 기록한다.
// 주소의 물음표 뒤 학생 정보, 이름, 별, 학습 기록을 읽어 보내지 않는다.
(function(root,factory){
  if(typeof module==='object')module.exports=factory(require('./world'));
  else if(root.StarWorld)root.StarInvite=factory(root.StarWorld);
})(globalThis,W=>{
  'use strict';
  const codes='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  function encode(state){
    if(!W.valid(state))throw new Error('풍경을 확인해 주세요.');
    return 'v1'+(state.land+(state.night?3:0))+state.slots.map(v=>codes[v+24]).join('');
  }
  function decode(str){
    if(typeof str!=='string'||str.length!==18||!/^v1[0-5]/.test(str))return null;
    const status=Number(str[2]),slots=Array.from(str.slice(3),c=>codes.indexOf(c)-24);
    const scene={land:status%3,night:status>2,slots};
    return W.valid(scene)?scene:null;
  }
  function link(state,base){
    const url=new URL('kingdom-visit.html',base);
    url.hash=encode(state);
    return url.href;
  }
  function panel(){
    return `<h2>친구 초대장</h2><p>링크를 받은 사람은 지금 꾸민 풍경만 구경해요. 왕국 이름과 공부 기록, 별은 보이지 않아요.</p>
      <label class="sk-copy-label">풍경 링크<input class="sk-url" readonly type="text" aria-label="친구 초대 링크"></label>
      <div class="sk-send"><button data-invite="copy" class="sk-yes">링크 복사</button>
      ${typeof navigator.share==='function'?'<button data-invite="share" class="sk-yes">직접 공유</button>':''}</div>
      <a class="sk-sample" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">친구가 볼 화면 열기 ↗</a>
      <p class="sk-sent" role="status"></p>`;
  }
  function bind(shelf,state){
    const url=link(state,location.href);
    const input=shelf.querySelector('.sk-url'),status=shelf.querySelector('.sk-sent');
    shelf.querySelector('.sk-sample').href=url;
    input.value=url;
    input.addEventListener('click',()=>input.select());
    shelf.querySelector('[data-invite="copy"]').onclick=async()=>{
      try {
        await navigator.clipboard.writeText(url);
        status.textContent='복사했어요. 친구에게 붙여 넣어 보내세요.';
      } catch {
        input.focus();input.select();
        status.textContent='선택된 링크를 길게 누르거나 복사 키를 눌러 주세요.';
      }
    };
    const share=shelf.querySelector('[data-invite="share"]');
    if(share)share.onclick=async()=>{
      try{await navigator.share({title:'별빛 왕국 초대장',url});}
      catch(e){if(e.name!=='AbortError')status.textContent='공유 창을 열 수 없어요. 링크를 복사해 주세요.';}
    };
  }
  return {encode,decode,link,panel,bind};
});
