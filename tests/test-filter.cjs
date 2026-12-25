const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
class Stub{};const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice:Stub,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={filterRegisterMembers,memberGridTotals,memberTotals,evidenceRequired,refLabel};',ctx);
const {filterRegisterMembers,memberGridTotals,memberTotals,evidenceRequired,refLabel}=ctx.test;
const members=[{id:'1',name:'Alice',status:'active',holdings:[{tranche_id:'T',quantity:30}]},{id:'2',name:'Brad',status:'closed',holdings:[{tranche_id:'T',quantity:5}]},{id:'3',name:'Alison',status:'pending',holdings:[{tranche_id:'T',quantity:10}]}],tranches=[{id:'T',nominal:1000}];
const sum=(scope,q)=>Array.from(memberGridTotals(filterRegisterMembers(members,scope,q).map(m=>memberTotals(m,tranches)),false));
assert.deepEqual(sum('all',''),['45','£450.00']);assert.deepEqual(sum('current',''),['30','£300.00']);assert.deepEqual(sum('pending',''),['10','£100.00']);assert.deepEqual(sum('closed',''),['5','£50.00']);assert.deepEqual(sum('current','ALICE'),['30','£300.00']);assert.deepEqual(sum('all','missing'),['0','£0.00']);assert.deepEqual(Array.from(memberGridTotals([],true)),['—','—']);
for(const type of ['ACTIVATE','ALLOCATE','CORRECTION'])assert.equal(evidenceRequired({},type),false);
for(const type of ['TRANSFER','DONATION','WITHDRAWAL','LOAN_CONVERSION','LOAN_RESOLUTION']){assert.equal(evidenceRequired({},type),true);assert.equal(evidenceRequired({requireDisposalEvidence:false},type),false);}
assert.equal(evidenceRequired({},'ISSUE'),true);assert.equal(evidenceRequired({},'CAPITAL'),true);
assert.equal(refLabel({},'ALLOCATE','Reference'),'Reference (optional)');
console.log('PASS: filtered shares and capital, combined search/status, empty filters, unreadable guard, evidence defaults and optional labels.');
