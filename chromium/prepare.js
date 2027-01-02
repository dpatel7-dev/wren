// Brings in what the two editions share, before this one is packed.
const fs = require('fs'), path = require('path'), up = f => path.join(__dirname, '..', f);
fs.rmSync(path.join(__dirname, 'ui'), { recursive: true, force: true }); fs.cpSync(up('ui'), path.join(__dirname, 'ui'), { recursive: true });
for (const f of ['VERSION', 'LICENSE']) fs.copyFileSync(up(f), path.join(__dirname, f));
fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true }); fs.copyFileSync(up('windows/nerdium.ico'), path.join(__dirname, 'build', 'icon.ico'));
const p = path.join(__dirname, 'package.json'), j = JSON.parse(fs.readFileSync(p)); j.version = fs.readFileSync(up('VERSION'), 'utf8').trim(); fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
