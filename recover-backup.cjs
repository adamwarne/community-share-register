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

// Standalone decrypt-and-verify utility. Password is read from stdin, not arguments.
(async()=>{
 const fs=require('fs').promises,B=require('buffer').Buffer;
 const [src,dest,...extra]=process.argv.slice(2);
 if(!src||!dest||extra.length||!dest.toLowerCase().endsWith('.zip'))throw Error('Usage: node recover-backup.cjs input.csrbackup output.zip (password via stdin)');
 const stat=await fs.stat(src);if(stat.size>Backup.MAX+8*1024*1024)throw Error('Backup too large.');
 const bytes=await fs.readFile(src);let data=bytes;
 if(Backup.encrypted(bytes)){if(process.stdin.isTTY)throw Error('Pass the password through stdin using the documented hidden-input command.');const chunks=[];let size=0;for await(const chunk of process.stdin){if((size+=chunk.length)>65536)throw Error('Password too long.');chunks.push(chunk);}const password=B.concat(chunks).toString('utf8');data=await Backup.decrypt(bytes,password);}
 Backup.decode(data);await fs.writeFile(dest,data,{flag:'wx',mode:0o600});process.stdout.write('Verified ZIP written. Contains personal data; store securely.\n');
})().catch(e=>{process.stderr.write(String(e.message||e)+'\n');process.exitCode=1;});
