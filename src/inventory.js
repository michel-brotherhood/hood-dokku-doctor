import {domainToASCII} from 'node:url';
import {diagnose,parseReport,validateApp} from './doctor.js';

export function normalizeDomain(value) {
  // domainToASCII parses URL host syntax and can silently discard URL components.
  if (typeof value!=='string' || /[\\/:%?#@\s]/u.test(value)) throw new Error('Invalid domain in inventory.');
  const text=value.toLowerCase().replace(/\.$/,'');
  const wildcard=text.startsWith('*.');
  const host=domainToASCII(wildcard ? text.slice(2) : text);
  if (!host || host.length>253 || !host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) throw new Error('Invalid domain in inventory.');
  return (wildcard?'*.':'')+host;
}

export function diagnoseInventory(input) {
  if (!input || input.schemaVersion!==1 || !Array.isArray(input.apps) || input.apps.length===0) throw new Error('Inventory requires schemaVersion 1 and a non-empty apps array.');
  const seen=new Set();
  const owners=new Map();
  const apps=[];
  const findings=[];
  for (const snapshot of input.apps) {
    validateApp(snapshot?.app);
    if(seen.has(snapshot.app)) throw new Error('Duplicate app name in inventory.');
    seen.add(snapshot.app);
    apps.push(diagnose(snapshot));
    const source=snapshot.reports['domains:report'];
    if(source?.ok!==true || typeof source.stdout!=='string')continue;
    const fields=parseReport(source.stdout);
    if(fields['domains app enabled']!=='true')continue;
    for(const raw of (fields['domains app vhosts']||'').split(/\s+/).filter(Boolean)) {
      let domain;
      try { domain=normalizeDomain(raw); }
      catch { findings.push({id:'domains.invalid',status:'unknown',app:snapshot.app,message:'Unrecognized domain in inventory.'});continue; }
      if(!owners.has(domain))owners.set(domain,new Set());
      owners.get(domain).add(snapshot.app);
    }
  }
  const duplicates=[...owners].filter(([,list])=>list.size>1)
    .map(([domain,list])=>({domain,apps:[...list].sort()})).sort((a,b)=>a.domain.localeCompare(b.domain));
  for(const duplicate of duplicates)findings.push({id:'domains.duplicate',status:'warn',...duplicate,message:`Domain ${duplicate.domain} is assigned to multiple enabled apps.`});
  const summary={pass:0,warn:0,unknown:0};
  for(const app of apps)for(const key of Object.keys(summary))summary[key]+=app.summary[key];
  for(const f of findings)summary[f.status]++;
  return {schemaVersion:1,mode:'inventory',summary,apps,duplicates,findings};
}
