const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class El {
 constructor(tag,o={}){this.tag=tag;this.children=[];this.attrs=o.attr||{};this.textContent=o.text||'';this.classes=(o.cls||'').split(' ');}
 createEl(t,o){const e=new El(t,o);this.children.push(e);return e;}
 createDiv(o){return this.createEl('div',o);} createSpan(o){return this.createEl('span',o);}
 empty(){this.children=[];this.textContent='';} addClass(...c){this.classes.push(...c);} setAttr(k,v){this.attrs[k]=v;} setText(v){this.textContent=v;}
 find(f){if(f(this))return this;for(const c of this.children){const e=c.find(f);if(e)return e;}}
}
class Stub{};class RenderChild{constructor(el){this.containerEl=el;}}let last;
class Modal{open(){last=this;}}
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal,Setting:Stub,Notice:Stub,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:RenderChild,setIcon(){}}:require(n),module:{exports:{}},console,clearTimeout,setTimeout};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={J,Backup,tranche,fields,reconcile,renderTranche,JournalCard};',ctx);
const P=ctx.module.exports,{J,Backup,tranche,fields,reconcile,JournalCard}=ctx.test;
const plain=x=>JSON.parse(JSON.stringify(x));
(async()=>{
 const p=new P();p.journalSettings={};let durable={};p.saveData=async s=>{durable=plain(s);};p.locked=async fn=>fn();
 const tranches=[],journals=new Map(),files=new Map(),members=[];
 const add=(id,count=0,cancelled=0)=>{const data={tranche_id:id,description:'Existing '+id,issue_date:'2020-01-01',nominal_pence:1000,issue_price_pence:1000,shares_issued:count,shares_cancelled:cancelled};const f={path:'Share Tranches/'+id+'.md'};files.set(f.path,data);tranches.push(tranche(data,f));const e={id:'TXN-OLD-'+id,seq:1,type:'CAPITAL',tranche_id:id,quantity:count,cancelled_quantity:cancelled,effective:'2020-01-01'};const jf={path:'Transactions/'+id+'-Journal-001.md'};files.set(jf.path,J.encode(id,1,[e]));journals.set(id,{state:J.replay([e],id),events:[e],parts:[{f:jf,events:[e]}]});};
 add('ISSUE-2020-01',50,50);add('ISSUE-2026-01');add('issue-2026-03');add('tranch-4');
 p.snapshot=async()=>{const rec=reconcile(members,tranches);p.compareJournals(members,tranches,journals,rec);return {tranches,journals,members,rec};};
 p.app={vault:{getAbstractFileByPath:path=>files.has(path)?{path}:null,create:async(path,content)=>{assert(!files.has(path));files.set(path,content);const events=J.decode(content),id=events[0].tranche_id;journals.set(id,{state:J.replay(events,id),events,parts:[{f:{path},events}]});}}};
 p.create=async(dir,id,data)=>{const path=dir+'/'+id+'.md';assert(!files.has(path));files.set(path,plain(data));tranches.push(tranche(data,{path}));};p.folder=async()=>{};p.read=async f=>files.get(f.path);
 // Exercise the real Markdown card, including the code path that caught ReferenceError.
 let root=new El('div');const card=new JournalCard(root,p,tranches[0].file,'tranche');await card.draw();
 assert(root.find(e=>e.tag==='h1'&&e.textContent==='Existing ISSUE-2020-01'));assert(root.find(e=>e.textContent==='No holdings recorded.'));assert(root.find(e=>e.textContent==='Recent transactions'));assert(root.find(e=>e.textContent==='Correct historical capital'));assert(root.find(e=>e.textContent==='Reconciled — three-way'&&e.classes.includes('csr-ok')));assert(root.find(e=>e.textContent==='Nominal capital'&&e.classes.includes('csr-tranche-stat-label')));assert(root.find(e=>e.textContent==='Edit tranche'));assert(!root.find(e=>e.textContent==='Close membership'));
 // Existing member detail retains the lifecycle action in the correct place.
 const member=fields({member_id:'MEM-000001',name:'Example Member',status:'active',holdings:[]},{path:'Shareholders/MEM-000001.md'});members.push(member);root=new El('div');await p.renderMember(root,member.file);assert(root.find(e=>e.textContent==='Close membership'));members.pop();
 // Actual new-tranche form save; typed description may contain spaces.
 p.trancheForm();assert.equal(last.defs.find(d=>d.key==='id').readOnly,true);assert.equal(last.defs.find(d=>d.key==='issued').label,'Shares issued');assert(!last.defs.some(d=>d.key==='cancelled'));
 const v={id:'ignored user supplied ID',name:'Fourth share tranche',date:'2026-12-16',nominal:'10.00',price:'10.00',issued:'1000',capital_reference:'Committee records'};
 await assert.rejects(()=>last.save({...v,capital_reference:''}),/missing evidence/);assert.equal(p.journalSettings.idCounters,undefined);
 await last.save({...v,cancelled:'15'});const id='ISSUE-2026-04',created=tranches.find(t=>t.id===id);assert(created);assert.equal(created.name,v.name);assert.equal(created.issued,1000);assert.equal(created.cancelled,0);assert.equal(journals.get(id).events[0].tranche_id,id);assert.equal(journals.get(id).events[0].quantity,1000);assert.equal(journals.get(id).events[0].cancelled_quantity,0);assert.equal(durable.idCounters['ISSUE-2026'],4);
 assert(files.has('Share Tranches/tranch-4.md'));assert(files.has('Transactions/ISSUE-2020-01-Journal-001.md'));
 root=new El('div');await new JournalCard(root,p,created.file,'tranche').draw();assert(root.find(e=>e.textContent===v.name));assert(root.find(e=>e.textContent==='Recent transactions'));assert(root.find(e=>e.textContent==='Tranche has reconciliation differences'&&e.classes.includes('csr-error')));
 // Real view with registered holdings and a real allocation history.
 const next=await p.createTranche({description:'Backdated issue',issue_date:'2020-12-01',nominal_pence:1000,issue_price_pence:1000,shares_issued:10,shares_cancelled:0,capital_reference:'Committee records'});assert.equal(next,'ISSUE-2020-02');
 const t=tranches.find(x=>x.id===next),g=journals.get(next),event={seq:2,id:'TXN-99999999',type:'ALLOCATE',tranche_id:next,member_id:member.id,quantity:10,acquired:'2020-12-01',holding_reference:'A',effective:'2020-12-01'};g.events.push(event);g.state=J.replay(g.events,next);member.holdings=plain(g.state.lots.get(member.id));members.push(member);
 root=new El('div');await new JournalCard(root,p,t.file,'tranche').draw();assert(root.find(e=>e.textContent==='Example Member'));assert(root.find(e=>e.textContent==='Registered holdings'));assert(root.find(e=>e.textContent==='Total registered'));
 // An allocated tranche must be green even when a different tranche has an allocation shortfall.
 assert.equal((await p.snapshot()).rec.ok,false);assert(root.find(e=>e.textContent==='Reconciled — three-way'&&e.classes.includes('csr-ok')));assert(!root.find(e=>e.classes.includes('csr-error')));
 // A genuine journal/projection discrepancy remains red, even when the displayed quantities balance.
 const oldState=g.state;g.state={...oldState,issued:11};root=new El('div');await new JournalCard(root,p,t.file,'tranche').draw();assert(root.find(e=>e.textContent==='Register integrity exceptions; see Reconciliation'&&e.classes.includes('csr-error')));g.state=oldState;
 // An actual local imbalance remains red and clears again when the capital and holdings match.
 t.issued=12;g.state={...oldState,issued:12};root=new El('div');const statusCard=new JournalCard(root,p,t.file,'tranche');await statusCard.draw();assert(root.find(e=>e.textContent==='Tranche has reconciliation differences'&&e.classes.includes('csr-error')));
 t.issued=10;g.state=oldState;await statusCard.draw();assert(root.find(e=>e.textContent==='Reconciled — three-way'&&e.classes.includes('csr-ok')));assert(!root.find(e=>e.classes.includes('csr-error')));
 const css=fs.readFileSync('styles.css','utf8');assert.match(css,/\.csr-tranche-stats\s*\{[^}]*flex-wrap:wrap/);assert.match(css,/\.csr-tranche-stat-label,\.csr-tranche-stat-value\s*\{white-space:nowrap/);

 // Edit uses stored identifier rather than submitted ID, even if issue year changes.
 p.change=async(f,fn)=>{fn(files.get(f.path));};p.trancheForm(created);assert(last.defs.find(d=>d.key==='id').readOnly);await last.save({...v,id:'change attempted',name:'Updated description',date:'2027-01-01'});assert.equal(files.get(created.file.path).tranche_id,id);assert.equal(files.get(created.file.path).description,'Updated description');assert.equal(files.get(created.file.path).issue_date,'2027-01-01');
 // Backups preserve the per-year high-water counters, and a restart cannot recycle.
 const packed=Backup.encode([],durable,{},'0.5.4'),decoded=Backup.decode(packed);assert.equal(decoded.settings.idCounters['ISSUE-2026'],4);assert.equal(decoded.settings.idCounters['ISSUE-2020'],2);
 const q=new P();q.journalSettings=plain(decoded.settings);q.saveData=async()=>{};assert.equal(await q.reserveReference('ISSUE-2026',{members:[],tranches:[],journals:new Map(),rec:{issues:[]}}),'ISSUE-2026-05');
 console.log('PASS: real tranche Markdown card rendering, zero and nonzero holdings, member lifecycle action, form-generated immutable ID, existing IDs, per-year sequences, journal linkage, backup and restart.');
})().catch(e=>{console.error(e);process.exitCode=1});
