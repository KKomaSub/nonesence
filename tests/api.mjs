import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { createLocalServer } from '../tools/local.mjs';
import puzzles from '../questions/shuffle.mjs';

// Use the authored answers, never a test-only route in the deployed Worker.
const answers = new Map();
for (const file of readdirSync('questions').filter(name => name.endsWith('.txt'))) {
  for (const line of readFileSync('questions/' + file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [level, prompt, answer,,,,why] = line.split('|').map(s => s.trim().normalize('NFC'));
    answers.set(prompt, { level: Number(level), answer, why, pack:Number(file.startsWith('laugh-')) });
  }
}
for (const q of puzzles) answers.set(q.prompt, {level:q.d, pack:0, puzzle:q});
// Index the edited clips by label rather than assuming any on-screen position.
const shows = new Map();
const points = [10, 20, 30, 50];
for (const name of readdirSync('questions').filter(name => name.endsWith('.show'))) {
  for (const line of readFileSync('questions/' + name, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [level, prompt, ...fields] = line.split('|').map(s => s.trim().normalize('NFC'));
    const clips = new Map();
    for (const score of points) {
      const [option, title, mc] = fields.splice(0, 3);
      clips.set(option, {title, mc, points:score});
    }
    shows.set(prompt, {level:Number(level), clips});
  }
}
const mode = {level: 2, limit: 15, count: 5};
function correct(q) {
  const {puzzle,answer}=answers.get(q.prompt);
  if (puzzle) {
    const match=puzzle.layouts.find(l=>l.order.every((x,i)=>puzzle.answers[x]===q.options[i]));
    assert(match);
    return match.answer;
  }
  const i = q.options.indexOf(answer);
  assert.notEqual(i, -1);
  return i;
}

async function setup(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) });
  const server = createLocalServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  function player() {
    let cookie = '';
    return async (path, body, expected = 200, extraHeaders = {}) => {
      const response = await fetch(origin + '/api/' + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json', origin, cookie, ...extraHeaders },
        body: JSON.stringify(body)
      });
      const newCookie = response.headers.get('Set-Cookie');
      if (newCookie) cookie = newCookie.split(';')[0];
      const data = await response.json();
      assert.equal(response.status, expected, path + ' ' + JSON.stringify(data));
      assert.match(response.headers.get('Cache-Control'), /no-store/);
      return data;
    };
  }
  async function play(post, { settings = mode, hits = settings.count, ms = 1000, seen = [] } = {}) {
    let q = await post('start', {...settings,seen:seen.slice(-400)});
    const {token} = q;
    const ids = new Set();
    for (let index = 0; index < settings.count; index++) {
      if (index) q = await post('next', {token, index});
      assert.equal(q.index, index);
      assert.equal(answers.get(q.prompt).level, settings.level);
      assert.equal(answers.get(q.prompt).pack, settings.pack ?? 0);
      assert.equal(new Set(q.options).size, 4);
      assert(!ids.has(q.id));
      ids.add(q.id);
      seen.push(q.id);
      t.mock.timers.tick(ms);
      const right = correct(q);
      const answer = index < hits ? right : (right + 1) % 4;
      const feedback = await post('answer', {token, index, answer});
      assert.equal(feedback.correct, right);
      assert(!('stories' in feedback || 'story' in feedback));
      assert(feedback.why);
      const {puzzle}=answers.get(q.prompt);
      assert.equal(feedback.showOrder,!!puzzle);
      if (!puzzle) assert.equal(feedback.why,answers.get(q.prompt).why);
      if (puzzle) {
        const layout=puzzle.layouts.find(l=>l.order.every((x,i)=>puzzle.answers[x]===q.options[i]));
        assert.equal(feedback.why,layout.why);
      }
      if (index === settings.count - 1) return feedback.result;
      assert.equal(feedback.result, null);
    }
  }
  return { origin, player, play };
}

test('local site serves the built page and hides the private Worker', async t => {
  const {origin} = await setup(t);
  const home = await fetch(origin + '/');
  assert.equal(home.status, 200);
  const page = await home.text();
  assert(!page.includes('%TOTAL%'));
  assert(page.includes(String(answers.size + shows.size)));
  assert(page.includes('data-show="'+shows.size+'"'));
  const jokeCount=[...answers.values()].filter(q=>q.pack===1).length;
  assert(page.includes('data-laugh="'+jokeCount+'"'));
  assert(page.includes('data-classic="'+(answers.size-jokeCount).toLocaleString('ko-KR')+'"'));
  for (const name of ['_worker.js', '_headers', 'schema.sql', 'tools/local.mjs']) {
    assert.equal((await fetch(origin + '/' + name)).status, 404);
  }
});

test('perfect score, four distinct answers, difficulty and per-round uniqueness', async t => {
  const {player, play} = await setup(t);
  const post = player();
  const result = await play(post, { settings: { level: 3, limit: 10, count: 30 } });
  assert.equal(result.hits, 30);
  assert.equal(result.elapsed, 30000);
  assert.equal(result.place, 1);
  assert.equal(result.total, 1);
  assert(result.personalBest);
});

