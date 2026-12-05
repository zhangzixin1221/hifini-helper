'use strict';

/**
 * 主流程测试：按 hifini.net 真实页面结构验证签到 / 快速回复 / 歌词折叠 / 提取码填充
 *
 * 运行：node test/user-script.test.js
 */
const { check, setup, run } = require('./harness');

const LYRIC = '词: 郭伟文@KP MUSIC<br />曲: 廉山@KP MUSIC<br />望轻舟千帆过 雁归来<br />去年灯火今年在<br />不等烟雨没楼台<br />食一碗烟火 添新柴<br />慢品人间烟火气<br />闲观万事岁月长<br />雪落白头故人探窗<br />一城风雨有寒霜';

function threadHtml({ unlocked }) {
const hidden = `<div class="alert alert-warning" role="alert">隐藏内容，请回复后再查看。</div>`;
const body = unlocked
    ? `<h5>下载链接：</h5>
       <p><a href="https://pan.baidu.com/s/1AbCdEfG" target="_blank">https://pan.baidu.com/s/1AbCdEfG</a></p>
       <h5>提取码：</h5>
       <p>abcd</p>
       <h5>下载链接：</h5>
       <p><a href="https://pan.quark.cn/s/QqWwEeRr" target="_blank">https://pan.quark.cn/s/QqWwEeRr</a></p>`
    : `<h5>下载链接：</h5><p>${hidden}</p>
       <h5>提取码：</h5><p>${hidden}</p>
       <h5>下载链接：</h5><p>${hidden}</p>`;
return `<!doctype html><html><head><title>测试歌曲 [FLAC/MP3-320K]-HiFiNi</title></head><body>
<main id="body"><div class="container">
  <div class="card card-thread">
    <div class="card-body">
      <div class="media"><div class="media-body">
        <h4 class="break-all">测试歌曲 [FLAC/MP3-320K]</h4>
        <a href="#download-area" class="download-jump">下载</a>
      </div></div>
      <hr />
      <div class="message break-all" isfirst="1">
        <p>${LYRIC}</p>
        <hr />
        ${body}
        <a href="javascript:void(0)" data-tid="220720" class="text-grey post_reply mr-3">@Ta</a>
        <div id="download-area"></div>
      </div>
    </div>
  </div>
  <div class="card-postlist"><div class="postlist"><div class="post"><div class="message">已有回复</div></div></div></div>
  <form id="quick_reply_form" action="post-create-220720.htm">
    <textarea id="message" name="message" class="form-control"></textarea>
    <button id="submit" type="submit" class="btn btn-primary">发表回复</button>
  </form>
</div></main>
<script>var uid = 8888;</script>
</body></html>`;
}

const SIGN_PAGE_TPL = `<!doctype html><html><body>
  <div class="card mibbs_con"><span id="sg_sign" class="mibbs_signpanel JD_sign">
<div class="font" id="sign"></div>
<div class="fblock"><div class="all" id="peo"></div><div class="line"><span id="day"></span></div></div>
  </span></div>
  <script>
  var sg_sign = $('#sg_sign');
  var s1 = '__LABEL__';
  var sign = sign.html(s1);
  </script>
  <script>var fid = 0; var uid = UIDVAL; var gid = 0;</script>
</body></html>`;

function signPage(label, uid) {
return SIGN_PAGE_TPL.replace('__LABEL__', label).replace('UIDVAL', String(uid));
}

