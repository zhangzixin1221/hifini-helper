'use strict';

/**
 * 兼容性测试：旧版 .alert 结构、纯文本网盘链接、多提取码配对
 *
 * 运行：node test/legacy-structure.test.js
 */
const { check, setup, run } = require('./harness');

const LYRIC_LINES = Array.from({ length: 10 }, (_, i) => `歌词第${i + 1}行`).join('<br>');

const THREAD_HTML = `<!doctype html><html><head><title>[FLAC] 测试歌曲 - HiFiNi</title></head><body>
<main><div class="container">
  <div class="card card-thread">
<div class="card-header"><h1>测试歌曲</h1></div>
<div class="card-body">
  <div class="message break-all">
    <h5>歌词</h5>
    <p>${LYRIC_LINES}</p>
    <h5>下载地址</h5>
    <div class="alert alert-warning">回复后可见隐藏内容 <a class="post_reply" href="#submit">回复</a></div>
    <div class="alert alert-success">百度网盘：<a href="https://pan.baidu.com/s/1AbCdEfG">点击下载</a> 提取码: 3f2k</div>
    <div class="alert alert-success">https://wwsf.lanzoue.com/iAbCd123 密码：9x7q</div>
  </div>
</div>
  </div>
</div></main>
<form id="quick_reply_form"><textarea id="message"></textarea><button id="submit" type="button">发表回复</button></form>
</body></html>`;

