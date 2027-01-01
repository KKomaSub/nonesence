/* The cast, topic filters and search live only for this session. */
(function(root){
'use strict';
const tags=root.Quiz.tags, keys=Object.keys(tags);
const $=s=>document.querySelector(s);
const fmt=n=>n.toLocaleString('ko-KR');
const norm=s=>String(s).normalize('NFC').toLowerCase().replace(/\s+/g,'');
let ui, rows=[], chosen=new Set(), blocked=new Set(), analyzed=new Set();
function reset(){
  rows=[];chosen.clear();blocked.clear();analyzed.clear();
  if($('#panel .bookEdit'))ui.close();
}
function load(list){
  reset();
  rows=list.map(g=>Object.assign({used:0,off:[]},g));
  chosen=new Set(rows.map(g=>g.id));
  analyzed=new Set(rows.filter(g=>g.used>0).map(g=>g.id));
}
function update(stats){
  const changes=new Map(stats.map(g=>[g.id,g]));
  for(const g of rows){
    const patch=changes.get(g.id);
    if(!patch)continue;
    // Keep the chosen contact's identity and opt-outs when refreshing counts.
    if('used' in patch)g.used=Number(patch.used)||0;
    for(const k of keys)if(k in patch)g[k]=Number(patch[k])||0;
    analyzed.add(g.id);
  }
}
function active(){
  return rows.filter(g=>chosen.has(g.id)).map(g=>{
    if(!blocked.size)return g;
    return Object.assign({},g,{off:[...new Set(g.off.concat([...blocked]))]});
  });
}
function html(){
  if(!rows.length)return '';
  let checked=0,withTopics=0;
  for(const g of rows)if(chosen.has(g.id)){
    if(analyzed.has(g.id))checked++;
    if(keys.some(k=>g[k]>0&&!g.off.includes(k)))withTopics++;
  }
  return `<div class="book">
    <div class="line"><h3>전체 ${fmt(rows.length)}명</h3><strong>${fmt(chosen.size)}명 선택</strong></div>
    <button class="bookFind" data-book="find">${ui.icon('person')}명단 검색·선택${ui.icon('arrow')}</button>
    <button class="bookRead" data-act="readbook">${ui.icon('audio')}이름 차례로 듣기</button>
    <div class="bookSms">
      <button data-book="scan">문자 분석 <small>선택 사항</small></button>
      ${withTopics ? '<button data-book="topic">소재 선택</button>' : ''}
    </div>
    ${checked ? `<small>${fmt(checked)}명 분석 · ${fmt(withTopics)}명의 퀴즈 소재 발견</small>` : ''}
  </div>`;
}
function topics(){
  const available=keys.filter(k=>rows.some(g=>chosen.has(g.id)&&g[k]>0&&!g.off.includes(k)));
  const muted=new Set(blocked);
  ui.modal('퀴즈 소재 선택',`<div class="bookEdit">
    <p>선택한 모든 사람에게 체크한 소재만 써요.</p>
    <div class="chips">${available.map(k=>`<button data-topic="${k}"></button>`).join('')}</div>
    <button class="big yellow bookApply">적용</button></div>`);
  for(const el of document.querySelectorAll('.bookEdit [data-topic]')){
    const k=el.dataset.topic;
    function draw(){
      const on=!muted.has(k);
      el.textContent=(on?'✓ ':'')+tags[k];
      el.classList.toggle('selected',on);
      el.setAttribute('aria-pressed',String(on));
    }
    el.onclick=()=>{if(muted.has(k))muted.delete(k);else muted.add(k);draw();};
    draw();
  }
  $('.bookApply').onclick=()=>{blocked=muted;ui.close();ui.cast();};
}
function find(){
  // A cancelled sheet must not commit search edits. Key by ID, never by display name.
  const draft=new Set(chosen), repeated=new Map();
  const index=rows.map((g,i)=>{
    const key=norm(g.name);
    const ordinal=(repeated.get(key)||0)+1;
    repeated.set(key,ordinal);
    return {i,key,ordinal};
  });
  const size=32;
  let page=0, matches=index;
  ui.modal('출연 명단',`<div class="bookEdit">
    <input type="search" id="bookQuery" placeholder="이름 검색" aria-label="이름 검색"
      autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
    <div class="bookControls"><b id="bookMatch"></b><button id="bookAll">전체 선택</button><button id="bookNone">전체 해제</button></div>
    <div id="bookList" role="group" aria-label="연락처"></div>
    <div class="bookControls" id="bookPages"><button id="bookPrev">이전</button><span id="bookPage"></span><button id="bookNext">다음</button></div>
    <button class="big yellow bookApply"></button>
    </div>`);
  const list=$('#bookList'), apply=$('.bookApply');
  function count(){
    apply.textContent=draft.size ? fmt(draft.size)+'명 적용' : '한 명 이상 선택해 주세요';
    apply.disabled=!draft.size;
  }
  function draw(restart){
    const base=page*size, pages=Math.ceil(matches.length/size);
    $('#bookMatch').textContent=fmt(matches.length)+'명';
    $('#bookAll').disabled=$('#bookNone').disabled=!matches.length;
    const search=matches!==index;
    $('#bookAll').textContent=search?'검색 결과 선택':'전체 선택';
    $('#bookNone').textContent=search?'결과 해제':'전체 해제';
    $('#bookPages').hidden=pages<2;
    $('#bookPage').textContent=(page+1)+' / '+pages;
    $('#bookPrev').disabled=page===0;
    $('#bookNext').disabled=page+1>=pages;
    list.innerHTML=matches.slice(base,base+size).map(({i,key,ordinal})=>{
      const g=rows[i];
      const duplicate=repeated.get(key)>1?`<small>동명이인 ${ordinal}</small>`:'';
      const sms=analyzed.has(g.id)?`<small>문자 ${fmt(g.used)}건</small>`:'';
      return `<label><input type="checkbox" data-row="${i}" ${draft.has(g.id)?'checked':''}>
        <span>${ui.esc(g.name)}${duplicate}</span>${sms}</label>`;
    }).join('')||'<p>일치하는 이름이 없어요.</p>';
    if(restart)list.scrollTop=0;
    count();
  }
  $('#bookQuery').oninput=e=>{
    const q=norm(e.target.value);
    matches=q?index.filter(row=>row.key.includes(q)):index;
    page=0;draw(true);
  };
  list.onchange=e=>{
    const box=e.target;
    if(!box.matches('[data-row]'))return;
    const id=rows[Number(box.dataset.row)].id;
    if(box.checked)draft.add(id);else draft.delete(id);
    count();
  };
  function bulk(on){
    for(const row of matches){
      const id=rows[row.i].id;
      if(on)draft.add(id);else draft.delete(id);
    }
    draw(false);
  }
  $('#bookAll').onclick=()=>bulk(true);
  $('#bookNone').onclick=()=>bulk(false);
  $('#bookPrev').onclick=()=>{page--;draw(true);};
  $('#bookNext').onclick=()=>{page++;draw(true);};
  apply.onclick=()=>{if(!draft.size)return;chosen=draft;ui.close();ui.cast();};
  draw(true);
}
function click(e){
  const button=e.target.closest('[data-book]');
  if(!button || !$('#shade').hidden || !rows.length)return;
  ui.stop();
  switch(button.dataset.book){
    case 'find':find();break;
    case 'scan':ui.analyze();break;
    case 'topic':topics();break;
  }
}
function init(hooks){
  ui=hooks;
  document.addEventListener('click',click);
}
root.Book={init,load,update,reset,active,count:()=>rows.length,html};
})(window);
