const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = __dirname;
const bank = JSON.parse(fs.readFileSync(path.join(root, 'questions.json'), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const match = html.match(/const LEARNING_SECTIONS=(\[.*?\]);\s*const TOPICS=/s);
if (!match) throw new Error('LEARNING_SECTIONS was not found in index.html');
const sections = JSON.parse(match[1]);
const lessons = sections.flatMap(section => section[2] || []);
const embeddedStart = html.indexOf('const BANK=') + 'const BANK='.length;
let embeddedEnd = embeddedStart, depth = 0, inString = false, escaped = false;
for (; embeddedEnd < html.length; embeddedEnd++) {
  const ch = html[embeddedEnd];
  if (inString) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') inString = false; continue; }
  if (ch === '"') inString = true;
  else if (ch === '[' || ch === '{') depth++;
  else if (ch === ']' || ch === '}') { depth--; if (depth === 0) { embeddedEnd++; break; } }
}
if (depth !== 0) throw new Error('Embedded bank JSON is incomplete');
const embeddedBank = JSON.parse(html.slice(embeddedStart, embeddedEnd));
const rules = JSON.parse(fs.readFileSync(path.join(root, 'rulebook.json'), 'utf8'));
const secondantCurriculum = JSON.parse(fs.readFileSync(path.join(root, 'secondant_curriculum.json'), 'utf8'));
const errors = [];
const ids = new Set();
for (const q of bank) {
  if (!q.id || ids.has(q.id)) errors.push(`missing or duplicate id: ${q.id}`);
  ids.add(q.id);
  if (!q.question || !Array.isArray(q.options) || q.options.length !== 4) errors.push(`${q.id}: invalid question/options`);
  if (!Number.isInteger(q.correct_index) || q.correct_index < 0 || q.correct_index >= (q.options || []).length) errors.push(`${q.id}: invalid correct_index`);
  if (q.answer && q.answer !== q.options[q.correct_index]) errors.push(`${q.id}: answer text conflicts with correct_index`);
}
if (bank.length !== 390) errors.push(`expected 390 questions, found ${bank.length}`);
if (JSON.stringify(bank) !== JSON.stringify(embeddedBank)) errors.push('questions.json differs from the embedded application bank');
if (rules.tables?.length !== 6 || rules.tables.some(t => !t.pdf_pages?.length || (!t.groups?.length && !t.rows?.length))) errors.push('official tables are missing rows or PDF page links');
for (const n of [1,2,3,8,9,10]) if (!rules.tables.some(t => t.number === n)) errors.push('official table '+n+' is missing');
for (const f of rules.figures || []) if (!fs.existsSync(path.join(root,f.image))) errors.push('official figure asset missing: '+f.image);
if (!fs.existsSync(path.join(root, rules.official_pdf))) errors.push('bundled official PDF is missing');
const partI=rules.parts.find(p=>p.part==='I'), partIII=rules.parts.find(p=>p.part==='III');
if (!partI || partI.articles.length!==10 || !partIII || partIII.articles.length!==37) errors.push('rulebook must contain Part I and Part III articles 1–37');
if (secondantCurriculum.sections.length!==10 || secondantCurriculum.sections.reduce((n,x)=>n+x.lessons.length,0)!==20) errors.push('secondant curriculum must contain 10 sections and 20 lessons');
for (const lesson of secondantCurriculum.sections.flatMap(x=>x.lessons)) {
  for (const ref of lesson.refs) if (!rules.parts.find(p=>p.part===ref.part)?.articles.some(a=>a.article===ref.article)) errors.push('lesson '+lesson.num+': rule reference '+ref.part+'-'+ref.article+' is missing');
  for (const field of ['explanation','role_action','situations','mistakes','self_check']) if (!lesson[field]) errors.push('lesson '+lesson.num+': missing '+field);
}
for (const file of ['rulebook.json','secondant_curriculum.json','official_rules_2025.pdf','sw.js']) if (!fs.existsSync(path.join(root,file))) errors.push('offline asset missing: '+file);
if (!html.includes('ПРАВИЛА СОРЕВНОВАНИЙ') || !html.includes('Электронная версия для изучения и поиска. Для проверки точной формулировки откройте официальный документ')) errors.push('rule-source labels or disclaimer are missing');
if (!html.includes("p==='handbook'") || !html.includes('pankration_lessons_progress_v2_')) errors.push('shared handbook or role-separated progress wiring is missing');
if (!html.includes('.rule-table-wrap{overflow-x:auto') || !html.includes('.rule-figure img{display:block;max-width:100%')) errors.push('mobile table/image layout rules are missing');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
for(const f of rules.figures||[])if(!sw.includes(f.image))errors.push('service worker does not cache figure '+f.number);

if (sections.length !== 10 || lessons.length !== 29) errors.push(`expected 10 sections/29 lessons, found ${sections.length}/${lessons.length}`);
for (const lesson of lessons) {
  if (!lesson.body || !lesson.source || !lesson.source_url || !lesson.body.includes('Практический пример') || !lesson.body.includes('Типичная ошибка')) errors.push(`${lesson.num}: lesson fields or teaching blocks missing`);
  if (!lesson.source_url?.startsWith('https://ruspankration.ru/files/Pravila_pankration_2025.pdf')) errors.push(`${lesson.num}: source is not official rules PDF`);
}
for (const contract of ['PANKRATION REFEREE', 'НАЧАТЬ ЭКЗАМЕН', 'ВНИМАНИЕ! УСЛОВИЯ ЭКЗАМЕНА', 'exam-timer', 'РЕФЕРИ', 'СЕКУНДАНТ', '10 вопросов', '10 минут', 'минимум 9']) {
  if (!html.includes(contract)) errors.push(`product contract missing in HTML: ${contract}`);
}

// Exercise the real application logic with a tiny DOM/localStorage test harness.
const app = { innerHTML: '' };
const store = new Map();
const sandbox = {
  console, Date, Math, JSON, Set, Map,
  document: { getElementById: id => id === 'app' ? app : null },
  window: { addEventListener() {} },
  localStorage: { getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v) },
  setInterval: () => 1, clearInterval() {},
};
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/g).at(-1).slice(8,-9), sandbox);
const evalApp = code => vm.runInNewContext(code, sandbox);
evalApp('RULEBOOK='+JSON.stringify(rules));
const questionLinkAudit={resolved:0,unresolved:[],invalidLinks:[]};
for(const q of bank){
  const ref=evalApp('questionRuleRef('+JSON.stringify(q)+')');
  const link=evalApp('sourceLink('+JSON.stringify(q)+')');
  if(ref){questionLinkAudit.resolved++;if(!link.includes(`openArticle('${ref.part}',${ref.article})`)||!link.includes('official_rules_2025.pdf'))questionLinkAudit.invalidLinks.push(q.id)}
  else questionLinkAudit.unresolved.push(q.id);
}
if(questionLinkAudit.resolved+questionLinkAudit.unresolved.length!==bank.length)errors.push('question reference audit did not cover the full bank');
if(questionLinkAudit.invalidLinks.length)errors.push('question links do not resolve through the shared rule registry');
for(const t of rules.tables){
  if(t.rows&&t.rows.some(r=>r.length!==t.headers[0].reduce((n,c)=>n+(c.colspan||1),0)))errors.push('table '+t.number+': inconsistent row width');
  if(t.pdf_pages.some(n=>!Number.isInteger(n)||n<1||n>66))errors.push('table '+t.number+': PDF page outside bundled document');
  const article=rules.parts.find(p=>p.part===t.part)?.articles.find(a=>a.article===t.article);
  const rendered=article?evalApp('renderRuleTables(RULEBOOK.parts.find(p=>p.part==='+JSON.stringify(t.part)+').articles.find(a=>a.article==='+t.article+'))'):'';
  if(!rendered.includes('<table>')||!rendered.includes('Таблица № '+t.number)||!rendered.includes('official_rules_2025.pdf#page='+t.pdf_pages[0]))errors.push('table '+t.number+': HTML or source-page link did not render');
}
for(const f of rules.figures||[]){
  if(!rules.parts.find(p=>p.part===f.part)?.articles.some(a=>a.article===f.article))errors.push('figure '+f.number+': invalid article binding');
  const htmlFigure=evalApp('renderRuleFigures(RULEBOOK.parts.find(p=>p.part==='+JSON.stringify(f.part)+').articles.find(a=>a.article==='+f.article+'))');
  if(!htmlFigure.includes(f.image)||!htmlFigure.includes('official_rules_2025.pdf#page='+f.pdf_page))errors.push('figure '+f.number+': rendering or PDF link failed');
}

