const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Stub{};const notices=[];class Notice{constructor(msg){notices.push(msg);}}
const classes=()=>{const s=new Set();return {add:(...v)=>v.forEach(x=>s.add(x)),remove:(...v)=>v.forEach(x=>s.delete(x)),toggle:(v,on)=>on?s.add(v):s.delete(v),contains:v=>s.has(v)}};
const body={classList:classes()},ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,document:{body},clearTimeout};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8'),ctx);
(async()=>{
 const p=new ctx.module.exports(),ribbon=[],commands=[],calls=[];
 p.manifest={id:'community-share-register'};p.journalSettings={dedicatedWorkspace:true};
 p.addRibbonIcon=(icon,label,action)=>{const el={classList:classes()};ribbon.push({icon,label,action,el});return el;};
 p.addCommand=c=>commands.push(c);p.openRegisterPage=async(...a)=>calls.push(['home',...a]);p.app={setting:{open:async()=>calls.push(['open']),openTabById:async id=>calls.push(['tab',id])}};
 let ready,layout,collapsed=0;
 const dock=()=>({collapsed:false,collapse(){this.collapsed=true;collapsed++;layout?.();}});
 const left=dock(),right=dock();p.app.workspace={leftSplit:left,rightSplit:right,onLayoutReady:fn=>{ready=fn;},on:(name,fn)=>{assert.equal(name,'layout-change');layout=fn;return {name};}};
 p.registerEvent=ref=>assert.equal(ref.name,'layout-change');
 p.installRegisterRibbon();assert.equal(collapsed,0);ready();assert(left.collapsed&&right.collapsed);assert.equal(collapsed,2);
 left.collapsed=false;layout();assert(left.collapsed);assert.equal(collapsed,3);
 right.collapsed=false;layout();assert(right.collapsed);assert.equal(collapsed,4);layout();assert.equal(collapsed,4);
 const native={classList:classes(),matches:()=>true,contains:()=>false},normalControl={classList:classes(),matches:()=>false,contains:()=>false};const parent={children:[...ribbon.map(r=>r.el),native],matches:()=>false};for(const r of ribbon){r.el.parentElement=parent;r.el.matches=()=>true;r.el.contains=()=>false;}p.markNativeRibbonActions();assert(native.classList.contains('csr-native-ribbon-action'));assert(!normalControl.classList.contains('csr-native-ribbon-action'));assert(ribbon.every(r=>!r.el.classList.contains('csr-native-ribbon-action')));
 assert.deepEqual(ribbon.map(x=>x.icon),['users','eye-off','database','palette','settings','arrow-left-right']);assert(ribbon.every(x=>x.el.classList.contains('csr-ribbon-action')));assert.equal(commands.length,6);assert(body.classList.contains('csr-dedicated-workspace'));
 await commands[0].callback();assert.equal(calls[0][1],'Members');await commands[1].callback();assert.equal(calls[2][1],'appearance');await commands[2].callback();assert.equal(calls[4][1],'community-share-register');
 p.journalSettings.dedicatedWorkspace=false;p.applyDedicatedRibbon();assert(!body.classList.contains('csr-dedicated-workspace'));left.collapsed=right.collapsed=false;layout();assert.equal(collapsed,4);assert(!left.collapsed&&!right.collapsed);
 p.journalSettings.dedicatedWorkspace=true;p.applyDedicatedRibbon();assert(body.classList.contains('csr-dedicated-workspace'));assert(left.collapsed&&right.collapsed);assert.equal(collapsed,6);
 p.onunload();assert(!body.classList.contains('csr-dedicated-workspace'));left.collapsed=false;layout();assert.equal(collapsed,6);assert(!left.collapsed);
 p.app.setting={open:async()=>{}};await p.openNativeSettings('appearance','Appearance');assert.match(notices.pop(),/select Appearance manually/);p.app.setting=undefined;await p.openNativeSettings('community-share-register','Community Share Register');assert.match(notices.pop(),/select Community Share Register manually/);
 const css=fs.readFileSync('styles.css','utf8');assert(css.includes('body.csr-dedicated-workspace .workspace-leaf-content[data-type="community-share-register-view"] .view-header :is(.view-header-nav-buttons,.view-header-nav-button) {display:none!important;}'));assert(css.includes('body.csr-dedicated-workspace .workspace-leaf-content[data-type="markdown"]:has(.view-content :is(.csr-member-card,.csr-tranche-card,.csr-journal-card)) .view-header :is(.view-header-title-container,.view-header-title-parent,.view-header-title,.view-header-nav-buttons,.view-header-nav-button) {display:none!important;}'));assert(css.includes('body.csr-dedicated-workspace .workspace-leaf-content[data-type="markdown"]:has(.view-content :is(.csr-member-card,.csr-tranche-card,.csr-journal-card)) .view-header :is(.view-actions,.view-action,.clickable-icon) {display:none!important;}'));assert(css.includes('padding-block-start:calc(max(40px,var(--header-height,40px)) + 8px)'));assert(css.includes('body.csr-dedicated-workspace .sidebar-toggle-button,'));assert(css.includes('[aria-label="Toggle left sidebar" i]'));assert(css.includes('[aria-label="Toggle right sidebar" i]'));assert(css.includes('body.csr-dedicated-workspace .csr-native-ribbon-action'));
 console.log('PASS: six ribbon actions, command alternatives, settings targets and fallback, dedicated sidebar startup, layout enforcement, reversible controls and unload cleanup.');
})().catch(e=>{console.error(e);process.exitCode=1;});
