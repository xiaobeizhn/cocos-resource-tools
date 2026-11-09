const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const ROOT = path.resolve(__dirname, '..');

// 扩展以软链接（junction）装进各工程的 extensions/ 下。Node 按真实路径缓存模块，
// 编辑器重载扩展时按软链接路径清缓存清不掉，重载后 package.json 是新的、main.js 却还是旧的，
// 新消息就会报 Method does not exist。unload 需要自己按真实路径清掉缓存。
test('unload 后经软链接重新 require 拿到的是全新的 main.js 与 lib 模块', (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'resource-tools-reload-'));
  const link = path.join(tmp, 'resource-tools');
  fs.symlinkSync(ROOT, link, 'junction');
  t.after(() => {
    fs.unlinkSync(link);
    fs.rmdirSync(tmp);
  });
  global.Editor = {};
  t.after(() => { delete global.Editor; });

  const mainViaLink = path.join(link, 'main.js');
  const first = require(mainViaLink);
  const firstLib = require(path.join(ROOT, 'lib/prefab-index.js'));

  const log = console.log;
  console.log = () => {};
  try {
    first.unload();
  } finally {
    console.log = log;
  }
  // 模拟编辑器按扩展目录（软链接路径）清缓存：对真实路径缓存无效
  delete require.cache[mainViaLink];

  const second = require(mainViaLink);
  assert.notEqual(second, first, 'main.js 仍是旧模块');
  assert.notEqual(require(path.join(ROOT, 'lib/prefab-index.js')), firstLib, 'lib 模块仍是旧模块');
  assert.equal(typeof second.methods.openUsageSource, 'function');
});