test('invalid settings, foreign origin, cookie ownership and round expiry', async t => {
  const {player} = await setup(t);
  const post = player();
  for (const setting of [{pack:-1}, {pack:"1"}, {pack:3}, {level: 0}, {level:5}, {limit: -1}, {count: 500}]) {
    await post('start', {...mode, ...setting}, 400);
  }
  await post('start', mode, 403, {origin: 'https://example.com'});
  const q = await post('start', mode);
  const body = {token: q.token, index: 0, answer: correct(q)};
  await player()('answer', body, 410);
  t.mock.timers.tick(86400001);
  await post('answer', body, 410);
});

test('answer retries cannot score twice or move past unanswered questions', async t => {
  const {player} = await setup(t);
  const post = player();
  const q = await post('start', mode);
  const {token} = q;
  for (const field of ['correct', 'why', 'answers', 'order', 'ids']) assert(!(field in q));
  await post('next', {token, index: 1}, 409);
  const body = {token, index: 0, answer: correct(q)};
  await post('answer', {...body, answer: 4}, 409);
  const first = await post('answer', body);
  assert.equal(first.hits, 1);
  assert.deepEqual(await post('answer', body), first);
  assert.deepEqual(await post('answer', {...body, answer: -1}), first);
  const second = await post('next', {token, index: 1});
  assert.deepEqual(await post('next', {token, index: 1}), second);
  await post('answer', body, 409);
  assert.equal((await post('answer', {token, index: 1, answer: correct(second)})).hits, 2);
});

test('deadline enforced server-side, timeout capped, unlimited rounds keep running', async t => {
  const {player, play} = await setup(t);
  const post = player();
  const timed = await play(post, { settings: {...mode, limit: 5}, ms: 9000 });
  assert.equal(timed.hits, 0);
  assert.equal(timed.elapsed, 25000);
  const q = await post('start', mode);
  const skip = await post('answer', {token: q.token, index: 0, answer: -1});
  assert.equal(skip.choice, -1);
  assert.equal(skip.hits, 0);
  const unlimited = await play(post, { settings: {...mode, limit: 0}, ms: 60000 });
  assert.equal(unlimited.hits, 5);
  assert.equal(unlimited.elapsed, 300000);
});

test('one personal best per mode, ranked first on hits then on time', async t => {
  const {player, play} = await setup(t);
  const post = player();
  const best = await play(post);
  assert(best.personalBest);
  assert.equal((await play(post, { hits: 4, ms: 10 })).personalBest, false);
  assert.equal((await play(post, { ms: 1100 })).personalBest, false);
  assert.equal((await play(post, { ms: 900 })).personalBest, true);
  const board = (await post('board', mode)).list;
  assert.equal(board.length, 1);
  assert.equal(board[0].nickname, best.nickname);
  assert.equal(board[0].hits, 5);
  assert.equal(board[0].elapsed, 4500);
  assert.equal(board[0].mine, 1);
  assert(!('player' in board[0]));
  for (const option of [{level: 1}, {limit: 0}, {count: 10}]) {
    assert.deepEqual((await post('board', {...mode, ...option})).list, []);
  }
});

test('top 10 only, rounded percentile for everyone, ties share a place', async t => {
  const {player, play} = await setup(t);
  for (let i = 0; i < 10; i++) {
    const result = await play(player(), {ms: 1000 + i});
    assert.equal(result.place, i + 1);
  }
  const last = player();
  const outside = await play(last, {hits: 4});
  assert.equal(outside.place, null);
  assert.equal(outside.percent, 100);
  assert.equal(outside.total, 11);
  const tied = await play(player(), {ms: 1000});
  assert.equal(tied.place, 1);
  assert.equal(tied.percent, 8.4);
  const {list} = await last('board', mode);
  assert.equal(list.length, 10);
  assert.deepEqual(list.map(row => row.place), [1,1,3,4,5,6,7,8,9,10]);
  assert(!list.some(row => row.mine));
});

test('new difficulty keeps its own board, rotates every puzzle and preserves shuffled explanations', async t => {
  const {player,play}=await setup(t);
  const post=player();
  const seen=[],settings={level:4,limit:0,count:30};
  const n=[...answers.values()].filter(x=>!x.pack && x.level===4).length;
  assert(n>=200);
  for(let r=0;r<Math.ceil(n/settings.count);r++){
    const result=await play(post,{settings,seen});
    assert.equal(result.hits,settings.count);
  }
  assert.equal(new Set(seen.slice(0,n)).size,n);
  assert.equal((await post('board',settings)).list.length,1);
  assert.deepEqual((await post('board',{...settings,level:3})).list,[]);
});

