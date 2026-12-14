// 칸의 값은 그림 번호 + 1, 부호는 방향. 0은 빈터다.
(function(root,factory){
  if (typeof module==='object') module.exports=factory();
  else root.StarWorld=factory();
})(globalThis,()=>{
  'use strict';
  const items = [
    [0,'딸기 오두막',140,18],[1,'벚꽃나무',70,17],[2,'사과나무',60,15],
    [3,'별빛 분수',120,14],[4,'튤립 화단',20,13],[5,'봄날 벤치',40,12],
    [6,'바람 풍차',160,18],[7,'솔나무',30,12],[8,'빨간 우체통',30,10],
    [9,'장미 울타리',20,12],[10,'별 가로등',50,7],[11,'수련 연못',100,17],
    [12,'꽃수레',80,14],[13,'토끼 요정',90,10],[14,'보물 상자',60,10],
    [15,'달빛 천문대',240,18],[17,'장미 분수',180,16],[20,'별빛 궁전',0,25],
    [21,'황금 분수',260,17],[22,'딸기 회전목마',280,19]
  ].map(([id,name,cost,size])=>({id,name,cost,size}));
  const item=v=>items.find(x=>x.id+1===Math.abs(v));
  const base=[0,1,21,2,0, 0,3,0,14,0, 0,5,0,11,0];
  const expansions=[160,240];
  const open=(i,n)=>Number.isInteger(i)&&i>=0&&i<15&&
    (i%5===0?n>=1:i%5===4?n>=2:true);
  function fresh(){return {land:0,night:false,slots:[...base],bag:[4,6],name:'별빛 왕국'};}
  function spent(s) {
    const value=arr=>arr.reduce((sum,v)=>sum+(item(v)?.cost||0),0);
    return value(s.slots)+value(s.bag)-value(base)-value([4,6])+expansions.slice(0,s.land).reduce((a,b)=>a+b,0);
  }
  function valid({slots,land,night}) {
    return Number.isInteger(land)&&land>=0&&land<=2&&typeof night==='boolean'&&
      Array.isArray(slots)&&slots.length===15&&slots[2]===21&&
      slots.every((v,i)=>Number.isInteger(v)&&(!v||open(i,land)&&item(v)&&(i===2||Math.abs(v)!==21)));
  }
  function restore(raw,paid) {
    try{
      const s=JSON.parse(raw);
      if(!s || !valid(s) || !Array.isArray(s.bag)||s.bag.length>150 ||
         !s.bag.every(v=>Number.isInteger(v)&&v>0&&v!==21&&item(v)) ||
         spent(s)>paid || spent(s)<0) return fresh();
      const all=[...s.slots,...s.bag].map(Math.abs);
      for(const v of [...base,4,6]) if(v&&!all.includes(v)) return fresh();
      return {land:s.land,night:s.night,slots:s.slots,bag:s.bag,name:clean(s.name)};
    }catch{return fresh();}
  }
  function clean(v){
    return typeof v==='string'?v.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 ]/g,'').trim().slice(0,12)||'별빛 왕국':'별빛 왕국';
  }
  // 확정할 때만 구매하고, 산 물건은 자리와 보관함 사이에서만 이동한다.
  function apply(state,action,paid){
    const s={...state,slots:[...state.slots],bag:[...state.bag]};
    const {type,index,to,flip}=action;
    if(type==='name') s.name=clean(action.name);
    else if(type==='night') s.night=!s.night;
    else if(type==='expand'&&s.land<2) s.land++;
    else if(type==='store'&&open(index,s.land)&&index!==2&&s.slots[index]&&s.bag.length<150){
      s.bag.push(Math.abs(s.slots[index]));s.slots[index]=0;
    }else if(['shop','bag','move'].includes(type)&&open(to,s.land)&&to!==2){
      if(!Number.isInteger(index)||index<0) return null;
      let v;
      if(type==='move'){
        if(!open(index,s.land)||index===2)return null;
        v=s.slots[index];s.slots[index]=s.slots[to];
      }else{
        if(s.slots[to])return null;
        v=type==='bag'?s.bag.splice(index,1)[0]:index+1;
      }
      if(!item(v)||Math.abs(v)===21)return null;
      s.slots[to]=flip?-v:v;
    }else return null;
    return valid(s)&&spent(s)<=paid?s:null;
  }
  // 풍경에는 보이는 땅과 낮밤, 장식 배치만 그린다.
  function scene(s,editing=false) {
    const path=`<svg viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden="true">
      <defs><pattern id="sk-stone" width="15" height="10" patternUnits="userSpaceOnUse">
        <rect x="1" y="1" width="13" height="8" rx="3" fill="#fff3c9" opacity=".46"/></pattern></defs>
      <g fill="none" stroke-linejoin="round" stroke-linecap="round">
      ${['M300 145 C282 204 332 233 301 288 S285 340 320 402','M69 235 Q175 179 300 203 T555 177'].map(d=>
        `<path d="${d}" stroke="#99ab49" stroke-width="33"/><path d="${d}" stroke="#ecc184" stroke-width="29"/><path d="${d}" stroke="url(#sk-stone)" stroke-width="25"/>`).join('')}
      </g></svg>`;
    const sprite=(id,x,y,w)=>`<img class="sk-fringe" src="kingdom/art/${id}.webp" alt="" style="left:${x}%;bottom:${y}%;width:${w}%">`;
    const rim=[[7,6,63,9],[1,15,72,11],[7,73,73,8],[2,85,61,10],[9,9,5,11],[9,78,5,11],[4,4,27,8],[4,88,29,7],[10,40,3,4.5],[10,55,3,4.5]];
    const trees=[[7,9,37,11],[7,12,26,10],[2,17,35,9],[1,9,16,12],[7,75,38,10],[7,81,24,9],[2,74,19,10],[1,80,41,10]];
    const cells=s.slots.map((v,i)=>{
      if(!open(i,s.land))return '';
      const info=item(v),row=Math.floor(i/5),col=i%5;
      const x=[16,31,50,69,83][col]+(row===1?[-1,-1,0,1,1][col]:0);
      const y=[38,60,83][row]+[4,0,4,0,4][col]-(i===2?1:0);
      const art=v?`<img class="sk-piece ${v<0?'sk-flip':''} ${Math.abs(v)===14?'sk-hopper':''}" draggable="false" src="kingdom/art/${info.id}.webp" alt="">`:'';
      const style=`left:${x}%;top:${y}%;z-index:${row+4};--wide:${(info?.size||12)*100/14}%`;
      if(!editing) return v?`<span class="sk-plot ${i===2?'sk-throne':''}" style="${style}">${art}</span>`:'';
      const label=info?.name||'빈터';
      return `<button type="button" data-lot="${i}" class="sk-plot ${i===2?'sk-throne':''} ${v?'':'sk-empty'}" style="${style}" aria-label="${label} ${i+1}번 자리">${art}<span>${v?'↔':'+'}</span></button>`;
    }).join('');
    return path+rim.concat(trees.slice(4*s.land)).map(a=>sprite(...a)).join('')+cells+
      Array.from({length:15},(_,i)=>`<i class="sk-firefly" style="left:${5+i*37%89}%;top:${12+i*53%76}%;animation-delay:-${i*.41}s"></i>`).join('');
  }
  return {items,item,expansions,open,fresh,spent,restore,valid,apply,scene,clean};
});
