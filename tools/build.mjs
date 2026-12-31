import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';

const bank = {};
const seen = new Set();
const counts = [0, 0, 0, 0];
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
    assert(['1','2','3'].includes(d), where + ' difficulty');
    assert(new Set(answers.map(s => s.replace(/\s/g, ''))).size === 4, where + ' repeated option');
    const normalized = prompt.replace(/[\s?!.,‘’“”]/g, '');
    assert(!seen.has(normalized), where + ' repeated question ' + prompt);
    seen.add(normalized);
    const id = createHash('sha256').update(line).digest('hex').slice(0,12);
    assert(!bank[id]);
    bank[id] = { d: +d, category, prompt, answers, why };
    counts[+d]++;
  }
}
console.log('Questions:', seen.size, 'by difficulty:', counts.slice(1));
assert(seen.size >= 600 && counts.slice(1).every(n => n >= 150));
rmSync('dist', {recursive: true, force: true});
cpSync('public', 'dist', {recursive: true});
const worker = readFileSync('src/worker.js','utf8');
writeFileSync('dist/_worker.js', 'const bank = ' + JSON.stringify(bank) + ';\n' + worker);
const html = readFileSync('public/index.html','utf8');
writeFileSync('dist/index.html', html.replaceAll('%TOTAL%', seen.size));
