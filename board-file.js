/* 🖥 칠판 모드 문제 깔기 (2026-12-15 원장 「거기서 바로 판서가 가능할 수는 없어?」)
   외장하드의 PDF·그림을 판서 창에서 바로 열어 그 위에 쓴다. 화면에서 오린 그림은 붙여넣기(Ctrl+V).
   파일은 이 브라우저 안에서만 읽는다 — 어디에도 올리지 않는다. 나가는 것은 원장이 녹화해 보낸 영상·사진뿐. */
(function(root){
  'use strict';
  const PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/';
  const PORTRAIT=0.7, MIN=0.3, STEP=0.1;

  // ── 셈만 하는 함수 (검사에서 따로 부른다)
  function kind(name,type){
    const ext=(String(name||'').toLowerCase().match(/\.([a-z0-9]+)$/)||[])[1]||'';
    if(type==='application/pdf'||ext==='pdf')return 'pdf';
    if(/^image\/(png|jpe?g|webp|gif|bmp)$/.test(type||'')||/^(png|jpe?g|webp|gif|bmp)$/.test(ext))return 'image';
    if(/^(hwp|hwpx)$/.test(ext))return 'hwp';
    return 'other';
  }
  // 세로 쪽은 왼쪽 70%에 깔아 오른쪽에 풀이 자리를 남긴다. 가로로 넓은 쪽은 꽉 채운다.
  function pdfRatio(w,h){return w>h?1:PORTRAIT;}
  // 오린 그림은 70%까지만, 작은 그림은 흐려지지 않게 원래 크기의 1.6배까지만 키운다.
  function imageRatio(naturalW,dpr,W){return Math.max(MIN,Math.min(PORTRAIT,naturalW/dpr*1.6/W));}
  function pageNo(value,total,now){const n=parseInt(value,10);return Number.isFinite(n)?Math.max(1,Math.min(total,n)):now;}
  function inkEnd(strokes){let y=0;strokes.forEach(s=>s.pts.forEach(p=>{if(p[1]>y)y=p[1];}));return y;}
  function scaleStrokes(strokes,k){if(k!==1)strokes.forEach(s=>s.pts.forEach(p=>{p[0]*=k;p[1]*=k;}));return strokes;}
  if(typeof module==='object'&&module.exports){module.exports={kind,pdfRatio,imageRatio,pageNo,scaleStrokes,inkEnd};return;}

  let S=null;   // {st, ov, bar, pdf, page, total, pages, job}
  const $=sel=>S.bar.querySelector(sel);
  const alive=s=>S===s&&document.body.contains(s.ov);
  function say(text,bad){if(!S)return;const n=$('[data-note]');n.textContent=text||'';n.style.color=bad?'#b42335':'#555';}
  function wait(text){   // .bmsg 가 떠 있는 동안은 녹화기가 시작되지 않는다
    const wrap=S.ov.querySelector('.bwrap');let m=wrap.querySelector('.bmsg');
    if(!text){m?.remove();return;}
    if(!m){m=document.createElement('div');m.className='bmsg';wrap.prepend(m);}
    m.textContent=text;
  }
  function hasInk(){return S.st.strokes.length>0||[...S.pages].some(([n,p])=>n!==S.page&&p.strokes.length>0);}
  function okToReplace(){return !hasInk()||confirm('지금까지 쓴 필기를 지우고 새 문제를 깔까요?');}
  function controls(){
    $('[data-pages]').hidden=!S.pdf;
    $('[data-size]').hidden=!S.filled;
    if(S.pdf){$('[data-no]').value=S.page;$('[data-total]').textContent='/ '+S.total+'쪽';$('[data-prev]').disabled=S.page<=1;$('[data-next]').disabled=S.page>=S.total;}
  }
  function lay(canvas,ratio,saved){
    const st=S.st;
    st.cur=null;st.bg=canvas;st.bgW=st.W*ratio;st.bgH=canvas.height*st.bgW/canvas.width;
    st.strokes=saved?scaleStrokes(saved.strokes,st.W/saved.W):[];
    st.H=Math.max(st.bgH+600,window.innerHeight*2,saved?saved.H*st.W/saved.W:0);
    S.filled=true;
    penSize(st);
    S.ov.querySelector('.bwrap').scrollTop=saved?saved.top*st.W/saved.W:0;
    controls();
  }
  function keep(){
    if(!S.pdf||!S.shown)return;
    const st=S.st;
    S.pages.set(S.page,{strokes:st.strokes,W:st.W,H:st.H,ratio:st.bgW/st.W,top:S.ov.querySelector('.bwrap').scrollTop});
  }
  async function showPage(n){
    const s=S,job=++s.job,pdf=s.pdf;
    const page=await pdf.getPage(n);
    const base=page.getViewport({scale:1}),st=s.st;
    const px=Math.min(2400,Math.max(1400,Math.round(st.W*st.dpr)));
    const vp=page.getViewport({scale:px/base.width});
    const c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    await page.render({canvasContext:x,viewport:vp}).promise;
    if(!alive(s)||s.job!==job||s.pdf!==pdf)return false;
    keep();                                   // 다 그린 뒤에 앞쪽 필기를 챙긴다 — 그리는 동안 쓴 것도 남는다
    s.page=n;s.shown=true;
    const saved=s.pages.get(n);
    lay(c,saved?saved.ratio:pdfRatio(base.width,base.height),saved);
    return true;
  }
  async function go(n){
    if(!S||!S.pdf)return;
    n=pageNo(n,S.total,S.want||S.page);
    if(n===S.page){S.job++;S.want=0;say('');controls();return;}
    const s=S;s.want=n;$('[data-no]').value=n;say(n+'쪽 여는 중…');   // 빨리 여러 번 눌러도 누른 만큼 넘어간다
    try{if(await showPage(n)){s.want=0;say('');}}
    catch(e){if(alive(s)&&s.want===n){s.want=0;say(n+'쪽을 열지 못했어요. 다른 쪽을 눌러 주세요.',true);controls();}}
  }
  async function openPdf(file){
    const s=S,job=++s.job;wait('PDF 여는 중…');
    let pdf=null;
    try{
      await loadScript(PDFJS+'build/pdf.min.js');
      root.pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS+'build/pdf.worker.min.js';
      const data=new Uint8Array(await file.arrayBuffer());
      pdf=await root.pdfjsLib.getDocument({data,cMapUrl:PDFJS+'cmaps/',cMapPacked:true,standardFontDataUrl:PDFJS+'standard_fonts/',isEvalSupported:false}).promise;
      if(!alive(s)||s.job!==job){pdf.destroy();return;}
      s.want=0;
      const before={pdf:s.pdf,page:s.page,total:s.total,pages:s.pages,shown:s.shown};
      s.pdf=pdf;s.total=pdf.numPages;s.page=1;s.pages=new Map();s.shown=false;
      try{if(!await showPage(1))return;}
      catch(e){Object.assign(s,before);throw e;}
      before.pdf?.destroy();
      say(file.name);
    }catch(e){
      if(!alive(s))return;
      if(pdf&&s.pdf!==pdf)pdf.destroy();
      say(e&&e.name==='PasswordException'?'암호가 걸린 PDF예요. 다른 창에서 열고 오려서 붙여 주세요.'
        :!root.pdfjsLib?'PDF 여는 도구를 못 받았어요. 인터넷 연결을 확인해 주세요.'
        :'이 PDF를 열지 못했어요. 다른 창에서 열고 오려서 붙여 주세요.',true);
      controls();
    }finally{if(alive(s)&&(s.job===job||s.pdf===pdf))wait('');}
  }
  async function openImage(blob,name){
    const s=S,job=++s.job,url=URL.createObjectURL(blob);
    try{
      const im=new Image();im.src=url;await im.decode();
      if(!alive(s)||s.job!==job)return;
      const k=Math.min(1,2800/im.naturalWidth,6000/im.naturalHeight);
      const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));
      const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
      s.pdf?.destroy();s.pdf=null;s.shown=false;s.pages=new Map();s.page=0;s.want=0;
      lay(c,imageRatio(im.naturalWidth,s.st.dpr,s.st.W));
      say(name||'오린 그림을 깔았어요.');
    }catch(e){if(alive(s))say('이 그림을 열지 못했어요.',true);}
    finally{URL.revokeObjectURL(url);}
  }
  async function take(file,name){
    if(!S||!file)return;
    const k=kind(file.name,file.type);
    if(k==='hwp'){say('한글 파일은 바로 못 열어요. 한글에서 연 뒤 윈도우+Shift+S로 오려서 「오린 그림 붙이기」를 눌러 주세요.',true);return;}
    if(k==='other'){say('PDF나 그림 파일만 열 수 있어요.',true);return;}
    if(!okToReplace())return;
    return k==='pdf'?openPdf(file):openImage(file,name);
  }
  async function pasteButton(){
    let blob=null;
    try{
      for(const item of await navigator.clipboard.read()){const t=item.types.find(t=>t.startsWith('image/'));if(t){blob=await item.getType(t);break;}}
    }catch(e){say('붙여넣기를 허용해 주세요. 안 되면 자판에서 Ctrl+V를 눌러 주세요.',true);return;}
    if(!blob){say('오린 그림이 없어요. 윈도우+Shift+S로 문제를 오린 뒤 다시 눌러 주세요.',true);return;}
    take(blob);
  }
  function resize(d){
    if(!S||!S.filled)return;
    const st=S.st,now=st.bgW/st.W,next=Math.max(MIN,Math.min(1,Math.round((now+d)*10)/10)),k=next/now;
    if(Math.abs(k-1)<0.001)return;
    st.cur=null;st.bgW*=k;st.bgH*=k;scaleStrokes(st.strokes,k);   // 필기도 같이 움직여 문제와 어긋나지 않는다
    st.H=Math.max(st.bgH+600,inkEnd(st.strokes)+300,window.innerHeight*2);
    const wrap=S.ov.querySelector('.bwrap'),top=wrap.scrollTop*k;penSize(st);wrap.scrollTop=top;
  }
  function onPaste(e){
    if(!S||!document.body.contains(S.ov))return;
    const f=[...(e.clipboardData?.files||[])][0];
    if(!f)return;                              // 글자 붙여넣기(질문 한 줄 칸)는 그대로 둔다
    e.preventDefault();take(f,f.name==='image.png'?'':f.name);
  }
  function onDrag(e){if(S&&document.body.contains(S.ov)){e.preventDefault();if(e.type==='drop')take(e.dataTransfer?.files?.[0],e.dataTransfer?.files?.[0]?.name);}}
  function mount(st,ov){
    S?.pdf?.destroy();
    const bar=document.createElement('div');bar.className='bf-bar';
    bar.innerHTML=`<label class="pbtn bf-main">📄 파일 열기<input type="file" accept=".pdf,.hwp,.hwpx,application/pdf,image/*" hidden></label>
      <button class="pbtn bf-main" data-paste>📋 오린 그림 붙이기</button>
      <span data-pages hidden><button class="pbtn" data-prev>◀ 앞쪽</button><input data-no inputmode="numeric" aria-label="쪽 번호"><b data-total></b><button class="pbtn" data-next>뒤쪽 ▶</button></span>
      <span data-size hidden><button class="pbtn" data-small>문제 작게</button><button class="pbtn" data-big>문제 크게</button></span>
      <span data-note role="status"></span>`;
    ov.querySelector('.btb').appendChild(bar);
    S={st,ov,bar,pdf:null,page:0,total:0,want:0,pages:new Map(),job:0,shown:false,filled:false};
    const pick=$('input[type=file]');
    pick.onchange=()=>{const f=pick.files[0];pick.value='';take(f,f&&f.name);};
    $('[data-paste]').onclick=pasteButton;
    $('[data-prev]').onclick=()=>go((S.want||S.page)-1);$('[data-next]').onclick=()=>go((S.want||S.page)+1);
    $('[data-no]').onchange=e=>go(e.target.value);
    $('[data-small]').onclick=()=>resize(-STEP);$('[data-big]').onclick=()=>resize(STEP);
  }
  // 「답으로 붙이기」 사진 — 문제를 깐 판은 쓴 데까지만 잘라 가벼운 사진으로. 안 깔았으면 예전 그대로.
  function snapshot(st){
    if(!S||S.st!==st||!S.filled)return '';
    const h=Math.min(st.H,Math.max(st.bgH,inkEnd(st.strokes))+40),k=Math.min(st.dpr,2000/Math.max(st.W,h));
    const c=document.createElement('canvas');c.width=Math.round(st.W*k);c.height=Math.round(h*k);
    c.getContext('2d').drawImage(st.cv,0,0,st.cv.width,h*st.dpr,0,0,c.width,c.height);
    return c.toDataURL('image/jpeg',0.85);
  }
  document.addEventListener('paste',onPaste);
  document.addEventListener('dragover',onDrag);document.addEventListener('drop',onDrag);
  root.BoardFile={mount,snapshot};
})(typeof window!=='undefined'?window:globalThis);
