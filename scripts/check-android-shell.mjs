// Reject a generated Android shell with an old origin, no bundled recovery page, or unconfigured FCM.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const assets = process.argv[2];
assert.ok(assets, 'Pass the generated Android assets directory');
const read = (name) => fs.readFileSync(path.join(assets, name), 'utf8');
const config = JSON.parse(read('capacitor.config.json'));
const registered = JSON.parse(read('capacitor.plugins.json')).map((p) => p.pkg);
const liveOrigin = 'https://studylamb.com';
assert.equal(config.server.url, liveOrigin, 'Android must open the current StudyLamb domain');
assert.ok(config.server.allowNavigation.includes(new URL(liveOrigin).hostname));
assert.equal(config.server.cleartext, false);
assert.equal(config.server.errorPath, 'offline.html');
assert.ok(read('public/index.html').includes(`url=${liveOrigin}`), 'Check the bundled shell URL');
assert.ok(read('public/offline.html').includes(`href="${liveOrigin}/"`), 'Check the local retry page');
assert.ok(!registered.includes('@capacitor/push-notifications'), 'Android has no Firebase project; remote push must not ship');
for (const plugin of ['@capacitor/local-notifications', '@capgo/native-purchases']) {
  assert.ok(registered.includes(plugin), `Android must retain ${plugin}`);
}
