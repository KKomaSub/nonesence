// Keep screen text intact. Only convert things that sound unnatural read literally.
(function(root){
'use strict';
const native=['','한','두','세','네','다섯','여섯','일곱','여덟','아홉','열'];
const number=['','일','이','삼','사','오','육','칠','팔','구'];
function count(n){
  n=Number(n);
  if(!n)return '영';
  if(n===100)return '백';
  if(n>100)return String(n);
  return (n<10?'':(n<20?'':number[Math.floor(n/10)])+'십')+number[n%10];
}
function say(s,role){
  if(role==='name') return s.replace(/\s*\((\d+)\)$/,' $1번');
  if(role==='classic')return s;
  return s.replace(/[“”‘’"']/g,'')
    .replace(/MC/gi,'엠씨').replace(/SNS/g,'에스엔에스').replace(/CCTV/g,'씨씨티비')
    .replace(/PD/g,'피디').replace(/AI/g,'에이아이').replace(/DM/g,'디엠')
    .replace(/1\+1/g,'원 플러스 원')
    .replace(/(\d{1,3})(건|초|점|등|위|회|차)/g,(_,n,unit)=>count(n)+' '+unit)
    .replace(/(^|[^\d])([1-9]|10)(명|개|살|시간|분짜리|글자)/g,(_,prefix,n,unit)=>prefix+native[Number(n)]+' '+unit)
    .replace(/ㅋ+|ㅎ+/g,(x,at,all)=>{
      const ch=x[0]==='ㅋ'?'키읔':'히읗';
      if(x.length===1)return ch;
      if(/몇|글자|하나|빼|자음|표현|웃음소리/.test(all))return ch+' '+(native[x.length]||x.length)+' 개';
      return ch==='키읔'?'크크크':'흐흐';
    }).replace(/ㅇㅇ/g,s.includes('동그라미')?'이응 이응':'응응').replace(/ㄱㄱ/g,'고고')
    .replace(/ㅠㅠ|ㅜㅜ/g,'흑흑').replace(/([?!])\1+/g,'$1').replace(/…+/g,', ')
    .replace(/·/g,', ').replace(/(\s+)([?!,.])/g,'$2').replace(/\s+/g,' ').trim();
}
// Timing relative to a normal Korean speaking voice. No random pitch changes.
function script(lines){
  const parts=[];
  for(const [text,target,kind] of lines){
    const role=kind || (target==='.cut'?'headline':target==='.say'?'aside':'host');
    const sentence=say(String(text),role);
    if(!sentence)continue;
    const units=['host','question','aside'].includes(role) ?
      sentence.split(/([!?]|[.] |요\.|다\.)\s*/g):[sentence];
    const sections=[];
    for(let i=0;i<units.length;i+=2){
      const seg=(units[i]+(units[i+1]||'')).trim();
      if(seg)sections.push(seg);
    }
    for(const part of sections){
      const ask=/[?？]$/.test(part);
      let rate=100, pitch=100, gap=130;
      if(role==='question'){rate=part.length>33?103:100;pitch=ask?103:100;gap=180;}
      else if(role==='intro'){rate=105;pitch=103;gap=205;}
      else if(role==='option'){rate=part.length<11?96:101;pitch=target==='.opt3'?99:101;gap=205;}
      else if(role==='headline'){rate=96;pitch=97;gap=110;}
      else if(role==='aside'){rate=part.length<12?97:103;pitch=ask?104:101;gap=parts.length && parts[parts.length-1].role==='headline'?345:185;}
      else if(role==='name'){rate=96;gap=235;}
      parts.push({text:part,target,rate,pitch,role,gap:parts.length?gap:0});
    }
  }
  return parts;
}
root.HostVoice={script,say};
})(window);
