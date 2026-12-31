// tools/build.mjs prepends the question bank. Only the current prompt is sent to the browser.
const decks = [{},{},{}];
const packOf=q=>q.stories ? 2 : Number(q.category.startsWith('laugh-'));
for (const [id, q] of Object.entries(bank)) {
  const byCategory = decks[packOf(q)][q.d] ??= {};
  (byCategory[q.category] ??= []).push(id);
}
const fail = (status, message) => { throw new Response(JSON.stringify({error:message}), {
  status, headers:{'Content-Type':'application/json','Cache-Control':'no-store'}
}); };
function shuffle(items) {
  const a = items.slice();
  for (let i=a.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function draw(level, count, history, pack=0) {
  // Draw from all fresh categories before reusing even one recent question.
  const recent = Array.isArray(history) ? history.slice(-400) : [];
  const seen = new Set(recent);
  const groups = Object.values(decks[pack][level]).map(ids=>shuffle(ids.filter(id=>!seen.has(id))));
  const selected = [];
  let active = groups.filter(g=>g.length);
  while (selected.length<count && active.length) {
    for (const group of shuffle(active)) {
      selected.push(group.pop());
      if (selected.length===count) break;
    }
    active = active.filter(g=>g.length);
  }
  // The least recent IDs have priority once this difficulty has been exhausted.
  if (selected.length < count) {
    const older=[...seen].filter(id=>typeof id==='string' && bank[id]?.d===level && packOf(bank[id])===pack);
    const pool=older.slice(0,Math.max(Math.min(60,Math.floor(older.length/2)),count-selected.length));
    selected.push(...shuffle(pool).slice(0,count-selected.length));
  }
  return selected;
}
const first = '춤추는 멍한 빛나는 엉뚱한 쫄깃한 놀란 졸린 빠른 웃는 수줍은 뻔뻔한 용감한 새침한 말랑한 신난 심각한'.split(' ');
const last = '두부 감자 식빵 부엉이 햄스터 만두 귤 연필 젤리 토끼 미역 고구마 푸딩 고양이 수달 문어'.split(' ');
function nickname(player) {
  const n=parseInt(player.slice(0,8),16);
  return first[n%16]+last[(n>>4)&15]+String((n>>>8)%100).padStart(2,'0');
}
function modeOf({level,limit,count,pack=0}) {
  if (![0,1,2].includes(pack) || ![1,2,3,4].includes(level) || ![5,10,15,30,0].includes(limit) || ![5,10,15,20,30].includes(count))
    fail(400,'게임 설정을 확인해 주세요.');
  return ['','laugh-','show-'][pack]+[level,limit,count].join('-');
}
async function leaders(db,mode,player) {
  const {results}=await db.prepare('SELECT nickname,hits,elapsed,player=? AS mine, RANK() OVER (ORDER BY hits DESC,elapsed) AS place FROM best WHERE mode=? ORDER BY hits DESC,elapsed,nickname LIMIT 10')
    .bind(player,mode).all();
  return results;
}
async function finish(db,g) {
  const {mode,player,hits,elapsed}=g;
  const [_,ranking]=await db.batch([
    db.prepare('INSERT INTO best(mode,player,nickname,hits,elapsed) VALUES(?,?,?,?,?) ON CONFLICT(mode,player) DO UPDATE SET hits=excluded.hits,elapsed=excluded.elapsed WHERE excluded.hits>hits OR (excluded.hits=hits AND excluded.elapsed<elapsed)')
      .bind(mode,player,nickname(player),hits,elapsed),
    db.prepare('SELECT COUNT(*)+1 AS total,1+COUNT(CASE WHEN hits>? OR (hits=? AND elapsed<?) THEN 1 END) AS place FROM best WHERE mode=? AND player<>?')
      .bind(hits,hits,elapsed,mode,player)
  ]);
  const {total,place}=ranking.results[0];
  return {total, place:place<=10?place:null, percent: Math.ceil(1000*place/total)/10,
    personalBest:!!_.meta.changes,nickname:nickname(player),elapsed,hits};
}
function question(g) {
  const id=g.ids[g.index], q=bank[id];
  return {id, index:g.index, prompt:q.prompt, options:g.order.map(i=>q.answers[i]),
    left:g.limit?Math.max(0,g.limit*1000-(Date.now()-g.start)):null};
}
function next(g) {
  g.index++;
  const layouts=bank[g.ids[g.index]].layouts;
  g.variant=layouts ? Math.floor(Math.random()*layouts.length) : null;
  g.order=layouts ? layouts[g.variant].order : shuffle([0,1,2,3]);
  g.start=Date.now();
  g.feedback=null;
}
const silences = [
  ['질문 도중 단독 묵념','길게 보시네요. 저도 이제 옆에서 같이 서 있으면 될까요?'],
  ['출연자, 침묵으로 출연료 방어','무성 영화로 장르 바꿉니다. 자막팀만 퇴근 취소예요.'],
  ['무응답 장면 무편집 확정','감독님, 이 부분 부모님께 보여 드리게 한 번 더 돌려 주세요.'],
  ['제작진 질문에 정적으로 맞불','저쪽 마이크 배터리를 뺐는데 차이가 없네요.'],
  ['대답 대신 긴급 눈싸움 돌입','카메라 감독님이 졌습니다. 안구 건조가 있으시대요.'],
  ['말 한마디 없이 광고 직전까지 버텨','이렇게 된 이상 저희가 입 모양 보고 아무거나 넣겠습니다.'],
  ['시청자들 “화면 멈춘 줄”','대답은 됐고요. 살아 계시면 눈 한 번만 깜빡여 주세요.'],
  ['불리해지자 조용히 다큐로 전환','지금 보시는 장면은 위기를 감지한 출연자가 숨을 참는 모습입니다.']
];
function showFeedback(q,g,answer) {
  const stories=g.order.map(i=>({...q.stories[i],points:[10,20,30,50][i]}));
  const [title,mc]=silences[g.index%silences.length];
  const story=answer<0 ? {title,mc,points:0} : stories[answer];
  g.hits+=story.points;
  return {choice:answer,hits:g.hits,story,stories};
}
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
async function api(request,db,path,ctx) {
  if(request.method!=='POST' || !request.headers.get('Content-Type')?.startsWith('application/json')) fail(405,'잘못된 요청입니다.');
  const origin=request.headers.get('Origin');
  if (origin && origin!==new URL(request.url).origin) fail(403,'잘못된 요청입니다.');
  const raw=await request.text();
  if(raw.length>7000) fail(413,'요청이 너무 깁니다.');
  let b;
  try { b=JSON.parse(raw); } catch {}
  if(!b || typeof b!=='object') fail(400,'요청을 확인해 주세요.');
  const cookie=request.headers.get('Cookie')?.match(/(?:^|;\s*)qp=([^;]+)/)?.[1];
  const player=uuid.test(cookie)?cookie:crypto.randomUUID();
  const headers={'Cache-Control':'private, no-store'};
  if(player!==cookie) headers['Set-Cookie']='qp='+player+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000';
  const reply=obj=>Response.json(obj,{headers});
  if (path==='board') return reply({list:await leaders(db,modeOf(b),player)});
  if (path==='start') {
    const mode=modeOf(b), token=crypto.randomUUID();
    const g={player,mode,limit:b.limit,ids:draw(b.level,b.count,b.seen,b.pack),hits:0,elapsed:0,index:-1};
    next(g);
    await db.prepare('INSERT INTO rounds(id,data,updated) VALUES(?,?,?)').bind(token,JSON.stringify(g),Date.now()).run();
    if(Math.random()<0.1) ctx.waitUntil(db.prepare('DELETE FROM rounds WHERE updated<?').bind(Date.now()-86400000).run());
    return reply({token,...question(g)});
  }
  if (!['next','answer'].includes(path) || !uuid.test(b.token)) fail(400,'잘못된 요청입니다.');
  const now=Date.now();
  const row=await db.prepare('SELECT data,version FROM rounds WHERE id=? AND updated>?').bind(b.token,now-86400000).first();
  if(!row) fail(410,'게임이 만료됐어요. 새로 시작해 주세요.');
  const g=JSON.parse(row.data);
  if (player!==g.player || !bank[g.ids[g.index]]) fail(410,'새 게임을 시작해 주세요.');
  const end=()=>g.index===g.ids.length-1;
  const response=async()=>reply({...g.feedback, result:end()?await finish(db,g):null});
  if(path==='next') {
    if (b.index===g.index && !g.feedback) return reply(question(g));
    if (b.index!==g.index+1 || !g.feedback || end() || !bank[g.ids[b.index]]) fail(409,'다음 문제를 불러올 수 없어요.');
    next(g);
  } else {
    if (b.index!==g.index || ![-1,0,1,2,3].includes(b.answer)) fail(409,'답을 확인해 주세요.');
    if (g.feedback) return response();
    const duration=Math.max(0,now-g.start);
    const timeout=b.answer===-1 || (g.limit>0 && duration>g.limit*1000+600);
    const q=bank[g.ids[g.index]];
    g.elapsed+=g.limit && timeout?g.limit*1000:duration;
    if(q.stories) {
      g.feedback=showFeedback(q,g,timeout?-1:b.answer);
    } else {
      const layout=q.layouts?.[g.variant];
      const correct=layout?.answer ?? g.order.indexOf(0);
      if (!timeout && b.answer===correct) g.hits++;
      g.feedback={choice:timeout?-1:b.answer,correct,hits:g.hits,why:layout?.why ?? q.why,showOrder:!!layout};
    }
  }
  const change=await db.prepare('UPDATE rounds SET data=?, version=version+1, updated=? WHERE id=? AND version=?')
    .bind(JSON.stringify(g),Date.now(),b.token,row.version).run();
  if(!change.meta.changes) fail(409,'이미 처리한 요청이에요. 다시 시도해 주세요.');
  return path==='next'?reply(question(g)):response();
}
export default {
  async fetch(request, env, ctx) {
    const {pathname}=new URL(request.url);
    if(!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try { return await api(request,env.DB,pathname.slice(5),ctx); }
    catch(e) {
      if (e instanceof Response) return e;
      console.error(e.message);
      return Response.json({error:'잠깐 연결이 끊겼어요.'},{status:503});
    }
  }
};
