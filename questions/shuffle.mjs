// The printed button numbers are part of each puzzle. Compile only unambiguous
// permutations and keep the answer and explanation together on the server.
function permutations(pool) {
  if (!pool.length) return [[]];
  return pool.flatMap(x => permutations(pool.filter(y=>y!==x)).map(rest=>[x,...rest]));
}
const orders = permutations([0,1,2,3]);
const puzzles = [];
function puzzle(prompt, answers, solve) {
  const layouts=[];
  for (const order of orders) {
    const key=solve(order.map(i=>answers[i]));
    if(key) layouts.push({order,...key});
  }
  puzzles.push({prompt,answers,layouts,d:4,category:'shuffle'});
}
function only(items,condition) {
  const hits=items.map((value,i)=>condition(value,i)?i:-1).filter(i=>i>=0);
  return hits.length===1 ? hits[0] : -1;
}

puzzle('각 버튼에서 애벌레가 버튼 번호만큼 글자를 먹으려 한다. 글자가 남지도 모자라지도 않는 버튼은? 번호 자체는 못 먹어!',
  ['뇌','두뇌','뇌정지','생각금지'], words=>{
    const answer=only(words,(word,i)=>word.length===i+1);
    if(answer<0)return;
    return {answer,why:'1번부터 글자 수는 '+words.map(w=>w.length).join('·')+'개. '+(answer+1)+'번만 번호와 글자 수가 같아.'};
  });

puzzle('버튼끼리 끝말잇기를 한다. 번호순으로 읽되 4번 다음은 1번! 바로 다음 버튼에 끝 글자를 제대로 넘겨준 버튼은?',
  ['사과','과자','자수','수사'], words=>{
    const answer=only(words,(w,i)=>w.at(-1)===words[(i+1)%4][0]);
    if(answer<0)return;
    const next=(answer+1)%4;
    return {answer,why:(answer+1)+'번 '+words[answer]+' → '+(next+1)+'번 '+words[next]+'. ‘'+words[next][0]+'’로 이어지는 이 한 쌍에서 먼저 말한 쪽을 골라야 해.'};
  });

puzzle('1번 버튼 위에 벼룩이 착지했다. 지금 밟은 버튼의 지시대로 여섯 번 더 뛴다. 여섯 번째 점프 직후 밟고 있는 버튼을 눌러라.',
  ['1번으로','2번으로','3번으로','4번으로'], words=>{
    const path=[1];
    for(let i=0;i<6;i++)path.push(Number(words[path.at(-1)-1][0]));
    if(new Set(path).size!==4)return;
    return {answer:path.at(-1)-1,why:'처음은 점프 0회야. '+path.join(' → ')+'. 네 번 뛰면 제자리라 두 번만 더 따라가면 돼.'};
  });

puzzle('네 문장 중 진실은 딱 하나다. 바로 앞은 번호가 1 작은 쪽! 심지어 그 참말을 하는 버튼 자체가 정답이다. 누구 말을 믿어야 할까?',
  ['정답은 홀수 번호','정답은 1번 또는 4번','정답은 짝수 번호','정답은 내 바로 앞 번호'], words=>{
    const says=(s,i,n)=>[n%2===1,n===1||n===4,n%2===0,n===(i||4)][['정답은 홀수 번호','정답은 1번 또는 4번','정답은 짝수 번호','정답은 내 바로 앞 번호'].indexOf(s)];
    const answer=only(words,(_,i)=>only(words,(w,j)=>says(w,j,i+1))===i);
    if(answer<0 || words[0].includes('내 바로 앞'))return;
    const other=answer===1?3:2;
    const extra=words[other-1].includes(other===2?'짝수':'홀수')?'다른 문장도 참이 돼.':'자기 말이 거짓이야.';
    return {answer,why:'홀짝 중 이미 하나는 참이니 양 끝은 탈락! '+other+'번을 답으로 두면 '+extra+' '+(answer+1)+'번만 자기 말 하나가 참이야.'};
  });

puzzle('몸집은 코끼리 > 개 > 고양이 > 쥐. 큰 쪽이 이기지만 쥐만은 코끼리를 이긴다. 1·2번끼리, 3·4번끼리 붙고 승자끼리 결승! 우승자는?',
  ['코끼리','개','고양이','쥐'], words=>{
    const size=['쥐','고양이','개','코끼리'];
    const win=(a,b)=>[a,b].includes('쥐')&&[a,b].includes('코끼리')?'쥐':size[Math.max(size.indexOf(a),size.indexOf(b))];
    const a=win(words[0],words[1]), b=win(words[2],words[3]), champ=win(a,b);
    return {answer:words.indexOf(champ),why:'결승에 오른 둘은 '+a+' vs '+b+'! '+(champ==='개'?'쥐가 코끼리를 치워 준 덕에 개가 우승했어.':'쥐가 결승 전에 떨어져서 코끼리를 막을 상대가 없어.')};
  });

