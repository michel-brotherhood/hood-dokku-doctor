import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {collect,diagnose,parseReport} from '../src/doctor.js';
const fixture = () => JSON.parse(readFileSync(new URL('../examples/healthy.json',import.meta.url),'utf8'));
test('healthy report passes',()=>assert.deepEqual(diagnose(fixture()).summary,{pass:6,warn:0,unknown:0}));
test('nonstandard HTTPS listener is flagged, not called a routing failure',()=>{
 const s=fixture();s.reports['ports:report'].stdout='Port map: https:5000:5000';
 assert.ok(diagnose(s).findings.some(f=>f.id==='ports.nonstandard'&&f.status==='warn'));
});
test('detected ports used when explicit mapping is empty',()=>{
 const s=fixture();s.reports['ports:report'].stdout='Port map:\nPort map detected: http:80:5000';
 assert.equal(diagnose(s).summary.unknown,0);
});
test('missing plugin cannot produce a green report',()=>{
 const s=fixture();delete s.reports['ports:report'];assert.equal(diagnose(s).summary.unknown,1);
});
test('unrecognized report format stays unknown',()=>{
 const s=fixture();s.reports['ps:report'].stdout='Something changed';assert.equal(diagnose(s).summary.unknown,2);
});
test('stopped app warns',()=>{
 const s=fixture();s.reports['ps:report'].stdout='Deployed: true\nRunning: false';assert.equal(diagnose(s).summary.warn,1);
});
test('empty domain list warns',()=>{
 const s=fixture();s.reports['domains:report'].stdout='Domains app enabled: true\nDomains app vhosts:';assert.equal(diagnose(s).summary.warn,1);
});
test('invalid ports are unknown',()=>{
 for(const mapping of ['https:0:5000','http:80:65536','garbage']) {
  const s=fixture();s.reports['ports:report'].stdout=`Port map: ${mapping}`;assert.equal(diagnose(s).summary.unknown,1);
 }
});
test('app names cannot inject shell commands or command options',()=>{
 for(const app of ['--all','demo;id','demo$(id)','../demo','demo\nother',''])assert.throws(()=>collect(app,()=>assert.fail('must not execute')));
});
test('collector only invokes the four read-only commands without a shell',()=>{
 const calls=[];const s=collect('demo-web',(file,args,options)=>{calls.push({file,args,options});return '';});
 assert.equal(calls.length,4);assert.equal(Object.keys(s.reports).length,4);
 assert.deepEqual(calls.map(c=>c.args[0]),['domains:report','ports:report','proxy:report','ps:report']);
 for(const c of calls){assert.equal(c.file,'dokku');assert.equal(c.args[1],'demo-web');assert.equal(c.options.shell,false);assert.equal(c.options.timeout,15000);}
});
test('collector strips private stderr from failures',()=>{
 const s=collect('demo-web',()=>{throw new Error('SECRET_VALUE')});assert.ok(!JSON.stringify(s).includes('SECRET_VALUE'));assert.equal(diagnose(s).summary.unknown,4);
});
test('parser handles ANSI and CRLF',()=>assert.equal(parseReport('\u001b[32m Running: true\u001b[0m\r\n')['running'],'true'));
test('invalid snapshot rejected',()=>{for(const v of [null,{}, {schemaVersion:1,app:'x',reports:null}])assert.throws(()=>diagnose(v));});
test('CLI JSON contract, exclusive modes and exit codes',()=>{
 const run=args=>spawnSync(process.execPath,['src/cli.js',...args],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
 const good=run(['--fixture','examples/healthy.json','--json']);assert.equal(good.status,0);assert.equal(JSON.parse(good.stdout).app,'demo-web');
 for(const args of [[],['--app','demo','--fixture','examples/healthy.json'],['--bogus'],['--fixture','missing.json']])assert.equal(run(args).status,2);
 assert.equal(run(['--help']).status,0);
});
