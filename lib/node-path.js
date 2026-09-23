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

module.exports = { collectNodeNames, formatNodePath };
