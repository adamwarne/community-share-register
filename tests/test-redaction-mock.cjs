const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Stub{};const notices=[];class Notice{constructor(msg){notices.push(msg)}}
class El {
 constructor(tag,o={}){this.tag=tag;this.children=[];this.attrs=o.attr||{};this.textContent=o.text||'';this.events={};this.value='';this.hidden=false;this.classes=new Set((o.cls||'').split(' '));this.classList={add:(...v)=>v.forEach(x=>this.classes.add(x)),remove:(...v)=>v.forEach(x=>this.classes.delete(x)),contains:v=>this.classes.has(v)};}
 appendChild(e){this.children.push(e);e.parent=this;return e;}
 createEl(t,o={}){return this.appendChild(new El(t,o));} createDiv(o){return this.createEl('div',o);} createSpan(o){return this.createEl('span',o);}
 setAttr(k,v){this.attrs[k]=v;}setAttribute(k,v){this.setAttr(k,v);}addClass(...c){this.classList.add(...c)}setText(v){this.textContent=v;}empty(){this.children=[];this.textContent='';}focus(){}contains(e){return this.all(x=>x===e).length>0;}
 all(f){return [...(f(this)?[this]:[]),...this.children.flatMap(c=>c.all(f))];}find(f){return this.all(f)[0];}get content(){return this.textContent+' '+this.children.map(x=>x.content).join(' ');}
 addEventListener(k,f){this.events[k]=f;}remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);}
 showModal(){this.open=true;}close(){this.open=false;this.events.close?.({});}
}
const body=new El('body'),events={},window={addEventListener:(k,f)=>events[k]=f,removeEventListener:(k,f)=>{if(events[k]===f)delete events[k];}};
const ctx={require:n=>n==='obsidian'?{Plugin:Stub,PluginSettingTab:Stub,ItemView:Stub,Modal:Stub,Setting:Stub,Notice,Menu:Stub,TFolder:Stub,MarkdownView:Stub,MarkdownRenderChild:Stub}:require(n),module:{exports:{}},console,document:{body,createElement:t=>new El(t)},window};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('main.js','utf8')+'\nthis.test={projectRedactedMember,redactionValue,redactedSearch,renderRedactedRows}',ctx);
(async()=>{
 const {projectRedactedMember,redactionValue,redactedSearch}=ctx.test;
 const data=[{record_type:'shareholder',schema_version:1,name:'John Smith',member_id:'SECRET-ID',address_line_1:'1 Demo Road',postal_code:'AB1 2CD',status:'active',email:'private-secret@example.com',phone:'9995551212',nominee:{name:'SECRET NOMINEE'},holdings:[{quantity:9999999,holding_reference:'SECRET-CERT'}],activity:[{event:'SECRET ACTIVITY'}],member_since:'2011-01-26'},
 {record_type:'shareholder',schema_version:1,name:'Alice Jones',email:'alice@example.com',email_notice_purpose:'AGM notices',holdings:[]},
 {record_type:'shareholder',schema_version:1,name:'Bob Smith',status:'ceased',member_ceased:'2026-01-01',nominee:null}];
 const rows=data.map(projectRedactedMember);
 for(const key of ['quantity','nominal_value','nominee'])assert(rows.every(r=>r[key]==='REDACTED'));
 assert.equal(rows[0].email,'REDACTED');assert.equal(rows[1].email,'alice@example.com');assert.equal(redactionValue('unknown_field','secret'),'REDACTED');
 for(const s of ['9999999','SECRET','private-secret','REDACTED'])assert.equal(redactedSearch(rows,s).length,0);
 assert.equal(redactedSearch(rows,'AB1').length,1);
 const p=new ctx.module.exports();p.schedule=()=>{};p.app={vault:{getMarkdownFiles:()=>[...data.map((_,i)=>({path:'Shareholders/'+i+'.md',i})),{path:'Shareholders/bad.md',i:3},{path:'Transactions/private.md'}]}};
 p.read=async f=>{if(f.i>=data.length||f.i===undefined)throw Error('SECRET ERROR');return data[f.i];};
 p.registerTitle=async()=> 'Example Organisation Share Register';p.openRedactedView();const dialog=body.find(x=>x.tag==='dialog');
 const input=label=>dialog.find(x=>x.tag==='input'&&x.attrs['aria-label']===label);
 const click=label=>dialog.find(x=>x.tag==='button'&&x.textContent===label).onclick();
 input('Temporary PIN (4–12 digits)').value='1234';input('Confirm PIN').value='1235';await click('Enter redacted view');assert.match(dialog.content,/matching PINs/);
 input('Confirm PIN').value='1234';await click('Enter redacted view');assert(p.redactionSession.active);assert(body.classList.contains('csr-redacted-active'));assert.match(dialog.content,/Example Organisation Share Register/);
 assert.equal(dialog.all(x=>x.tag==='a').length,0);assert.equal(dialog.all(x=>x.classes.has('csr-redaction-label')).length,13);
 assert.match(dialog.content,/Some member records could not be read/);assert.match(dialog.content,/AGM notices/);
 for(const s of ['SECRET','9999999','private-secret','9995551212','1234'])assert(!dialog.content.includes(s),s);
 const search=input('Search visible member information');search.value='SECRET';search.oninput();assert.match(dialog.content,/No matching members/);search.value='AB1';search.oninput();assert.match(dialog.content,/1 of 3 members/);
 await assert.rejects(()=>p.locked(()=>{}),/Exit Redacted view/);await assert.rejects(()=>p.exportCSV(),/Exit Redacted view/);
 let prevented=false;events.keydown({key:'Escape',preventDefault(){prevented=true},stopImmediatePropagation(){}});assert(prevented);
 await click('Exit redacted view');input('Enter temporary PIN').value='0000';await click('Unlock');assert.match(dialog.content,/Incorrect PIN/);
 await click('Cancel');assert(p.redactionSession.active);await click('Exit redacted view');input('Enter temporary PIN').value='1234';await click('Unlock');
 assert(!p.redactionSession);assert(!body.classList.contains('csr-redacted-active'));assert(!events.keydown);assert.equal(body.children.length,0);
 p.openRedactedView();await body.find(x=>x.tag==='button'&&x.textContent==='Cancel').onclick();assert(!p.redactionSession);
 assert.deepEqual(notices,[]);
 console.log('PASS: simulated redacted UI, PIN validation/exit, no private values, default deny, safe search, guarded export and writes, generic unreadable warning, cleanup.');
})().catch(e=>{console.error(e);process.exitCode=1});
