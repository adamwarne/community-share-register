const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
let lastModal;class Modal{open(){lastModal=this;}}class Stub{}class Notice{}
class El{constructor(tag,o={}){this.tag=tag;this.textContent=o.text||'';this.children=[];this.classes=[];}createEl(t,o){const e=new El(t,o);this.children.push(e);return e;}createDiv(o){return this.createEl('div',o);}createSpan(o){return this.createEl('span',o);}setText(t){this.textContent=t;}addClass(...c){this.classes.push(...c);}all(f){return [...(f(this)?[this]:[]),...this.children.flatMap(c=>c.all(f))];}}
const parseYaml=s=>{try{return JSON.parse(s)}catch(e){return Object.fromEntries(s.split('\n').map(l=>{const i=l.indexOf(':');const k=l.slice(0,i),v=l.slice(i+1).trim();try{return [k,JSON.parse(v)]}catch(e){return [k,v]}}))}};
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub,parseYaml}:require(n),module:{exports:{}},console,clearTimeout,setTimeout};vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={J,Backup};',ctx);
const {J,Backup}=ctx.test,P=ctx.module.exports,plain=x=>JSON.parse(JSON.stringify(x));
const md=p=>'---\n'+JSON.stringify(p)+'\n---\n\nNotes retained\n';
const M='Shareholders/M.md',O='Officers/O.md',T='Share Tranches/T.md',U='Share Tranches/U.md',JT='Transactions/T.md',JU='Transactions/U.md',org='Organisation/Organisation.md',doc='Organisation/Documents/rules.pdf',other='Other.md',attachment='Shareholders/unrelated.pdf';
const lot=(tranche_id,quantity)=>({tranche_id,quantity,acquired:'2020-01-01'});
const member=holdings=>({schema_version:1,record_type:'shareholder',member_id:'M',name:'Test',status:'active',holdings});
const tranche=(id,issued)=>({schema_version:1,record_type:'share_tranche',tranche_id:id,description:id,nominal_pence:100,issue_price_pence:100,shares_issued:issued,shares_cancelled:0});
const journal=(id,issued,allocated)=>J.encode(id,1,[{id:id+'-1',tranche_id:id,seq:1,type:'CAPITAL',quantity:issued,cancelled_quantity:0},{id:id+'-2',tranche_id:id,seq:2,type:'ALLOCATE',member_id:'M',quantity:allocated,acquired:'2020-01-01'}]);
const initial=[[M,md(member([lot('T',1),lot('U',1)]))],[T,md(tranche('T',1))],[U,md(tranche('U',3))],[JT,journal('T',2,2)],[JU,journal('U',3,3)],[O,md({schema_version:1,record_type:'officer',officer_id:'O'})],[org,md({organisation_name:'Test Society'})],[doc,Buffer.from([2,0,255])],[other,'Unrelated markdown'],[attachment,Buffer.from('unrelated attachment')]];
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'csr509-'));try{
 const base=path.join(dir,'vault');fs.mkdirSync(base);const p=new P();let seq=0,failDelete=0,choose,deleted=0;
 const items=new Map(initial),vault={adapter:{getBasePath:()=>base},getFiles:()=>[...items.keys()].map(path=>({path})),getMarkdownFiles:()=>[...items.keys()].filter(x=>x.endsWith('.md')).map(path=>({path})),getAbstractFileByPath:path=>items.has(path)?{path}:null,read:async f=>items.get(f.path),readBinary:async f=>items.get(f.path),create:async(path,v)=>{if(items.has(path))throw Error('Exists');items.set(path,v);},delete:async f=>{if(failDelete&&!--failDelete)throw Error('simulated deletion failure');items.delete(f.path);deleted++;},modify:async(f,v)=>items.set(f.path,v),createBinary:async(path,v)=>items.set(path,Buffer.from(v)),modifyBinary:async(f,v)=>items.set(f.path,Buffer.from(v))};
 p.app={vault};p.journalSettings={idCounters:{MEM:55},requireAllocationEvidence:true,lastBackupDirectory:dir};p.manifest={version:'0.5.9'};p.setReconciliationStatus=()=>{};p.schedule=()=>{};p.saveData=async()=>{};p.folder=async()=>{};p.applyDedicatedRibbon=()=>{};p.enforceManagedReading=()=>{};p.change=async(f,fn)=>{const obj=await p.read(f);fn(obj);items.set(f.path,md(obj));};
 const next=()=>path.join(dir,'recovery-'+(++seq)+'.zip');p.chooseBackupPath=async()=>choose instanceof Function?choose():choose;
 const offered=rec=>{const el=new El('div');p.showReconciliation(el,rec);return el.all(e=>e.tag==='button'&&e.textContent==='Repair register').length;};
 let s=await p.snapshot();assert.deepEqual(plain(s.rec.repairableTranches),['T','U']);assert.equal(offered(s.rec),1);
 // Mixed structural / projection errors cannot be repaired by journal replay.
 items.set('Shareholders/unknown.md','unrelated note');s=await p.snapshot();assert.equal(offered(s.rec),0);await assert.rejects(p.repairRegisterForm(),/No safe/);await assert.rejects(p.clearRegisterForm(),/Unrecognised register file/);items.delete('Shareholders/unknown.md');
 items.delete(JU);assert.equal(offered((await p.snapshot()).rec),0);items.set(JU,initial.find(x=>x[0]===JU)[1]);
 await p.repairRegisterForm();assert.equal(lastModal.kind,'repair');let approved=lastModal.capture;choose=null;assert.equal(await p.repairRegister(approved,''),false);assert.equal(items.get(M),initial[0][1]);
 choose=next();const repairBackup=choose;assert(await p.repairRegister(approved,''));assert(fs.existsSync(repairBackup));s=await p.snapshot();assert.equal(s.rec.ok,true);assert.equal(offered(s.rec),0);assert.deepEqual(plain(s.members[0].holdings.map(h=>[h.tranche_id,h.quantity])),[['T',2],['U',3]]);assert.equal(items.get(JT),initial.find(x=>x[0]===JT)[1]);assert.equal(items.get(JU),initial.find(x=>x[0]===JU)[1]);await assert.rejects(p.repairRegisterForm(),/No safe/);
 // An allocation gap alone must not be "repaired", and a repair must not close one.
 items.set(T,md(tranche('T',4)));items.set(JT,journal('T',4,2));s=await p.snapshot();assert.equal(s.rec.ok,false);assert.equal(s.rec.rows[0].difference,2);assert.equal(offered(s.rec),0);
 items.set(M,md(member([lot('T',1),lot('U',3)])));await p.repairRegisterForm();choose=next();assert(await p.repairRegister(lastModal.capture,''));s=await p.snapshot();assert.equal(s.rec.issues.length,0);assert.equal(s.rec.rows[0].difference,2);assert.equal(offered(s.rec),0);
 // Clear: typed confirmation, preview, cancellation, failed backup, stale state.
 await p.clearRegisterForm();assert.equal(lastModal.kind,'clear');assert.deepEqual(plain(lastModal.plan.counts),{'Shareholders':1,'Share Tranches':2,'Transactions':2,'Officers':1});approved=lastModal.capture;
 await assert.rejects(p.clearRegister(approved,'clear',''),/Type CLEAR/);choose=null;assert.equal(await p.clearRegister(approved,'CLEAR',''),false);assert.equal(deleted,0);
 choose=repairBackup;await assert.rejects(p.clearRegister(approved,'CLEAR',''),/EEXIST/);assert.equal(deleted,0);
 choose=()=>{items.set(M,items.get(M)+'changed');return next();};await assert.rejects(p.clearRegister(approved,'CLEAR',''),/changed while choosing/);assert.equal(deleted,0);
 await assert.rejects(p.clearRegister(approved,'CLEAR',''),/changed since preview/);
 await p.clearRegisterForm();approved=lastModal.capture;choose=next();failDelete=2;await assert.rejects(p.clearRegister(approved,'CLEAR',''),/removed records restored/);assert(p.sameCapture(await p.captureBackup(),approved));
 // Actual clear and actual restore of verified archive.
 choose=next();const clearBackup=choose;assert(await p.clearRegister(approved,'CLEAR',''));assert.equal(p.registerRecordFiles().length,0);assert.equal(items.get(org),initial.find(x=>x[0]===org)[1]);assert(items.get(doc).equals(initial.find(x=>x[0]===doc)[1]));assert(items.has(other)&&items.has(attachment));assert.equal(p.journalSettings.idCounters.MEM,55);assert.equal(p.journalSettings.requireAllocationEvidence,true);assert.equal((await p.snapshot()).rec.rows.length,0);await assert.rejects(p.clearRegisterForm(),/already empty/);
 const raw=fs.readFileSync(clearBackup),copy=Backup.decode(raw);assert(plain(copy.records).some(r=>r.path===M));choose=next();assert(await p.restoreLocalBackup(copy,''));assert.deepEqual(plain((await p.captureBackup()).records),plain(approved.records));assert.equal(p.journalSettings.idCounters.MEM,55);
 p.redactionSession={active:true};await assert.rejects(p.clearRegisterForm(),/Exit Redacted/);await assert.rejects(p.repairRegisterForm(),/Exit Redacted/);await assert.rejects(p.clearRegister(approved,'CLEAR',''),/Exit Redacted/);await assert.rejects(p.repairRegister(approved,''),/Exit Redacted/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
 console.log('PASS: exception-only repair, multiple tranches, allocation differences retained, journal preservation, clear preview/confirmation, backup cancellation/failure/stale state, rollback, scope, restore and redacted guard.');
})().catch(e=>{console.error(e);process.exitCode=1;});
