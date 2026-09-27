'use strict';

/**
 * jsdom 测试脚手架。
 *
 * 作用：在无头 DOM 里加载 hifini-helper.user.js，伪造 Tampermonkey 的 GM_* API 与 fetch，
 * 让脚本能像在浏览器里一样跑起来，然后对页面状态做断言。
 *
 * 说明：脚本本身不导出任何函数（用户脚本是 IIFE），所以这里只做「黑盒」验证 ——
 * 检查它注入的面板、状态文案、解析出的链接，以及它发出的网络请求。
 */

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const SCRIPT_PATH = path.join(__dirname, '..', 'hifini-helper.user.js');
const SRC = fs.readFileSync(SCRIPT_PATH, 'utf8');

const results = [];

function check(name, cond, extra) {
    results.push({ name, ok: !!cond, extra });
    const tail = cond ? '' : '  <<< ' + (extra === undefined || extra === null ? '' : extra);
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${tail}`);
}

/**
 * 建一个页面并把用户脚本跑起来。
 * @param {string} html 页面 HTML
 * @param {string} url  页面地址（决定脚本走哪个分支：论坛 / 网盘 / 签到页）
 * @param {{gmValues?:object, fetch?:Function}} [opts]
 *        gmValues: GM 存储的初始值；fetch: 覆盖默认的 fetch 桩
 */
function setup(html, url, opts = {}) {
    const vc = new VirtualConsole();
    vc.on('jsdomError', () => {}); // 忽略 jsdom 未实现的能力（如表单导航）

    const dom = new JSDOM(html, {
        url,
        runScripts: 'outside-only',
        pretendToBeVisual: true,
        virtualConsole: vc,
    });
    const w = dom.window;

    const gstore = Object.assign({}, opts.gmValues || {});
    const menus = {};
    const clicks = [];
    const fetches = [];

    // jsdom 不做排版，getBoundingClientRect 全是 0，会让脚本的可见性判断失效
    w.Element.prototype.getBoundingClientRect = function () {
        return { width: 200, height: 24, top: 0, left: 0, right: 200, bottom: 24, x: 0, y: 0 };
    };

    w.GM_getValue = (k, d) => (k in gstore ? gstore[k] : d);
    w.GM_setValue = (k, v) => {
        gstore[k] = v;
    };
    w.GM_addStyle = (css) => {
        const s = w.document.createElement('style');
        s.textContent = css;
        w.document.head.appendChild(s);
    };
    w.GM_registerMenuCommand = (name, cb) => {
        menus[name] = cb;
    };
    w.GM_setClipboard = () => {};
    w.GM_notification = () => {};

    w.fetch = async (u, init = {}) => {
        const method = init.method || 'GET';
        fetches.push({ url: String(u), method, body: init.body });
        const r = opts.fetch ? opts.fetch(String(u), init) : { text: '<html></html>' };
        const text = typeof r === 'string' ? r : r.text;
        return {
            ok: true,
            url: (r && r.url) || String(u),
            status: 200,
            text: async () => text,
            json: async () => JSON.parse(text),
        };
    };

    w.addEventListener('click', (e) => {
        clicks.push(e.target && (e.target.id || e.target.className || e.target.tagName));
    });

    w.eval(SRC);
    return { dom, w, gstore, menus, clicks, fetches };
}

/** 跑一个测试套件，最后汇总结果（有失败则退出码 1） */
async function run(fn) {
    try {
        await fn();
    } catch (e) {
        console.error('测试异常：', e);
        process.exitCode = 2;
        return;
    }
    const failed = results.filter((r) => !r.ok);
    console.log(`\n===== ${results.length - failed.length}/${results.length} 通过 =====`);
    if (failed.length) {
        console.log('失败项：');
        failed.forEach((f) => console.log('  - ' + f.name + ' | ' + (f.extra || '')));
        process.exitCode = 1;
    }
}

module.exports = { check, setup, run, SRC, SCRIPT_PATH };
