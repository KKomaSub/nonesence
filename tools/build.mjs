import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';

import puzzles from '../questions/shuffle.mjs';

const bank = {};
const seen = new Set();
const laugh = [0,0,0,0,0];
const shows = [0,0,0,0,0];
const counts = [0, 0, 0, 0, 0];
function register(q, source, where) {
  assert([1,2,3,4].includes(q.d), where + ' difficulty');
  assert(q.answers.length === 4 && new Set(q.answers.map(s => s.replace(/\s/g, ''))).size === 4, where + ' repeated option');
  const normalized = q.prompt.replace(/[\s?!.,‘’“”]/g, '');
  assert(!seen.has(normalized), where + ' repeated question ' + q.prompt);
  seen.add(normalized);
  const id = createHash('sha256').update(source).digest('hex').slice(0,12);
  assert(!bank[id]);
  bank[id] = q;
  counts[q.d]++;
  if (q.category.startsWith('laugh-')) laugh[q.d]++;
}
for (const q of puzzles) {
  assert(q.layouts.length >= 2 && new Set(q.layouts.map(l=>l.order.join(''))).size === q.layouts.length);
  assert(new Set(q.layouts.map(l=>l.order[l.answer])).size > 1);
  for (const l of q.layouts) {
    assert.deepEqual([...l.order].sort(), [0,1,2,3]);
    assert([0,1,2,3].includes(l.answer) && l.why.trim().length);
  }
  register(q, JSON.stringify(q), q.prompt);
}
for (const file of readdirSync('questions').filter(n => n.endsWith('.txt')).sort()) {
  const category = file.split('.')[0];
  const lines = readFileSync('questions/' + file, 'utf8').trim().split(/\r?\n/);
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const fields = line.split('|').map(s => s.trim().normalize('NFC'));
    const where = file + ':' + (i + 1);
    assert(fields.length === 7 && fields.every(Boolean), where + ' missing field');
    const [d, prompt, ...answers] = fields;
    const why = answers.pop();
    register({ d: Number(d), category, prompt, answers, why }, line, where);
  }
}
// A show question has four independently written edits, never a correct option.
const standard = seen.size;
for (const file of readdirSync('questions').filter(n=>n.endsWith('.show')).sort()) {
  const lines = readFileSync('questions/'+file, 'utf8').trim().split(/\r?\n/);
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const where = file+':'+(i+1);
    const [level,prompt,...parts]=line.split('|').map(s=>s.trim().normalize('NFC'));
    assert(prompt && parts.length===12 && parts.every(Boolean),where+' expected four options with edits');
    const d=Number(level);
    const stories=[0,3,6,9].map(n=>({title:parts[n+1],mc:parts[n+2]}));
    for (const key of ['title','mc'])
      assert.equal(new Set(stories.map(story=>story[key])).size,4,where+' duplicate '+key);
    register({d,prompt,category:file.split('.')[0],answers:parts.filter((_,n)=>n%3===0),stories},line,where);
    shows[d]++;
  }
}
assert(shows.slice(1).every(n=>n>=32));
console.log('Show:',seen.size-standard,shows.slice(1));
console.log('Questions:', seen.size, 'by difficulty:', counts.slice(1));
assert(seen.size >= 1000 && counts.slice(1).every(n => n >= 150));
const newCount=laugh.reduce((a,b)=>a+b);
console.log('New comedy pack:', newCount, laugh.slice(1));
assert(laugh.slice(1).every(n=>n>=75), 'Missing a collection of new jokes');
assert(counts.slice(1).every((n,i)=>n-laugh[i+1]-shows[i+1]>=30), 'Classic pack too small');
rmSync('dist', {recursive: true, force: true});
cpSync('public', 'dist', {recursive: true});
const worker = readFileSync('src/worker.js','utf8');
writeFileSync('dist/_worker.js', 'const bank = ' + JSON.stringify(bank) + ';\n' + worker);
const html = readFileSync('public/index.html','utf8');
writeFileSync('dist/index.html', html.replaceAll('%TOTAL%', seen.size).replaceAll('%SHOW%',seen.size-standard)
  .replace('%LAUGH%', newCount).replace('%CLASSIC%', (standard-newCount).toLocaleString('ko-KR')));
