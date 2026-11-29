#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {collect,diagnose,validateApp} from './doctor.js';
import {diagnoseInventory} from './inventory.js';

try {
  const {values} = parseArgs({options:{app:{type:'string'},fixture:{type:'string'},inventory:{type:'string'},json:{type:'boolean'},help:{type:'boolean'}}});
  if (values.help) {
    console.log('Hood Dokku Doctor\nUsage: hood-dokku-doctor --app APP [--json]\n       hood-dokku-doctor --fixture snapshot.json [--json]\n       hood-dokku-doctor --inventory inventory.json [--json]\nRead-only. Exit: 0 all checks pass; 1 warnings/unknown; 2 usage/input error.');
  } else {
    if ([values.app,values.fixture,values.inventory].filter(v=>v!==undefined).length!==1) throw new Error('Choose exactly one of --app, --fixture or --inventory.');
    if(values.app) validateApp(values.app);
    const report = values.inventory!==undefined ? diagnoseInventory(JSON.parse(readFileSync(values.inventory,'utf8'))) : diagnose(values.fixture!==undefined ? JSON.parse(readFileSync(values.fixture,'utf8')) : collect(values.app));
    console.log(values.json ? JSON.stringify(report,null,2) : [
      `Hood Dokku Doctor — ${report.mode==='inventory' ? `${report.apps.length} apps` : report.app}`,
      ...(report.apps||[]).flatMap(app=>app.findings.map(f=>`[${f.status.toUpperCase()}] ${app.app}: ${f.message}`)),
      ...report.findings.map(f=>`[${f.status.toUpperCase()}] ${f.message}`),
      `Summary: ${report.summary.pass} pass, ${report.summary.warn} warning, ${report.summary.unknown} unknown`,
    ].join('\n'));
    process.exitCode = report.summary.warn || report.summary.unknown ? 1 : 0;
  }
} catch(e) {
  console.error(`Doctor: ${e instanceof SyntaxError ? 'Invalid JSON snapshot.' : e.code ? 'Cannot read input file.' : e.message}`);
  process.exitCode=2;
}
