#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {collect,diagnose,validateApp} from './doctor.js';

try {
  const {values} = parseArgs({options:{app:{type:'string'},fixture:{type:'string'},json:{type:'boolean'},help:{type:'boolean'}}});
  if (values.help) {
    console.log('Hood Dokku Doctor\nUsage: hood-dokku-doctor --app APP [--json]\n       hood-dokku-doctor --fixture snapshot.json [--json]\nRead-only. Exit: 0 all checks pass; 1 warnings/unknown; 2 usage/input error.');
  } else {
    if (Boolean(values.app) === Boolean(values.fixture)) throw new Error('Choose exactly one of --app or --fixture.');
    if(values.app) validateApp(values.app);
    const report = diagnose(values.fixture ? JSON.parse(readFileSync(values.fixture,'utf8')) : collect(values.app));
    console.log(values.json ? JSON.stringify(report,null,2) : [
      `Hood Dokku Doctor — ${report.app}`,
      ...report.findings.map(f=>`[${f.status.toUpperCase()}] ${f.message}`),
      `Summary: ${report.summary.pass} pass, ${report.summary.warn} warning, ${report.summary.unknown} unknown`,
    ].join('\n'));
    process.exitCode = report.summary.warn || report.summary.unknown ? 1 : 0;
  }
} catch(e) {
  console.error(`Doctor: ${e instanceof SyntaxError ? 'Invalid JSON snapshot.' : e.code ? 'Cannot read input file.' : e.message}`);
  process.exitCode=2;
}
