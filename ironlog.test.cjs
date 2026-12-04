const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const scripts=[...fs.readFileSync('index.html','utf8').matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)].map(([,file,body])=>file?fs.readFileSync(file,'utf8'):body);
function browser(data=new Map(), options={}) {
  const elements=new Map(),events=new Map();
  let now=1800000000000;
  const el=k=>{if(!elements.has(k))elements.set(k,{style:{},innerHTML:'',value:'',insertAdjacentHTML(pos,html){this.innerHTML=html+this.innerHTML}});return elements.get(k)};
  const context=vm.createContext({window:{addEventListener:(k,fn)=>events.set(k,fn),dispatchEvent:e=>events.get(e.type)?.(e)},
    CustomEvent:class{constructor(type,opts){Object.assign(this,{type},opts)}},navigator:{onLine:true},
    document:{getElementById:el,querySelector:el},location:{protocol:'http:'},setInterval(){},setTimeout(){},clearTimeout(){},
    alert(){},confirm(){return true},Date:class extends Date{static now(){return now}},
    localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(options.deny)throw Error('quota');data.set(k,v)},removeItem:k=>data.delete(k)}});
  const run=s=>vm.runInContext(s,context);
  scripts.forEach(source=>{run(source);if(source.includes('window.IRONLOG_CLOUD =') && !options.cloud)run("window.IRONLOG_CLOUD={url:'',publishableKey:''}")});
  return {run,el,data,advance:n=>now+=n,context};
}
test('first edit starts timer, persisted across reload, finish freezes kcal and duration',()=>{
  const b=browser();b.run('draft()');b.advance(600000);assert.equal(b.run('draft().firstSetAt'),null);
  b.run("edit('incline-db',0,'kg','20')");b.advance(60000);b.run("edit('incline-db',0,'reps','8')");
  const again=browser(b.data);again.advance(1800000);again.run("draft().rows['incline-db'][0].done=true;finish()");
  assert.equal(again.run('S.history[0].elapsed'),1200000);
  assert.equal(again.run('S.history[0].kcal'),108);assert.match(again.el('#app').innerHTML,/Antrenman tamamlandı/);
  again.advance(10000);assert.equal(again.run('S.history[0].elapsed'),1200000);
});
test('age persists independently and an old profile keeps retired fields',()=>{
  const raw=JSON.stringify({version:1,week:1,history:[],body:[],drafts:{},customVideos:{x:1}});
  const b=browser(new Map([['ironlog-v1',raw]]));b.el('age').value='31';b.run('saveAge()');const c=browser(b.data);
  assert.equal(c.run('S.age'),31);assert.equal(c.run('S.customVideos.x'),1);
  c.run("chooseProfile('ece')");assert.equal(c.run('S.age'),undefined);assert.equal(c.data.get('ironlog-v1'),raw);
});
test('corrupt profile remains recoverable, stale tab cannot overwrite, failed restore is atomic',async()=>{
  const bad=browser(new Map([['ironlog-v1','{broken']]));assert.equal(bad.run('Store.blocked'),true);
  assert.throws(()=>bad.run("Store.write({alperen:{}})"));assert.equal(bad.data.get('ironlog-v1'),'{broken');
  const opts={},b=browser(new Map(),opts),second=browser(b.data);
  b.run('S.week=2;save()');assert.equal(second.run('S.week=3;save()'),false);
  const previous=b.data.get('ironlog-v2:device');opts.deny=true;
  await b.run("restore({text:async()=>JSON.stringify({format:'ironlog-all',profiles:{ece:fresh(),alperen:fresh()}})})");
  assert.equal(b.data.get('ironlog-v2:device'),previous);
  assert.throws(()=>b.run("normalizeBackup({...fresh(),mu:{week:99}},'ece')"));
});
test('Muscle-Up duration, missing weight and failed write preserve the saved skill draft',()=>{
  const opts={},b=browser(new Map(),opts);
  b.run("chooseProfile('ece');nav('mu');muEdit(MU_STAGES[0][2][0][0],0,'8')");b.advance(120000);opts.deny=true;
  b.run('muFinish()');assert.equal(b.run('S.mu.records.length'),0);
  assert.equal(b.run("S.mu.drafts['1-0'].rows[MU_STAGES[0][2][0][0]][0]"),'8');
  opts.deny=false;b.run('muFinish()');assert.equal(b.run('S.mu.records[0].elapsed'),120000);assert.equal(b.run('S.mu.records[0].kcal'),null);
});
test('cloud queue preserves dirty local copy on competing device revision',async()=>{
  const b=browser();b.run("Store.space='account';Store.read();Store.write({alperen:S,_program:'alperen',_revision:1,_dirty:false});cloudMode='ready';S.age=27;save();request=async()=>[]");
  assert.equal(b.run('metadata()._dirty'),true);await b.run('sync()');assert.equal(b.run('conflict'),true);assert.equal(b.run('metadata().alperen.age'),27);
});
test('configured project opens sign-in without changing device records',()=>{
  const b=browser(new Map([['ironlog-v1','{"week":2}']]),{cloud:true});
  assert.match(b.el('#app').innerHTML,/Giriş yap/);
  assert.equal(b.data.get('ironlog-v1'),'{"week":2}');
});
