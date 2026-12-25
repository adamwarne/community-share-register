const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Stub{};class Notice{};let modal;
class Modal{open(){modal=this;}}
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,crypto:require('node:crypto').webcrypto,clearTimeout};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={memberNotes,fields,projectRedactedMember};',ctx);
(async()=>{
 const p=new ctx.module.exports(), f={path:'Shareholders/MEM-001.md'}, record={record_type:'shareholder',member_id:'MEM-001',name:'Member',status:'closed',activity:[{at:'2020-01-01',event:'Original'}],holdings:[]};
 let redrawn=0,changes=0;const calls=[];
 p.app={vault:{getAbstractFileByPath:path=>path===f.path?f:null},commands:{listCommands:()=>[{id:'app:change-vault',name:'Change vault…'}],executeCommandById:id=>{calls.push(id);return true;}}};p.schedule=()=>{};p.setReconciliationStatus=()=>{};p.change=async(file,fn)=>{assert.equal(file,f);fn(record);changes++;};
 const m=ctx.test.fields(record,f);
 await assert.rejects(p.saveMemberNote(m,null,'   '),/Enter a note/);
 p.noteForm(m,null,()=>redrawn++);assert.equal(modal.heading,'Add note');assert.equal(modal.defs[0].multiline,true);
 await modal.save({note:'First note\nSecond line'});assert.equal(record.notes.length,1);assert.equal(record.notes[0].text,'First note\nSecond line');assert.equal(redrawn,1);assert.equal(record.activity.length,1);const original=JSON.parse(JSON.stringify(record.notes[0]));
 await p.saveMemberNote(m,null,'Another private note');assert.equal(record.notes.length,2);assert.notEqual(record.notes[0].id,record.notes[1].id);
 p.noteForm(m,original);assert.equal(modal.defs[0].value,original.text);await modal.save({note:'Edited private note'});assert.equal(record.notes[0].created_at,original.created_at);assert(record.notes[0].updated_at);
 await assert.rejects(p.saveMemberNote(m,original,'Stale edit'),/has changed/);
 const first=record.notes[0];p.removeNoteForm(m,first);assert.equal(modal.actionLabel,'Remove note');await modal.save({});assert.equal(record.notes.length,1);
 const malformed={text:'legacy'};record.notes=malformed;await assert.rejects(p.saveMemberNote(m,null,'Do not overwrite'),/Invalid member notes/);assert.equal(record.notes,malformed);record.notes=[first];
 assert(!JSON.stringify(ctx.test.projectRedactedMember(record)).includes('Edited private note'));
 p.switchVault();assert.deepEqual(calls,['app:change-vault']);p.redactionSession={active:true};assert.throws(()=>p.switchVault(),/Exit Redacted/);assert.throws(()=>p.noteForm(m,null),/Exit Redacted/);await assert.rejects(p.saveMemberNote(m,null,'Blocked'),/Exit Redacted/);assert.equal(changes,4);
 p.redactionSession=null;p.app.commands={listCommands:()=>[{id:'app:open-vault',name:'Manage vaults'}],executeCommandById:id=>{calls.push(id);return true;}};p.switchVault();assert.equal(calls.at(-1),'app:change-vault');
 console.log('PASS: dated notes, multiline text, closed membership, edit timestamp, deletion, stale edits, malformed data preservation, redaction guard and native vault command fallback.');
})().catch(e=>{console.error(e);process.exitCode=1;});
