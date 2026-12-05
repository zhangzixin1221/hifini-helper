// ==UserScript==
// @name         HiFiNi 音乐磁场助手（签到 / 快速回复 / 折叠歌词 / 自动填充提取码）
// @name:en      HiFiNi Helper (check-in / quick reply / lyric fold / auto-fill share code)
// @namespace    https://github.com/zhangzixin1221/hifini-helper
// @version      1.2.0
// @description  自动签到（适配站点改版后的空 body 接口）、快速回复解锁隐藏内容、折叠超长歌词、提取码自动拼接与网盘页面自动填充。
// @description:en  Auto check-in, quick reply to unlock hidden content, collapse long lyrics, and auto-fill netdisk share codes.
// @author       zhangzixin1221
// @license      MIT
// @homepageURL  https://github.com/zhangzixin1221/hifini-helper
// @supportURL   https://github.com/zhangzixin1221/hifini-helper/issues
// @updateURL    https://raw.githubusercontent.com/zhangzixin1221/hifini-helper/main/hifini-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/zhangzixin1221/hifini-helper/main/hifini-helper.user.js
// @icon         https://hifini.com.cn/view/img/favicon.ico
// @run-at       document-end
// @noframes
//
// —— 论坛站点 ——
// 主站：hifini.com.cn（2026-12 起）
// @match        *://hifini.com.cn/*
// @match        *://*.hifini.com.cn/*
// 旧域名 / 镜像（保留兼容，站点若停用不影响脚本）
// @match        *://hifini.net/*
// @match        *://*.hifini.net/*
// @match        *://*.hifini.com/*
// @match        *://*.hifihi.com/*
// @match        *://*.hifiki.com/*
// @match        *://*.hifiti.com/*
// @match        *://*.hifiti.cc/*
// @match        *://*.hifini.xyz/*
// @match        *://*.hifiii.com/*
//
// —— 网盘站点（自动填充提取码）——
// @match        *://pan.baidu.com/*
// @match        *://yun.baidu.com/*
// @match        *://pan.quark.cn/*
// @match        *://pan.xunlei.com/*
// @match        *://*.aliyundrive.com/*
// @match        *://*.alipan.com/*
// @match        *://*.123pan.com/*
// @match        *://*.123684.com/*
// @match        *://*.123865.com/*
// @match        *://*.123912.com/*
// @match        *://*.115.com/*
// @match        *://*.ctfile.com/*
// @match        *://*.545c.com/*
// @match        *://cloud.189.cn/*
// @match        *://*.cloud.189.cn/*
// @match        *://cloud.139.com/*
// @include      /^https?:\/\/([^/]*\.)?(lanz[a-z]*\.(com|net)|lanzn\.com)\//
//
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @grant        GM_notification
// ==/UserScript==

