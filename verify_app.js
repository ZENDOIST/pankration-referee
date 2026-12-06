const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=__dirname,html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const rules=JSON.parse(fs.readFileSync(path.join(root,'rules/rulebook.json'),'utf8'));
const curriculum=JSON.parse(fs.readFileSync(path.join(root,'rules/secondant_curriculum.json'),'utf8'));
const nodes={app:{innerHTML:''},'rule-results':{innerHTML:''},'self-result':{innerHTML:''},'complete-lesson':{disabled:true}};
const store=new Map();
const sandbox={console,Date,Math,JSON,Set,Map,Promise,
 document:{getElementById:id=>nodes[id]||null},
 window:{addEventListener(){}},
 navigator:{},
 localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},
 fetch:async url=>({ok:true,json:async()=>String(url).includes('secondant_curriculum')?curriculum:rules}),
 setInterval:()=>1,clearInterval(){}
};
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
vm.runInNewContext(scripts.at(-1)[1],sandbox);
(async()=>{
 const run=async code=>await vm.runInNewContext(code,sandbox);
 await run("selectRole('referee'); openLesson(0,0)");
 let body=nodes.app.innerHTML;
 if(!(body.indexOf('ТРАНСКРИПЦИЯ ДЛЯ ПОИСКА')>=0&&body.indexOf('ТРАНСКРИПЦИЯ ДЛЯ ПОИСКА')<body.indexOf('Объяснение и практический разбор')&&body.includes('Самопроверка')))throw Error('referee lesson order/content failed');
 await run("selectRole('second'); openLesson(0,0)");
 body=nodes.app.innerHTML;
 if(!(body.indexOf('ТРАНСКРИПЦИЯ ДЛЯ ПОИСКА')<body.indexOf('Объяснение простыми словами')&&body.includes('Что должен сделать секундант')&&body.includes('Практическая ситуация')&&body.includes('Типичная ошибка')&&body.includes('Самопроверка')))throw Error('secondant lesson structure failed');
 await run("renderHandbook()");
 await run("searchRules('протест')");
 if(!nodes['rule-results'].innerHTML.includes('статья 37'))throw Error('handbook full-text search failed');
 await run("openLesson(0,0)");
 await run("openArticle('III',25)");
 if(!nodes.app.innerHTML.includes('Вернуться к уроку'))throw Error('article return-to-lesson failed');
 console.log(JSON.stringify({refereeLessonSequence:true,secondantLessonSequence:true,fullTextSearch:'протест → статья 37',articleReturn:true},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
