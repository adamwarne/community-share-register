const fs=require('node:fs'),{spawnSync}=require('node:child_process'),path=require('node:path');
process.chdir(path.resolve(__dirname,'..'));
const files=fs.readdirSync('tests').filter(f=>/^test.*\.cjs$/.test(f)).sort();
for(const f of files){console.log('\n=== '+f+' ===');const r=spawnSync(process.execPath,['tests/'+f],{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);}
console.log('\nAll '+files.length+' suites passed.');
