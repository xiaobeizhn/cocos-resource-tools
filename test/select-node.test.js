const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// 从编辑器实时抓取的预制体编辑模式节点树（已裁剪掉组件字段）。
const realTree = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures/card-group-item-tree.json'), 'utf8'),
);

const PREFAB_UUID = 'ee5f1fed-23f0-4490-a890-f0561d4221b2';

// tree 可以是函数：每次 query-node-tree 时调用，用来模拟 open-asset 之后节点树才切换过来。
function installEditorStub({ tree = realTree } = {}) {
  const calls = { requests: [], selected: null, sent: [], panelsOpened: [] };
  global.Editor = {
    Message: {
      async request(pkg, message, arg) {
        calls.requests.push([pkg, message, arg]);
        if (pkg === 'scene' && message === 'query-node-tree') {
          return typeof tree === 'function' ? tree(calls) : tree;
        }
        return undefined;
      },
      send(pkg, message, arg) {
        calls.sent.push([pkg, message, arg]);
      },
    },
    Selection: {
      select(type, uuid) {
        calls.selected = [type, uuid];
      },
    },
    Panel: {
      open(name) {
        calls.panelsOpened.push(name);
      },
    },
  };
  return calls;
}

function loadMain() {
  const file = require.resolve('../main.js');
  delete require.cache[file];
  return require(file);
}

test.afterEach(() => {
  delete global.Editor;
});

test('selects the live node matching the recorded path and returns focus to the panel', async () => {
  const calls = installEditorStub();

  const selected = await loadMain().methods.selectNode({
    sourceUuid: PREFAB_UUID,
    sourceType: 'prefab',
    nodePath: 'CardGroupItem/ProgressBar/Finished',
  });

  assert.equal(selected, true);
  // 必须先打开预制体，再去查节点树。
  assert.deepEqual(calls.requests[0], ['asset-db', 'open-asset', PREFAB_UUID]);
  assert.deepEqual(calls.requests[1], ['scene', 'query-node-tree', undefined]);
  // 选中的是实时节点树里 Finished 的运行时 uuid。
  assert.deepEqual(calls.selected, ['node', '47p05V0KZHOY+krHaY9W1p']);
  assert.deepEqual(calls.sent, []);
  assert.deepEqual(calls.panelsOpened, ['resource-tools.usage']);
});

test('reports failure and still returns focus when the path no longer exists', async () => {
  const calls = installEditorStub();

  const selected = await loadMain().methods.selectNode({
    sourceUuid: PREFAB_UUID,
    sourceType: 'prefab',
    nodePath: 'CardGroupItem/ProgressBar/Renamed',
  });

  assert.equal(selected, false);
  assert.equal(calls.selected, null);
  assert.deepEqual(calls.sent, [
    ['resource-tools', 'select-node-failed', { sourceUuid: PREFAB_UUID, nodePath: 'CardGroupItem/ProgressBar/Renamed' }],
  ]);
  assert.deepEqual(calls.panelsOpened, ['resource-tools.usage']);
});

// —— 场景 ——

const SCENE_UUID = '3f1c2b7a-5d4e-4c6b-9a8f-0e1d2c3b4a59';
const SCENE_URL = 'db://assets/loading/Loading.scene';

// 场景模式下 query-node-tree 的根就是场景本身，下面直接挂 Canvas 等顶层节点。
function sceneTree({ uuid, name, bgUuid }) {
  return {
    name,
    uuid,
    children: [
      { name: 'Canvas', uuid: `${name}-canvas`, children: [{ name: 'Bg', uuid: bgUuid, children: [] }] },
    ],
  };
}

const targetScene = sceneTree({ uuid: SCENE_UUID, name: 'Loading', bgUuid: 'loading-bg' });
const otherScene = sceneTree({ uuid: 'other-scene-uuid', name: 'Splash', bgUuid: 'splash-bg' });

function openAssetCount(calls) {
  return calls.requests.filter(([pkg, message]) => pkg === 'asset-db' && message === 'open-asset').length;
}

function selectSceneNode() {
  return loadMain().methods.selectNode({
    sourceUuid: SCENE_UUID,
    sourceType: 'scene',
    sourceUrl: SCENE_URL,
    nodePath: 'Canvas/Bg',
  });
}

test('waits for the target scene instead of selecting the same path in the scene being closed', async () => {
  // open-asset 之后头两次查询仍拿到旧场景，旧场景里同样有 Canvas/Bg。
  let queriesAfterOpen = 0;
  const calls = installEditorStub({
    tree(state) {
      if (!openAssetCount(state)) {
        return otherScene;
      }
      queriesAfterOpen += 1;
      return queriesAfterOpen <= 2 ? otherScene : targetScene;
    },
  });

  const selected = await selectSceneNode();

  assert.equal(selected, true);
  assert.equal(openAssetCount(calls), 1);
  assert.ok(calls.requests.some(([pkg, message, arg]) => pkg === 'asset-db' && message === 'open-asset' && arg === SCENE_UUID));
  assert.deepEqual(calls.selected, ['node', 'loading-bg']);
  assert.deepEqual(calls.panelsOpened, ['resource-tools.usage']);
});

test('does not reopen a scene that is already open', async () => {
  const calls = installEditorStub({ tree: targetScene });

  const selected = await selectSceneNode();

  assert.equal(selected, true);
  assert.equal(openAssetCount(calls), 0);
  assert.deepEqual(calls.selected, ['node', 'loading-bg']);
});

test('recognises the target scene by name when the tree root uuid differs', async () => {
  const calls = installEditorStub({
    tree: sceneTree({ uuid: 'runtime-scene-uuid', name: 'Loading', bgUuid: 'loading-bg' }),
  });

  const selected = await selectSceneNode();

  assert.equal(selected, true);
  assert.deepEqual(calls.selected, ['node', 'loading-bg']);
});

test('gives up without selecting anything when the target scene never loads', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = installEditorStub({ tree: otherScene });

  let finished = false;
  const pending = selectSceneNode().finally(() => {
    finished = true;
  });
  while (!finished) {
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(200);
  }

  assert.equal(await pending, false);
  assert.equal(calls.selected, null);
  assert.deepEqual(calls.sent, [
    ['resource-tools', 'select-node-failed', { sourceUuid: SCENE_UUID, nodePath: 'Canvas/Bg' }],
  ]);
});
