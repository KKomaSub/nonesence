import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync as read} from 'node:fs';
import vm from 'node:vm';

const sandbox={window:{},document:{querySelector:()=>null,addEventListener(){}}};
for (const js of ['data','draw']) vm.runInNewContext(read('android/out/assets/'+js+'.js','utf8'),sandbox);
for (const js of ['book','voice']) vm.runInNewContext(read('android/ui/'+js+'.js','utf8'),sandbox);
const {Book,HostVoice}=sandbox.window;
const {Quiz:Q,BANK:{bank,guests,silence}}=sandbox.window;
const first={name:'별이',used:8,laugh:6,meet:3,off:[]};
const second={name:'달이',used:7,food:5,game:3,off:['game']};
test('counts come from the right person and are applied only to matching cues',()=>{
  for(const k of Object.keys(Q.tags)){
    const p={name:'게스트가명',used:54,off:[],[k]:34};
    const q=Q.custom(guests,[p],5,[])[0];
    assert(q.prompt.includes('34건') && q.prompt.includes(p.name));
    assert(!q.spoken.includes(p.name));
    assert.equal(q.tag,k);
  }
});
test('disabled topics stay out, different contacts rotate and each script is unique',()=>{
  for(let round=0;round<100;round++){
    const deck=Q.custom(guests,[first,second],15,[]);
    assert.equal(deck.length,15);
    assert.equal(new Set(deck.map(q=>q.source)).size,15);
    for(const [i,q] of deck.entries()){
      const g=q.guest===first.name?first:second;
      assert(q.tag==='general' || (g[q.tag] && !g.off.includes(q.tag)));
      assert(!/[{}]/.test(q.prompt+q.spoken) && !q.spoken.includes(q.guest));
      if(i) assert.notEqual(q.guest,deck[i-1].guest);
      assert(q.prompt.includes(q.guest));
    }
  }
});
test('a single nickname or four similar guests can play with zero SMS access',()=>{
  for(const n of [1,4]){
    const list=Array.from({length:n},(_,i)=>({name:'출연자'+i,off:[]}));
    const a=Q.custom(guests,list,15,[]);
    assert.equal(a.length,15);
    assert(a.every(q=>q.tag==='general'));
    assert.equal(new Set(a.map(q=>q.source)).size,15);
    assert.equal(new Set(a.map(q=>q.guest)).size,n);
  }
});
test('each shuffled option retains its own score and joke',()=>{
  assert.equal(guests.length,64);
  for(const script of guests){
    const mock={name:'테스트',off:[],[script.tag]:1};
    const q=Q.custom([script],[mock],1,[])[0];
    for(const [i,text] of q.options.entries()){
      const source=script.answers.indexOf(text);
      const joke=Q.grade(q,i,silence);
      assert.equal(joke.title,script.stories[source].title);
      assert.equal(joke.mc,script.stories[source].mc);
      assert.equal(joke.points,[10,20,30,50][source]);
    }
    assert.equal(Q.grade(q,-1,silence).points,0);
  }
});
test('all offline packs and levels support 30 questions and standard answer layouts',()=>{
  for(const mode of ['show','laugh','classic'])for(const level of [1,2,3,4]){
    const deck=Q.regular(bank,mode,level,30,[]);
    assert.equal(deck.length,30);
    assert.equal(new Set(deck.map(q=>q.prompt)).size,30);
    for(const q of deck){
      assert.equal(q.d,level);
      if(mode!=='show')assert.equal(Q.grade(q,q.correct,silence).points,1);
    }
  }
});
test('large contact books select every ID, distinguish duplicate names and forget prior data',()=>{
  Book.init({icon:()=>''});
  Book.load(Array.from({length:12000},(_,id)=>({id,name:id<2?'동명이인':'가명'+id})));
  assert.equal(Book.count(),12000);
  assert.equal(Book.active().length,12000);
  assert(!Book.html().includes('가명'));
  Book.update([{id:1,used:3,laugh:2},{id:0,used:7,meet:5},{id:12000,used:20}]);
  const [a,b]=Book.active();
  assert.deepEqual([a.name,b.name,a.used,b.used],['동명이인','동명이인',7,3]);
  assert.deepEqual([Q.top(a)[0],Q.top(b)[0]],['meet','laugh']);
  Book.load([{id:0,name:'새 출연자'}]);
  assert.deepEqual([Book.count(),Book.active()[0].used],[1,0]);
  Book.reset();
  assert.equal(Book.active().length,0);
  assert.equal(Book.html(),'');
});
test('Korean narration expands counters and laughter, preserving classic puzzles and contact names',()=>{
  const line='MC 2명, 34건, 50점! ㅋㅋ';
  assert.equal(HostVoice.say(line,'host'),'엠씨 두 명, 삼십사 건, 오십 점! 크크크');
  assert.equal(HostVoice.say('ㅋㅋ 몇 글자?','question'),'키읔 두 개 몇 글자?');
  assert.equal(HostVoice.say(line,'classic'),line);
  assert.equal(HostVoice.say('MC 친구 (2)','name'),'MC 친구 2번');
});
test('announcer pauses between headline and reaction and respects the anonymous question variant',()=>{
  const guest={...first,name:'음성비공개가명'};
  const q=Q.custom(guests,[guest],1,[])[0];
  const parts=HostVoice.script([[q.spoken,'.question','question'],['속보!','.cut'],['정말요?','.say']]);
  assert(parts.every(p=>!p.text.includes(guest.name)));
  assert.equal(parts[0].gap,0);
  assert.equal(parts.at(-2).role,'headline');
  assert.equal(parts.at(-1).role,'aside');
  assert(parts.at(-1).gap>parts.at(-2).gap);
});
test('only contact and SMS read permissions are declared. Store no network endpoints in the quiz UI',()=>{
  const xml=read('android/AndroidManifest.xml','utf8');
  assert.deepEqual([...xml.matchAll(/uses-permission android:name="([^"]+)"/g)].map(m=>m[1]),['android.permission.READ_CONTACTS','android.permission.READ_SMS']);
  for(const file of ['show','draw','book','voice'])assert(!/fetch\(|https?:|XMLHttpRequest/.test(read('android/ui/'+file+'.js','utf8')));
});
