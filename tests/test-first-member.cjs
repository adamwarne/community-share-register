const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let current,buttons=[];
class Modal{
 constructor(){this.titleEl={setText:v=>this.heading=v};this.messages=[];this.contentEl={createEl:(tag,opts)=>this.messages.push(opts.text),empty:()=>{}};}
 open(){current=this;this.onOpen?.();}
 close(){this.closed=true;this.onClose?.();}
}
class Setting{
 addButton(fn){const state={};const b={setButtonText(t){state.label=t;return b;},setCta(){state.cta=true;return b;},onClick(cb){state.click=cb;return b;}};fn(b);buttons.push(state);return this;}
}
class Stub{}
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal,Setting,Notice:Stub,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,clearTimeout,setTimeout};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={reconcile,fields};',ctx);
const P=ctx.module.exports,{reconcile,fields}=ctx.test;
(async()=>{
 const p=new P();p.app={};p.journalSettings={};const member=fields({member_id:'MEM-000001',name:'First member',status:'pending',holdings:[]},{path:'Shareholders/MEM-000001.md'});
 let created=0; p.trancheForm=t=>{assert.equal(t,null);created++;};
 const snap=(extra=[],tranches=[],m=member)=>({members:[m],tranches,rec:reconcile([m],tranches,extra),journals:new Map()});p.snapshot=async()=>snap();
 await p.activateMembershipForm(member);assert.equal(current.heading,'Activate membership');assert.match(current.messages[0],/share tranche must be created/);assert.deepEqual(buttons.map(b=>b.label),['Cancel','Create share tranche']);assert(buttons[1].cta);assert.equal(created,0);buttons[0].click();assert(current.closed);assert.equal(created,0);assert.equal(member.status,'pending');
 buttons=[];await p.activateMembershipForm(member);buttons[1].click();assert(current.closed);assert.equal(created,1);assert.equal(member.status,'pending');
 for(const invalid of [snap(['Corrupt journal']),snap([], [{id:'T1',issued:-1,cancelled:0,nominal:100,price:100}]),snap([],[],{...member,holdings:[{tranche_id:'missing',quantity:1}]})]){p.snapshot=async()=>invalid;current=null;await assert.rejects(p.activateMembershipForm(member),/data integrity exceptions/);assert.equal(current,null);}
 assert.equal(created,1);
 console.log('PASS: first member without a tranche opens guided prompt; cancellation is safe, action opens tranche creation, membership stays pending, and genuine integrity exceptions remain blocking.');
})().catch(e=>{console.error(e);process.exitCode=1;});
