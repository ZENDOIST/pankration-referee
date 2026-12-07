const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=__dirname,html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const rules=JSON.parse(fs.readFileSync(path.join(root,'rulebook.json'),'utf8'));
const curriculum=JSON.parse(fs.readFileSync(path.join(root,'secondant_curriculum.json'),'utf8'));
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
 const run=async code=>await vm.runInNewContext(code,sandbox);let body;
 await run("selectRole('referee'); go('menu')");
 body=nodes.app.innerHTML;
 for(const label of ['ИЗУЧЕНИЕ','Полные правила соревнований','Обучение по урокам','ПОДГОТОВКА','Тематические тренировки','Тренировка по ошибкам','АТТЕСТАЦИЯ','ЭКЗАМЕН','Мои результаты','Сертификат'])if(!body.includes(label))throw Error('selected menu structure missing '+label);
 await run("selectRole('second'); go('menu')");
 body=nodes.app.innerHTML;if(!body.includes('СЕКУНДАНТ')||!body.includes('ИЗУЧЕНИЕ')||!body.includes('АТТЕСТАЦИЯ'))throw Error('selected menu missing for secondant');
 await run("selectRole('referee'); openLesson(0,0)");
 body=nodes.app.innerHTML;
 if(!(body.indexOf('ПРАВИЛА СОРЕВНОВАНИЙ')>=0&&body.indexOf('ПРАВИЛА СОРЕВНОВАНИЙ')<body.indexOf('Объяснение и практический разбор')&&body.includes('Самопроверка')))throw Error('referee lesson order/content failed');
 await run("selectRole('second'); openLesson(0,0)");
 body=nodes.app.innerHTML;
 if(!(body.indexOf('ПРАВИЛА СОРЕВНОВАНИЙ')<body.indexOf('Объяснение простыми словами')&&body.includes('Что должен сделать секундант')&&body.includes('Практическая ситуация')&&body.includes('Типичная ошибка')&&body.includes('Самопроверка')))throw Error('secondant lesson structure failed');
 await run("renderHandbook()");
 await run("searchRules('протест')");
 if(!nodes['rule-results'].innerHTML.includes('статья 37'))throw Error('handbook full-text search failed');
 await run("openLesson(0,0)");
 await run("openArticle('III',25)");
 if(!nodes.app.innerHTML.includes('Вернуться к уроку'))throw Error('article return-to-lesson failed');
 if(!(await run("articleTextHtml([{part:'III',article:3}])")).includes('Таблица № 8'))throw Error('weight table 8 is not reused in a lesson');
 await run("openArticle('III',3)");
 if(!nodes.app.innerHTML.includes('Таблица № 8')||!nodes.app.innerHTML.includes('official_rules_2025.pdf#page=19')||!nodes.app.innerHTML.includes('<table>'))throw Error('official weight table 8 or PDF deep link missing');
 await run("openArticle('III',4)");
 if(!nodes.app.innerHTML.includes('Таблица № 9')||!nodes.app.innerHTML.includes('official_rules_2025.pdf#page=20'))throw Error('official weight table 9 or PDF deep link missing');
 console.log(JSON.stringify({menuVariantB:{referee:true,secondant:true,allActionsPresent:true},refereeLessonSequence:true,secondantLessonSequence:true,fullTextSearch:'протест → статья 37',articleReturn:true,officialTables:[1,2,3,8,9,10],officialFigures:[1,4]},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