for (const lesson of lessons) {
  const refs=evalApp('refsForLesson('+JSON.stringify(lesson)+')');
  if (!refs.length || refs.some(ref=>!rules.parts.find(p=>p.part===ref.part)?.articles.some(a=>a.article===ref.article))) errors.push('lesson '+lesson.num+': no valid official article link');
}

evalApp("selectRole('referee'); begin('exam')");
let firstExam = evalApp("({n:s.questions.length, seconds:(s.deadline-Date.now())/1000})");
if (firstExam.n !== 10 || firstExam.seconds > 600 || firstExam.seconds < 599) errors.push('exam length or duration is incorrect');
for (let i=0;i<10;i++) { const wrong=evalApp('(s.questions[s.idx].correct_index+1)%s.questions[s.idx].options.length'); evalApp(`choose(${wrong}); next()`); }
if (!evalApp('data().locked')) errors.push('failed exam did not require recovery training');
evalApp("begin('recovery')");
let recovery = evalApp("({mode:s.mode,n:s.questions.length})");
if (recovery.mode !== 'recovery' || recovery.n !== 20) errors.push('recovery training did not open after failure');
for (let i=0;i<recovery.n;i++) { const correct=evalApp('s.questions[s.idx].correct_index'); evalApp(`choose(${correct}); next()`); }
if (evalApp('data().locked')) errors.push('passing recovery did not unlock another exam attempt');

