import {present,flashback,finale} from './studio.js';
const $ = s => document.querySelector(s);
const icon = name => '<svg class="ico" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const escapeHTML = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function read(key,fallback) {
  try {return JSON.parse(localStorage['qp-'+key]) ?? fallback;} catch {return fallback;}
}
function save(key,value) {
  try {localStorage['qp-'+key]=JSON.stringify(value);} catch {}
}
const schema = {
  pack:[[2,'억까 퀴즈쇼'],[1,'넌센스·억까'],[0,'기존 문제']],
  level:[[1,'쉬움'],[2,'보통'],[3,'어려움'],[4,'극악']],
  limit:[[5,'5초'],[10,'10초'],[15,'15초'],[30,'30초'],[0,'무제한']],
  count:[5,10,15,20,30].map(n=>[n,n+'개'])
};
const routes=['classic','laugh','show'];
const pack=routes.indexOf(new URLSearchParams(location.search).get('pack'));
const studio=pack<0 || pack===2;
const config={pack:studio?2:pack,level:2,limit:studio?0:15,count:10};
const classicLevels=schema.level;
const showLevels=[[1,'순한맛'],[2,'매운맛'],[3,'불맛'],[4,'나락']];
if(studio) schema.level=showLevels;
const packCounts=$('#packs').dataset;
const packSize=v=>packCounts[routes[v]];
const configKey=studio?'broadcast':'config';
const packName=()=>schema.pack.find(([value])=>value===config.pack)[1];
const names=['',...schema.level.map(([,name])=>name)];
const modal=$('#modal');
const historyKey=studio?'broadcast-history':'history';
const recent=read(historyKey,[]);
let stage='setup',sound=read('audio',true),context,timer,toastTimer,runId=0;
let question=null,feedback=null,busy=false,token='',deadline=0,seen=Array.isArray(recent)?recent:[];
const results=[];
function face(level) {
  const shapes=[
    '<circle cx="18" cy="17" r="14.5" fill="#80e7aa"/><path d="M13 12v4m10-4v4M12 21q6 8 12 0"/>',
    '<path fill="#ffdc4a" d="M12 2h12l9 9v12l-9 9H12l-9-9V11z"/><path d="M11 12l4 2m10-2-4 2M14 15v2m8-2v2m-10 5q8 5 13-2"/>',
    '<path fill="#ff829c" d="M5 12Q1 8 3 1l9 5q6-2 12 0l9-5q2 7-2 11a14 14 0 1 1-26 0Z"/><path d="M9 13l6 3m12-3-6 3m-7 0v2m8-2v2M12 22l3 2 3-2 3 2 3-2"/>',
    '<path fill="#7753cc" d="M9 8 4 1Q1 9 5 15C0 29 12 33 18 33S36 29 31 15Q35 9 32 1L27 8Q18 3 9 8Z"/><path fill="#ffdb4c" d="m8 12 8 5Q8 21 8 12Zm20 0-8 5q8 4 8-5Z" stroke-width="1.6"/><path fill="white" d="M10 22Q18 25 26 22Q18 34 10 22Z" stroke-width="1.7"/>'
  ];
  return '<svg class="face" viewBox="0 0 36 34" fill="none" stroke="#201b25" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shapes[level-1]+'</svg>';
}
function options(){
  const saved=read(configKey,{})||{};
  document.body.classList.toggle('studio',studio);
  $('#settings').open=!studio;
  if(studio)$('#levelTitle').textContent='억까 강도';
  if(!studio){
    document.title='넌센스 억까퀴즈 · 퀴즈팝';
    $('h1 img').src='/title.svg';
    $('h1 img').height=244;
    $('h1 img').alt='넌센스 억까퀴즈';
    $('.mascot').src='/pop.svg';
    $('#start').innerHTML='퀴즈 시작'+icon('go');
    $('.total').textContent=packName()+' '+packSize(config.pack)+'문제';
  }
  $('#switch').onclick=()=>popup('퀴즈 선택',schema.pack.map(([v,label])=>
    '<a class="pickPack'+(v===config.pack?' current':'')+'" href="/?pack='+routes[v]+'">'+label+
    '<small>'+packSize(v)+'문제</small>'+icon('go')+'</a>').join(''));
  for(const [key,values] of Object.entries(schema)) {
    if(key==='pack')continue;
    if(values.some(([v])=>v===saved[key])) config[key]=saved[key];
    const group=$('#'+key+'s');
    for(const [value,label] of values) {
      const btn=document.createElement('button');
      btn.innerHTML=(key==='level'?face(value):'')+label;
      btn.setAttribute('aria-pressed',value===config[key]);
      btn.onclick=()=>{
        if(busy)return;
        config[key]=value;
        for(const el of group.children) el.setAttribute('aria-pressed',el===btn);
        save(configKey,config);
        if(studio)paintVoice();
        tone('click');
      };
      group.append(btn);
    }
  }
}
function tone(kind) {
  if(!sound)return;
  try {
    context??=new AudioContext();
    if(context.state==='suspended') context.resume();
    const osc=context.createOscillator(), gain=context.createGain(), t=context.currentTime;
    const [a,b,d]=({yes:[540,1160,.17],no:[235,100,.19],start:[320,780,.15],click:[460,610,.055]})[kind];
    osc.frequency.setValueAtTime(a,t);
    osc.frequency.exponentialRampToValueAtTime(b,t+d);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(.08,t+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    osc.connect(gain).connect(context.destination);
    osc.start();osc.stop(t+d);
  }catch{}
}
function paintSound(){
  $('#sound').innerHTML=icon(sound?'sound':'mute');
  $('#sound').setAttribute('aria-label',$('#sound').title=sound?'효과음 끄기':'효과음 켜기');
}
$('#sound').onclick=()=>{sound=!sound;save('audio',sound);tone('click');paintSound();};
function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').hidden=false;
  $('#toast').textContent=message;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2600);
}
// The browser reads only the public show script. Never hold up the game for audio.
const speech=studio && window.SpeechSynthesisUtterance && window.speechSynthesis;
let autoVoice=!!speech && read('narrator',false)===true;
let currentLine=null, speaking=null, breakTimer;
// Warming up the list now lets browsers load installed voices before the first cue.
if(speech)try{speech.getVoices();}catch{}
const digits='영일이삼사오육칠팔구';
function koreanNumber(number) {
  if(number==='0')return '영';
  if(number.length>4||/^0/.test(number))return [...number].map(n=>digits[n]).join(' ');
  return [...number].map((n,i)=>{
    const place=number.length-i-1;
    return n==='0'?'':(place&&n==='1'?'':digits[n])+['','십','백','천'][place];
  }).join('');
}
function counter(number){
  if(+number===0||+number>=100)return koreanNumber(number);
  if(+number===20)return '스무';
  const tens=['','열','스물','서른','마흔','쉰','예순','일흔','여든','아흔'];
  const ones=['','한','두','세','네','다섯','여섯','일곱','여덟','아홉'];
  return tens[Math.floor(+number/10)]+ones[+number%10];
}
function spokenText(text){
  return text
    .replace(/ㅋ{2,}/g,'크크크').replace(/ㅎ{2,}/g,'하하').replace(/ㅇㅇ+/g,'응응')
    .replaceAll('ㅇㅋ','오케이').replaceAll('ㄴㄴ','노노').replaceAll('ㄱㄱ','고고')
    .replaceAll('4K','포케이').replaceAll('TV','티비').replaceAll('MC','엠씨').replaceAll('X','엑스')
    .replace(/(\d{4,})번/g,(_,number)=>[...number].map(n=>digits[n]).join(' ')+' 번')
    .replace(/(\d+)(명|시간|개(?!월)|살|번째)/g,(_,number,unit)=>counter(number)+' '+unit)
    .replace(/(\d+)\.(\d+)/g,(_,a,b)=>koreanNumber(a)+' 점 '+[...b].map(n=>digits[n]).join(' '))
    .replace(/\d+/g,koreanNumber)
    .replace(/[…]+\s*/g,', ').replace(/[‘’“”]/g,'').replace(/, *([!?.]|$)/g,'$1').trim();
}
function voiceRank(v){
  // Prefer high-quality Korean voices to shifting the pitch of a generic one.
  const enhanced=/natural|neural|premium|enhanced|siri|고품질|프리미엄|자연스러운/i.test(v.name);
  return (enhanced?10:0)+(v.default?2:0)+(v.localService?1:0);
}
function koreanVoices(){
  return speech.getVoices().filter(v=>/^ko(?:[-_]|$)/i.test(v.lang)).sort((a,b)=>voiceRank(b)-voiceRank(a));
}
function paintVoice(){
  $('#summary').textContent=names[config.level]+' · '+config.count+'문제 · '+(config.limit?config.limit+'초':'무제한');
  $('#readAloud').disabled=!speech;
  $('#readAloud').setAttribute('aria-checked',String(autoVoice));
  $('#voiceNote').hidden=!!speech && !(autoVoice && config.limit);
  $('#voiceNote').textContent=!speech?'이 브라우저에서는 음성을 지원하지 않아요.':'읽는 동안에도 제한시간은 흘러요.';
  $('#voice').innerHTML=icon('mic')+'음성 '+(autoVoice?'켬':'끔');
  $('#voice').setAttribute('aria-pressed',String(autoVoice));
  $('#voice').title='진행자 자동 읽기';
}
function hush(){
  clearTimeout(breakTimer);
  if(!speaking)return;
  speaking=null;
  document.body.classList.remove('talking');
  speech.cancel();
}
function speak(script){
  hush();
  if(!script || !speech || document.hidden || modal.open)return;
  const cues=typeof script==='string'?[{text:script}]:script;
  function play(index,localOnly=false){
    if(document.hidden || modal.open)return;
    const {text,role='host'}=cues[index];
    try{
      const line=new SpeechSynthesisUtterance(spokenText(text));
      line.lang='ko-KR';
      line.rate=role==='news' ? 0.97 : role==='choice' ? 1 : 1.03;
      const voices=koreanVoices();
      const [host,anchor]=voices;
      const local=voices.find(v=>v.localService);
      // Give headlines a separate anchor only if its quality matches the host's.
      const useAnchor=role==='news' && anchor && voiceRank(host)-voiceRank(anchor)<=3;
      const selected=localOnly ? local : useAnchor ? anchor : host;
      if(selected)line.voice=selected;
      speaking=line;
      line.onstart=()=>{if(speaking===line)document.body.classList.add('talking');};
      line.onend=line.onerror=e=>{
        if(speaking!==line)return;
        speaking=null;
        document.body.classList.remove('talking');
        if(e.error){
          if(e.error==='canceled'||e.error==='interrupted')return;
          if(!localOnly && local && !selected.localService)return play(index,true);
          return voiceUnavailable();
        }
        const next=cues[index+1];
        if(next)breakTimer=setTimeout(()=>play(index+1),next.pause??150);
      };
      speech.speak(line);
    }catch{voiceUnavailable();}
  }
  play(0);
}
function voiceUnavailable(){
  autoVoice=false;
  hush();
  paintVoice();
  notify('음성을 재생하지 못했어요. 기기의 한국어 음성 설정을 확인해 주세요.');
}
function announce(line){
  currentLine=line;
  if(autoVoice)speak(line);
}
$('#readAloud').onclick=$('#voice').onclick=()=>{
  autoVoice=!autoVoice;
  save('narrator',autoVoice);
  paintVoice();
  if(!autoVoice)hush();
  else speak(stage==='setup'?'어서 오세요! 어떤 답을 골라도, 저희가 기막힌 자막을 붙여 드립니다.':currentLine);
};
$('#replay').onclick=()=>speak(currentLine);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hush();});
window.addEventListener('pagehide',hush);
async function call(action,data) {
  const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
  const result=await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error),{status:response.status});
  return result;
}
function show(id) {
  hush();
  stage=id;
  for (const el of document.querySelectorAll('main section')) el.hidden=el.id!==id;
  $('#board').hidden=id==='game';
  $('#switch').hidden=id!=='setup';
  $('#voice').hidden=!speech || id==='setup';
  $('#replay').hidden=!speech || id!=='game';
  window.scrollTo(0,0);
}
function popup(title,content) {
  hush();
  modal.innerHTML='<div class="modalhead"><h2 id="modal-title">'+title+'</h2><button id="cancel" aria-label="닫기" class="plain">'+icon('close')+'</button></div>'+content;
  $('#cancel').onclick=()=>modal.close();
  if(!modal.open) modal.showModal();
}
modal.onclick=e=>{if(e.target===modal && !modal.matches(':hover'))modal.close();};
function home(){
  runId++;
  clearInterval(timer);
  modal.close();
  busy=false;
  $('#start').disabled=false;
  if(studio)$('#settings').open=false;
  show('setup');
}
function exitGame(){
  if(stage!=='game')return home();
  popup(studio?'녹화 그만할까요?':'그만 풀까요?','<p class="sub">진행 중인 기록은 저장되지 않아요.</p><div class="split"><button id="stop" class="secondary">그만하기</button><button id="stay" class="primary">계속 풀기</button></div>');
  $('#stop').onclick=home;
  $('#stay').onclick=()=>modal.close();
}
$('#home').onclick=e=>{e.preventDefault();exitGame();};
$('#leave').onclick=exitGame;
function retry(error,fn) {
  const expired=error.status===410;
  popup(expired?'게임이 만료됐어요':'잠시만요!', '<p class="sub">'+escapeHTML(error.status?error.message:'연결이 원활하지 않아요. 다시 시도해 주세요.')+'</p><div class="split"><button class="secondary" id="back">처음으로</button>'+(expired?'':'<button class="primary" id="retry">다시 시도</button>')+'</div>');
  $('#back').onclick=home;
  if(!expired)$('#retry').onclick=()=>{modal.close();fn();};
  $('#cancel').onclick=home;
  modal.oncancel=()=>home();
  modal.onclose=()=>{modal.oncancel=null;modal.onclose=null;};
}
async function start() {
  if(busy)return;
  hush();
  tone('start');
  busy=true;
  $('#start').disabled=true;
  results.length=0;
  const id=++runId;
  try {
    const q=await call('start',{...config,seen:seen.slice(-400)});
    if(id!==runId)return;
    token=q.token;
    show('game');
    render(q);
  }catch(e){if(id===runId){busy=false;$('#start').disabled=false;retry(e,start);}}
}
$('#start').onclick=start;
function render(q) {
  clearInterval(timer);
  busy=false;
  question=q;
  feedback=null;
  seen=seen.filter(x=>x!==q.id).slice(-399).concat(q.id);
  save(historyKey,seen);
  $('#feedback').hidden=true;
  $('.answers').hidden=false;
  $('#game').classList.remove('aired');
  $('#buzz').hidden=!studio;
  if(studio)$('#buzz').textContent='화제성 '+(results.at(-1)?.hits??0)+'점';
  $('#progress').textContent='Q'+String(q.index+1).padStart(2,'0');
  $('#remaining').textContent='/ '+config.count;
  $('.track div').style.width=(q.index+1)*100/config.count+'%';
  $('#prompt').textContent=q.prompt;
  $('.answers').replaceChildren();
  q.options.forEach((option,i)=>{
    const btn=document.createElement('button');
    btn.className='answer';
    btn.innerHTML='<span class="badge">'+(i+1)+'</span><span>'+escapeHTML(option)+'</span>';
    btn.onclick=()=>submit(i);
    $('.answers').append(btn);
  });
  window.scrollTo(0,0);
  $('#prompt').focus({preventScroll:true});
  if(studio && q.left!=null)announce(q.prompt);
  if(studio && q.left==null){
    const ordinal=q.index===0?'첫':q.index+1===config.count?'마지막':counter(q.index+1);
    const intro=ordinal==='마지막'?'마지막 질문입니다. ':ordinal+' 번째 질문입니다. ';
    announce([
      {text:intro+q.prompt},
      ...q.options.map((option,i)=>({text:(i+1)+'번, '+option,role:'choice',pause:i===0?280:145}))
    ]);
  }
  $('#clock').classList.remove('urgent');
  if(q.left==null){$('#clock span').textContent='무제한';return;}
  deadline=Date.now()+q.left;
  timer=setInterval(tick,100);
  tick();
}
function tick() {
  const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  $('#clock span').textContent=seconds+'초';
  $('#clock').classList.toggle('urgent',seconds<=3);
  if(seconds===0)submit(-1);
}
async function submit(index) {
  if(busy||feedback||stage!=='game')return;
  hush();
  currentLine='';
  const id=runId;
  busy=true;
  clearInterval(timer);
  if(config.limit && Date.now()>=deadline) index=-1;
  const buttons=[...$('.answers').children];
  buttons.forEach((btn,i)=>{btn.disabled=true;if(i===index)btn.classList.add('picked');});
  try{
    const f=await call('answer',{token,index:question.index,answer:index});
    if(id!==runId)return;
    if(modal.open && !$('#stay')) modal.close();
    feedback=f;
    const right=f.choice===f.correct;
    results.push({question,...f});
    if(studio) {
      tone(f.story.points>=30?'yes':'no');
      present(results.at(-1),{popup,tone,modal,announce});
    } else {
      tone(right?'yes':'no');
      for (const [i,btn] of buttons.entries()){
        btn.classList.remove('picked');
        if(i===f.correct||i===f.choice) {
          const correct=i===f.correct;
          btn.classList.add(correct?'correct':'wrong');
          if (f.showOrder) btn.insertAdjacentHTML('beforeend',icon(correct?'yes':'close'));
          else btn.firstChild.innerHTML=icon(correct?'yes':'close');
          btn.firstChild.setAttribute('aria-label',correct?'정답':'오답');
        }
      }
      $('#feedback b').textContent=f.choice<0?'시간 초과!':right?'정답!':'땡!';
      $('#feedback b').classList.toggle('miss',!right);
      $('#feedback p span').textContent=f.why;
    }
    $('#next').innerHTML=(f.result?'결과 보기':studio?'다음 질문':'다음 문제')+icon('go');
    $('#next').disabled=false;
    $('#defend').disabled=false;
    $('#feedback').hidden=false;
    busy=false;
    if($('#next').getBoundingClientRect().bottom>innerHeight-10)$('#next').scrollIntoView({block:'nearest'});
  }catch(e) {if(id===runId){busy=false;retry(e,()=>submit(index));}}
}
async function advance() {
  if(!feedback || busy)return;
  hush();
  currentLine='';
  if(feedback.result)return finish(feedback.result);
  const id=runId;
  busy=true;
  $('#next').disabled=true;
  $('#defend').disabled=true;
  try{
    const q=await call('next',{token,index:question.index+1});
    if(id===runId)render(q);
  } catch(e){if(id===runId){busy=false;retry(e,advance);}}
}
$('#next').onclick=advance;
document.addEventListener('keydown',e=>{
  if(modal.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey || stage!=='game')return;
  if(!feedback && /^[1-4]$/.test(e.key))submit(Number(e.key)-1);
  if(feedback && e.key==='Enter' && (e.target===document.body || e.target===$('#prompt'))){e.preventDefault();advance();}
});
const time=ms=>(ms/1000).toFixed(1)+'초';
function finish(r) {
  tone('start');
  const heading=r.hits===config.count?'억까도 못 막은 만점!':r.hits>=config.count*.7?'눈치가 거의 초능력!':r.hits>=config.count*.4?'제법 치는데요?':'상식이 너무 풍부해요!';
  const rank=r.place?'<div>순위<b>'+r.place+'위</b></div>':'';
  const percent=r.total===1?'첫 도전자':'상위 '+r.percent+'%';
  $('#result').innerHTML=(studio?finale(r,results):'<img src="/pop.svg" alt=""><h2>'+heading+'</h2>'+
    '<p class="score"><strong>'+r.hits+'</strong> / '+config.count+'</p>')+
    '<p class="sub">'+escapeHTML(r.nickname)+' · '+packName()+' · '+names[config.level]+' · '+(config.limit?config.limit+'초':'무제한')+(r.personalBest?' · 내 최고 기록!':'')+'</p>'+
    '<div class="stats"><div>'+r.total.toLocaleString()+'명 중<b>'+percent+'</b></div>'+rank+'<div>'+(studio?'응답 시간':'풀이 시간')+'<b>'+time(r.elapsed)+'</b></div></div>'+
    '<button class="primary" id="again">'+icon('again')+(studio?'재출연하기':'한 판 더')+'</button>'+
    '<div class="split"><button class="secondary" id="change">설정 변경</button><button class="secondary" id="review">다시 보기</button><button class="secondary" id="share">'+icon('share')+'공유</button></div>';
  show('result');
  if(studio)announce('오늘의 방송 종료! '+$('#result h2').textContent+'. 화제성 '+r.hits+'점입니다.');
  $('#again').onclick=start;
  $('#change').onclick=()=>{
    home();
    if(studio){
      $('#settings').open=true;
      $('#settings').scrollIntoView({block:'nearest'});
    }
  };
  $('#review').onclick=()=>studio?popup('방송 다시 보기',flashback(results)):popup('문제 다시 보기',results.map(({question:q,choice,correct,why,showOrder},i)=>
    '<div class="review"><b>'+(i+1)+'. '+escapeHTML(q.prompt)+'</b>'+
    (showOrder?'<ol>'+q.options.map(o=>'<li>'+escapeHTML(o)+'</li>').join('')+'</ol>':'')+
    '<p>정답 · '+(showOrder?(correct+1)+'번 ':'')+escapeHTML(q.options[correct])+'</p>'+
    (choice!==correct?'<p class="miss">내 답 · '+(choice<0?'시간 초과':escapeHTML(q.options[choice]))+'</p>':'')+
    '<div>'+escapeHTML(why)+'</div></div>').join(''));
  $('#share').onclick=async()=>{
    const url=location.origin+'/?pack='+routes[config.pack];
    const text='퀴즈팝 '+packName()+' · '+names[config.level]+' · '+(studio?'화제성 '+r.hits+'점':r.hits+'/'+config.count+' 정답')+' · '+percent+(r.place?' · '+r.place+'위':'');
    try {
      if(navigator.share)await navigator.share({text,url});
      else {await navigator.clipboard.writeText(text+' '+url);notify('결과와 링크를 복사했어요.');}
    }catch(e){if(e.name!=='AbortError')popup('결과 공유','<p>'+escapeHTML(text+' '+url)+'</p>');}
  };
}
let boardRequest=0;
$('#board').onclick=()=>{
  const filters=Object.entries(schema).map(([key,values],i)=>
    '<select aria-label="'+['문제 모음','난이도','제한시간','문제 수'][i]+'" name="'+key+'">'+values.map(([v,label])=>'<option value="'+v+'"'+(config[key]===v?' selected':'')+'>'+label+'</option>').join('')+'</select>'
  ).join('');
  popup(icon('cup')+'랭킹 TOP 10','<div class="filters">'+filters+'</div><div id="scores"></div><p class="sub">같은 설정의 브라우저별 최고 기록이에요. 정답 수가 같으면 더 빨리 푼 순서로 정해요.</p>');
  $('.filters').onchange=e=>{
    if(e.target.name==='pack'){
      const sel=$('.filters select[name=level]');
      const items=+e.target.value===2 ? showLevels : classicLevels;
      for (const [i,label] of items) sel.options[i-1].text=label;
    }
    board();
  };
  board();
};
async function board(){
  const id=++boardRequest;
  const node=$('#scores');
  node.innerHTML='<div class="empty">불러오는 중…</div>';
  const opts=Object.fromEntries([...$('.filters').children].map(el=>[el.name,+el.value]));
  const isShow=opts.pack===2;
  $('#modal .sub').textContent=isShow?'화제성이 높을수록 상위권! 답변마다 10·20·30·50점, 침묵은 0점이에요. 같은 설정에서 동점이면 더 빠른 기록이 앞서요.':'같은 설정의 브라우저별 최고 기록이에요. 정답 수가 같으면 더 빨리 푼 순서로 정해요.';
  try{
    const {list}=await call('board',opts);
    if(id!==boardRequest)return;
    node.innerHTML=list.length?'<table><thead><tr><th>순위</th><th>닉네임</th><th>'+(isShow?'화제성':'정답')+'</th><th>시간</th></tr></thead><tbody>'+
      list.map(s=>'<tr class="'+(s.mine?'mine':'')+'"><td><span class="place p'+s.place+'">'+s.place+'</span></td><td>'+escapeHTML(s.nickname)+(s.mine?' (나)':'')+'</td><td>'+s.hits+'</td><td>'+time(s.elapsed)+'</td></tr>').join('')+
      '</tbody></table>':'<div class="empty">아직 기록이 없어요.<br>첫 1위에 도전해 보세요!</div>';
  }catch{
    if(id!==boardRequest)return;
    node.innerHTML='<button class="secondary" id="reload">랭킹 다시 불러오기</button>';
    $('#reload').onclick=board;
  }
}
options();paintSound();
if(studio)paintVoice();
