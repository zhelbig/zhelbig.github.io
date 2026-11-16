/**
 * Browser checks for the project launcher and moving between tools.
 *
 * The point of the in-page router is that switching tools keeps the work,
 * so most of this is about what survives a trip to another tool and back.
 *
 * Not part of `npm test`: needs Playwright.
 *   npm install --no-save playwright && npm run test:project
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const MIME = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'};
const server = http.createServer((rq,rs)=>{
  const p = path.join(ROOT, decodeURIComponent(rq.url.split('?')[0]));
  if(!p.startsWith(ROOT)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){rs.writeHead(404);return rs.end();}
  rs.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});
  fs.createReadStream(p).pipe(rs);
});

let fail = 0;
const check = (n, ok, d='') => { console.log((ok?'  PASS  ':'  FAIL  ')+n+(d?'  -> '+d:'')); if(!ok) fail++; };

await new Promise(r => server.listen(0, r));
const port = server.address().port;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
page.on('dialog', async d => await d.accept());

const URL_ = `http://127.0.0.1:${port}/i-tech-network-mapper.html`;
const boot = async () => {
  await page.goto(URL_, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.mapper);
  await page.waitForTimeout(200);
};
await boot();
await page.evaluate(() => localStorage.clear());
await boot();

// ── The launcher comes first ──
check('a fresh visit opens the launcher, not the canvas', await page.evaluate(() =>
  !document.getElementById('launcherView').hidden &&
  document.getElementById('workspaceView').hidden));
check('all three tools are offered', await page.evaluate(() =>
  [...document.querySelectorAll('.tool-card-name')].map(e => e.textContent).join() ===
  'Network Map,Rack Diagram,Servers'));
check('the two unbuilt ones are marked', await page.evaluate(() =>
  document.querySelectorAll('.tool-card-soon').length === 2));
check('nothing to resume on a clean slate', await page.evaluate(() =>
  document.getElementById('launchResumeBtn').hidden));

// ── A project needs a company ──
await page.click('.tool-card[data-tool="network"]');
await page.waitForTimeout(150);
check('starting without a company is refused, with a reason', await page.evaluate(() =>
  !document.getElementById('launcherView').hidden &&
  /company/i.test((document.querySelector('.launcher-error') || {}).textContent || '')));

await page.fill('#launchClient', 'Acme Corp');
await page.fill('#launchSite', 'Head Office');
await page.click('.tool-card[data-tool="network"]');
await page.waitForTimeout(250);

check('naming the site opens the workspace', await page.evaluate(() =>
  document.getElementById('launcherView').hidden &&
  !document.getElementById('workspaceView').hidden));
check('the project is in state, not just the DOM', await page.evaluate(() =>
  mapper.state.project.client === 'Acme Corp' && mapper.state.project.site === 'Head Office'));
check('the header shows which project is open', await page.evaluate(() =>
  document.getElementById('projectChipName').textContent === 'Acme Corp — Head Office'));
check('the Network Map pane is the one showing', await page.evaluate(() =>
  !document.getElementById('pane-network').hidden &&
  document.getElementById('pane-rack').hidden &&
  document.getElementById('pane-servers').hidden));

// ── Build something, then go wandering ──
await page.evaluate(() => {
  mapper.createDevice('firewall', 4150, 4150);
  mapper.createDevice('switch', 4350, 4150);
  const d = mapper.state.devices;
  mapper.state.connections.push({ id:'c1', from:d[0].id, to:d[1].id,
    fromPos:'right', toPos:'left', type:'wired', routingStyle:'curved' });
  mapper.state.vlans.push({ id: 99, name:'Test', subnet:'10.0.99.0/24', gateway:'10.0.99.1' });
  mapper.state.upsUnits.push({ id:'u1', name:'Rack UPS', capacity:'1500' });
  d[0].upsIds = ['u1'];
  mapper.drawConnections(); mapper.updateCounts(); mapper.refreshAllPowerTags();
});
await page.waitForTimeout(200);
const before = await page.evaluate(() => ({
  devices: mapper.state.devices.length, conns: mapper.state.connections.length,
  vlans: mapper.state.vlans.length, ups: mapper.state.upsUnits.length,
  rendered: document.querySelectorAll('.network-device').length,
  tags: document.querySelectorAll('.power-tag').length
}));

await page.click('.tool-tab[data-tool="rack"]');
await page.waitForTimeout(250);
const onRack = await page.evaluate(() => ({
  rackShown: !document.getElementById('pane-rack').hidden,
  networkHidden: document.getElementById('pane-network').hidden,
  heading: (document.querySelector('#pane-rack h2') || {}).textContent,
  badge: !!document.querySelector('#pane-rack .soon-badge'),
  tabActive: document.querySelector('.tool-tab.active').dataset.tool,
  chipStillThere: document.getElementById('projectChipName').textContent
}));
check('the Rack tab opens its placeholder', onRack.rackShown && onRack.networkHidden &&
  onRack.heading === 'Rack Diagram' && onRack.badge, JSON.stringify(onRack));
check('the tab marks itself active', onRack.tabActive === 'rack');
check('the project stays named while away', onRack.chipStillThere === 'Acme Corp — Head Office');

await page.click('.tool-tab[data-tool="servers"]');
await page.waitForTimeout(200);
check('the Servers tab opens its own placeholder', await page.evaluate(() =>
  !document.getElementById('pane-servers').hidden &&
  (document.querySelector('#pane-servers h2') || {}).textContent === 'Servers'));

// ── and back ──
await page.click('.tool-tab[data-tool="network"]');
await page.waitForTimeout(250);
const after = await page.evaluate(() => ({
  devices: mapper.state.devices.length, conns: mapper.state.connections.length,
  vlans: mapper.state.vlans.length, ups: mapper.state.upsUnits.length,
  rendered: document.querySelectorAll('.network-device').length,
  tags: document.querySelectorAll('.power-tag').length
}));
check('every device, link, VLAN and UPS survives the round trip',
  JSON.stringify(before) === JSON.stringify(after),
  `${JSON.stringify(before)} vs ${JSON.stringify(after)}`);
check('and they are still on the canvas, not just in state',
  after.rendered === 2 && after.tags === 1, JSON.stringify(after));

// ── Editing the project from the header ──
await page.click('#projectChip');
await page.waitForTimeout(150);
await page.fill('#projSite', 'Branch Office');
await page.click('#projectModal .btn-primary');
await page.waitForTimeout(200);
check('the project can be renamed from the header', await page.evaluate(() =>
  mapper.state.project.site === 'Branch Office' &&
  document.getElementById('projectChipName').textContent === 'Acme Corp — Branch Office'));

// ── A reload comes back to the same project and tool ──
await page.evaluate(() => mapper.showTool('rack'));
await page.waitForTimeout(1600);   // past the autosave debounce
await boot();
check('a reload resumes the project without the launcher', await page.evaluate(() =>
  document.getElementById('launcherView').hidden &&
  mapper.state.project.client === 'Acme Corp'));
check('and reopens the tool that was in use', await page.evaluate(() =>
  mapper.state.project.tool === 'rack' && !document.getElementById('pane-rack').hidden));

// ── "Start a new project" goes back to the launcher, with the project
//    just left still offered ──
await page.evaluate(() => mapper.showTool('network'));
await page.waitForTimeout(150);
await page.click('#projectChip');
await page.waitForTimeout(150);
// First button in the footer; Cancel and Save sit together in a span.
await page.click('#projectModal .modal-footer > .btn');
await page.waitForTimeout(350);
check('"Start a new project" returns to the launcher, emptied', await page.evaluate(() =>
  !document.getElementById('launcherView').hidden &&
  document.getElementById('workspaceView').hidden &&
  mapper.state.devices.length === 0));
check('and the project just left is offered back', await page.evaluate(() =>
  !document.getElementById('launchResumeBtn').hidden));

// ── The personal shell is the same app behind different branding ──
const page2 = await browser.newPage({ viewport: { width: 1500, height: 900 } });
const errs2 = []; page2.on('pageerror', e => errs2.push(e.message));
page2.on('dialog', async d => await d.accept());
const boot2 = async () => {
  await page2.goto(`http://127.0.0.1:${port}/network-mapper.html`, { waitUntil: 'domcontentloaded' });
  await page2.waitForFunction(() => !!window.mapper);
  await page2.waitForTimeout(200);
};
await boot2();
await page2.evaluate(() => localStorage.clear());
await boot2();
check('the personal shell opens the same launcher', await page2.evaluate(() =>
  !document.getElementById('launcherView').hidden &&
  document.querySelectorAll('.tool-card').length === 3));
await page2.fill('#launchClient', 'Beta LLC');
await page2.click('.tool-card[data-tool="network"]');
await page2.waitForTimeout(250);
await page2.evaluate(() => { mapper.createDevice('firewall', 4000, 4000); });
await page2.waitForTimeout(200);
await page2.evaluate(() => mapper.showTool('servers'));
await page2.waitForTimeout(150);
await page2.evaluate(() => mapper.showTool('network'));
await page2.waitForTimeout(250);
check('and keeps its diagram across a tool switch', await page2.evaluate(() =>
  mapper.state.devices.length === 1 &&
  document.querySelectorAll('.network-device').length === 1));
check('no JS errors in the personal shell', errs2.length === 0, errs2.join(' | '));

check('no JS errors', errs.length === 0, errs.join(' | '));
await browser.close(); server.close();
console.log(fail ? `\n${fail} failed` : '\nall checks passed');
process.exit(fail ? 1 : 0);
