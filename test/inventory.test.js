import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {diagnoseInventory,normalizeDomain} from '../src/inventory.js';
const healthy=JSON.parse(readFileSync(new URL('../examples/healthy.json',import.meta.url)));
function app(name,domains,enabled=true){const s=structuredClone(healthy);s.app=name;s.reports['domains:report'].stdout=`Domains app enabled: ${enabled}\nDomains app vhosts: ${domains}`;return s;}
const inventory=apps=>diagnoseInventory({schemaVersion:1,apps});
test('healthy apps have no duplicate domains',()=>assert.deepEqual(inventory([app('a','a.example'),app('b','b.example')]).summary,{pass:12,warn:0,unknown:0}));
test('case, trailing dot and IDN normalize to the same hostname',()=>{
 const result=inventory([app('b','DEMO.example.'),app('a','demo.example')]);
 assert.deepEqual(result.duplicates,[{domain:'demo.example',apps:['a','b']}]);assert.equal(result.summary.warn,1);
 assert.equal(normalizeDomain('BÜCHER.example.'),'xn--bcher-kva.example');
});
test('repeat within one app is not a cross-app conflict',()=>assert.equal(inventory([app('a','demo.example DEMO.example.')]).duplicates.length,0));
test('wildcard overlap is not an exact duplicate',()=>assert.equal(inventory([app('a','*.example.com'),app('b','demo.example.com')]).duplicates.length,0));
test('identical wildcard assignments are reported',()=>assert.equal(inventory([app('a','*.example.com'),app('b','*.example.com')]).duplicates.length,1));
test('disabled domains do not claim ownership',()=>assert.equal(inventory([app('a','demo.example',false),app('b','demo.example')]).duplicates.length,0));
test('missing reports remain unknown',()=>{const s=app('a','a.example');delete s.reports['domains:report'];assert.equal(inventory([s]).summary.unknown,1);});
test('invalid domain cannot yield all-pass result',()=>{const r=inventory([app('a','http://example.com')]);assert.equal(r.summary.unknown,1);});
test('invalid or repeated app input rejected',()=>{
 for(const input of [null,{}, {schemaVersion:1,apps:[]},{schemaVersion:1,apps:[null]},{schemaVersion:1,apps:[app('a','a.example'),app('a','b.example')]}])assert.throws(()=>diagnoseInventory(input));
});
test('CLI inventory outputs JSON and nonzero exit for duplicates',()=>{
 const r=spawnSync(process.execPath,['src/cli.js','--inventory','examples/duplicate-domains.json','--json'],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
 assert.equal(r.status,1);assert.equal(JSON.parse(r.stdout).duplicates[0].domain,'shared.example.com');
});
test('CLI rejects mixing inventory with a live command',()=>{
 const r=spawnSync(process.execPath,['src/cli.js','--app','a','--inventory','examples/duplicate-domains.json'],{cwd:new URL('..',import.meta.url)});assert.equal(r.status,2);
});

test('URL components cannot create false domain ownership',()=>{
 for(const raw of ['demo.example/path','demo.example?x','demo.example#x','demo.example\\path','%64emo.example']){
  assert.throws(()=>normalizeDomain(raw),raw);
  const result=inventory([app('a',raw),app('b','demo.example')]);
  assert.equal(result.duplicates.length,0,raw);
  assert.equal(result.summary.unknown,1,raw);
 }
});

test('missing vhosts field remains unknown in inventory',()=>{
 const s=app('a','');
 s.reports['domains:report'].stdout='Domains app enabled: true';
 const r=inventory([s]);
 assert.equal(r.summary.unknown,1);
 assert.equal(r.apps[0].findings.find(f=>f.id==='domains.configured').status,'unknown');
 assert.equal(inventory([app('a','')]).summary.warn,1);
});
