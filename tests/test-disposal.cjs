const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Stub{};class Notice{}
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={reconciliationState};',ctx);
const P=ctx.module.exports;
class El{constructor(){this.attrs={};this.events={};this.children=[];}addClass(c){this.cls=c;}setAttr(k,v){this.attrs[k]=v;}createSpan(){const e=new El();this.children.push(e);return e;}setText(s){this.text=s;}addEventListener(k,fn){this.events[k]=fn;}}
(async()=>{
 const p=new P(),items=[],links=[];p.addStatusBarItem=()=>{const x=new El();items.push(x);return x;};p.openRegisterPage=async(...a)=>links.push(a);p.app={workspace:{getLeavesOfType:()=>[]}};p.installReconciliationStatus();assert.equal(items[0].cls,'csr-disposal-status');assert.equal(items[0].attrs['data-pending'],'false');
 let count=2,membershipCount=1;p.snapshot=async()=>({rec:{ok:true,rows:[{}],issues:[],disposals:Array(count).fill({}),membershipExceptions:Array(membershipCount).fill({})}});await p.refresh();
 assert.equal(items[0].attrs['data-pending'],'true');assert.equal(items[0].children[0].text,'2 members awaiting disposal');assert.equal(items[1].attrs['data-state'],'ok');assert.equal(items[2].children[0].text,'1 membership exception');assert.equal(items[2].attrs['data-pending'],'true');
 items[0].events.click();assert.equal(links[0][0],'Reconciliation');assert(links[0][4].disposals);items[0].events.keydown({key:'Enter',preventDefault(){}});assert.equal(links.length,2);p.redactionSession={active:true};items[0].events.click();assert.equal(links.length,2);p.redactionSession=null;
 membershipCount=0;count=1;await p.refresh();assert.equal(items[2].attrs['data-pending'],'false');assert.equal(items[0].children[0].text,'1 member awaiting disposal');count=0;await p.refresh();assert.equal(items[0].attrs['data-pending'],'false');assert.equal(items[1].attrs['data-state'],'ok');
 p.snapshot=async()=>({rec:{ok:false,rows:[{}],issues:['Mismatch'],disposals:[{}]}});await p.refresh();assert.equal(items[0].attrs['data-pending'],'true');assert.equal(items[1].attrs['data-state'],'error');
 p.snapshot=async()=>{throw Error('bad data')};await assert.rejects(p.refresh(),/bad data/);assert.equal(items[0].attrs['data-pending'],'false');
 const q=new P();let scroll=0;const leaf={view:{render:async()=>{},contentEl:{querySelector:sel=>{assert.equal(sel,'.csr-disposal-section');return {scrollIntoView:()=>scroll++};}}}};q.activate=async()=>leaf;await q.openRegisterPage('Reconciliation',undefined,undefined,undefined,{disposals:true});assert.equal(scroll,1);
 console.log('PASS: disposal count, green reconciliation independent, correct plural/visibility, redacted guard, failed refresh, keyboard and direct section navigation.');
})().catch(e=>{console.error(e);process.exitCode=1;});
