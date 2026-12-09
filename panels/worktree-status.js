'use strict';
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const exec = promisify(require('child_process').execFile);
const colors = ['#175b77', '#71437a', '#275d46', '#745020', '#494e88'];

exports.template = '<div class="badge"><b></b><span class="tree"></span></div>';
exports.style = `
:host { display:flex; align-items:center; min-width:0; }
.badge { display:flex; align-items:center; gap:7px; padding:0 8px; margin:0 5px;
    border-radius:4px; background:#175b77; color:white; font:600 12px/20px "Segoe UI","Microsoft YaHei",sans-serif;
    white-space:nowrap; max-width:32vw; box-sizing:border-box; }
b { flex:none; }
.tree { border-left:1px solid #ffffff80; padding-left:7px; overflow:hidden; text-overflow:ellipsis; }
`;
exports.$ = { badge: '.badge', project: 'b', tree: '.tree' };

async function command(exe,args,cwd) {
    return (await exec(exe,args,{cwd,windowsHide:true,timeout:6000,maxBuffer:4*1024*1024})).stdout.trim();
}
function identity(p) {
    const real = fs.realpathSync.native(p);
    return process.platform === 'win32' ? real.toLowerCase() : real;
}
async function lookup(root) {
    let name;
    try { name = JSON.parse(await fs.promises.readFile(path.join(root,'package.json'),'utf8')).name; } catch {}
    const info = { project:name || path.basename(root), tree:path.basename(root), branch:'', key:name || root };
    let top;
    try {
        top = await command('git',['rev-parse','--show-toplevel'],root);
        info.tree = path.basename(top);
        info.branch = await command('git',['rev-parse','--abbrev-ref','HEAD'],root);
        if (info.branch === 'HEAD') info.branch = await command('git',['rev-parse','--short','HEAD'],root);
        const common = await command('git',['rev-parse','--path-format=absolute','--git-common-dir'],root);
        info.key = identity(common);
        if (identity(common) === identity(path.join(top,'.git'))) info.tree = '主工作树 · ' + info.branch;
    } catch { return info; }
    try {
        const installed = process.platform === 'win32' && process.env.LOCALAPPDATA
            && path.join(process.env.LOCALAPPDATA, 'Programs', 'orca', 'resources', 'bin', 'orca.exe');
        const exe = process.env.ORCA_CLI_COMMAND || (installed && fs.existsSync(installed) ? installed
            : process.platform === 'linux' ? 'orca-ide' : 'orca');
        const query = async args => JSON.parse(await command(exe,[...args,'--environment','local','--json'],root)).result;
        const {worktree} = await query(['worktree','show','--worktree','path:'+top]);
        if (identity(worktree.path) !== identity(top)) return info;
        const {repo} = await query(['repo','show','--repo','id:'+worktree.repoId]);
        info.project = repo.displayName || info.project;
        info.tree = worktree.isMainWorktree ? '主工作树 · ' + info.branch : worktree.displayName || info.tree;
        info.key = repo.id;
    } catch { /* Keep the local Git and package identity when Orca is unavailable. */ }
    return info;
}
exports.ready = async function () {
    const root = Editor.Project.path;
    const {badge,project,tree} = this.$;
    // The standalone extension already supplies this badge in older installations.
    if (Editor.Package.getPackages({name: 'orca-worktree-status'}).some(pkg => pkg.enable)) {
        badge.style.display = 'none';
        return;
    }
    const info = await lookup(root);
    if (!badge.isConnected) return;
    project.textContent = info.project;
    const hash = Array.from(info.key).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);
    badge.style.backgroundColor = colors[hash % colors.length];
    badge.title = [info.project,info.tree,info.branch,root].join('\n');
    const letters = Array.from(info.tree);
    const window = badge.ownerDocument.defaultView;
    function fit() {
        tree.textContent = info.tree;
        for (let keep=letters.length-1; tree.scrollWidth>tree.clientWidth+1 && keep>1; keep--) {
            tree.textContent = letters.slice(0,Math.ceil(keep/2)).join('')+'…'+letters.slice(-Math.floor(keep/2)).join('');
        }
    }
    fit();
    window.addEventListener('resize',fit);
    this.releaseWorktreeStatus = () => window.removeEventListener('resize',fit);
};
exports.close = function () { this.releaseWorktreeStatus?.(); };
