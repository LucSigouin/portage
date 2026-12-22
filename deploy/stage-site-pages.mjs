// Build and check the supporting pages in a fresh directory, without uploading.
// node deploy/stage-site-pages.mjs <new-folder> [saved-site]
import assert from 'node:assert/strict';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWorkbench } from '../hub/workbench.mjs';
import { buildFeedback } from '../hub/feedback.mjs';

const here = fileURLToPath(new URL('.',import.meta.url));
const site = resolve(process.argv[3] || join(here,'../../personal/sigouin-net/portage/site'));
assert(process.argv[2], 'Supply a new staging directory');
const out = resolve(process.argv[2]);
const inside = relative(site,out);
assert(!existsSync(out) && (inside.startsWith('..') || isAbsolute(inside)), 'Use a new directory outside the saved site');
const read = (name, dir = out) => readFileSync(join(dir,name),'utf8');
const run = (script,...args) => execFileSync(process.execPath,[join(here,script),...args],{stdio:'inherit'});
const gallery = read('art-comparisons.html',site);
assert.equal((gallery.match(/<section id=/g)||[]).length,118);
const entry = read('index.html',site).match(/src="\/(assets\/index-[\w-]+\.js)"/)[1];
const version = read(entry,site).match(/1\.0\.\d+(?= · [0-9a-f]{7,12})/)[0];
cpSync(site,out,{recursive:true,filter:path=>!path.split('/').at(-1).startsWith('.')});
const viewer = join(out,'viewer');
run('build-assets.mjs',viewer);
// Keep cached entry points working for people with a viewer tab already open.
cpSync(join(site,'viewer/assets'),join(viewer,'assets'),{recursive:true,force:false});
assert(!existsSync(join(viewer,'art-review.html')));
assert(existsSync(join(viewer,'library.html')));
const headers = join(out,'_headers');
if(!read('_headers').includes('\n/viewer/library\n')){
  writeFileSync(headers,read('_headers')+'\n/viewer/library\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n');
}
const work = buildWorkbench(out,{publicCopy:true});
assert.deepEqual(work.warnings,[]);
const feedback = buildFeedback(out);
assert.equal(feedback.counts.checks,0);
assert(read('feedback.html').includes('data-count="version">'+version+'<'));
assert(read('workbench.html').includes('<dd>'+version+'</dd>'));
// Step and note numbers are public anchors. Never silently drop one.
for (const page of ['workbench.html','feedback.html']) {
  const html = read(page);
  for (const [id] of read(page,site).matchAll(/id="(?:note|step)-\d+"/g)) assert(html.includes(id),id);
  for (const [,id] of html.matchAll(/href="#([^"]+)"/g)) assert(html.includes('id="'+id+'"'),id);
}
for (const name of ['index.html',entry,'trailer.html','trailer.mp4','trailer.jpg','trailer.en.vtt','art-comparisons.html','404.html']) {
  assert(readFileSync(join(site,name)).equals(readFileSync(join(out,name))),name);
}
run('smoke-assets.mjs','local',viewer,headers);
run('smoke-workbench.mjs','local',out,headers);
run('smoke-feedback.mjs','local',out,headers);
console.log('Staged beta pages for '+version+' in '+out);
