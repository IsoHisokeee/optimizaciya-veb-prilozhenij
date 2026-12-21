// Проверка локальной разметки и очереди команд без доступа к сети.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const dir = process.argv[2];
const pages = fs.readdirSync(dir).filter(x=>x.endsWith('.html'));
assert.equal(pages.length,11);
assert(!pages.includes('welcome.html'));
for (const file of pages) {
  const head = fs.readFileSync(path.join(dir,file),'utf8').split('</head>')[0];
  assert.equal((head.match(/googletagmanager.com\/gtag\/js/g)||[]).length,1);
  assert.equal((head.match(/js\/metrika.js/g)||[]).length,1);
  const code = head.match(/<script>([^<]*?gtag\('config'[^<]*?)<\/script>/)[1];
  const ctx = {location:{pathname:'/zhilkomservis/'+file}};
  ctx.window=ctx;
  vm.runInNewContext(code,ctx,{timeout:1000});
  const cmds=ctx.dataLayer.map(e=>[...e]);
  assert.equal(cmds[1][1],'G-TESTONLY00');
  const contact=file==='contacts.html';
  assert.equal(cmds.length,contact?3:2);
  if(contact) assert.deepEqual(cmds[2],['event','view_contacts']);
  console.log(file,cmds.map(e=>e[0]==='event'?e[1]:e[0]).join(' '),'OK');
}