(function () {
    'use strict';

    /* =========================================================================
     * 0. 基础工具
     * ====================================================================== */

    const TAG = '[HIFINI助手]';
    const log = (...a) => console.log(TAG, ...a);
    const warn = (...a) => console.warn(TAG, ...a);

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    /** 等待条件成立（返回元素或 null） */
    function waitFor(fn, timeout = 10000, interval = 300) {
        return new Promise((resolve) => {
            const t0 = Date.now();
            const tick = () => {
                let v = null;
                try {
                    v = fn();
                } catch (e) {
                    v = null;
                }
                if (v) return resolve(v);
                if (Date.now() - t0 > timeout) return resolve(null);
                setTimeout(tick, interval);
            };
            tick();
        });
    }

    /** 全局存储（GM 优先，回退 localStorage，方便在无管理器环境调试） */
    const HAS_GM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';
    const store = {
        get(key, def) {
            try {
                if (HAS_GM) {
                    const v = GM_getValue(key);
                    return v === undefined || v === null ? def : v;
                }
                const raw = localStorage.getItem('hf_' + key);
                return raw == null ? def : JSON.parse(raw);
            } catch (e) {
                return def;
            }
        },
        set(key, val) {
            try {
                if (HAS_GM) GM_setValue(key, val);
                else localStorage.setItem('hf_' + key, JSON.stringify(val));
            } catch (e) {
                warn('存储失败', e);
            }
        },
    };

    /** React / Vue 等框架下可靠的赋值方式 */
    function setNativeValue(el, value) {
        if (!el) return false;
        try {
            el.focus();
        } catch (e) {
            /* ignore */
        }
        try {
            const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            const desc = Object.getOwnPropertyDescriptor(proto, 'value');
            if (desc && desc.set) desc.set.call(el, value);
            else el.value = value;
        } catch (e) {
            el.value = value;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' }));
        return true;
    }

    /** 有些前端（React 等）只监听回车，没有可见的提交按钮 */
    function pressEnter(el) {
        if (!el) return;
        ['keydown', 'keypress', 'keyup'].forEach((type) => {
            const ev = new KeyboardEvent(type, { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter' });
            // 部分老代码读 keyCode / which，构造函数无法直接设置，这里补上
            try {
                Object.defineProperty(ev, 'keyCode', { get: () => 13 });
                Object.defineProperty(ev, 'which', { get: () => 13 });
            } catch (e) {
                /* ignore */
            }
            el.dispatchEvent(ev);
        });
    }

    function isVisible(el) {
        if (!el || !el.getBoundingClientRect) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        const st = getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
    }

    /** HTML 转义（用于拼接 innerHTML） */
    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /** 主域名（用于跨镜像 / 跨子域匹配） */
    const MULTI_TLD = ['com.cn', 'net.cn', 'org.cn', 'co.uk', 'com.hk', 'com.tw'];
    function baseDomain(host) {
        host = String(host || '').toLowerCase().replace(/^www\./, '');
        for (const t of MULTI_TLD) {
            if (host.endsWith('.' + t) || host === t) {
                const parts = host.split('.');
                return parts.slice(-3).join('.');
            }
        }
        const parts = host.split('.');
        return parts.slice(-2).join('.');
    }

    /* =========================================================================
     * 1. 配置
     * ====================================================================== */

    const CONFIG_KEY = 'config_v1';
    const DEFAULTS = {
        autoSign: true,          // 进入站点自动签到
        autoReply: false,        // 进入帖子若未解锁自动回复
        autoFoldLyric: true,     // 自动折叠歌词
        lyricHeight: 160,        // 折叠后高度(px)
        lyricMinLines: 8,        // 超过多少行才算歌词
        lyricExpanded: false,    // 默认展开（false=默认折叠）
        autoFillPwd: true,       // 网盘页面自动填充提取码
        autoGetCode: false,      // 自动点击「免费获取提取码」(VIP)
        randomReply: true,       // 使用随机回复语
        replyTemplate: '感谢分享，谢谢楼主！',
        replyWaitAttempts: 6,    // 回复后重新拉取页面的次数
        replyWaitInterval: 2500, // 每次间隔(ms)
    };
    const savedCfgRaw = store.get(CONFIG_KEY, {});
    const savedCfg = savedCfgRaw && typeof savedCfgRaw === 'object' && !Array.isArray(savedCfgRaw) ? savedCfgRaw : {};
    let CFG = Object.assign({}, DEFAULTS, savedCfg);
    function saveCfg() {
        store.set(CONFIG_KEY, CFG);
    }

    /* =========================================================================
     * 2. 样式 & 提示
     * ====================================================================== */

    const CSS = `
    .hf-panel{position:fixed;right:14px;bottom:14px;width:268px;z-index:2147483000;
        font:13px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:#222;
        background:rgba(255,255,255,.97);border:1px solid #d7dde5;border-radius:10px;
        box-shadow:0 8px 26px rgba(0,0,0,.16);overflow:hidden}
    .hf-panel.hf-min .hf-body{display:none}
    .hf-head{display:flex;align-items:center;justify-content:space-between;gap:6px;
        padding:7px 10px;background:linear-gradient(90deg,#3d7eff,#5aa0ff);color:#fff;cursor:default}
    .hf-title{font-weight:600;font-size:13px}
    .hf-dot{font-size:11px;opacity:.9}
    .hf-toggle{cursor:pointer;padding:0 6px;font-weight:700;user-select:none}
    .hf-body{padding:9px 10px 11px;max-height:64vh;overflow:auto}
    .hf-status{font-size:12px;color:#4b5563;background:#f4f6f9;border-radius:6px;
        padding:5px 7px;margin-bottom:8px;white-space:pre-wrap;word-break:break-all}
    .hf-row{display:flex;gap:6px;margin-bottom:6px}
    .hf-btn{flex:1;cursor:pointer;border:1px solid #cfd8e3;background:#fff;color:#243b53;
        border-radius:6px;padding:5px 4px;font-size:12px;transition:.15s}
    .hf-btn:hover{background:#eef4ff;border-color:#8fb6ff}
    .hf-btn:disabled{opacity:.5;cursor:not-allowed}
    .hf-btn.hf-primary{background:#3d7eff;border-color:#3d7eff;color:#fff}
    .hf-btn.hf-primary:hover{background:#2f6ff0}
    .hf-links{margin:6px 0 2px;max-height:190px;overflow:auto}
    .hf-link{display:flex;align-items:center;gap:5px;padding:4px 6px;border:1px solid #e3e8ef;
        border-radius:6px;margin-bottom:5px;background:#fbfcfe}
    .hf-link a{flex:1;color:#1a5fd0;text-decoration:none;font-size:12px;word-break:break-all}
    .hf-link a:hover{text-decoration:underline}
    .hf-pin{font-size:11px;color:#0a7b3e;background:#e8f7ee;border-radius:4px;padding:1px 5px;white-space:nowrap}
    .hf-cfg{margin-top:8px;border-top:1px dashed #dfe5ec;padding-top:7px}
    .hf-cfg summary{cursor:pointer;font-size:12px;color:#4b5563;outline:none}
    .hf-cfg label{display:flex;align-items:center;gap:6px;font-size:12px;margin:6px 0;color:#374151}
    .hf-cfg input[type=text]{flex:1;min-width:0;border:1px solid #cfd8e3;border-radius:5px;padding:3px 6px;font-size:12px}
    .hf-fold-btn{display:block;width:100%;margin:8px 0 4px;cursor:pointer;text-align:left;
        border:1px dashed #9db8dd;background:#f5f9ff;color:#2b5da8;border-radius:6px;
        padding:5px 10px;font-size:12px}
    .hf-fold-btn:hover{background:#e9f2ff}
    .hf-collapsed{overflow:auto !important;position:relative;
        -webkit-mask-image:linear-gradient(#000 68%,transparent);mask-image:linear-gradient(#000 68%,transparent)}
    .hf-toast-box{position:fixed;top:16px;right:16px;z-index:2147483600;display:flex;
        flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none}
    .hf-toast{max-width:330px;padding:9px 13px;border-radius:8px;font:13px/1.5 "Microsoft YaHei",sans-serif;
        color:#fff;background:#333c4a;box-shadow:0 6px 18px rgba(0,0,0,.22);animation:hf-in .18s ease-out}
    .hf-toast.ok{background:#1f9e58}
    .hf-toast.err{background:#d2453f}
    .hf-toast.info{background:#2f6ff0}
    @keyframes hf-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
    `;

    function injectStyles() {
        if (typeof GM_addStyle === 'function') GM_addStyle(CSS);
        else {
            const s = document.createElement('style');
            s.textContent = CSS;
            (document.head || document.documentElement).appendChild(s);
        }
    }

    let toastBox = null;
    function toast(msg, type = 'info', ms = 3200) {
        try {
            if (!toastBox) {
                toastBox = document.createElement('div');
                toastBox.className = 'hf-toast-box';
                (document.body || document.documentElement).appendChild(toastBox);
            }
            const el = document.createElement('div');
            el.className = 'hf-toast ' + type;
            el.textContent = msg;
            toastBox.appendChild(el);
            setTimeout(() => {
                el.style.transition = 'opacity .3s';
                el.style.opacity = '0';
                setTimeout(() => el.remove(), 320);
            }, ms);
        } catch (e) {
            warn('toast 失败', e);
        }
        (type === 'err' ? warn : log)(msg);
    }

    function notify(title, text) {
        if (typeof GM_notification === 'function') {
            try {
                GM_notification({ title, text, timeout: 5000 });
                return;
            } catch (e) {
                /* ignore */
            }
        }
        toast(title + '：' + text, 'ok', 5000);
    }

    /* =========================================================================
     * 3. 站点判定
     * ====================================================================== */

    // 论坛域名白名单：hifini.com.cn 为主站，其余为旧域名/镜像；纯域名判定，与页面模板无关
    const BBS_RE = /(^|\.)(hifini\.net|hifini\.com|hifini\.com\.cn|hifihi\.com|hifiki\.com|hifiti\.com|hifiti\.cc|hifini\.xyz|hifiii\.com)$/i;
    const isBbs = () => BBS_RE.test(location.hostname);

    /** 网盘识别规则 */
    const PAN_RULES = [
        { key: 'baidu', name: '百度网盘', re: /(^|\.)(pan|yun)\.baidu\.com$/i },
        { key: 'lanzou', name: '蓝奏云', re: /(^|\.)(lanz[a-z]*|lanzn)\.(com|net)$/i },
        { key: 'quark', name: '夸克网盘', re: /(^|\.)(pan\.)?quark\.cn$/i },
        { key: 'xunlei', name: '迅雷云盘', re: /(^|\.)pan\.xunlei\.com$/i },
        { key: 'aliyun', name: '阿里云盘', re: /(^|\.)(aliyundrive|alipan)\.com$/i },
        { key: 'pan123', name: '123云盘', re: /(^|\.)123(pan|684|865|912)\.com$/i },
        { key: '115', name: '115网盘', re: /(^|\.)115(cdn)?\.com$/i },
        { key: 'ctfile', name: '城通网盘', re: /(^|\.)(ctfile|545c)\.com$/i },
        { key: 'cloud189', name: '天翼云盘', re: /(^|\.)cloud\.189\.cn$/i },
        { key: 'cloud139', name: '移动云盘', re: /(^|\.)cloud\.139\.com$/i },
    ];
    const OTHER = { key: 'other', name: '其他链接' };

    function classify(url) {
        try {
            const h = new URL(url, location.href).hostname;
            for (const r of PAN_RULES) if (r.re.test(h)) return r;
            return OTHER;
        } catch (e) {
            return OTHER;
        }
    }

    function detectPanSite() {
        const h = location.hostname;
        for (const r of PAN_RULES) if (r.re.test(h)) return r;
        return null;
    }

    /* =========================================================================
     * 4. 自动签到
     * ====================================================================== */

    const SIGN_KEY = 'sign_done_v1';

    function todayStr() {
        const d = new Date();
        return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    }
    function signRecord() {
        const s = store.get(SIGN_KEY, {});
        return s && typeof s === 'object' ? s : {};
    }
    function isSignedToday() {
        return signRecord()[location.hostname] === todayStr();
    }
    function markSigned() {
        const s = signRecord();
        s[location.hostname] = todayStr();
        store.set(SIGN_KEY, s);
    }
    function resetSignRecord() {
        const s = signRecord();
        delete s[location.hostname];
        store.set(SIGN_KEY, s);
        toast('已清除本站在今日的签到记录', 'info');
    }

    function signUrl() {
        return new URL('/sg_sign.htm', location.origin).href;
    }

    async function postSign(body) {
        const res = await fetch(signUrl(), {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'X-Requested-With': 'XMLHttpRequest',
            },
            body: body || '',
        });
        const text = await res.text();
        try {
            return JSON.parse(text);
        } catch (e) {
            return { code: '-1', message: text.slice(0, 120), raw: text };
        }
    }

    /**
     * 解析签到页。
     *
     * 站点现在是 Xiuno BBS + sg_sign_vip 插件，签到面板长这样：
     *   <span id="sg_sign"><div id="sign"></div><div id="peo"></div>…</span>
     *   var s1 = '签到';            // 按钮文字，服务端直出；已签到时为「已签」
     * 点击时执行 `$.xpost(xn.url('sg_sign'), sg_sign.serialize(), cb)` —— 面板里没有任何
     * 表单控件，所以 serialize() 是**空字符串**，即 POST 一个空 body 到 sg_sign.htm，
     * 依靠 Cookie 识别用户，返回 JSON {code, message}，code == 0 为成功。
     * 旧版页面的 `var sign = "令牌"` / 隐藏域 name="sign" 一并兼容。
     */
    function parseSignPage(html) {
        const info = { panel: false, guest: false, signed: false, label: '', fields: {} };
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const panelEl = doc.querySelector('#sg_sign');
        info.panel = !!panelEl;

        const um = html.match(/var\s+uid\s*=\s*(\d+)/);
        if (um) info.guest = um[1] === '0';

        // 按钮文字：新版是 var s1，有的镜像服务端直出在 #sign 里
        const s1 = html.match(/var\s+s1\s*=\s*['"]([^'"]{0,40})['"]/);
        if (s1) info.label = s1[1].trim();
        const signEl = doc.querySelector('#sign');
        if (signEl) {
            const t = (signEl.textContent || '').replace(/\s+/g, '');
            if (t) info.label = t;
        }
        if (/已签/.test(info.label)) info.signed = true;

        // 旧版隐藏令牌
        const tok = html.match(/<input[^>]+name=["']sign["'][^>]*value=["']([^"']+)["']/i);
        if (tok) info.fields.sign = tok[1];
        const legacyVar = html.match(/var\s+sign\s*=\s*["']([A-Za-z0-9]{8,})["']/);
        if (legacyVar) info.fields.sign = info.fields.sign || legacyVar[1];

        // 面板内的表单字段（新版为空）
        if (panelEl) {
            $$('input[name], textarea[name], select[name]', panelEl).forEach((el) => {
                if (el.name) info.fields[el.name] = el.value;
            });
        }
        return info;
    }

    function formBodyOf(fields) {
        const body = new URLSearchParams();
        Object.keys(fields || {}).forEach((k) => body.append(k, fields[k]));
        return body.toString();
    }

    async function fetchSignPage() {
        const res = await fetch(signUrl(), { credentials: 'same-origin', cache: 'no-store' });
        return { html: await res.text(), url: res.url || signUrl() };
    }

    function interpretSign(json) {
        if (!json || typeof json !== 'object') return { ok: false, msg: '响应格式异常' };
        const code = json.code;
        const msg = String(json.message || json.msg || '').trim();
        // 站点用 `s.code == 0` 判断，这里同样做宽松比较
        if (code !== undefined && Number(code) === 0) {
            return { ok: true, msg: msg || '签到成功', already: /已签|已经签/.test(msg) };
        }
        if (/成功|已签|已经签/.test(msg)) return { ok: true, msg, already: /已签|已经签/.test(msg) };
        return { ok: false, msg: msg || '未知错误' };
    }

    /** 接口签到（不打开签到页，也不触发站点点击后的整页跳转） */
    async function doCheckIn({ manual = false } = {}) {
        if (!manual && isSignedToday()) {
            setStatus('今日已签到（' + location.hostname + '）');
            return { ok: true, skipped: true, msg: '今日已签到' };
        }
        setStatus('正在签到…');
        try {
            const page = await fetchSignPage();
            const info = parseSignPage(page.html);

            if (info.signed) {
                markSigned();
                setStatus('今日已签到');
                if (manual) toast('今天已经签过啦', 'info');
                return { ok: true, already: true, msg: '今天已经签过啦' };
            }
            // 游客判定：页面里 uid=0；或被重定向到登录页；或既无面板也无旧版 sign 字段
            const noEntry = !info.panel && !Object.keys(info.fields).length;
            const redirectedToLogin = !!page.url && !/sg_sign\.htm/i.test(page.url) && /log-?in|user-login/i.test(page.url);
            const looksGuest =
                info.guest ||
                redirectedToLogin ||
                (noEntry && /请登录|登录后|user-login\.htm/.test(page.html));

            if (looksGuest) {
                const msg = '未登录，请先登录后再签到';
                setStatus(msg);
                if (manual) toast(msg, 'err');
                return { ok: false, msg };
            }
            if (noEntry) {
                const msg = '未识别签到入口（页面结构可能已变化）';
                log('签到页既没有 #sg_sign 也没有旧的 sign 字段');
                setStatus(msg);
                if (manual) toast(msg, 'err');
                return { ok: false, msg };
            }

            const body = formBodyOf(info.fields);
            log('签到 POST body =', JSON.stringify(body));
            let r = interpretSign(await postSign(body));

            // 兜底确认：再拉一次签到页，看按钮是否变成「已签」
            if (!r.ok) {
                await sleep(600);
                const again = parseSignPage((await fetchSignPage()).html);
                if (again.signed) r = { ok: true, msg: r.msg || '签到成功', verified: true };
            }

            if (r.ok) {
                markSigned();
                setStatus('签到结果：' + r.msg);
                toast('签到成功：' + r.msg, 'ok');
                if (!manual && !r.already) notify('HiFiNi 签到', r.msg);
            } else {
                setStatus('签到失败：' + r.msg);
                toast('签到失败：' + r.msg, 'err');
            }
            return r;
        } catch (e) {
            const msg = '签到请求异常：' + (e && e.message ? e.message : e);
            setStatus(msg);
            if (manual) toast(msg, 'err');
            return { ok: false, msg };
        }
    }

    /**
     * 位于签到页时：直接走接口即可。
     * 站点自身的点击会 `$.xpost` 同一个请求，然后 1 秒后整页跳转，没必要模拟点击。
     */
    async function signPageActions() {
        const panel = await waitFor(() => document.querySelector('#sg_sign'), 8000);
        if (!panel) {
            setStatus('签到页结构已变化（未找到 #sg_sign）');
            return;
        }
        if (!CFG.autoSign) {
            const label = (panel.querySelector('#sign') || {}).textContent || '';
            if (/已签/.test(label)) markSigned();
            setStatus('签到页已就绪（自动签到已关闭，可手动点击「签到」）');
            return;
        }
        await doCheckIn({ manual: false });
    }

    /* =========================================================================
     * 5. 提取码 / 链接解析
     * ====================================================================== */

    const PIN_WORDS = '(?:提取码|提取碼|访问码|访问密码|提取密码|网盘密码|密码|pin|code)';

    /** 从文本里取出所有提取码 */
    function pinsInText(text) {
        if (!text) return [];
        const t = String(text).replace(/\u00a0/g, ' ');
        const out = [];
        const re = new RegExp(PIN_WORDS + '\\s*[:：=]?\\s*([A-Za-z0-9]{2,12})', 'gi');
        let m;
        while ((m = re.exec(t)) !== null) {
            if (!out.includes(m[1])) out.push(m[1]);
        }
        if (out.length) return out;

        // 兜底：整块文字去掉标签和「点击免费获取」后本身就是个短码
        const stripped = t
            .replace(new RegExp(PIN_WORDS, 'gi'), '')
            .replace(/\*+/g, '')
            .replace(/点击.*?获取/g, '')
            .replace(/[\s:：=]/g, '');
        if (/^[A-Za-z0-9]{3,12}$/.test(stripped)) out.push(stripped);
        return out;
    }

    const firstPin = (text) => pinsInText(text)[0] || null;

    /** 是否是需要处理的网盘链接 */
    function isShareAnchor(a) {
        const href = a.getAttribute('href') || '';
        if (!href || href.startsWith('#') || /^javascript:/i.test(href)) return false;
        if (!/^(https?:)?\/\//i.test(href)) return false;
        return isShareUrl(href);
    }

    function isShareUrl(url) {
        if (!url) return false;
        const c = classify(url);
        if (c.key !== 'other') return true;
        return /(pan|yun|drive|disk|cloud|lanz)/i.test(url);
    }

    /** 帖子正文里以纯文本形式出现的网盘链接（没有 <a> 标签的情况） */
    function collectBareUrls(root) {
        const out = [];
        if (!root) return out;
        const doc = root.ownerDocument || document;
        if (!doc.createTreeWalker) return out;
        let walker;
        try {
            walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
                acceptNode(node) {
                    const v = node.nodeValue;
                    if (!v || !/https?:\/\//i.test(v)) return NodeFilter.FILTER_REJECT;
                    const p = node.parentElement;
                    if (!p) return NodeFilter.FILTER_REJECT;
                    if (p.closest('a, #hf-panel')) return NodeFilter.FILTER_REJECT;
                    if (['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE'].includes(p.tagName)) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                },
            });
        } catch (e) {
            return out;
        }
        let node;
        while ((node = walker.nextNode())) {
            const re = /https?:\/\/[^\s<>"'）)】\]]+/gi;
            let m;
            while ((m = re.exec(node.nodeValue)) !== null) {
                const url = m[0].replace(/[.,;，。；、]+$/, '');
                if (isShareUrl(url)) out.push({ url, el: node.parentElement, viaText: true });
            }
        }
        return out;
    }

    function withPin(url, pin) {
        if (!pin) return url;
        try {
            const u = new URL(url, location.href);
            if (!u.searchParams.get('pwd')) u.searchParams.set('pwd', pin);
            return u.href;
        } catch (e) {
            return url;
        }
    }

    function shareIdOf(url) {
        try {
            const p = new URL(url, location.href).pathname;
            const m = p.match(/\/(?:s|f|file|share|down)\/([A-Za-z0-9_-]{4,})/i);
            return m ? m[1] : '';
        } catch (e) {
            return '';
        }
    }

    /**
     * 汇总帖内网盘链接 + 提取码。
     *
     * 现在站点（xn_musicparse 插件）的下载区有两种形态：
     *  A. 服务端直出（帖子正文）：
     *       <h5>下载链接：</h5><p><a href="https://pan.baidu.com/s/xxx">…</a></p>
     *       <h5>提取码：</h5><p>abcd</p>
     *     未解锁时内容被替换为 `.alert.alert-warning`「隐藏内容，请回复后再查看。」
     *  B. 插件渲染的网盘卡片：`.mp-pan-card`（锁定时带 `.is-locked`），
     *     链接在 `a.mp-pan-name[href]`（已自带 ?pwd=），提取码在
     *     `.js-mp-copy-code[data-code]` / `.js-mp-pan-data[data-url][data-code]`。
     * 另外保留对老镜像 `.alert-success` 绿色块结构的兼容。
     */
    function extractShares(post) {
        const root = post || document.body;

        // ---------- 1) 提取码来源（按文档顺序） ----------
        const pinSources = [];
        const addPinSource = (el, pins) => {
            if (!el || !pins || !pins.length) return;
            if (pinSources.some((s) => s.el === el)) return;
            pinSources.push({ el, pins });
        };

        // 1a. 老镜像的绿色解锁块
        $$('.alert-success', root).forEach((el) => addPinSource(el, pinsInText(el.innerText || el.textContent)));

        // 1b. <h5>提取码：</h5><p>abcd</p> —— 当前站点正文用的结构
        $$('h5, h4, h6, strong, b, p, span, div, li', root).forEach((el) => {
            const t = (el.textContent || '').replace(/\s+/g, '');
            if (!t || t.length > 24) return;
            if (!/提取码|提取碼|访问码|访问密码|提取密码|网盘密码/.test(t)) return;
            let pins = pinsInText(el.textContent || '');
            if (!pins.length) {
                // 标签自身没带值，看后面 1~2 个兄弟节点
                let sib = el.nextElementSibling;
                for (let i = 0; sib && i < 2; i++, sib = sib.nextElementSibling) {
                    pins = pinsInText(sib.textContent || '');
                    if (pins.length) break;
                }
            }
            addPinSource(el, pins);
        });

        // 1c. 插件数据节点 / 卡片按钮上的 data-code
        $$('.js-mp-pan-data[data-code], .js-mp-copy-code[data-code]', root).forEach((el) => {
            const c = (el.getAttribute('data-code') || '').trim();
            if (c && c !== '无') addPinSource(el, [c]);
        });

        // ---------- 2) 收集链接 ----------
        const entries = [];
        const seen = new Set();
        const push = (url, el) => {
            if (!url || seen.has(url)) return null;
            if (!isShareUrl(url)) return null;
            seen.add(url);
            const item = { url, el: el || root, pin: '', label: '' };
            entries.push(item);
            return item;
        };

        // 2a. 插件渲染的网盘卡片（锁定的跳过）
        $$('.mp-pan-card', root).forEach((card) => {
            if (card.classList.contains('is-locked')) return;
            const a = card.querySelector('a.mp-pan-name[href]') || card.querySelector('a[href]');
            const nameEl = card.querySelector('.mp-pan-name');
            const codeEl = card.querySelector('.js-mp-copy-code');
            const url = a ? a.getAttribute('href') || '' : '';
            if (!url) return;
            const item = push(url, card);
            if (!item) return;
            if (nameEl) item.label = (nameEl.textContent || '').trim().slice(0, 40);
            const code = codeEl ? (codeEl.getAttribute('data-code') || '').trim() : '';
            if (code && code !== '无') item.pin = code;
        });

        // 2b. 服务端直出的网盘数据（插件渲染之前）
        $$('.js-mp-pan-data[data-url]', root).forEach((el) => {
            if (el.classList.contains('js-mp-pan-locked')) return;
            const url = (el.getAttribute('data-url') || '').trim();
            const code = (el.getAttribute('data-code') || '').trim();
            const item = push(url, el);
            if (item && code && code !== '无') item.pin = code;
        });

        // 2c. 普通 <a> 与纯文本 URL
        $$('a[href]', root).forEach((a) => {
            if (a.closest('#hf-panel') || a.closest('.mp-pan-card')) return;
            if (isShareAnchor(a)) push(a.href, a);
        });
        collectBareUrls(root).forEach((x) => push(x.url, x.el));

        // ---------- 3) 分配提取码 ----------
        const hasEl = (el, parent) => {
            try {
                return parent === el || parent.contains(el);
            } catch (e) {
                return false;
            }
        };

        // 3a. 链接落在某个提取码来源内部（如卡片、绿色块）
        entries.forEach((e) => {
            if (e.pin) return;
            const src = pinSources.find((s) => hasEl(e.el, s.el));
            if (src) e.pin = src.pins[0];
        });

        const allPins = [];
        pinSources.forEach((s) => s.pins.forEach((p) => !allPins.includes(p) && allPins.push(p)));
        const rest = entries.filter((e) => !e.pin);

        if (allPins.length === 1) {
            // 全帖只有一个提取码：通用
            rest.forEach((e) => {
                e.pin = allPins[0];
            });
        } else if (allPins.length > 1) {
            if (rest.length === allPins.length) {
                // 链接数与提取码数一一对应：按文档顺序配对
                rest.forEach((e, i) => {
                    e.pin = allPins[i];
                });
            } else {
                // 否则就近取（优先前面的来源）
                rest.forEach((e) => {
                    let before = null;
                    let after = null;
                    for (const s of pinSources) {
                        const pos = s.el.compareDocumentPosition(e.el);
                        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) before = s;
                        else if (pos & Node.DOCUMENT_POSITION_PRECEDING && !after) after = s;
                    }
                    const pick = before || after;
                    if (pick) e.pin = pick.pins[0];
                });
            }
        }

        return entries.map((e) => {
            const c = classify(e.url);
            const pin = e.pin || '';
            const text = e.label || ((e.el.textContent || '').trim().slice(0, 40) === e.url ? '' : (e.el.textContent || '').trim().slice(0, 40));
            return {
                url: e.url,
                urlWithPin: withPin(e.url, pin),
                pin,
                key: c.key,
                name: c.name,
                text,
            };
        });
    }

    /* =========================================================================
     * 6. 提取码跨页记忆（论坛 -> 网盘）
     * ====================================================================== */

    const SHARES_KEY = 'shares_v1';
    const SHARES_TTL = 1000 * 60 * 60 * 24 * 7; // 7 天

    function rememberShares(list) {
        const entries = [];
        for (const s of list || []) {
            if (!s || !s.pin) continue;
            try {
                const u = new URL(s.url, location.href);
                entries.push({ url: s.url, pwd: s.pin, host: baseDomain(u.hostname), id: shareIdOf(s.url) });
            } catch (e) {
                /* 忽略无法解析的链接 */
            }
        }
        if (!entries.length) return;
        store.set(SHARES_KEY, { ts: Date.now(), from: location.href, entries });
        log('已记忆提取码', entries);
    }

    function lookupPwd(url) {
        const data = store.get(SHARES_KEY, null);
        if (!data || !Array.isArray(data.entries)) return null;
        if (data.ts && Date.now() - data.ts > SHARES_TTL) return null;
        const curHost = baseDomain(location.hostname);
        const curId = shareIdOf(url || location.href);
        for (const e of data.entries) {
            if (!e.pwd) continue;
            if (curId && e.id && e.id === curId && e.host === curHost) return e.pwd;
        }
        for (const e of data.entries) {
            if (e.pwd && e.host === curHost) return e.pwd;
        }
        return null;
    }

    function pwdFromUrl() {
        try {
            const u = new URL(location.href);
            for (const k of ['pwd', 'password', 'passcode', 'extractcode', 'code', 'passwd']) {
                const v = u.searchParams.get(k);
                if (v) return decodeURIComponent(v).trim();
            }
            const hash = u.hash || '';
            const m = hash.match(/pwd[=:]([A-Za-z0-9]{2,12})/i);
            if (m) return m[1];
        } catch (e) {
            /* ignore */
        }
        return null;
    }

    /* =========================================================================
     * 7. 快速回复
     * ====================================================================== */

    const RANDOM_REPLIES = [
        '666',
        '感谢分享',
        '谢谢楼主分享',
        '谢谢大佬',
        '给力，感谢分享！',
        '楼主品味真好，感谢分享。',
        '正是我想要的，太感谢了！',
        '感谢投喂，精神食粮！',
        '好东西，先收藏了，谢谢！',
        '谢谢分享，辛苦了。',
        '音质看着不错，感谢分享。',
        '果断收藏，多谢款待。',
    ];

    function getPostCard() {
        const sels = ['.card.card-thread', '.card.jan', 'main .card', '#body .card', '.card'];
        for (const s of sels) {
            const el = document.querySelector(s);
            if (el) return el;
        }
        return null;
    }

    function getThreadTitle() {
        const h = document.querySelector('.card.card-thread h1, .card-header h1, h1, .subject');
        let t = h ? h.textContent.trim() : document.title;
        t = t.replace(/[【\[][^】\]]*[】\]]/g, ' ').replace(/\s+/g, ' ').trim();
        t = t.split(/\s[-–|｜]\s/)[0].trim();
        return t || document.title.trim();
    }

    function pickReplyText() {
        if (CFG.randomReply) return RANDOM_REPLIES[Math.floor(Math.random() * RANDOM_REPLIES.length)];
        const tpl = (CFG.replyTemplate || '').trim() || DEFAULTS.replyTemplate;
        return tpl.replace(/\{title\}/g, getThreadTitle());
    }

    function findReplyInput() {
        return (
            document.querySelector('#message') ||
            document.querySelector('textarea[name="message"]') ||
            document.querySelector('textarea[name="content"]') ||
            document.querySelector('.message-editor textarea') ||
            null
        );
    }

    function findReplySubmit() {
        return (
            document.querySelector('#submit') ||
            document.querySelector('#quick_reply_form button[type="submit"]') ||
            document.querySelector('form button[type="submit"]') ||
            document.querySelector('input[type="submit"]') ||
            null
        );
    }

    /** 帖内是否还有需要回复才能看的内容 */
    const LOCKED_SEL = '.alert-warning, .mp-pan-card.is-locked, .js-mp-pan-locked';
    const REVEALED_SEL = '.alert-success, .mp-pan-card:not(.is-locked) a.mp-pan-name[href], .js-mp-pan-data[data-url]';

    function needsReply(post) {
        const root = post || getPostCard() || document.body;
        if (root.querySelector(LOCKED_SEL)) return true;
        const text = root.innerText || root.textContent || '';
        return /回复(后|可见|才能|可)|隐藏内容|隐藏可见/.test(text);
    }
    function isRevealed(post) {
        const root = post || getPostCard() || document.body;
        if (root.querySelector(REVEALED_SEL)) return true;
        // 老结构解锁后正文里会直接出现真实网盘链接
        if (root.querySelector(LOCKED_SEL)) return false;
        return $$('a[href]', root).some((a) => !a.closest('#hf-panel') && isShareAnchor(a));
    }

    let replying = false;

    /**
     * 重新向服务器要一次本页 HTML 并解析下载信息。
     * 必要性：站点的回复是 AJAX 提交（#quick_reply_form -> $.xpost -> 插入新楼层），
     * **不刷新页面**，而「回复可见」的内容是服务端渲染的、插件只在加载时解锁一次，
     * 所以回复成功后必须重新取一次页面才能拿到真实链接与提取码。
     */
    async function fetchThreadShares() {
        try {
            const res = await fetch(location.href, { credentials: 'same-origin', cache: 'no-store' });
            const html = await res.text();
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const post = doc.querySelector('.card.card-thread') || doc.querySelector('.card.jan') || doc.body;
            return extractShares(post);
        } catch (e) {
            warn('重新拉取帖子失败', e);
            return [];
        }
    }

    async function waitForShares(attempts = 6, interval = 2500) {
        for (let i = 0; i < attempts; i++) {
            if (i) await sleep(interval);
            const list = await fetchThreadShares();
            if (list && list.length) return list;
        }
        return [];
    }

    async function quickReply({ auto = false } = {}) {
        if (replying) return false;
        const input = findReplyInput();
        const submit = findReplySubmit();
        if (!input || !submit) {
            if (auto) log('未找到回复框（可能未登录）');
            else toast('未找到回复框，请确认已登录', 'err');
            return false;
        }
        replying = true;
        const post = getPostCard();
        const wasRevealed = post ? isRevealed(post) : false;
        const text = pickReplyText();
        setNativeValue(input, text);
        log('快速回复内容：', text);
        setPostStatus('正在回复：' + text);
        try {
            sessionStorage.setItem('hf_reply_pending', String(Date.now()));
        } catch (e) {
            /* ignore */
        }
        submit.click();
        if (!auto) toast('已提交回复：' + text, 'info');

        // 等服务器把「已回复」状态生效，然后重新拉取页面解析链接
        const list = await waitForShares(CFG.replyWaitAttempts, CFG.replyWaitInterval);
        replying = false;
        const siteMsg = readSiteAlert();

        if (list && list.length) {
            currentShares = list;
            rememberShares(list);
            renderLinks();
            try {
                sessionStorage.removeItem('hf_reply_pending');
            } catch (e) {
                /* ignore */
            }
            setPostStatus(`回复成功，已解析 ${list.length} 个下载链接`);
            toast('回复成功，已获取下载链接', 'ok');
        } else if (siteMsg) {
            // 站点用 $.alert 弹窗提示失败原因（如「回复内容太短」「请先登录」）
            setPostStatus('回复可能未成功：' + siteMsg);
            toast('回复失败：' + siteMsg, 'err');
        } else if (wasRevealed) {
            setPostStatus('已提交回复（该帖此前已解锁）');
        } else {
            setPostStatus('已提交回复，暂未检测到解锁（可刷新页面再看）');
        }
        return true;
    }

    /** 读取站点 $.alert 弹窗里的文字（失败原因），没有则返回空串 */
    function readSiteAlert() {
        const boxes = $$('.modal.show .modal-body, .modal.in .modal-body, .modal[style*="display: block"] .modal-body');
        for (const b of boxes) {
            if (!isVisible(b)) continue;
            const t = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim();
            if (t) return t.slice(0, 120);
        }
        return '';
    }

    /** 重新向服务器获取本页下载信息（手动回帖后也可用来刷新） */
    async function refreshShares({ manual = false } = {}) {
        setPostStatus('正在重新获取下载信息…');
        const list = await fetchThreadShares();
        if (list && list.length) {
            currentShares = list;
            rememberShares(list);
            renderLinks();
            setPostStatus(`已获取 ${list.length} 个下载链接`);
            toast(`已获取 ${list.length} 个下载链接`, 'ok');
            return true;
        }
        const clicked = await grabCodes({ manual: false });
        if (clicked) {
            setPostStatus('已点击页面上的获取提取码按钮');
            return true;
        }
        setPostStatus('未获取到下载信息（可能还没回复、未登录或帖子无资源）');
        if (manual) toast('未获取到下载信息', 'err');
        return false;
    }

    /* =========================================================================
     * 8. 歌词折叠
     * ====================================================================== */

    function countLines(el) {
        if (!el) return 0;
        const brs = el.querySelectorAll ? el.querySelectorAll('br').length : 0;
        const nl = ((el.textContent || '').match(/\n/g) || []).length;
        return Math.max(brs, nl) + 1;
    }

    /**
     * 下载/分享相关内容的特征。
     * 这些块一律不折叠 —— 折叠歌词的前提是「绝不会把下载链接和提取码藏起来」。
     */
    const DOWNLOAD_TEXT_RE =
        /下载链接|下载地址|提取码|提取碼|访问码|访问密码|网盘|解压密码|点击下载|pan\.baidu|pan\.quark|lanzou|quark\.cn|aliyundrive|alipan|123pan|ctfile|cloud\.189/i;
    const DOWNLOAD_SEL =
        '#download-area, .mp-pan-card, .mp-pan-src, .js-mp-pan-data, .js-mp-pan-locked, .js-mp-copy-code, .js-mp-copy-link, .alert, .aplayer, .mp-song-card, .js-mp-play-card, audio';

    /** 下载区域的起点：歌词只允许折叠在它之前 */
    function downloadBoundary(root) {
        const list = $$(
            '#download-area, .mp-pan-card, .mp-pan-src, .js-mp-pan-data, .js-mp-pan-locked, .alert-warning, .alert-success, h5',
            root
        );
        for (const el of list) {
            if (el.tagName === 'H5' && !/下载|提取|访问|网盘|链接|密码/.test(el.textContent || '')) continue;
            return el;
        }
        return null;
    }

    /** 这个块里是否含下载/分享内容（含则一律不折叠） */
    function hasDownloadContent(el) {
        if (!el || !el.querySelector) return true;
        if (el.closest && el.closest('#download-area, .mp-pan-card, .mp-pan-src')) return true;
        if (el.querySelector(DOWNLOAD_SEL)) return true;
        if (el.querySelector('a[href]')) return true; // 任何链接都不藏
        return DOWNLOAD_TEXT_RE.test(el.textContent || '');
    }

    function foldOne(el, lines) {
        if (!el || el.dataset.hfFold) return false;
        // 双保险：真要折叠前再确认一次不含下载内容
        if (hasDownloadContent(el)) {
            log('该块含下载/链接内容，跳过折叠');
            return false;
        }
        el.dataset.hfFold = '1';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hf-fold-btn';

        const apply = (collapsed) => {
            if (collapsed) {
                el.classList.add('hf-collapsed');
                el.style.maxHeight = CFG.lyricHeight + 'px';
                btn.textContent = `🎵 歌词已折叠（约 ${lines} 行）· 点击展开`;
                btn.dataset.collapsed = '1';
            } else {
                el.classList.remove('hf-collapsed');
                el.style.maxHeight = '';
                btn.textContent = '🎵 歌词已展开 · 点击折叠';
                btn.dataset.collapsed = '0';
            }
        };

        apply(!CFG.lyricExpanded);
        btn.addEventListener('click', () => apply(btn.dataset.collapsed !== '1'));
        el.parentNode.insertBefore(btn, el);
        log('已折叠歌词块，行数≈' + lines);
        return true;
    }

    function foldLyrics(post) {
        const root = post || getPostCard() || document.body;
        const min = Math.max(4, Number(CFG.lyricMinLines) || 8);
        const boundary = downloadBoundary(root);

        // 只允许折叠「下载区域之前」的块；判断不了就不折叠
        const beforeDownload = (el) => {
            if (!boundary) return true;
            try {
                if (boundary === el || boundary.contains(el)) return false;
                return !(boundary.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
            } catch (e) {
                return false;
            }
        };
        // 每个 <p> 至少算一行（「大段 <p>」的歌词是一段一行）
        const sumLines = (els) => els.reduce((n, el) => n + Math.max(1, countLines(el) - 1), 0);

        // 情形 A：单个长段落 / <pre>
        const cands = [];
        const push = (el) => {
            if (!el || cands.includes(el) || el.dataset.hfFold) return;
            if (countLines(el) < min) return;
            if (!beforeDownload(el)) return;
            if (hasDownloadContent(el)) return;
            cands.push(el);
        };
        $$('.message.break-all, .message, .post-content, .content', root).forEach((body) => {
            $$('p', body).forEach(push);
            $$('pre', body).forEach(push);
        });
        if (!cands.length) $$('p, pre', root).forEach(push);

        let done = 0;
        for (const el of cands) {
            if (done >= 2) break;
            if (foldOne(el, countLines(el))) done++;
        }
        if (done) return done;

        // 情形 B：歌词被拆成很多个短 <p>（每个都不到阈值）——把相邻的一组包起来折叠。
        // 只搬动「下载区域之前、自身不含任何链接/下载内容」的 <p>/<pre>，下载区一律不动。
        const bodies = $$('.message.break-all, .message, .post-content, .content', root);
        for (const body of bodies) {
            if (done >= 1) break;
            const kids = Array.from(body.children).filter((el) => el.tagName === 'P' || el.tagName === 'PRE');
            const usable = kids.filter(
                (el) => !el.dataset.hfFold && el !== boundary && beforeDownload(el) && !hasDownloadContent(el)
            );
            let best = [];
            let run = [];
            const flush = () => {
                if (run.length >= 2 && sumLines(run) >= min && sumLines(run) > sumLines(best)) best = run.slice();
                run = [];
            };
            kids.forEach((el) => (usable.includes(el) ? run.push(el) : flush()));
            flush();
            if (!best.length) continue;

            const wrap = document.createElement('div');
            wrap.className = 'hf-lrc-group';
            body.insertBefore(wrap, best[0]);
            best.forEach((el) => wrap.appendChild(el));
            if (foldOne(wrap, sumLines(best))) done++;
        }

        if (!done) log('未找到可安全折叠的歌词块（下载区域与链接保持原样）');
        return done;
    }

    /* =========================================================================
     * 9. VIP「免费获取提取码」按钮
     * ====================================================================== */

    function getCodeButtons() {
        const out = [];
        const add = (el) => {
            if (!el || el.dataset.hfCodeClicked || !isVisible(el)) return;
            out.push(el);
        };
        // 站点已知的按钮 id（度盘 / 蓝盘）
        $$('#dp_code, #lp_code, [id$="_code"]', getPostCard() || document.body).forEach(add);
        // 文案兜底
        $$('a, button', getPostCard() || document.body).forEach((el) => {
            const t = (el.textContent || '').replace(/\*/g, '').trim();
            if (!t || t.length > 16) return;
            if (!/免费获取|获取提取码|获取密码|点击获取/.test(t)) return;
            add(el);
        });
        return out;
    }

    async function grabCodes({ manual = false } = {}) {
        const btns = getCodeButtons();
        if (!btns.length) {
            if (manual) toast('未找到「免费获取提取码」按钮', 'err');
            return false;
        }
        btns.forEach((b) => {
            b.dataset.hfCodeClicked = '1';
            b.click();
        });
        log('已点击获取提取码按钮 x' + btns.length);
        await sleep(2500);
        const post = getPostCard();
        onRevealed(post, '提取码已获取');
        return true;
    }

    /* =========================================================================
     * 10. 面板 UI
     * ====================================================================== */

    let panelEl = null;
    let statusEl = null;
    let postStatusEl = null;
    let linksEl = null;
    let currentShares = [];

    function setStatus(text) {
        if (statusEl) statusEl.textContent = '签到：' + text;
        log('状态：', text);
    }

    function setPostStatus(text) {
        if (postStatusEl) postStatusEl.textContent = '帖子：' + text;
        log('帖子状态：', text);
    }

    function renderLinks() {
        if (!linksEl) return;
        if (!currentShares.length) {
            linksEl.innerHTML = '<div style="font-size:12px;color:#8a94a6">暂未解析到网盘链接</div>';
            return;
        }
        linksEl.innerHTML = currentShares
            .map((s, i) => {
                const label = (s.text ? s.text + ' · ' : '') + s.name;
                const href = s.urlWithPin || s.url;
                return `<div class="hf-link">
                    <a href="${esc(href)}" target="_blank" rel="noreferrer" data-idx="${i}" title="${esc(label)}">${esc(label)}</a>
                    ${s.pin ? `<span class="hf-pin">${esc(s.pin)}</span>` : ''}
                </div>`;
            })
            .join('');
        linksEl.querySelectorAll('a[data-idx]').forEach((a) => {
            a.addEventListener('click', () => rememberShares(currentShares));
        });
    }

    function buildPanel() {
        if (panelEl || !document.body) return;
        panelEl = document.createElement('div');
        panelEl.id = 'hf-panel';
        panelEl.className = 'hf-panel';
        panelEl.innerHTML = `
            <div class="hf-head">
                <span class="hf-title">HiFiNi 助手</span>
                <span class="hf-dot">v1.0</span>
                <span class="hf-toggle" title="收起 / 展开">—</span>
            </div>
            <div class="hf-body">
                <div class="hf-status" data-role="sign">签到：待检查</div>
                <div class="hf-status" data-role="post">帖子：—</div>
                <div class="hf-row">
                    <button class="hf-btn" data-act="sign">立即签到</button>
                    <button class="hf-btn" data-act="reply">快速回复</button>
                </div>
                <div class="hf-row">
                    <button class="hf-btn" data-act="refresh">刷新下载信息</button>
                    <button class="hf-btn" data-act="copy">复制链接</button>
                </div>
                <div class="hf-links"></div>
                <details class="hf-cfg">
                    <summary>设置</summary>
                    <label><input type="checkbox" data-cfg="autoSign"> 自动签到</label>
                    <label><input type="checkbox" data-cfg="autoReply"> 进帖未解锁时自动回复</label>
                    <label><input type="checkbox" data-cfg="autoFoldLyric"> 自动折叠歌词</label>
                    <label><input type="checkbox" data-cfg="lyricExpanded"> 歌词默认展开</label>
                    <label><input type="checkbox" data-cfg="autoFillPwd"> 网盘页自动填提取码</label>
                    <label><input type="checkbox" data-cfg="autoGetCode"> 自动点「免费获取提取码」</label>
                    <label><input type="checkbox" data-cfg="randomReply"> 使用随机回复语</label>
                    <label style="display:block">
                        回复内容：<input type="text" data-cfg="replyTemplate" placeholder="支持 {title} 占位">
                    </label>
                </details>
            </div>`;
        document.body.appendChild(panelEl);

        statusEl = $('[data-role="sign"]', panelEl);
        postStatusEl = $('[data-role="post"]', panelEl);
        linksEl = $('.hf-links', panelEl);

        $('.hf-toggle', panelEl).addEventListener('click', () => panelEl.classList.toggle('hf-min'));

        panelEl.querySelectorAll('button[data-act]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const act = btn.dataset.act;
                if (act === 'sign') doCheckIn({ manual: true });
                else if (act === 'reply') quickReply({ auto: false });
                else if (act === 'refresh') refreshShares({ manual: true });
                else if (act === 'copy') copyShareText();
            });
        });

        panelEl.querySelectorAll('[data-cfg]').forEach((el) => {
            const key = el.dataset.cfg;
            if (el.type === 'checkbox') {
                el.checked = !!CFG[key];
                el.addEventListener('change', () => {
                    CFG[key] = el.checked;
                    saveCfg();
                    if (key === 'autoFoldLyric' && el.checked) foldLyrics(getPostCard());
                });
            } else {
                el.value = CFG[key] || '';
                el.addEventListener('change', () => {
                    CFG[key] = el.value;
                    saveCfg();
                });
            }
        });
    }

    function copyShareText() {
        if (!currentShares.length) {
            toast('还没有可复制的链接', 'err');
            return;
        }
        const text = currentShares
            .map((s) => `${s.name}${s.pin ? '（提取码 ' + s.pin + '）' : ''}：${s.urlWithPin || s.url}`)
            .join('\n');
        try {
            if (typeof GM_setClipboard === 'function') GM_setClipboard(text, 'text');
            else navigator.clipboard.writeText(text);
            toast('链接已复制到剪贴板', 'ok');
        } catch (e) {
            toast('复制失败：' + e.message, 'err');
        }
    }

    /* =========================================================================
     * 11. 帖子页主流程
     * ====================================================================== */

    function onRevealed(post, reason) {
        const list = extractShares(post || getPostCard());
        currentShares = list;
        rememberShares(list);
        renderLinks();

        if (!list.length) {
            setPostStatus((reason ? reason + '；' : '') + '未解析到网盘链接');
            return;
        }
        const withPin = list.filter((s) => s.pin).length;
        setPostStatus(`${reason ? reason + '；' : ''}解析到 ${list.length} 个链接，${withPin} 个带提取码`);
        if (reason) toast(`${reason}，已解析 ${list.length} 个下载链接`, 'ok');
    }

    function observeReveal(post) {
        if (!post || post.dataset.hfObserved) return;
        post.dataset.hfObserved = '1';
        const ob = new MutationObserver(() => {
            if (isRevealed(post)) {
                ob.disconnect();
                onRevealed(post, '内容已解锁');
            }
        });
        ob.observe(post, { childList: true, subtree: true });
    }

    async function threadActions() {
        const post = await waitFor(() => getPostCard(), 10000);
        if (!post) {
            setPostStatus('未找到帖子主体，可能页面结构已变化');
            return;
        }

        if (CFG.autoFoldLyric) foldLyrics(post);

        const revealed = isRevealed(post);
        const locked = !revealed && needsReply(post);

        onRevealed(post, '');
        observeReveal(post);

        // 回复过一次的记忆（页面刷新后会话内仍生效）
        let pending = false;
        try {
            pending = !!sessionStorage.getItem('hf_reply_pending');
        } catch (e) {
            /* ignore */
        }

        if (revealed) {
            try {
                sessionStorage.removeItem('hf_reply_pending');
            } catch (e) {
                /* ignore */
            }
            if (pending) onRevealed(post, '回复成功');
            if (CFG.autoGetCode) grabCodes({ manual: false });
            return;
        }

        if (!locked) return;

        if (CFG.autoReply) {
            await sleep(1200);
            await quickReply({ auto: true });
        } else {
            setPostStatus('该帖需回复后才能看到下载链接（可点「快速回复」）');
        }
    }

    /* =========================================================================
     * 12. 网盘页自动填充提取码
     * ====================================================================== */

    function findPwdInput() {
        const bad = /搜索|search|keyword|验证码|captcha|verify|手机号|账号|用户名|email|邮箱/;
        const good = /pwd|pass|提取码|密码|accesscode|access_code|extract/;
        const inputs = $$('input').filter((el) => {
            if (el.disabled || el.readOnly) return false;
            const type = (el.type || 'text').toLowerCase();
            if (!['text', 'password', 'tel', 'search', ''].includes(type)) return false;
            if (!isVisible(el)) return false;
            const hay = [el.placeholder, el.name, el.id, el.getAttribute('aria-label'), el.className]
                .join(' ')
                .toLowerCase();
            if (bad.test(hay)) return false;
            return good.test(hay);
        });
        return inputs[0] || null;
    }

    function clickNearbySubmit(input, extraLabels) {
        const labels = new RegExp('^(确定|确认|提交|提取|提取文件|进入|打开|立即提取|' + (extraLabels || '') + ')$');
        let scope = (input && input.closest('form')) || document;
        let btns = $$('button, a, [role="button"], input[type="submit"], .btn', scope).filter(
            (b) => isVisible(b) && labels.test((b.textContent || b.value || '').trim())
        );
        if (!btns.length && scope !== document) {
            btns = $$('button, a, [role="button"], input[type="submit"], .btn', document).filter(
                (b) => isVisible(b) && labels.test((b.textContent || b.value || '').trim())
            );
        }
        if (btns.length) {
            setTimeout(() => {
                try {
                    btns[0].click();
                    log('已点击提交按钮', btns[0].textContent.trim());
                } catch (e) {
                    /* ignore */
                }
            }, 350);
            return true;
        }
        return false;
    }

    function fillLanzou(pwd) {
        const input =
            document.querySelector('#pwd') ||
            document.querySelector('input[name="pwd"]') ||
            document.querySelector('.passwddiv input') ||
            findPwdInput();
        if (!input) return false;
        setNativeValue(input, pwd);
        const btn =
            document.querySelector('.passwddiv-btn') ||
            document.querySelector('.btnpwd') ||
            document.querySelector('#sub') ||
            document.querySelector('button[type="submit"]');
        if (btn) {
            setTimeout(() => {
                try {
                    btn.click();
                } catch (e) {
                    /* ignore */
                }
            }, 350);
        } else if (!clickNearbySubmit(input)) {
            pressEnter(input);
        }
        return true;
    }

    function fillQuark(pwd) {
        const input = document.querySelector('input[placeholder*="提取码"]') || findPwdInput();
        if (!input) return false;
        if (input.value === pwd) return true;
        setNativeValue(input, pwd);
        if (!clickNearbySubmit(input)) pressEnter(input);
        return true;
    }

    function fillBaidu(pwd) {
        const input =
            document.querySelector('#accessCode') ||
            document.querySelector('input[name="accessCode"]') ||
            document.querySelector('input[placeholder*="提取码"]');
        // 百度通常能直接吃 ?pwd= 参数，输入框不存在就说明已自动带出
        if (!input) return false;
        if (input.value === pwd) return true;
        setNativeValue(input, pwd);
        const btn =
            document.querySelector('#submitBtn') ||
            document.querySelector('a.g-button') ||
            document.querySelector('button[type="submit"]');
        if (btn) {
            setTimeout(() => {
                try {
                    btn.click();
                } catch (e) {
                    /* ignore */
                }
            }, 350);
        } else if (!clickNearbySubmit(input)) {
            pressEnter(input);
        }
        return true;
    }

    async function fillPanPwd(site, pwd) {
        if (site.key === 'lanzou') return fillLanzou(pwd);
        if (site.key === 'quark') return fillQuark(pwd);
        if (site.key === 'baidu') return fillBaidu(pwd);
        const input = findPwdInput();
        if (!input) return false;
        if (input.value === pwd) return true;
        setNativeValue(input, pwd);
        if (!clickNearbySubmit(input)) pressEnter(input);
        return true;
    }

    async function handlePanPage() {
        const site = detectPanSite();
        if (!site) return;
        if (!CFG.autoFillPwd) return;

        const pwd = pwdFromUrl() || lookupPwd(location.href);
        if (!pwd) {
            log(site.name + '：没有可用的提取码（URL 无 pwd，也没有最近记忆）');
            return;
        }
        log(site.name + '：准备自动填充提取码', pwd);

        for (let i = 0; i < 24; i++) {
            let ok = false;
            try {
                ok = await fillPanPwd(site, pwd);
            } catch (e) {
                warn('填充失败', e);
            }
            if (ok) {
                setStatus && setStatus(`已自动填充提取码：${pwd}`);
                toast(`已自动填充提取码：${pwd}`, 'ok');
                return;
            }
            await sleep(500);
        }
        log(site.name + '：未找到提取码输入框，跳过');
    }

    /* =========================================================================
     * 13. 启动
     * ====================================================================== */

    function registerMenus() {
        if (typeof GM_registerMenuCommand !== 'function') return;
        GM_registerMenuCommand('立即签到', () => doCheckIn({ manual: true }));
        GM_registerMenuCommand('清除今日签到记录', resetSignRecord);
        GM_registerMenuCommand('快速回复当前帖', () => quickReply({ auto: false }));
        GM_registerMenuCommand('刷新下载信息', () => refreshShares({ manual: true }));
        GM_registerMenuCommand('获取提取码（点击免费获取，旧版页面用）', () => grabCodes({ manual: true }));
        GM_registerMenuCommand('手动填入提取码…', () => {
            const pwd = prompt('请输入提取码（当前页面）');
            if (pwd) {
                const site = detectPanSite();
                if (site) fillPanPwd(site, pwd.trim());
                else {
                    store.set(SHARES_KEY, {
                        ts: Date.now(),
                        from: location.href,
                        entries: [{ url: location.href, pwd: pwd.trim(), host: baseDomain(location.hostname), id: shareIdOf(location.href) }],
                    });
                    toast('已记录提取码，打开网盘链接时会自动填充', 'ok');
                }
            }
        });
    }

    async function main() {
        injectStyles();

        // 网盘页：只做提取码填充
        if (detectPanSite()) {
            handlePanPage();
            return;
        }

        if (!isBbs()) return;

        buildPanel();
        registerMenus();

        const path = location.pathname;
        const onSignPage = /^\/sg_sign\.htm/i.test(path);
        const onThread = /^\/thread-/i.test(path);

        if (onSignPage) signPageActions();
        else if (CFG.autoSign) setTimeout(() => doCheckIn({ manual: false }), 1200);
        else setStatus('自动签到已关闭');

        if (onThread) threadActions();
    }

    main();
})();
