'use strict';

/**
 * 从 node 沿 parent 往上收集名字，直到 root（不含 root 本身）。
 * node 不在 root 之下时返回 null。
 *
 * @param {{name: string, parent: any}} root
 * @param {{name: string, parent: any}} node
 * @returns {string[] | null}
 */
function collectNodeNames(root, node) {
    const names = [];
    let current = node;
    while (current && current !== root) {
        names.unshift(current.name);
        current = current.parent;
    }
    return current === root ? names : null;
}

/**
 * 拼出「资源相对路径 节点: 节点在资源内的路径」，给 AI 看时不依赖上下文也能分清文件和节点。
 *
 * formatNodePath('db://assets/a/BloomMain.prefab', ['BloomMain', 'description'])
 *   => 'assets/a/BloomMain.prefab 节点: BloomMain/description'
 *
 * @param {string} assetUrl db:// 形式的资源 url
 * @param {string[]} names 含资源根节点名
 * @returns {string}
 */
function formatNodePath(assetUrl, names) {
    const file = String(assetUrl).replace(/^db:\/\//, '');
    return names && names.length ? `${file} 节点: ${names.join('/')}` : file;
}

/**
 * 右键菜单要复制哪些节点：点中的节点在多选里时复制整组选中节点（保持选中顺序），
 * 否则只复制点中的那个；没点中任何节点时退回到当前选中。
 *
 * @param {string} clickedUuid 右键点中的节点 uuid，可能为空
 * @param {string[]} selectedUuids 当前选中的节点 uuid
 * @returns {string[]}
 */
function pickCopyTargets(clickedUuid, selectedUuids) {
    const selected = Array.isArray(selectedUuids) ? selectedUuids.filter(Boolean) : [];
    if (!clickedUuid) { return selected; }
    return selected.includes(clickedUuid) ? selected : [clickedUuid];
}

module.exports = { collectNodeNames, formatNodePath, pickCopyTargets };
