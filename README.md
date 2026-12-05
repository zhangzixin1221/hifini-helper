# HiFiNi 音乐磁场助手

[![test](https://github.com/zhangzixin1221/hifini-helper/actions/workflows/test.yml/badge.svg)](https://github.com/zhangzixin1221/hifini-helper/actions/workflows/test.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![version](https://img.shields.io/badge/version-1.2.0-green.svg)](CHANGELOG.md)

一个 Tampermonkey / Violentmonkey 用户脚本，给 [HiFiNi 音乐磁场](https://hifini.com.cn/)（及同源镜像）加上四件省事的小功能：

1. **自动签到** —— 进站自动完成，每个域名每天只跑一次；
2. **快速回复解锁** —— 一键回复「回复可见」的帖子并自动拿到下载链接；
3. **折叠超长歌词** —— 长歌词收成一个小条，**不会把下载链接一起藏起来**；
4. **提取码自动填充** —— 帖内提取码自动拼到链接上，打开网盘页面后自动填入。

> 脚本按 **2026-09** 抓取到的真实站点结构适配（Xiuno BBS + `xn_musicparse` / `sg_sign_vip` 插件），站点结构见下文的「工作原理」。
>
> **主站已变更为 `https://hifini.com.cn/`**（`index.htm` 为入口页）。从 1.2.0 起，`hifini.com.cn` 与 `www.hifini.com.cn` 都被写进 `@match`；旧域名（`hifini.net` 等）继续保留匹配，脚本逻辑不区分域名，原有行为不变。若你在新站发现某个功能不对，多半是该站页面模板与旧站不同 —— 带上控制台里 `[HIFINI助手]` 开头的日志提 issue。

---

## 功能特性

| 功能 | 说明 |
| --- | --- |
| 自动签到 | 静默调用签到接口，成功/已签/未登录都有明确提示；每域名每天一次，可随时手动触发 |
| 快速回复 | 填入回复语并提交，随后重新拉取页面解析下载链接；失败时读出站点弹窗的真实原因 |
| 折叠歌词 | 只折叠「下载区域之前、且不含任何链接」的歌词块；支持单个长段落与「大段多 `<p>`」两种排版 |
| 提取码 | 支持 `<h5>下载链接/提取码</h5>` 正文结构、插件网盘卡片（`data-code`）、纯文本链接、旧版绿条结构 |
| 跨页填充 | 论坛解析到的提取码会记住 7 天，打开对应网盘链接时按域名/分享 ID 匹配并自动填入 |
| 网盘适配 | 百度、夸克、蓝奏（`lanz*` / `lanzn` 全系列域名）、迅雷、阿里、123、115、城通、天翼、移动 |
| 悬浮面板 | 右下角面板：立即签到 / 快速回复 / 刷新下载信息 / 复制链接，附设置项与解析结果 |
| 油猴菜单 | 立即签到、清除今日签到记录、快速回复当前帖、刷新下载信息、手动填入提取码 |

---

## 安装

### 方式一：从 GitHub 安装（推荐）

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（Edge / Chrome / Firefox 均可）；
2. 打开下面的链接，Tampermonkey 会弹出安装页，点「安装」：

   ```
   https://raw.githubusercontent.com/zhangzixin1221/hifini-helper/main/hifini-helper.user.js
   ```

> 该地址同时写进了脚本头部的 `@updateURL` / `@downloadURL`（填对之后 Tampermonkey 能自动检查更新）。
> 注意：Tampermonkey 默认要求从 **raw** 地址安装；GitHub 的网页版文件页需要先点 `Raw`。

### 方式二：手动安装

1. Tampermonkey 面板 → 「添加新脚本」；
2. 清空编辑器，粘贴 `hifini-helper.user.js` 的全部内容；
3. `Ctrl + S` 保存。

装好后打开 `https://hifini.com.cn/index.htm`，右下角出现「HiFiNi 助手」面板即生效（左上角显示版本号）。

---

## 使用说明

### 面板

- **立即签到**：手动签到（自动签到关闭时也能用）。
- **快速回复**：填入回复语并提交；提交后脚本会重新向服务器要一次页面，拿到解锁后的链接。
- **刷新下载信息**：手动回帖或页面状态变化后，重新解析下载链接（等价于脚本内部的重新拉取）。
- **复制链接**：把解析到的「网盘名 + 提取码 + 链接」一次性复制到剪贴板。
- **链接列表**：点击任意条目直接打开（已自动带上 `?pwd=`），打开网盘页面后由脚本自动填码。

### 设置

面板底部「设置」里可以改：

| 设置项 | 默认 | 说明 |
| --- | --- | --- |
| 自动签到 | 开 | 进入站点自动签到，每域名每天一次 |
| 进帖未解锁时自动回复 | 关 | 打开后，遇到锁定帖会直接回复（请自行评估发帖频率） |
| 自动折叠歌词 | 开 | 关闭后不再折叠任何内容 |
| 歌词默认展开 | 关 | 打开则默认展开、点击才折叠 |
| 网盘页自动填提取码 | 开 | 关闭后只做链接拼接，不自动提交 |
| 自动点「免费获取提取码」 | 关 | 旧版页面的 VIP 按钮，新版站点已不需要 |
| 使用随机回复语 | 开 | 关闭后使用下方「回复内容」模板 |
| 回复内容 | `感谢分享，谢谢楼主！` | 支持 `{title}` 占位（替换为帖子标题） |

另有几个只存在于配置里的参数（想调可改脚本 `DEFAULTS`）：`lyricHeight`（折叠高度，默认 160px）、`lyricMinLines`（行数阈值，默认 8）、`replyWaitAttempts` / `replyWaitInterval`（回复后重新拉取页面的次数与间隔）。

---

## 工作原理

### 签到

站点现在（Xiuno BBS + `sg_sign_vip`）的签到面板是：

```html
<span id="sg_sign"><div id="sign"></div><div id="peo"></div>…</span>
<script>
  var s1 = '签到';                 // 按钮文字，服务端直出；已签到时为「已签」
  sg_sign.on('click', function () {
      $.xpost(xn.url('sg_sign'), sg_sign.serialize(), cb);   // 面板内无表单控件 => 空 body
  });
</script>
```

所以脚本复刻的是同一个请求：`GET sg_sign.htm` 读 `var uid`（`0` 即未登录）与 `var s1`（含「已签」即今天签过）→ `POST sg_sign.htm`（**空 body**，带 `X-Requested-With`）→ 按 `code == 0` 判定 → 再拉一次页面看 `s1` 二次确认。这样不会触发站点点击后「1 秒跳转到签到页」的行为。

### 快速回复

站点回复同样是 AJAX（`#quick_reply_form` 的 `submit` → `$.xpost` → 把返回楼层插进列表），**不刷新页面**；而「回复可见」的内容是服务端渲染的，解锁脚本只在页面加载时执行一次。因此脚本在提交成功后会重新 `fetch` 本页 HTML，在解析出的文档上做提取 —— 既不打断用户，也能立刻拿到链接。

### 提取码

下载区有两种形态，脚本都支持：

```html
<!-- A. 正文直出 -->
<h5>下载链接：</h5><p><a href="https://pan.baidu.com/s/xxx">…</a></p>
<h5>提取码：</h5><p>abcd</p>

<!-- B. 插件渲染的网盘卡片 -->
<div class="mp-pan-card">
  <a class="mp-pan-name" href="https://pan.baidu.com/s/xxx?pwd=abcd">百度网盘 · FLAC</a>
  <button class="js-mp-copy-code" data-code="abcd">提取密码</button>
</div>
```

提取码的归属按「同一块内 → 前后就近 → 只有一个则全帖通用 → 数量相等则按顺序配对」四级规则确定，再拼成 `?pwd=`。未解锁时服务端只给出 `.alert.alert-warning`（`隐藏内容，请回复后再查看。`），此时不会解析到任何链接 —— 脚本**不绕过**这一限制，只有服务端放行（已回复 / 已登录 / VIP）后才拿得到。

### 折叠歌词

先划出下载区起点，再只折叠它之前的块：

- 候选块内出现任何 `<a>`、网盘卡片、播放器或「下载链接 / 提取码 / 网盘」等字样 → 跳过；
- 找不到安全目标 → **不折叠**（宁可少折，也不藏链接）；
- 大段多 `<p>` 歌词：只搬运「相邻、在下载区之前、自身不含链接」的纯段落。

---

## 支持的站点

| 类型 | 站点 |
| --- | --- |
| 论坛 | **`hifini.com.cn`（主站）**、`hifini.net`、`hifini.com`、`hifihi.com`、`hifiki.com`、`hifiti.com`、`hifiti.cc`、`hifini.xyz`、`hifiii.com` |
| 网盘 | `pan.baidu.com`、`pan.quark.cn`、蓝奏（`lanz*.com/net`、`lanzn.com`）、`pan.xunlei.com`、`aliyundrive.com` / `alipan.com`、`123pan.com`、`115.com`、`ctfile.com`、`cloud.189.cn`、`cloud.139.com` |

网盘侧的填充方式：百度优先用 URL 的 `?pwd=` 直接带出（必要时填 `#accessCode`）；夸克等待 `#ice-container` 渲染后填「请输入提取码」再点确定；蓝奏填 `#pwd` 并点 `.passwddiv-btn` / `.btnpwd` / `#sub`；其余走通用输入框识别，找不到提交按钮时补发回车事件（适配 React 类页面）。

---

## 常见问题

**签到提示「未登录，请先登录后再签到」**
脚本靠浏览器 Cookie 识别身份，请先在该站点正常登录再刷新页面。

**签到提示「未识别签到入口（页面结构可能已变化）」**
站点又改版了。请带上控制台里 `[HIFINI助手]` 开头的日志提 issue（脚本会打印签到页探测结果）。

**快速回复提示「未找到回复框，请确认已登录」**
未登录时站点不渲染回复表单。登录后再试。

**回复后仍提示未解锁**
说明服务端没有放行。常见原因：回复内容被拦截（过短、频率限制、需要验证码）。脚本会尝试读取站点 `$.alert` 弹窗把原因显示出来，也可以点「刷新下载信息」或手动刷新页面再看。

**歌词没有折叠**
这是有意为之的保守策略：块内含链接 / 下载信息，或歌词位于下载区之后，都不会折叠 —— 优先保证下载链接可见。可检查「设置」里「自动折叠歌词」是否被关闭。

**提取码没有自动填充**
需要先在帖子页成功解析到提取码（跨页记忆保留 7 天），且当前网盘域名与记录匹配。也可以用油猴菜单「手动填入提取码…」临时补一个。

**会重复回复吗**
脚本只在帖子仍处于锁定状态时才回复；已解锁的帖子不会重复提交。但站点本身不校验重复内容，因此不建议长时间开启「自动回复」批量刷帖。

---

## 开发与测试

用户脚本本体是单文件、无需构建，仓库里的测试用 [jsdom](https://github.com/jsdom/jsdom) 在无头 DOM 中加载脚本，伪造 `GM_*` 与 `fetch`，按**抓取到的真实页面结构**做黑盒断言（注入的面板、状态文案、解析结果、发出的请求）。

```bash
npm install     # 安装 jsdom
npm test        # 跑两套测试
node --check hifini-helper.user.js   # 语法检查
```

测试套件：

| 文件 | 内容 | 用例数 |
| --- | --- | --- |
| `test/user-script.test.js` | 真实结构：签到（空 body 回归）、快速回复 + 重新拉取、歌词折叠不得隐藏链接、提取码解析、网盘页填充 | 43 |
| `test/legacy-structure.test.js` | 兼容性：旧版 `.alert` 结构、纯文本网盘链接、多提取码配对、无提取码时不误填 | 25 |

```
hifini-helper/
├── hifini-helper.user.js          # 用户脚本本体（安装的就是这个文件）
├── test/
│   ├── harness.js                 # jsdom 脚手架：加载脚本、伪造 GM_*/fetch、汇总断言
│   ├── user-script.test.js        # 主流程测试
│   └── legacy-structure.test.js   # 旧结构兼容测试
├── .github/workflows/test.yml     # CI：Node 18/20/22 上跑语法检查与测试
├── package.json
├── CHANGELOG.md
├── LICENSE
└── README.md
```

修改脚本后请同步更新：`hifini-helper.user.js` 的 `@version`、`package.json` 的 `version`、`CHANGELOG.md` 的条目。

---

## 维护与发布

仓库信息（已填好，如需改动请同步以下位置）：

| 项 | 当前值 | 出现位置 |
| --- | --- | --- |
| 用户名 | `zhangzixin1221` | 脚本头部 `@namespace` `@author` `@homepageURL` `@supportURL` `@updateURL` `@downloadURL`、README 徽章与安装链接、LICENSE |
| 仓库名 | `hifini-helper` | 同上所有 URL |
| 默认分支 | `main` | 脚本 `@updateURL` / `@downloadURL`、README 安装链接 |

改版本号时要同步三处：`hifini-helper.user.js` 的 `@version`、`package.json` 的 `version`、`CHANGELOG.md` 新增一条。

推送新版本：

```bash
git add .
git commit -m "fix: 修好 xxx"
git push
```

推送后 `Actions` 会自动跑测试；Tampermonkey 会依据 `@updateURL` 自动检查更新（也可手动「检查用户脚本更新」）。

用命令行一次替换所有 URL 前缀（改用户名或仓库名时用）：

```bash
grep -rl 'zhangzixin1221/hifini-helper' . --exclude-dir=node_modules \
  | xargs sed -i 's#zhangzixin1221/hifini-helper#新用户名/新仓库名#g'
```

---

## 已知限制

- 完全依赖站点 HTML 结构：站点改版后需要更新选择器。仓库里的测试是按真实结构写的，改版后测试会失败，便于第一时间定位。
- 「自动回复」是代替用户发帖，请遵守站点规则并自行控制频率，避免触发风控。
- 不绕过任何权限：只有服务端放行后才会解析到下载链接。
- 依赖 `GM_*` API；在无用户脚本管理器的环境（直接注入）下会退化为 `localStorage` 存储，菜单与通知等能力不可用。

## 免责声明

本项目仅供学习与个人便利使用，与 HiFiNi 及其关联站点无任何关系。 使用本脚本所产生的任何后果（包括但不限于账号受限、积分异常、误发内容）由使用者自行承担。请尊重站点规则与内容作者的劳动成果，不要用于批量抓取、倒卖资源等用途。

## 许可

[MIT](LICENSE)
