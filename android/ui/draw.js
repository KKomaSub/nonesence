/* Selection and scoring are entirely local. No contact is used as an answer key. */
(function(root){
'use strict';
const tags={laugh:'웃음 표현',short:'세 글자 이하',question:'질문',emoji:'이모티콘',meet:'약속',food:'먹을 것',school:'학교',game:'게임'};
function shuffle(a){
  const b=a.slice();
  for(let i=b.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [b[i],b[j]]=[b[j],b[i]];
  }
  return b;
}
function layout(q,index){
  const v=q.layouts && shuffle(q.layouts)[0];
  const order=v ? v.order : shuffle([0,1,2,3]);
  const options=order.map(i=>q.answers[i]);
  const stories=q.stories && order.map(i=>Object.assign({},q.stories[i],{points:[10,20,30,50][i]}));
  return Object.assign({},q,{options,stories,correct:v ? v.answer : order.indexOf(0),why:v?v.why:q.why,index});
}
function regular(bank,mode,d,count,recent){
  const list=Object.keys(bank).filter(k=>{
    const q=bank[k];
    return q.d===d && (q.stories?'show':q.category.indexOf('laugh-')===0?'laugh':'classic')===mode;
  });
  const unseen=shuffle(list.filter(k=>!recent.includes(k)));
  const tail=recent.filter(k=>list.includes(k));
  return unseen.concat(tail).slice(0,count).map((id,i)=>layout(Object.assign({id},bank[id]),i));
}
function label(g,tag){return tags[tag]+' '+g[tag]+'건';}
function top(g){return shuffle(Object.keys(tags)).filter(k=>g[k]>0 && g.off.indexOf(k)<0).sort((a,b)=>g[b]-g[a]);}
function custom(data,people,count,history){
  if(!people.length) throw Error('출연자가 필요해요.');
  const used=new Set();
  const lists=shuffle(people).map(g=>{
    const topics=top(g),topTag=topics[0];
    const byTag=topics.concat('general').map(t=>{
      const pool=shuffle(data.filter(q=>q.tag===t));
      pool.sort((a,b)=>Number(history.includes(a.prompt))-Number(history.includes(b.prompt)) ||
        (t===topTag ? Number(b.cue)-Number(a.cue) : 0));
      return pool;
    });
    return {g,byTag,turn:0};
  });
  const deck=[];
  for(let i=0;i<count;i++){
    const p=lists[i%lists.length];
    const {g,byTag}=p;
    let q;
    // Cycle through matched topics for each guest. Use general material once per cycle.
    for(let j=0;j<byTag.length && !q;j++){
      const bucket=byTag[(p.turn++)%byTag.length];
      q=bucket.find(x=>!used.has(x.prompt));
    }
    if(!q) break;
    used.add(q.prompt);
    const question=q.prompt.replace('{n}',String(g[q.tag]));
    const shown=question.split('{name} 님').join(g.name+(g.name.endsWith('님')?'':' 님')).split('{name}').join(g.name);
    const spoken=question.replace(/\{name\} 님/g,'게스트').replace(/\{name\}/g,'게스트');
    const hint=q.tag==='general'?'우정 테스트':label(g,q.tag);
    deck.push(layout(Object.assign({},q,{source:q.prompt,prompt:shown,spoken,hint,guest:g.name}),i));
  }
  return deck;
}
function grade(q,n,silence) {
  if(!q.stories) return {points:Number(q.correct===n),title:n<0?'시간 종료':q.correct===n?'정답!':'아깝다!',mc:q.why};
  if(n>=0)return q.stories[n];
  const [title,mc]=silence[q.index%silence.length];
  return {points:0,title,mc};
}
root.Quiz={shuffle,custom,regular,grade,tags,label,top};
})(window);
