const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
class Stub{};const notices=[];
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice:class{constructor(s){notices.push(s)}},Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,clearTimeout,setTimeout};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={registerSettings};',ctx);
const {registerSettings}=ctx.test;
(async()=>{
 for(const input of [null,undefined,{}]){const s=registerSettings(input);assert.equal(s.dedicatedWorkspace,false);assert.equal(s.protectManagedFiles,false);}
 assert.equal(registerSettings({initialSetupComplete:true}).dedicatedWorkspace,true);
 assert.equal(registerSettings({dedicatedWorkspace:false,protectManagedFiles:true}).dedicatedWorkspace,false);
 assert.equal(registerSettings({protectManagedFiles:false}).protectManagedFiles,false);
 const P=ctx.module.exports,p=new P();p.journalSettings=registerSettings(null);
 let opened=0,saved=0,deleted=0; p.activate=async opts=>{assert.equal(opts.collapse,false);opened++};p.saveData=async()=>saved++;p.app={vault:{getMarkdownFiles:()=>[{path:'Other.md'},{path:'Welcome.md'}],getAbstractFileByPath:()=>({path:'Welcome.md'}),trash:async()=>deleted++}};
 assert.equal(await p.initialSetup(),false);assert.equal(saved,1);assert.equal(opened,0);assert.equal(deleted,0);assert.equal(await p.removeDefaultWelcome(),false);
 assert.equal(await p.initialSetup(),false);assert.equal(saved,1);
 const m=JSON.parse(fs.readFileSync('manifest.json'));assert.equal(m.version,'0.6.2');assert.equal(m.minAppVersion,'1.15.1');assert.equal(m.isDesktopOnly,true);assert(m.description.length<=250&&m.description.endsWith('.'));assert(!m.id.includes('obsidian'));assert.equal(m.id,'community-share-register');assert.equal(m.author,'Adam Warne');assert.match(fs.readFileSync('LICENSE','utf8'),/Copyright \(c\) 2026 Adam Warne/);assert.equal(JSON.parse(fs.readFileSync('package.json')).license,'MIT');assert.equal(JSON.parse(fs.readFileSync('versions.json'))[m.version],m.minAppVersion);
 console.log('PASS: opt-in workspace defaults, existing settings preserved, populated vault unchanged, one-time onboarding, manifest.');
})().catch(e=>{console.error(e);process.exitCode=1});
