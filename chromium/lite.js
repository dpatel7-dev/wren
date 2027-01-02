// Passwords from Nerdium Lite. Its file is locked for your Windows account (windows/Vault.cs), so Windows itself is asked for
// the key: that only works for you, on this PC. Nothing is taken out of Lite.
const fs = require('fs'), crypto = require('crypto'), { spawnSync } = require('child_process'), raw = s => Buffer.from(s, 'base64');
/** Windows' own ProtectedData, through the PowerShell every Windows has. The key goes in and out by pipe, not on the command line. */
function windows(sealed) {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadLine()); [Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect($b,[Text.Encoding]::UTF8.GetBytes('wren.vault'),'CurrentUser')))"], { input: sealed + '\n', encoding: 'utf8', windowsHide: true, timeout: 20000 });
  if (r.status !== 0 || !r.stdout) throw new Error('Windows wouldn’t open Lite’s passwords'); return raw(r.stdout.trim());
}
/** Every login in it. Throws if it's locked with a main password, or changed since it was written. */
function open(file, unlock = windows) {
  const head = JSON.parse(fs.readFileSync(file, 'utf8')); if (head.lock === 'password') throw new Error('Lite’s passwords have a main password on them. Turn it off in Lite first, then try again'); const key = unlock(head.key), all = raw(head.data), body = all.subarray(0, -32);
  if (key.length !== 64 || !crypto.timingSafeEqual(crypto.createHmac('sha256', key.subarray(32)).update(body).digest(), all.subarray(-32))) throw new Error('Lite’s file of passwords is damaged'); const d = crypto.createDecipheriv('aes-256-cbc', key.subarray(0, 32), body.subarray(0, 16)); return JSON.parse(Buffer.concat([d.update(body.subarray(16)), d.final()])).logins || [];
}
module.exports = { open };
