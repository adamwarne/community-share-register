const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
class Stub{};const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice:Stub,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8'),ctx);
const P=ctx.module.exports;
(async()=>{
 const p=new P();p.journalSettings={};let durable={};p.saveData=async s=>{durable=JSON.parse(JSON.stringify(s));};
 let s={members:[],journals:new Map(),rec:{issues:['No valid share tranches recorded.']}};p.snapshot=async()=>s;
 assert.equal(await p.reserveReference('MEM'),'MEM-000001');
 assert.equal(await p.reserveReference('TXN'),'TXN-00000001');
 s={members:[{id:'MEM-000099'},{id:'MEM-21B62A70-08CB-4FBA-B522-006FCD5AF24F'},{id:'MEM-DEMO-001',nomination:{member_id:'MEM-000101'}}],journals:new Map([['A',{events:[{id:'TXN-00000200',member_id:'MEM-000104'}]}],['B',{events:[{id:'TXN-old-uuid',recipient_id:'MEM-000103'}]}]]),rec:{issues:[]}};
 assert.equal(await p.reserveReference('MEM',s),'MEM-000105');
 const e=await p.txEvent('A',2,'ALLOCATE',{quantity:4,member_id:'MEM-000105'},s);assert.equal(e.id,'TXN-00000201');assert.equal(e.seq,2);
 assert.equal((await p.txEvent('B',2,'TRANSFER',{},s)).id,'TXN-00000202');
 // Simulate restart and absent highest record; the reserved reference remains consumed.
 const q=new P();q.journalSettings=durable;q.saveData=async()=>{};
 assert.equal(await q.reserveReference('MEM',{members:[],journals:new Map(),rec:{issues:[]}}),'MEM-000106');
 assert.equal(await q.reserveReference('TXN',{members:[],journals:new Map(),rec:{issues:[]}}),'TXN-00000203');
 await assert.rejects(()=>q.reserveReference('MEM',{...s,rec:{issues:['Shareholders/X.md: Missing YAML frontmatter']}}),/integrity/);
 q.saveData=async()=>{throw Error('disk full')};await assert.rejects(()=>q.reserveReference('MEM',s),/disk full/);
 q.saveData=async()=>{};assert.equal(await q.reserveReference('MEM',s),'MEM-000108');
 const rec={issues:[],rows:[]};q.compareJournals([],[],new Map([['A',{events:[{id:'TXN-00000001'}]}],['B',{events:[{id:'TXN-00000001'}]}]]),rec);assert.match(rec.issues[0],/Duplicate transaction ID/);
 console.log('PASS: fresh-vault IDs, legacy compatibility, journal-wide max, nominee reference, restart/high-water persistence, reserved gaps, integrity refusal and duplicate transaction detection.');
})().catch(e=>{console.error(e);process.exitCode=1});