run(async () => {

/* ================= 1. 帖子页：未解锁状态 ================= */
let unlocked = false;
const t = setup(threadHtml({ unlocked: false }), 'https://hifini.com.cn/thread-220720.htm', {
    fetch: () => ({ text: threadHtml({ unlocked }) }),
});
await new Promise((r) => setTimeout(r, 1600));
const d = t.w.document;

check('帖子页注入面板', !!d.querySelector('#hf-panel'));
check('识别为「需回复才能看」', /需回复/.test(d.querySelector('#hf-panel [data-role="post"]').textContent),
    d.querySelector('#hf-panel [data-role="post"]').textContent);
check('未解锁时不显示链接', d.querySelectorAll('#hf-panel .hf-link').length === 0);

const foldBtn = d.querySelector('.hf-fold-btn');
check('歌词折叠按钮已插入', !!foldBtn, foldBtn && foldBtn.textContent);
const lyricP = d.querySelector('.message p');
check('歌词块已折叠', lyricP.classList.contains('hf-collapsed') && lyricP.style.maxHeight === '160px', lyricP.style.maxHeight);

/* ================= 2. 快速回复 -> 重新拉取解锁 ================= */
const form = d.querySelector('#quick_reply_form');
let submitted = false;
form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitted = true;
    unlocked = true; // 模拟服务端在回复后放行
});
d.querySelector('#hf-panel [data-act="reply"]').click();
await new Promise((r) => setTimeout(r, 800));

check('快速回复已填入 #message', d.querySelector('#message').value.length > 0, d.querySelector('#message').value);
check('已触发 #quick_reply_form 提交', submitted);
const links = Array.from(d.querySelectorAll('#hf-panel .hf-link a')).map((a) => a.getAttribute('href'));
check('回复后解析出 2 个链接', links.length === 2, JSON.stringify(links));
check('百度链接带 pwd', (links.find((h) => h.includes('baidu')) || '').includes('pwd=abcd'),
    links.find((h) => h.includes('baidu')));
check('夸克链接带 pwd', (links.find((h) => h.includes('quark')) || '').includes('pwd=abcd'),
    links.find((h) => h.includes('quark')));
check('帖子状态提示回复成功', /回复成功/.test(d.querySelector('#hf-panel [data-role="post"]').textContent),
    d.querySelector('#hf-panel [data-role="post"]').textContent);
const stored = t.gstore['shares_v1'];
check('提取码已跨页记忆', !!stored && stored.entries.length === 2, JSON.stringify(stored));

/* ================= 3. 帖子页：加载即已解锁（插件卡片结构） ================= */
const cardHtml = `<!doctype html><html><body>
  <div class="card card-thread"><div class="card-body">
    <h4 class="break-all">已解锁歌曲</h4>
    <div class="message break-all" isfirst="1">
      <div class="mp-pan-card">
        <div class="mp-pan-main"><a class="mp-pan-name" href="https://pan.baidu.com/s/1ZzYyXx?pwd=9k2m">百度网盘 · FLAC</a>
        <span class="mp-pan-sub">需回复本帖后，方可查看下载链接</span></div>
        <div class="mp-pan-actions">
          <button class="js-mp-copy-link" data-url="https://pan.baidu.com/s/1ZzYyXx?pwd=9k2m">复制链接</button>
          <button class="js-mp-copy-code" data-code="9k2m">提取密码</button>
        </div>
      </div>
    </div>
  </div></div></body></html>`;
const c = setup(cardHtml, 'https://hifini.com.cn/thread-999.htm', { fetch: () => ({ text: cardHtml }) });
await new Promise((r) => setTimeout(r, 1200));
const cl = Array.from(c.w.document.querySelectorAll('#hf-panel .hf-link a')).map((a) => a.getAttribute('href'));
check('插件卡片结构解析成功', cl.length === 1, JSON.stringify(cl));
check('卡片提取码来自 data-code', (cl[0] || '').includes('pwd=9k2m'), cl[0]);
check('卡片名称作为标签', /百度网盘/.test(c.w.document.querySelector('#hf-panel .hf-link a').textContent),
    c.w.document.querySelector('#hf-panel .hf-link a').textContent);

