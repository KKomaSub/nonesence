// Run from the project root after npm run build.
import { strict as assert } from 'node:assert';
import { readFileSync as read, readdirSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import vm from 'node:vm';

const worker=read('dist/_worker.js','utf8');
const bank=JSON.parse(worker.slice('const bank = '.length,worker.indexOf(';\n')));
const follow=vm.runInNewContext(read('public/studio.js','utf8').match(/const rebuttals\s*=\s*(\[[\s\S]*?\n\]);/)[1]);
const silence=vm.runInNewContext(worker.match(/const silences\s*=\s*(\[[\s\S]*?\n\]);/)[1]);
const guests=[], ids=new Set(), tags={};
for(const f of readdirSync('questions').filter(s=>s.endsWith('.guest') || s.endsWith('.cue')).sort()){
  for(const line of read('questions/'+f,'utf8').trim().split(/\r?\n/)) {
    const [tag,prompt,...parts]=line.split('|').map(s=>s.trim());
    assert(prompt.includes('{name}') && !ids.has(prompt) && parts.length===12 && parts.every(Boolean),line);
    ids.add(prompt);
    for(let i=0;i<3;i++) assert.equal(new Set(parts.filter((x,j)=>j%3===i)).size,4);
    tags[tag]=(tags[tag]||0)+1;
    if(f.endsWith(".cue")) assert(prompt.includes("{n}"));
    guests.push({cue:f.endsWith(".cue"),tag,prompt,answers:[0,3,6,9].map(i=>parts[i]),stories:[0,3,6,9].map(i=>({title:parts[i+1],mc:parts[i+2]}))});
  }
}
assert.deepEqual(tags,{laugh:7,short:7,question:7,emoji:7,general:16,meet:5,food:5,school:5,game:5});
assert(follow.length>=24 && silence.length>=8);
mkdirSync('android/out/assets',{recursive:true});
cpSync('android/ui','android/out/assets',{recursive:true});
for (const file of ['host.svg','show-title.svg','logo.svg']) cpSync('public/'+file,'android/out/assets/'+file);
writeFileSync('android/out/assets/data.js','window.BANK='+JSON.stringify({bank,guests,follow,silence})+';');
console.log('Phone:',Object.keys(bank).length,'regular questions +',guests.length,'personalized scripts');
