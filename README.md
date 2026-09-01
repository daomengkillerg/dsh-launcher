# DSH Launcher

通过 GitHub Pages 远程启动 DeepSeek Harness Web 管理界面。

## 功能

1. 访问 GitHub Pages 页面
2. 输入 GitHub Token 登录
3. 点击"启动 DSH"按钮
4. 触发 GitHub Actions workflow 在 runner 上启动 DSH Web + cpolar 隧道
5. 页面自动显示访问地址

## 部署

1. 创建 GitHub 仓库，推送此项目
2. 在仓库 Settings → Pages 中启用 GitHub Pages（Source: GitHub Actions，或部署到 gh-pages 分支）
3. 确保仓库有 self-hosted runner 注册
4. 访问 Pages 页面即可使用

## 技术栈

- 纯前端（HTML + CSS + JS），无后端依赖
- GitHub REST API 触发 Actions
- 通过 `status.json` 文件在 workflow 和页面间传递状态