import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync as read} from 'node:fs';
import vm from 'node:vm';

const sandbox={window:{}};
for (const js of ['data','draw']) vm.runInNewContext(read('android/out/assets/'+js+'.js','utf8'),sandbox);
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
test('only restricted SMS permission is declared. Store no network endpoints in the quiz UI',()=>{
  const xml=read('android/AndroidManifest.xml','utf8');
  assert.deepEqual([...xml.matchAll(/uses-permission android:name="([^"]+)"/g)].map(m=>m[1]),['android.permission.READ_SMS']);
  for(const file of ['show','draw'])assert(!/fetch\(|https?:|XMLHttpRequest/.test(read('android/ui/'+file+'.js','utf8')));
});
