const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let lastModal;
class Modal {open(){lastModal=this;}}
class Stub {}
class Notice {}
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,crypto:require('node:crypto').webcrypto,clearTimeout,setTimeout};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={J,contactDetails,nominationRecord,resolveNominations,fields,reconcile,holdingGroups,defaultWelcome,possibleDuplicate,disposalItems,outstandingLoans,reviewDate,projectRedactedMember,reconciliationState,membershipItems,canSource};',ctx);
const {J,contactDetails,nominationRecord,resolveNominations,fields,reconcile,holdingGroups,defaultWelcome}=ctx.test,Plugin=ctx.module.exports;
const plain=x=>JSON.parse(JSON.stringify(x));
assert.deepEqual(plain(contactDetails({address:'A\nB\nC',postcode:'XY1',telephone:'123',email:'a@b'})),{address_line_1:'A',address_line_2:'B\nC',postal_code:'XY1',email:'a@b',phone:'123'});
assert.deepEqual(plain(nominationRecord({member_id:'123',relationship:'Friend',name:'ignored',email:'ignored'})),{member_id:'123',relationship:'Friend'});
assert.equal(nominationRecord({name:'Old',address:'a',telephone:'99'}).phone,'99');
const welcome="This is your new *vault*.\n\nMake a note of something, [[create a link]], or try [the Importer](https://help.obsidian.md/Plugins/Importer)!\n\nWhen you're ready, delete this note and make the vault your own.";
assert(defaultWelcome(welcome));assert(defaultWelcome(welcome+'\n'));assert(!defaultWelcome(welcome+'\nMy notes'));assert(!defaultWelcome('Welcome'));
function fixture(nominee){
 const p=new Plugin(),members=new Map(),tranches=new Map(),journals=new Map();
 const insert=(id,name,n,extra={})=>members.set(id,{member_id:id,name,nominee:n,status:'active',holdings:[],...extra});
 insert('M','John',nominee,{address:'Old address\nLine two',postcode:'XYZ',telephone:'111'});
 insert('N','Sarah',null,{address_line_1:'Sarah address',postal_code:'ABC',email:'s@test',phone:'222'});
 for(const [id,m,n] of [['T1',100,200],['T2',50,0]]){
  tranches.set(id,{id,issued:m+n,cancelled:0,nominal:100,price:100,file:{path:'Share Tranches/'+id+'.md'}});
  const e=[{seq:1,id:id+'cap',type:'CAPITAL',tranche_id:id,quantity:m+n,cancelled_quantity:0},{seq:2,id:id+'allocM',type:'ALLOCATE',tranche_id:id,member_id:'M',quantity:m,acquired:'2020-01-01',holding_reference:'M-'+id}];
  if(n)e.push({seq:3,id:id+'allocN',type:'ALLOCATE',tranche_id:id,member_id:'N',quantity:n,acquired:'2020-01-01',holding_reference:'N-'+id});
  journals.set(id,e);const st=J.replay(e,id);for(const person of members.values())person.holdings.push(...plain(st.lots.get(person.member_id)||[]));
 }
 p.snapshot=async()=>{const ms=[...members.values()].map(x=>fields(plain(x),{path:'Shareholders/'+x.member_id+'.md'}));resolveNominations(ms);const ts=[...tranches.values()].map(plain),rec=reconcile(ms,ts),js=new Map([...journals].map(([id,events])=>[id,{events:plain(events),state:J.replay(events,id)}]));p.compareJournals(ms,ts,js,rec);const snap={members:ms,tranches:ts,rec,journals:js};rec.disposals=ctx.test.disposalItems(snap);rec.membershipExceptions=ctx.test.membershipItems(snap);return snap;};
 p.journalSettings={};p.saveData=async()=>{};p.locked=async fn=>fn();p.schedule=()=>{};p.change=async(f,fn)=>{const id=f.path.split('/').pop().replace('.md','');const target=members.get(id)||tranches.get(id);fn(target);if(tranches.has(id)){if(target.shares_issued!==undefined)target.issued=target.shares_issued;if(target.shares_cancelled!==undefined)target.cancelled=target.shares_cancelled;}};p.create=async(dir,id,data)=>{assert(!members.has(id));members.set(id,plain(data));};p.appendJournal=async(id,g,e)=>{assert.equal(journals.get(id).length+1,e.seq);journals.get(id).push(plain(e));};
 return {p,members,tranches,journals};
}
const values={recipient:'N',q0:'100',q1:'50',effective:'2020-02-01',reference:'Approved test',approve_membership:'APPROVED',membership_reference:'Committee approval'};
async function execute(f,v){await closeForDeath(f);const s=await f.p.snapshot(),m=s.members.find(x=>x.id==='M'),g=holdingGroups(m.holdings);return f.p.executeNomineeTransfer(s,m,g,v);}
async function closeForDeath(f){if(f.members.get('M').status==='closed')return;f.p.journalSettings.archiveReviewYears=6;const m=(await f.p.snapshot()).members.find(x=>x.id==='M');f.p.closeMembershipForm(m);await lastModal.save({reason:'death',effective:'2020-01-31',reference:'Test proof'});}
async function main(){
 const f=fixture({member_id:'N',relationship:'Friend'});let s=await f.p.snapshot();assert(s.rec.ok);assert.equal(s.members[0].nominee,'Sarah');assert.equal(s.members[0].nomineeDetails.phone,'222');f.members.get('N').phone='333';assert.equal((await f.p.snapshot()).members[0].nomineeDetails.phone,'333');
 await assert.rejects(f.p.nomineeTransferForm(s.members[0]),/Close membership/);await closeForDeath(f);s=await f.p.snapshot();await f.p.nomineeTransferForm(s.members[0]);assert.equal(lastModal.defs.find(d=>d.key==='q0').value,'100');assert.equal(lastModal.defs.find(d=>d.key==='recipient').value,'N');assert.equal(lastModal.actionLabel,'Confirm transfer');assert(!lastModal.defs.some(d=>d.key==='confirm'));await assert.rejects(lastModal.save({...values,reference:''}),/evidence/i);await lastModal.save(values);
 assert.equal(f.members.get('M').status,'closed');assert.equal(f.members.get('M').member_ceased,'2020-01-31');assert.equal(f.members.get('M').archive_review_date,'2026-01-31');assert.equal(f.members.get('M').holdings.length,0);assert.equal(f.members.get('N').holdings.filter(h=>h.tranche_id==='T1').reduce((a,b)=>a+b.quantity,0),300);assert.equal(f.members.get('N').holdings.find(h=>h.tranche_id==='T2').quantity,50);assert(f.members.get('N').holdings.some(h=>h.holding_reference==='M-T1'));
 assert((await f.p.snapshot()).rec.ok);assert.equal(f.tranches.get('T1').issued,300);assert.equal(f.tranches.get('T2').issued,50);
 const ext=fixture({name:'External',relationship:'Child',address:'A\nB',telephone:'123',email:'e@test'});ext.p.journalSettings.requireDisposalEvidence=false;await execute(ext,{...values,reference:'',recipient:'new',q0:'20',q1:'0'});assert.equal(ext.members.size,3);const id=ext.members.get('M').nominee.member_id;assert(id.startsWith('MEM-'));const newMember=ext.members.get(id);assert.equal(newMember.address_line_2,'B');assert.equal(newMember.phone,'123');assert.equal(newMember.holdings[0].quantity,20);assert.equal(newMember.status,'active');assert.equal(ext.members.get('M').holdings.find(h=>h.tranche_id==='T1').quantity,80);assert((await ext.p.snapshot()).rec.ok);
 const match=fixture({name:'Sarah',relationship:'Friend'});await assert.rejects(execute(match,{...values,recipient:'new'}),/same name/);assert.equal(match.members.size,2);await execute(match,values);assert.equal(match.members.size,2);assert.equal(match.members.get('M').nominee.member_id,'N');assert((await match.p.snapshot()).rec.ok);
 const bad=fixture({name:'External'});await assert.rejects(execute(bad,{...values,recipient:'new',q1:'51'}),/quantity exceeds/);assert.equal(bad.members.size,2);assert.equal(bad.journals.get('T1').length,3);
 const fail=fixture({name:'External'});const append=fail.p.appendJournal;fail.p.appendJournal=async(id,g,e)=>{if(id==='T2')throw Error('simulated failure');return append(id,g,e);};await assert.rejects(execute(fail,{...values,recipient:'new'}),/after 1 fully projected/);assert.equal(fail.members.size,3);assert((await fail.p.snapshot()).rec.ok);assert.equal(fail.members.get('M').holdings.length,1);assert.equal(fail.members.get('M').holdings[0].tranche_id,'T2');
 const edit=fixture(null);s=await edit.p.snapshot();await edit.p.nomineeForm(s.members[0]);await lastModal.save({mode:'existing',member_id:'N',relationship:'Child'});assert.deepEqual(plain(edit.members.get('M').nominee),{member_id:'N',relationship:'Child'});await edit.p.nomineeForm((await edit.p.snapshot()).members[0]);await lastModal.save({mode:'external',relationship:'Friend',name:'Other',address_line_1:'L1',address_line_2:'L2',postal_code:'AB',email:'e@test',phone:'1'});assert.equal(edit.members.get('M').nominee.address_line_2,'L2');
 await edit.p.nomineeForm((await edit.p.snapshot()).members[0]);await lastModal.save({mode:'none'});assert.equal(edit.members.get('M').nominee,null);
 edit.p.memberForm((await edit.p.snapshot()).members[0]);await lastModal.save({name:'John',representative:'',address_line_1:'Old address',address_line_2:'Line two',postal_code:'XYZ',email:'',phone:'111',member_since:''});assert.equal(edit.members.get('M').address_line_2,'Line two');assert(!('address' in edit.members.get('M')));
 for(const [content,files,expected] of [[welcome,['Welcome.md'],true],[welcome+'\nCustom',['Welcome.md'],false],[welcome,['Welcome.md','Other.md'],false]]){
  let trashed=false,opened=false;const p=new Plugin();p.journalSettings={};p.saveData=async()=>{};p.activate=async()=>{opened=true;return {};};p.applyDedicatedRibbon=()=>{};p.app={workspace:{getLeavesOfType:()=>[]},vault:{getMarkdownFiles:()=>files.map(path=>({path})),getAbstractFileByPath:path=>({path}),read:async()=>content,trash:async(f,system)=>{assert(system);trashed=true;}}};await p.initialSetup();assert.equal(trashed,false);assert.equal(opened,expected);assert.equal(await p.removeDefaultWelcome(),expected);assert.equal(trashed,expected);
 }
 // Lifecycle and loan conversion, with actual forms and journal projection.
 const lf=fixture({member_id:'N',relationship:'Friend'});lf.p.journalSettings.archiveReviewYears=6;lf.members.get('M').status='pending';
 let ls=await lf.p.snapshot(),lm=ls.members.find(x=>x.id==='M');
 lf.p.journalSettings.requireMembershipEvidence=true;await lf.p.activateMembershipForm(lm);assert.equal(lastModal.actionLabel,'Activate membership');await assert.rejects(lastModal.save({effective:'2020-01-01',reference:''}),/evidence/i);
 lf.p.journalSettings.requireMembershipEvidence=false;await lastModal.save({effective:'2020-01-01',reference:''});assert.equal(lf.members.get('M').status,'active');
 ls=await lf.p.snapshot();lm=ls.members.find(x=>x.id==='M');lf.p.closeMembershipForm(lm);assert.equal(lastModal.actionLabel,'Close membership');assert(!lastModal.defs.some(d=>d.key==='confirm'));
 await assert.rejects(lastModal.save({reason:'unknown',effective:'2020-01-31',reference:'Test'}),/Select a reason/);
 await assert.rejects(lastModal.save({reason:'resignation',effective:'2019-01-01',reference:'Test'}),/Select a reason/);
 await lastModal.save({reason:'resignation',effective:'2020-01-31',reference:'Written resignation'});
 ls=await lf.p.snapshot();lm=ls.members.find(x=>x.id==='M');assert.equal(lm.status,'closed');assert.equal(lm.archiveReview,'2026-01-31');assert.equal(ls.rec.disposals.length,1);assert.equal(ls.rec.disposals[0].quantity,150);assert(ls.rec.ok);assert.equal(ctx.test.reconciliationState(ls.rec),'ok');
 assert.throws(()=>lf.p.transactionForm(ls,'ALLOCATE','M'),/Create a tranche/);
 await assert.rejects(lf.p.nomineeTransferForm(lm),/Close membership due to death/);
 await assert.rejects(lf.p.nomineeForm(lm),/non-closed/);
 const projected=ctx.test.projectRedactedMember(lf.members.get('M'));assert.equal(projected.member_ceased,'2020-01-31');assert(!JSON.stringify(projected).includes('resignation'));assert(!JSON.stringify(projected).includes('2026-01-31'));
 lf.p.transactionForm(ls,'LOAN_CONVERSION','M',null,'T1');assert.equal(lastModal.actionLabel,'Confirm conversion');assert(!lastModal.defs.some(d=>d.key==='confirm'));const v={tranche:'T1',member:'M',quantity:'100',effective:'2020-01-31',reference:'Loan accounting evidence'};
 await assert.rejects(lastModal.save({...v,reference:''}),/Evidence required/);await assert.rejects(lastModal.save({...v,effective:'2020-02-01'}),/end date/);await lastModal.save(v);
 ls=await lf.p.snapshot();lm=ls.members.find(x=>x.id==='M');assert(ls.rec.ok);assert.equal(ls.rec.disposals[0].quantity,50);assert.equal(lf.tranches.get('T1').issued,300);assert.equal(lf.tranches.get('T1').cancelled,100);
 let loans=ctx.test.outstandingLoans(ls,lm);assert.equal(loans.length,1);assert.equal(loans[0].loan_pence,10000);
 lf.p.transactionForm(ls,'LOAN_CONVERSION','M',null,'T2');await lastModal.save({...v,tranche:'T2',quantity:'50'});
 ls=await lf.p.snapshot();lm=ls.members.find(x=>x.id==='M');assert.equal(ls.rec.disposals[0].quantity,0);assert.equal(ls.rec.disposals[0].loans.length,2);assert(ls.rec.ok);assert.equal(ctx.test.reconciliationState(ls.rec),'ok');
 lf.p.journalSettings.requireDisposalEvidence=false;for(const loan of ctx.test.outstandingLoans(ls,lm)){lf.p.loanResolutionForm(lm,loan);await lastModal.save({effective:'2020-02-01',reference:''});}
 ls=await lf.p.snapshot();assert.equal(ls.rec.disposals.length,0);assert.equal(ctx.test.reconciliationState(ls.rec),'ok');assert.equal(lf.members.get('M').loan_resolutions.length,2);assert.equal(lf.tranches.get('T2').cancelled,50);
 assert.equal(ctx.test.reviewDate('2024-02-29',1),'2025-02-28');assert.throws(()=>ctx.test.reviewDate('2024-02-29',0),/review period/);
 // Pending member controls, ordinary recipients and combined onboarding (actual forms).
 const pending=fixture(null);pending.members.set('P',{member_id:'P',name:'Applicant',status:'pending',holdings:[],member_since:'2020-01-01'});
 let ps=await pending.p.snapshot(),pm=ps.members.find(x=>x.id==='P');
 for(const type of ['ALLOCATE','ISSUE','TRANSFER','DONATION','WITHDRAWAL','LOAN_CONVERSION'])assert.throws(()=>pending.p.transactionForm(ps,type,'P'),/eligible member/);
 pending.p.transactionForm(ps,'TRANSFER','M');const transfer=lastModal;assert(!transfer.defs.find(d=>d.key==='recipient').members({member:'M'}).some(x=>x.id==='P'));
 await assert.rejects(transfer.save({tranche:'T1',member:'M',recipient:'P',quantity:'1',effective:'2020-02-01',reference:'Approved'}),/active recipient/);
 pending.p.transactionForm(ps,'ALLOCATE','M');await assert.rejects(lastModal.save({tranche:'T1',member:'P',quantity:'1',effective:'2020-02-01',reference:''}),/membership status/);
 // Historical allocation requires available capital; new issuance requires evidence.
 await pending.p.activateMembershipForm(pm);assert.equal(lastModal.defs.find(d=>d.key==='kind').options[0][1],'Allocate issued shares');const activation=lastModal,initial={kind:'ALLOCATE',tranche:'T1',quantity:'10',effective:'2020-02-01',reference:'Committee',share_reference:'',holding_reference:'Certificate'};
 await assert.rejects(activation.save(initial),/exceeds available/);await assert.rejects(activation.save({...initial,kind:'ISSUE'}),/evidence required/);
 await activation.save({...initial,kind:'ISSUE',share_reference:'Approved new issue'});assert.equal(pending.members.get('P').status,'active');assert.equal(pending.members.get('P').holdings[0].quantity,10);assert.equal(pending.tranches.get('T1').issued,310);assert((await pending.p.snapshot()).rec.ok);
 await assert.rejects(activation.save({...initial,kind:'ISSUE',share_reference:'Approved new issue'}),/no longer pending/);
 const allocationCase=fixture(null);allocationCase.members.set('P',{member_id:'P',name:'Applicant',status:'pending',holdings:[]});allocationCase.tranches.get('T1').issued=310;allocationCase.journals.get('T1')[0].quantity=310;
 ps=await allocationCase.p.snapshot();await allocationCase.p.activateMembershipForm(ps.members.find(x=>x.id==='P'));await lastModal.save(initial);assert.equal(allocationCase.members.get('P').status,'active');assert.equal(allocationCase.members.get('P').holdings[0].quantity,10);assert.equal(allocationCase.tranches.get('T1').issued,310);assert((await allocationCase.p.snapshot()).rec.ok);
 // Existing pending holdings never disappear or distort financial reconciliation.
 const legacy=fixture(null);legacy.members.get('M').status='pending';ps=await legacy.p.snapshot();assert(ps.rec.ok);assert.equal(ps.rec.membershipExceptions[0].quantity,150);
 legacy.p.transactionForm(ps,'CORRECTION','M',null,'T1');await assert.rejects(lastModal.save({tranche:'T1',member:'M',quantity:'2',effective:'2020-02-01',reference:'Proof'}),/non-active/);await assert.rejects(lastModal.save({tranche:'T1',member:'M',quantity:'-1',effective:'2020-02-01',reference:''}),/Evidence required/);
 await legacy.p.activateMembershipForm(ps.members.find(x=>x.id==='M'));assert(!lastModal.defs.some(d=>d.key==='quantity'));await lastModal.save({effective:'2020-02-01',reference:'Approved legacy membership'});assert.equal(legacy.journals.get('T1').length,3);assert.equal((await legacy.p.snapshot()).rec.membershipExceptions.length,0);
 // A failed activation after the journal write leaves an explicit pending exception; retry cannot duplicate.
 const partial=fixture(null);partial.members.set('P',{member_id:'P',name:'Applicant',status:'pending',holdings:[]});ps=await partial.p.snapshot();await partial.p.activateMembershipForm(ps.members.find(x=>x.id==='P'));const oldForm=lastModal,mark=partial.p.markMembershipActive;partial.p.markMembershipActive=async()=>{throw Error('simulated activation write failure');};
 await oldForm.save({...initial,kind:'ISSUE',share_reference:'Approved issue'});assert.equal(partial.members.get('P').status,'pending');assert.equal(partial.members.get('P').holdings[0].quantity,10);assert((await partial.p.snapshot()).rec.ok);assert.equal((await partial.p.snapshot()).rec.membershipExceptions.length,1);await assert.rejects(oldForm.save({...initial,kind:'ISSUE',share_reference:'Approved issue'}),/Holdings or register changed/);
 partial.p.markMembershipActive=mark;ps=await partial.p.snapshot();await partial.p.activateMembershipForm(ps.members.find(x=>x.id==='P'));await lastModal.save({effective:'2020-02-01',reference:'Approved'});assert.equal(partial.members.get('P').status,'active');assert.equal(partial.members.get('P').holdings[0].quantity,10);
 // A nominee who is not yet active needs explicit approval before a transfer can proceed.
 const unauthorised=fixture({name:'External'});await assert.rejects(execute(unauthorised,{...values,recipient:'new',approve_membership:''}),/membership must be approved/);assert.equal(unauthorised.members.size,2);assert.equal(unauthorised.journals.get('T1').length,3);
 const pendingNominee=fixture({member_id:'N',relationship:'Friend'});pendingNominee.members.get('N').status='pending';await assert.rejects(execute(pendingNominee,{...values,approve_membership:''}),/membership must be approved/);await execute(pendingNominee,values);assert.equal(pendingNominee.members.get('N').status,'active');assert((await pendingNominee.p.snapshot()).rec.ok);
 const blocked=fixture({member_id:'N',relationship:'Friend'});blocked.members.get('N').status='closed';await assert.rejects(execute(blocked,values),/closed or missing/);
 console.log('PASS: pending eligibility, activation with allocation or issuance, pending exceptions, no duplicated legacy holdings, partial-write recovery and explicit nominee membership approval.');
 console.log('PASS: activation, invalid closure, date stamping, privacy, open disposal without blocking transactions, closed-member guards, loan conversion and external resolution, leap-year retention, ineligible nominee.');
 console.log('PASS: contact compatibility, nomination linkage, live inherited details, member creation, duplicate matching, multi-tranche transfers, preflight and partial failures, nomination edits, initial setup.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