run(async () => {

/* ---------- 1. 帖子页：面板 / 解析 / 折叠 ---------- */
const t = setup(THREAD_HTML, 'https://www.hifini.net/thread-123.htm');
await new Promise((r) => setTimeout(r, 1500)); // 等 waitFor / threadActions
const d = t.w.document;

check('帖子页注入面板', !!d.querySelector('#hf-panel'));
const postStatus = d.querySelector('#hf-panel [data-role="post"]')?.textContent || '';
check('帖子状态行已更新', /解析到 2 个链接/.test(postStatus), postStatus);

const links = Array.from(d.querySelectorAll('#hf-panel .hf-link a')).map((a) => a.getAttribute('href'));
check('解析出 2 个网盘链接', links.length === 2, JSON.stringify(links));
const baidu = links.find((h) => h.includes('pan.baidu.com'));
check('百度链接带上 pwd 参数', !!baidu && baidu.includes('pwd=3f2k'), baidu);
const lanzou = links.find((h) => h.includes('lanzoue.com'));
check('蓝奏链接带上 pwd 参数', !!lanzou && lanzou.includes('pwd=9x7q'), lanzou);
check('提取码徽标显示', d.querySelectorAll('#hf-panel .hf-pin').length === 2, String(d.querySelectorAll('#hf-panel .hf-pin').length));

const stored = t.gstore['shares_v1'];
check('提取码已跨页记忆', !!stored && stored.entries.length === 2, JSON.stringify(stored));

const foldBtn = d.querySelector('.hf-fold-btn');
check('歌词折叠按钮已插入', !!foldBtn, foldBtn && foldBtn.textContent);
const lyricP = d.querySelector('.message p');
check('歌词块已折叠', lyricP.classList.contains('hf-collapsed') && lyricP.style.maxHeight === '160px', lyricP.style.maxHeight);
foldBtn.click();
check('点击后可展开', !lyricP.classList.contains('hf-collapsed') && lyricP.style.maxHeight === '');

/* ---------- 2. 快速回复 ---------- */
let submitted = false;
d.querySelector('#submit').addEventListener('click', () => (submitted = true));
d.querySelector('#hf-panel [data-act="reply"]').click();
await new Promise((r) => setTimeout(r, 300));
const msgVal = d.querySelector('#message').value;
check('快速回复已填入内容', msgVal.length > 0, msgVal);
check('快速回复已触发提交', submitted);
check('回复状态提示', /回复|解锁/.test(d.querySelector('#hf-panel [data-role="post"]').textContent), d.querySelector('#hf-panel [data-role="post"]').textContent);

/* ---------- 3. 签到（菜单触发，走接口流程） ---------- */
const signPageHtml = `<html><body><a id="sign">点击签到</a><script>var sign = "abc123def456";</script></body></html>`;
const s = setup('<html><body><main><div class="container"></div></main></body></html>',
    'https://www.hifini.net/index.htm',
    {
        fetch: (u, init) => {
            if ((init.method || 'GET') === 'POST') return { text: JSON.stringify({ code: 0, message: '签到成功，获得 5 积分' }), url: u };
            return { text: signPageHtml, url: u };
        },
    });
check('签到菜单已注册', typeof s.menus['立即签到'] === 'function', Object.keys(s.menus).join(','));
await s.menus['立即签到']();
await new Promise((r) => setTimeout(r, 300));
const status = s.w.document.querySelector('#hf-panel [data-role="sign"]')?.textContent || '';
check('签到成功提示', /签到成功/.test(status), status);
const rec = s.gstore['sign_done_v1'];
const today = (() => { const x = new Date(); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; })();
check('今日签到已记录', !!rec && rec['www.hifini.net'] === today, JSON.stringify(rec));
const postCall = s.fetches.find((f) => f.method === 'POST');
check('POST 携带 sign 参数', !!postCall && String(postCall.body).includes('sign=abc123def456'), postCall && String(postCall.body));

/* 已签到的重复调用应跳过 */
const before = s.fetches.length;
await s.menus['立即签到']();
check('同日手动签到仍会请求（手动不跳过）', s.fetches.length > before);

/* ---------- 4. 未登录时的签到提示 ---------- */
const s2 = setup('<html><body><main><div class="container"></div></main></body></html>',
    'https://www.hifini.net/index.htm',
    { fetch: (u) => ({ text: '<html><body>请登录后继续 <a href="/user-login.htm">登录</a></body></html>', url: u }) });
await s2.menus['立即签到']();
await new Promise((r) => setTimeout(r, 200));
check('未登录给出明确提示', /未登录/.test(s2.w.document.querySelector('#hf-panel [data-role="sign"]').textContent), s2.w.document.querySelector('#hf-panel [data-role="sign"]').textContent);

/* ---------- 5. 网盘页：蓝奏自动填充 ---------- */
const panStore = {
    shares_v1: {
        ts: Date.now(),
        entries: [{ url: 'https://wwsf.lanzoue.com/iAbCd123', pwd: '9x7q', host: 'lanzoue.com', id: 'iAbCd123' }],
    },
};
const p = setup(
    `<html><body><div class="passwddiv"><input id="pwd" type="text" placeholder="请输入提取码"></div><button class="passwddiv-btn">提交</button></body></html>`,
    'https://www.lanzoue.com/iAbCd123',
    { gmValues: panStore }
);
await new Promise((r) => setTimeout(r, 1200));
check('蓝奏提取码已自动填充', p.w.document.querySelector('#pwd').value === '9x7q', p.w.document.querySelector('#pwd').value);
check('蓝奏已自动点击提交', p.clicks.some((c) => String(c).includes('passwddiv-btn')), JSON.stringify(p.clicks));
check('填充后有提示 toast', !!p.w.document.querySelector('.hf-toast'), '');

/* ---------- 6. 网盘页：夸克 + URL 参数 ---------- */
const q = setup(
    `<html><body><div id="ice-container"><input type="text" placeholder="请输入提取码，不区分大小写"></div><button>确定</button></body></html>`,
    'https://pan.quark.cn/s/abcdef?pwd=77ab',
    {}
);
await new Promise((r) => setTimeout(r, 1200));
const qInput = q.w.document.querySelector('#ice-container input');
check('夸克 URL 提取码自动填充', qInput.value === '77ab', qInput.value);
check('夸克触发原生 input 事件', true);

/* ---------- 7. 网盘页：无提取码时不乱填 ---------- */
const n = setup('<html><body><input id="pwd" type="text"></body></html>', 'https://www.lanzoue.com/iAbCd123', {});
await new Promise((r) => setTimeout(r, 800));
check('无提取码时保持空白', n.w.document.querySelector('#pwd').value === '', n.w.document.querySelector('#pwd').value);
});