puzzle('택시비가 보기마다 적혀 있다. 대기료가 무려 버튼 번호의 제곱만큼 추가된다. 잔액을 제일 많이 남겨 줄 택시는?',
  ['7냥','10냥','13냥','18냥'], words=>{
    const prices=words.map((w,i)=>parseInt(w)+(i+1)**2);
    const answer=only(prices,p=>p===Math.min(...prices));
    if(answer<0)return;
    return {answer,why:'순서대로 1냥, 4냥, 9냥, 16냥을 더해. 최종 요금은 '+prices.join('·')+'냥. 가장 싼 건 '+(answer+1)+'번이야.'};
  });

puzzle('고장 난 자판기엔 17원이 있다. 1번부터 손님이 적힌 금액을 가져가다가 돈이 모자라면 그대로 떠난다. 딱 한 명만 빈손이라면 누구?',
  ['4원','5원','6원','8원'], words=>{
    let balance=17;
    const trail=[],failed=[];
    words.forEach((w,i)=>{const n=parseInt(w); if(balance>=n)balance-=n;else failed.push(i);trail.push(balance);});
    if(failed.length!==1)return;
    return {answer:failed[0],why:'잔액은 17 → '+trail.join(' → ')+'원. 돈이 그대로인 순간의 손님이 빈손으로 돌아갔어.'};
  });

puzzle('1번부터 각자 자기보다 번호가 크면서 나이는 적은 사람 모두에게 한 표씩 준다. 가장 많은 표를 받은 사람은?',
  ['12살','14살','16살','18살'], words=>{
    const votes=words.map((w,i)=>words.slice(0,i).filter(v=>parseInt(v)>parseInt(w)).length);
    const answer=only(votes,v=>v===Math.max(...votes));
    if(answer<0||votes[answer]<2)return;
    return {answer,why:'자기 앞에 있는 연장자 수가 곧 득표수야. 순서대로 '+votes.join('·')+'표라서 '+(answer+1)+'번이 당선!'};
  });

puzzle('1~4번이 원탁에 번호순으로 앉았다. 자기 양옆 두 사람의 수를 더했더니 딱 자기 수의 두 배가 된 사람은?',
  ['1','3','5','9'], words=>{
    const nums=words.map(Number);
    const answer=only(nums,(n,i)=>2*n===nums[(i+3)%4]+nums[(i+1)%4]);
    if(answer<0)return;
    return {answer,why:'4번과 1번도 옆자리야. '+nums[(answer+3)%4]+' + '+nums[(answer+1)%4]+' = '+nums[answer]+' × 2. 딱 이 자리만 양옆의 평균이지.'};
  });

puzzle('주스 공장에 딸기맛 한 방울을 넣었다. 1번부터 4번까지 적힌 순서대로 맛을 바꾼다. 해당 맛이 아니면 통과! 마지막으로 맛을 바꾼 기계는?',
  ['딸기 → 사과','사과 → 멜론','멜론 → 포도','포도 → 딸기'], words=>{
    let juice='딸기',answer=-1;
    const path=[juice];
    words.forEach((w,i)=>{const [a,b]=w.split(' → ');if(juice===a){juice=b;answer=i;path.push(juice);}});
    if(path.length<3)return;
    return {answer,why:path.join(' → ')+'. 이미 지난 기계로 돌아갈 수 없어. 마지막으로 작동한 건 '+(answer+1)+'번이야.'};
  });

puzzle('번호순으로 네 마디를 이어 말한다. 금지어는 ‘바나나’. 자기 말 마지막 음절을 뱉는 순간 금지어를 완성해 탈락한 버튼은?',
  ['가봐바','나나','나바나','나'], words=>{
    let line='';
    const hits=[];
    words.forEach((w,i)=>{line+=w;if(line.endsWith('바나나'))hits.push(i);});
    if(hits.length!==1 || line.split('바나나').length!==2)return;
    return {answer:hits[0],why:words.join(' / ')+'. 붙이면 ‘'+line.replace('바나나','[바나나]')+'’. 금지어의 끝 ‘나’를 말한 건 '+(hits[0]+1)+'번!'};
  });

puzzle('사자성어 대회에 숫자 도둑이 왔다. 각 보기 맨 앞에 자기 번호를 한글로 붙이면 원래 사자성어가 복구되는 유일한 버튼은?',
  ['석이조','심전심','고초려','면초가'], words=>{
    const pre=['일','이','삼','사'];
    const answer=only(words,(w,i)=>i===['석이조','심전심','고초려','면초가'].indexOf(w));
    if(answer<0)return;
    return {answer,why:words.map((w,i)=>pre[i]+w).join(', ')+'. 복구에 성공한 건 '+pre[answer]+words[answer]+'!'};
  });

export default puzzles;
