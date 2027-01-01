// The follow-up is an optional comic beat. It never changes the score.
const rebuttals=[
  ['그런 뜻 아니었어요','전 국민 뜻풀이 실패','제작진이 국어 선생님을 모실까요, 아니면 다 같이 다시 초등학교에 갈까요?'],
  ['편집해 주세요','불리한 장면 삭제 청탁','네, 방금 해명하신 부분만 깔끔하게 잘랐어요.'],
  ['농담이었어요','웃지 않은 객석에 책임 전가','지금 방청객분들이 어디서 웃어야 했는지 형광펜으로 표시해 달래요.'],
  ['그냥 솔직하게 말했어요','논란의 발언, 진심으로 최종 확인','변호인단이 방금 단체로 가방을 쌌습니다.'],
  ['질문이 이상하잖아요','출제진 실력 도마 위에','맞아요. 그래서 다른 분들은 다 출연을 거절하셨거든요.'],
  ['처음부터 다시 볼까요?','직접 재방송 요구','고맙습니다! 슬로 모션에 자막까지 넣고 세 번 더 틀겠습니다.'],
  ['한 번만 봐주세요','처음 보는 시청자에게 특혜 요구','네, 딱 한 번만 봐달라셔서 다시보기는 유료로 돌립니다.'],
  ['제가 언제요?','불과 몇 초 전 일 기억 못 해','좋습니다. 다시보기 조회 수는 본인이 책임지시는 걸로.'],
  ['엄마한텐 비밀로 해 주세요','가족에게만 진실 은폐 시도','어머님 지금 댓글 읽고 계세요. 하트 하나 올라왔네요.'],
  ['다른 분들도 그랬잖아요','공범 명단 공개 예고','누구부터 부를까요? 성 말고 이름까지 또박또박 부탁드립니다.'],
  ['잠깐, 마이크 꺼 주세요','마이크와 단독 협상 결렬','그쪽 건 껐어요. 저희 건 켜 둔 채로 가까이 갈게요.'],
  ['후회하고 있습니다','소신 유효 기간 5초','답 고르실 때보다 후회하실 때 표정이 훨씬 확신에 차 있네요.'],
  ['방송이니까 그랬죠','방송용 인격 따로 있다','그럼 오늘 출연료는 두 분이 반씩 나누세요.'],
  ['전 대본대로 했어요','대본 유출… 제작진 초비상','지금 대본 1쪽 보시면 ‘자유롭게 대답한다’ 딱 한 줄 있습니다.'],
  ['변호사 부를게요','게스트 추가 섭외 성공','빈 의자 하나 더 주세요! 출연료는 이분이 내신답니다.'],
  ['다시 고를게요','한 문제에 두 표 행사 시도','첫 답을 지운다고는 안 했어요. 논란이 두 개가 되는데 괜찮으세요?'],
  ['긴장해서 그만…','긴장 풀리면 더 심할 수도','조명 더 켜 주세요. 최대한 긴장하실 수 있게.'],
  ['제가 다 잘못했습니다','다른 사건까지 일괄 자백','아까 사라진 스태프 도시락도요? 그거 두 개였는데.'],
  ['잠깐 쉬었다 갈게요','사태 수습보다 휴가가 먼저','쉬시는 동안 저희는 이 장면 반복 재생하고 있겠습니다.'],
  ['여기까지 하겠습니다','출연자가 직접 방송 종료 시도','자, 이제 저희만 남았으니 솔직하게 이분 얘기 좀 해 보죠.'],
  ['사과드립니다','사과문 발표까지 역대 최단 시간','준비해 오셨어요? 출연 신청서보다 먼저 쓰신 것 같은데.'],
  ['하나만 고르라면서요','보기 네 개 중 고작 하나만 논란','나머지 세 개도 고르셨으면 정말 큰일 날 뻔했네요.'],
  ['웃자고 한 말이에요','웃음 목표 미달로 종영 위기','제가 웃어 드릴게요. 따로 녹음해서 얹어 드려도 되죠?'],
  ['조용히 넘어가죠','전국에 조용히 하라 지시','이런 카리스마는 처음 봅니다. 자막은 더 크게 나가겠습니다.']
];
const $=s=>document.querySelector(s);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const quote=r=>r.choice<0?'… (침묵)':r.question.options[r.choice];
let bag=[];
function drawThree(){
  if(!bag.length){
    bag=[...rebuttals];
    for(let i=bag.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [bag[i],bag[j]]=[bag[j],bag[i]];
    }
  }
  return bag.splice(0,3);
}
function edits(r) {
  return r.stories.map((story,i)=>
    '<article class="edit'+(r.choice===i?' mine':'')+'"><small>'+(r.choice===i?'내 답변 · ':'')+
    esc(r.question.options[i])+' · +'+story.points+'점</small><b>'+esc(story.title)+'</b>'+esc(story.mc)+'</article>'
  ).join('');
}
function showNews(r){
  const story=r.story;
  $('#news').innerHTML='<div class="pick"><small>'+(r.choice<0?'시간 초과':'내가 한 말')+'</small><span>“'+esc(quote(r))+'”</span><b>+'+story.points+'점</b></div>'+
    '<div class="headline"><small>억까 자막</small><strong>'+esc(story.title)+'</strong></div>'+
    '<div class="mc"><img width="69" height="45" src="/host.svg" alt=""><span><small>MC 팝이</small>'+esc(story.mc)+'</span></div>'+
    (r.excuse?'<div class="second"><small>내 해명 &nbsp; “'+esc(r.excuse[0])+'”</small><b>2차 속보 &nbsp; '+esc(r.excuse[1])+'</b>'+esc(r.excuse[2])+'</div>':'');
}
export function present(r,{popup,tone,modal,announce}){
  $('#game').classList.add('aired');
  $('#buzz').textContent='화제성 '+r.hits+'점';
  $('.answers').hidden=true;
  $('#news').hidden=false;
  $('#explain').hidden=true;
  const more=$('#defend');
  more.hidden=false;
  more.textContent='해명하기';
  more.onclick=()=>{
    if(r.excuse)return popup('뭘 골라도 속보',edits(r));
    const lines=r.replies??=drawThree();
    popup('해명도 자막으로 나갑니다!', '<p class="replay">“'+esc(quote(r))+'”</p>'+
      lines.map(([reply],n)=>'<button type="button" class="reply" data-n="'+n+'">'+esc(reply)+'</button>').join('')+
      '<button type="button" class="seeEdits">다른 답도 볼래요</button>');
    modal.querySelector('.seeEdits').onclick=()=>popup('뭘 골라도 속보',edits(r));
    for(const btn of modal.querySelectorAll('.reply'))btn.onclick=()=>{
      r.excuse=lines[Number(btn.dataset.n)];
      modal.close();
      showNews(r);
      announce([
        {text:'방금 들어온 해명입니다. '+r.excuse[0]},
        {text:'2차 속보! '+r.excuse[1],role:'news',pause:270},
        {text:r.excuse[2],pause:320}
      ]);
      more.textContent='다른 답 보기';
      tone('no');
      if($('#next').getBoundingClientRect().bottom>innerHeight-10)$('#next').scrollIntoView({block:'nearest'});
    };
  };
  showNews(r);
  announce([
    {text:(r.choice<0?'시간 초과! ':'속보입니다. ')+r.story.title,role:'news'},
    {text:r.story.mc,pause:320}
  ]);
}
export function flashback(results){
  return results.map((r,i)=>'<div class="review"><b>'+(i+1)+'. '+esc(r.question.prompt)+'</b>'+
    '<p>“'+esc(quote(r))+'” · +'+r.story.points+'점</p><strong>'+esc(r.story.title)+'</strong><div>'+esc(r.story.mc)+'</div>'+
    (r.excuse?'<p>해명 · '+esc(r.excuse[0])+'</p><strong>'+esc(r.excuse[1])+'</strong><div>'+esc(r.excuse[2])+'</div>':'')+
    '<details><summary>다른 답 보기</summary>'+edits(r)+'</details></div>').join('');
}
export function finale(r,results){
  const peak=results.reduce((best,item)=>item.story.points>best.story.points?item:best);
  const avg=r.hits/results.length;
  const tag=avg>=40?'올해의 방송 사고':avg>=30?'실시간 검색어 1위':avg>=22?'떠오르는 논란의 주인공':avg>0?'아슬아슬한 신인':'침묵 예능의 선구자';
  return '<div class="endline">방송 종료</div><h2>'+tag+'</h2>'+
    '<p class="score">화제성 <strong>'+r.hits+'</strong>점</p>'+
    '<div class="highlight"><small>오늘의 한마디</small><b>“'+esc(quote(peak))+'”</b>'+esc(peak.story.title)+'</div>';
}