test('new jokes stay separate in all four levels, including after exhausting the deck', async t => {
  const {player,play}=await setup(t);
  const post=player();
  const seen=[];
  for (const level of [1,2,3,4]) {
    const settings={pack:1,level,count:30,limit:0};
    const classic={level,count:30,limit:0};
    const n=[...answers.values()].filter(q=>q.level===level && q.pack===1).length;
    assert(n>=75);
    await play(post,{settings:classic,seen});
    assert.deepEqual((await post('board',settings)).list,[]);
    const start=seen.length;
    for(let round=0;round<=Math.ceil(n/30);round++) {
      const score=await play(post,{settings,seen,ms:300});
      assert.equal(score.hits,30);
      assert.equal(score.total,1);
    }
    assert.equal(new Set(seen.slice(start,start+n)).size,n);
    assert.equal((await post('board',settings)).list[0].elapsed,9000);
    assert.equal((await post('board',{...classic,pack:0})).list[0].elapsed,30000);
  }
});

const showMode = {...mode, pack:2};
function expectedClips(q, level) {
  const source = shows.get(q.prompt);
  assert(source, 'Expected a show question: ' + q.prompt);
  assert.equal(source.level, level);
  assert.equal(q.options.length, 4);
  assert.deepEqual(new Set(q.options), new Set(source.clips.keys()));
  for (const key of ['correct','why','answers','stories','story','title','mc','points','order','ids']) {
    assert(!(key in q), key + ' leaked before the choice');
  }
  return q.options.map(option => source.clips.get(option));
}

async function playShow(post, {settings=showMode, seen=[], scores=points}={}) {
  let q = await post('start', {...settings, seen:seen.slice(-400)});
  const {token} = q;
  const ids = new Set();
  let total = 0;
  for (let index=0; index<settings.count; index++) {
    if (index) q = await post('next', {token, index});
    assert.equal(q.index, index);
    assert(!ids.has(q.id));
    ids.add(q.id);
    seen.push(q.id);
    const expected = expectedClips(q, settings.level);
    const score = scores[index % scores.length];
    const answer = expected.findIndex(clip => clip.points === score);
    assert.notEqual(answer, -1);
    const feedback = await post('answer', {token, index, answer});
    assert(!('correct' in feedback || 'why' in feedback));
    assert.equal(feedback.choice, answer);
    assert.deepEqual(feedback.story, expected[answer]);
    assert.deepEqual(feedback.stories, expected);
    total += score;
    assert.equal(feedback.hits, total);
    if (index === settings.count-1) {
      assert.equal(feedback.result.hits, total);
      return feedback.result;
    }
    assert.equal(feedback.result, null);
  }
}

test('show rotates through all prompts and maps each shuffled option to its own headline, MC and score', async t => {
  const {player} = await setup(t);
  const post = player();
  const seen = [];
  for (const level of [1,2,3,4]) {
    const settings = {...showMode, level, count:30, limit:0};
    const count = [...shows.values()].filter(show => show.level === level).length;
    assert(count >= 32);
    const offset = seen.length;
    for (let round=0; round<=Math.floor(count / settings.count); round++) {
      await playShow(post, {settings, seen});
    }
    assert.equal(new Set(seen.slice(offset, offset+count)).size, count);
  }
});

test('show scores rank by points separately from both legacy packs with identical settings', async t => {
  const {player, play} = await setup(t);
  const post = player();
  await play(post);
  await play(post, {settings:{...mode, pack:1}, hits:3});
  assert.deepEqual((await post('board', showMode)).list, []);
  const first = await playShow(post, {scores:[10]});
  assert.equal(first.total, 1);
  assert.equal(first.hits, 50);
  const top = await playShow(player(), {scores:[50]});
  assert.equal(top.hits, 250);
  assert.equal(top.place, 1);
  assert.equal(top.percent, 50);
  for (const [pack, expected] of [[0,[5]], [1,[3]], [2,[250,50]]]) {
    const {list} = await post('board', {...mode,pack});
    assert.deepEqual(list.map(row => row.hits), expected);
  }
});

test('show timeouts get zero and a silence clip, retries cannot change clips or score twice', async t => {
  const {player} = await setup(t);
  const post = player();
  const settings = {...showMode, limit:5};
  let q = await post('start', settings);
  const {token} = q;
  await post('next', {token,index:1}, 409);
  for (let index=0; index<settings.count; index++) {
    if (index) q = await post('next', {token,index});
    const clips = expectedClips(q, settings.level);
    t.mock.timers.tick(index === 0 ? 500 : 7000);
    const answer = index === 1 ? -1 : clips.findIndex(clip => clip.points === 30);
    const f = await post('answer', {token,index,answer});
    assert.equal(f.hits, 30);
    assert(!('correct' in f));
    if (index === 0) {
      assert.deepEqual(f.story, clips[answer]);
    } else {
      assert.equal(f.choice, -1);
      assert.equal(f.story.points, 0);
      assert(f.story.title && f.story.mc);
      assert(!clips.some(clip => clip.title === f.story.title));
    }
    const retry = await post('answer', {token,index,answer:(answer+1)%4});
    assert.equal(retry.hits, f.hits);
    assert.equal(retry.choice, f.choice);
    assert.deepEqual(retry.story, f.story);
    assert.deepEqual(retry.stories, f.stories);
    if (index === settings.count-1) {
      assert.equal(f.result.elapsed, 20500);
      assert.equal(retry.result.hits, 30);
    }
  }
  const {list} = await post('board', settings);
  assert.equal(list.length, 1);
  assert.equal(list[0].hits, 30);
});
