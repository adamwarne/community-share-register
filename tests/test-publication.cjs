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
 // Only empty or unmodified Welcome-only vaults receive the dedicated layout.
 const stock='This is your new *vault*.\n\nMake a note of something, [[create a link]], or try [the Importer](https://help.obsidian.md/importer)!\n\nWhen you’re ready, delete this note and make the vault your own.'.replace('’',"'");
 const current=stock.replace("When you're ready","When you are ready");
 const currentActual="This is your new *vault*.\n\nMake a note of something, [[create a link]], or try [the Importer](obsidian://show-plugin?id=obsidian-importer)!\n\nWhen you are ready, delete this note and make the vault your own.";
 const currentPlain="This is your new *vault*.\n\nMake a note of something, create a link, or try the Importer!\n\nWhen you are ready, delete this note and make the vault your own.";
 for(const [paths,content,dedicated] of [[[],stock,true],[['Welcome.md'],stock,true],[['Welcome.md'],current,true],[['Welcome.md'],currentActual,true],[['Welcome.md'],currentActual.replace('id=obsidian-importer','id=other-plugin'),false],[['Welcome.md'],currentPlain,true],[['Welcome.md'],current+'\n\nMy notes',false],[['Welcome.md'],currentPlain.replace('create a link','my own link'),false],[['Welcome.md'],'My own note',false],[['Welcome.md','picture.png'],stock,false],[['Other.md'],stock,false]]){
  const q=new P();q.journalSettings=registerSettings(null);let graphClosed=0,welcomeClosed=0,otherClosed=0,activated=0,applied=0,saved=0;
  const graph={detach:()=>graphClosed++},welcome={view:{file:{path:'Welcome.md'}},detach:()=>welcomeClosed++},other={view:{file:{path:'Other.md'}},detach:()=>otherClosed++},register={};
  q.app={vault:{getFiles:()=>paths.map(path=>({path})),getMarkdownFiles:()=>paths.filter(x=>x.endsWith('.md')).map(path=>({path})),read:async()=>content},workspace:{getLeavesOfType:type=>type==='graph'?[graph]:type==='markdown'?[welcome,other]:[]}};
  q.saveData=async()=>saved++;q.applyDedicatedRibbon=()=>applied++;q.activate=async opts=>{assert.equal(opts.collapse,true);activated++;return register;};
  assert.equal(await q.initialSetup(),dedicated);assert.equal(q.journalSettings.dedicatedWorkspace,dedicated);assert.equal(q.journalSettings.protectManagedFiles,false);assert.equal(saved,1);assert.equal(graphClosed,+dedicated);assert.equal(welcomeClosed,+(dedicated&&paths.includes('Welcome.md')));assert.equal(otherClosed,0);assert.equal(applied,+dedicated);assert.equal(activated,+dedicated);
  assert.equal(await q.initialSetup(),false);assert.equal(saved,1);
 }
 const empty={ok:false,rows:[],issues:['No valid share tranches recorded.']};
 const displayed=[];p.showReconciliation({createEl:(tag,opts)=>displayed.push(opts)},empty);assert.equal(displayed[0].text,'Not yet configured');assert(!displayed.some(x=>x.cls==='csr-error'));
 const m=JSON.parse(fs.readFileSync('manifest.json'));assert.equal(m.version,'0.6.10');assert.equal(m.minAppVersion,'1.15.1');assert.equal(m.isDesktopOnly,true);assert(m.description.length<=250&&m.description.endsWith('.'));assert(!m.id.includes('obsidian'));assert.equal(m.id,'community-share-register');assert.equal(m.author,'Adam Warne');assert.match(fs.readFileSync('LICENSE','utf8'),/Copyright \(c\) 2026 Adam Warne/);assert.equal(JSON.parse(fs.readFileSync('package.json')).license,'MIT');assert.equal(JSON.parse(fs.readFileSync('versions.json'))[m.version],m.minAppVersion);
 console.log('PASS: safe first-run dedicated workspace, empty and stock Welcome-only vaults, custom notes and attachments retained, Graph/Welcome tabs closed once, neutral empty reconciliation, existing settings and manifest.');
})().catch(e=>{console.error(e);process.exitCode=1});
