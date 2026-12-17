# NOVA Desk

**浏览器里的桌面级工作台 · 纯静态 · 可直接运行在 GitHub Pages**

[![在线体验](https://img.shields.io/badge/GitHub%20Pages-立即打开-62e6c5?style=for-the-badge&logo=github)](https://daomengkillerg.github.io/dsh-launcher/)

打开页面后，你会得到一套完整的桌面环境：可拖拽 / 缩放 / 分屏的窗口、开始菜单、Dock、控制中心、全局搜索、文件管理器、代码编辑器、终端、内置浏览器，以及可以直接挂载 GitHub 仓库的虚拟文件系统。

![NOVA Desk 桌面](screenshots/desktop.png)

## 亮点

| 模块 | 能力 |
| --- | --- |
| **桌面环境** | 窗口拖拽、八向缩放、边缘分屏、双击最大化、最小化到 Dock、窗口层级与布局持久化；开始菜单、最近文件、全局搜索（`Ctrl + Space`）、控制中心与月历 |
| **个性化** | 深色 / 浅色双主题、5 张手工矢量壁纸、5 种强调色、自定义显示名、性能模式与减少动效 |
| **文件管理** | 本地虚拟文件系统 + GitHub 挂载点统一浏览；列表 / 网格视图、筛选、新建文件、上传、下载、删除、右键菜单、面包屑与前进后退 |
| **GitHub 挂载** | 输入 `owner/repo` 或 GitHub 链接即可挂载；公开仓库免登录只读，连接 Token 后支持私有仓库；切换分支、刷新、新建 / 编辑 / 删除文件、暂存改动、提交到当前或新分支 |
| **代码编辑器** | CodeMirror 6 驱动：多文件标签、语法高亮、自动换行、查找替换、Markdown / HTML 实时预览、`Ctrl + S` 保存、下载、Git 提交对话框 |
| **终端** | xterm.js 驱动，直接操作同一套本地与 GitHub 文件系统；支持 `ls`、`cd`、`cat`、`echo > file`、`cp`、`mv`、`rm`、`mount`、`code`，以及 `git status / diff / add / commit / push / log / branch / switch / pull / discard` |
| **内置浏览器** | 多标签、地址栏、前进后退、历史记录；直连 iframe + 阅读模式 + 新标签打开三种路径；可配置搜索引擎与自定义 CORS 代理 |
| **DSH 启动台** | 在页面内触发本仓库的 GitHub Actions 工作流，在临时 runner 上启动 DeepSeek Harness Web；保留旧版独立入口 `legacy.html` |
| **效率工具** | 计算器（鼠标 / 键盘输入与历史记录）、图片查看器（缩放 / 旋转 / 下载） |
| **PWA** | 可安装到桌面；Service Worker 预缓存应用外壳并按需缓存同源资源，离线也能打开桌面 |

![代码编辑器与 GitHub 仓库挂载](screenshots/workspace.png)

![内置浏览器直接显示真实网站](screenshots/browser-web.png)

<img src="screenshots/mobile.png" width="300" alt="NOVA Desk 移动端布局">

## 立即使用

1. 打开 **<https://daomengkillerg.github.io/dsh-launcher/>**。
2. 在欢迎页点击 **挂载 GitHub 仓库**，输入 `daomengkillerg/dsh-launcher`（或任意公开仓库）即可开始浏览。无需登录。
3. 双击文件进入代码编辑器；保存 GitHub 文件时改动会先进入 **暂存区**，点击 **提交** 填写提交说明后才会写入 GitHub。
4. 点击桌面或 Dock 上的 **NOVA 浏览器**，使用起始页的快捷链接或直接输入网址。
5. 按 `Ctrl + Space` 打开全局搜索，可以搜索应用、文件、GitHub 仓库文件，也可以执行“切换主题 / 挂载仓库 / 锁定桌面”等操作。

### 连接 GitHub 账户

点击顶栏的 **连接 GitHub**，粘贴 Personal Access Token。推荐使用 [Fine-grained Personal Access Token](https://github.com/settings/personal-access-tokens/new)：

| 用途 | 权限 |
| --- | --- |
| 只读浏览公开仓库 | 不需要 Token |
| 读写私有仓库 / 提交代码 | Repository permissions → **Contents: Read and write**；**Metadata: Read-only**（自动附带） |
| 在 DSH 启动台触发 Actions | 额外授予 **Actions: Read and write** |
| 经典 Token | `repo`、`workflow` |

> **Token 安全策略**：令牌只写入当前标签页的 `sessionStorage`。它不会出现在页面源码、构建产物、LocalStorage、日志或仓库中；关闭标签页即清除。若需要重新打开后继续登录，请重新连接。**不要把 Token 直接写进任何会提交的文件。** 公开仓库的 GitHub Pages 对所有人可见，切勿在其中硬编码任何密钥。

## 内置浏览器说明

GitHub Pages 只能托管静态文件，没有自己的后端服务器，因此浏览器能力被设计成三层：

1. **直连模式**：把目标 URL 交给沙箱 iframe 直接加载。速度最快且保留交互，适合允许嵌入的网站（起始页中的 Example、百度、菜鸟教程、httpbin 等均可在现代桌面浏览器中直接显示）。
2. **阅读模式**：目标站点返回 `X-Frame-Options` 或 CSP `frame-ancestors` 禁止嵌入时，切换为阅读模式。NOVA 会并发尝试多个公共 CORS 代理，抓取 HTML 后用 DOMPurify 清除脚本、表单、样式与站点导航，保留正文与图片，并在去脚本的沙箱 iframe 中显示。正文中的链接和搜索会被接管，继续走阅读模式。
3. **新标签打开**：登录、支付、视频、复杂 Web 应用等场景，点击地址栏右侧的外部打开按钮交给系统浏览器。

公共 CORS 代理的可用性不由 NOVA 控制；如果它们超时或被网络环境拦截，界面会给出明确错误，并提供 **改用直连 / 重试 / 系统浏览器打开 / 配置代理** 四个出口。你可以部署自己的代理：

```js
// Cloudflare Worker 示例：部署后把地址填入「浏览器设置 → 自定义 CORS 代理模板」
// 模板示例：https://your-worker.example/?url={url}
export default {
  async fetch(request) {
    const requestUrl = new URL(request.url);
    const target = requestUrl.searchParams.get('url');
    if (!target || !/^https?:\/\//i.test(target)) {
      return new Response('Bad target URL', { status: 400 });
    }
    const response = await fetch(target, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; NOVAReader/1.0)' },
      redirect: 'follow',
    });
    const headers = new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin', '*');
    headers.delete('content-security-policy');
    headers.delete('content-security-policy-report-only');
    headers.delete('x-frame-options');
    headers.delete('set-cookie');
    return new Response(response.body, { status: response.status, headers });
  },
};
```

> 如果部署为公开 Worker，建议加上来源白名单和速率限制，避免被他人当作开放代理滥用。

## 键盘快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl + Space` | 全局搜索（应用 / 文件 / 操作） |
| `Ctrl + Alt + T` | 在任意位置打开终端 |
| `Alt + Tab` | 在可见窗口间切换 |
| `Ctrl + S` | 编辑器保存当前文件 |
| `Esc` | 关闭弹窗、开始菜单、控制中心或搜索 |
| 双击标题栏 | 最大化 / 还原窗口 |
| 拖动标题栏到屏幕顶部 / 左右边缘 | 最大化 / 左右分屏 |
| 双击桌面空白处 | 打开文件管理器 |

终端内还支持 `Tab` 路径补全、`↑ / ↓` 历史、`Ctrl + C` 中断输入、`Ctrl + L` 清屏。

## 本地开发

需要 Node.js 20+（已在 Node 24 上验证）。

```powershell
# 在仓库根目录执行
cd desktop
npm install
npm run dev
# 打开 http://127.0.0.1:5173/
```

开发模式的资源根路径是 `/`；生产构建默认使用 `/dsh-launcher/` 作为 GitHub Pages 子路径，可用环境变量 `VITE_BASE` 覆盖：

```powershell
npm run build
# 等价于 tsc --noEmit && vite build
# 产物写入 ../docs/（已随仓库提交，供 GitHub Pages 直接托管）
```

### 测试

```powershell
npm test                    # Vitest：路径、仓库解析、计算器、diff、阅读模式清洗、虚拟文件系统
npm run preview -- --port 4173
# 新终端，在 desktop 目录：
node e2e/smoke.mjs          # Playwright 冒烟测试，使用本机 Edge，截图写入 e2e/screenshots/
```

已覆盖的真实浏览器流程（2026-12-17 本机验证，Chromium/Edge，1440×900）：

- 桌面启动、开始菜单搜索、终端命令、文件管理器与本地保存
- 从公网 GitHub API 挂载真实仓库、读取文件、保存并暂存改动
- 连接 Token、挂载私有仓库、通过界面提交到新分支并验证远端文件
- 在终端用 `git commit` + `git push` 推送提交到 GitHub
- 内置浏览器直连加载外部网站、内置交互页、阅读模式代理失败时的降级界面
- 窗口拖拽、边缘分屏、主题切换、全局搜索、计算器键盘输入
- PWA Service Worker 注册与离线刷新
- 移动端 390×844 布局（无横向溢出）

## 部署到 GitHub Pages

当前站点使用 `main` 分支的 `/docs` 目录作为 Pages 发布源。`docs/` 是 `desktop/` 的构建产物，**不要直接手改**；修改源码后重新构建、提交并推送即可触发 Pages 自动更新。

```powershell
cd desktop
npm run build
cd ..
git add docs desktop README.md .github/workflows/start-dsh.yml
git commit -m "feat: NOVA Desk browser desktop"
git push origin main
```

如果换到新仓库，请把 `desktop/vite.config.ts` 中的生产基础路径 `/dsh-launcher/` 改为你的仓库名（或设置 `VITE_BASE`），并在仓库 **Settings → Pages** 中选择 **Deploy from a branch → main → /docs**。

## 旧版 DSH 启动能力

旧版独立启动页保存在 [`legacy.html`](https://daomengkillerg.github.io/dsh-launcher/legacy.html)，同时被集成进新桌面的 **DSH 启动台** 应用。

- 新应用通过 `workflow_dispatch` 触发 `.github/workflows/start-dsh.yml`，输入 `dsh_port`（默认 `4623`）后可查看运行状态并跳转到 Actions 运行页获取隧道地址。
- 工作流同时保留 `repository_dispatch`（`start-dsh`）触发器，以兼容旧启动页。
- 运行环境是 GitHub 托管的临时 `ubuntu-latest` runner，最长约 6 小时，受你的 Actions 额度与策略限制；隧道地址由 cpolar 第三方服务分配，可用性不由本仓库保证。不要在公共 runner 上处理敏感数据。

## 目录结构

```text
dsh-launcher/
├─ index.html                       # 旧的入口占位，仅重定向到 ./docs/
├─ README.md
├─ docs/                            # GitHub Pages 发布目录（Vite 构建产物，勿手改）
│  └─ legacy.html                   # 经典 DSH 启动页（构建自 desktop/public/legacy.html）
├─ screenshots/                     # README 展示截图（desktop / workspace / browser / mobile）
├─ .github/workflows/start-dsh.yml  # DSH 启动工作流
└─ desktop/                         # NOVA Desk 源码
   ├─ src/
   │  ├─ App.tsx                    # 桌面外壳与全局快捷键
   │  ├─ apps/                      # Welcome / Files / Editor / Terminal / Browser / Settings / DSH / Calculator / Image
   │  ├─ components/                # 窗口管理器、Dock、顶栏、开始菜单、控制中心、全局搜索、弹窗…
   │  ├─ lib/                       # 路径、GitHub API、阅读模式、Diff、计算器等纯逻辑
   │  ├─ store/                     # Zustand 状态：窗口/设置、本地 FS、GitHub 挂载、编辑器标签
   │  └─ styles/                    # 设计令牌与各应用样式
   ├─ public/                       # 图标、manifest、Service Worker、经典启动页
   ├─ tests/                        # Vitest 单元测试
   ├─ e2e/                          # Playwright 冒烟与截图脚本
   └─ vite.config.ts                # 构建到 ../docs
```

## 设计取舍与已知边界

- **为何不是完整 Linux 虚拟机？** NOVA Desk 选择原生 Web 技术实现桌面体验：启动快、包体小、交互延迟低，在手机与低配设备上也能使用。它提供的是“桌面级工作台”，不是 x86 模拟器。真正的 Linux 桌面可继续用 DSH 启动台在 Actions runner 上运行。
- **静态托管的边界**：GitHub Pages 无法代理任意网页，所以直连模式受目标站点的 iframe 策略约束；阅读模式依赖公共或自建 CORS 代理。任何页面都会在界面上明确说明当前模式，不会假装加载成功。
- **GitHub 写入**：提交基于 Git Data API 直接更新分支。若分支开启保护、Token 权限不足或远端刚有新提交，提交会被拒绝并显示 GitHub 返回的错误；此时请切换分支或刷新后重试。
- **本地数据**：设置、窗口布局、本地虚拟文件、挂载缓存、暂存改动、编辑器标签保存在当前浏览器的 LocalStorage。大型仓库的缓存会占用较多配额；可在「系统设置 → 工作区与存储」清理。清理本地数据不会删除 GitHub 上的内容。
- **单页应用限制**：没有后端，所以不提供账号系统、云同步或多人协作；这些能力可沿现有 Store 接口扩展。

## License

本仓库未声明额外开源许可证时，保留所有权利。第三方依赖遵循各自许可证（React、Vite、CodeMirror、xterm.js、lucide、marked、DOMPurify、Zustand 等）。
