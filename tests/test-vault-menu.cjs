const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Stub{};class Notice{constructor(t){notices.push(t)}};const notices=[];
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,clearTimeout};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8'),ctx);
const plugin=new ctx.module.exports(),events=[],commands=[],classes=new Set();
function node(){const attrs=new Map();return {style:{},getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};}
const trigger=node(),profile=node(),next={},parent={appendChild(el){el.parentNode=this;},insertBefore(el,sibling){assert.equal(sibling,next);el.parentNode=this;el.nextSibling=next;}},body={appendChild(el){el.parentNode=this;el.nextSibling=null;}};
next.parentNode=parent;profile.parentNode=parent;profile.nextSibling=next;profile.setAttribute('style','original-style');
profile.classList={add:k=>classes.add(k),remove:k=>classes.delete(k)};profile.querySelector=s=>{assert.equal(s,'.workspace-drawer-vault-switcher');return trigger;};
const view={screenX:5,screenY:10,MouseEvent:class {constructor(type,options){Object.assign(this,{type,...options})}}};
const doc={defaultView:view,body,querySelector:s=>{assert.equal(s,'.workspace-sidedock-vault-profile');return profile;}};
trigger.dispatchEvent=e=>{events.push(e);assert.equal(profile.parentNode,body);assert(classes.has('csr-vault-menu-anchor'));assert.equal(profile.style.top,'900px');};
const anchor={ownerDocument:doc,classList:{contains:k=>k==='csr-ribbon-arrow-left-right'},getBoundingClientRect:()=>({left:0,top:900,width:30,height:30})};
plugin.registerRibbonIcons=[anchor];plugin.app={commands:{listCommands:()=>[{id:'app:open-vault',name:'Manage vaults'},{id:'app:change-vault',name:'Change vault…'}],executeCommandById:id=>{commands.push(id);return true;}}};
plugin.switchVault({screenX:15,screenY:920});assert.equal(events.length,1);assert.equal(events[0].clientY,915);assert.equal(events[0].screenY,920);assert.equal(profile.parentNode,parent);assert.equal(profile.nextSibling,next);assert.equal(profile.getAttribute('style'),'original-style');assert(!classes.size);assert(!commands.length);
plugin.redactionSession={active:true};assert.throws(()=>plugin.switchVault(),/Exit Redacted/);assert.equal(events.length,1);plugin.redactionSession=null;
trigger.dispatchEvent=()=>{throw Error('native failure')};assert.throws(()=>plugin.switchVault(),/native failure/);assert.equal(profile.parentNode,parent);assert(!classes.size);
doc.querySelector=()=>null;plugin.switchVault();assert.deepEqual(commands,['app:change-vault']);plugin.app.commands.listCommands=()=>[{id:'app:open-vault',name:'Manage vaults'}];plugin.switchVault();assert.equal(commands.length,1);assert.match(notices.at(-1),/Quick vault selector unavailable/);
console.log('PASS: compact native selector anchored to ribbon; original position/style restored on success and failure; redaction and quick-command fallback; manager never opened automatically.');
