const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
class Stub{};const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice:Stub,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.clickableMemberRows=clickableMemberRows;',ctx);
(async()=>{
 let selection=null;const rows=Array.from({length:3},()=>({classes:[],events:{},addClass(c){this.classes.push(c)},addEventListener(k,f){this.events[k]=f},ownerDocument:{getSelection:()=>selection},contains:()=>true})),opened=[];
 ctx.clickableMemberRows({querySelector:()=>({children:rows})},[{id:'A'},{id:'B'}],m=>opened.push(m.id));
 const e=(opts={})=>({button:0,target:{closest:()=>null},...opts});
 assert(rows[0].classes.includes('csr-member-row'));assert(!rows[2].events.click);
 rows[0].events.click(e());await Promise.resolve();assert.deepEqual(opened,['A']);
 rows[1].events.click(e({target:{closest:()=>({})}}));rows[1].events.click(e({defaultPrevented:true}));rows[1].events.click(e({metaKey:true}));rows[1].events.click(e({button:1}));selection={isCollapsed:false,anchorNode:{}};rows[1].events.click(e());await Promise.resolve();assert.deepEqual(opened,['A']);
 selection=null;rows[1].events.click(e());await Promise.resolve();assert.deepEqual(opened,['A','B']);
 console.log('PASS: row activation, action/link isolation, modifier and text-selection guard, total row excluded.');
})().catch(e=>{console.error(e);process.exitCode=1;});
