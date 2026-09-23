const test = require('node:test');
const assert = require('node:assert/strict');

const { collectNodeNames, formatNodePath, pickCopyTargets } = require('../lib/node-path');

function chain(...names) {
    let parent = null;
    return names.map((name) => (parent = { name, parent }));
}

test('collectNodeNames returns names below root, excluding root', () => {
    const [root, , , leaf] = chain('BloomMain', 'description', 'getReward', 'New RichText');
    assert.deepEqual(collectNodeNames(root, leaf), ['description', 'getReward', 'New RichText']);
});

test('collectNodeNames returns empty list for root itself', () => {
    const [root] = chain('BloomMain');
    assert.deepEqual(collectNodeNames(root, root), []);
});

test('collectNodeNames returns null when node is outside root', () => {
    const [, other] = chain('Scene', 'Other');
    const [root] = chain('BloomMain');
    assert.equal(collectNodeNames(root, other), null);
});

test('formatNodePath labels asset path and node path', () => {
    assert.equal(
        formatNodePath('db://assets/modules/activities/bloom/prefabs/BloomMain.prefab', ['BloomMain', 'description', 'getReward', 'New RichText']),
        'assets/modules/activities/bloom/prefabs/BloomMain.prefab 节点: BloomMain/description/getReward/New RichText',
    );
});

test('formatNodePath keeps root node name', () => {
    assert.equal(formatNodePath('db://assets/a/Main.prefab', ['Main']), 'assets/a/Main.prefab 节点: Main');
});

test('formatNodePath returns only asset path without names', () => {
    assert.equal(formatNodePath('db://assets/a/Main.scene', []), 'assets/a/Main.scene');
});

test('pickCopyTargets copies whole selection when clicked node is selected', () => {
    assert.deepEqual(pickCopyTargets('b', ['a', 'b', 'c']), ['a', 'b', 'c']);
});

test('pickCopyTargets copies only clicked node when it is outside the selection', () => {
    assert.deepEqual(pickCopyTargets('x', ['a', 'b']), ['x']);
});

test('pickCopyTargets falls back to selection without a clicked node', () => {
    assert.deepEqual(pickCopyTargets('', ['a', 'b']), ['a', 'b']);
    assert.deepEqual(pickCopyTargets(undefined, undefined), []);
});
