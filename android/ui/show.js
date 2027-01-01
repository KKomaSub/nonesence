(function(){
'use strict';
const $=s=>document.querySelector(s), main=$('#main'), panel=$('#panel'), shade=$('#shade');
const {bank,guests,follow,silence}=window.BANK;
const Q=window.Quiz;
const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const paths={
  settings:'M4 7h7m4 0h5M4 17h3m4 0h9M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  close:'M6 6l12 12M6 18L18 6',
  back:'M20 12H4m7 7-7-7 7-7',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  mic:'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
  audio:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5',
  person:'M10 3a4 4 0 1 0 .1 0ZM3 20v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m2-13v6m-3-3h6',
  trophy:'M7 4h10v6a5 5 0 0 1-10 0ZM7 6H3q0 7 5 6m9-6h4q0 7-5 6m-4 3v5m-4 0h8',
  play:'M7 4l12 8-12 8Z',
  repeat:'M5 7V2m0 5h5M5 7a9 9 0 1 1-1 9',
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12l3 3 5-6'
};
const icon=k=>`<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const btn=(act,body,cls='')=>`<button class="${cls}" data-act="${act}">${body}</button>`;
const host='<img class="host" src="host.svg" alt="">';
const levels=['순한맛','매운맛','불맛','나락'];
const modes={show:'억까 퀴즈쇼',laugh:'넌센스',classic:'기존 퀴즈',guest:'지인 특집'};
const read=(key,def)=>{try{return JSON.parse(localStorage.getItem(key)) || def;}catch(e){return def;}};
const save=(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val));}catch(e){}};
let settings=Object.assign({mode:'show',level:4,count:5,limit:0,voice:true},read('settings',{}));
let state='home',people=[],played=[],deck=[],log=[],mode,index=0,score=0,elapsed=0,clock=0;
let serial=0,speech=null,warning=false,speechTimer,noticeTimer,paused=false,stageTime=0,anchor=0,waiting=false;
let activeCount=0,feedbackList=[],audio=null;
function ding(down){
  if(!settings.voice) return;
  try{
    audio=audio || new AudioContext();
    audio.resume();
    const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
    o.frequency.setValueAtTime(down?440:640,t);
    o.frequency.exponentialRampToValueAtTime(down?170:1040,t+.14);
    g.gain.setValueAtTime(.055,t);g.gain.exponentialRampToValueAtTime(.0001,t+.2);
    o.connect(g);g.connect(audio.destination);o.start();o.stop(t+.21);
  } catch(e){}
}
function toast(msg){
  clearTimeout(noticeTimer);$('#toast').textContent=msg;$('#toast').hidden=false;
  noticeTimer=setTimeout(()=>$('#toast').hidden=true,4000);
}
function modal(title,body){
  panel.innerHTML=`<div class="line"><h2>${title}</h2>${btn('close',icon('close'),'plain gray')}</div>${body}`;
  shade.hidden=false;panel.scrollTop=0;
}
function close(){if(readingList){stop();readingList=null;}shade.hidden=true;panel.innerHTML='';}
function topbar(){
  $('.brand').innerHTML=state==='home'?'<img src="logo.svg" width="30" alt=""><b>퀴즈팝</b>':icon('back')+(state==='cast'?'홈':'끝내기');
  $('#voice').innerHTML=icon(settings.voice?'audio':'mute')+(settings.voice?'읽기 켜짐':'읽기 꺼짐');
  $('#voice').setAttribute('aria-pressed',settings.voice);
  const menu=$('#menu');
  menu.hidden=state!=='home' && state!=='cast';
  menu.innerHTML=icon('settings');
}
function render(next,content){
  state=next;
  topbar();close();
  main.className=state;
  main.innerHTML=content;
  window.scrollTo(0,0);
}
function stop(){
  ++serial;clearTimeout(speechTimer);speech=null;Stage.stop();
  document.querySelectorAll('.reading').forEach(e=>e.classList.remove('reading'));
}
function narrate(raw,finish){
  stop();
  const lines=HostVoice.script(raw);
  if(!settings.voice || paused){if(finish) finish();return;}
  let i=0;
  function part(ok){
    clearTimeout(speechTimer);
    document.querySelectorAll('.reading').forEach(e=>e.classList.remove('reading'));
    if(!ok || i>=lines.length || !settings.voice || paused){
      speech=null;
      if(!ok){
        settings.voice=false;topbar();
      }
      if(!ok && !warning){
        toast('한국어 오프라인 음성이 없어 자막으로 진행해요. 기기 음성 합성 설정을 확인해 주세요.');
        warning=true;
      }
      if(finish)finish();
      return;
    }
    const {text,target,rate,pitch,gap}=lines[i++];
    if(target && $(target)) $(target).classList.add('reading');
    const token=++serial;
    speech=null;
    speechTimer=setTimeout(()=>{
    if(token!==serial)return;
    speech=part;
    speechTimer=setTimeout(()=>{if(token===serial){Stage.stop();part(false);}},Math.max(8500,text.length*320+2500));
    Stage.speak(text,token,rate,pitch);
    },gap);
  }
  part(true);
}
function spoken(id,ok){
  if(Number(id)===serial && speech) speech(ok);
}
const regular=()=>mode==='classic'||mode==='laugh';
const difficulty=()=>settings.mode==='show'?levels[settings.level-1]:['쉬움','보통','어려움','극악'][settings.level-1];
const timeText=()=>settings.limit?settings.limit+'초':'무제한';
const optionsText=()=>`${state==='cast'?'지인 특집':difficulty()} · ${state==='cast'?Math.min(settings.count,15):settings.count}문제 · ${timeText()}`;
function home(){
  stop();clearInterval(clock);waiting=false;paused=false;
  clearAll();deck=[];log=[];feedbackList=[];Stage.release();
  const show=settings.mode==='show';
  render('home',`<div class="poster">
    ${show?'<img class="title" src="show-title.svg" alt="억까 퀴즈쇼">':'<h1>'+modes[settings.mode]+'</h1>'}${host}</div>
    <div class="sample card">
      ${show?`<div class="eyebrow">미리 보기</div>
      <div class="talk"><b>MC</b><span>첫 출연, 누구 덕분인가요?</span></div>
      <div class="talk"><b>나</b><span>엄마요!</span></div>
      <div class="cut"><em>속보</em><b>아버지 공로 전면 부인</b></div>`:
      '<div class="eyebrow">정답 맞히기</div><h2>보기 4개 중 정답을 고르세요.</h2><p>답을 고르면 해설이 나와요.</p>'}
    </div>
    <h3 class="pitch">${show?'뭘 골라도 억까! 논란이 클수록 고득점.':'정답을 많이 맞힐수록 높은 순위!'}</h3>
    ${btn('cast',icon('person')+'내 연락처로 퀴즈하기'+icon('arrow'),'big yellow')}
    ${btn('start',icon('play')+(show?'바로 출연하기':modes[settings.mode]+' 시작'),'big white')}
    <div class="foot">${btn('menu',icon('settings')+optionsText(),'plain') }${btn('board',icon('trophy')+'기록','plain')}</div>`);
}
function settingPanel(){
  const guest=state==='cast';
  const field=(key,title,values,labels,selected=settings[key])=>`<h4>${title}</h4><div class="segments">${values.map((v,n)=>btn('set:'+key+':'+v,labels[n],selected===v?'selected':'')).join('')}</div>`;
  modal('방송 설정',`${guest?'':field('mode','퀴즈 선택',['show','laugh','classic'],['억까쇼','넌센스','기존 퀴즈'])+
     field('level','난이도',[1,2,3,4],settings.mode==='show'?levels:['쉬움','보통','어려움','극악'])}
    ${guest?field('count','지인 특집 문제 수',[5,10,15],['5개','10개','15개'],Math.min(settings.count,15)):field('count','문제 수',[5,10,15,20,30],[5,10,15,20,30])}
    ${field('limit','문제당 제한시간',[5,10,15,30,0],['5초','10초','15초','30초','무제한'])}
    <p>MC가 질문과 보기를 다 읽은 뒤 시간이 흘러요.</p>
    ${btn('close','확인','big yellow')}`);
}
let incoming=[],pool=[],readNames=true,readingList=null;
function receive(rows,start){
  if(state!=='cast')return;
  if(start)incoming=[];
  for(const row of rows)incoming.push(row);
}
function listed(initial){
  if(state!=='cast'){incoming=[];Stage.resetBook();return;}
  if(initial){Book.load(incoming);people=[];pool=[];}
  else {
    Book.update(incoming);
    const matched=incoming.filter(x=>x.used).length;
    toast(matched?matched+'명의 문자에서 소재를 확인했어요.':'일반 SMS가 없어 이름으로 진행해요.');
  }
  incoming=[];cast();
}
function clearAll(){
  stop();incoming=[];pool=[];people=[];played=[];readNames=true;
  Book.reset();Stage.resetBook();
}
function chooseCast(n){
  const list=Book.active();
  const allowed=new Map(list.map(p=>[p.id,p]));
  const need=Math.min(n,list.length),chosen=[];
  pool=pool.filter(id=>allowed.has(id));
  while(chosen.length<need){
    if(!pool.length)pool=Q.shuffle(list.map(g=>g.id).filter(id=>!chosen.includes(id)));
    chosen.push(pool.pop());
  }
  return chosen.map(id=>allowed.get(id));
}
function listenNames(){
  const rows=Book.active();
  if(!rows.length)return;
  stop();modal('이름 차례로 듣기',`<p>선택한 이름을 기기의 한국어 음성으로 읽어요.</p>
    <div class="roll"><small id="position"></small><h2 id="rollName"></h2></div>
    <div class="bookControls">${btn('before','이전') }${btn('hold','일시 정지') }${btn('after','다음')}</div>
    ${btn('close','듣기 종료','big yellow')}`);
  readingList={rows,at:0,paused:false};
  settings.voice=true;topbar();playName();
}
function playName(){
  const r=readingList;
  if(!r)return;
  r.paused=false;
  const name=r.rows[r.at].name;
  $('#position').textContent=(r.at+1)+' / '+r.rows.length;
  $('#rollName').textContent=name;
  $('[data-act=hold]').textContent='일시 정지';
  $('[data-act=before]').disabled=r.at===0;
  $('[data-act=after]').disabled=r.at===r.rows.length-1;
  narrate([[name,'#rollName','name']],()=>{
    if(readingList!==r)return;
    if(!settings.voice || r.at+1>=r.rows.length){
      r.paused=true;
      $('[data-act=hold]').textContent=settings.voice?'처음부터 듣기':'다시 시도';
      if(settings.voice)r.done=true;
      return;
    }
    speechTimer=setTimeout(()=>{if(readingList===r&&!r.paused){r.at++;playName();}},240);
  });
}
function nameSwitch(){
  return btn('names',icon(readNames?'audio':'mute')+(readNames?'퀴즈에서 이름 읽기 켜짐':'퀴즈에서 이름 대신 게스트로 읽기'),'nameSwitch');
}
function cast(){
  stop();Stage.protect();
  if(Book.count()){
    const n=Book.active().length,k=Math.min(settings.count,15,n);
    render('cast',`<div class="side">${host}<div><span class="air">지인 특집</span><h1>오늘의 출연진</h1></div></div>
      <div class="card crew">${Book.html()}${nameSwitch()}</div>
      ${btn('guest','맞춤 퀴즈 시작'+icon('arrow'),'big yellow')}
      <div class="rosterNote">${n>k?'선택한 '+n+'명 중 이번 판에는 '+k+'명이 무작위로 나와요.':'선택한 '+n+'명이 돌아가며 등장해요.'}</div>
      <div class="foot">${btn('menu',icon('settings')+optionsText(),'plain')}${btn('clear','명단 지우기','plain')}</div>`);
    return;
  }

  render('cast',`<div class="side">${host}<div><span class="air">지인 특집</span><h1>누구와 출연할까요?</h1></div></div>
    <div class="card crew">
    ${people.length?`<div class="line"><h3>출연진 ${people.length}</h3>${btn('clear','모두 지우기','plain purple')}</div>
      <p>쓸 소재만 남겨 주세요. 여러 명이면 돌아가며 등장해요.</p>
      ${people.map((g,i)=>`<article class="member">
        <div class="line"><b>${esc(g.name)} <small>${g.used?'문자 '+g.used+'건 반영':'별명만 사용'}</small></b>${btn('remove:'+i,'빼기','plain gray')}</div>
        <div class="chips">${Object.keys(Q.tags).filter(k=>g[k]).map(k=>btn('toggle:'+i+':'+k,(g.off.includes(k)?'':'✓ ')+Q.label(g,k),g.off.includes(k)?'':'selected')).join('')||'우정 테스트로 진행해요.'}</div>
      </article>`).join('')}`:`<h2>친구와 나눈 문자로 만드는<br>둘만의 억까 퀴즈</h2>
      <div class="clue">대화에 ‘ㅋㅋ’가 많다면?</div>
      <div class="sampleQ">“웃음 참기 결승에서 ‘ㅋ’를 보낸 게 들켰습니다. 항의하세요.”</div>`}
    ${people.length?nameSwitch():btn('loadbook',icon('person')+'연락처 전체 불러오기','big yellow')}
    ${btn('pick',people.length?'연락처 한 명 더 고르기':'한 명만 고르기','big outline')}
    ${btn('manual','별명 입력 · 문자 붙여넣기','textbtn')}
    </div>
    ${people.length?btn('guest','맞춤 퀴즈 시작'+icon('arrow'),'big yellow')+btn('menu',icon('settings')+optionsText(),'plain setup'):''}
    <div class="privacy">${icon('shield')}<div>동의한 범위에서만 이름과 번호를 읽어요. 문자 분석은 선택 사항이에요. 홈으로 가면 명단을 지워요.</div></div>
    ${people.length?'':btn('demo','예시 대화로 체험하기','plain setup')}`);
}
function guest(item){
  if(state!=='cast' || Book.count())return;
  if(people.some(g=>g.name===item.name))return toast('같은 별명이 있어요. 다른 별명으로 추가해 주세요.');
  people.push(Object.assign({off:[]},item));cast();
}
function begin(personal){
  mode=personal?'guest':settings.mode;
  if(personal){
    const count=Math.min(15,settings.count);
    const group=Book.count()?chooseCast(count):Q.shuffle(people).slice(0,count);
    if(!group.length)return;
    deck=Q.custom(guests,group,count,played);
    played=deck.map(q=>q.source);
  }else{
    const recent=read('seen',[]);
    deck=Q.regular(bank,mode,settings.level,settings.count,recent);
    const ids=deck.map(q=>q.id);
    save('seen',recent.filter(id=>!ids.includes(id)).concat(ids).slice(-400));
  }
  activeCount=deck.length;elapsed=0;index=0;score=0;log=[];feedbackList=[];
  ding(false);ask();
}
function meter(){
  return `<div class="line meter"><span><b>Q${String(index+1).padStart(2,'0')}</b> / ${activeCount}</span>
  <strong>${regular()?'정답 '+score+'개':'화제성 '+score+'점'}</strong>
  <span id="clock">${state==='ask'?timeText():''}</span></div>
  <div class="track"><div style="width:${(index+1)/activeCount*100}%"></div></div>`;
}
function ask(){
  clearInterval(clock);waiting=true;stageTime=0;anchor=0;
  const q=deck[index];state='ask';
  render('ask',`${meter()}
  <div class="desk">${host}<div><span class="air">${index===activeCount-1?'마지막 질문':'ON AIR'}</span><div class="hint">${q.hint?'지인 특집 · '+esc(q.hint):regular()?'정답을 골라 주세요':'내 대답을 골라 주세요'}</div></div>
  ${btn('replay',icon('repeat')+'다시 듣기','plain')}</div>
  <div class="question card"><h2>${esc(q.prompt)}</h2></div>
  <div class="choices">${q.options.map((x,i)=>btn('answer:'+i,`<b>${i+1}</b><span>${esc(x)}</span>`,'choice opt'+i)).join('')}</div>
  ${regular()?'':'<p class="tip">어떤 대답이 가장 큰 논란을 만들까요?</p>'}`);
  readQuestion(true);
}
function readQuestion(first){
  const q=deck[index];
  const lines=[];
  if(!regular() && first && (index===0 || index===activeCount-1))lines.push([index===0?'자, 첫 질문입니다!':'이제, 마지막 질문이네요.','.question','intro']);
  const question=mode==='guest' && !readNames?q.spoken:q.prompt;
  lines.push([question,'.question',regular()?'classic':'question']);
  q.options.forEach((o,i)=>lines.push([['일 번','이 번','삼 번','사 번'][i]+', '+o,'.opt'+i,regular()?'classic':'option']));
  if(waiting && settings.voice)$('#clock').textContent='낭독 중';
  narrate(lines,runClock);
}
function runClock(){
  if(paused || !waiting || state!=='ask')return;
  waiting=false;anchor=performance.now();
  clearInterval(clock);clock=setInterval(tick,120);tick();
}
function tick(){
  if(paused || waiting || state!=='ask')return;
  const rem=settings.limit*1000-stageTime-(performance.now()-anchor);
  $('#clock').textContent=settings.limit?Math.max(0,Math.ceil(rem/1000))+'초':'무제한';
  $('#clock').className=settings.limit && rem<4000?'urgent':'';
  if(settings.limit && rem<=0)answer(-1);
}
function answer(n){
  if(state!=='ask' || paused)return;
  stop();clearInterval(clock);
  const ms=stageTime+(waiting?0:performance.now()-anchor);
  if(settings.limit && ms>=settings.limit*1000)n=-1;
  waiting=false;elapsed+=Math.round(n<0?settings.limit*1000:ms);
  const q=deck[index],edit=Q.grade(q,n,silence);
  score+=edit.points;
  const r={q,n,edit,choice:n<0?'시간 초과 · 침묵':q.options[n]};
  log.push(r);ding(!edit.points||edit.points===50);response();
}
function readResult(){
  const r=log[index],edit=r.edit;
  if(r.excuse) narrate([['해명 속보! '+r.excuse[1],'.cut'],[r.excuse[2],'.say']]);
  else if(regular())narrate([[edit.title+' 정답은 '+r.q.options[r.q.correct],'.cut'],[edit.mc,'.say']]);
  else narrate([[(index===0?'속보입니다. ':'')+edit.title,'.cut'],[edit.mc,'.say']]);
}
function response(){
  const r=log[index],q=r.q,e=r.edit,second=r.excuse;
  const title=regular()?q.options[q.correct]:second?second[1]:e.title;
  const desc=regular()?'정답':second?'2차 속보':'속보';
  state='response';
  render('response',`${meter()}
    <div class="card outcome"><div class="context">${esc(q.prompt)}</div>
    <div class="answered"><small>내가 한 말</small><div>“${esc(r.choice)}”</div><b>${regular()?e.title:'+'+e.points+'점'}</b></div>
    ${second?`<div class="old">${esc(e.title)}</div><div class="answered"><small>내 해명</small><div>“${esc(second[0])}”</div></div>`:''}
    <h4>${regular()?'정답 공개':'제작진이 뽑은 자막'}</h4>
    <div class="cut"><em>${desc}</em><b>${esc(title)}</b></div>
    <div class="say">${host}<div><small>${regular()?'해설':'MC 팝이'}</small>${esc(second?second[2]:e.mc)}</div></div>
    </div>
    ${btn('next',(index+1===activeCount?'결과 보기':'다음 질문')+icon('arrow'),'big yellow')}
    <div class="foot">
    ${regular()?'':second?'':btn('defend','해명할래요','plain')}
    ${regular()?'':btn('edits','다른 답 보기','plain')}
    ${btn('replay',icon('repeat')+'다시 듣기','plain')}</div>`);
  readResult();
}
function defend(){
  if(state!=='response' || regular() || log[index].excuse)return;
  stop();
  if(!feedbackList.length)feedbackList=Q.shuffle(follow);
  const r=log[index];
  if(!r.options)r.options=feedbackList.splice(0,3);
  modal('마지막 해명 기회!',`<p>해명도 속보로 나갑니다. 점수는 그대로예요.</p>
    ${r.options.map((x,i)=>btn('excuse:'+i,esc(x[0]),'reply')).join('')}`);
}
function edits(){
  const r=log[index];
  stop();
  modal('다른 답을 골랐다면?',r.q.stories.map((s,i)=>`<article class="edit ${i===r.n?'mine':''}"><small>${esc(r.q.options[i])} · +${s.points}점</small><h3>${esc(s.title)}</h3>${esc(s.mc)}</article>`).join(''));
}
function recordKey(){
  return 'score-'+[settings.mode,settings.level,settings.limit,settings.count].join('-');
}
function ranking(){
  const list=read(recordKey(),[]);
  modal('이 기기의 기록',`<p>${modes[settings.mode]} · ${optionsText()}</p>
    ${list.length?list.slice(0,10).map((o,i)=>`<div class="entry"><b>${i+1}위</b> ${o.total}${settings.mode==='show'?'점':'개'} <small>${(o.ms/1000).toFixed(1)}초</small></div>`).join(''):'<div class="edit">이 설정에서 완료한 방송이 없어요.</div>'}
    <p>지인 특집은 기록을 저장하지 않아요. 전국 랭킹은 웹에서 따로 도전할 수 있어요.</p>
    ${btn('online','웹 퀴즈쇼 열기 ↗','big outline')}`);
}
function finish(){
  stop();
  let place='';
  if(mode!=='guest'){
    const list=read(recordKey(),[]);
    const rank=1+list.filter(o=>o.total>score || (o.total===score && o.ms<elapsed)).length;
    const old=list.length+1;
    const pct=Math.ceil(1000*rank/old)/10;
    place=`<p class="place">이 기기 · ${old===1?'첫 기록':old+'판 중 상위 '+pct+'%'}${rank<=10?' · '+rank+'위':''}</p>`;
    list.push({total:score,ms:elapsed});
    save(recordKey(),list.sort((a,b)=>b.total-a.total || a.ms-b.ms).slice(0,500));
  }
  const hot=log.reduce((a,b)=>a.edit.points>=b.edit.points?a:b);
  const avg=score/activeCount;
  const title=regular()?'오늘의 정답 수':avg>=40?'올해의 방송 사고':avg>=30?'실시간 검색어 1위':avg>=20?'떠오르는 논란의 주인공':avg?'예능 신인상':'침묵의 달인';
  const unit=regular()?score+' / '+activeCount+'개':'화제성 '+score+'점';
  render('finish',`<div class="side">${host}<div><span class="air">방송 종료</span><h1>${title}</h1></div></div>
    <div class="card summary"><div class="bigscore">${unit}</div>
    ${mode==='guest'?'<p class="place">지인 특집 · 기록 저장 안 함</p>':place}
    ${regular()?'':`<h4>최고의 순간</h4><div class="context">${esc(hot.q.prompt)}</div>
    <h3>“${esc(hot.choice)}”</h3><div class="cut"><em>속보</em><b>${esc(hot.edit.title)}</b></div>`}
    ${btn('review','방송 다시 보기','textbtn')}</div>
    ${btn('again','한 판 더'+icon('repeat'),'big yellow')}
    ${btn('home',mode==='guest'?'출연진 지우고 홈으로':'홈으로','big white')}`);
  narrate([['오늘의 방송은 여기까지! '+title+'. '+unit,'.bigscore']]);
}
function review(){
  stop();
  modal('방송 다시 보기',log.map((r,i)=>`<article class="edit"><small>${i+1} · ${esc(r.q.prompt)}</small><h3>“${esc(r.choice)}”</h3>
    <b>${regular()?'정답 '+esc(r.q.options[r.q.correct]):esc(r.edit.title)+' · +'+r.edit.points+'점'}</b>
    <div>${esc(r.edit.mc)}</div>
    ${r.excuse?'<p>해명 “'+esc(r.excuse[0])+'”<br>'+esc(r.excuse[1])+'<br>'+esc(r.excuse[2])+'</p>':''}</article>`).join(''));
}
function pause(){
  if(paused)return;
  paused=true;stop();if(readingList)close();clearInterval(clock);
  if(state==='ask' && !waiting)stageTime+=performance.now()-anchor;
}
function resume(){
  if(!paused)return;
  paused=false;
  if(state==='ask'){
    if(waiting)readQuestion(false);
    else {waiting=true;runClock();}
  }
}
function back(){
  if(!shade.hidden){close();return;}
  if(state==='home'){Stage.exit();return;}
  if(state==='finish' || (state==='cast' && !people.length && !Book.count())){home();return;}
  modal('홈으로 돌아갈까요?',`<p>${people.length||Book.count()?'출연자와 대화 분석 결과가 지워져요.':'진행 중인 기록은 남지 않아요.'}</p>
    ${btn('home','끝내고 홈으로','big yellow')}${btn('close','계속하기','textbtn')}`);
}
function replay(){
  settings.voice=true;save('settings',settings);topbar();
  if(state==='ask')readQuestion(false);
  else if(state==='response')readResult();
}
function erase(){if(people.length || Book.count() || state==='cast')home();}
Book.init({modal,close,stop,cast,toast,esc,icon,analyze:()=>Stage.analyze(JSON.stringify(Book.active().map(g=>g.id)))});
window.Show={guest,spoken,pause,resume,back,erase,batch:receive,listed};
document.addEventListener('click',e=>{
  if(e.target===shade){close();return;}
  const el=e.target.closest('[data-act]');
  if(!el || (!shade.hidden && !panel.contains(el)))return;
  const [act,a,b]=el.dataset.act.split(':');
  switch(act){
    case 'back':if(state!=='home')back();break;
    case 'home':home();break;
    case 'menu':settingPanel();break;
    case 'set':
      settings[a]=a==='mode'?b:Number(b);save('settings',settings);
      if(state==='home')home();else cast();settingPanel();break;
    case 'close':close();break;
    case 'voice':
      settings.voice=!settings.voice;save('settings',settings);topbar();
      if(!settings.voice){stop();if(waiting)runClock();}
      else if(state==='home' || state==='cast')narrate([['안녕하세요! 억까 퀴즈쇼 진행자 팝이입니다.']]);
      else replay();
      break;
    case 'replay':replay();break;
    case 'cast':cast();break;
    case 'pick':Stage.pick();break;
    case 'manual':Stage.manual();break;
    case 'demo':guest({name:'예시 친구',used:16,meet:4,laugh:8,food:5});break;
    case 'remove':people.splice(+a,1);played=[];cast();break;
    case 'clear':clearAll();cast();break;
    case 'loadbook':Stage.loadAll();break;
    case 'readbook':listenNames();break;
    case 'names':readNames=!readNames;cast();break;
    case 'before':case 'after':
      if(readingList){
        const r=readingList;r.done=false;
        r.at=Math.max(0,Math.min(r.rows.length-1,r.at+(act==='before'?-1:1)));playName();
      }break;
    case 'hold':
      if(readingList){
        const r=readingList;
        if(r.paused){settings.voice=true;topbar();if(r.done){r.done=false;r.at=0;}playName();}
        else {r.paused=true;stop();el.textContent='계속 듣기';}
      }break;
    case 'toggle':{
      const off=people[+a].off;
      if(off.includes(b))off.splice(off.indexOf(b),1);else off.push(b);
      const y=window.scrollY;cast();window.scrollTo(0,y);break;
    }
    case 'guest':begin(true);break;
    case 'start':begin(false);break;
    case 'answer':answer(+a);break;
    case 'next':if(state==='response'){if(++index===activeCount)finish();else ask();}break;
    case 'defend':defend();break;
    case 'excuse':log[index].excuse=log[index].options[+a];ding(true);response();break;
    case 'edits':edits();break;
    case 'again':begin(mode==='guest');break;
    case 'review':review();break;
    case 'board':ranking();break;
    case 'online':close();Stage.online();break;
  }
});
home();
})();