/* ================= 4. 签到：应发空 body POST ================= */
const signFetches = [];
const s = setup('<html><body><div class="container"></div></body></html>', 'https://hifini.com.cn/index.htm', {
    fetch: (u, init) => {
        if ((init.method || 'GET') === 'POST') {
            signFetches.push(init.body);
            return { text: JSON.stringify({ code: 0, message: '签到成功，获得 2 金币' }) };
        }
        return { text: signPage('签到', 8888) };
    },
});
await new Promise((r) => setTimeout(r, 1500));
const signStatus = s.w.document.querySelector('#hf-panel [data-role="sign"]').textContent;
check('签到成功提示', /签到成功/.test(signStatus), signStatus);
const post = s.fetches.find((f) => f.method === 'POST');
check('POST 到 sg_sign.htm', !!post && /sg_sign\.htm/.test(post.url), post && post.url);
check('POST body 为空（新版站点行为）', !!post && (post.body === '' || post.body === undefined), JSON.stringify(post && post.body));
const today = (() => { const x = new Date(); return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`; })();
check('今日签到已记录', s.gstore['sign_done_v1'] && s.gstore['sign_done_v1']['hifini.com.cn'] === today,
    JSON.stringify(s.gstore['sign_done_v1']));

/* ================= 5. 签到：已签到时不发 POST ================= */
const s2 = setup('<html><body><div class="container"></div></body></html>', 'https://hifini.com.cn/index.htm', {
    fetch: (u, init) => ((init.method || 'GET') === 'POST'
        ? { text: JSON.stringify({ code: -1, message: '今天已经签过啦！' }) }
        : { text: signPage('已签', 8888) }),
});
await new Promise((r) => setTimeout(r, 1500));
check('已签到时直接标记，不发请求', s2.fetches.filter((f) => f.method === 'POST').length === 0,
    JSON.stringify(s2.fetches.map((f) => f.method)));
check('已签到状态文案', /已签到/.test(s2.w.document.querySelector('#hf-panel [data-role="sign"]').textContent),
    s2.w.document.querySelector('#hf-panel [data-role="sign"]').textContent);

/* ================= 6. 签到：未登录 ================= */
const s3 = setup('<html><body><div class="container"></div></body></html>', 'https://hifini.com.cn/index.htm', {
    fetch: () => ({ text: signPage('签到', 0) }),
});
await new Promise((r) => setTimeout(r, 1500));
check('未登录给出明确提示', /未登录/.test(s3.w.document.querySelector('#hf-panel [data-role="sign"]').textContent),
    s3.w.document.querySelector('#hf-panel [data-role="sign"]').textContent);
check('未登录时不发 POST', s3.fetches.filter((f) => f.method === 'POST').length === 0);

/* ================= 7. 网盘页填充 ================= */
const panStore = {
    shares_v1: {
        ts: Date.now(),
        entries: [{ url: 'https://wwsf.lanzoue.com/iAbCd123', pwd: '9x7q', host: 'lanzoue.com', id: 'iAbCd123' }],
    },
};
const p = setup('<html><body><div class="passwddiv"><input id="pwd" type="text" placeholder="请输入提取码"></div><button class="passwddiv-btn">提交</button></body></html>',
    'https://www.lanzoue.com/iAbCd123', { gmValues: panStore });
await new Promise((r) => setTimeout(r, 1200));
check('蓝奏提取码已自动填充', p.w.document.querySelector('#pwd').value === '9x7q', p.w.document.querySelector('#pwd').value);
check('蓝奏已自动点击提交', p.clicks.some((x) => String(x).includes('passwddiv-btn')), JSON.stringify(p.clicks));

const q = setup('<html><body><div id="ice-container"><input type="text" placeholder="请输入提取码，不区分大小写"></div><button>确定</button></body></html>',
    'https://pan.quark.cn/s/abcdef?pwd=77ab');
await new Promise((r) => setTimeout(r, 1200));
check('夸克 URL 提取码自动填充', q.w.document.querySelector('#ice-container input').value === '77ab',
    q.w.document.querySelector('#ice-container input').value);

const n = setup('<html><body><input id="pwd" type="text"></body></html>', 'https://www.lanzoue.com/iAbCd123');
await new Promise((r) => setTimeout(r, 800));
check('无提取码时保持空白', n.w.document.querySelector('#pwd').value === '', n.w.document.querySelector('#pwd').value);

/* ================= 8. 回复失败：读取站点弹窗原因 ================= */
const failState = { unlocked: false };
const f = setup(threadHtml({ unlocked: false }), 'https://hifini.com.cn/thread-333.htm', {
    gmValues: { config_v1: { replyWaitAttempts: 2, replyWaitInterval: 60 } },
    fetch: () => ({ text: threadHtml({ unlocked: failState.unlocked }) }),
});
await new Promise((r) => setTimeout(r, 1400));
const fd = f.w.document;
fd.querySelector('#quick_reply_form').addEventListener('submit', (e) => {
    e.preventDefault();
    // 模拟站点 $.alert() 弹窗
    const modal = fd.createElement('div');
    modal.className = 'modal fade show';
    modal.innerHTML = '<div class="modal-dialog"><div class="modal-body">回复内容太短，请至少输入 5 个字</div></div>';
    fd.body.appendChild(modal);
});
fd.querySelector('#hf-panel [data-act="reply"]').click();
await new Promise((r) => setTimeout(r, 1200));
const fstatus = fd.querySelector('#hf-panel [data-role="post"]').textContent;
check('回复失败时给出弹窗原因', /回复内容太短/.test(fstatus), fstatus);

/* ================= 9. 手动回帖后「刷新下载信息」 ================= */
const manState = { unlocked: false };
const mn = setup(threadHtml({ unlocked: false }), 'https://hifini.com.cn/thread-444.htm', {
    fetch: () => ({ text: threadHtml({ unlocked: manState.unlocked }) }),
});
await new Promise((r) => setTimeout(r, 1400));
const md = mn.w.document;
check('手动回帖前无链接', md.querySelectorAll('#hf-panel .hf-link').length === 0);
manState.unlocked = true; // 用户自己回帖后服务端放行
md.querySelector('#hf-panel [data-act="refresh"]').click();
await new Promise((r) => setTimeout(r, 800));
const mlinks = Array.from(md.querySelectorAll('#hf-panel .hf-link a')).map((a) => a.getAttribute('href'));
check('刷新后拿到链接', mlinks.length === 2, JSON.stringify(mlinks));
check('刷新后带提取码', (mlinks[0] || '').includes('pwd=abcd'), mlinks[0]);

/* ================= 10. 折叠不得隐藏下载链接 ================= */
const uHtml = threadHtml({ unlocked: true });
const u = setup(uHtml, 'https://hifini.com.cn/thread-555.htm', { fetch: () => ({ text: uHtml }) });
await new Promise((r) => setTimeout(r, 1200));
const ud = u.w.document;
const uLyricP = ud.querySelector('.message p');
check('已解锁帖：歌词段仍会折叠', uLyricP.classList.contains('hf-collapsed'), uLyricP.outerHTML.slice(0, 60));
const panA = ud.querySelector('.message a[href*="pan.baidu"]');
check('已解锁帖：分享链接仍在页面上', !!panA, panA && panA.getAttribute('href'));
check('已解锁帖：分享链接未被折叠隐藏', !!panA && !panA.closest('.hf-collapsed'),
    panA && panA.closest('.hf-collapsed') && panA.closest('.hf-collapsed').tagName);
const panP = panA && panA.closest('p');
check('已解锁帖：含链接的段落未被折叠', !!panP && !panP.classList.contains('hf-collapsed'));
check('已解锁帖：只折叠了一个块', ud.querySelectorAll('.hf-fold-btn').length === 1,
    String(ud.querySelectorAll('.hf-fold-btn').length));

// 歌词与分享链接在同一个 <p> 里 -> 完全放弃折叠
const sameHtml = `<!doctype html><html><body>
  <div class="card card-thread"><div class="card-body">
    <div class="message break-all" isfirst="1">
      <p>${LYRIC}<br />下载链接：<a href="https://pan.baidu.com/s/1SamePlIe">点击下载</a><br />提取码：abcd</p>
    </div>
  </div></div></body></html>`;
const same = setup(sameHtml, 'https://hifini.com.cn/thread-556.htm', { fetch: () => ({ text: sameHtml }) });
await new Promise((r) => setTimeout(r, 1200));
check('歌词与链接同段：不折叠', same.w.document.querySelectorAll('.hf-fold-btn').length === 0,
    String(same.w.document.querySelectorAll('.hf-fold-btn').length));
check('歌词与链接同段：链接可见', !!same.w.document.querySelector('.message a[href*="pan.baidu"]'));

// 长段落里含「提取码」文字但没有 h5 边界 -> 也不折叠
const codeOnlyHtml = `<!doctype html><html><body>
  <div class="card card-thread"><div class="card-body">
    <div class="message break-all" isfirst="1">
      <p>${LYRIC}<br />提取码：zzzz<br />访问码：zzzz</p>
    </div>
  </div></div></body></html>`;
const co = setup(codeOnlyHtml, 'https://hifini.com.cn/thread-557.htm', { fetch: () => ({ text: codeOnlyHtml }) });
await new Promise((r) => setTimeout(r, 1200));
check('含提取码文字的段落不折叠', co.w.document.querySelectorAll('.hf-fold-btn').length === 0,
    String(co.w.document.querySelectorAll('.hf-fold-btn').length));

// 歌词被拆成很多短 <p> -> 相邻一组包起来折叠，但下载区不动
const manyP = `<!doctype html><html><body>
  <div class="card card-thread"><div class="card-body">
    <div class="message break-all" isfirst="1">
      ${Array.from({ length: 10 }, (_, i) => `<p>歌词第${i + 1}行</p>`).join('')}
      <h5>下载链接：</h5>
      <p><a href="https://pan.baidu.com/s/1ManyP" target="_blank">点击下载</a></p>
      <h5>提取码：</h5><p>7h2k</p>
    </div>
  </div></div></body></html>`;
const mp = setup(manyP, 'https://hifini.com.cn/thread-558.htm', { fetch: () => ({ text: manyP }) });
await new Promise((r) => setTimeout(r, 1200));
const mpd = mp.w.document;
check('多段歌词：出现折叠按钮', mpd.querySelectorAll('.hf-fold-btn').length === 1,
    String(mpd.querySelectorAll('.hf-fold-btn').length));
const mpA = mpd.querySelector('.message a[href*="pan.baidu"]');
check('多段歌词：分享链接未被折叠隐藏', !!mpA && !mpA.closest('.hf-collapsed'),
    mpA && mpA.closest('.hf-collapsed') && mpA.closest('.hf-collapsed').className);
check('多段歌词：折叠容器内只有歌词', (() => {
    const box = mpd.querySelector('.hf-collapsed');
    return !!box && box.querySelectorAll('a[href]').length === 0 && !/提取码|下载链接/.test(box.textContent || '');
})(), mpd.querySelector('.hf-collapsed') && mpd.querySelector('.hf-collapsed').textContent.slice(0, 60));
check('多段歌词：提取码仍可见', mpd.body.textContent.includes('7h2k'));

/* ================= 9. 域名覆盖：主站裸域 / www 子域 / 旧域名都应生效 ================= */
for (const [label, url] of [
    ['主站裸域 hifini.com.cn', 'https://hifini.com.cn/thread-777.htm'],
    ['主站 www 子域', 'https://www.hifini.com.cn/thread-778.htm'],
    ['旧域名 hifini.net', 'https://www.hifini.net/thread-779.htm'],
]) {
    const d = setup(threadHtml({ unlocked: false }), url, { fetch: () => ({ text: threadHtml({ unlocked: true }) }) });
    await new Promise((r) => setTimeout(r, 400));
    check(`域名覆盖：${label} 注入面板`, !!d.w.document.querySelector('#hf-panel'), url);
}
});
