import { test } from 'node:test';
import assert from 'node:assert/strict';
import puzzles from '../questions/shuffle.mjs';

// Resolve the displayed choices independently of the layout compiler.
function solve(puzzleIndex, v) {
  const nums=v.map(w=>parseInt(w));
  const pos=[0,1,2,3];
  const minIndex=a=>pos.filter(i=>a[i]===Math.min(...a));
  switch(puzzleIndex) {
    case 0:return pos.filter(i=>Array.from(v[i]).length===i+1);
    case 1:return pos.filter(i=>v[(i+1)%4].startsWith(v[i].slice(-1)));
    case 2:return [pos.concat(pos).slice(0,6).reduce(at=>nums[at]-1,0)];
    case 3:return pos.filter(i=>{
      const truths=[i%2===0,i===0||i===3,i%2===1,v.indexOf('정답은 내 바로 앞 번호')===i+1];
      return truths.filter(Boolean).length===1 && truths[puzzles[3].answers.indexOf(v[i])];
    });
    case 4:return [Math.floor(v.indexOf('쥐')/2)===Math.floor(v.indexOf('코끼리')/2)?v.indexOf('개'):v.indexOf('코끼리')];
    case 5:return minIndex(nums.map((price,i)=>price+[1,4,9,16][i]));
    case 6:{
      let spent=0;
      return pos.filter(i=>{if(spent+nums[i]>17) return true;spent+=nums[i];return false;});
    }
    case 7:{
      const votes=[0,0,0,0];
      for (const from of pos) for(const to of pos) if(from<to&&nums[from]>nums[to]) votes[to]--;
      return minIndex(votes);
    }
    case 8:return pos.filter(i=>Math.abs(nums[i]-nums[(i+1)%4])===Math.abs(nums[i]-nums[(i+3)%4]));
    case 9:{
      let prev=-1;
      for(const machine of puzzles[9].answers) {
        const at=v.indexOf(machine);
        if(at<prev)break;
        prev=at;
      }
      return [prev];
    }
    case 10:return pos.filter(i=>v.slice(0,i+1).join('').endsWith('바나나'));
    case 11:return pos.filter(i=>['일석이조','이심전심','삼고초려','사면초가'].includes('일이삼사'[i]+v[i]));
    default:throw Error('missing independent solver');
  }
}
test('each published order has just one solution and different orders can change it',()=>{
  let count=0;
  puzzles.forEach(({prompt,answers,layouts},index)=>{
    const keys=new Set(),slots=new Set();
    for (const {order,answer,why} of layouts) {
      const v=order.map(i=>answers[i]);
      assert.deepEqual(solve(index,v),[answer],prompt+' '+v.join(' / '));
      assert(!why.includes('undefined'));
      keys.add(v[answer]);slots.add(answer);
      count++;
    }
    assert(keys.size>1&&slots.size>1);
  });
  console.log('Checked',count,'layouts across',puzzles.length,'puzzles');
});
