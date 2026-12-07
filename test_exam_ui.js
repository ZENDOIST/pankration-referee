const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');const rules=JSON.parse(fs.readFileSync('rulebook.json','utf8'));let now=1700000000000,interval;
class FakeDate extends Date{static now(){return now}}
const app={innerHTML:''};const timeNode={textContent:'',urgent:false,classList:{toggle(name,on){timeNode.urgent=name==='urgent'&&on}}};const sandbox={console,Date:FakeDate,Math,JSON,Set,Map,Promise,
 document:{getElementById:id=>id==='app'?app:id==='time'?timeNode:null},window:{addEventListener(){}},navigator:{},
 localStorage:{m:new Map(),getItem(k){return this.m.get(k)||null},setItem(k,v){this.m.set(k,v)}},
 setInterval:f=>(interval=f,1),clearInterval(){}};
const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];vm.runInNewContext(script,sandbox);vm.runInNewContext('RULEBOOK='+JSON.stringify(rules),sandbox);
const run=code=>vm.runInNewContext(code,sandbox);
run("selectRole('referee'); go('exam')");
if(!app.innerHTML.includes('ВНИМАНИЕ! УСЛОВИЯ ЭКЗАМЕНА')||app.innerHTML.includes('id="time"')||run('s!==null'))throw Error('Exam warning did not precede the timer');
run("begin('exam')");if(!app.innerHTML.includes('10:00')||!run('s.deadline-Date.now()===600000'))throw Error('Exam timer did not start at ten minutes');
now+=540000;interval();if(!timeNode.urgent||timeNode.textContent!=='01:00')throw Error('Timer did not turn urgent at 01:00');
now+=60000;interval();if(!app.innerHTML.includes('Результат')||!run('data().locked')||!run('data().history.length===1'))throw Error('Timer did not automatically submit at 00:00');
run("go('exam')");if(!app.innerHTML.includes('Перейти к обязательной тренировке')||app.innerHTML.includes('НАЧАТЬ ЭКЗАМЕН'))throw Error('Mandatory recovery lock screen is incorrect');
console.log(JSON.stringify({warningBeforeStart:true,initialTimer:'10:00',urgentAt:'01:00',automaticFinishAt:'00:00',recoveryLock:true},null,2));