const secondSandbox = {
  console, Date, Math, JSON, Set, Map,
  document: { getElementById: id => id === 'app' ? {innerHTML:''} : null },
  window: { addEventListener() {} }, localStorage: {getItem:()=>null,setItem(){}},
  setInterval:()=>1, clearInterval() {},
};
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/g).at(-1).slice(8,-9), secondSandbox);
const sec = code => vm.runInNewContext(code, secondSandbox);
const progressSandbox={
 console,Date,Math,JSON,Set,Map,document:{getElementById:id=>id==='app'?{innerHTML:''}:null},window:{addEventListener(){}},
 localStorage:{data:new Map(),getItem(k){return this.data.get(k)||null},setItem(k,v){this.data.set(k,v)}},
 setInterval:()=>1,clearInterval(){}
};
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/g).at(-1).slice(8,-9),progressSandbox);
const progressEval=code=>vm.runInNewContext(code,progressSandbox);
progressEval("selectRole('referee'); localStorage.setItem('pankration_lessons_progress_v1',JSON.stringify({'0-0':true}))");
if (!progressEval("learningProgress()['0-0']")) errors.push('legacy referee progress was not preserved');
progressEval("selectRole('second')");
if (progressEval('Object.keys(learningProgress()).length')!==0) errors.push('role progress is not isolated');

sec("selectRole('second'); begin('exam')");
const split = sec("({focus:s.questions.filter(q=>q.role_track==='second_focus').length,shared:s.questions.filter(q=>q.role_track==='shared').length,total:s.questions.length})");
if(split.total!==10 || split.focus!==7 || split.shared!==3) errors.push(`secondant exam split incorrect: ${JSON.stringify(split)}`);

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(JSON.stringify({questions:bank.length,lessons:lessons.length,sections:sections.length,embeddedBankInSync:true,exam:firstExam,recovery,secondantExam:split,rulebook:{partI:partI.articles.length,partIII:partIII.articles.length},secondantCurriculum:{sections:secondantCurriculum.sections.length,lessons:secondantCurriculum.sections.reduce((n,x)=>n+x.lessons.length,0)},questionLinks:questionLinkAudit,tables:rules.tables.map(t=>({number:t.number,part:t.part,article:t.article,pages:t.pdf_pages})),figures:rules.figures.map(f=>({number:f.number,article:f.article,pdfPage:f.pdf_page,assetPresent:fs.existsSync(path.join(root,f.image))})),offlineAssets:true,ui:'desktop/mobile browser launch failed: system chromium executable missing'},null,2));
