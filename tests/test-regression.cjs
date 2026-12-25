const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let lastModal;
class Modal {open(){lastModal=this;}}
class Stub {}
class Notice {}
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,crypto:require('node:crypto').webcrypto,document:{body:{classList:makeClasses()}},clearTimeout,setTimeout};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={J,signedAdjustment,correctionPreview,txQuantity,decreases,reconcile};',ctx);
const {J,signedAdjustment,correctionPreview,txQuantity,decreases,reconcile}=ctx.test, Plugin=ctx.module.exports;
function makeClasses(){let set=new Set();return {add:x=>set.add(x),remove:x=>set.delete(x),toggle:(x,v)=>v?set.add(x):set.delete(x),contains:x=>set.has(x)};}
let n=0;const event=(type,extra)=>({seq:++n,id:'ID'+n,tranche_id:'T',type,...extra});
const opening=event('CAPITAL',{quantity:100,cancelled_quantity:0});
const alloc=event('ALLOCATE',{member_id:'M',quantity:100,acquired:'2020-01-01'});
const old=event('CORRECTION',{member_id:'M',quantity:10});
const pos=event('CORRECTION',{member_id:'M',quantity:20,quantity_delta:20});
const neg=event('CORRECTION',{member_id:'M',quantity:30,quantity_delta:-30});
const events=[opening,alloc,old,pos,neg],st=J.replay(events,'T');
assert.equal(st.issued,100);assert.equal(st.cancelled,0);assert.equal(st.lots.get('M').reduce((a,b)=>a+b.quantity,0),80);
assert.equal(txQuantity(old),'−10');assert.equal(txQuantity(pos),'+20');assert.equal(txQuantity(neg),'−30');
assert.equal(decreases(pos),false);assert.equal(decreases(neg),true);
assert.throws(()=>J.replay([...events,event('CORRECTION',{member_id:'M',quantity:81,quantity_delta:-81})],'T'),/Insufficient/);
n=5;assert.throws(()=>J.replay([...events,event('CORRECTION',{member_id:'M',quantity:1,quantity_delta:2})],'T'),/Invalid signed/);
n=5;const moved=J.replay([...events,event('TRANSFER',{member_id:'M',recipient_id:'N',quantity:10}),event('DONATION',{member_id:'N',quantity:5}),event('WITHDRAWAL',{member_id:'M',quantity:5})],'T');
assert.equal(moved.cancelled,10);assert.equal(moved.issued,100);assert.equal(moved.lots.get('M').reduce((a,b)=>a+b.quantity,0),65);
assert.equal(J.replay(J.decode(J.encode('T',1,events)),'T').issued,100);
for(const [v,q] of [['+100',100],['-100',-100],['50',50]])assert.equal(signedAdjustment(v),q);
for(const v of ['0','-0','+','1.2','1e3','','9007199254740992'])assert.throws(()=>signedAdjustment(v));
const member={id:'M',name:'Member',status:'active',holdings:[{tranche_id:'T',quantity:80}]},tranche={id:'T',issued:100,cancelled:0,nominal:100,price:100},s={members:[member],tranches:[tranche],journals:new Map([['T',{state:st,events}]]),rec:{issues:[],ok:false}};
assert.match(correctionPreview(s,{member:'M',tranche:'T',quantity:'-80'}),/Resulting holding: 0/);
assert.match(correctionPreview(s,{member:'M',tranche:'T',quantity:'-81'}),/not permitted/);
async function main(){
 const p=new Plugin();p.journalSettings={protectManagedFiles:true};p.readingMarked=new Set();p.readingPending=new WeakSet();
 const makeLeaf=path=>{let mode='source';const view={file:{path},containerEl:{classList:makeClasses()},getMode:()=>mode};return {view,getViewState:()=>({type:'markdown',state:{file:path,mode,source:true}}),setViewState:async v=>{mode=v.state.mode;}}};
 const a=makeLeaf('Shareholders/M.md'),b=makeLeaf('ordinary.md'),c=makeLeaf('Transactions/T.md'),d=makeLeaf('Share Tranches/T.md');
 p.app={workspace:{getLeavesOfType:()=>[a,b,c,d],getActiveViewOfType:()=>a.view}};
 p.enforceManagedReading();await new Promise(r=>setImmediate(r));
 assert.equal(a.view.getMode(),'preview');assert.equal(b.view.getMode(),'source');assert.equal(c.view.getMode(),'preview');assert.equal(d.view.getMode(),'preview');assert(a.view.containerEl.classList.contains('csr-protected-document'));assert(!b.view.containerEl.classList.contains('csr-protected-document'));
 p.journalSettings.protectManagedFiles=false;p.enforceManagedReading();assert(!a.view.containerEl.classList.contains('csr-protected-document'));assert(!ctx.document.body.classList.contains('csr-protected-active'));
 // Check real form submission (mock persistence).
 p.snapshot=async()=>s;p.locked=async f=>f();let written;
 p.txEvent=(t,seq,type,extra)=>({tranche_id:t,seq,type,id:'new',...extra});p.appendJournal=async(t,g,e)=>{written=e;};p.project=async()=>{};
 // Transaction labels remain short; available quantities follow the live selection.
 const t2={...tranche,id:'T2'},other={id:'N',name:'Other',status:'active',holdings:[{tranche_id:'T',quantity:10},{tranche_id:'T',quantity:20}]},closedMember={id:'C',name:'Closed',status:'closed',closureReason:'resignation',memberCeased:'2020-01-01',holdings:[{tranche_id:'T',quantity:5}]};
 const formSnapshot={...s,members:[member,other,closedMember],tranches:[tranche,t2],journals:new Map([...s.journals,['T2',{state:st,events}]])};
 for(const type of ['TRANSFER','DONATION','WITHDRAWAL','LOAN_CONVERSION']){
  const id=type==='LOAN_CONVERSION'?'C':'M';
  p.transactionForm(formSnapshot,type,id,null,'T');
  assert.equal(lastModal.defs.find(d=>d.key==='quantity').label,'Quantity');
  assert.equal(lastModal.defs.find(d=>d.key==='effective').label,'Effective date');
  assert.match(lastModal.preview({member:id,tranche:'T',quantity:'1'}),new RegExp('Available: '+(id==='C'?5:80)+' shares'));
  assert.match(lastModal.preview({member:id,tranche:'T',quantity:'1'}),/Earliest recorded lots are used first/);
 }
 p.transactionForm(formSnapshot,'TRANSFER',null,null,null);
 assert.doesNotMatch(lastModal.preview({member:'',tranche:'T',quantity:''}),/Available:/);
 assert.match(lastModal.preview({member:'N',tranche:'T',quantity:'1'}),/Available: 30 shares/);
 assert.match(lastModal.preview({member:'N',tranche:'T2',quantity:'1'}),/Available: 0 shares/);
 p.transactionForm(formSnapshot,'ALLOCATE',null,null,null);
 assert.doesNotMatch(lastModal.preview({member:'M',tranche:'T',quantity:'1'}),/Available:/);
 p.transactionForm(s,'CORRECTION','M',null,'T');
 assert.equal(lastModal.defs.find(d=>d.key==='quantity').label,'Adjustment');
 assert.match(lastModal.preview({member:'M',tranche:'T',quantity:'-20'}),/Use \+ to increase or − to reduce/);
 const values={member:'M',tranche:'T',quantity:'-20',effective:'2020-01-01',reference:'test',holding_reference:''};
 p.journalSettings.requireAllocationEvidence=true;await assert.rejects(lastModal.save({...values,reference:''}),/Evidence required/);p.journalSettings.requireAllocationEvidence=false;await lastModal.save({...values,reference:''});assert.equal(written.reference,'');assert.equal(written.quantity_delta,-20);assert.equal(written.quantity,20);
 await lastModal.save({...values,quantity:'+25',holding_reference:'ABC'});assert.equal(written.quantity_delta,25);assert.equal(written.holding_reference,'ABC');
 await assert.rejects(lastModal.save({...values,quantity:'-81'}),/negative holding/);
 await assert.rejects(lastModal.save({...values,quantity:'0'}),/non-zero/);
 assert.equal(reconcile([member],[tranche]).rows[0].difference,20);
 console.log('PASS: historical and signed corrections, replay, capital, transfers/disposals, input validation, forms, and scoped read-mode protection.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
