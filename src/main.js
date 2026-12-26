/*
MIT License

Copyright (c) 2026 Adam Warne

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Portable Share Register backup codec. Independent of Obsidian.
const Backup=(()=>{
 const B=require('buffer').Buffer,z=require('zlib'),c=require('crypto');
 const MAX=128*1024*1024, LIMIT=20000, MAGIC=B.from('CSRBACK1'), MANIFEST='backup-manifest.json';
 const roots=['Shareholders','Share Tranches','Transactions','Officers'];
 const sha=b=>c.createHash('sha256').update(b).digest('hex');
 const crcTable=Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
 function crc(b){let n=0xffffffff;for(const v of b)n=crcTable[(n^v)&255]^(n>>>8);return (n^0xffffffff)>>>0;}
 const isDocument=p=>typeof p==='string'&&p.startsWith('Organisation/Documents/')&&p.split('/').length>=3;
 function validPath(p){return typeof p==='string'&&p.length<=500&&((roots.includes(p.split('/')[0])&&p.split('/').length>=2&&p.endsWith('.md'))||p==='Organisation/Organisation.md'||isDocument(p))&&p.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\:\x00-\x1f\x7f<>"|?*]/.test(x)&&!/[. ]$/.test(x)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x));}
 function verifyPaths(paths){const seen=new Set();for(const p of paths){const k=p.normalize('NFC').toLowerCase();if(!validPath(p)||seen.has(k))throw Error('Invalid or duplicate backup record path');seen.add(k);}for(const k of seen){const seg=k.split('/');for(let i=1;i<seg.length;i++)if(seen.has(seg.slice(0,i).join('/')))throw Error('Conflicting backup record paths');}}
 function zip(entries){
  if(entries.length>LIMIT||entries.reduce((s,e)=>s+e[1].length,0)>MAX)throw Error('Backup exceeds the 128 MiB / 20,000-file limit.');
  const chunks=[],dir=[];let off=0,clen=0;
  for(const [name,raw] of entries){const n=B.from(name),packed=z.deflateRawSync(raw),sum=crc(raw),h=B.alloc(30),d=B.alloc(46);
   h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(8,8);h.writeUInt16LE(33,12);h.writeUInt32LE(sum,14);h.writeUInt32LE(packed.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(n.length,26);
   d.writeUInt32LE(0x02014b50);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);d.writeUInt16LE(0x800,8);d.writeUInt16LE(8,10);d.writeUInt16LE(33,14);d.writeUInt32LE(sum,16);d.writeUInt32LE(packed.length,20);d.writeUInt32LE(raw.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(off,42);
   chunks.push(h,n,packed);dir.push(d,n);off+=h.length+n.length+packed.length;clen+=d.length+n.length;
  }
  const end=B.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(clen,12);end.writeUInt32LE(off,16);return B.concat([...chunks,...dir,end]);
 }
 function unzip(buf){
  if(buf.length>MAX+8*1024*1024||buf.length<22)throw Error('Invalid or oversized ZIP.');
  const u=(o)=>buf.readUInt16LE(o),v=(o)=>buf.readUInt32LE(o),end=buf.length-22;
  if(v(end)!==0x06054b50||u(end+4)||u(end+6)||u(end+20)||u(end+8)!==u(end+10))throw Error('Unsupported ZIP format.');
  const count=u(end+10),start=v(end+16);if(count<1||count>LIMIT||start+v(end+12)!==end)throw Error('Invalid ZIP directory.');
  const entries=new Map();let p=start,expect=0,total=0;
  for(let i=0;i<count;i++){if(p+46>end||v(p)!==0x02014b50||u(p+8)!==0x800||u(p+10)!==8||u(p+30)||u(p+32)||u(p+34))throw Error('Unsupported ZIP entry.');
   const size=v(p+24),packed=v(p+20),sum=v(p+16),nl=u(p+28),off=v(p+42);if(!nl||p+46+nl>end||off!==expect||off+30>start||v(off)!==0x04034b50||u(off+6)!==0x800||u(off+8)!==8||v(off+14)!==sum||v(off+18)!==packed||v(off+22)!==size||u(off+26)!==nl||u(off+28))throw Error('Invalid ZIP entry.');
   const nameBytes=buf.subarray(p+46,p+46+nl),name=nameBytes.toString('utf8'),data=off+30+nl;
   if(!B.from(name).equals(nameBytes)||!nameBytes.equals(buf.subarray(off+30,data))||data+packed>start||entries.has(name)||(name!==MANIFEST&&!validPath(name))||(total+=size)>MAX)throw Error('Invalid backup entry.');
   const raw=z.inflateRawSync(buf.subarray(data,data+packed),{maxOutputLength:Math.max(1,size)});if(raw.length!==size||crc(raw)!==sum)throw Error('Backup checksum mismatch.');
   entries.set(name,raw);p+=46+nl;expect=data+packed;
  }
  if(p!==end||expect!==start)throw Error('Invalid ZIP boundaries.');return entries;
 }
 const settingsKeys=['maxTransactions','maxBytes','protectManagedFiles','dedicatedWorkspace','archiveReviewYears','requireMembershipEvidence','requireAllocationEvidence','requireDisposalEvidence','idCounters','initialSetupComplete'];
 function settings(s){const out={};for(const k of settingsKeys){const v=s?.[k];if(k==='idCounters'){if(v&&typeof v==='object'&&!Array.isArray(v)){out[k]={};for(const [id,n] of Object.entries(v))if(/^(?:[A-Z-]{1,20}|ISSUE-\d{4})$/.test(id)&&Number.isSafeInteger(n)&&n>=0)out[k][id]=n;}}else if(['maxTransactions','maxBytes','archiveReviewYears'].includes(k)){if(Number.isSafeInteger(v)&&v>0)out[k]=v;}else if(typeof v==='boolean')out[k]=v;}return out;}
 function encode(records,config,summary,version){verifyPaths(records.map(r=>r.path));const files=records.map(r=>[r.path,B.from(r.content,isDocument(r.path)?'base64':'utf8')]);const manifest={format:'community-share-register-backup',version:3,created_at:new Date().toISOString(),plugin_version:version,summary,settings:settings(config),files:files.map(([path,b])=>({path,bytes:b.length,sha256:sha(b)}))};return zip([[MANIFEST,B.from(JSON.stringify(manifest,null,2)+'\n')],...files]);}
 function decode(zipBytes){const entries=unzip(zipBytes),m=entries.get(MANIFEST);if(!m)throw Error('Backup manifest missing.');const manifest=JSON.parse(m.toString('utf8'));if(manifest.format!=='community-share-register-backup'||![1,2,3].includes(manifest.version)||!Array.isArray(manifest.files)||manifest.files.length!==entries.size-1||!Number.isFinite(Date.parse(manifest.created_at)))throw Error('Unsupported backup manifest.');verifyPaths(manifest.files.map(f=>f.path));const records=manifest.files.map(f=>{const b=entries.get(f.path);if(!b||b.length!==f.bytes||sha(b)!==f.sha256)throw Error('Backup record checksum mismatch.');if(manifest.version===1&&(f.path==='Organisation/Organisation.md'||isDocument(f.path)))throw Error('Organisation data requires backup format 2.');if(manifest.version<3&&f.path.startsWith('Officers/'))throw Error('Officer data requires backup format 3.');if(isDocument(f.path))return {path:f.path,content:b.toString('base64')};const content=b.toString('utf8');if(!B.from(content).equals(b))throw Error('Invalid UTF-8 backup record.');return {path:f.path,content};});return {manifest,records,settings:settings(manifest.settings)};}
 const derive=(password,salt)=>new Promise((resolve,reject)=>c.scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024},(e,k)=>e?reject(e):resolve(k)));
 async function encrypt(zipBytes,password){if(typeof password!=='string'||password.length<12)throw Error('Use a password of at least 12 characters.');const salt=c.randomBytes(16),iv=c.randomBytes(12),head=B.concat([MAGIC,salt,iv]),key=await derive(password,salt);try{const cipher=c.createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(head);const data=B.concat([cipher.update(zipBytes),cipher.final()]);return B.concat([head,cipher.getAuthTag(),data]);}finally{key.fill(0);}}
 function encrypted(bytes){return bytes.length>=52&&bytes.subarray(0,8).equals(MAGIC);}
 async function decrypt(bytes,password){if(!encrypted(bytes)||bytes.length>MAX+8*1024*1024)throw Error('Invalid encrypted backup.');const key=await derive(password,bytes.subarray(8,24));try{const cipher=c.createDecipheriv('aes-256-gcm',key,bytes.subarray(24,36));cipher.setAAD(bytes.subarray(0,36));cipher.setAuthTag(bytes.subarray(36,52));return B.concat([cipher.update(bytes.subarray(52)),cipher.final()]);}catch(e){throw Error('Incorrect password or damaged encrypted backup.');}finally{key.fill(0);}}
 return {MAX,encode,decode,encrypt,decrypt,encrypted,settings,verifyPaths,isDocument};
})();

const {Plugin,PluginSettingTab,ItemView,Modal,Setting,Notice,Menu,TFolder,MarkdownView,MarkdownRenderChild,setIcon,parseYaml,stringifyYaml,requestUrl}=require('obsidian');
const J=(()=>{const module={exports:{}};
'use strict';
const {Buffer}=require("buffer");
const LIMIT=2000, BYTES=1048576;
const key=(m,t)=>JSON.stringify([m,t]);
function replay(events,tranche){
 let issued=0,cancelled=0,donated=0,withdrawn=0,converted=0,historicalCancelled=0,historicalIssued=0; const lots=new Map(), ids=new Set();
 if(!events.length||events[0].type!=='CAPITAL')throw Error('Independent opening capital missing — old experimental journals require reset');
 const listFor=m=>{if(!lots.has(m))lots.set(m,[]);return lots.get(m);};
 for(let i=0;i<events.length;i++){
  const e=events[i]; if(e.seq!==i+1||!e.id||ids.has(e.id)||e.tranche_id!==tranche)throw Error('Invalid sequence, ID or tranche');ids.add(e.id);
  if(e.type==='CAPITAL'){if(i!==0||!Number.isSafeInteger(e.quantity)||e.quantity<0||!Number.isSafeInteger(e.cancelled_quantity)||e.cancelled_quantity<0||e.cancelled_quantity>e.quantity)throw Error('Invalid opening capital');issued=historicalIssued=e.quantity;cancelled=historicalCancelled=e.cancelled_quantity;continue;}
  if(e.type==='CAPITAL_CORRECTION'){
   if(!Number.isSafeInteger(e.quantity)||e.quantity<0||!Number.isSafeInteger(e.cancelled_quantity)||e.cancelled_quantity<0||e.cancelled_quantity>e.quantity||e.previous_quantity!==historicalIssued||e.previous_cancelled_quantity!==historicalCancelled||(e.quantity===historicalIssued&&e.cancelled_quantity===historicalCancelled)||typeof e.reference!=='string'||!e.reference.trim()||e.member_id||e.recipient_id||Object.prototype.hasOwnProperty.call(e,'quantity_delta'))throw Error('Invalid historical capital correction '+e.id);
   issued=issued-historicalIssued+e.quantity;cancelled=cancelled-historicalCancelled+e.cancelled_quantity;
   if(!Number.isSafeInteger(issued)||!Number.isSafeInteger(cancelled)||cancelled>issued)throw Error('Invalid outstanding quantity after historical capital correction');
   historicalIssued=e.quantity;historicalCancelled=e.cancelled_quantity;continue;
  }
  if(!['ALLOCATE','ISSUE','WITHDRAWAL','DONATION','CORRECTION','TRANSFER','LOAN_CONVERSION'].includes(e.type)||!e.member_id||!Number.isSafeInteger(e.quantity)||e.quantity<=0)throw Error('Invalid transaction '+e.id);
  if(Object.prototype.hasOwnProperty.call(e,'quantity_delta')&&(e.type!=='CORRECTION'||!Number.isSafeInteger(e.quantity_delta)||Math.abs(e.quantity_delta)!==e.quantity))throw Error('Invalid signed correction '+e.id);
  const list=listFor(e.member_id);
  if(['WITHDRAWAL','DONATION','TRANSFER','LOAN_CONVERSION'].includes(e.type)||(e.type==='CORRECTION'&&(e.quantity_delta??-e.quantity)<0)){
   if(e.type==='TRANSFER'&&(!e.recipient_id||e.recipient_id===e.member_id))throw Error('Invalid transfer recipient');
   let left=e.quantity;const moved=[];for(const l of list){const n=Math.min(left,l.quantity);if(n){moved.push({...l,quantity:n});l.quantity-=n;left-=n;}}if(left)throw Error('Insufficient shares '+e.id);
   if(e.type==='TRANSFER')listFor(e.recipient_id).push(...moved);
   if(e.type==='DONATION'||e.type==='WITHDRAWAL'||e.type==='LOAN_CONVERSION'){cancelled+=e.quantity;if(e.type==='DONATION')donated+=e.quantity;else if(e.type==='WITHDRAWAL')withdrawn+=e.quantity;else {if(!Number.isSafeInteger(e.loan_pence)||e.loan_pence<=0)throw Error('Invalid loan conversion amount');converted+=e.quantity;}}
  }else {list.push({tranche_id:tranche,quantity:e.quantity,acquired:e.acquired||'',...(e.holding_reference?{holding_reference:e.holding_reference}:{})});if(e.type==='ISSUE')issued+=e.quantity;}
  if(!Number.isSafeInteger(issued)||!Number.isSafeInteger(cancelled)||cancelled>issued)throw Error('Invalid outstanding quantity');
  if(!Number.isSafeInteger([...lots.values()].flat().reduce((sum,l)=>sum+l.quantity,0)))throw Error('Invalid total allocation');
 }
 for(const [m,l] of lots)lots.set(m,l.filter(x=>x.quantity));
 return {issued,cancelled,donated,withdrawn,converted,historicalIssued,historicalCancelled,lots};
}
function encode(t,n,events){return `---\nschema_version: 1\nrecord_type: transaction_journal\ntranche_id: ${JSON.stringify(t)}\njournal_sequence: ${n}\n---\n\n# Transaction journal — ${t}\n\n\x60\x60\x60jsonl\n${events.map(e=>JSON.stringify(e)).join('\n')}\n\x60\x60\x60\n`;}
function decode(s){const m=s.match(/(?:^|\n)```jsonl\r?\n([\s\S]*?)\r?\n```(?:\r?\n|$)/);if(!m)throw Error('Missing JSONL block');return m[1].split(/\r?\n/).filter(x=>x.trim()).map(JSON.parse);}
function partition(t,events,limit=LIMIT,bytes=BYTES){const out=[];let part=[];for(const e of events){const next=[...part,e];if(part.length&&(next.length>limit||Buffer.byteLength(encode(t,out.length+1,next))>bytes)){out.push(part);part=[];}part.push(e);if(Buffer.byteLength(encode(t,out.length+1,part))>bytes)throw Error('Transaction too large');}if(part.length)out.push(part);return out;}
module.exports={replay,encode,decode,partition,LIMIT,BYTES,key};

return module.exports;})();
const JOURNALS='Transactions', OFFICERS='Officers';
const TX_LABEL={CAPITAL:'Opening capital',CAPITAL_CORRECTION:'Historical capital correction',ALLOCATE:'Allocation',ISSUE:'Issuance',WITHDRAWAL:'Withdrawal',DONATION:'Donation',CORRECTION:'Allocation correction',TRANSFER:'Transfer',LOAN_CONVERSION:'Conversion to loan'};
const decreases=e=>['WITHDRAWAL','DONATION','TRANSFER','LOAN_CONVERSION'].includes(e.type)||(e.type==='CORRECTION'&&(e.quantity_delta??-e.quantity)<0);
const txQuantity=e=>e.type==='CAPITAL_CORRECTION'?`Issued ${e.previous_quantity} → ${e.quantity}; cancelled ${e.previous_cancelled_quantity} → ${e.cancelled_quantity}`:e.type==='CAPITAL'?`Issued ${e.quantity}; cancelled ${e.cancelled_quantity}`:(decreases(e)?'−':'+')+e.quantity;
const VIEW='community-share-register-view', MEMBERS='Shareholders', TRANCHES='Share Tranches', EXPORTS='Exports';
// Pure register calculation; no Obsidian dependencies.
function reconcile(members,tranches,errors=[]){
 const issues=[...errors], ids=new Set(), rows=new Map(), mids=new Set();
 for(const t of tranches){
  if(!t.id || ids.has(t.id)){issues.push(`Missing or duplicate tranche ID: ${t.id}`);continue;} ids.add(t.id);
  if(!Number.isSafeInteger(t.issued)||t.issued<0||!Number.isSafeInteger(t.cancelled)||t.cancelled<0||t.cancelled>t.issued||!Number.isSafeInteger(t.nominal)||t.nominal<=0||!Number.isSafeInteger(t.price)||t.price<=0){issues.push(`Invalid quantities or prices: ${t.id}`);continue;}
  rows.set(t.id,{...t,outstanding:t.issued-t.cancelled,registered:0});
 }
 for(const m of members){
  if(!m.id||mids.has(m.id))issues.push(`Missing or duplicate member ID: ${m.id}`); mids.add(m.id);
  if(!m.name)issues.push(`Missing member name: ${m.id}`);
  if(!Array.isArray(m.holdings)){issues.push(`Invalid holdings: ${m.id}`);continue;}
  for(const h of m.holdings){
   if(!h||!Number.isSafeInteger(h.quantity)||h.quantity<=0){issues.push(`Invalid holding quantity: ${m.id}`);continue;}
   const r=rows.get(h.tranche_id);if(!r){issues.push(`Unknown or invalid tranche ${h.tranche_id}: ${m.id}`);continue;}
   r.registered+=h.quantity;if(!Number.isSafeInteger(r.registered))issues.push(`Invalid aggregate holding quantity: ${r.id}`);
  }
 }
 for(const r of rows.values())if(capital(r.outstanding,r.nominal)===null||capital(r.registered,r.nominal)===null)issues.push(`Invalid nominal capital: ${r.id}`);
 const result=[...rows.values()].map(r=>({...r,difference:r.outstanding-r.registered}));
 if(!result.length)issues.push('No valid share tranches recorded.');
 return {rows:result,issues,ok:!issues.length&&result.every(r=>r.difference===0)};
}
const text=v=>String(v??'');
const CONTACT_FIELDS=[['address_line_1','Address line 1'],['address_line_2','Address line 2'],['postal_code','Post / ZIP code'],['email','Email'],['phone','Phone']];
function contactDetails(v={}){v=v&&typeof v==='object'?v:{};const [first='',...rest]=text(v.address).split(/\r?\n/);return {address_line_1:text(v.address_line_1??first),address_line_2:text(v.address_line_2??rest.join('\n')),postal_code:text(v.postal_code??v.postcode),email:text(v.email),phone:text(v.phone??v.telephone)};}
const ADDRESS_FIELDS=['address_line_1','address_line_2','postal_code'];
function addressValues(v){const c=contactDetails(v);return Object.fromEntries(ADDRESS_FIELDS.map(k=>[k,c[k].replace(/\r?\n/g,', ')]));}
function sameAddress(a,b){const norm=(v,k)=>text(v).trim().toLowerCase().replace(/\s+/g,k==='postal_code'?'':' ');const x=addressValues(a),y=addressValues(b);return !!x.address_line_1.trim()&&ADDRESS_FIELDS.every(k=>norm(x[k],k)===norm(y[k],k));}
function reconciliationState(r){if(!r)return 'unknown';if(r.ok&&r.rows?.length)return 'ok';if(!r.rows?.length&&r.issues?.length===1&&r.issues[0]==='No valid share tranches recorded.')return 'unconfigured';return 'error';}
function contactFields(v={},extra={}){return CONTACT_FIELDS.map(([key,label])=>field(key,label,text(v?.[key]??'').replace(/\r?\n/g,', '),{...extra,...(key==='email'?{inputMode:'email'}:key==='phone'?{inputMode:'tel'}:{})}));}
function noticeDetails(p={},email=''){
 const purpose=text(p.email_notice_purpose).trim(),accepted=typeof p.email_notices_accepted==='boolean'?p.email_notices_accepted:!!purpose;
 const override=text(p.email_notice_address).trim();
 return {accepted,purpose,override,email:override||text(email).trim()};
}
// Redaction is a positive disclosure policy: unlisted fields are private.
// Projection returns strings only; no record references, holdings or raw data.
const REDACTED='REDACTED';
const CLOSE_REASONS=Object.freeze({resignation:'Resignation',death:'Death',organisation_ended:'Organisation ceased to exist',nominee_replaced:'Replacement of organisational nominee',expulsion:'Expulsion',lost_contact:'Loss of contact',no_longer_wishes:'No longer wishes to be a member'});
const LOAN_REASONS=new Set(['resignation','expulsion','lost_contact','no_longer_wishes']);
const closed=m=>m?.status==='closed';
const active=m=>m?.status==='active';
const pendingMember=m=>m?.status==='pending';
const deathClosure=m=>closed(m)&&m.closureReason==='death';
const statusLabel=m=>({pending:'Pending',active:'Active',closed:'Closed'}[m.status]||m.status||'Not recorded');
const EVIDENCE_POLICIES=Object.freeze([
 ['requireMembershipEvidence','Require membership approval reference','Activation of a pending member.',false],
 ['requireAllocationEvidence','Require allocation and correction reference','Allocations and allocation corrections, not new capital issuance.',false],
 ['requireDisposalEvidence','Require share disposal and transfer reference','Transfers (including nominees), donations, withdrawals, conversion to loan and external loan discharge.',true]
]);
function evidenceRequired(settings,type){if(type==='ACTIVATE')return settings?.requireMembershipEvidence===true;if(['ALLOCATE','CORRECTION'].includes(type))return settings?.requireAllocationEvidence===true;if(['TRANSFER','DONATION','WITHDRAWAL','LOAN_CONVERSION','LOAN_RESOLUTION'].includes(type))return settings?.requireDisposalEvidence!==false;return true;}
function refLabel(settings,type,label){return label+(evidenceRequired(settings,type)?'':' (optional)');}
const today=()=>{const d=new Date();return String(d.getFullYear()).padStart(4,'0')+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
function reviewDate(end,years){if(!Number.isSafeInteger(years)||years<1||years>100)throw Error('Set an archive review period in Share Register settings (1–100 years).');const source=new Date(end+'T00:00:00Z'),year=source.getUTCFullYear()+years,month=source.getUTCMonth(),day=Math.min(source.getUTCDate(),new Date(Date.UTC(year,month+1,0)).getUTCDate());return new Date(Date.UTC(year,month,day)).toISOString().slice(0,10);}
function outstandingLoans(s,m){const settled=new Set((m.loanResolutions||[]).filter(x=>x?.transaction_id&&typeof x?.reference==='string'&&validISODate(x.effective)).map(x=>x.transaction_id));return [...s.journals.values()].filter(g=>g.state).flatMap(g=>g.events||[]).filter(e=>e.type==='LOAN_CONVERSION'&&e.member_id===m.id&&!settled.has(e.id));}
function disposalItems(s){return s.members.filter(closed).map(m=>({member:m,...memberTotals(m,s.tranches),loans:outstandingLoans(s,m)})).filter(x=>x.quantity===null||x.quantity>0||x.loans.length);}
function lifecycleActions(plugin,m,after){return m.status==='pending'?[['Activate membership',()=>plugin.activateMembershipForm(m,after)]]:m.status==='active'?[['Close membership',()=>plugin.closeMembershipForm(m,after)]]:[];}
function membershipItems(s){return s.members.filter(pendingMember).map(m=>({member:m,...memberTotals(m,s.tranches)})).filter(x=>x.quantity===null||x.quantity>0);}
function canSource(m,type){
 if(type==='LOAN_CONVERSION')return closed(m)&&LOAN_REASONS.has(m.closureReason);
 if(['ALLOCATE','ISSUE'].includes(type))return active(m);
 if(type==='CORRECTION')return active(m)||closed(m)||pendingMember(m);
 return active(m)||closed(m);
}

const REDACTION_POLICY=Object.freeze({
 name:'show',address_line_1:'show',address_line_2:'show',postal_code:'show',
 email:'statutory',email_notice_purpose:'statutory',status:'show',member_since:'show',member_ceased:'show',closure_reason:'redact',closure_reference:'redact',closure_recorded_at:'redact',archive_review_date:'redact',loan_resolutions:'redact',
 id:'redact',representative:'redact',phone:'redact',nominee:'redact',nomination:'redact',
 holdings:'redact',quantity:'redact',nominal_value:'redact',tranches:'redact',holding_reference:'redact',
 other_property:'redact',activity:'redact',notes:'redact',totals:'redact',attested:'redact'
});
function redactionValue(key,value,statutory=false){
 const rule=REDACTION_POLICY[key];
 return rule==='show'||(rule==='statutory'&&statutory)?(typeof value==='string'?value:''):REDACTED;
}
function projectRedactedMember(p){
 const c=contactDetails(p),n=noticeDetails(p,c.email),purpose=n.purpose||(n.accepted?'Formal notices and documents':'');
 const statutory=!!(n.accepted&&n.email);
 const allowed=(k,v)=>redactionValue(k,v,statutory);
 const address=['address_line_1','address_line_2','postal_code'].map(k=>allowed(k,c[k])).filter(Boolean).join('\n');
 return Object.freeze({
  name:allowed('name',p.name),address,
  email:allowed('email',n.email),email_notice_purpose:allowed('email_notice_purpose',purpose),
  status:allowed('status',p.status),member_since:allowed('member_since',p.member_since),
  member_ceased:allowed('member_ceased',p.member_ceased),
  quantity:allowed('quantity'),nominal_value:allowed('nominal_value'),nominee:allowed('nominee')
 });
}
function redactedSearch(rows,query){
 const q=text(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
 return rows.filter(r=>{
  const hay=[r.name,r.address,r.email,r.email_notice_purpose,r.status,r.member_since,r.member_ceased].filter(v=>v!==REDACTED).join(' ').toLowerCase();
  return q.every(t=>hay.includes(t));
 }).sort((a,b)=>a.name.localeCompare(b.name));
}
function redactedCell(v){return v===REDACTED?td=>td.createSpan({text:REDACTED,cls:'csr-redaction-label'}):v||'—';}
function renderRedactedRows(root,rows,query){
 const filtered=redactedSearch(rows,query);
 const displayDate=v=>v?dateLabel(v):'—';
 const t=table(root,['Member','Postal address','Email','Email purpose','Status','Member since','Membership ended','Total shares','Nominal value','Nominee'],
 filtered.map(m=>[redactedCell(m.name),td=>td.createDiv({text:m.address||'—',cls:'csr-address'}),redactedCell(m.email),redactedCell(m.email_notice_purpose),redactedCell(statusLabel(m)),displayDate(m.member_since),displayDate(m.member_ceased),redactedCell(m.quantity),redactedCell(m.nominal_value),redactedCell(m.nominee)]));
 t.addClass('csr-redacted-table');
 if(!filtered.length)root.createEl('p',{text:'No matching members.',cls:'csr-muted'});
 return filtered.length;
}

function memberSearch(members,query){const tokens=text(query).toLowerCase().trim().split(/\s+/).filter(Boolean);return members.filter(m=>{const hay=[m.name,m.id,m.representative,m.email,m.address_line_1,m.address_line_2,m.postal_code,m.phone].map(text).join(' ').toLowerCase();return tokens.every(t=>hay.includes(t));});}
function memberOptionLabel(m){return [m.name,m.id.length>16?'…'+m.id.slice(-8):m.id].filter(Boolean).join(' — ');}
function uniquePickerMembers(members){
 const counts=new Map();for(const m of members)counts.set(m.id,(counts.get(m.id)||0)+1);
 return members.filter(m=>m.id&&counts.get(m.id)===1).sort((a,b)=>text(a.name).localeCompare(text(b.name))||a.id.localeCompare(b.id));
}
// A single searchable control: the input is both trigger and search. No second modal.
function searchableMemberControl(container,members,initial,onChange,opts={}){
 const root=container.createDiv({cls:'csr-member-picker csr-grid-picker'}),anchor=root.createDiv({cls:'csr-picker-anchor'});
 const id='csr-picker-'+crypto.randomUUID(),label=opts.label||'Member';
 const input=anchor.createEl('input',{attr:{type:'text',role:'combobox','aria-label':label,'aria-autocomplete':'list','aria-expanded':'false','aria-controls':id,autocomplete:'off',placeholder:opts.emptyLabel||'Select member…'}});
 const toggle=anchor.createEl('button',{text:'⌄',cls:'csr-picker-toggle',attr:{type:'button','aria-label':'Show '+label.toLowerCase()+' choices',tabindex:'-1'}});
 const panel=root.createDiv({cls:'csr-picker-panel',attr:{id,role:'grid','aria-label':label+' results'}}),scroll=panel.createDiv({cls:'csr-picker-scroll'});
 const grid=scroll.createEl('table',{cls:'csr-picker-grid',attr:{role:'presentation'}}),head=grid.createEl('thead').createEl('tr',{attr:{role:'row'}});
 for(const title of ['Member','Member ID','Postcode'])head.createEl('th',{text:title,attr:{role:'columnheader'}});
 const body=grid.createEl('tbody'),status=panel.createDiv({cls:'csr-picker-status',attr:{'aria-live':'polite'}});
 let selected=initial||'',choices=uniquePickerMembers(members),opened=false,active=-1,displayed=[],rowEls=[],pointerInside=false;
 const doc=root.ownerDocument,win=doc?.defaultView;
 const floating=typeof panel.showPopover==='function'&&typeof panel.hidePopover==='function';
 if(floating)panel.setAttr('popover','manual');
 panel.hidden=true;
 const selectedLabel=()=>{const m=choices.find(x=>x.id===selected);return m?(m.action?m.name:memberOptionLabel(m)):selected?'Unresolved member — '+selected:'';};
 const restore=()=>{input.value=selectedLabel();};
 const place=()=>{if(!floating||!opened)return;const r=anchor.getBoundingClientRect(),gap=6,below=(win||window).innerHeight-r.bottom-gap,above=r.top-gap,up=below<285&&above>below;const width=Math.min(Math.max(r.width,450),(win||window).innerWidth-24);panel.style.width=width+'px';panel.style.left=Math.max(12,Math.min(r.left,(win||window).innerWidth-width-12))+'px';panel.style.top=up?'auto':r.bottom+gap+'px';panel.style.bottom=up?(win||window).innerHeight-r.top+gap+'px':'auto';scroll.style.maxHeight=Math.max(48,Math.min(250,(up?above:below)-28))+'px';};
 const highlight=(n,ensure=false)=>{active=n;for(let i=0;i<rowEls.length;i++){rowEls[i].setAttr('aria-selected',String(i===active));rowEls[i].classList?.toggle('is-highlighted',i===active);}if(active>=0){input.setAttr('aria-activedescendant',id+'-row-'+active);if(ensure)rowEls[active]?.scrollIntoView?.({block:'nearest'});}else input.removeAttribute?.('aria-activedescendant');};
 const outside=e=>{if(!root.contains(e.target))close();};
 const release=()=>{if(pointerInside){pointerInside=false;if(opened)input.focus?.();}};
 const close=()=>{if(!opened)return;opened=false;pointerInside=false;doc?.removeEventListener('pointerdown',outside,true);doc?.removeEventListener('pointerup',release,true);win?.removeEventListener('resize',place);doc?.removeEventListener('scroll',place,true);if(floating)panel.hidePopover();panel.hidden=true;input.setAttr('aria-expanded','false');input.removeAttribute?.('aria-activedescendant');restore();};
 const choose=m=>{selected=m.id;close();restore();onChange(selected);};
 const draw=()=>{
  const q=input.value.trim(),matches=memberSearch(choices.filter(m=>!m.action),q),actions=choices.filter(m=>m.action&&(!q||memberSearch([m],q).length));displayed=[...(opts.allowEmpty&&!q?[{id:'',name:opts.emptyLabel||'All members',action:true}]:[]),...actions,...matches];body.empty();rowEls=[];
  for(let i=0;i<displayed.length;i++){const m=displayed[i],row=body.createEl('tr',{cls:'csr-picker-row',attr:{id:id+'-row-'+i,role:'row','aria-selected':'false'}});row.createEl('td',{text:m.name||m.id,attr:{role:'gridcell'}});const c=row.createEl('td',{text:m.action?'':m.id.length>16?'…'+m.id.slice(-8):m.id,attr:{role:'gridcell'}});if(!m.action)c.setAttr('title',m.id);row.createEl('td',{text:m.action?'':m.postal_code||'—',attr:{role:'gridcell'}});row.addEventListener('mousedown',e=>e.preventDefault());row.addEventListener('click',()=>choose(m));rowEls.push(row);}
  status.setText(matches.length?matches.length+' of '+choices.filter(m=>!m.action).length+' members':'No matching members');scroll.scrollTop=0;highlight(-1);place();
 };
 const open=()=>{if(opened)return;opened=true;doc?.addEventListener('pointerdown',outside,true);doc?.addEventListener('pointerup',release,true);win?.addEventListener('resize',place);doc?.addEventListener('scroll',place,true);input.value='';panel.hidden=false;if(floating)panel.showPopover();input.setAttr('aria-expanded','true');draw();};
 input.addEventListener('focus',open);input.addEventListener('click',open);input.addEventListener('input',()=>{if(!opened){const value=input.value;open();input.value=value;}draw();});
 panel.addEventListener('pointerdown',()=>{pointerInside=true;});input.addEventListener('blur',()=>{if(!pointerInside)close();});toggle.addEventListener('mousedown',e=>e.preventDefault());toggle.addEventListener('click',()=>{if(opened)close();else{input.focus?.();open();}});
 input.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();close();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!opened)open();if(displayed.length)highlight(active<0?(e.key==='ArrowDown'?0:displayed.length-1):Math.max(0,Math.min(displayed.length-1,active+(e.key==='ArrowDown'?1:-1))),true);}else if(e.key==='Enter'&&opened){e.preventDefault();e.stopPropagation();if(active>=0)choose(displayed[active]);else if(displayed.length===1)choose(displayed[0]);}});
 restore();
 return {updateMembers(next){choices=uniquePickerMembers(next);if(selected&&!choices.some(m=>m.id===selected)){selected='';onChange('');}if(opened)draw();else restore();},close};
}
function possibleDuplicate(members,n){const normal=v=>text(v).trim().toLowerCase().replace(/\s+/g,' ');return members.some(x=>normal(x.name)===normal(n.name)||(n.email&&normal(x.email)===normal(n.email)));}
function nominationRecord(v){if(!v)return null;if(typeof v==='object'&&v.member_id)return {member_id:text(v.member_id),relationship:text(v.relationship)};const name=text(typeof v==='object'?v.name:v);return name?{name,relationship:text(v.relationship),...contactDetails(v)}:null;}
function resolveNominations(members){const byId=new Map();for(const m of members){if(!byId.has(m.id))byId.set(m.id,[]);byId.get(m.id).push(m);}for(const m of members){const n=m.nomination,matched=n?.member_id?byId.get(n.member_id):null;const linked=matched?.length===1&&matched[0].id!==m.id?matched[0]:null;m.nomineeDetails=n?.member_id?{name:linked?.name||'Unresolved member — '+n.member_id,relationship:n.relationship,...contactDetails(linked),member_id:n.member_id}:n||{name:'',relationship:'',...contactDetails()};m.nominee=m.nomineeDetails.name;m.nomineeResolved=!!n&&(!n.member_id||!!linked);}}
function defaultWelcome(s){return /^This is your new \*vault\*\.\n\nMake a note of something, (?:\[\[create a link\]\]|create a link), or try (?:\[the Importer\]\((?:https:\/\/help\.obsidian\.md\/(?:Plugins\/Importer|import|importer)|obsidian:\/\/show-plugin\?id=obsidian-importer)\)|the Importer)!\n\nWhen (?:you['’]re|you are) ready, delete this note and make the vault your own\.$/.test(s.replace(/\r\n/g,'\n').trimEnd());}
const money=p=>Number.isSafeInteger(p)?new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(p/100):'—';
// Totals use integer pence; unknown/invalid values never become zero.
function safeSum(values){let total=0;for(const v of values){if(!Number.isSafeInteger(v)||v<0||!Number.isSafeInteger(total+v))return null;total+=v;}return total;}
function capital(q,p){return Number.isSafeInteger(q)&&q>=0&&Number.isSafeInteger(p)&&p>0&&Number.isSafeInteger(q*p)?q*p:null;}
function filterRegisterMembers(members,scope,query){return members.filter(m=>(scope==='all'||(scope==='closed'?closed(m):scope==='pending'?pendingMember(m):active(m)))&&[m.id,m.name,m.representative,...Object.values(contactDetails(m)),...Object.values(m.nomineeDetails||{})].join(' ').toLowerCase().includes(text(query).toLowerCase()));}
function memberGridTotals(totals,unreadable){return unreadable?['—','—']:[countLabel(safeSum(totals.map(x=>x.quantity))),money(safeSum(totals.map(x=>x.pence)))];}
function memberTotals(m,tranches){if(!Array.isArray(m.holdings))return {quantity:null,pence:null};return {quantity:safeSum(m.holdings.map(h=>Number.isSafeInteger(h?.quantity)&&h.quantity>0?h.quantity:null)),pence:safeSum(m.holdings.map(h=>{const matches=tranches.filter(t=>t.id===h?.tranche_id);return matches.length===1&&h?.quantity>0?capital(h.quantity,matches[0].nominal):null;}))};}
function trancheTotals(t){const q=Number.isSafeInteger(t.issued)&&Number.isSafeInteger(t.cancelled)&&t.issued>=t.cancelled&&t.cancelled>=0?t.issued-t.cancelled:null;return {quantity:q,pence:capital(q,t.nominal)};}
const countLabel=n=>Number.isSafeInteger(n)?n.toLocaleString('en-GB'):'—';
function holdingGroups(holdings){const groups=new Map();for(const h of holdings){const id=h?.tranche_id;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(h);}return [...groups].map(([id,lots])=>({id,lots,quantity:safeSum(lots.map(h=>Number.isSafeInteger(h?.quantity)&&h.quantity>0?h.quantity:null))}));}
const md=v=>text(v).replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
const csv=v=>'"'+text(v).replace(/^[\s]*[=+@\-]/,"'$&").replace(/"/g,'""')+'"';
const block='```csr-member\n```';
const dateLabel=v=>{if(!v)return 'Not recorded';const d=new Date(v);return Number.isNaN(d.getTime())?text(v):dateToUK(d.toISOString().slice(0,10));};
const timestampLabel=v=>{if(!v)return '';const d=new Date(v);return Number.isNaN(d.getTime())?text(v):dateLabel(v)+' '+d.toISOString().slice(11,19)+' UTC';};
class MemberCard extends MarkdownRenderChild{
 constructor(el,plugin,file){super(el);this.plugin=plugin;this.file=file;this.generation=0;}
 onload(){this.draw();const update=f=>{if(f===this.file||f?.path?.startsWith(MEMBERS+'/')||f?.path?.startsWith(TRANCHES+'/')||f?.path?.startsWith(JOURNALS+'/'))this.schedule();};for(const event of ['modify','create','delete'])this.registerEvent(this.plugin.app.vault.on(event,update));this.registerEvent(this.plugin.app.vault.on('rename',(f,old)=>{if(f===this.file||f?.path?.startsWith(MEMBERS+'/')||f?.path?.startsWith(TRANCHES+'/')||old?.startsWith(MEMBERS+'/')||old?.startsWith(TRANCHES+'/')||old?.startsWith(JOURNALS+'/'))this.schedule();}));}
 schedule(){clearTimeout(this.timer);this.timer=setTimeout(()=>this.draw(),150);}
 async draw(){const n=++this.generation;try{await this.plugin.renderMember(this.containerEl,this.file,()=>n===this.generation,()=>this.draw());}catch(e){if(n===this.generation)this.containerEl.setText(text(e.message||e));}}
 onunload(){clearTimeout(this.timer);this.generation++;}
}
// Shared, bounded transaction presentation. The journal itself is never modified here.
function filterTransactions(rows,filters){const q=filters.query.trim().toLowerCase();return rows.filter(r=>{const e=r.event;return (!filters.transactionId||e.id===filters.transactionId)&&(!filters.member||(e.member_id===filters.member||e.recipient_id===filters.member))&&(!filters.type||e.type===filters.type)&&(!filters.tranche||e.tranche_id===filters.tranche)&&(!filters.from||e.effective>=filters.from)&&(!filters.to||e.effective<=filters.to)&&(!q||[r.name,e.member_id,e.recipient_id,e.id,e.tranche_id,e.reference,e.holding_reference,e.seq].join(' ').toLowerCase().includes(q));}).sort((a,b)=>text(b.event.recorded_at).localeCompare(text(a.event.recorded_at))||b.event.seq-a.event.seq);}
function transactionRows(s,trancheId,partPath){const names=new Map(s.members.map(m=>[m.id,m]));const rows=[];for(const [id,g] of s.journals){if(trancheId&&id!==trancheId||!g.state)continue;for(const p of g.parts){if(partPath&&p.f.path!==partPath)continue;for(const e of p.events)rows.push({event:e,name:['CAPITAL','CAPITAL_CORRECTION'].includes(e.type)?'Society':e.type==='TRANSFER'?`${names.get(e.member_id)?.name||e.member_id} → ${names.get(e.recipient_id)?.name||e.recipient_id}`:names.get(e.member_id)?.name||e.member_id,member:names.get(e.member_id),recipient:names.get(e.recipient_id),tranche:s.tranches.find(t=>t.id===id),file:p.f});}}return rows;}
function transactionCSV(rows){const headers=['Sequence','Transaction ID','Tranche','Type','Member ID','Member','Quantity','Effective','Recorded at','Holding reference','Reference','Recipient ID','Historical cancelled quantity','Loan amount (GBP)','Previous historical issued','Corrected historical issued','Previous historical cancelled'];const data=[headers,...rows.map(r=>{const e=r.event;return [e.seq,e.id,e.tranche_id,e.type,e.member_id,r.name,e.type==='CAPITAL_CORRECTION'?e.quantity-e.previous_quantity:decreases(e)?-e.quantity:e.quantity,e.effective,e.recorded_at,e.holding_reference,e.reference,e.recipient_id,e.cancelled_quantity,e.type==='LOAN_CONVERSION'?(e.loan_pence/100).toFixed(2):'',e.previous_quantity,e.type==='CAPITAL_CORRECTION'?e.quantity:'',e.previous_cancelled_quantity];})].map(row=>row.map(v=>typeof v==='number'?String(v):csv(v)).join(',')).join('\r\n')+'\r\n';return data;}
// Managed documents expose their own navigation and a journal-derived activity timeline.
function navigationLink(el,label,action,title){
 const a=el.createEl('a',{text:label,attr:{href:'#',...(title?{title}: {})}});
 a.onclick=async e=>{e.preventDefault();try{await action();}catch(err){new Notice(text(err.message||err));}};return a;
}
function breadcrumbs(el,plugin,section,current){
 const nav=el.createEl('nav',{cls:'csr-breadcrumbs',attr:{'aria-label':'Share Register navigation'}});
 navigationLink(nav,'Share Register',()=>plugin.openRegisterPage('Members',undefined,undefined,undefined,{resetSearch:true}));
 nav.createSpan({text:'›',cls:'csr-crumb-separator',attr:{'aria-hidden':'true'}});
 navigationLink(nav,section,()=>plugin.openRegisterPage(section));
 nav.createSpan({text:'›',cls:'csr-crumb-separator',attr:{'aria-hidden':'true'}});
 nav.createSpan({text:current,cls:'csr-crumb-current',attr:{'aria-current':'page'}});
}
function memberActivity(s,m){
 const rows=transactionRows(s).filter(r=>r.event.member_id===m.id||r.event.recipient_id===m.id);
 const ids=new Set(rows.map(r=>r.event.id));
 const activity=(m.activity||[]).filter(a=>{const label=text(a?.event);if(label.startsWith('Holdings rebuilt from journal:'))return false;const match=label.match(/\((TXN-[^()]+)\)$/);return !(match&&ids.has(match[1]));}).map(a=>({at:a?.at,label:text(a?.event)}));
 for(const r of rows)activity.push({at:r.event.recorded_at||r.event.effective,event:r.event,source:r.member,recipient:r.recipient});
 return activity.sort((a,b)=>text(b.at).localeCompare(text(a.at))||(b.event?.seq||0)-(a.event?.seq||0));
}
function activityDescription(item,memberId){
 if(!item.event)return {prefix:text(item.label).replace(/(effective )(\d{4}-\d{2}-\d{2})/g,(_,prefix,d)=>prefix+dateLabel(d))};
 const e=item.event,quantity=countLabel(e.quantity)+' '+(e.quantity===1?'share':'shares');
 if(e.type==='TRANSFER'){
  const incoming=e.recipient_id===memberId;
  return {prefix:(incoming?'Received ':'Transferred ')+quantity+(incoming?' from ':' to '),counterparty:incoming?item.source:item.recipient,counterpartyId:incoming?e.member_id:e.recipient_id,suffix:' — '+e.tranche_id};
 }
 const label={ALLOCATE:'Allocated '+quantity,ISSUE:'Issued '+quantity,DONATION:'Donated '+quantity+' to the Society',WITHDRAWAL:'Withdrew '+quantity,LOAN_CONVERSION:'Converted '+quantity+' to a repayable loan ('+money(e.loan_pence)+')',CORRECTION:'Allocation corrected by '+txQuantity(e)+' '+(e.quantity===1?'share':'shares')}[e.type]||((TX_LABEL[e.type]||e.type)+': '+quantity);
 return {prefix:label+' — '+e.tranche_id};
}
function renderMemberActivity(el,plugin,s,m){
 const entries=memberActivity(s,m);
 if(!entries.length){el.createEl('p',{text:'No activity recorded.',cls:'csr-muted csr-empty-section'});return;}
 for(const item of entries){
  const row=el.createDiv({cls:'csr-activity-row'});
  row.createSpan({text:dateLabel(item.at),cls:'csr-muted csr-activity-date'});
  const content=row.createDiv({cls:'csr-activity-content'}),d=activityDescription(item,m.id);
  content.createSpan({text:d.prefix});
  if(d.counterpartyId){
   if(d.counterparty?.file)navigationLink(content,d.counterparty.name||d.counterpartyId,()=>plugin.openMember(d.counterparty.file),'Open shareholder '+d.counterpartyId);
   else content.createSpan({text:d.counterpartyId});
   content.createSpan({text:d.suffix});
  }
  if(item.event){const e=item.event;content.createSpan({text:' · ',cls:'csr-muted'});const a=navigationLink(content,'Transaction',()=>plugin.openRegisterPage('Transactions',e.tranche_id,m.id,e.id),e.id);a.addClass('csr-activity-txn');a.setAttr('aria-label','View transaction '+e.id);}
 }
}
function journalViewer(root,plugin,rows,opts={}){
 const state=opts.state||{query:'',type:'',tranche:'',from:'',to:'',size:50,page:0,expanded:''};
 const controls=root.createDiv({cls:'csr-tools csr-journal-controls'});
 const search=controls.createEl('input',{attr:{type:'search',placeholder:'Search transactions…','aria-label':'Search transactions'}});search.value=state.query;
 function select(label,values,value,fn){const el=controls.createEl('select',{attr:{'aria-label':label}});for(const [v,l] of values)el.createEl('option',{text:l,attr:{value:v}});el.value=String(value);el.onchange=()=>{fn(el.value);state.page=0;draw();};return el;}
 select('Transaction type',[['','All types'],...Object.entries(TX_LABEL)],state.type,v=>state.type=v);
 if(opts.all){const candidates=[...new Map(rows.flatMap(r=>[[r.event.member_id,r.member||{id:r.event.member_id,name:r.event.member_id}],[r.event.recipient_id,r.recipient||{id:r.event.recipient_id,name:r.event.recipient_id}]]).filter(([id])=>id)).values()];searchableMemberControl(controls,candidates,state.member||'',v=>{state.member=v;state.page=0;draw();},{label:'Filter by member',allowEmpty:true,emptyLabel:'All members'});}
 if(opts.all)select('Tranche',[['','All tranches'],...[...new Set(rows.map(r=>r.event.tranche_id))].sort().map(t=>[t,t])],state.tranche,v=>state.tranche=v);
 for(const [key,label] of [['from','From'],['to','To']]){const wrap=controls.createDiv({cls:'csr-date-filter'});wrap.createSpan({text:label});const control=ukDateControl(wrap,state[key],label+' effective date',v=>{const invalid=!!v&&!validISODate(v);control.input.setAttr('aria-invalid',String(invalid));if(invalid)return;state[key]=v;state.page=0;draw();});}
 select('Rows per page',[[25,'25 / page'],[50,'50 / page'],[100,'100 / page']],state.size,v=>state.size=Number(v));
 const results=root.createDiv();search.oninput=()=>{state.query=search.value;state.transactionId='';state.page=0;draw();};
 function link(td,label,file){if(!file){td.setText(text(label));return;}const a=td.createEl('a',{text:label,attr:{href:'#'}});a.onclick=e=>{e.preventDefault();plugin.openMember(file).catch(err=>new Notice(text(err.message||err)));};}
 function draw(){results.empty();const filtered=filterTransactions(rows,state), pages=Math.max(1,Math.ceil(filtered.length/state.size));state.page=Math.max(0,Math.min(state.page,pages-1));const start=state.page*state.size;const items=filtered.slice(start,start+state.size);const bar=results.createDiv({cls:'csr-tools csr-journal-page'});bar.createSpan({text:`${filtered.length?start+1:0}–${start+items.length} of ${filtered.length} matching / ${rows.length} total`,cls:'csr-muted'});button(bar,'Previous',()=>{state.page--;draw();}).disabled=state.page===0;bar.createSpan({text:`Page ${state.page+1} of ${pages}`});button(bar,'Next',()=>{state.page++;draw();}).disabled=state.page>=pages-1;
 const grid=table(results,opts.all?['Effective date','Type','Member','Tranche','Shares','']:['Seq.','Effective','Recorded','Type','Member','Tranche','Shares',''],[]);grid.addClass('csr-journal-table');const body=grid.querySelector('tbody');
 for(const r of items){const e=r.event,tr=body.createEl('tr');const cell=v=>tr.createEl('td',{text:text(v)});if(!opts.all)cell(e.seq).addClass('csr-number');cell(dateLabel(e.effective));if(!opts.all)cell(dateLabel(e.recorded_at));cell(TX_LABEL[e.type]||e.type);link(tr.createEl('td'),r.name,r.member?.file);link(tr.createEl('td'),e.tranche_id,r.tranche?.file);const qty=cell(txQuantity(e));qty.addClass('csr-journal-qty','csr-number');const b=button(tr.createEl('td'),state.expanded===e.id?'⌃':'⌄',()=>{state.expanded=state.expanded===e.id?'':e.id;draw();});b.setAttr('aria-expanded',String(state.expanded===e.id));b.setAttr('aria-label',state.expanded===e.id?'Collapse transaction details':'Expand transaction details');if(state.expanded===e.id){const detail=body.createEl('tr',{cls:'csr-journal-detail'}).createEl('td',{attr:{colspan:opts.all?'6':'8'}});for(const [label,value] of [['Sequence',e.seq],['Transaction ID',e.id],['Member ID',e.member_id],['Recipient ID',e.recipient_id],['Historical cancelled quantity',e.cancelled_quantity],...(e.type==='CAPITAL_CORRECTION'?[['Previous historical issued',e.previous_quantity],['Corrected historical issued',e.quantity],['Previous historical cancelled',e.previous_cancelled_quantity]]:[]),['Recorded at',timestampLabel(e.recorded_at)],['Acquired',e.acquired?dateLabel(e.acquired):''],['Holding reference',e.holding_reference],['Reference',e.reference],...(e.type==='LOAN_CONVERSION'?[['Loan amount',money(e.loan_pence)]]:[])]){const line=detail.createDiv({cls:'csr-meta-row'});line.createSpan({text:label,cls:'csr-muted'});line.createSpan({text:text(value)||'—'});}const line=detail.createDiv();link(line,r.file.basename,r.file);}}
 if(!items.length)results.createEl('p',{text:'No matching transactions.',cls:'csr-muted'});
 if(opts.all)results.appendChild(bar);
 const exportCSV=()=>plugin.saveCSV('Transactions',transactionCSV(filterTransactions(rows,state)));if(opts.all)opts.exportAction=exportCSV;else button(bar,'Export matching CSV',exportCSV);
 }draw();
}
// Instrument summary: bounded views, no changes to authoritative records.
function trancheHoldings(s,id){return s.members.map(m=>({member:m,quantity:Array.isArray(m.holdings)?m.holdings.filter(h=>h?.tranche_id===id&&Number.isSafeInteger(h.quantity)&&h.quantity>0).reduce((n,h)=>n+h.quantity,0):0})).filter(r=>r.quantity>0).sort((a,b)=>b.quantity-a.quantity||a.member.name.localeCompare(b.member.name));}
function renderTranche(el,plugin,s,t,state,after){
 if(!t)throw Error('Tranche missing');
 const g=s.journals.get(t.id),r=s.rec.rows.find(x=>x.id===t.id),holdings=trancheHoldings(s,t.id);
 const link=(file,label)=>td=>{if(!file){td.setText(text(label));return;}const a=td.createEl('a',{text:label,attr:{href:'#'}});a.onclick=e=>{e.preventDefault();plugin.openMember(file).catch(err=>new Notice(text(err.message||err)));};};
 const section=(title,action,fn)=>{const h=el.createDiv({cls:'csr-section-heading'});h.createEl('h2',{text:title});if(action)return sectionAction(h,action,fn);return h;};
 breadcrumbs(el,plugin,'Share tranches',t.id);el.createEl('h1',{text:t.name||t.id});
 const meta=el.createDiv({cls:'csr-member-meta'});const properties=meta.createDiv({cls:'csr-section-heading csr-membership-heading'});properties.createEl('h4',{text:'Properties'});sectionAction(properties,'Edit tranche',()=>plugin.trancheForm(t));
 for(const [label,value] of [['Tranche ID',t.id],['Issue date',dateLabel(t.date)],['Nominal value per share',money(t.nominal)],['Issue price per share',money(t.price)]]){const row=meta.createDiv({cls:'csr-meta-row'});row.createSpan({text:label,cls:'csr-muted'});row.createSpan({text:value});}
 section('Share capital',g?.state&&!s.rec.issues.length?'Correct historical capital':null,()=>plugin.capitalCorrectionForm(s,t,after));
 const stats=el.createDiv({cls:'csr-tranche-stats'});
 for(const [label,value] of [['Issued',r?.issued??'—'],['Cancelled',r?.cancelled??'—'],['Outstanding',r?.outstanding??'—'],['Registered',r?.registered??'—'],['Nominal capital',r?money(r.outstanding*t.nominal):'—'],['Shareholders',holdings.length]]){const item=stats.createDiv({cls:'csr-tranche-stat'});item.createDiv({text:label,cls:'csr-muted csr-tranche-stat-label'});item.createDiv({text:text(value),cls:'csr-tranche-stat-value'});}
 if(g?.state){const breakdown=el.createDiv({cls:'csr-tools'});breakdown.createSpan({text:`Cancelled shares: ${g.state.historicalCancelled} historical · ${g.state.donated} donated · ${g.state.withdrawn} withdrawn · ${g.state.converted||0} converted to loan`,cls:'csr-muted'});}
 // A tranche balance is local; unresolved allocations in other tranches must not make this one red.
 // Integrity exceptions remain a conservative register-wide guard.
 const integrity=!!s.rec.issues.length;
 const matched=!integrity&&!!r&&!!g?.state&&r.difference===0&&r.journal===r.registered&&g.state.issued===r.issued&&g.state.cancelled===r.cancelled;
 const status=el.createDiv({cls:'csr-tranche-status'});
 status.createSpan({text:matched?'Reconciled — three-way':integrity?'Register integrity exceptions; see Reconciliation':'Tranche has reconciliation differences',cls:matched?'csr-ok':'csr-error'});
 if(!matched)button(status,'Reconciliation',()=>plugin.openRegisterPage('Reconciliation'));
 section('Registered holdings');
 const holderView=el.createDiv();const drawHolders=()=>{holderView.empty();const size=10,pages=Math.max(1,Math.ceil(holdings.length/size));state.holderPage=Math.max(0,Math.min(state.holderPage||0,pages-1));const start=state.holderPage*size,items=holdings.slice(start,start+size);if(!items.length){holderView.createEl('p',{text:'No holdings recorded.',cls:'csr-muted'});return;}const rows=items.map(h=>[link(h.member.file,h.member.name||h.member.id),h.quantity,money(h.quantity*t.nominal)]);rows.push(['Total registered',r?.registered??'—',r?money(r.registered*t.nominal):'—']);table(holderView,['Shareholder','Shares','Nominal value'],rows).addClass('csr-tranche-numeric');if(pages>1){const bar=holderView.createDiv({cls:'csr-tools csr-journal-page'});bar.createSpan({text:`${start+1}–${start+items.length} of ${holdings.length} shareholders`});button(bar,'Previous',()=>{state.holderPage--;drawHolders();}).disabled=state.holderPage===0;button(bar,'Next',()=>{state.holderPage++;drawHolders();}).disabled=state.holderPage===pages-1;}};drawHolders();
 section('Recent transactions','View journal',()=>plugin.openRegisterPage('Transactions',t.id));
 if(!g?.state||s.rec.issues.some(x=>x.startsWith(JOURNALS+'/'))){el.createEl('p',{text:'Journal invalid or incomplete. See Reconciliation.',cls:'csr-error'});return;}
 const rows=filterTransactions(transactionRows(s,t.id),{query:'',type:'',tranche:'',from:'',to:''});
 if(!rows.length){el.createEl('p',{text:'No transactions recorded.',cls:'csr-muted'});return;}
 el.createDiv({text:`Showing ${Math.min(5,rows.length)} of ${rows.length} transactions · most recently recorded first`,cls:'csr-muted'});
 table(el,['Effective date','Shareholder','Type','Shares'],rows.slice(0,5).map(({event:e,member,name})=>[dateLabel(e.effective),link(member?.file,name),TX_LABEL[e.type]||e.type,txQuantity(e)])).addClass('csr-tranche-recent');
}
class JournalCard extends MarkdownRenderChild{
 constructor(el,plugin,file,kind){super(el);this.plugin=plugin;this.file=file;this.kind=kind;this.generation=0;this.state={query:'',type:'',tranche:'',from:'',to:'',size:50,page:0,expanded:''};}
 onload(){this.draw();const change=f=>{if([MEMBERS,TRANCHES,JOURNALS,OFFICERS].some(d=>f?.path?.startsWith(d+'/'))){clearTimeout(this.timer);this.timer=setTimeout(()=>this.draw(),200);}};for(const e of ['modify','create','delete','rename'])this.registerEvent(this.plugin.app.vault.on(e,change));}
 async draw(){const n=++this.generation;try{const p=await this.plugin.read(this.file),s=await this.plugin.snapshot();if(n!==this.generation)return;const el=this.containerEl;el.empty();const t=s.tranches.find(t=>t.id===p.tranche_id),g=s.journals.get(p.tranche_id);if(this.kind==='tranche'){renderTranche(el,this.plugin,s,t,this.state,()=>this.draw());return;}breadcrumbs(el,this.plugin,'Transactions',p.tranche_id+(this.kind==='part'?' journal '+String(p.journal_sequence).padStart(3,'0'):' journal'));el.createEl('h1',{text:this.kind==='part'?'Transaction journal':(t?.name||p.tranche_id)});el.createEl('p',{text:p.tranche_id+(this.kind==='part'?' · Journal '+String(p.journal_sequence).padStart(3,'0'):' · All journal segments'),cls:'csr-muted'});if(!g?.state||s.rec.issues.some(x=>x.startsWith(JOURNALS+'/'))){el.createEl('p',{text:'Journal invalid or incomplete. See Reconciliation before relying on this history.',cls:'csr-error'});return;}const rows=transactionRows(s,p.tranche_id,this.kind==='part'?this.file.path:null);el.createEl('p',{text:`${rows.length} transactions in this view · ${g.state.issued-g.state.cancelled} outstanding shares across tranche · ${money((g.state.issued-g.state.cancelled)*t.nominal)} nominal value`,cls:'csr-muted'});if(this.kind==='part')sectionAction(el,'Open tranche',()=>this.plugin.openMember(t.file));journalViewer(el,this.plugin,rows,{state:this.state});}catch(e){if(n===this.generation)this.containerEl.setText(text(e.message||e));}}
 onunload(){clearTimeout(this.timer);this.generation++;}
}
// Notes are independent of the system activity history, and travel with the member file.
function memberNotes(value){
 if(value===undefined||value===null)return [];
 if(!Array.isArray(value))throw Error('Invalid member notes. The existing data has not been changed.');
 const ids=new Set();
 for(const n of value){if(!n||typeof n.id!=='string'||!n.id||ids.has(n.id)||typeof n.text!=='string'||!n.text.trim()||typeof n.created_at!=='string'||!Number.isFinite(Date.parse(n.created_at))||(n.updated_at!==undefined&&(typeof n.updated_at!=='string'||!Number.isFinite(Date.parse(n.updated_at)))))throw Error('Invalid member notes. The existing data has not been changed.');ids.add(n.id);}
 return value;
}
function fields(p,f){return {file:f,id:text(p.member_id),name:text(p.name),representative:text(p.representative),...contactDetails(p),email_notices_accepted:p.email_notices_accepted,email_notice_address:text(p.email_notice_address),email_notice_purpose:text(p.email_notice_purpose),status:text(p.status),nomination:nominationRecord(p.nominee),nominee:'',nomineeDetails:{},holdings:p.holdings??[],notes:p.notes,activity:Array.isArray(p.activity)?p.activity:[],memberSince:text(p.member_since),memberCeased:text(p.member_ceased),closureReason:text(p.closure_reason),closureReference:text(p.closure_reference),closureRecorded:text(p.closure_recorded_at),archiveReview:text(p.archive_review_date),loanResolutions:Array.isArray(p.loan_resolutions)?p.loan_resolutions:[],attested:text(p.last_attested)};}
function tranche(p,f){return {file:f,id:text(p.tranche_id),name:text(p.description),issued:p.shares_issued,cancelled:p.shares_cancelled,nominal:p.nominal_pence,price:p.issue_price_pence,date:text(p.issue_date)};}
function button(el,label,fn,cta=false){const b=el.createEl('button',{text:label,cls:cta?'csr-primary':''});b.onclick=async()=>{try{await fn();}catch(e){new Notice(text(e.message||e));}};return b;}
function sectionAction(el,label,fn){const b=button(el,label,fn);b.addClass('csr-section-action');b.empty();const icon=b.createSpan({cls:'csr-action-icon'});setIcon(icon,label.startsWith('Edit')?'pencil':label.startsWith('Add')?'plus':'arrow-up-right');b.createSpan({text:label});return b;}
function holdingMenu(td,items,label){const b=button(td,'⋯',()=>{});b.addClass('csr-record-menu');b.setAttr('aria-label',label);attachMenu(b,items);}
function attachMenu(b,items){b.setAttr('aria-haspopup','menu');b.onclick=()=>{const menu=new Menu();for(const [title,fn] of items)menu.addItem(item=>item.setTitle(title).onClick(async()=>{try{await fn();}catch(e){new Notice(text(e.message||e));}}));const r=b.getBoundingClientRect();menu.showAtPosition({x:r.left,y:r.bottom});};}
const NUMERIC_HEADERS=new Set(['Seq.','Shares','Total shares','Quantity','Nominal value','Nominal value per share','Issue price','Issued','Cancelled','Outstanding','Registered','Journal','Difference','Outstanding capital','Registered capital','Capital difference','Loan outstanding']);
function table(el,headers,rows){const t=el.createDiv({cls:'csr-table-wrap'}).createEl('table',{cls:'csr-table'});const h=t.createEl('thead').createEl('tr');headers.forEach(x=>h.createEl('th',{text:x,cls:NUMERIC_HEADERS.has(x)?'csr-number':''}));const body=t.createEl('tbody');for(const row of rows){const tr=body.createEl('tr');row.forEach((v,i)=>{const td=tr.createEl('td',{cls:NUMERIC_HEADERS.has(headers[i])?'csr-number':''});if(typeof v==='function')v(td);else td.setText(text(v));});}return t;}
// Absolute paths only. The fallback intentionally never overwrites an existing file.
function validateCSVPath(value){
 const path=require('path');let p=text(value).trim();if(!path.isAbsolute(p))throw Error('Enter an absolute file path.');
 if(!path.extname(p))p+='.csv';if(path.extname(p).toLowerCase()!=='.csv')throw Error('Choose a .csv filename.');return path.normalize(p);
}
// Preserve the original keyboard-accessible name link and the independent row menu.
function clickableMemberRows(grid,members,open){
 const rows=grid.querySelector('tbody').children;
 members.forEach((m,i)=>{
  const row=rows[i];if(!row)return;row.addClass('csr-member-row');
  row.addEventListener('click',e=>{
   if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.target?.closest?.('a,button,input,select,textarea,[role="button"],[contenteditable="true"]'))return;
   const selection=row.ownerDocument?.getSelection?.();if(selection&&!selection.isCollapsed&&row.contains(selection.anchorNode))return;
   Promise.resolve().then(()=>open(m)).catch(err=>new Notice(text(err.message||err)));
  });
 });
}
class CSVPathModal extends Modal{
 constructor(plugin,path,resolve,ext='csv',title='Save CSV export'){super(plugin.app);this.path=path;this.resolve=resolve;this.done=false;this.ext=ext;this.title=title;}
 onOpen(){
  this.titleEl.setText(this.title);this.contentEl.createEl('p',{text:'Choose the full destination file path.'});
  const input=this.contentEl.createEl('input',{cls:'csr-export-path',attr:{type:'text','aria-label':'Destination file path'}});input.value=this.path;
  const error=this.contentEl.createDiv({cls:'csr-error',attr:{role:'alert'}}),actions=new Setting(this.contentEl);
  actions.addButton(b=>b.setButtonText('Cancel').onClick(()=>this.close())).addButton(b=>b.setButtonText('Save').setCta().onClick(async()=>{
   b.setDisabled(true);try{const p=this.ext==='csv'?validateCSVPath(input.value):validateArchivePath(input.value,this.ext),fs=require('fs').promises,path=require('path');if(!(await fs.stat(path.dirname(p))).isDirectory())throw Error('Choose an existing destination folder.');try{await fs.lstat(p);throw Error('A file already exists at this path. Choose a different filename.');}catch(e){if(e.code!=='ENOENT')throw e;}this.done=true;this.resolve({path:p,overwrite:false});this.close();}catch(e){error.setText(text(e.message||e));b.setDisabled(false);}
  }));
 }
 onClose(){if(!this.done){this.done=true;this.resolve(null);}this.contentEl.empty();}
}

// Display dates in UK order without depending on the host/browser locale.
// Keep the value passed to the ledger in YYYY-MM-DD form.
const DATE_MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function dateFromUK(raw){
 const v=text(raw).trim(),m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
 const named=v.match(/^(\d{1,2})-([a-z]{3})-(\d{4})$/i);
 if(named){const index=DATE_MONTHS.findIndex(x=>x.toLowerCase()===named[2].toLowerCase());if(index>=0)return named[3]+'-'+String(index+1).padStart(2,'0')+'-'+named[1].padStart(2,'0');}
 return v;
}
function dateToUK(value){const m=text(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);return m&&DATE_MONTHS[Number(m[2])-1]?m[3]+'-'+DATE_MONTHS[Number(m[2])-1]+'-'+m[1]:text(value);}
function validISODate(value){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
function ukDateControl(parent,initial,label,change){
 const wrap=parent.createDiv({cls:'csr-date-control'}),anchor=wrap.createDiv({cls:'csr-date-input-wrap'});
 const input=anchor.createEl('input',{cls:'csr-date-input',attr:{type:'text',placeholder:'DD-Mon-YYYY','aria-label':label,autocomplete:'off'}});
 input.value=dateToUK(initial);
 const toggle=anchor.createEl('button',{cls:'csr-date-toggle',attr:{type:'button','aria-label':'Choose '+label.toLowerCase(),'aria-expanded':'false',title:'Open calendar'}});
 if(typeof setIcon==='function')setIcon(toggle,'calendar-days');else toggle.setText('Calendar');
 const panel=wrap.createDiv({cls:'csr-calendar',attr:{role:'group','aria-label':label+' calendar'}});panel.hidden=true;
 let year,month,opened=false,topLayer=false,observer;
 const doc=wrap.ownerDocument,win=doc?.defaultView;
 const selected=()=>dateFromUK(input.value);
 const set=(iso)=>{input.value=dateToUK(iso);change(iso);};
 const position=()=>{
  if(!opened||!win||!anchor.getBoundingClientRect)return;
  const a=anchor.getBoundingClientRect(),gap=6,pad=8;
  if(topLayer){
   const width=Math.min(Math.max(a.width,250),win.innerWidth-2*pad);
   panel.style.width=width+'px';panel.style.maxHeight='';panel.style.left=Math.max(pad,Math.min(a.right-width,win.innerWidth-width-pad))+'px';
   const height=panel.getBoundingClientRect().height,below=win.innerHeight-a.bottom-gap-pad,above=a.top-gap-pad;
   const up=below<height&&above>below;
   panel.style.maxHeight=Math.max(80,up?above:below)+'px';
   panel.style.top=(up?Math.max(pad,a.top-gap-panel.getBoundingClientRect().height):a.bottom+gap)+'px';
  }else{
   const h=panel.getBoundingClientRect().height;
   const up=win.innerHeight-a.bottom<h+gap&&a.top>win.innerHeight-a.bottom;
   panel.setAttr('data-up',up?'true':'false');
  }
 };
 const outside=e=>{if(!wrap.contains?.(e.target))hide();};
 const reposition=()=>position();
 const hide=(focus=false)=>{
  opened=false;observer?.disconnect();observer=null;if(topLayer){try{panel.hidePopover();}catch(e){}}
  panel.hidden=true;toggle.setAttr('aria-expanded','false');doc?.removeEventListener('pointerdown',outside,true);win?.removeEventListener('resize',reposition);doc?.removeEventListener('scroll',reposition,true);
  if(focus)toggle.focus?.();
 };
 const show=()=>{
  const value=selected(),d=new Date((validISODate(value)?value:today())+'T00:00:00Z');
  year=d.getUTCFullYear();month=d.getUTCMonth();opened=true;panel.hidden=false;toggle.setAttr('aria-expanded','true');draw();
  if(typeof panel.showPopover==='function'){
   panel.setAttr('popover','manual');
   try{panel.showPopover();topLayer=true;}catch(e){panel.removeAttribute('popover');topLayer=false;}
  }
  position();if(typeof MutationObserver==='function'&&doc?.body){observer=new MutationObserver(()=>{if(!wrap.isConnected)hide();});observer.observe(doc.body,{childList:true,subtree:true});}doc?.addEventListener('pointerdown',outside,true);win?.addEventListener('resize',reposition);doc?.addEventListener('scroll',reposition,true);
 };
 const navButton=(parent,label,icon,action)=>{const b=parent.createEl('button',{cls:'csr-calendar-nav-button',attr:{type:'button','aria-label':label,title:label}});if(typeof setIcon==='function')setIcon(b,icon);else b.setText(icon==='chevron-left'?'‹':'›');b.onclick=action;return b;};
 function draw(){
  panel.empty();const nav=panel.createDiv({cls:'csr-calendar-nav'});
  const shift=(n)=>{const d=new Date(Date.UTC(year,month+n,1));year=d.getUTCFullYear();month=d.getUTCMonth();draw();};
  navButton(nav,'Previous month','chevron-left',()=>shift(-1));
  const months=nav.createEl('select',{attr:{'aria-label':'Calendar month'}});
  for(let i=0;i<12;i++)months.createEl('option',{text:new Intl.DateTimeFormat('en-GB',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2024,i,1))),attr:{value:String(i)}});
  months.value=String(month);months.onchange=()=>{month=Number(months.value);draw();};
  const years=nav.createEl('select',{attr:{'aria-label':'Calendar year'}});
  const thisYear=Number(today().slice(0,4));for(let y=Math.min(1900,year);y<=Math.max(thisYear+20,year);y++)years.createEl('option',{text:String(y),attr:{value:String(y)}});
  years.value=String(year);years.onchange=()=>{year=Number(years.value);draw();};
  navButton(nav,'Next month','chevron-right',()=>shift(1));
  const grid=panel.createDiv({cls:'csr-calendar-grid'});
  for(const weekday of ['Mo','Tu','We','Th','Fr','Sa','Su'])grid.createSpan({text:weekday,cls:'csr-calendar-weekday'});
  const start=(new Date(Date.UTC(year,month,1)).getUTCDay()+6)%7,days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  for(let i=0;i<start;i++)grid.createSpan({attr:{'aria-hidden':'true'}});
  for(let day=1;day<=days;day++){const iso=String(year).padStart(4,'0')+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'),b=grid.createEl('button',{text:String(day),cls:'csr-calendar-day',attr:{type:'button','aria-label':dateLabel(iso),'aria-pressed':String(iso===selected())}});if(iso===today())b.addClass('is-today');if(iso===selected())b.addClass('is-selected');b.onclick=()=>{set(iso);hide(true);};}
  const footer=panel.createDiv({cls:'csr-calendar-footer'});const now=footer.createEl('button',{text:'Today',attr:{type:'button'}});now.onclick=()=>{set(today());hide(true);};
  position();
 }
 toggle.onclick=()=>panel.hidden?show():hide();
 input.addEventListener('input',()=>change(selected()));
 input.addEventListener('blur',()=>{const iso=selected();if(validISODate(iso))input.value=dateToUK(iso);});
 wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();hide(true);}});
 return {input,toggle,panel,close:()=>hide()};
}
class Form extends Modal{
 constructor(plugin,title,defs,save,preview,compact=false,actionLabel='Save',layout=''){super(plugin.app);this.heading=title;this.defs=defs;this.save=save;this.preview=preview;this.compact=compact;this.actionLabel=actionLabel;this.layout=layout||(!compact?'transaction':'');}
 onOpen(){
  this.titleEl.setText(this.heading);if(this.layout==='note'){this.modalEl.addClass('csr-note-modal');this.contentEl.addClass('csr-note-form');}if(this.compact){this.modalEl.addClass('csr-contact-modal');this.contentEl.addClass('csr-contact-form');}if(this.layout==='member'){this.modalEl.addClass('csr-member-modal');this.contentEl.addClass('csr-member-form');}if(['officer','officer-edit','officer-role'].includes(this.layout)){this.modalEl.addClass('csr-officer-modal','csr-'+this.layout+'-modal');this.contentEl.addClass('csr-officer-form','csr-'+this.layout+'-form');}if(this.layout==='transaction'){this.modalEl.addClass('csr-transaction-modal','csr-contact-modal');this.contentEl.addClass('csr-transaction-form','csr-contact-form');}
  const values=Object.fromEntries(this.defs.map(d=>[d.key,text(d.value)]));const conditional=[],pickers=[],dates=[],setters=new Map();let previewEl;const refresh=()=>{for(const [d,picker] of pickers)if(typeof d.members==='function')picker.updateMembers(d.members(values));for(const [d,el] of conditional){const visible=d.when(values);el.style.display=visible?'':'none';el.hidden=!visible;}if(previewEl){const message=this.preview(values);previewEl.setText(message);previewEl.style.display=message?'':'none';}};const update=(key,v)=>{values[key]=v;refresh();};
  const split=this.layout==='officer',officerLayout=split||this.layout==='officer-edit'||this.layout==='officer-role';
  const formBody=this.layout==='member'?this.contentEl.createDiv({cls:'csr-member-grid'}):this.layout==='transaction'?this.contentEl.createDiv({cls:'csr-transaction-grid'}):officerLayout?this.contentEl.createDiv({cls:split?'csr-officer-columns':'csr-officer-single'}):this.contentEl;
  const contactBody=split?formBody.createDiv({cls:'csr-officer-contact-column'}):formBody,roleBody=split?formBody.createDiv({cls:'csr-officer-role-column'}):formBody;
  if(split){contactBody.createEl('h3',{text:'Contact details',cls:'csr-officer-form-heading'});roleBody.createEl('h3',{text:'First role',cls:'csr-officer-form-heading'});}
  for(const d of this.defs){
   const fieldBody=split&&d.roleField?roleBody:contactBody;
   if(d.section)fieldBody.createEl('h3',{text:d.section,cls:'csr-member-form-section'});
   const s=new Setting(fieldBody).setName(d.label);if(this.compact||this.layout==='transaction'){s.settingEl.addClass('csr-contact-field','csr-field-'+d.key);}if(d.when)conditional.push([d,s.settingEl]);if((this.layout==='member'&&d.full)||(this.layout==='transaction'&&(d.full||d.members||d.radio||d.multiline||!['effective','date','quantity','nominal','price','issued','cancelled','oldIssued','oldCancelled','count','bytes'].includes(d.key)&&!/^q\d+$/.test(d.key))))s.settingEl.addClass('csr-form-wide');
   if(d.fill){s.settingEl.addClass('csr-fill-action');const fill=button(s.controlEl,d.fill.label,()=>{const next=d.fill.values(values);for(const [k,v] of Object.entries(next)){if(setters.has(k)){values[k]=text(v);setters.get(k)(values[k]);}}refresh();});fill.addClass('csr-section-action');}
   else if(d.readOnly)s.controlEl.createSpan({text:values[d.key]});
   else if(d.radio){const group=s.controlEl.createDiv({cls:'csr-radio-group',attr:{role:'radiogroup','aria-label':d.label}}),name='csr-radio-'+crypto.randomUUID();for(const [v,l] of d.radio){const label=group.createEl('label',{cls:'csr-radio-option'}),input=label.createEl('input',{attr:{type:'radio',name,value:v}});input.checked=values[d.key]===v;label.createSpan({text:l});input.addEventListener('change',()=>{if(input.checked)update(d.key,v);});}}
   else if(d.members){const picker=searchableMemberControl(s.controlEl,typeof d.members==='function'?d.members(values):d.members,values[d.key],v=>update(d.key,v),{label:d.label,emptyLabel:d.emptyLabel});pickers.push([d,picker]);}
   else if(d.options)s.addDropdown(x=>{for(const [v,l] of d.options)x.addOption(v,l);x.setValue(values[d.key]).onChange(v=>update(d.key,v));if(this.compact||this.layout==='transaction')x.selectEl.setAttribute('aria-label',d.label);});
   else if(d.dateInput)dates.push(ukDateControl(s.controlEl,values[d.key],d.label,v=>update(d.key,v)));
   else if(d.multiline)s.addTextArea(x=>{x.setValue(values[d.key]).onChange(v=>update(d.key,v));if(this.compact||this.layout==='transaction')x.inputEl.setAttribute('aria-label',d.label);});
   else s.addText(x=>{x.setValue(values[d.key]).onChange(v=>update(d.key,v));setters.set(d.key,v=>x.setValue(v));if(this.compact||this.layout==='transaction'){x.inputEl.setAttribute('aria-label',d.label);if(d.inputMode)x.inputEl.setAttribute('inputmode',d.inputMode);}});
  }
  if(this.preview){previewEl=this.contentEl.createDiv({cls:this.compact||this.layout==='transaction'?'csr-contact-preview':'csr-correction-preview'});previewEl.setAttr('aria-live','polite');}
  this.memberPickers=pickers;this.dateControls=dates;refresh();const err=this.contentEl.createDiv({cls:'csr-error',attr:{role:'alert'}});const actions=new Setting(this.contentEl);if(this.compact||this.layout==='transaction')actions.settingEl.addClass('csr-contact-actions');actions.addButton(b=>b.setButtonText('Cancel').onClick(()=>this.close())).addButton(b=>{b.buttonEl.addClass('csr-primary');b.setButtonText(this.actionLabel).setCta().onClick(async()=>{b.setDisabled(true);try{await this.save(values);this.close();new Notice('Register updated');}catch(e){err.setText(text(e.message||e));b.setDisabled(false);}});});
 }
 onClose(){for(const [,picker] of this.memberPickers||[])picker.close();for(const control of this.dateControls||[])control.close();this.contentEl.empty();}
}
const field=(key,label,value='',extra={})=>({key,label:label.replace(/ \(YYYY-MM-DD\)$/,''),value,...(label.endsWith('(YYYY-MM-DD)')?{dateInput:true}:{}),...extra});
function signedAdjustment(v){const q=Number(v.trim());if(!/^[+-]?\d+$/.test(v.trim())||!Number.isSafeInteger(q)||q===0)throw Error('Enter a non-zero whole-number adjustment (e.g. +100 or -100).');return q;}
function movementQuantityHint(s,v,type){if(!['TRANSFER','WITHDRAWAL','DONATION','LOAN_CONVERSION'].includes(type))return '';const m=s.members.find(x=>x.id===v.member),t=s.tranches.find(x=>x.id===v.tranche);if(!m||!t||!Array.isArray(m.holdings))return '';const q=safeSum(m.holdings.filter(h=>h.tranche_id===t.id).map(h=>h.quantity));return (q===null?'Available share quantity could not be determined. ':'Available: '+countLabel(q)+' shares. ')+'Earliest recorded lots are used first. ';}
function correctionPreview(s,v){const m=s.members.find(x=>x.id===v.member),t=s.tranches.find(x=>x.id===v.tranche);if(!m||!t)return 'Select a member and tranche.';if(!Array.isArray(m.holdings))return 'Invalid current holding.';const current=safeSum(m.holdings.filter(h=>h.tranche_id===t.id).map(h=>h.quantity));if(current===null)return 'Invalid current holding.';let q;try{q=signedAdjustment(v.quantity);}catch(e){return 'Current holding: '+countLabel(current)+' shares. Enter a signed adjustment.';}const next=current+q;return 'Current holding: '+countLabel(current)+' shares · Resulting holding: '+countLabel(next)+' shares'+(next<0?' (not permitted)':!Number.isSafeInteger(next)?' (invalid quantity)':'')+'. Tranche capital unchanged.';}
function historicalCapitalChange(st,t,v){
 const issued=integer(v.issued,'historically issued shares'),cancelled=integer(v.cancelled,'historically cancelled shares');
 if(cancelled>issued)throw Error('Historically cancelled shares cannot exceed historically issued shares.');
 const totalIssued=st.issued-st.historicalIssued+issued,totalCancelled=st.cancelled-st.historicalCancelled+cancelled;
 if(!Number.isSafeInteger(totalIssued)||!Number.isSafeInteger(totalCancelled)||totalCancelled>totalIssued)throw Error('Correction would produce invalid capital after subsequent transactions.');
 const outstanding=totalIssued-totalCancelled,pence=capital(outstanding,t.nominal);
 if(pence===null)throw Error('Corrected nominal capital exceeds the supported range.');
 return {issued,cancelled,totalIssued,totalCancelled,outstanding,pence,changed:issued!==st.historicalIssued||cancelled!==st.historicalCancelled};
}
function integer(v,label,min=0){if(!/^\d+$/.test(v.trim())||!Number.isSafeInteger(Number(v))||Number(v)<min)throw Error(`Enter a whole number of at least ${min} for ${label}.`);return Number(v);}
function pennies(v,label){if(!/^\d+(\.\d{1,2})?$/.test(v.trim()))throw Error(`Enter a valid GBP amount for ${label}.`);const [a,b='']=v.trim().split('.');const n=Number(a)*100+Number(b.padEnd(2,'0'));if(!Number.isSafeInteger(n)||n<=0)throw Error(`Invalid ${label}.`);return n;}
function date(v){if(v&&!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('Enter a date in DD-Mon-YYYY format (or DD/MM/YYYY).');if(v&&(isNaN(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))throw Error('Invalid date.');return v;}
function activity(p,label){if(!Array.isArray(p.activity))p.activity=[];p.activity.push({at:new Date().toISOString(),event:label});}
function validateArchivePath(value,ext){const path=require('path');let p=text(value).trim();if(!path.isAbsolute(p))throw Error('Enter an absolute file path.');if(!path.extname(p))p+='.'+ext;if(path.extname(p).toLowerCase()!=='.'+ext)throw Error('Choose a .'+ext+' filename.');return path.normalize(p);}
class BackupModal extends Modal{
 constructor(plugin,restore){super(plugin.app);this.plugin=plugin;this.restore=restore;}
 onOpen(){
  const el=this.contentEl;el.addClass('csr-backup-modal');this.titleEl.setText(this.restore?'Restore backup':'Create backup');
  let copy=null,secret='',running=false;const field=(label,type='text')=>{const slot=el.createDiv({cls:'csr-backup-field'});slot.createEl('label',{text:label});const input=slot.createEl('input',{attr:{type,'aria-label':label}});return {slot,input};};
  let file,encrypted,repeat;
  if(this.restore){el.createEl('p',{text:'Choose a register backup to inspect. Nothing will change until you confirm restoration.'});file=field('Backup file','file').input;file.setAttribute('accept','.zip,.csrbackup');}
  else {el.createEl('p',{text:'Includes the register records, transaction journals, officer records, organisation details, documents and register settings. Save the backup outside the vault.'});const option=el.createEl('label',{cls:'csr-backup-option'});encrypted=option.createEl('input',{attr:{type:'checkbox'}});encrypted.checked=true;option.createSpan({text:'Encrypt backup with a password'});}
  const pass=field('Backup password','password');pass.input.autocomplete='new-password';
  if(!this.restore){repeat=field('Confirm password','password');repeat.input.autocomplete='new-password';}
  const hint=el.createEl('p',{cls:'csr-muted',text:this.restore?'Password required for encrypted backups.':'Use at least 12 characters. Keep the password separately; it cannot be recovered.'});
  if(encrypted)encrypted.onchange=()=>{pass.slot.hidden=repeat.slot.hidden=!encrypted.checked;hint.setText(encrypted.checked?'Use at least 12 characters. Keep the password separately; it cannot be recovered.':'Unencrypted ZIP contains personal data. Store it securely.');};
  const preview=el.createDiv({cls:'csr-backup-preview'});const error=el.createDiv({cls:'csr-error',attr:{role:'alert'}});const actions=el.createDiv({cls:'csr-contact-actions'});button(actions,'Cancel',()=>{if(!running)this.close();});
  const primary=button(actions,this.restore?'Inspect backup':'Save backup',async()=>{
   if(running)return;running=true;primary.disabled=true;error.setText('');
   try{
    if(!this.restore){secret=encrypted.checked?pass.input.value:'';if(encrypted.checked&&(secret.length<12||secret!==repeat.input.value))throw Error('Enter matching passwords of at least 12 characters.');if(await this.plugin.createLocalBackup(secret))this.close();}
    else if(!copy){const selected=file.files?.[0];if(!selected)throw Error('Choose a backup file.');secret=pass.input.value;copy=await this.plugin.previewLocalBackup(selected,secret);if(copy.encrypted&&secret.length<12)throw Error('Invalid backup password.');file.disabled=pass.input.disabled=true;preview.empty();preview.createEl('h3',{text:'Verified backup'});for(const [k,v] of [['Created',timestampLabel(copy.manifest.created_at)],['Members',copy.summary.members],['Share tranches',copy.summary.tranches],['Officers',copy.manifest.version<3?'Not included (retained)':copy.summary.officers],['Officer record issues',copy.summary.officerIssues||0],['Organisation documents',copy.manifest.version===1?'Not included (retained)':copy.records.filter(r=>Backup.isDocument(r.path)).length],['Reconciliation',copy.summary.reconciled?'Reconciled':'Exceptions / incomplete register']]){const row=preview.createDiv({cls:'csr-backup-info'});row.createSpan({text:k});row.createEl('strong',{text:String(v)});}preview.createEl('p',{text:(copy.manifest.version===1?'Restoring replaces register records and settings; existing organisation details and documents are retained. ':'Restoring replaces register records, organisation details, documents and settings. ')+ (copy.manifest.version<3?'Existing officer records are retained; check member links after restoration. ':'')+'First, choose a location for a '+(copy.encrypted?'password-encrypted':'plain ZIP')+' recovery copy of the current register. Other vault files are not replaced.'});primary.setText('Restore register');}
    else if(await this.plugin.restoreLocalBackup(copy,copy.encrypted?secret:''))this.close();
   }catch(e){error.setText(text(e.message||e));}finally{running=false;primary.disabled=false;}
  },true);
 }
 onClose(){this.contentEl.empty();}
}

class RecoveryActionModal extends Modal{
 constructor(plugin,kind,capture,plan){super(plugin.app);this.plugin=plugin;this.kind=kind;this.capture=capture;this.plan=plan;}
 onOpen(){
  const el=this.contentEl,clear=this.kind==='clear';el.addClass('csr-backup-modal');this.titleEl.setText(clear?'Clear register':'Repair register');
  el.createEl('p',{text:clear?'Remove all recognised register records. Organisation details, documents, settings, existing backups, exports and other vault files are retained.':'Rebuild only the affected holdings and tranche totals from the valid transaction journal. The journal will not be changed. Capital allocation differences may remain.'});
  const summary=el.createDiv({cls:'csr-backup-preview'});
  if(clear){for(const [label,key] of [['Member records',MEMBERS],['Share tranche records',TRANCHES],['Transaction journal files',JOURNALS],['Officer records',OFFICERS]]){const row=summary.createDiv({cls:'csr-backup-info'});row.createSpan({text:label});row.createEl('strong',{text:countLabel(this.plan.counts[key])});}}
  else summary.createEl('p',{text:'Affected tranches: '+this.plan.ids.join(', ')});
  el.createEl('p',{text:'First, save a verified recovery backup outside the vault. If the backup is cancelled or fails, no records will be changed.',cls:'csr-muted'});
  const field=(label,type='text')=>{const slot=el.createDiv({cls:'csr-backup-field'});slot.createEl('label',{text:label});const input=slot.createEl('input',{attr:{type,'aria-label':label}});return {slot,input};};
  const option=el.createEl('label',{cls:'csr-backup-option'}),encrypted=option.createEl('input',{attr:{type:'checkbox'}});encrypted.checked=true;option.createSpan({text:'Encrypt recovery backup with a password'});
  const pass=field('Backup password','password'),repeat=field('Confirm password','password');pass.input.autocomplete=repeat.input.autocomplete='new-password';
  const hint=el.createEl('p',{cls:'csr-muted',text:'Use at least 12 characters. Keep the password separately; it cannot be recovered.'});encrypted.onchange=()=>{pass.slot.hidden=repeat.slot.hidden=!encrypted.checked;hint.setText(encrypted.checked?'Use at least 12 characters. Keep the password separately; it cannot be recovered.':'Unencrypted ZIP contains personal data. Store it securely.');};
  const confirm=clear?field('Type CLEAR to confirm').input:null,error=el.createDiv({cls:'csr-error',attr:{role:'alert'}}),actions=el.createDiv({cls:'csr-contact-actions'});let running=false;
  button(actions,'Cancel',()=>{if(!running)this.close();});const primary=button(actions,clear?'Back up and clear':'Back up and repair',async()=>{if(running)return;running=true;primary.disabled=true;error.setText('');try{if(clear&&confirm.value!=='CLEAR')throw Error('Type CLEAR to confirm.');const secret=encrypted.checked?pass.input.value:'';if(encrypted.checked&&(secret.length<12||secret!==repeat.input.value))throw Error('Enter matching passwords of at least 12 characters.');const done=clear?await this.plugin.clearRegister(this.capture,confirm.value,secret):await this.plugin.repairRegister(this.capture,secret);if(done)this.close();}catch(e){error.setText(text(e.message||e));}finally{running=false;primary.disabled=false;}},!clear);if(clear)primary.addClass('csr-danger-action');
 }
 onClose(){this.capture=null;this.contentEl.empty();}
}

const ORG='Organisation', ORG_RECORD=ORG+'/Organisation.md', ORG_DOCS=ORG+'/Documents';
const ORG_FIELDS=[['organisation_name','Organisation name'],['registered_name','Registered society name'],['registration_number','Registration number'],['registered_address','Registered address'],['email','Email'],['website','Website'],['register_title','Register title override']];
const DEFAULT_REGISTER_TITLE='Community Share Register';
function organisationFields(p={}){return Object.fromEntries(ORG_FIELDS.map(([k])=>[k,typeof p[k]==='string'?p[k].trim():'']));}
function organisationTitle(p){const o=organisationFields(p);return o.register_title||(o.organisation_name?o.organisation_name+' Share Register':DEFAULT_REGISTER_TITLE);}
function organisationPath(p){return typeof p==='string'&&(p===ORG_RECORD||p.startsWith(ORG_DOCS+'/'));}
const DOCUMENT_EXTS=['pdf','md','txt','docx','xlsx','odt','ods','png','jpg','jpeg','webp'];
function documentExtension(name){return text(name).split('.').pop().toLowerCase();}
function organisationDocumentPath(name){const path=ORG_DOCS+'/'+text(name);if(!text(name).includes('.')||/[\\/]/.test(name)||!DOCUMENT_EXTS.includes(documentExtension(name)))throw Error('Choose a PDF, text, Markdown, Office, OpenDocument or image file.');Backup.verifyPaths([path]);return path;}
class OrganisationDocumentModal extends Modal{
 constructor(plugin,existing,after){super(plugin.app);this.plugin=plugin;this.existing=existing;this.after=after;}
 onOpen(){
  const el=this.contentEl;el.addClass('csr-backup-modal');this.titleEl.setText(this.existing?'Replace document':'Add organisation document');
  if(this.existing)el.createEl('p',{text:'Replace the contents of '+this.existing.name+'? The existing filename is retained.'});
  const slot=el.createDiv({cls:'csr-backup-field'});slot.createEl('label',{text:'Document'});const input=slot.createEl('input',{attr:{type:'file','aria-label':'Document',accept:DOCUMENT_EXTS.map(e=>'.'+e).join(',')}});
  const error=el.createDiv({cls:'csr-error',attr:{role:'alert'}}),actions=el.createDiv({cls:'csr-contact-actions'});button(actions,'Cancel',()=>this.close());
  const primary=button(actions,this.existing?'Replace document':'Add document',async()=>{primary.disabled=true;try{const file=input.files?.[0];if(!file)throw Error('Choose a document.');await this.plugin.storeOrganisationDocument(file,this.existing);this.close();if(this.after)await this.after();new Notice('Organisation document saved.');}catch(e){error.setText(text(e.message||e));}finally{primary.disabled=false;}},true);
 }
 onClose(){this.contentEl.empty();}
}

// Officers are independent of membership and share capital.
function officerRecord(p,f,members){
 if(p.record_type!=='officer'||p.schema_version!==1||!/^OFF-[a-f0-9-]{36}$/i.test(text(p.officer_id))||f.path!==OFFICERS+'/'+p.officer_id+'.md')throw Error('Invalid officer record identity.');
 if(!['member','separate'].includes(p.contact_mode)||!Array.isArray(p.appointments)||!p.appointments.length)throw Error('Invalid officer details or appointments.');
 const memberId=text(p.member_id),matches=members.filter(m=>m.id===memberId),member=memberId&&matches.length===1?matches[0]:null;
 const issues=[];if(memberId&&!member)issues.push('Linked member not found or ambiguous.');
 const name=memberId?(member?.name||'Unresolved member'):text(p.name).trim();if(!name)throw Error('Officer name required.');
 let contact=contactDetails(p);
 if(p.contact_mode==='member'){if(!member||member.representative){issues.push('Separate officer contact details required.');contact=contactDetails();}else contact=contactDetails(member);}
 if(!contact.address_line_1.trim()&&!contact.address_line_2.trim())issues.push('Postal address missing.');
 
 const appointments=p.appointments.map(a=>{if(!a||!text(a.id)||!text(a.office).trim()||!date(text(a.appointed))||a.appointed>today()||(a.ended&&(!date(text(a.ended))||a.ended<a.appointed||a.ended>today())))throw Error('Invalid officer appointment.');return {...a};});
 if(new Set(appointments.map(a=>a.id)).size!==appointments.length)throw Error('Duplicate appointment ID.');
 return {file:f,id:p.officer_id,memberId,name,contact,mode:p.contact_mode,notice:text(p.email_notice_purpose),noticeDetails:noticeDetails(p,contact.email),appointments,issues,raw:p};
}
async function loadOfficerRecords(plugin,members){
 const officers=[],officerIssues=[];
 for(const f of plugin.app.vault.getMarkdownFiles()){if(!f.path.startsWith(OFFICERS+'/'))continue;try{const o=officerRecord(await plugin.read(f),f,members);officers.push(o);for(const e of o.issues)officerIssues.push(o.id+': '+e);}catch(e){officerIssues.push(f.path+': '+e.message);}}
 const links=new Map();for(const o of officers)if(o.memberId)links.set(o.memberId,(links.get(o.memberId)||0)+1);for(const o of officers)if(links.get(o.memberId)>1){o.issues.push('Duplicate member link.');officerIssues.push(o.id+': Duplicate member link.');}
 officers.sort((a,b)=>a.name.localeCompare(b.name));return {officers,officerIssues};
}
function officerInspection(officers){return officers.filter(o=>!o.issues.length).flatMap(o=>{const n=o.noticeDetails,statutory=o.raw.email_notices_accepted===true&&!!n.email;return o.appointments.map(a=>[o.name,[o.contact.address_line_1,o.contact.address_line_2,o.contact.postal_code].filter(Boolean).join(', '),a.office,dateLabel(a.appointed),a.ended?dateLabel(a.ended):'—',statutory?n.email:REDACTED,statutory?(n.purpose||'Formal notices and documents'):REDACTED]);});}
const OFFICER_ROLES=['Committee member','Chair','Vice-chair','Secretary','Treasurer'];
function roleFields(a){
 const existing=text(a?.office),known=OFFICER_ROLES.includes(existing);
 return [field('role_choice','Role',existing?(known?existing:'other'):'',{options:[['','Select role'],...OFFICER_ROLES.map(x=>[x,x]),['other','Other (specify)']]}),field('office','Other role',known?'':existing,{when:v=>v.role_choice==='other'}),field('appointed','Start date (YYYY-MM-DD)',a?.appointed||today()),field('ended','End date (YYYY-MM-DD)',a?.ended||''),field('reference','Appointment reference (optional)',a?.reference||''),field('end_reference','End reference (optional)',a?.end_reference||'',{when:v=>!!v.ended})];
}
function officerAppointment(v,old){const office=text(v.role_choice===undefined?v.office:v.role_choice==='other'?v.office:OFFICER_ROLES.includes(v.role_choice)?v.role_choice:'').trim(),appointed=date(text(v.appointed)),ended=date(text(v.ended));if(!office||!appointed||appointed>today()||(ended&&(ended<appointed||ended>today())))throw Error('Select a role and enter valid start and end dates.');return {id:old?.id||crypto.randomUUID(),office,appointed,ended,reference:text(v.reference).trim(),end_reference:text(v.end_reference).trim()};}
class RegisterView extends ItemView{
 constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.page='Members';this.query='';this.memberFilter='current';this.generation=0;}
 getViewType(){return VIEW;}getDisplayText(){return 'Share Register';}getIcon(){return 'users';}async onOpen(){await this.render();}async onClose(){this.generation++;}
 async render(provided){const n=++this.generation;const pane=this.contentEl;const oldScroll=pane.querySelector('.csr-page-body')?.scrollTop||0;pane.empty();pane.addClass('csr-root');const admin=this.page==='Data management';const header=pane.createDiv({cls:admin?'csr-page-header csr-admin-header':'csr-page-header'});const title=admin?'Data management':await this.plugin.registerTitle();if(n!==this.generation)return;header.createEl('h2',{text:title});if(!admin){const nav=header.createDiv({cls:'csr-nav',attr:{role:'navigation','aria-label':'Register sections'}});for(const p of ['Members','Officers','Share tranches','Transactions','Reconciliation','Export']){const b=button(nav,p,()=>{this.page=p;this.officerId='';return this.render();});b.setAttr('aria-current',p===this.page?'page':'false');if(p===this.page)b.addClass('is-selected');}}const snapshot=provided||await this.plugin.snapshot();if(n!==this.generation)return;const {members,tranches,rec}=snapshot;const root=pane.createDiv({cls:'csr-page-body'});const footer=pane.createDiv({cls:'csr-action-bar'});if(admin)footer.hidden=true;const summary=footer.createSpan({cls:'csr-muted csr-footer-summary'});const actions=footer.createDiv({cls:'csr-page-actions'});const tools=actions;
 const recordLink=(td,label,file,id)=>{const a=td.createEl('a',{text:label,attr:{href:'#'}});a.onclick=e=>{e.preventDefault();this.plugin.openMember(file).catch(err=>new Notice(text(err.message||err)));};td.createDiv({text:id,cls:'csr-muted csr-record-id'});};
 const recordMenu=(td,items,label)=>{const b=button(td,'⋯',()=>{});b.addClass('csr-record-menu');b.setAttr('aria-label',label);b.setAttr('aria-haspopup','menu');b.onclick=()=>{const menu=new Menu();for(const [title,fn] of items)menu.addItem(item=>item.setTitle(title).onClick(async()=>{try{await fn();}catch(e){new Notice(text(e.message||e));}}));const rect=b.getBoundingClientRect();menu.showAtPosition({x:rect.left,y:rect.bottom});};};
 if(this.page==='Members'){
 button(tools,'+ Add member',()=>this.plugin.memberForm(null,()=>{this.memberFilter='pending';this.query='';return this.render();}),true);
 const all=members.map(m=>memberTotals(m,tranches));const unreadable=rec.issues.some(e=>e.startsWith(MEMBERS+'/')||e.startsWith(TRANCHES+'/')||e.includes('duplicate member ID'));
 const stats=root.createDiv({cls:'csr-register-stats'});for(const [label,value] of [['Current members',countLabel(members.filter(active).length)],['Pending applications',countLabel(members.filter(pendingMember).length)],['Share tranches',countLabel(tranches.length)],['Registered shares',unreadable?'—':countLabel(safeSum(all.map(x=>x.quantity)))],['Registered nominal capital',unreadable?'—':money(safeSum(all.map(x=>x.pence)))]]){const box=stats.createDiv();box.createDiv({text:label,cls:'csr-muted'});box.createDiv({text:value,cls:'csr-stat-value'});}
 const filters=root.createDiv({cls:'csr-tools csr-member-search'});const input=filters.createEl('input',{attr:{type:'search',placeholder:'Search members…','aria-label':'Search members'}});input.value=this.query;const scope=filters.createEl('select',{attr:{'aria-label':'Membership status filter'}});for(const [v,l] of [['current','Current members'],['pending','Pending applications'],['closed','Closed members'],['all','All records']])scope.createEl('option',{text:l,attr:{value:v}});scope.value=this.memberFilter||'current';const results=root.createDiv();const draw=()=>{results.empty();const ms=filterRegisterMembers(members,scope.value,this.query);summary.setText(`${ms.length} of ${members.length} members`);const totals=ms.map(m=>memberTotals(m,tranches));const rows=ms.map((m,i)=>[td=>recordLink(td,m.name||m.id,m.file,m.id),m.email,statusLabel(m),countLabel(totals[i].quantity),money(totals[i].pence),m.nominee,td=>recordMenu(td,[['Open shareholder',()=>this.plugin.openMember(m.file)],...(!closed(m)?[['Edit details',()=>this.plugin.memberForm(m)],[m.nominee?'Edit nominee':'Add nominee',()=>this.plugin.nomineeForm(m)]]:[]),...lifecycleActions(this.plugin,m)],`Actions for ${m.name||m.id}`)]);rows.push(['Total','','',...memberGridTotals(totals,unreadable),'','']);const grid=table(results,['Member','Email','Status','Total shares','Nominal value','Nominee','Actions'],rows);grid.addClass('csr-member-totals');clickableMemberRows(grid,ms,m=>this.plugin.openMember(m.file));};input.oninput=()=>{this.query=input.value;draw();};scope.onchange=()=>{this.memberFilter=scope.value;draw();};draw();}
 else if(this.page==='Officers'){this.plugin.renderOfficers(root,tools,summary,snapshot,recordMenu,this);}
 else if(this.page==='Share tranches'){summary.setText(`${tranches.length} share tranches`);button(tools,'+ Add tranche',()=>this.plugin.trancheForm(),true);const totals=tranches.map(trancheTotals);const invalid=rec.issues.some(e=>e.startsWith(TRANCHES+'/')||e.includes('duplicate tranche ID'));const rows=tranches.map((t,i)=>[td=>recordLink(td,t.name||t.id,t.file,t.id),countLabel(t.issued),countLabel(t.cancelled),countLabel(totals[i].quantity),money(t.nominal),money(t.price),money(totals[i].pence),td=>recordMenu(td,[['Open tranche',()=>this.plugin.openMember(t.file)],['Edit tranche',()=>this.plugin.trancheForm(t)]],`Actions for ${t.name||t.id}`)]);rows.push(['Total',invalid?'—':countLabel(safeSum(tranches.map(t=>t.issued))),invalid?'—':countLabel(safeSum(tranches.map(t=>t.cancelled))),invalid?'—':countLabel(safeSum(totals.map(t=>t.quantity))),'','',invalid?'—':money(safeSum(totals.map(t=>t.pence))),'']);table(root,['Tranche','Issued','Cancelled','Outstanding','Nominal value per share','Issue price','Outstanding capital','Actions'],rows).addClass('csr-tranche-totals');}
 else if(this.page==='Transactions'){summary.setText(`${transactionRows(snapshot).length} transactions`);await this.plugin.showTransactions(root,tools,snapshot);}
 else if(this.page==='Reconciliation'){summary.setText(rec.ok?'Reconciled':reconciliationState(rec)==='unconfigured'?'Not yet configured':'Exceptions / incomplete register');this.plugin.showReconciliation(root,rec);}
 else if(this.page==='Data management'){root.addClass('csr-admin-body');const settings=this.plugin.journalSettings;const card=(title,desc,label,action)=>{const row=root.createDiv({cls:'csr-data-row'});const detail=row.createDiv();detail.createEl('h4',{text:title});detail.createEl('p',{text:desc,cls:'csr-muted'});if(label){const b=button(row,label,action);if(title==='Clear register')b.addClass('csr-danger-action');}};card('Backups',settings.lastBackupAt?'Last successful backup: '+timestampLabel(settings.lastBackupAt):'No backup recorded.','Create backup',()=>new BackupModal(this.plugin,false).open());card('Restore','Inspect and restore a previously saved backup.','Restore backup',()=>new BackupModal(this.plugin,true).open());const hasRecords=this.plugin.registerRecordFiles().length>0;if(!hasRecords)card('Demonstration data','Create fictional members and tranches in an empty register.','Generate data',()=>this.plugin.demoForm());else card('Clear register','Remove members, officers, share tranches and transactions after creating a recovery backup.','Clear register',()=>this.plugin.clearRegisterForm());}
 else {root.createEl('p',{text:'Export the share register as CSV (one row per holding, including members without holdings).'});button(tools,'Export officers CSV',()=>this.plugin.exportOfficersCSV());button(tools,'Export CSV',()=>this.plugin.exportCSV(),true);}
 if(reconciliationState(rec)==='error'&&rec.issues.length&&this.page!=='Reconciliation'&&!admin)root.createEl('p',{text:`${rec.issues.length} validation issue(s); see Reconciliation.`,cls:'csr-error'});root.scrollTop=oldScroll;
 }
}
const UPDATE_INTERVAL=24*60*60*1000;
const UPDATE_REPO='https://github.com/adamwarne/community-share-register';
const UPDATE_ENDPOINT='https://api.github.com/repos/adamwarne/community-share-register/releases/latest';
function stableVersion(v){return typeof v==='string'&&/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v)?v.split('.').map(Number):null;}
function newerVersion(candidate,installed){const a=stableVersion(candidate),b=stableVersion(installed);if(!a||!b)return false;for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];return false;}
function releaseVersion(release){
 if(!release||release.draft!==false||release.prerelease!==false||!stableVersion(release.tag_name)||!Array.isArray(release.assets)||!['main.js','manifest.json','styles.css'].every(name=>release.assets.some(a=>a?.name===name)))throw Error('No verified stable release found.');
 return release.tag_name;
}
function updateTime(v){return typeof v==='number'&&Number.isFinite(v)&&v>0?new Date(v).toLocaleString('en-GB'):'Never';}
// First-run setup enables the dedicated workspace only in a new empty vault.
function registerSettings(saved){
 const fresh=!saved||Object.keys(saved).length===0;
 return {maxTransactions:2000,maxBytes:1048576,protectManagedFiles:!fresh,dedicatedWorkspace:!fresh,archiveReviewYears:6,requireMembershipEvidence:false,requireAllocationEvidence:false,requireDisposalEvidence:true,autoUpdateChecks:true,...saved};
}
class MaintenanceTab extends PluginSettingTab{
 constructor(app,plugin){super(app,plugin);this.plugin=plugin;}
 async display(){const el=this.containerEl;el.empty();el.createEl('h2',{text:'Share Register settings'});const organisation=el.createDiv({cls:'csr-organisation-settings'});await this.plugin.renderOrganisationSettings(organisation);if(!el.isConnected)return;new Setting(el).setName('Workspace').setHeading();new Setting(el).setName('Remove default welcome note').setDesc('Optional clean-up for a new empty vault. Only an unchanged Obsidian Welcome.md is eligible; moves it to system Trash.').addButton(b=>b.setButtonText('Remove welcome note').onClick(async()=>{try{if(await this.plugin.removeDefaultWelcome())new Notice('Default welcome note moved to Trash.');else new Notice('No unchanged default welcome note in an otherwise empty vault.');}catch(e){new Notice(text(e.message||e));}}));new Setting(el).setName('Protect managed files').setDesc('Keep register documents in Reading view, hide native editing and destructive file actions, and block file-explorer dragging. A UI safeguard only.').addToggle(t=>t.setValue(this.plugin.journalSettings.protectManagedFiles!==false).onChange(async v=>{this.plugin.journalSettings.protectManagedFiles=v;this.plugin.enforceManagedReading();await this.plugin.saveData(this.plugin.journalSettings);}));new Setting(el).setName('Dedicated workspace').setDesc('Open the Share Register on startup, simplify the ribbon and keep native sidebars collapsed. Switch this off to restore the normal sidebar controls.').addToggle(t=>t.setValue(this.plugin.journalSettings.dedicatedWorkspace!==false).onChange(async v=>{this.plugin.journalSettings.dedicatedWorkspace=v;this.plugin.applyDedicatedRibbon();await this.plugin.saveData(this.plugin.journalSettings);if(v)await this.plugin.openRegisterPage('Members',undefined,undefined,undefined,{collapse:true,resetSearch:true});}));const updates=el.createDiv({cls:'csr-update-settings'});this.plugin.renderUpdateSettings(updates);new Setting(el).setName('Membership').setHeading();new Setting(el).setName('Archive review period (years)').setDesc('From the effective membership end date. Review only; no automatic deletion. Set according to your retention policy. Changes apply to future closures.').addButton(b=>b.setButtonText(String(this.plugin.journalSettings.archiveReviewYears??'Configure')).onClick(()=>{this.plugin.retentionForm(()=>this.display());}));new Setting(el).setName('Evidence requirements').setHeading();for(const [key,label,desc,fallback] of EVIDENCE_POLICIES)new Setting(el).setName(label).setDesc(desc).addToggle(t=>t.setValue(this.plugin.journalSettings[key]??fallback).onChange(async v=>{this.plugin.journalSettings[key]=v;await this.plugin.saveData(this.plugin.journalSettings);}));new Setting(el).setName('Maintenance & diagnostics').setHeading();el.createEl('p',{text:'Experimental register: completed events only. No payment execution or automated legal eligibility checks.',cls:'csr-muted'});new Setting(el).setName('Journal rollover').setDesc('Configure physical journal file limits.').addButton(b=>b.setButtonText('Journal settings').onClick(()=>this.plugin.journalSettingsForm()));new Setting(el).setName('Validate register').addButton(b=>b.setButtonText('Reconciliation').onClick(()=>this.plugin.openRegisterPage('Reconciliation')));new Setting(el).setName('Data management').setDesc('Backups, restoration and demonstration data.').addButton(b=>b.setButtonText('Data management').onClick(()=>this.plugin.openRegisterPage('Data management')));}
}
module.exports=class CommunityShareRegister extends Plugin{
 async onload(){const saved=await this.loadData();const fresh=!saved||Object.keys(saved).length===0;this.journalSettings=registerSettings(saved);this.transactionViewerState={query:'',type:'',tranche:'',from:'',to:'',size:50,page:0,expanded:''};this.busy=false;this.pending=false;this.installManagedFileProtection();this.installManagedReading();this.addSettingTab(new MaintenanceTab(this.app,this));this.registerView(VIEW,l=>new RegisterView(l,this));this.installRegisterRibbon();this.installReconciliationStatus();this.installUpdateChecks();this.registerMarkdownCodeBlockProcessor('csr-member',(_,el,ctx)=>{const f=this.app.vault.getAbstractFileByPath(ctx.sourcePath);if(f&&f.path.startsWith(MEMBERS+'/')){el.addClass('csr-member-card');ctx.addChild(new MemberCard(el,this,f));}});this.registerMarkdownCodeBlockProcessor('jsonl', (source,el,ctx)=>{const f=this.app.vault.getAbstractFileByPath(ctx.sourcePath);if(f&&f.path.startsWith(JOURNALS+'/')){el.addClass('csr-journal-card');ctx.addChild(new JournalCard(el,this,f,'part'));}else el.createEl('pre').createEl('code',{text:source});});this.registerMarkdownCodeBlockProcessor('csr-tranche',(_,el,ctx)=>{const f=this.app.vault.getAbstractFileByPath(ctx.sourcePath);if(f&&f.path.startsWith(TRANCHES+'/')){el.addClass('csr-tranche-card');ctx.addChild(new JournalCard(el,this,f,'tranche'));}});this.registerMarkdownPostProcessor((el,ctx)=>{if(ctx.sourcePath.startsWith(JOURNALS+'/')){for(const h of el.querySelectorAll('h1'))if(h.textContent.startsWith('Transaction journal — '))h.addClass('csr-journal-original-heading');return;}if(ctx.sourcePath.startsWith(MEMBERS+'/')){for(const h of el.querySelectorAll('h2'))if(h.textContent.trim()==='Notes'&&!h.closest('.csr-member-card'))h.addClass('csr-original-notes-heading');return;}if(!ctx.sourcePath.startsWith(TRANCHES+'/'))return;const heading=[...el.querySelectorAll('h1')].find(h=>h.textContent==='Share tranche');if(!heading)return;const f=this.app.vault.getAbstractFileByPath(ctx.sourcePath);if(!f||el.querySelector('.csr-tranche-card'))return;const card=el.createDiv({cls:'csr-tranche-card'});heading.replaceWith(card);ctx.addChild(new JournalCard(card,this,f,'tranche'));});const changed=f=>{if(this.isManagedPath(f?.path))this.schedule();};this.registerEvent(this.app.vault.on('create',changed));this.registerEvent(this.app.vault.on('modify',changed));this.registerEvent(this.app.vault.on('delete',changed));this.registerEvent(this.app.vault.on('rename',(f,old)=>{if(this.isManagedPath(f?.path)||this.isManagedPath(old))this.schedule();}));this.app.workspace.onLayoutReady(()=>{this.schedule();this.startWorkspace(fresh).catch(e=>new Notice('Share Register startup: '+text(e.message||e)));});}

 renderOfficers(root,tools,summary,snapshot,menu,view){
  const officers=snapshot.officers||[],issues=snapshot.officerIssues||[];
  const open=o=>{view.officerId=o.id;return view.render();};
  const selected=officers.find(o=>o.id===view.officerId);
  if(selected){this.renderOfficerDetail(root,tools,summary,selected,snapshot,menu,view);return;}
  view.officerId='';button(tools,'+ Add officer',()=>this.officerForm(),true);
  const filters=root.createDiv({cls:'csr-tools csr-member-search'}),input=filters.createEl('input',{attr:{type:'search',placeholder:'Search officers…','aria-label':'Search officers'}}),scope=filters.createEl('select',{attr:{'aria-label':'Role status'}});
  for(const [value,label] of [['current','Current officers'],['ended','Former officers'],['all','All officers']])scope.createEl('option',{text:label,attr:{value}});
  input.value=view.officerQuery||'';scope.value=view.officerScope||'current';
  if(issues.length){const warning=root.createDiv({cls:'csr-error'});warning.createEl('p',{text:'Officer records require attention ('+issues.length+').'});for(const issue of issues)warning.createEl('div',{text:issue});}
  const result=root.createDiv(),draw=()=>{result.empty();const q=input.value.trim().toLowerCase();
   const matching=officers.filter(o=>{const current=o.appointments.some(a=>!a.ended);return (scope.value==='all'||(scope.value==='ended'?!current:current))&&[o.name,o.memberId,o.contact.email,...o.appointments.map(a=>a.office)].join(' ').toLowerCase().includes(q);});
   const rows=matching.map(o=>{const current=o.appointments.filter(a=>!a.ended);return [td=>{const link=td.createEl('a',{text:o.name,attr:{href:'#'}});link.onclick=e=>{e.preventDefault();open(o);};td.createDiv({cls:'csr-muted csr-record-id',text:o.memberId?'Linked member':'Non-member'});},current.map(a=>a.office).join(', ')||'—',o.contact.email,current.length?'Current':'Former',td=>menu(td,[['View officer',()=>open(o)],['Edit contact details',()=>this.officerForm(o)],['Add role',()=>this.officerAppointmentForm(o)]],'Actions for '+o.name)];});
   summary.setText(matching.length+' of '+officers.length+' officers');if(rows.length){const grid=table(result,['Officer','Current roles','Email','Status','Actions'],rows);clickableMemberRows(grid,matching,open);}else result.createEl('p',{text:'No matching officers.',cls:'csr-muted'});};
  input.oninput=()=>{view.officerQuery=input.value;draw();};scope.onchange=()=>{view.officerScope=scope.value;draw();};draw();
 }
 renderOfficerDetail(root,tools,summary,o,snapshot,menu,view){
  const detail=root.createDiv({cls:'csr-officer-detail'});
  const back=button(detail,'‹ Officers',()=>{view.officerId='';return view.render();});back.addClass('csr-officer-back','csr-section-action');
  const top=detail.createDiv({cls:'csr-officer-title'});top.createEl('h1',{text:o.name});
  const member=snapshot.members.find(m=>m.id===o.memberId);
  const identity=top.createDiv({cls:'csr-muted csr-officer-identity'});
  if(member){identity.createSpan({text:'Linked member · '});const a=identity.createEl('a',{text:member.id,attr:{href:'#'}});a.onclick=e=>{e.preventDefault();this.openMember(member.file);};if(o.mode==='member')identity.createSpan({text:' · Using member contact details'});}
  else identity.setText(o.memberId?'Unresolved member':'Non-member');
  if(o.issues.length)for(const issue of o.issues)detail.createEl('p',{text:issue,cls:'csr-error'});
  const heading=(parent,title,action,fn)=>{const h=parent.createDiv({cls:'csr-section-heading'});h.createEl('h2',{text:title});sectionAction(h,action,fn);};
  const contacts=detail.createDiv({cls:'csr-officer-contact-panel'});heading(contacts,'Contact details','Edit',()=>this.officerForm(o));
  const contactGrid=contacts.createDiv({cls:'csr-officer-contact-grid'});
  const address=contactGrid.createDiv({cls:'csr-officer-address'});address.createDiv({text:'Address',cls:'csr-muted csr-officer-label'});
  const postal=[o.contact.address_line_1,o.contact.address_line_2,o.contact.postal_code].filter(Boolean);if(postal.length)for(const value of postal)address.createDiv({text:value});else address.createDiv({text:'—',cls:'csr-muted'});
  const comms=contactGrid.createDiv({cls:'csr-officer-comms'});
  for(const [key,label] of [['email','Email'],['phone','Phone']]){const group=comms.createDiv();group.createDiv({text:label,cls:'csr-muted csr-officer-label'});if(key==='email'&&o.contact.email)group.createEl('a',{text:o.contact.email,attr:{href:'mailto:'+o.contact.email}});else group.createDiv({text:o.contact[key]||'—',cls:!o.contact[key]?'csr-muted':''});}
  const history=detail.createDiv({cls:'csr-officer-history'});heading(history,'Roles','Add role',()=>this.officerAppointmentForm(o));
  const roles=[...o.appointments].sort((a,b)=>Number(!!a.ended)-Number(!!b.ended)||b.appointed.localeCompare(a.appointed));
  const grid=table(history,['Role','Start date','End date','Status','Actions'],roles.map(a=>[td=>{td.createDiv({text:a.office});if(a.reference)td.createDiv({cls:'csr-muted csr-record-id',text:'Reference: '+a.reference});if(a.end_reference)td.createDiv({cls:'csr-muted csr-record-id',text:'End reference: '+a.end_reference});},dateLabel(a.appointed),a.ended?dateLabel(a.ended):'—',td=>td.createSpan({text:a.ended?'Ended':'Current',cls:a.ended?'csr-muted':''}),td=>menu(td,[['Edit role',()=>this.officerAppointmentForm(o,a)],...(!a.ended?[['End role',()=>this.officerAppointmentForm(o,a,true)]]:[])],'Actions for '+a.office)]));
  grid.addClass('csr-officer-roles');
  summary.setText(roles.filter(a=>!a.ended).length+' current roles · '+roles.length+' recorded');
 }

 async officerForm(old){
  this.redactionGuard();const s=await this.snapshot(),o=old?s.officers.find(x=>x.id===old.id):null;if(old&&!o)throw Error('Officer record no longer available.');
  const candidates=s.members.filter(m=>!s.officers.some(x=>x.id!==o?.id&&x.memberId===m.id));
  const linked=v=>v.kind==='member',separate=v=>!linked(v)||v.mode==='separate';
  const defs=[field('kind','Officer type',o?.memberId?'member':'other',{radio:[['other','Other person'],['member','Existing member']]}),field('member_id','Existing member',o?.memberId||'',{members:candidates,when:linked}),field('name','Officer name',o?.raw.name||'',{when:v=>!linked(v)}),field('mode','Contact details',o?.mode||'member',{radio:[['member','Use member contact details'],['separate','Separate contact details']],when:linked}),...contactFields(o?.raw||{}, {when:separate}),...(!o?roleFields().map(d=>({...d,roleField:true})):[])];
  new Form(this,o?'Edit officer details':'Add officer',defs,v=>this.saveOfficer(o,v),null,true,'Save',o?'officer-edit':'officer').open();
 }
 async saveOfficer(old,v){return this.locked(async()=>{
  const s=await this.snapshot(),current=old?s.officers.find(o=>o.id===old.id):null;
  if(old&&(!current||JSON.stringify(current.raw)!==JSON.stringify(old.raw)))throw Error('Officer record has changed. Reopen the form.');
  const memberId=v.kind==='member'?text(v.member_id):'',m=s.members.filter(x=>x.id===memberId);
  if(v.kind==='member'&&(m.length!==1||s.officers.some(o=>o.memberId===memberId&&o.id!==old?.id)))throw Error('Select an existing member not already linked to an officer.');
  const mode=memberId&&v.mode==='member'?'member':'separate';
  if(mode==='member'&&m[0].representative)throw Error('A representative is recorded for this member. Enter separate officer contact details.');
  const name=memberId?'':text(v.name).trim();if(!memberId&&!name)throw Error('Enter the officer name.');
  const contact=mode==='member'?contactDetails():Object.fromEntries(Object.entries(contactDetails(v)).map(([k,val])=>[k,val.trim()]));
  const id=old?.id||'OFF-'+crypto.randomUUID(),p={record_type:'officer',schema_version:1,officer_id:id,member_id:memberId,name,contact_mode:mode,...contact,...(current?Object.fromEntries(['email_notices_accepted','email_notice_address','email_notice_purpose'].filter(k=>Object.prototype.hasOwnProperty.call(current.raw,k)).map(k=>[k,current.raw[k]])):{}),appointments:current?.appointments||[officerAppointment(v)]};
  const f={path:OFFICERS+'/'+id+'.md'},validated=officerRecord(p,f,s.members);if(validated.issues.length)throw Error(validated.issues.join(' '));
  if(current)await this.change(current.file,raw=>{if(JSON.stringify(raw)!==JSON.stringify(current.raw))throw Error('Officer record has changed. Reopen the form.');Object.assign(raw,p);});else await this.create(OFFICERS,id,p,'# Officer record');
 });}
 async officerAppointmentForm(o,a,end=false){
  this.redactionGuard();const defs=end?[field('ended','End date (YYYY-MM-DD)',today()),field('end_reference','End reference (optional)')]:roleFields(a);
  new Form(this,end?'End role':a?'Edit role':'Add role',defs,v=>this.saveOfficerAppointment(o,a,v,end),null,true,end?'End role':'Save','officer-role').open();
 }
 async saveOfficerAppointment(o,a,v,end=false){return this.locked(async()=>{
  const s=await this.snapshot(),current=s.officers.find(x=>x.id===o.id);if(!current||JSON.stringify(current.raw)!==JSON.stringify(o.raw))throw Error('Officer record has changed. Reopen the form.');
  if(end&&(!a||a.ended||!v.ended))throw Error('Enter an end date for a current appointment.');
  if(a?.ended&&!v.ended&&!end)throw Error('An ended appointment cannot be reopened. Add a new appointment.');
  const next=officerAppointment(end?{...a,ended:v.ended,end_reference:v.end_reference}:v,a);
  if(current.appointments.some(x=>x.id!==next.id&&x.office.toLowerCase()===next.office.toLowerCase()&&(!x.ended||x.ended>=next.appointed)&&(!next.ended||next.ended>=x.appointed)))throw Error('An overlapping appointment for this office already exists.');
  await this.change(current.file,raw=>{if(JSON.stringify(raw)!==JSON.stringify(current.raw))throw Error('Officer record has changed. Reopen the form.');raw.appointments=a?raw.appointments.map(x=>x.id===a.id?next:x):[...raw.appointments,next];});
 });}
 async exportOfficersCSV(){this.redactionGuard();const s=await this.snapshot();this.redactionGuard();if(s.officerIssues.length)throw Error('Resolve officer record issues before exporting.');const rows=[['Officer ID','Member ID','Name','Address line 1','Address line 2','Post / ZIP code','Email','Phone','Electronic notice purposes','Office held','Appointed','Ended','Appointment reference','End reference','Accepts formal notices by email','Notice email']];for(const o of s.officers)for(const a of o.appointments)rows.push([o.id,o.memberId,o.name,o.contact.address_line_1,o.contact.address_line_2,o.contact.postal_code,o.contact.email,o.contact.phone,o.notice,a.office,a.appointed,a.ended,a.reference,a.end_reference,o.noticeDetails.accepted?'Yes':'No',o.noticeDetails.accepted?o.noticeDetails.email:'']);await this.saveCSV('Officers',rows.map(r=>r.map(csv).join(',')).join('\r\n')+'\r\n');}
 async redactedOfficers(){const members=[];for(const f of this.app.vault.getMarkdownFiles()){if(f.path.startsWith(MEMBERS+'/'))try{const p=await this.read(f);if(p.record_type==='shareholder'&&p.schema_version===1)members.push(fields(p,f));}catch(e){}}
  const data=await loadOfficerRecords(this,members);return {rows:officerInspection(data.officers),unreadable:data.officerIssues.length};}
 async redactedMembers(){
  const rows=[];let unreadable=0;
  for(const f of this.app.vault.getMarkdownFiles()){
   if(!f.path.startsWith(MEMBERS+'/'))continue;
   try{const p=await this.read(f);if(p.record_type!=='shareholder'||p.schema_version!==1)throw Error('Invalid member');rows.push(projectRedactedMember(p));}
   catch(e){unreadable++;}
  }
  return {rows,unreadable};
 }
 redactionGuard(){if(this.redactionSession?.active)throw Error('Exit Redacted view before using the full register.');}
 openRedactedView(){
  if(this.stopped||this.redactionSession)return;
  if(this.txBusy)throw Error('Wait for the register update to finish.');
  const dialog=document.createElement('dialog');dialog.className='csr-redacted-dialog';dialog.setAttribute('aria-label','Redacted view');
  const session={dialog,active:false,pin:null,closed:false};this.redactionSession=session;
  const close=()=>this.closeRedactedView();
  const guard=e=>{
   if(!session.active)return;
   // Prevent Obsidian's common command shortcuts while inspecting.
   if(e.key==='Escape'||e.metaKey||e.ctrlKey||e.altKey||e.key==='F12'){
    if((e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&['c','a'].includes(e.key.toLowerCase())&&dialog.contains(e.target))return;
    e.preventDefault();e.stopImmediatePropagation();
   }
  };
  session.guard=guard;
  window.addEventListener('keydown',guard,true);
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!session.active)close();});
  dialog.addEventListener('close',()=>{if(!session.closed&&this.redactionSession===session)close();});
  document.body.appendChild(dialog);
  try{dialog.showModal();}catch(e){close();throw Error('Unable to open Redacted view in this window.');}
  const setup=dialog.createDiv({cls:'csr-redaction-setup'});setup.createEl('h2',{text:'Redacted view'});
  setup.createEl('p',{text:'Set a temporary PIN to return to the full register. Use this mode for supervised inspection.'});
  const pinInput=(label,parent=setup)=>{
   const wrapper=parent.createEl('label',{cls:'csr-redaction-field'});wrapper.createSpan({text:label});
   return wrapper.createEl('input',{attr:{type:'password',inputmode:'numeric',autocomplete:'off',maxlength:'12','aria-label':label}});
  };
  const pin=pinInput('Temporary PIN (4–12 digits)'),confirm=pinInput('Confirm PIN');
  const err=setup.createDiv({cls:'csr-error',attr:{role:'alert'}}),actions=setup.createDiv({cls:'csr-redaction-buttons'});
  const start=async()=>{
   if(session.active||session.closed)return;
   if(!/^\d{4,12}$/.test(pin.value)||pin.value!==confirm.value){err.setText('Enter matching PINs of 4–12 digits.');return;}
   if(this.txBusy){err.setText('Wait for the register update to finish.');return;}
   session.pin=pin.value;session.active=true;pin.value='';confirm.value='';
   document.body.classList.add('csr-redacted-active');
   dialog.classList.add('csr-redaction-full');dialog.empty();
   const header=dialog.createDiv({cls:'csr-redaction-header'});
   const title=header.createDiv();const heading=title.createEl('h2',{text:DEFAULT_REGISTER_TITLE});this.registerTitle().then(v=>{if(!session.closed)heading.setText(v);});title.createSpan({text:'Redacted view · Read only',cls:'csr-redaction-banner'});
   const exit=button(header,'Exit redacted view',()=>showExit());exit.classList.add('csr-redaction-exit');
   const unlock=dialog.createDiv({cls:'csr-redaction-unlock'});unlock.hidden=true;
   const body=dialog.createDiv({cls:'csr-redaction-body'});
   body.createEl('h3',{text:'Members'});
   const filters=body.createDiv({cls:'csr-tools csr-member-search'});const input=filters.createEl('input',{attr:{type:'search',placeholder:'Search visible member information…','aria-label':'Search visible member information'}});
   const summary=body.createDiv({cls:'csr-muted',attr:{'aria-live':'polite'}});
   const results=body.createDiv();summary.setText('Loading register…');
   function showExit(){
    if(!unlock.hidden)return;
    unlock.hidden=false;unlock.empty();const check=pinInput('Enter temporary PIN',unlock);
    const error=unlock.createDiv({cls:'csr-error',attr:{role:'alert'}}),controls=unlock.createDiv({cls:'csr-redaction-buttons'});
    const verify=()=>{if(check.value===session.pin){check.value='';close();}else{check.value='';error.setText('Incorrect PIN.');check.focus();}};
    button(controls,'Cancel',()=>{check.value='';unlock.empty();unlock.hidden=true;exit.focus();});
    button(controls,'Unlock',verify,true);check.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();verify();}});check.focus();
   }
   try{
    const data=await this.redactedMembers();if(session.closed)return;
    if(data.unreadable)body.createEl('p',{text:'Some member records could not be read. This inspection view may be incomplete.',cls:'csr-error'});
    const draw=()=>{results.empty();const n=renderRedactedRows(results,data.rows,input.value);summary.setText(n+' of '+data.rows.length+' members');};
    input.oninput=draw;draw();const officers=await this.redactedOfficers();if(session.closed)return;if(officers.rows.length||officers.unreadable){body.createEl('h3',{text:'Officers'});const noticeColumns=officers.rows.some(r=>r[5]&&r[5]!==REDACTED);table(body,['Officer','Postal address','Role','Start date','End date',...(noticeColumns?['Notice email','Notice purposes']:[])],officers.rows.map(r=>(noticeColumns?r:r.slice(0,5)).map(redactedCell)));if(officers.unreadable)body.createEl('p',{text:'Some officer information is unavailable. This inspection view may be incomplete.',cls:'csr-error'});}input.focus();
   }catch(e){if(!session.closed)summary.setText('Unable to read the register. Exit and retry.');}
  };
  button(actions,'Cancel',close);button(actions,'Enter redacted view',start,true);
  confirm.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();start();}});pin.focus();
 }
 closeRedactedView(){
  const s=this.redactionSession;if(!s)return;
  s.closed=true;s.pin=null;window.removeEventListener('keydown',s.guard,true);
  document.body.classList.remove('csr-redacted-active');
  if(s.dialog.open)s.dialog.close();s.dialog.empty();s.dialog.remove();this.redactionSession=null;this.schedule();
 }

 installRegisterRibbon(){
  const home=()=>this.openRegisterPage('Members',undefined,undefined,undefined,{collapse:true,resetSearch:true});
  const appearance=()=>this.openNativeSettings('appearance','Appearance');
  const settings=()=>this.openNativeSettings(this.manifest.id,'Community Share Register');
  this.registerRibbonIcons=[];
  this.ribbonActions=[['users','Open Share Register',home],['eye-off','Redacted view',()=>this.openRedactedView()],['database','Data management',()=>this.openRegisterPage('Data management')],['palette','Appearance',appearance],['settings','Share Register settings',settings],['arrow-left-right','Switch vault',e=>this.switchVault(e)]];
  for(const [icon,label,action] of this.ribbonActions){
   const el=this.addRibbonIcon(icon,label,e=>{try{Promise.resolve(action(e)).catch(err=>new Notice(text(err.message||err)));}catch(err){new Notice(text(err.message||err));}});
   el?.classList.add('csr-ribbon-action','csr-ribbon-'+icon);if(el)this.registerRibbonIcons.push(el);
  }
  this.addCommand({id:'open-register',name:'Open Share Register',callback:home});
  this.addCommand({id:'open-appearance',name:'Open Appearance settings',callback:appearance});
  this.addCommand({id:'open-register-settings',name:'Open Share Register settings',callback:settings});
  this.addCommand({id:'data-management',name:'Open Data management',callback:()=>this.openRegisterPage('Data management')});
  this.addCommand({id:'redacted-view',name:'Open Redacted view',callback:()=>this.openRedactedView()});
  this.addCommand({id:'switch-vault',name:'Switch vault',callback:()=>{try{this.switchVault();}catch(e){new Notice(text(e.message||e));}}});
  this.applyDedicatedRibbon();
  if(typeof MutationObserver==='function'&&document.body){const observer=new MutationObserver(records=>{if(records.some(r=>r.target?.closest?.('.workspace-ribbon,.side-dock-actions,.ribbon-actions')||(this.registerRibbonIcons||[]).some(e=>r.target===e.parentElement)||[...r.addedNodes,...r.removedNodes].some(n=>n.matches?.('.workspace-ribbon,.side-dock-actions,.ribbon-actions,.side-dock-ribbon-action')||n.querySelector?.('.workspace-ribbon,.side-dock-actions,.ribbon-actions,.side-dock-ribbon-action'))))this.markNativeRibbonActions();});observer.observe(document.body,{childList:true,subtree:true});this.register?.(()=>observer.disconnect());}
  this.app.workspace?.onLayoutReady?.(()=>{if(this.stopped)return;this.dedicatedLayoutReady=true;this.applyDedicatedRibbon();});
  if(this.app.workspace?.on)this.registerEvent(this.app.workspace.on('layout-change',()=>{if(this.dedicatedLayoutReady){this.mountDedicatedRail();this.collapseDedicatedSidebars(true);}}));
 }
 switchVault(event){
  this.redactionGuard();
  // The Vault profile opens the compact native menu; Open another vault opens
  // the manager instead. Anchor the real control to the ribbon for this click
  // because the left sidebar is normally collapsed in dedicated mode.
  const anchor=this.dedicatedRail?.querySelector?.('.csr-ribbon-arrow-left-right')||this.registerRibbonIcons?.find(el=>el.classList.contains('csr-ribbon-arrow-left-right'));
  const doc=anchor?.ownerDocument||globalThis.document;
  const profile=doc?.querySelector?.('.workspace-sidedock-vault-profile');
  const trigger=profile?.querySelector?.('.workspace-drawer-vault-switcher');
  if(trigger&&anchor?.getBoundingClientRect&&profile.parentNode&&doc.body){
   const rect=anchor.getBoundingClientRect(), parent=profile.parentNode, next=profile.nextSibling;
   const view=doc.defaultView;
   if(view?.MouseEvent&&rect.width>0&&rect.height>0){
    const originalStyle=profile.getAttribute('style'), originalTriggerStyle=trigger.getAttribute('style');
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    try{
     profile.classList.add('csr-vault-menu-anchor');
     Object.assign(profile.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
     doc.body.appendChild(profile);
     trigger.dispatchEvent(new view.MouseEvent('click',{bubbles:true,cancelable:true,view,button:0,clientX:x,clientY:y,screenX:event?.screenX??(view.screenX+x),screenY:event?.screenY??(view.screenY+y)}));
     return;
    }finally{
     profile.classList.remove('csr-vault-menu-anchor');
     if(originalStyle===null)profile.removeAttribute('style');else profile.setAttribute('style',originalStyle);
     if(originalTriggerStyle===null)trigger.removeAttribute('style');else trigger.setAttribute('style',originalTriggerStyle);
     if(next?.parentNode===parent)parent.insertBefore(profile,next);else parent.appendChild(profile);
    }
   }
  }
  // On older versions or themes without the profile control, prefer Obsidian's
  // quick vault selection command. Do not silently open the full manager.
  const commands=this.app.commands;
  const quick=(commands?.listCommands?.()||[]).find(c=>c.id?.startsWith('app:')&&/^change vault(?:\.{3}|…)?$/i.test(c.name||''));
  if(quick&&commands.executeCommandById?.(quick.id))return;
  new Notice('Quick vault selector unavailable. Open another vault from Obsidian’s command palette.');
 }
 markNativeRibbonActions(){
  if(this.stopped)return;
  const own=(this.registerRibbonIcons||[]).filter(e=>e.isConnected!==false),candidates=new Set(document.querySelectorAll?.('.side-dock-ribbon-action,.side-dock-actions .clickable-icon,.ribbon-actions .clickable-icon')||[]);
  if(!own.length){for(const el of candidates)el.classList.remove('csr-native-ribbon-action');return;}
  // Discover the actual sibling group from our own registered elements, even
  // on themes whose ribbon container uses a different class.
  for(const icon of own){const parent=icon.parentElement;if(!parent)continue;if(own.filter(e=>e.parentElement===parent).length>1||parent.matches?.('.side-dock-actions,.ribbon-actions'))for(const sibling of parent.children)if(sibling.matches?.('.clickable-icon,.side-dock-ribbon-action,button,[role=button],[aria-label]'))candidates.add(sibling);}
  // Obsidian may restore a custom ribbon order after layout load.
  if(this.journalSettings.dedicatedWorkspace!==false){
   for(const parent of new Set(own.map(e=>e.parentElement).filter(Boolean))){
    const desired=own.filter(e=>e.parentElement===parent),actual=Array.from(parent.children).filter(e=>desired.includes(e));
    if(desired.length>1&&actual.some((e,i)=>e!==desired[i])&&typeof parent.appendChild==='function')for(const e of desired)parent.appendChild(e);
   }
  }
  for(const el of candidates){if(own.some(icon=>icon===el||el.contains?.(icon)||icon.contains?.(el)))el.classList.remove('csr-native-ribbon-action');else el.classList.add('csr-native-ribbon-action');}
 }
 applyDedicatedRibbon(){
  document.body.classList.toggle('csr-dedicated-workspace',!this.stopped&&this.journalSettings.dedicatedWorkspace!==false);this.markNativeRibbonActions();
  if(this.dedicatedLayoutReady){this.mountDedicatedRail();this.collapseDedicatedSidebars();}
 }
  // The native ribbon is off by default in new Obsidian vaults. Own the
  // dedicated toolbar, not the host's preference or private configuration.
  mountDedicatedRail(){
   const enabled=!this.stopped&&this.journalSettings.dedicatedWorkspace!==false;
   if(!enabled){this.removeDedicatedRail();return;}
   const workspace=this.app.workspace?.containerEl;
   const root=workspace?.matches?.('.workspace')?workspace:document.querySelector?.('.workspace');
   if(!root?.prepend||!root.ownerDocument?.createElement||!this.ribbonActions?.length)return;
   if(this.dedicatedRail?.parentElement===root)return;
   this.removeDedicatedRail();
   const rail=root.ownerDocument.createElement('nav');rail.className='csr-dedicated-rail';rail.setAttribute('aria-label','Share Register tools');
   for(const [icon,label,action] of this.ribbonActions){
    const button=rail.ownerDocument.createElement('button');button.type='button';button.className='csr-rail-button csr-ribbon-'+icon;button.setAttribute('aria-label',label);button.title=label;setIcon(button,icon);
    button.addEventListener('click',e=>{try{Promise.resolve(action(e)).catch(err=>new Notice(text(err.message||err)));}catch(err){new Notice(text(err.message||err));}});
    rail.appendChild(button);
   }
   root.prepend(rail);this.dedicatedRail=rail;document.body.classList.add('csr-owned-rail');
  }
  removeDedicatedRail(){this.dedicatedRail?.remove();this.dedicatedRail=null;document.body?.classList.remove('csr-owned-rail');}
  collapseDedicatedSidebars(knownOpenOnly=false){
  if(this.stopped||this.journalSettings.dedicatedWorkspace===false||this.collapsingDedicatedSidebars)return;
  this.collapsingDedicatedSidebars=true;
  try{for(const split of [this.app.workspace?.leftSplit,this.app.workspace?.rightSplit]){if(!split||split.collapsed===true||(knownOpenOnly&&split.collapsed!==false))continue;split.collapse?.();}}finally{this.collapsingDedicatedSidebars=false;}
 }
  installUpdateChecks(){
   const item=this.addStatusBarItem();item.addClass('csr-update-status');item.setAttr('role','button');item.setAttr('tabindex','0');item.setAttr('aria-label','Software update available');
   setIcon(item.createSpan({cls:'csr-update-icon'}),'arrow-down-circle');item.createSpan({text:'Update available'});this.updateStatus=item;
   const open=()=>{if(!this.redactionSession?.active)this.showUpdateDialog();};
   item.addEventListener('click',open);item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});this.refreshUpdateStatus();
   this.addCommand({id:'check-software-updates',name:'Check for software updates',callback:()=>{if(!this.redactionSession?.active)this.checkForUpdates(true);}});
   this.addCommand({id:'open-plugin-updates',name:'Open plugin updates',callback:()=>{if(!this.redactionSession?.active)this.openPluginUpdates();}});
   // Check in the background after layout; retries are throttled even when offline.
   const check=()=>{if(!this.stopped&&!this.redactionSession?.active&&this.journalSettings.autoUpdateChecks!==false)this.checkForUpdates(false);};
   this.app.workspace.onLayoutReady(check);this.registerInterval(window.setInterval(check,60*60*1000));
  }
  availableUpdate(){const version=this.journalSettings.updateLatestVersion;return newerVersion(version,this.manifest.version)?version:null;}
  refreshUpdateStatus(){this.updateStatus?.setAttr('data-available',this.availableUpdate()?'true':'false');}
  async checkForUpdates(manual=false){
   if(this.stopped||this.redactionSession?.active)return null;
   if(!manual&&(this.journalSettings.autoUpdateChecks===false||Date.now()-(this.journalSettings.updateLastAttemptAt||0)<UPDATE_INTERVAL))return null;
   if(this.updateInFlight){if(manual)new Notice('An update check is already in progress.');return null;}
   this.updateInFlight=true;this.journalSettings.updateLastAttemptAt=Date.now();let timer;
   try{
    const response=await Promise.race([requestUrl({url:UPDATE_ENDPOINT,method:'GET',headers:{Accept:'application/vnd.github+json'},throw:false}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Update check timed out.')),15000);})]);
    if(response.status!==200)throw Error('Release service unavailable.');
    const version=releaseVersion(response.json);
    if(this.stopped)return null;
    this.journalSettings.updateLatestVersion=version;this.journalSettings.updateLastCheckedAt=Date.now();this.updateCheckFailed=false;
    this.refreshUpdateStatus();
    if(manual&&!this.redactionSession?.active){if(this.availableUpdate())this.showUpdateDialog();else new Notice('Community Share Register is up to date.');}
    return version;
   }catch(e){
    if(!this.stopped){this.updateCheckFailed=true;if(manual&&!this.redactionSession?.active)new Notice('Could not check for updates. Try again when online.');}
    return null;
   }finally{
    clearTimeout(timer);this.updateInFlight=false;
    if(!this.stopped)try{await this.saveData(this.journalSettings);}catch(e){if(manual)new Notice('Could not save update check settings.');}
   }
  }
  openPluginUpdates(){return this.openNativeSettings('community-plugins','Community plugins');}
  showUpdateDialog(){
   this.redactionGuard();const latest=this.availableUpdate();if(!latest)return;
   const modal=new Modal(this.app);
   modal.onOpen=()=>{
    modal.titleEl.setText('Software update available');
    new Setting(modal.contentEl).setName('Installed version').controlEl.createSpan({text:this.manifest.version});
    new Setting(modal.contentEl).setName('Available version').controlEl.createSpan({text:latest});
    modal.contentEl.createEl('p',{text:'In Community plugins, select Check for updates, then Update next to Community Share Register. Obsidian handles compatibility and installation.'});
    modal.contentEl.createEl('a',{text:'What’s changed',href:UPDATE_REPO+'/blob/'+latest+'/CHANGELOG.md',cls:'external-link',attr:{target:'_blank',rel:'noopener noreferrer'}});
    new Setting(modal.contentEl).addButton(b=>b.setButtonText('Later').onClick(()=>modal.close())).addButton(b=>b.setButtonText('Go to updates').setCta().onClick(async()=>{modal.close();await this.openPluginUpdates();}));
   };
   modal.onClose=()=>modal.contentEl.empty();modal.open();
  }
  renderUpdateSettings(el){
   el.empty();new Setting(el).setName('Software updates').setHeading();
   new Setting(el).setName('Installed version').controlEl.createSpan({text:this.manifest.version});
   new Setting(el).setName('Automatically check for updates').setDesc('Checks public GitHub release information once a day. No register data is sent. The register works offline.').addToggle(t=>t.setValue(this.journalSettings.autoUpdateChecks!==false).onChange(async v=>{this.journalSettings.autoUpdateChecks=v;await this.saveData(this.journalSettings);if(v){await this.checkForUpdates(false);if(el.isConnected)this.renderUpdateSettings(el);}}));
   const last=this.journalSettings.updateLastCheckedAt;
   new Setting(el).setName('Last checked').setDesc(this.updateCheckFailed?'Last attempt unsuccessful. Try again when online.':this.availableUpdate()?'Version '+this.availableUpdate()+' is available.':'').controlEl.createSpan({text:updateTime(last)});
   new Setting(el).setName('Check for updates').addButton(b=>b.setButtonText('Check now').onClick(async()=>{b.setDisabled(true);try{await this.checkForUpdates(true);}finally{if(el.isConnected)this.renderUpdateSettings(el);}})).addButton(b=>b.setButtonText('Go to updates').onClick(()=>this.openPluginUpdates()));
   new Setting(el).setName('Release history').controlEl.createEl('a',{text:'View releases',href:UPDATE_REPO+'/releases',cls:'external-link',attr:{target:'_blank',rel:'noopener noreferrer'}});
  }
  installReconciliationStatus(){
  const disposal=this.addStatusBarItem();disposal.addClass('csr-disposal-status');disposal.setAttr('role','button');disposal.setAttr('tabindex','0');disposal.setAttr('aria-live','polite');disposal.setAttr('aria-label','Open outstanding membership disposals');
  this.disposalStatus=disposal;this.disposalLabel=disposal.createSpan({cls:'csr-status-label'});disposal.createSpan({cls:'csr-status-dot',attr:{'aria-hidden':'true'}});
  const openDisposals=()=>{if(this.redactionSession?.active)return;this.openRegisterPage('Reconciliation',undefined,undefined,undefined,{disposals:true}).catch(e=>new Notice(text(e.message||e)));};
  disposal.addEventListener('click',openDisposals);disposal.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openDisposals();}});this.setDisposalStatus(0);
  const item=this.addStatusBarItem();item.addClass('csr-reconciliation-status');item.setAttr('role','button');item.setAttr('tabindex','0');item.setAttr('aria-label','Open Reconciliation');item.setAttr('aria-live','polite');
  this.reconciliationStatus=item;this.reconciliationLabel=item.createSpan({cls:'csr-status-label'});item.createSpan({cls:'csr-status-dot',attr:{'aria-hidden':'true'}});
  const open=()=>{if(this.redactionSession?.active)return;this.openRegisterPage('Reconciliation').catch(e=>new Notice(text(e.message||e)));};
  item.addEventListener('click',open);item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
  this.setReconciliationStatus('unknown');
  const membership=this.addStatusBarItem();membership.addClass('csr-membership-status');membership.setAttr('role','button');membership.setAttr('tabindex','0');membership.setAttr('aria-live','polite');membership.setAttr('aria-label','Open membership exceptions');
  this.membershipStatus=membership;this.membershipLabel=membership.createSpan({cls:'csr-status-label'});membership.createSpan({cls:'csr-status-dot',attr:{'aria-hidden':'true'}});
  const openMembership=()=>{if(this.redactionSession?.active)return;this.openRegisterPage('Reconciliation',undefined,undefined,undefined,{membershipExceptions:true}).catch(e=>new Notice(text(e.message||e)));};
  membership.addEventListener('click',openMembership);membership.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openMembership();}});this.setMembershipStatus(0);
 }
 setMembershipStatus(count){if(!this.membershipStatus)return;const n=Number.isSafeInteger(count)&&count>0?count:0;this.membershipStatus.setAttr('data-pending',n?'true':'false');this.membershipLabel.setText(n?n+' membership '+(n===1?'exception':'exceptions'):'');}
 setDisposalStatus(count){if(!this.disposalStatus)return;const n=Number.isSafeInteger(count)&&count>0?count:0;this.disposalStatus.setAttr('data-pending',n?'true':'false');this.disposalLabel.setText(n?n+' '+(n===1?'member':'members')+' awaiting disposal':'');}
 setReconciliationStatus(state){if(!this.reconciliationStatus)return;this.reconciliationStatus.setAttr('data-state',state);this.reconciliationLabel.setText({ok:'Reconciled',error:'Reconciliation required',unknown:'Not reconciled',unconfigured:'Not yet configured',checking:'Checking reconciliation…'}[state]||'Not reconciled');}
 async openNativeSettings(id,label){
  this.redactionGuard();
  // Obsidian currently exposes this dialog navigation via its internal API.
  // Keep ordinary Settings and command-palette access available if it changes.
  const setting=this.app.setting;
  try{
   if(typeof setting?.open!=='function')throw Error('Settings dialog unavailable');
   await setting.open();
   if(typeof setting.openTabById!=='function')throw Error('Settings navigation unavailable');
   await setting.openTabById(id);
  }catch(e){
   new Notice('Open Obsidian Settings and select '+label+' manually.',8000);
  }
 }
 async startWorkspace(fresh){
  if(fresh){const opened=await this.initialSetup();if(opened)return;}
  if(!this.stopped&&this.journalSettings.dedicatedWorkspace!==false)await this.openRegisterPage('Members',undefined,undefined,undefined,{collapse:true,resetSearch:true});
 }
 async initialSetup(){
  if(this.stopped||this.journalSettings.initialSetupComplete)return false;
  const vault=this.app.vault,workspace=this.app.workspace;
  const files=typeof vault.getFiles==='function'?vault.getFiles():vault.getMarkdownFiles();
  const welcome=files.find(f=>f.path==='Welcome.md');
  // Do not change any existing workspace with user-created content, including attachments.
  const empty=files.every(f=>f.path==='Welcome.md')&&(!welcome||defaultWelcome(await vault.read(welcome)));
  if(this.stopped)return false;
  this.journalSettings.initialSetupComplete=true;
  if(empty)this.journalSettings.dedicatedWorkspace=true;
  await this.saveData(this.journalSettings);
  if(!empty){
   new Notice('Share Register: open it from the command palette. Enable Dedicated workspace and Protect managed files in Share Register settings if desired.',12000);
   return false;
  }
  this.applyDedicatedRibbon();
  // Close default workspace tabs, not the core Graph feature or Welcome file.
  for(const leaf of workspace.getLeavesOfType('graph'))leaf.detach();
  const register=await this.activate({collapse:true});
  if(register&&welcome)for(const leaf of workspace.getLeavesOfType('markdown'))if(leaf!==register&&leaf.view?.file?.path==='Welcome.md')leaf.detach();
  return true;
 }
 async removeDefaultWelcome(){
  this.redactionGuard();
  const vault=this.app.vault,files=vault.getMarkdownFiles(),welcome=vault.getAbstractFileByPath('Welcome.md');
  if(!welcome||!files.some(f=>f.path==='Welcome.md')||files.some(f=>f.path!=='Welcome.md'))return false;
  if(!defaultWelcome(await vault.read(welcome)))return false;
  await vault.trash(welcome,true);return true;
 }
 // UI-only guardrail. Native menu internals are not a stable public API.
 isManagedPath(path){return typeof path==='string'&&[MEMBERS,TRANCHES,JOURNALS,ORG,OFFICERS].some(root=>path===root||path.startsWith(root+'/'));}
 installManagedFileProtection(){
  const enabled=()=>this.journalSettings.protectManagedFiles!==false;
  const editAction=label=>/^(?:edit|editing view|source mode|live preview|switch to (?:edit|editing|source|live preview)(?: view| mode)?|toggle reading view)$/i.test(String(label||'').trim());
  const destructive=label=>/^(?:delete|trash|move|rename|duplicate)(?:\b|$)/i.test(String(label||'').trim());
  const protectMenu=(menu,files)=>{
   if(!enabled()||!files.some(f=>this.isManagedPath(f?.path)))return;
   // Obsidian MenuItem implementations expose titleEl/dom; disable before hiding.
   for(const item of Array.isArray(menu.items)?menu.items:[]){
    const dom=item.dom||item.domEl||item.el;
    const label=item.titleEl?.textContent||dom?.querySelector?.('.menu-item-title')?.textContent||item.title;
    if(destructive(label)||editAction(label)){item.setDisabled?.(true);if(dom?.style)dom.style.setProperty('display','none','important');}
   }
   // Scoped fallback for versions constructing the menu DOM separately.
   const root=menu.dom||menu.domEl||menu.menuEl;
   if(root?.querySelectorAll){const hide=()=>{for(const item of root.querySelectorAll('.menu-item'))if(destructive(item.querySelector('.menu-item-title')?.textContent)||editAction(item.querySelector('.menu-item-title')?.textContent)){item.style.setProperty('display','none','important');item.setAttribute('aria-disabled','true');}};hide();queueMicrotask(hide);}
  };
  this.registerEvent(this.app.workspace.on('file-menu',(menu,file)=>protectMenu(menu,[file])));
  this.registerEvent(this.app.workspace.on('files-menu',(menu,files)=>protectMenu(menu,Array.isArray(files)?files:[])));
  const pathFromTarget=target=>target?.closest?.('.nav-file-title[data-path],.nav-folder-title[data-path]')?.getAttribute('data-path');
  const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
  const drag=e=>{if(!enabled())return;const path=pathFromTarget(e.target);const selected=[...document.querySelectorAll('.nav-file-title.is-selected[data-path],.nav-folder-title.is-selected[data-path]')].map(el=>el.getAttribute('data-path'));if(this.isManagedPath(path)||(path&&selected.some(p=>this.isManagedPath(p)))){stop(e);new Notice('Managed file movement is protected. Disable Protect managed files in register settings to move records.');}};
  this.registerDomEvent(document,'dragstart',drag,true);
  // Guard common explorer rename/delete shortcuts, without intercepting editor keystrokes.
  this.registerDomEvent(document,'keydown',e=>{if(!enabled()||!e.target?.closest?.('.nav-files-container, .workspace-leaf-content[data-type="file-explorer"]')||e.target?.closest?.('input,textarea,[contenteditable="true"]'))return;const paths=[pathFromTarget(e.target),...Array.from(document.querySelectorAll('.nav-file-title.is-selected[data-path],.nav-folder-title.is-selected[data-path],.nav-file-title.has-focus[data-path],.nav-folder-title.has-focus[data-path]'),el=>el.getAttribute('data-path'))];if(paths.some(p=>this.isManagedPath(p))&&(e.key==='F2'||e.key==='Delete'||(e.key==='Backspace'&&(e.metaKey||e.ctrlKey)))){stop(e);new Notice('Managed file action is protected.');}},true);
 }

 installManagedReading(){
  this.readingPending=new WeakSet();this.readingWarned=new WeakSet();this.readingMarked=new Set();
  const refresh=()=>this.enforceManagedReading();
  for(const event of ['file-open','active-leaf-change','layout-change'])this.registerEvent(this.app.workspace.on(event,refresh));
  this.app.workspace.onLayoutReady(refresh);
  // Native mode commands may not emit a workspace event; check as a fallback.
  this.registerInterval(window.setInterval(refresh,250));
  this.registerDomEvent(document,'keydown',e=>{
   if(this.journalSettings.protectManagedFiles===false||e.defaultPrevented||e.altKey||e.shiftKey||!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='e'||e.target?.closest?.('input,textarea,[contenteditable="true"],.modal'))return;
   if(this.isManagedPath(this.app.workspace.getActiveViewOfType(MarkdownView)?.file?.path)){e.preventDefault();e.stopImmediatePropagation();}
  },true);
 }
 enforceManagedReading(){
  if(this.stopped||!this.readingMarked)return;
  const enabled=this.journalSettings.protectManagedFiles!==false;
  const next=new Set();
  for(const leaf of this.app.workspace.getLeavesOfType('markdown')){
   const view=leaf.view, managed=enabled&&this.isManagedPath(view.file?.path);
   if(!managed)continue;
   if(view.containerEl){next.add(view.containerEl);view.containerEl.classList.add('csr-protected-document');}
   if(view.getMode?.()!=='source'||this.readingPending.has(leaf))continue;
   const state=leaf.getViewState();
   if(state.type!=='markdown'||!state.state)continue;
   this.readingPending.add(leaf);
   Promise.resolve().then(()=>{
    if(this.stopped||this.journalSettings.protectManagedFiles===false||leaf.view!==view||!this.isManagedPath(view.file?.path)||view.getMode?.()!=='source')return;
    const latest=leaf.getViewState();
    if(latest.type==='markdown'&&latest.state)return leaf.setViewState({...latest,state:{...latest.state,mode:'preview',source:false}});
   }).catch(()=>{if(!this.stopped&&!this.readingWarned?.has(leaf)){this.readingWarned?.add(leaf);new Notice('Share Register could not switch a managed note to Reading view. Check the note mode.');}}).finally(()=>this.readingPending.delete(leaf));
  }
  for(const el of this.readingMarked)if(!next.has(el))el.classList.remove('csr-protected-document');
  this.readingMarked=next;
  document.body.classList.toggle('csr-protected-active',enabled&&this.isManagedPath(this.app.workspace.getActiveViewOfType(MarkdownView)?.file?.path));
 }
 onunload(){this.stopped=true;this.removeDedicatedRail();this.closeRedactedView();clearTimeout(this.timer);for(const el of this.readingMarked||[])el.classList.remove('csr-protected-document');document.body.classList.remove('csr-protected-active','csr-dedicated-workspace');for(const e of document.querySelectorAll?.('.csr-native-ribbon-action')||[])e.classList.remove('csr-native-ribbon-action');}
 schedule(){if(this.stopped)return;this.statusEpoch=(this.statusEpoch||0)+1;this.setReconciliationStatus('checking');clearTimeout(this.timer);this.timer=setTimeout(()=>this.refresh().catch(e=>new Notice('Register refresh: '+text(e.message||e))),350);}
 async refresh(){if(this.redactionSession?.active||this.txBusy||this.stopped)return;if(this.busy){this.pending=true;return;}this.busy=true;const epoch=this.statusEpoch;try{const snapshot=await this.snapshot();if(this.stopped||this.txBusy||this.redactionSession?.active||epoch!==this.statusEpoch)return;this.setReconciliationStatus(reconciliationState(snapshot.rec));this.setDisposalStatus(snapshot.rec.disposals?.length||0);this.setMembershipStatus(snapshot.rec.membershipExceptions?.length||0);for(const l of this.app.workspace.getLeavesOfType(VIEW))await l.view.render(snapshot);}catch(e){if(!this.stopped&&epoch===this.statusEpoch&&!this.txBusy){this.setReconciliationStatus('error');this.setDisposalStatus(0);this.setMembershipStatus(0);}throw e;}finally{this.busy=false;if(this.pending){this.pending=false;this.schedule();}}}
 async read(f){const s=await this.app.vault.read(f);const m=s.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);if(!m)throw Error('Missing YAML frontmatter');const p=parseYaml(m[1]);if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid YAML');return p;}
 async snapshot(){const members=[],tranches=[],errors=[];for(const f of this.app.vault.getMarkdownFiles()){const isM=f.path.startsWith(MEMBERS+'/'),isT=f.path.startsWith(TRANCHES+'/');if(!isM&&!isT)continue;try{const p=await this.read(f);if(p.record_type!==(isM?'shareholder':'share_tranche'))throw Error('Unexpected record type');if(p.schema_version!==1)throw Error('Unsupported schema version');(isM?members:tranches).push(isM?fields(p,f):tranche(p,f));}catch(e){errors.push(`${f.path}: ${e.message}`);}}resolveNominations(members);members.sort((a,b)=>a.name.localeCompare(b.name));tranches.sort((a,b)=>a.id.localeCompare(b.id));const rec=reconcile(members,tranches,errors);const journals=await this.loadJournals(tranches,rec);this.compareJournals(members,tranches,journals,rec);const officerData=await loadOfficerRecords(this,members);const snapshot={members,tranches,rec,journals,...officerData};rec.disposals=disposalItems(snapshot);rec.membershipExceptions=membershipItems(snapshot);return snapshot;}
 async folder(path){const f=this.app.vault.getAbstractFileByPath(path);if(!f)await this.app.vault.createFolder(path);else if(!(f instanceof TFolder))throw Error(path+' is not a folder');}
 async create(dir,id,p,body){await this.folder(dir);await this.app.vault.create(`${dir}/${id}.md`,'---\n'+stringifyYaml(p).trimEnd()+'\n---\n\n'+body+'\n');this.schedule();}
 async change(f,fn){await this.app.fileManager.processFrontMatter(f,fn);this.schedule();}
 retentionForm(after){new Form(this,'Archive review period',[field('years','Years after membership end',this.journalSettings.archiveReviewYears??'')],async v=>{const n=integer(v.years,'years',1);if(n>100)throw Error('Maximum 100 years');this.journalSettings.archiveReviewYears=n;await this.saveData(this.journalSettings);if(after)await after();}).open();}
 async markMembershipActive(member,d,reference){await this.change(member.file,p=>{if(p.status!=='pending')throw Error('Membership changed.');p.status='active';p.member_since=d;p.activation_reference=text(reference).trim();activity(p,'Membership activated (effective '+d+')');});}
 promptFirstTranche(){
  this.redactionGuard();const modal=new Modal(this.app);
  modal.onOpen=()=>{
   modal.titleEl.setText('Activate membership');
   modal.contentEl.createEl('p',{text:"A share tranche must be created before recording this member’s initial shareholding."});
   modal.contentEl.createEl('p',{text:'Create the tranche, then return to Activate membership to record the initial holding.',cls:'csr-muted'});
   new Setting(modal.contentEl).addButton(b=>b.setButtonText('Cancel').onClick(()=>modal.close())).addButton(b=>b.setButtonText('Create share tranche').setCta().onClick(()=>{modal.close();this.redactionGuard();this.trancheForm(null);}));
  };
  modal.onClose=()=>modal.contentEl.empty();modal.open();
 }
 async activateMembershipForm(m,after){
  const original=await this.snapshot(),member=original.members.find(x=>x.id===m.id);
  if(!pendingMember(member))throw Error('Membership is no longer pending.');
  const total=memberTotals(member,original.tranches).quantity;
  if(total===0&&!original.tranches.length&&reconciliationState(original.rec)==='unconfigured'){this.promptFirstTranche();return;}
  if(total===null||original.rec.issues.length)throw Error('Resolve data integrity exceptions before activation.');
  const existing=total>0,ts=original.tranches.filter(t=>original.journals.get(t.id)?.state);
  if(!existing&&!ts.length)throw Error('Create a share tranche before activating membership.');
  const defs=[field('effective','Membership effective date (YYYY-MM-DD)',member.memberSince||today()),field('reference',refLabel(this.journalSettings,'ACTIVATE','Approval reference'))];
  if(existing)defs.push(field('existing','Registered shares',countLabel(total),{readOnly:true}));
  else defs.push(field('kind','Initial holding','ALLOCATE',{options:[['ALLOCATE','Allocate issued shares'],['ISSUE','Record new issuance']]}),field('tranche','Share tranche',ts[0].id,{options:ts.map(t=>[t.id,t.name||t.id])}),field('quantity','Initial shares','',{inputMode:'numeric'}),field('holding_reference','Holding reference (optional)'),field('share_reference',evidenceRequired(this.journalSettings,'ALLOCATE')?'Share transaction evidence (required)':'Share transaction evidence (required for issuance)','',{full:true}));
  const preview=v=>{if(existing)return 'Confirm the membership application has been accepted and the minimum share requirement satisfied. Existing holdings are unchanged.';const t=ts.find(x=>x.id===v.tranche),r=original.rec.rows.find(x=>x.id===v.tranche);let q;try{q=integer(v.quantity,'initial shares',1);}catch(e){return e.message;}return (v.kind==='ISSUE'?'New issuance increases issued capital.':'Allocation uses issued shares. Available: '+countLabel(Math.max(0,r?.difference||0))+'.')+' Initial holding: '+countLabel(q)+' shares · '+money(capital(q,t?.nominal))+'. Confirm membership and any share approvals are satisfied.';};
  new Form(this,'Activate membership',defs,v=>this.locked(async()=>{
   const fresh=await this.snapshot(),current=fresh.members.find(x=>x.id===m.id),d=date(v.effective),reference=text(v.reference).trim();
   if(!pendingMember(current))throw Error('Membership is no longer pending.');if(!d||d>today())throw Error('Enter a completed effective date.');
   if(evidenceRequired(this.journalSettings,'ACTIVATE')&&!reference)throw Error('Approval evidence required.');
   if(fresh.rec.issues.length||current.memberSince!==member.memberSince||JSON.stringify(current.holdings)!==JSON.stringify(member.holdings))throw Error('Holdings or register changed. Review Reconciliation and reopen the form.');
   if(memberTotals(current,fresh.tranches).quantity>0){await this.markMembershipActive(current,d,reference);}
   else{
    const type=v.kind,t=fresh.tranches.find(x=>x.id===v.tranche),g=fresh.journals.get(v.tranche),r=fresh.rec.rows.find(x=>x.id===v.tranche),q=integer(text(v.quantity),'initial shares',1),shareRef=text(v.share_reference).trim();
    if(!['ALLOCATE','ISSUE'].includes(type)||!t||!g?.state||!r||capital(q,t.nominal)===null)throw Error('Select a valid tranche and initial holding.');
    if(evidenceRequired(this.journalSettings,type)&&!shareRef)throw Error('Share transaction evidence required.');
    if(type==='ALLOCATE'&&q>r.difference)throw Error('Initial allocation exceeds available issued shares. Select new issuance only if authorised.');
    if(type==='ISSUE'&&!fresh.rec.ok)throw Error('Resolve capital allocation differences before issuing new shares.');
    const e=await this.txEvent(t.id,g.events.length+1,type,{member_id:current.id,quantity:q,effective:d,acquired:d,reference:shareRef,...(text(v.holding_reference).trim()?{holding_reference:text(v.holding_reference).trim()}:{})},fresh);
    const next=J.replay([...g.events,e],t.id);if(capital(next.issued-next.cancelled,t.nominal)===null)throw Error('Invalid resulting capital.');
    await this.appendJournal(t.id,g,e);
    try{await this.project(t,fresh,next,e);await this.markMembershipActive(current,d,reference);}
    catch(err){new Notice('Initial share transaction committed. Do NOT resubmit. Inspect Reconciliation, use Repair register if offered, then activate the existing holding. '+text(err.message||err),15000);}
   }
   if(after)try{await after();}catch(err){new Notice('Membership updated; refresh the view. '+text(err.message||err));}
  }),preview,false,'Activate membership').open();
 }
 closeMembershipForm(m,after){new Form(this,'Close membership',[field('reason','Closure reason','',{options:[['','Select reason…'],...Object.entries(CLOSE_REASONS)]}),field('effective','Membership end date (YYYY-MM-DD)',today()),field('reference','Evidence / approval reference')],v=>this.locked(async()=>{const current=(await this.snapshot()).members.find(x=>x.id===m.id),d=date(v.effective);if(current?.status!=='active')throw Error('Membership is no longer active.');if(!Object.hasOwn(CLOSE_REASONS,v.reason)||!d||d>today()||(current.memberSince&&d<current.memberSince)||!v.reference.trim())throw Error('Select a reason, valid effective date and evidence.');const review=reviewDate(d,this.journalSettings.archiveReviewYears);await this.change(current.file,p=>{if(p.status!=='active')throw Error('Membership changed.');p.status='closed';p.member_ceased=d;p.closure_reason=v.reason;p.closure_reference=v.reference.trim();p.closure_recorded_at=new Date().toISOString();p.archive_review_date=review;activity(p,'Membership closed (effective '+d+'): '+CLOSE_REASONS[v.reason]);});if(after)await after();const left=memberTotals(current,(await this.snapshot()).tranches).quantity;if(left>0)new Notice('Membership closed. Outstanding shares require disposal. See member record or Reconciliation.',10000);}),v=>{let label='Membership only. Existing shares remain unchanged until disposal is recorded.';if(LOAN_REASONS.has(v.reason))label+=' Rule 8.7: any remaining shares become a loan at cessation; record conversion separately without implying cash payment.';if(v.reason==='death')label+=' After satisfactory evidence, resolve shares through nomination or the entitled recipient.';return label;},false,'Close membership').open();}
 loanResolutionForm(m,e,after){new Form(this,'Record external loan resolution',[field('effective','Resolution date (YYYY-MM-DD)',today()),field('reference',refLabel(this.journalSettings,'LOAN_RESOLUTION','Repayment / discharge reference'))],v=>this.locked(async()=>{const s=await this.snapshot(),current=s.members.find(x=>x.id===m.id),loan=current&&outstandingLoans(s,current).find(x=>x.id===e.id),d=date(v.effective);if(!loan||!s.rec.ok)throw Error('Loan missing, resolved or register unreconciled.');if(!d||d<loan.effective||d>today())throw Error('Completed resolution date required.');if(evidenceRequired(this.journalSettings,'LOAN_RESOLUTION')&&!v.reference.trim())throw Error('Evidence required');await this.change(current.file,p=>{if((p.loan_resolutions||[]).some(x=>x.transaction_id===e.id))throw Error('Loan resolution already recorded.');p.loan_resolutions=[...(p.loan_resolutions||[]),{transaction_id:e.id,effective:d,reference:v.reference.trim(),recorded_at:new Date().toISOString()}];activity(p,'External loan resolution recorded ('+money(loan.loan_pence)+', '+e.id+')');});if(after)await after();}),()=>money(e.loan_pence)+' · '+e.tranche_id+' · Confirm the entire liability is discharged. No share or cash movement is made by this action.',false,'Confirm resolution').open();}
 memberForm(m,after){if(closed(m))throw Error('Closed membership details are retained as historical records.');new Form(this,m?'Edit member':'Add member',[field('name','Registered shareholder name',m?.name),field('member_since','Member since (YYYY-MM-DD)',m?m.memberSince:today()),field('representative','Representative name (optional)',m?.representative),...contactFields(m).map(d=>({...d,full:['address_line_1','address_line_2','postal_code'].includes(d.key),...(d.key==='address_line_1'?{section:'Contact details'}:{})}))],v=>this.locked(async()=>{if(!v.name.trim())throw Error('Enter a name.');date(v.member_since);const values=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,x.trim()]));if(m)await this.change(m.file,p=>{if(p.status==='closed')throw Error('Membership is closed.');Object.assign(p,values);for(const k of ['address','postcode','telephone'])delete p[k];activity(p,'Member details updated');});else await this.createMember(values);if(after)await after();}),m?.nomineeResolved&&sameAddress(m,m.nomineeDetails)?v=>sameAddress(m,v)?'The nominee has the same recorded address.':'The nominee shared the previous address. Review their address separately if appropriate.':undefined,true,'Save','member').open();}
 async createMember(values){const id=await this.reserveReference('MEM');const p={schema_version:1,record_type:'shareholder',member_id:id,...values,status:'pending',nominee:null,holdings:[]};activity(p,'Record created');await this.create(MEMBERS,id,p,block+'\n\n## Notes\n');return id;}
 async nomineeForm(m,after){
  const s=await this.snapshot(),owner=s.members.find(x=>x.id===m.id);if(!owner||closed(owner))throw Error('Nomination changes require a non-closed membership.');const n=owner.nomination,external=!!n&&!n.member_id,candidates=s.members.filter(x=>x.id!==owner.id),isExternal=v=>v.mode==='external',isExisting=v=>v.mode==='existing';
  const modes=[['external','Other person'],['existing','Existing member'],...(n?[['none','Remove nomination']]:[])];
  const defs=[field('mode','Nominee type',n?.member_id?'existing':'external',{radio:modes}),field('member_id','Member',n?.member_id||'',{members:candidates,when:isExisting}),field('name','Name',external?n.name:'',{when:isExternal}),field('relationship','Relationship',n?.relationship,{when:v=>v.mode!=='none'}),field('_copy_address','', '',{when:v=>isExternal(v)&&Object.values(addressValues(owner)).some(x=>x.trim()),fill:{label:"Use member's address",values:()=>addressValues(owner)}}),...contactFields(external?n:{},{when:isExternal})];
  new Form(this,n?'Edit nominee':'Add nominee',defs,v=>this.locked(async()=>{const fresh=await this.snapshot(),current=fresh.members.find(x=>x.id===owner.id);if(!current||closed(current)||JSON.stringify(current.nomination)!==JSON.stringify(n))throw Error('Nomination changed. Reopen the form.');let data=null;if(v.mode==='external'){if(!v.name.trim())throw Error('Enter a nominee name.');data={name:v.name.trim(),relationship:v.relationship.trim(),...Object.fromEntries(CONTACT_FIELDS.map(([k])=>[k,v[k].trim()]))};}else if(v.mode==='existing'){const id=v.member_id;if(!id||id===current.id||fresh.members.filter(x=>x.id===id).length!==1)throw Error('Select a different existing member.');data={member_id:id,relationship:v.relationship.trim()};}else if(v.mode!=='none'||!n)throw Error('Select a nominee type.');await this.change(current.file,p=>{p.nominee=data;activity(p,data?'Nomination recorded or updated':'Nomination cleared');});if(after)await after();}),v=>{if(v.mode==='external')return sameAddress(owner,v)?'Same address as member':'';if(v.mode!=='existing')return '';const target=candidates.find(x=>x.id===v.member_id);return target?'Contact details inherited from '+target.name+'.':v.member_id?'This member cannot be resolved. Select another member.':'';},true).open();
 }
 async createTranche(p){if(!Number.isSafeInteger(p.shares_issued)||!Number.isSafeInteger(p.shares_cancelled)||p.shares_cancelled<0||p.shares_issued<p.shares_cancelled||!text(p.capital_reference).trim())throw Error('Invalid historical capital or missing evidence');const s=await this.snapshot();const id=p.tranche_id??await this.reserveReference('ISSUE-'+(date(p.issue_date)||today()).slice(0,4),s);p={...p,tranche_id:id};if(s.tranches.some(t=>t.id.toLowerCase()===id.toLowerCase())||this.app.vault.getAbstractFileByPath(TRANCHES+'/'+id+'.md')||this.app.vault.getAbstractFileByPath(this.journalPath(id,1)))throw Error('Duplicate tranche ID or journal');const opening=await this.txEvent(p.tranche_id,1,'CAPITAL',{quantity:p.shares_issued,cancelled_quantity:p.shares_cancelled,effective:today(),reference:p.capital_reference},s);await this.create(TRANCHES,p.tranche_id,{schema_version:1,record_type:'share_tranche',...p,shares_issued:p.shares_issued,shares_cancelled:p.shares_cancelled},'```csr-tranche\n```\n\n## Notes\n');await this.folder(JOURNALS);await this.app.vault.create(this.journalPath(p.tranche_id,1),J.encode(p.tranche_id,1,[opening]));return id;}
 trancheForm(t){new Form(this,t?'Edit tranche':'Add share tranche',[field('id','Tranche ID',t?.id||'Assigned on save',{readOnly:true}),field('name','Description',t?.name),field('date','Issue date (YYYY-MM-DD)',t?t.date:today(),{full:!!t}),...(!t?[field('issued','Shares issued','0',{inputMode:'numeric'})]:[]),field('nominal','Nominal value (£)',t?t.nominal/100:'10.00'),field('price','Issue price (£)',t?t.price/100:'10.00'),...(!t?[field('capital_reference','Source / evidence for capital quantities')]:[])],v=>this.locked(async()=>{const id=t?.id;if(!v.name.trim())throw Error('Enter a description.');const p={...(t?{tranche_id:id}:{}),description:v.name.trim(),issue_date:date(v.date),nominal_pence:pennies(v.nominal,'nominal value'),issue_price_pence:pennies(v.price,'issue price')};if(t){const fresh=(await this.snapshot()).tranches.find(x=>x.id===id);if(!fresh||p.nominal_pence!==fresh.nominal||p.issue_price_pence!==fresh.price)throw Error('Prices cannot be edited directly.');await this.change(fresh.file,x=>Object.assign(x,p));}else await this.createTranche({...p,shares_issued:integer(v.issued,'issued shares'),shares_cancelled:0,capital_reference:v.capital_reference.trim()});})).open();}
 capitalCorrectionForm(s,t,after){
  const g=s.journals.get(t.id),r=s.rec.rows.find(x=>x.id===t.id);
  if(!g?.state||!r||s.rec.issues.length)throw Error('Resolve data integrity exceptions before correcting capital.');
  const st=g.state;
  const preview=v=>{try{const c=historicalCapitalChange(st,t,v),delta=c.outstanding-r.outstanding,diff=c.outstanding-r.registered;
   return 'Outstanding: '+countLabel(r.outstanding)+' → '+countLabel(c.outstanding)+' ('+(delta>=0?'+':'−')+countLabel(Math.abs(delta))+') · Nominal capital: '+money(capital(r.outstanding,t.nominal))+' → '+money(c.pence)+' · Reconciliation difference: '+(diff<0?'−':'')+countLabel(Math.abs(diff))+'. '+(diff===0?'Tranche balances.':diff<0?'Overallocated.':'Unallocated shares remain.')+' Member holdings and subsequent transactions are unchanged.';
  }catch(e){return e.message;}};
  new Form(this,'Correct historical capital',[field('tranche','Tranche',t.name+' — '+t.id,{readOnly:true}),field('oldIssued','Current historically issued',st.historicalIssued,{readOnly:true}),field('oldCancelled','Current historically cancelled',st.historicalCancelled,{readOnly:true}),field('issued','Corrected historically issued',st.historicalIssued,{inputMode:'numeric'}),field('cancelled','Corrected historically cancelled',st.historicalCancelled,{inputMode:'numeric'}),field('reference','Reason / supporting evidence','',{multiline:true})],v=>this.locked(async()=>{
   const fresh=await this.snapshot(),current=fresh.tranches.find(x=>x.id===t.id),j=fresh.journals.get(t.id);
   if(!current||!j?.state||fresh.rec.issues.length)throw Error('Resolve data integrity exceptions first.');
   if(JSON.stringify(j.events)!==JSON.stringify(g.events)||current.nominal!==t.nominal||current.date!==t.date)throw Error('Tranche changed. Reopen the form to review the current capital.');
   const c=historicalCapitalChange(j.state,current,v),reference=text(v.reference).trim();
   if(!c.changed)throw Error('Enter a changed historical quantity.');
   if(!reference)throw Error('Enter the reason or supporting evidence for this correction.');
   const e=await this.txEvent(t.id,j.events.length+1,'CAPITAL_CORRECTION',{quantity:c.issued,cancelled_quantity:c.cancelled,previous_quantity:j.state.historicalIssued,previous_cancelled_quantity:j.state.historicalCancelled,effective:today(),reference},fresh);
   const next=J.replay([...j.events,e],t.id);await this.appendJournal(t.id,j,e);
   // A capital correction only updates tranche projections, never member records.
   try{await this.change(current.file,p=>{p.shares_issued=next.issued;p.shares_cancelled=next.cancelled;});}
   catch(err){new Notice('Journal committed; do NOT resubmit. Review Reconciliation and use Repair register if offered. '+err.message,15000);}
   if(after)try{await after();}catch(err){new Notice('Capital correction committed. Refresh the tranche view: '+text(err.message||err));}
  }),preview,false,'Confirm correction').open();
 }
 async holdingForm(m,after){this.transactionForm(await this.snapshot(),'ALLOCATE',m.id,after);}
 async openMember(f){this.redactionGuard();await this.app.workspace.getLeaf('tab').openFile(f,{state:{mode:'preview'}});}
 async renderMember(el,f,valid=()=>true,again=()=>this.renderMember(el,f)){
 const snapshot=await this.snapshot(),{tranches}=snapshot,m=snapshot.members.find(x=>x.file.path===f.path);if(!valid())return;if(!m)throw Error('Shareholder record unreadable. See Reconciliation.');el.empty();el.addClass('csr-member-card');
 breadcrumbs(el,this,'Members',m.name||m.id);el.createEl('h1',{text:m.name||m.id});
 const meta=el.createDiv({cls:'csr-member-meta'});const properties=meta.createDiv({cls:'csr-section-heading csr-membership-heading'});properties.createEl('h4',{text:'Properties'});
 for(const [label,fn] of lifecycleActions(this,m,again))sectionAction(properties,label,fn);
 for(const [label,value] of [['Member ID',m.id],['Status',statusLabel(m)],['Member since',dateLabel(m.memberSince)],['Last attestation',dateLabel(m.attested)],...(closed(m)?[['Membership ended',dateLabel(m.memberCeased)],['Archive review',dateLabel(m.archiveReview)]]:[])]){const row=meta.createDiv({cls:'csr-meta-row'});row.createSpan({text:label,cls:'csr-muted'});row.createSpan({text:value});}
 const section=(title,action,fn)=>{const h=el.createDiv({cls:'csr-section-heading'});h.createEl('h2',{text:title});if(action)return sectionAction(h,action,fn);return h;};
 section('Contact details',closed(m)?null:'Edit',()=>this.memberForm(m,again));for(const [key,label] of [['representative','Representative'],...CONTACT_FIELDS]){const row=el.createDiv({cls:'csr-meta-row'});row.createSpan({text:label,cls:'csr-muted'});if(key==='email'&&m.email){const link=row.createEl('a',{text:m.email});link.setAttr('href','mailto:'+m.email);}else row.createSpan({text:m[key]||(key==='representative'?'Not specified':'Not recorded'),cls:key.startsWith('address_line_')?'csr-address':key==='representative'&&!m[key]?'csr-muted csr-empty-representative':''});}
 section('Shareholdings',active(m)?'Add holding':null,()=>this.holdingForm(m,again)); const hs=Array.isArray(m.holdings)?m.holdings:[];const totals=memberTotals(m,tranches),total=totals.quantity,known=total!==null&&totals.pence!==null;const rows=holdingGroups(hs).map(g=>{const t=tranches.find(t=>t.id===g.id);const dates=[...new Set(g.lots.map(h=>dateLabel(h?.acquired)))];return [td=>{if(t){const a=td.createEl('a',{text:g.id,attr:{href:'#'}});a.onclick=e=>{e.preventDefault();this.openMember(t.file).catch(err=>new Notice(text(err.message||err)));};}else td.setText(text(g.id));},td=>{td.setText(dates.length===1?dates[0]:'Multiple dates');if(dates.length>1)td.setAttr('title',dates.join(', '));},countLabel(g.quantity),money(capital(g.quantity,t?.nominal)),td=>{if(t&&g.quantity>0)holdingMenu(td,[...(active(m)?[['Increase holding',()=>this.transactionForm(snapshot,'ALLOCATE',m.id,again,t.id)]]:[]),...(canSource(m,'LOAN_CONVERSION')?[['Convert to loan',()=>this.transactionForm(snapshot,'LOAN_CONVERSION',m.id,again,t.id)]]:[]),['Correct allocation',()=>this.transactionForm(snapshot,'CORRECTION',m.id,again,t.id)],...(active(m)||closed(m)?[['Transfer shares',()=>this.transactionForm(snapshot,'TRANSFER',m.id,again,t.id)],['Donate shares',()=>this.transactionForm(snapshot,'DONATION',m.id,again,t.id)],['Withdraw shares',()=>this.transactionForm(snapshot,'WITHDRAWAL',m.id,again,t.id)]]:[]),['View transactions',()=>this.openRegisterPage('Transactions',t.id,m.id)]],`Actions for ${g.id}`);}];});if(rows.length){rows.push(['Total','',countLabel(total),money(totals.pence),'']);const grid=table(el,['Tranche','Acquired','Shares','Nominal value',''],rows);grid.addClass('csr-holdings-table');const body=grid.querySelector('tbody');const baseRows=Array.from(body.children);holdingGroups(hs).forEach((g,i)=>{const row=baseRows[i],cell=row.firstElementChild;const toggle=cell.createEl('button',{cls:'csr-lot-toggle',attr:{'aria-label':'Expand acquisitions for '+g.id,'aria-expanded':'false'}});setIcon(toggle,'chevron-right');cell.prepend(toggle);let detail=null;toggle.onclick=()=>{if(detail){detail.remove();detail=null;setIcon(toggle,'chevron-right');toggle.setAttr('aria-expanded','false');return;}detail=body.createEl('tr',{cls:'csr-lot-detail'});row.after(detail);const td=detail.createEl('td',{attr:{colspan:'5'}});td.createDiv({text:'Individual acquisitions — remaining shares',cls:'csr-muted'});const nested=table(td,['Holding reference','Acquired','Shares'],g.lots.map(h=>[text(h.holding_reference)||'Not specified',dateLabel(h.acquired),countLabel(h.quantity)]));nested.addClass('csr-lot-table');setIcon(toggle,'chevron-down');toggle.setAttr('aria-expanded','true');};});}else el.createEl('p',{text:known?'No holdings recorded.':'Invalid holdings data.',cls:known?'csr-muted':'csr-error'});
 if(pendingMember(m)&&total>0)el.createEl('p',{text:'Membership exception — registered holdings exist while membership is pending. Activate if approved, or correct an erroneous allocation.',cls:'csr-error'});
 if(closed(m)&&total>0)el.createEl('p',{text:'Disposal required — resolve remaining shareholdings before archive review.',cls:'csr-error'});
 if(!closed(m)&&known&&total===0&&snapshot.rec.ok&&[...snapshot.journals.values()].some(g=>g.events.some(e=>e.member_id===m.id&&e.type==='DONATION')))el.createEl('p',{text:'No remaining shares — review membership cessation under the Society rules. Member record retained.',cls:'csr-muted'});
 const nominationHeader=section('Nomination').createDiv({cls:'csr-nomination-actions'});if(!closed(m))sectionAction(nominationHeader,m.nominee?'Edit nominee':'Add nominee',()=>this.nomineeForm(m,again));if(m.nominee){if(deathClosure(m)&&m.nomineeResolved&&total>0)sectionAction(nominationHeader,'Transfer to nominee',()=>this.nomineeTransferForm(m,again));for(const [key,label] of [['name','Name'],['relationship','Relationship'],...CONTACT_FIELDS]){const row=el.createDiv({cls:'csr-meta-row'});row.createSpan({text:label,cls:'csr-muted'});const target=key==='name'&&m.nomination.member_id?snapshot.members.find(x=>x.id===m.nomination.member_id&&m.nomineeResolved):null;if(target){const link=row.createEl('a',{text:target.name,attr:{href:'#'}});link.onclick=e=>{e.preventDefault();this.openMember(target.file).catch(err=>new Notice(text(err.message||err)));};}else row.createSpan({text:m.nomineeDetails[key]||'Not recorded',cls:key.startsWith('address_line_')?'csr-address':''});}if(m.nomineeResolved&&sameAddress(m,m.nomineeDetails))el.createEl('p',{text:'Same address as member',cls:'csr-muted csr-same-address'});if(!m.nomineeResolved)el.createEl('p',{text:closed(m)?'The nominated member cannot be resolved. Review the evidence before any disposal.':'The nominated member cannot be resolved. Edit the nomination before transferring.',cls:'csr-error'});}else el.createEl('p',{text:'No nomination recorded.',cls:'csr-muted csr-empty-section'});
 if(closed(m)){section('Membership closure');for(const [label,value] of [['Reason',CLOSE_REASONS[m.closureReason]||'Not recorded'],['Evidence / approval',m.closureReference],['Recorded',dateLabel(m.closureRecorded)]]){const row=el.createDiv({cls:'csr-meta-row'});row.createSpan({text:label,cls:'csr-muted'});row.createSpan({text:value||'—'});}const loans=outstandingLoans(snapshot,m);if(loans.length){section('External loans');table(el,['Tranche','Loan outstanding',''],loans.map(e=>[e.tranche_id,money(e.loan_pence),td=>sectionAction(td,'Record resolution',()=>this.loanResolutionForm(m,e,again))]));el.createEl('p',{text:'Liabilities are managed outside the register. Record resolution only once fully discharged.',cls:'csr-muted'});}el.createEl('p',{text:!snapshot.rec.ok||!known||total>0||loans.length?'Archive review blocked: unresolved holdings, external loans or reconciliation exceptions.': (m.archiveReview&&m.archiveReview<=today()?'Archive review due — confirm retention obligations before taking action.':'No unresolved shareholdings or recorded loans. Retention review is scheduled; no automatic archival or deletion.'),cls:'csr-muted'});}
 section('Activity history');renderMemberActivity(el,this,snapshot,m);
 this.renderNotes(el,m,again);
 }
 renderNotes(el,m,again){
  const root=el.createDiv({cls:'csr-member-notes'}),heading=root.createDiv({cls:'csr-section-heading'});
  heading.createEl('h2',{text:'Notes'});
  let notes;try{notes=memberNotes(m.notes);}catch(e){root.createEl('p',{text:e.message,cls:'csr-error'});return;}
  sectionAction(heading,'Add note',()=>this.noteForm(m,null,again));
  if(!notes.length){root.createEl('p',{text:'No dated notes recorded.',cls:'csr-muted csr-empty-section'});return;}
  for(const n of [...notes].reverse().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))){
   const row=root.createDiv({cls:'csr-note-row'});
   const stamp=row.createDiv({cls:'csr-note-date csr-muted',text:dateLabel(n.created_at)});
   if(n.updated_at)stamp.createDiv({cls:'csr-note-edited',text:'Edited '+dateLabel(n.updated_at)});
   row.createDiv({cls:'csr-note-text',text:n.text});
   holdingMenu(row,[['Edit note',()=>this.noteForm(m,n,again)],['Remove note',()=>this.removeNoteForm(m,n,again)]],'Actions for note dated '+dateLabel(n.created_at));
  }
 }
 noteForm(m,n,after){
  this.redactionGuard();
  new Form(this,n?'Edit note':'Add note',[field('note','Note',n?.text||'',{multiline:true,full:true})],v=>this.saveMemberNote(m,n,v.note,after),undefined,true,'Save','note').open();
 }
 removeNoteForm(m,n,after){
  this.redactionGuard();
  new Form(this,'Remove note',[],()=>this.saveMemberNote(m,n,null,after),()=> 'Remove this note dated '+dateLabel(n.created_at)+'? This cannot be undone from the register.',true,'Remove note').open();
 }
 async saveMemberNote(m,n,value,after){
  const remove=value===null;
  const content=remove?'':text(value).trim();
  if(!remove&&!content)throw Error('Enter a note.');
  await this.locked(async()=>{
   if(this.app.vault.getAbstractFileByPath(m.file.path)!==m.file)throw Error('Member record no longer exists.');
   await this.change(m.file,p=>{
    if(p.record_type!=='shareholder'||p.member_id!==m.id)throw Error('Member record has changed. Reopen the member.');
    const notes=memberNotes(p.notes).slice(),now=new Date().toISOString();
    if(n){
     const i=notes.findIndex(x=>x.id===n.id);
     if(i<0||notes[i].text!==n.text||notes[i].created_at!==n.created_at||notes[i].updated_at!==n.updated_at)throw Error('This note has changed. Reopen it before making changes.');
     if(remove)notes.splice(i,1);else notes[i]={...notes[i],text:content,updated_at:now};
    }else if(!remove)notes.push({id:crypto.randomUUID(),created_at:now,text:content});
    else throw Error('No note selected.');
    p.notes=notes;
   });
   if(after)await after();
  });
 }
 showReconciliation(el,r){if(reconciliationState(r)==='unconfigured'){el.createEl('h3',{text:'Not yet configured',cls:'csr-muted'});el.createEl('p',{text:'Add a share tranche to begin reconciliation.',cls:'csr-muted'});return;}el.createEl('h3',{text:r.ok?'Reconciled — three-way':r.issues.length?'Data integrity exceptions':'Capital allocation differences',cls:r.ok?'csr-ok':'csr-error'});table(el,['Tranche','Issued','Cancelled','Outstanding','Registered','Journal','Difference','Outstanding capital','Registered capital','Capital difference'],r.rows.map(x=>[x.id,x.issued,x.cancelled,x.outstanding,x.registered,x.journal??'Missing',x.difference,money(capital(x.outstanding,x.nominal)),money(capital(x.registered,x.nominal)),money(x.difference*x.nominal)]));el.createEl('p',{text:'Difference = outstanding less registered. Negative means overallocated. Allocation and correction remain available if journal and record integrity checks pass.',cls:'csr-muted'});for(const e of r.issues)el.createEl('p',{text:e,cls:'csr-error'});if(r.repairableTranches?.length){const recovery=el.createDiv({cls:'csr-repair-section'});recovery.createEl('p',{text:'The transaction journal is valid, but some saved holdings or tranche totals differ. Repair restores those records from the journal without changing transactions.',cls:'csr-muted'});button(recovery,'Repair register',()=>this.repairRegisterForm());}else if(r.issues.length&&!(r.issues.length===1&&!r.rows.length&&r.issues[0]==='No valid share tranches recorded.'))el.createEl('p',{text:'Resolve the integrity issues above before recording transactions. If the journal or records are damaged, inspect a known-good backup in Data management.',cls:'csr-muted'});if(r.membershipExceptions?.length){const section=el.createDiv({cls:'csr-membership-exceptions'});section.createEl('h3',{text:'Membership exceptions',cls:'csr-disposal-heading'});section.createEl('p',{text:'Pending applications with registered holdings. Review membership approval or correct an erroneous allocation. These holdings remain in financial reconciliation.',cls:'csr-muted'});table(section,['Member','Shares','Nominal value'],r.membershipExceptions.map(x=>[td=>navigationLink(td,x.member.name||x.member.id,()=>this.openMember(x.member.file)),countLabel(x.quantity),money(x.pence)]));}if(r.disposals?.length){const section=el.createDiv({cls:'csr-disposal-section'});section.createEl('h3',{text:'Membership disposal required',cls:'csr-disposal-heading'});table(section,['Member','Shares','Nominal value','Loan outstanding'],r.disposals.map(x=>[td=>navigationLink(td,x.member.name||x.member.id,()=>this.openMember(x.member.file)),countLabel(x.quantity),money(x.pence),money(safeSum(x.loans.map(e=>e.loan_pence)))]));}}
 // Prefer Electron's desktop Save As dialog; on versions where the native
 // bridge is unavailable, use an explicit absolute-path Save As form.
 async chooseCSVPath(defaultPath){
  let remote;
  try{remote=require('@electron/remote');}catch(e){try{remote=require('electron').remote;}catch(_){}}
  if(typeof remote?.dialog?.showSaveDialog==='function'){
   try{
    const options={title:'Save CSV export',defaultPath,filters:[{name:'CSV files',extensions:['csv']}],properties:['createDirectory','showOverwriteConfirmation']};
    const parent=remote.getCurrentWindow?.();
    const result=parent?await remote.dialog.showSaveDialog(parent,options):await remote.dialog.showSaveDialog(options);
    return result.canceled||!result.filePath?null:{path:result.filePath,overwrite:true};
   }catch(e){/* native bridge unavailable — use the explicit path form below */}
  }
  return new Promise(resolve=>new CSVPathModal(this,defaultPath,resolve).open());
 }
 async saveCSV(label,data){
  this.redactionGuard();
  const path=require('path'),fs=require('fs').promises,os=require('os');
  const now=new Date(),day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');const filename=label+' '+day+'.csv';
  let folder=this.journalSettings.lastExportDirectory||path.join(os.homedir(),'Documents');
  try{if(!(await fs.stat(folder)).isDirectory())folder=os.homedir();}catch(e){folder=os.homedir();}
  const target=await this.chooseCSVPath(path.join(folder,filename));
  if(!target)return false;
  this.redactionGuard();
  const destination=validateCSVPath(target.path);
  // New exports are exclusive; an explicitly approved overwrite may only
  // replace a regular, singly linked file. Verify identity before truncation.
  const overwrite=target.overwrite&&destination===path.normalize(text(target.path).trim());
  let existing=null;
  if(overwrite)try{existing=await fs.lstat(destination);}catch(e){if(e.code!=='ENOENT')throw e;}
  this.redactionGuard();
  if(!existing)await fs.writeFile(destination,data,{encoding:'utf8',flag:'wx',mode:0o600});
  else{
   if(!existing.isFile()||existing.isSymbolicLink()||existing.nlink!==1)throw Error('Choose a regular, unlinked CSV file.');
   const c=require('fs').constants,handle=await fs.open(destination,c.O_RDWR|(c.O_NOFOLLOW||0));
   try{
    const actual=await handle.stat();
    if(!actual.isFile()||actual.nlink!==1||actual.dev!==existing.dev||actual.ino!==existing.ino)throw Error('Export destination changed; choose it again.');
    this.redactionGuard();
    await handle.truncate(0);await handle.writeFile(data,{encoding:'utf8'});
   }finally{await handle.close();}
  }
  this.journalSettings.lastExportDirectory=path.dirname(destination);
  try{await this.saveData(this.journalSettings);}catch(e){new Notice('CSV saved, but the last export folder could not be remembered.',8000);}
  this.notifyCSVExport(destination);return true;
 }
 notifyCSVExport(destination){
  let shell;try{shell=require('electron').shell;}catch(e){}
  if(typeof shell?.showItemInFolder!=='function'||typeof document==='undefined'){new Notice('Export saved: '+destination,8000);return;}
  const fragment=document.createDocumentFragment();const label=document.createElement('div');label.textContent='Export saved: '+destination;fragment.appendChild(label);const reveal=document.createElement('button');reveal.textContent='Show in folder';reveal.addEventListener('click',()=>{try{shell.showItemInFolder(destination);}catch(e){new Notice('Export location: '+destination,8000);}});fragment.appendChild(reveal);new Notice(fragment,12000);
 }

 async readOrganisation(){
  const f=this.app.vault.getAbstractFileByPath?.(ORG_RECORD);if(!f)return organisationFields();
  await this.checkBackupPath(ORG_RECORD);const p=await this.read(f);if(p.record_type!=='organisation'||p.schema_version!==1)throw Error('Invalid organisation record.');return organisationFields(p);
 }
 async registerTitle(){try{return organisationTitle(await this.readOrganisation());}catch(e){return DEFAULT_REGISTER_TITLE;}}
 async organisationForm(after){
  const o=await this.readOrganisation();new Form(this,'Organisation details',ORG_FIELDS.map(([k,label])=>field(k,label,o[k],{multiline:k==='registered_address'})),v=>this.locked(async()=>{
   const data=organisationFields(v);for(const [k,value] of Object.entries(data))if(value.length>(k==='registered_address'?2000:300))throw Error('Organisation field is too long.');
   const vault=this.app.vault;await this.checkBackupPath(ORG_RECORD);const f=vault.getAbstractFileByPath(ORG_RECORD);
   if(f){await this.readOrganisation();await this.change(f,p=>Object.assign(p,data));}
   else await this.create(ORG,'Organisation',{schema_version:1,record_type:'organisation',...data},'# Organisation\n');
   if(after)await after();
  }),v=>'Register title: '+organisationTitle(v),false,'Save organisation').open();
 }
 organisationDocuments(){return (this.app.vault.getFiles?.()||[]).filter(f=>f.path.startsWith(ORG_DOCS+'/')).sort((a,b)=>a.path.localeCompare(b.path));}
 async renderOrganisationSettings(el){
  const refresh=async()=>{if(el.isConnected)await this.renderOrganisationSettings(el);};
  el.empty();el.createEl('h3',{text:'Organisation'});let o;try{o=await this.readOrganisation();}catch(e){el.createEl('p',{text:'Organisation record cannot be read. Check Organisation/Organisation.md before editing.',cls:'csr-error'});return;}
  if(!el.isConnected)return;
  const info=new Setting(el).setName(organisationTitle(o)).setDesc(o.registration_number?'Registration number: '+o.registration_number:'Organisation identity and register title.');info.addButton(b=>b.setButtonText('Edit details').onClick(async()=>{try{await this.organisationForm(refresh);}catch(e){new Notice(text(e.message||e));}}));
  el.createEl('h4',{text:'Documents'});new Setting(el).setName('Supporting documents').setDesc('Society rules, registration certificate and other register documents.').addButton(b=>b.setButtonText('Add document').onClick(()=>new OrganisationDocumentModal(this,null,refresh).open()));
  for(const f of this.organisationDocuments()){const row=new Setting(el).setName(f.path.slice(ORG_DOCS.length+1));row.addButton(b=>b.setButtonText('Open').onClick(async()=>{try{await this.openOrganisationDocument(f);}catch(e){new Notice(text(e.message||e));}}));row.addButton(b=>b.setButtonText('Replace').onClick(()=>new OrganisationDocumentModal(this,f,refresh).open()));}
 }
 async storeOrganisationDocument(file,existing){return this.locked(async()=>{
  if(!file||!Number.isSafeInteger(file.size)||file.size<0||file.size>Backup.MAX)throw Error('Document exceeds the backup size limit.');
  const source=organisationDocumentPath(file.name),dest=existing?.path||source;Backup.verifyPaths([dest]);if(!dest.startsWith(ORG_DOCS+'/'))throw Error('Invalid document destination.');
  if(existing&&documentExtension(source)!==documentExtension(dest))throw Error('Replacement must be the same file type.');
  const vault=this.app.vault,files=this.organisationDocuments();Backup.verifyPaths([...new Set([...files.map(f=>f.path),dest])]);await this.checkBackupPath(dest);
  const f=vault.getAbstractFileByPath(dest);
  if(existing?(!f||f!==existing):!!f)throw Error(existing?'Document changed; reopen the replacement dialog.':'A document with that name already exists. Use Replace.');
  const data=await file.arrayBuffer();if(data.byteLength!==file.size)throw Error('Document changed while being read.');
  await this.folder(ORG);await this.folder(ORG_DOCS);if(f)await vault.modifyBinary(f,data);else await vault.createBinary(dest,data);
 });}
 async openOrganisationDocument(f){
  this.redactionGuard();if(!f.path.startsWith(ORG_DOCS+'/')||this.app.vault.getAbstractFileByPath(f.path)!==f)throw Error('Document no longer exists.');await this.checkBackupPath(f.path);
  const ext=documentExtension(f.path);if(!DOCUMENT_EXTS.includes(ext))throw Error('This file type is not supported for opening in the register.');
  if(['pdf','md','png','jpg','jpeg','webp'].includes(ext)){await this.app.workspace.getLeaf('tab').openFile(f,{state:{mode:'preview'}});return;}
  const base=this.app.vault.adapter?.getBasePath?.();if(!base)throw Error('Unable to open document on this device.');const shell=require('electron').shell;if(!shell?.openPath)throw Error('Unable to open document with the system application.');const error=await shell.openPath(require('path').join(base,f.path));if(error)throw Error(error);
 }

 registerRecordFiles(){return this.app.vault.getMarkdownFiles().filter(f=>[MEMBERS,TRANCHES,JOURNALS,OFFICERS].some(d=>f.path.startsWith(d+'/')));}
 sameCapture(a,b){return JSON.stringify(a.records)===JSON.stringify(b.records)&&JSON.stringify(a.config)===JSON.stringify(b.config);}
 async clearPlan(capture){
  const targets=capture.records.filter(r=>!organisationPath(r.path)),types={[MEMBERS]:'shareholder',[TRANCHES]:'share_tranche',[JOURNALS]:'transaction_journal',[OFFICERS]:'officer'},counts=Object.fromEntries(Object.keys(types).map(k=>[k,0]));
  for(const r of targets){const root=r.path.split('/')[0];let record;try{record=await this.read.call({app:{vault:{read:async()=>r.content}}},{path:r.path});}catch(e){}if(!record||record.schema_version!==1||record.record_type!==types[root])throw Error('Unrecognised register file: '+r.path+'. Move unrelated files out of the reserved register folders or resolve damaged headers before clearing.');counts[root]++;}
  if(!targets.length)throw Error('The register is already empty.');return {targets,counts};
 }
 async rememberRecovery(dest){this.journalSettings.lastBackupAt=new Date().toISOString();this.journalSettings.lastBackupDirectory=require('path').dirname(dest);try{await this.saveData(this.journalSettings);}catch(e){new Notice('Recovery backup saved but its date could not be remembered.');}}
 async clearRegisterForm(){this.redactionGuard();const capture=await this.captureBackup(),plan=await this.clearPlan(capture);new RecoveryActionModal(this,'clear',capture,plan).open();}
 async clearRegister(approved,confirmation,password){return this.locked(async()=>{
  if(confirmation!=='CLEAR')throw Error('Type CLEAR to confirm.');const before=await this.captureBackup();if(!this.sameCapture(approved,before))throw Error('Register changed since preview. Reopen Clear register.');const plan=await this.clearPlan(before);
  const recovery=await this.saveBackupCopy(before,password,'Share-Register-before-clear');if(!recovery)return false;
  const current=await this.captureBackup();if(!this.sameCapture(before,current))throw Error('Register changed while choosing the recovery location. Nothing was cleared.');this.redactionGuard();
  const vault=this.app.vault,attempted=[];
  try{
   for(const r of plan.targets){await this.checkBackupPath(r.path);const f=vault.getAbstractFileByPath(r.path);if(!f||await vault.read(f)!==r.content)throw Error('Register changed during clear: '+r.path);attempted.push(r);await vault.delete(f);}
   const verified=await this.captureBackup();if(JSON.stringify(verified.records)!==JSON.stringify(before.records.filter(r=>organisationPath(r.path))))throw Error('Clear verification failed.');
  }catch(e){
   try{for(const r of attempted){await this.checkBackupPath(r.path);const f=vault.getAbstractFileByPath(r.path);if(!f){await this.folder(r.path.split('/').slice(0,-1).join('/'));await vault.create(r.path,r.content);}else if(await vault.read(f)!==r.content)throw Error('File changed during clear: '+r.path);}
    for(const r of attempted){const f=vault.getAbstractFileByPath(r.path);if(!f||await vault.read(f)!==r.content)throw Error('Rollback verification failed: '+r.path);}
   }catch(rollback){throw Error('Clear and automatic rollback failed. Use recovery copy at '+recovery+'. '+text(rollback.message||rollback));}
   throw Error('Clear failed; removed records restored. Recovery copy: '+recovery+'. '+text(e.message||e));
  }
  await this.rememberRecovery(recovery);new Notice('Register cleared. Organisation details, documents and settings retained. Recovery copy: '+recovery,12000);return true;
 });}
 async repairRegisterForm(){this.redactionGuard();const before=await this.captureBackup(),s=await this.inspectBackupRecords(before.records);if(!s.rec.repairableTranches?.length)throw Error('No safe journal-based repair is available. Review Reconciliation.');new RecoveryActionModal(this,'repair',before,{ids:s.rec.repairableTranches}).open();}
 async repairRegister(approved,password){return this.locked(async()=>{
  const before=await this.captureBackup();if(!this.sameCapture(approved,before))throw Error('Register changed since preview. Reopen Repair register.');const s=await this.inspectBackupRecords(before.records),ids=s.rec.repairableTranches||[];if(!ids.length)throw Error('No safe journal-based repair is available. Review Reconciliation.');
  const recovery=await this.saveBackupCopy(before,password,'Share-Register-before-repair');if(!recovery)return false;
  const current=await this.captureBackup();if(!this.sameCapture(before,current))throw Error('Register changed while choosing the recovery location. Nothing was repaired.');this.redactionGuard();
  try{
   for(const id of ids){const fresh=await this.snapshot();if(!fresh.rec.repairableTranches?.includes(id))throw Error('Repair conditions changed. Review Reconciliation.');await this.project(fresh.tranches.find(t=>t.id===id),fresh,fresh.journals.get(id).state);}
   const verified=await this.captureBackup(),after=await this.inspectBackupRecords(verified.records),stable=rs=>rs.filter(r=>r.path.startsWith(JOURNALS+'/')||r.path.startsWith(OFFICERS+'/')||organisationPath(r.path));if(JSON.stringify(stable(verified.records))!==JSON.stringify(stable(before.records))||after.rec.issues.length)throw Error('Repair verification failed.');
   await this.rememberRecovery(recovery);new Notice('Register repaired from the journal. '+(after.rec.ok?'Reconciled.':'Capital allocation differences remain; review Reconciliation.')+' Recovery copy: '+recovery,12000);return true;
  }catch(e){throw Error('Repair did not complete. Review Reconciliation before retrying, or restore the recovery copy at '+recovery+'. '+text(e.message||e));}
 });}
 async captureBackup(){
  const vault=this.app.vault;const files=()=>{const records=vault.getMarkdownFiles().filter(f=>[MEMBERS,TRANCHES,JOURNALS,OFFICERS].some(d=>f.path.startsWith(d+'/')));const all=vault.getFiles?.()||vault.getMarkdownFiles();return [...records,...all.filter(f=>organisationPath(f.path))].sort((a,b)=>a.path.localeCompare(b.path));};const read=async f=>Backup.isDocument(f.path)?require('buffer').Buffer.from(await vault.readBinary(f)).toString('base64'):vault.read(f);
  const list=files();if(list.length>=20000)throw Error('Too many register records.');Backup.verifyPaths(list.map(f=>f.path));let bytes=0;const records=[];
  for(const f of list){await this.checkBackupPath(f.path);if(Number.isFinite(f.stat?.size)&&f.stat.size>Backup.MAX-bytes)throw Error('Register exceeds the backup size limit.');const content=await read(f);bytes+=require('buffer').Buffer.byteLength(content,Backup.isDocument(f.path)?'base64':'utf8');if(bytes>Backup.MAX)throw Error('Register exceeds the backup size limit.');records.push({path:f.path,content});}
  const again=files();if(again.length!==list.length||again.some((f,i)=>f.path!==records[i].path))throw Error('Register changed during backup; please retry.');
  for(let i=0;i<again.length;i++)if(await read(again[i])!==records[i].content)throw Error('Register changed during backup; please retry.');
  const config=Backup.settings(this.journalSettings),s=await this.inspectBackupRecords(records);
  return {records,config,summary:{members:s.members.length,tranches:s.tranches.length,officers:s.officers.length,officerIssues:s.officerIssues.length,reconciled:s.rec.ok,issues:s.rec.issues.length}};
 }
 async inspectBackupRecords(records){
  const map=new Map(records.map(r=>[r.path,r.content]));const fake={app:{vault:{getMarkdownFiles:()=>records.filter(r=>!organisationPath(r.path)).map(r=>({path:r.path})),read:async f=>map.get(f.path)}},read:this.read,loadJournals:this.loadJournals,compareJournals:this.compareJournals};
  return this.snapshot.call(fake);
 }
 async checkBackupPath(relative){
  Backup.verifyPaths([relative]);const adapter=this.app.vault.adapter,base=adapter?.getBasePath?.();if(!base)return;
  const fs=require('fs').promises,path=require('path');let cur=base;const parts=relative.split('/');
  for(let i=0;i<parts.length;i++){cur=path.join(cur,parts[i]);try{const st=await fs.lstat(cur);if(st.isSymbolicLink()||(i===parts.length-1?!st.isFile():!st.isDirectory()))throw Error('Register path is not a regular file/directory: '+relative);}catch(e){if(e.code==='ENOENT')return;throw e;}}
 }
 async chooseBackupPath(defaultPath,ext){
  let remote;try{remote=require('@electron/remote');}catch(e){try{remote=require('electron').remote;}catch(_){}}
  if(typeof remote?.dialog?.showSaveDialog==='function'){try{const opts={title:'Save register backup',defaultPath,filters:[{name:'Register backup',extensions:[ext]}],properties:['createDirectory']};const parent=remote.getCurrentWindow?.();const result=parent?await remote.dialog.showSaveDialog(parent,opts):await remote.dialog.showSaveDialog(opts);return result.canceled||!result.filePath?null:result.filePath;}catch(e){}}
  return new Promise(resolve=>new CSVPathModal(this,defaultPath,r=>resolve(r?.path||null),ext,'Save register backup').open());
 }
 async saveBackupCopy(capture,password,label='Share-Register'){
  const fs=require('fs').promises,path=require('path'),os=require('os'),ext=password?'csrbackup':'zip';const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  let folder=this.journalSettings.lastBackupDirectory||path.join(os.homedir(),'Documents');try{if(!(await fs.stat(folder)).isDirectory())folder=os.homedir();}catch(e){folder=os.homedir();}
  const chosen=await this.chooseBackupPath(path.join(folder,label+'-'+stamp+'.'+ext),ext);if(!chosen)return null;
  const dest=validateArchivePath(chosen,ext),realParent=await fs.realpath(path.dirname(dest)),base=this.app.vault.adapter?.getBasePath?.();
  if(base){const relative=path.relative(await fs.realpath(base),realParent);if(relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative)))throw Error('Save backups outside the vault.');}
  this.redactionGuard();const zip=Backup.encode(capture.records,capture.config,capture.summary,this.manifest?.version||'0.6.8');const data=password?await Backup.encrypt(zip,password):zip;
  let created=false;try{const handle=await fs.open(dest,'wx',0o600);created=true;try{await handle.writeFile(data);await handle.sync();}finally{await handle.close();}const actual=await fs.readFile(dest);if(!actual.equals(data))throw Error('Written backup verification failed.');Backup.decode(password?await Backup.decrypt(actual,password):actual);}catch(e){if(created)await fs.unlink(dest).catch(()=>{});throw e;}
  return dest;
 }
 async createLocalBackup(password){return this.locked(async()=>{const capture=await this.captureBackup(),dest=await this.saveBackupCopy(capture,password);if(!dest)return false;this.journalSettings.lastBackupAt=new Date().toISOString();this.journalSettings.lastBackupDirectory=require('path').dirname(dest);try{await this.saveData(this.journalSettings);}catch(e){new Notice('Backup saved but its date could not be remembered.');}new Notice('Backup saved and verified: '+dest,10000);return true;});}
 async previewLocalBackup(file,password){
  this.redactionGuard();if(!file||file.size>Backup.MAX+8*1024*1024)throw Error('Choose a backup smaller than 136 MiB.');const bytes=require('buffer').Buffer.from(await file.arrayBuffer());const encrypted=Backup.encrypted(bytes);const copy=Backup.decode(encrypted?await Backup.decrypt(bytes,password):bytes);const s=await this.inspectBackupRecords(copy.records);
  return {...copy,encrypted,summary:{members:s.members.length,tranches:s.tranches.length,officers:s.officers.length,officerIssues:s.officerIssues.length,reconciled:s.rec.ok,issues:s.rec.issues.length}};
 }
 async applyBackupRecords(records,previous){
  const vault=this.app.vault,oldPaths=new Set(previous.map(r=>r.path)),target=new Set(records.map(r=>r.path));
  // Case/Unicode variants would be ambiguous on common Mac/Windows filesystems.
  Backup.verifyPaths([...new Set([...target,...oldPaths])]);
  for(const p of [...target,...oldPaths])await this.checkBackupPath(p);
  for(const r of records){const parts=r.path.split('/');for(let i=1;i<parts.length;i++)await this.folder(parts.slice(0,i).join('/'));const f=vault.getAbstractFileByPath(r.path);if(f){if(!oldPaths.has(r.path))throw Error('Unexpected existing file: '+r.path);if(Backup.isDocument(r.path)){const b=require('buffer').Buffer.from(r.content,'base64');await vault.modifyBinary(f,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));}else await vault.modify(f,r.content);}else if(Backup.isDocument(r.path)){const b=require('buffer').Buffer.from(r.content,'base64');await vault.createBinary(r.path,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));}else await vault.create(r.path,r.content);}
  for(const p of oldPaths)if(!target.has(p)){const f=vault.getAbstractFileByPath(p);if(f)await vault.delete(f);}
 }
 async restoreLocalBackup(copy,password){return this.locked(async()=>{
  const before=await this.captureBackup(),legacy=copy.manifest.version===1,preserve=p=>(legacy&&organisationPath(p))||(copy.manifest.version<3&&p.startsWith(OFFICERS+'/'));copy={...copy,records:[...copy.records,...before.records.filter(r=>preserve(r.path))]};const recovery=await this.saveBackupCopy(before,password,'Share-Register-before-restore');if(!recovery)return false;
  // Preflight before modifying anything, including conflicts not represented by Markdown records.
  const vault=this.app.vault,oldSet=new Set(before.records.map(r=>r.path));Backup.verifyPaths([...new Set([...oldSet,...copy.records.map(r=>r.path)])]);for(const r of copy.records){await this.checkBackupPath(r.path);if(vault.getAbstractFileByPath(r.path)&&!oldSet.has(r.path))throw Error('Unexpected existing file: '+r.path);}
  const current=await this.captureBackup();if(JSON.stringify(current.records)!==JSON.stringify(before.records)||JSON.stringify(current.config)!==JSON.stringify(before.config))throw Error('Register changed while choosing the recovery location. Try again.');
  const oldSettings={...this.journalSettings};
  try{
   await this.applyBackupRecords(copy.records.filter(r=>!preserve(r.path)),before.records.filter(r=>!preserve(r.path)));
   const verified=await this.captureBackup();const sorted=rs=>[...rs].sort((a,b)=>a.path.localeCompare(b.path));if(JSON.stringify(verified.records)!==JSON.stringify(sorted(copy.records)))throw Error('Restored records do not match backup.');
   const counters={...(oldSettings.idCounters||{})};for(const [k,n] of Object.entries(copy.settings.idCounters||{}))counters[k]=Math.max(counters[k]||0,n);
   this.journalSettings={...oldSettings,...copy.settings,idCounters:counters,initialSetupComplete:true,lastBackupAt:new Date().toISOString(),lastBackupDirectory:require('path').dirname(recovery)};await this.saveData(this.journalSettings);
   this.applyDedicatedRibbon();this.enforceManagedReading();
   new Notice('Restoration complete. '+(verified.summary.reconciled?'Reconciled.':'Reconciliation requires attention.')+' Recovery copy: '+recovery,12000);
   return true;
  }catch(e){
   this.journalSettings=oldSettings;try{
    // Only reverse paths that this restore was authorised to touch.
    const touched=new Set([...oldSet,...copy.records.map(r=>r.path)].filter(p=>!preserve(p))),existing=[...touched].filter(p=>vault.getAbstractFileByPath(p)).map(path=>({path}));await this.applyBackupRecords(before.records.filter(r=>!preserve(r.path)),existing);await this.saveData(oldSettings);
   }catch(rollback){throw Error('Restore and automatic rollback failed. Use recovery copy at '+recovery+'. '+text(rollback.message||rollback));}
   throw Error('Restore failed; original register restored. Recovery copy: '+recovery+'. '+text(e.message||e));
  }
 });}

 async exportCSV(){this.redactionGuard();const {members,rec}=await this.snapshot();this.redactionGuard();if(rec.issues.some(e=>e.includes('Missing YAML')||e.includes('Invalid YAML')||e.includes('Unexpected record type')||e.includes('Unsupported schema')))throw Error('Resolve unreadable records before exporting.');const lines=[['Member ID','Name','Representative','Address line 1','Address line 2','Post / ZIP code','Email','Phone','Status','Member since','Membership ended','Nominee','Nominee member ID','Nominee relationship','Nominee address line 1','Nominee address line 2','Nominee post / ZIP code','Nominee email','Nominee phone','Tranche','Quantity','Acquired','Holding reference','Accepts formal notices by email','Notice email','Notice purposes'].map(csv).join(',')];for(const m of members){if(!Array.isArray(m.holdings))throw Error('Invalid holdings: '+m.id);for(const h of m.holdings.length?m.holdings:[{}])lines.push([m.id,m.name,m.representative,m.address_line_1,m.address_line_2,m.postal_code,m.email,m.phone,m.status,m.memberSince,m.memberCeased,m.nominee,m.nomination?.member_id,m.nomineeDetails.relationship,m.nomineeDetails.address_line_1,m.nomineeDetails.address_line_2,m.nomineeDetails.postal_code,m.nomineeDetails.email,m.nomineeDetails.phone,h?.tranche_id,h?.quantity,h?.acquired,h?.holding_reference,noticeDetails(m,m.email).accepted?'Yes':'No',noticeDetails(m,m.email).accepted?noticeDetails(m,m.email).email:'',m.email_notice_purpose].map(csv).join(','));}await this.saveCSV('Share Register',lines.join('\r\n')+'\r\n');}
 async loadJournals(tranches,rec){const groups=new Map();for(const f of this.app.vault.getMarkdownFiles().filter(f=>f.path.startsWith(JOURNALS+'/'))){try{const p=await this.read(f);const t=p.tranche_id,n=p.journal_sequence;if(p.record_type!=='transaction_journal'||p.schema_version!==1||!tranches.some(x=>x.id===t)||!Number.isSafeInteger(n)||n<1)throw Error('Invalid journal header');if(!groups.has(t))groups.set(t,{parts:[],events:[],error:null});const g=groups.get(t);g.parts.push({n,f,events:J.decode(await this.app.vault.read(f))});}catch(e){rec.issues.push(`${f.path}: ${e.message}`);}}
 for(const [t,g] of groups){try{g.parts.sort((a,b)=>a.n-b.n);g.parts.forEach((p,i)=>{if(p.n!==i+1)throw Error('Missing or duplicate journal segment');});g.events=g.parts.flatMap(p=>p.events);g.state=J.replay(g.events,t);}catch(e){g.error=e.message;rec.issues.push(`${t}: ${e.message}`);}}return groups;}
 compareJournals(members,tranches,journals,rec){const ids=new Set(),projectionIssues=[];const mismatch=(id,message)=>{rec.issues.push(message);projectionIssues.push(id);};for(const g of journals.values())for(const e of g.events||[]){if(ids.has(e.id))rec.issues.push('Duplicate transaction ID: '+e.id);ids.add(e.id);}for(const t of tranches){const g=journals.get(t.id);if(!g?.state){rec.issues.push(`${t.id}: journal missing or invalid`);continue;}const st=g.state;for(const e of g.events||[])if(e.type==='LOAN_CONVERSION'&&e.loan_pence!==capital(e.quantity,t.nominal))rec.issues.push(t.id+': loan conversion amount differs from nominal capital ('+e.id+')');const r=rec.rows.find(x=>x.id===t.id);if(r)r.journal=[...st.lots.values()].flat().reduce((s,h)=>s+h.quantity,0);if(st.issued!==t.issued||st.cancelled!==t.cancelled)mismatch(t.id,`${t.id}: tranche totals differ from journal`);for(const id of st.lots.keys())if(!members.some(m=>m.id===id))rec.issues.push(`${t.id}: journal references unknown member ${id}`);for(const m of members){const a=(Array.isArray(m.holdings)?m.holdings:[]).filter(h=>h.tranche_id===t.id).map(h=>[h.quantity,text(h.acquired),text(h.holding_reference)]);const b=(st.lots.get(m.id)||[]).map(h=>[h.quantity,text(h.acquired),text(h.holding_reference)]);if(JSON.stringify(a)!==JSON.stringify(b))mismatch(t.id,`${t.id}: journal holding differs for ${m.id}`);}}rec.repairableTranches=projectionIssues.length===rec.issues.length?[...new Set(projectionIssues)]:[];rec.ok=!rec.issues.length&&rec.rows.every(r=>r.difference===0);}
 async locked(fn){this.redactionGuard();if(this.txBusy)throw Error('Transaction operation already running');this.txBusy=true;this.statusEpoch=(this.statusEpoch||0)+1;this.setReconciliationStatus('checking');try{return await fn();}finally{this.txBusy=false;this.schedule();}}
 async reserveReference(prefix,s){
  const isTranche=/^ISSUE-\d{4}$/.test(prefix);
  if(!['MEM','TXN'].includes(prefix)&&!isTranche)throw Error('Unknown reference type');
  if(!s)s=await this.snapshot();
  if(s.rec?.issues?.some(e=>e!=='No valid share tranches recorded.'&&!/journal holding differs|tranche totals differ|journal references unknown member/.test(e)))throw Error('Resolve register integrity exceptions before allocating new references.');
  const counters=this.journalSettings.idCounters||{};
  let high=counters[prefix]??0;
  if(!Number.isSafeInteger(high)||high<0)throw Error('Invalid saved reference counter. Review register settings.');
  const take=id=>{const match=text(id).match(new RegExp('^'+prefix+'-(\\d+)$',isTranche?'i':''));if(match){const n=Number(match[1]);if(!Number.isSafeInteger(n))throw Error('Reference exceeds safe integer limit');high=Math.max(high,n);}};
  if(prefix==='MEM')for(const m of s.members){take(m.id);take(m.nomination?.member_id);}
  if(isTranche){for(const t of s.tranches||[])take(t.id);for(const id of s.journals.keys())take(id);}
  for(const g of s.journals.values())for(const e of g.events||[]){if(prefix==='TXN')take(e.id);else if(isTranche)take(e.tranche_id);else{take(e.member_id);take(e.recipient_id);}}
  if(high>=Number.MAX_SAFE_INTEGER)throw Error('Reference space exhausted');
  const next=high+1;this.journalSettings.idCounters={...counters,[prefix]:next};
  // Persist before issuing a reference. Failed writes may leave gaps; never recycle them.
  await this.saveData(this.journalSettings);
  return prefix+'-'+String(next).padStart(isTranche?2:prefix==='MEM'?6:8,'0');
 }
 async txEvent(t,seq,type,extra,s){return {seq,id:await this.reserveReference('TXN',s),tranche_id:t,type,recorded_at:new Date().toISOString(),...extra};}
 journalPath(t,n){if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(t))throw Error('Invalid tranche ID');return `${JOURNALS}/${t}-Journal-${String(n).padStart(3,'0')}.md`;}
 async appendJournal(t,g,e){const last=g.parts[g.parts.length-1];const next=[...last.events,e];const encoded=J.encode(t,last.n,next);if(next.length>this.journalSettings.maxTransactions||new TextEncoder().encode(encoded).length>this.journalSettings.maxBytes){await this.app.vault.create(this.journalPath(t,last.n+1),J.encode(t,last.n+1,[e]));}else{await this.app.vault.process(last.f,old=>{if(JSON.stringify(J.decode(old))!==JSON.stringify(last.events))throw Error('Journal changed; retry');return encoded;});}}
 async project(t,s,st,event=null){for(const m of s.members){const other=m.holdings.filter(h=>h.tranche_id!==t.id), desired=st.lots.get(m.id)||[];const current=m.holdings.filter(h=>h.tranche_id===t.id);if(JSON.stringify(current.map(h=>[h.quantity,text(h.acquired),text(h.holding_reference)]))!==JSON.stringify(desired.map(h=>[h.quantity,text(h.acquired),text(h.holding_reference)])))await this.change(m.file,p=>{p.holdings=[...other,...desired];activity(p,event&&(event.member_id===m.id||event.recipient_id===m.id)?`${TX_LABEL[event.type]||event.type}: ${event.type==='CORRECTION'?txQuantity(event):event.quantity} shares in ${t.id} (${event.id})`:`Holdings rebuilt from journal: ${t.id}`);});}if(t.issued!==st.issued||t.cancelled!==st.cancelled)await this.change(t.file,p=>{p.shares_issued=st.issued;p.shares_cancelled=st.cancelled;});}

 transactionForm(s,type,memberId,after,trancheId){const ts=s.tranches.filter(t=>s.journals.get(t.id)?.state&&(!trancheId||t.id===trancheId));const ms=s.members.filter(m=>(!memberId||m.id===memberId)&&canSource(m,type));if(!ts.length||!ms.length)throw Error('Create a tranche and an eligible member first. Pending applications must use Activate membership.');new Form(this,'Record '+TX_LABEL[type].toLowerCase(),[field('tranche','Tranche',ts[0].id,{options:ts.map(t=>[t.id,t.id])}),field('member','Member',memberId||'',{members:ms}),...(type==='TRANSFER'?[field('recipient','Recipient member','',{members:v=>s.members.filter(x=>x.id!==v.member&&active(x)),emptyLabel:'Select recipient…'})]:[]),field('quantity',type==='CORRECTION'?'Adjustment':'Quantity'),field('effective','Effective date (YYYY-MM-DD)',type==='LOAN_CONVERSION'&&memberId?ms[0].memberCeased:today()),...(['ALLOCATE','ISSUE','CORRECTION'].includes(type)?[field('holding_reference',type==='CORRECTION'?'Holding reference (optional; for increases only)':'Holding reference (optional — e.g. certificate number)')]:[]),field('reference',type==='CORRECTION'&&!evidenceRequired(this.journalSettings,type)?'Reference / reason (required for non-active members)':refLabel(this.journalSettings,type,['ALLOCATE','CORRECTION'].includes(type)?'Reference / reason':type==='TRANSFER'?'Transfer approval reference':type==='DONATION'?'Donation approval reference':type==='LOAN_CONVERSION'?'Loan / accounting reference':'Approval / settlement reference'))],v=>this.locked(async()=>{const fresh=await this.snapshot();if(fresh.rec.issues.length)throw Error('Resolve data integrity exceptions first.');if(!['ALLOCATE','CORRECTION'].includes(type)&&!fresh.rec.ok)throw Error('Resolve capital allocation differences before recording business movements.');const t=fresh.tranches.find(x=>x.id===v.tranche),m=fresh.members.find(x=>x.id===v.member),g=fresh.journals.get(v.tranche);if(!t||!m||!g?.state||(trancheId&&(v.tranche!==trancheId||v.member!==memberId)))throw Error('Invalid member or tranche');if(!canSource(m,type))throw Error('Transaction is not available for this membership status.');if(evidenceRequired(this.journalSettings,type)&&!v.reference.trim())throw Error('Evidence required');const delta=type==='CORRECTION'?signedAdjustment(v.quantity):null,q=delta===null?integer(v.quantity,'quantity',1):Math.abs(delta),d=date(v.effective);if(!active(m)&&delta>0)throw Error('Cannot increase a non-active member holding.');if(!active(m)&&delta!==null&&!v.reference.trim())throw Error('Evidence required for correcting a non-active member holding.');if(delta!==null){const current=safeSum(m.holdings.filter(h=>h.tranche_id===t.id).map(h=>h.quantity));const next=current+delta;if(current===null||!Number.isSafeInteger(next)||next<0)throw Error('Adjustment would produce an invalid or negative holding.');const previous=s.members.find(x=>x.id===m.id);const displayed=previous&&safeSum(previous.holdings.filter(h=>h.tranche_id===t.id).map(h=>h.quantity));if(displayed!==current)throw Error('Holding changed since the form opened. Reopen it to review the updated balance.');}if(!d||d>today())throw Error('Enter a completed effective date');if(closed(m)&&type==='TRANSFER'&&d<m.memberCeased&&m.closureReason==='death')throw Error('Death-related transfer cannot precede the membership end date.');if(type==='LOAN_CONVERSION'&&(d!==m.memberCeased||capital(q,t.nominal)===null))throw Error('Record the loan conversion effective on the membership end date, with a valid nominal value.');if(type==='TRANSFER'&&(!fresh.members.some(x=>x.id===v.recipient&&active(x))||v.recipient===m.id))throw Error('Select a different active recipient member');const e=await this.txEvent(t.id,g.events.length+1,type,{member_id:m.id,...(type==='LOAN_CONVERSION'?{loan_pence:capital(q,t.nominal)}:{}),...(type==='TRANSFER'?{recipient_id:v.recipient}:{}),quantity:q,...(delta!==null?{quantity_delta:delta}:{}),effective:d,acquired:d,...((['ALLOCATE','ISSUE'].includes(type)||delta>0)&&text(v.holding_reference).trim()?{holding_reference:text(v.holding_reference).trim()}:{}),reference:v.reference.trim()},fresh);const st=J.replay([...g.events,e],t.id);await this.appendJournal(t.id,g,e);try{await this.project(t,fresh,st,e);if(type==='DONATION'&&!closed(m)&&!(st.lots.get(m.id)||[]).length&&!m.holdings.some(h=>h.tranche_id!==t.id&&h.quantity>0))new Notice('All holdings exhausted. Review membership cessation; member record retained.',10000);if(['ALLOCATE','CORRECTION'].includes(type)){const diff=st.issued-st.cancelled-[...st.lots.values()].flat().reduce((sum,l)=>sum+l.quantity,0);if(diff!==0)new Notice(`${t.id}: ${Math.abs(diff)} shares ${diff<0?'overallocated':'unallocated'} — see Reconciliation`,10000);}if(after)await after();}catch(err){new Notice('Journal committed; do NOT resubmit. Review Reconciliation and use Repair register if offered. '+err.message,15000);} }),v=>{const approval='By confirming, you attest that applicable rules and approvals are satisfied.';if(type==='CORRECTION')return 'Use + to increase or − to reduce the holding. '+correctionPreview(s,v)+' '+approval;const hint=movementQuantityHint(s,v,type);if(type==='LOAN_CONVERSION'){const t=ts.find(t=>t.id===v.tranche),q=Number(v.quantity);return hint+'Loan amount: '+money(capital(q,t?.nominal))+' · Shares are cancelled; no cash repayment is recorded. Confirm the liability has been recorded. '+approval;}if(type==='DONATION')return hint+'Confirm the donation has been accepted and shares will be cancelled without repayment. '+approval;return hint+approval;},false,({ALLOCATE:'Confirm allocation',ISSUE:'Confirm issuance',CORRECTION:'Confirm correction',TRANSFER:'Confirm transfer',DONATION:'Confirm donation',WITHDRAWAL:'Confirm withdrawal',LOAN_CONVERSION:'Confirm conversion'})[type]||'Confirm transaction').open();}
 async nomineeTransferForm(m,after){
  const s=await this.snapshot(),owner=s.members.find(x=>x.id===m.id);if(!deathClosure(owner))throw Error('Close membership due to death before transferring to a nominee.');if(!owner?.nomineeResolved)throw Error('Record a valid nomination first.');if(!s.rec.ok)throw Error('Reconcile the register before recording transfers.');
  const groups=holdingGroups(owner.holdings).filter(g=>g.quantity>0);if(!groups.length)throw Error('No shares to transfer.');
  const n=owner.nomination,existing=s.members.filter(x=>x.id!==owner.id&&(active(x)||pendingMember(x))),needsApproval=v=>v.recipient==='new'||existing.some(x=>x.id===v.recipient&&pendingMember(x)),options=n.member_id?existing.filter(x=>x.id===n.member_id).map(x=>[x.id,x.name+' — '+x.id]):[['','Select recipient'],['new','Create and activate member: '+n.name],...existing.map(x=>[x.id,'Match to '+x.name+' — '+x.id])];
  const defs=[field('recipient','Recipient',n.member_id||'',{members:n.member_id?existing.filter(x=>x.id===n.member_id):[{id:'new',name:'Create and activate member: '+n.name,action:true},...existing],emptyLabel:'Select recipient…'}),...(n.member_id?[]:[field('duplicate_confirm','Possible matching member — create a separate record?','',{radio:[['','No — match existing'],['CREATE','Yes — a different person']],when:v=>v.recipient==='new'&&possibleDuplicate(existing,n)})]),field('approve_membership','Recipient membership approval','',{radio:[['','Not yet approved'],['APPROVED','Approved — activate with transfer']],when:needsApproval}),field('membership_reference',refLabel(this.journalSettings,'ACTIVATE','Membership approval reference'),'',{when:needsApproval}),...groups.map((g,i)=>field('q'+i,g.id+' — shares to transfer (up to '+countLabel(g.quantity)+')',String(g.quantity))),field('effective','Effective date (YYYY-MM-DD)',today()),field('reference',refLabel(this.journalSettings,'TRANSFER','Authorisation reference / reason'))];
  new Form(this,'Transfer shares to nominee',defs,v=>this.executeNomineeTransfer(s,owner,groups,v,after),v=>{const who=options.find(x=>x[0]===v.recipient)?.[1]||'Select recipient';let quantities;try{quantities=groups.map((g,i)=>{const q=integer(v['q'+i],'shares');if(q>g.quantity)throw Error('Quantity exceeds available shares.');return q?g.id+': '+countLabel(q):'';}).filter(Boolean);}catch(e){return e.message;}return who+' · '+(quantities.join(' · ')||'No shares selected')+'. Issued and outstanding shares unchanged. Confirm the transfer and membership approvals are satisfied.';},false,'Confirm transfer').open();
 }
 async executeNomineeTransfer(original,owner,groups,v,after){return this.locked(async()=>{
  let s=await this.snapshot(),current=s.members.find(x=>x.id===owner.id);if(!deathClosure(current))throw Error('Close membership due to death before transferring to a nominee.');if(!s.rec.ok||!current?.nomineeResolved)throw Error('Reconcile the register and check the nomination first.');
  if(JSON.stringify(current.nomination)!==JSON.stringify(owner.nomination))throw Error('Nomination changed. Reopen the form.');if(JSON.stringify(current.holdings)!==JSON.stringify(owner.holdings))throw Error('Holdings changed. Reopen the form.');
  const n=current.nomination,d=date(v.effective);if(!d||d<current.memberCeased||d>today())throw Error('A completed effective date is required.');if(evidenceRequired(this.journalSettings,'TRANSFER')&&!v.reference.trim())throw Error('Evidence required');
  const wanted=[];for(let i=0;i<groups.length;i++){const g=groups[i],q=integer(v['q'+i],'shares'),now=holdingGroups(current.holdings).find(x=>x.id===g.id)?.quantity||0;if(now!==g.quantity||q>now)throw Error('Holdings changed or quantity exceeds available shares. Reopen the form.');if(q)wanted.push({id:g.id,q});}if(!wanted.length)throw Error('Select at least one share to transfer.');
  let recipient=v.recipient;if(n.member_id&&recipient!==n.member_id)throw Error('Select the nominated member.');if(!recipient||recipient===current.id||(!n.member_id&&recipient!=='new'&&s.members.filter(x=>x.id===recipient&&(active(x)||pendingMember(x))).length!==1))throw Error('Select a valid recipient.');
  if(recipient!=='new'&&!s.members.some(x=>x.id===recipient&&(active(x)||pendingMember(x))))throw Error('Recipient is not eligible: membership closed or missing.');const newMember=recipient==='new',activateRecipient=newMember||s.members.some(x=>x.id===recipient&&pendingMember(x));if(activateRecipient&&(v.approve_membership!=='APPROVED'||(evidenceRequired(this.journalSettings,'ACTIVATE')&&!text(v.membership_reference).trim())))throw Error('Recipient membership must be approved before transfer. Record membership approval evidence if required.');if(newMember&&n.member_id)throw Error('Nominee is already a member.');
  if(newMember){if(possibleDuplicate(s.members.filter(x=>x.id!==current.id),n)&&v.duplicate_confirm!=='CREATE')throw Error('A member with the same name or email exists. Match the existing member or explicitly confirm this is a different person.');recipient=await this.reserveReference('MEM',s);}
  // Preflight every tranche before creating a member or writing any journal.
  const plan=[];for(const {id,q} of wanted){const t=s.tranches.find(x=>x.id===id),g=s.journals.get(id);if(!t||!g?.state)throw Error('Invalid tranche '+id);const event=await this.txEvent(id,g.events.length+1,'TRANSFER',{member_id:current.id,recipient_id:recipient,quantity:q,effective:d,reference:'Nominee transfer — '+v.reference.trim()},s);plan.push({t,g,event,state:J.replay([...g.events,event],id)});}
  let completed=0,memberCreated=false;
  try{
   if(newMember){const p={schema_version:1,record_type:'shareholder',member_id:recipient,name:n.name,representative:'',...contactDetails(n),member_since:d,status:'pending',nominee:null,holdings:[]};activity(p,'Record created for authorised nominee transfer');await this.create(MEMBERS,recipient,p,block+'\n\n## Notes\n');memberCreated=true;}
   if(!n.member_id){await this.change(current.file,p=>{p.nominee={member_id:recipient,relationship:n.relationship};activity(p,'Nomination linked to member '+recipient);});}
   for(const item of plan){s=await this.snapshot();if(!s.rec.ok)throw Error('Register changed or is not reconciled.');const g=s.journals.get(item.t.id),t=s.tranches.find(x=>x.id===item.t.id);if(!g?.state||JSON.stringify(g.events)!==JSON.stringify(item.g.events)||!s.members.some(x=>x.id===recipient&&(active(x)||(activateRecipient&&!completed&&pendingMember(x)))))throw Error('Journal or recipient changed.');await this.appendJournal(t.id,g,item.event);await this.project(t,s,item.state,item.event);completed++;if(activateRecipient&&completed===1){const target=s.members.find(x=>x.id===recipient);await this.markMembershipActive(target,d,v.membership_reference);}}
  }catch(e){throw Error('Transfer stopped after '+completed+' fully projected tranche(s). '+(memberCreated?'Recipient member has been created. ':'')+'Inspect transaction history and Reconciliation before retrying; a journal may already have been committed. '+text(e.message||e));}
  if(after)await after();new Notice('Nominee transfer recorded across '+completed+' tranche(s).');
 });}
 async showTransactions(root,tools,s){const options={all:true,state:this.transactionViewerState};button(tools,'Export CSV',()=>options.exportAction());const txButton=button(tools,'+ Record transaction',()=>{const menu=new Menu();for(const [label,type] of [['Allocate shares','ALLOCATE'],['Correct allocation','CORRECTION'],['Record issuance','ISSUE'],['Record withdrawal','WITHDRAWAL'],['Record donation','DONATION'],['Record transfer','TRANSFER'],['Convert to loan','LOAN_CONVERSION']])menu.addItem(item=>item.setTitle(label).onClick(()=>this.transactionForm(s,type)));const r=txButton.getBoundingClientRect();menu.showAtPosition({x:r.left,y:r.top});},true);txButton.setAttr('aria-haspopup','menu');if(reconciliationState(s.rec)==='error'&&s.rec.issues.length)root.createEl('p',{text:'Register has validation exceptions. Invalid journals may be excluded from this view; inspect Reconciliation.',cls:'csr-error'});journalViewer(root,this,transactionRows(s),options);}
 journalSettingsForm(){new Form(this,'Journal rollover settings',[field('count','Maximum records per file',this.journalSettings.maxTransactions),field('bytes','Maximum bytes per file',this.journalSettings.maxBytes)],async v=>{this.journalSettings={...this.journalSettings,maxTransactions:integer(v.count,'records',2),maxBytes:integer(v.bytes,'bytes',4096)};await this.saveData(this.journalSettings);}).open();}


 demoForm(){new Form(this,'Generate fictional demonstration data',[],v=>this.locked(async()=>{if(this.registerRecordFiles().length)throw Error('Demonstration data requires an empty register.');const t='ISSUE-2011-01';for(const [id,name] of [['MEM-DEMO-001','John Smith'],['MEM-DEMO-002','Morgan Example'],['MEM-DEMO-003','Taylor Example']]){const p={schema_version:1,record_type:'shareholder',member_id:id,name,representative:id==='MEM-DEMO-001'?'Jane Smith':'',email:id.toLowerCase()+'@example.com',address_line_1:'Fictional address',address_line_2:'',postal_code:'',phone:'',member_since:'2011-01-26',status:'active',nominee:null,holdings:[]};activity(p,'Fictional demonstration member created');await this.create(MEMBERS,id,p,block+'\n\n## Notes\n');}for(const [trancheId,description,day,nominal,price,allocations] of [[t,'Founding share issue (demonstration)','2011-01-26',1000,1000,[['MEM-DEMO-001',25],['MEM-DEMO-002',75]]],['ISSUE-2015-01','Second share issue (demonstration)','2015-06-01',2000,2200,[['MEM-DEMO-001',10],['MEM-DEMO-003',40]]],['ISSUE-2020-01','Third share issue (demonstration)','2020-06-01',1500,1500,[['MEM-DEMO-002',20],['MEM-DEMO-003',30]]]]){await this.createTranche({tranche_id:trancheId,description,issue_date:day,nominal_pence:nominal,issue_price_pence:price,shares_issued:trancheId===t?100:50,shares_cancelled:0,capital_reference:'Independent fictional capital record'});for(const [id,q] of allocations){const s=await this.snapshot(),g=s.journals.get(trancheId),tr=s.tranches.find(x=>x.id===trancheId);const e=await this.txEvent(trancheId,g.events.length+1,'ALLOCATE',{member_id:id,quantity:q,effective:day,acquired:day,holding_reference:`CERT-${trancheId}-${id}`,reference:'Synthetic demonstration data'},s);const st=J.replay([...g.events,e],trancheId);await this.appendJournal(trancheId,g,e);await this.project(tr,s,st);}} }),()=> 'Creates three fictional members and three share tranches in an empty register only.',false,'Generate demonstration data').open();}
 async openRegisterPage(page,trancheId,memberId,transactionId,options={}){
  this.redactionGuard();
  const l=await this.activate({collapse:options.collapse===true});if(!l)return;
  if(page==='Transactions')this.transactionViewerState={query:transactionId||'',transactionId:transactionId||'',type:'',tranche:trancheId||'',member:memberId||'',from:'',to:'',size:50,page:0,expanded:transactionId||''};
  if(options.resetSearch&&page==='Members'){l.view.query='';l.view.memberFilter='current';}
  l.view.page=page;l.view.officerId='';await l.view.render();if(options.disposals&&page==='Reconciliation')l.view.contentEl?.querySelector('.csr-disposal-section')?.scrollIntoView?.({block:'start'});if(options.membershipExceptions&&page==='Reconciliation')l.view.contentEl?.querySelector('.csr-membership-exceptions')?.scrollIntoView?.({block:'start'});
 }
 async activate({collapse=true}={}){
  if(this.stopped)return;
  const workspace=this.app.workspace;let l=workspace.getLeavesOfType(VIEW)[0];
  if(!l){l=workspace.getLeaf('tab');await l.setViewState({type:VIEW,active:true});}
  await workspace.revealLeaf(l);workspace.setActiveLeaf?.(l,{focus:true});
  if(collapse)this.collapseDedicatedSidebars();
  return l;
 }
};
