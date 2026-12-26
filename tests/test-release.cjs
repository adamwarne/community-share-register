const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),os=require('node:os'),assert=require('node:assert/strict');
class Stub{};const notices=[];class Notice{constructor(s){notices.push(s);}}
let nativeDialog;const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:n==='@electron/remote'?{dialog:{showSaveDialog:(...a)=>nativeDialog(...a)}}:n==='electron'?{}:require(n),module:{exports:{}},console,clearTimeout,setTimeout};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={sameAddress,addressValues,reconciliationState,validateCSVPath,NUMERIC_HEADERS};',ctx);
const P=ctx.module.exports,{sameAddress,reconciliationState,validateCSVPath,NUMERIC_HEADERS}=ctx.test;
(async()=>{
 assert(sameAddress({address_line_1:'1 High Street',postal_code:'LE16 8XX'},{address_line_1:'1 HIGH  STREET',postal_code:'le168xx'}));assert(!sameAddress({postal_code:'LE16'},{postal_code:'LE16'}));assert(!sameAddress({},{}));assert(!sameAddress({address_line_1:'1 Road'},{address_line_1:'2 Road'}));
 assert.equal(reconciliationState({ok:true,rows:[{}],issues:[]}),'ok');assert.equal(reconciliationState({ok:false,rows:[{}],issues:[]}),'error');assert.equal(reconciliationState({ok:false,rows:[],issues:['No valid share tranches recorded.']}),'unconfigured');assert.equal(reconciliationState({ok:false,rows:[],issues:['Corrupt journal','No valid share tranches recorded.']}),'error');
 for(const x of ['Issued','Cancelled','Outstanding','Registered','Journal','Difference','Outstanding capital','Registered capital','Capital difference','Shares','Seq.'])assert(NUMERIC_HEADERS.has(x));assert(!NUMERIC_HEADERS.has('Tranche'));
 const p=new P(),status=[],rendered=[];p.setReconciliationStatus=x=>status.push(x);p.snapshot=async()=>({rec:{ok:true,rows:[{}],issues:[]}});p.app={workspace:{getLeavesOfType:()=>[{view:{render:async snap=>rendered.push(snap)}}]}};await p.refresh();assert.equal(status.pop(),'ok');assert.equal(rendered.length,1);
 let complete;p.snapshot=()=>new Promise(resolve=>complete=resolve);const pending=p.refresh();p.statusEpoch=1;complete({rec:{ok:true,rows:[{}],issues:[]}});await pending;assert.equal(rendered.length,1);assert.equal(status.length,0);
 p.snapshot=async()=>{throw Error('read error')};await assert.rejects(()=>p.refresh(),/read error/);assert.equal(status.pop(),'error');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'csr320-'));try{
 p.journalSettings={lastExportDirectory:dir};p.saveData=async()=>{};const data='Name,Quantity\r\nTest,5\r\n';
 nativeDialog=async opts=>{assert(opts.defaultPath.startsWith(dir+path.sep));assert(opts.defaultPath.endsWith('.csv'));return {canceled:true};};assert.equal(await p.saveCSV('Share Register',data),false);assert.equal(fs.readdirSync(dir).length,0);
 const dest=path.join(dir,'custom.csv');nativeDialog=async()=>({filePath:dest,canceled:false});assert.equal(await p.saveCSV('Share Register',data),true);assert.equal(fs.readFileSync(dest,'utf8'),data);assert.equal(p.journalSettings.lastExportDirectory,dir);assert(notices.pop().includes(dest));
 p.chooseCSVPath=async()=>({path:dest,overwrite:false});await assert.rejects(()=>p.saveCSV('Transactions','different'),/EEXIST/);assert.equal(fs.readFileSync(dest,'utf8'),data);
 p.chooseCSVPath=async()=>({path:dest,overwrite:true});p.redactionSession={active:true};await assert.rejects(()=>p.saveCSV('Transactions','different'),/Exit Redacted view/);assert.equal(fs.readFileSync(dest,'utf8'),data);p.redactionSession=null;
 p.chooseCSVPath=async()=>{p.redactionSession={active:true};return {path:dest,overwrite:true}};await assert.rejects(()=>p.saveCSV('Transactions','different'),/Exit Redacted view/);p.redactionSession=null;
 p.chooseCSVPath=async()=>({path:dest,overwrite:true});assert.equal(await p.saveCSV('Transactions','replacement'),true);assert.equal(fs.readFileSync(dest,'utf8'),'replacement');
 const linked=path.join(dir,'linked.csv');fs.linkSync(dest,linked);
 p.chooseCSVPath=async()=>({path:linked,overwrite:true});await assert.rejects(()=>p.saveCSV('Transactions','unsafe'),/regular, unlinked/);assert.equal(fs.readFileSync(dest,'utf8'),'replacement');fs.unlinkSync(linked);
 if(process.platform!=='win32'){fs.symlinkSync(dest,linked);await assert.rejects(()=>p.saveCSV('Transactions','unsafe'),/regular, unlinked/);assert.equal(fs.readFileSync(dest,'utf8'),'replacement');fs.unlinkSync(linked);}
 assert.throws(()=>validateCSVPath('relative.csv'),/absolute/);assert.throws(()=>validateCSVPath(path.join(dir,'file.md')),/csv/);
 assert.equal(validateCSVPath(path.join(dir,'file')),path.join(dir,'file.csv'));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
 console.log('PASS: address equality, semantic numeric columns, reconciliation states and stale-check rejection, native-dialog simulation, cancellation, real file write, no overwrite in fallback, remembered folder and redaction guard.');
})().catch(e=>{console.error(e);process.exitCode=1});
