import {execFileSync} from 'node:child_process';

export const commands = Object.freeze(['domains:report', 'ports:report', 'proxy:report', 'ps:report']);
export function validateApp(app) {
  if (typeof app !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(app)) throw new Error('Invalid app name: use lowercase letters, digits and hyphens (max 63).');
}
export function parseReport(text) {
  const fields = Object.create(null);
  for (const line of text.replace(/\x1b\[[0-9;]*m/g, '').split('\n')) {
    const m = line.match(/^\s*([^:]+):\s*(.*?)\s*$/);
    if (m) fields[m[1].trim().toLowerCase()] = m[2];
  }
  return fields;
}
export function collect(app, run = execFileSync) {
  validateApp(app);
  const reports = {};
  for (const command of commands) {
    try {
      reports[command] = {ok:true, stdout:String(run('dokku', [command, app], {
        encoding:'utf8', timeout:15000, maxBuffer:1024*1024, shell:false, stdio:['ignore','pipe','pipe'],
      }))};
    } catch {
      // Do not serialize raw stderr: plugins may include private operational details.
      reports[command] = {ok:false};
    }
  }
  return {schemaVersion:1, app, reports};
}
export function diagnose(snapshot) {
  if (!snapshot || snapshot.schemaVersion !== 1 || typeof snapshot.reports !== 'object' || !snapshot.reports) throw new Error('Invalid snapshot schema.');
  validateApp(snapshot.app);
  const findings = [];
  const add = (id,status,message) => findings.push({id,status,message});
  const get = command => {
    const r = snapshot.reports[command];
    if (!r || r.ok !== true || typeof r.stdout !== 'string') {
      add(command,'unknown','Report unavailable; check Dokku version, app existence and permissions.');
      return null;
    }
    return parseReport(r.stdout);
  };
  const domains = get('domains:report');
  if (domains) {
    const enabled = domains['domains app enabled'];
    add('domains.enabled',enabled === 'true' ? 'pass' : enabled === 'false' ? 'warn' : 'unknown',
      enabled === 'true' ? 'App domains enabled.' : enabled === 'false' ? 'App domains disabled; this may be intentional for workers.' : 'Domain status not recognized.');
    if (enabled === 'true' && !Object.hasOwn(domains, 'domains app vhosts')) add('domains.configured','unknown','App domain field missing from report.');
    else if (enabled === 'true') add('domains.configured',domains['domains app vhosts'] ? 'pass':'warn',domains['domains app vhosts'] ? 'App has domain names.' : 'No app domain names reported.');
  }
  const proxy = get('proxy:report');
  if (proxy) {
    const v = proxy['proxy enabled'];
    add('proxy.enabled',v === 'true' ? 'pass' : v === 'false' ? 'warn' : 'unknown',
      v === 'true' ? 'Proxy enabled.' : v === 'false' ? 'Proxy disabled; this may be intentional.' : 'Proxy status not recognized.');
  }
  const ports = get('ports:report');
  if (ports) {
    const mapping = ports['port map'] || ports['port map detected'];
    if (!mapping) add('ports.mapping','unknown','No configured or detected mapping found.');
    else {
      const entries = mapping.split(/\s+/);
      const parsed = entries.map(x => x.match(/^([a-z]+):(\d+):(\d+)$/));
      if (parsed.some(m => !m || Number(m[2]) < 1 || Number(m[2]) > 65535 || Number(m[3]) < 1 || Number(m[3]) > 65535)) add('ports.mapping','unknown','Unsupported or invalid port mapping.');
      else {
        add('ports.mapping','pass','Port mappings have valid syntax.');
        for (const m of parsed) {
          if ((m[1] === 'http' && m[2] !== '80') || (m[1] === 'https' && m[2] !== '443')) add('ports.nonstandard','warn',`${m[1]} listens on host port ${m[2]}; verify that this is intentional.`);
        }
      }
    }
  }
  const ps = get('ps:report');
  if (ps) {
    for (const key of ['deployed','running']) {
      const v = ps[key];
      add(`process.${key}`, v === 'true' ? 'pass' : v === 'false' ? 'warn' : 'unknown',
        v === 'true' ? `${key}: true.` : v === 'false' ? `${key}: false; inspect the app lifecycle.` : `${key}: unrecognized.`);
    }
  }
  const summary = {pass:0,warn:0,unknown:0};
  for (const f of findings) summary[f.status]++;
  return {schemaVersion:1,app:snapshot.app,summary,findings};
}
