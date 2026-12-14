(() => {
  'use strict';
  const map=document.querySelector('.sk-map'),status=document.getElementById('status');
  const day=document.getElementById('day'),party=document.getElementById('party');
  function light(night){
    map.classList.toggle('sk-night',night);
    day.textContent=night?'낮 풍경 보기':'밤 풍경 보기';
  }
  function show(){
    const scene=window.StarInvite.decode(location.hash.slice(1));
    map.hidden=document.querySelector('.sk-toggles').hidden=!scene;
    map.replaceChildren();
    if(!scene){
      status.textContent='초대장이 잘렸거나 올바르지 않아요. 친구에게 링크를 다시 받아 주세요.';
      return;
    }
    map.innerHTML=window.StarWorld.scene(scene);
    light(scene.night);
    status.textContent='초대장을 만들 때의 모습이에요. 여기서 바꾼 풍경은 친구의 왕국에 저장되지 않아요.';
  }
  day.onclick=()=>light(!map.classList.contains('sk-night'));
  party.onclick=()=>{
    if(map.hidden||party.disabled)return;
    party.disabled=true;
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const group=document.createElement('div');
    group.className='sk-party';
    map.append(group);
    for(const [x,y,t] of [[22,38,0],[73,27,220],[49,55,460]]){
      for(let i=0;i<16;i++){
        const star=document.createElement('i'),a=i*Math.PI/8;
        star.className='sk-pop';star.textContent=i%2?'✦':'✧';
        star.style.left=x+'%';star.style.top=y+'%';
        star.style.color=['#fff8ce','#ffe168','#fff','#ffbbdc'][i%4];
        const end=`translate(${Math.cos(a)*76}px,${Math.sin(a)*68}px)`;
        group.append(star);
        if(still||!star.animate)star.style.transform=end;
        else star.animate([{opacity:0,transform:'scale(.2)'},{opacity:1,offset:.35},
          {opacity:0,transform:end+' rotate(150deg)'}],{duration:900,delay:t,fill:'both'});
      }
    }
    setTimeout(()=>{group.remove();party.disabled=false;},1450);
  };
  window.addEventListener('hashchange',show);
  show();
})();
