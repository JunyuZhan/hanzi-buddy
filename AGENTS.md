# 项目约定

- 密钥只能在 APP 设置页填写并存设备本机。禁止把真实 key 写进源码、配置或提交到 Git。
- 字库 `public-app/data/hanzi.json` 由 `npm install` 的 postinstall 自动生成，不提交、不手动维护。Vite 的 publicDir 指向 `public-app`（早期的 `public/` 目录是遗留物，勿用，已被 gitignore 排除）。字库合并成单文件是为了避开网络盘逐个写 9500 个小文件极慢的问题。
- 工作区是 AFP 网络挂载。若 npm 升降级时报 `EINVAL rename ... node_modules/.bin/...`，先 `rm -rf node_modules/.bin` 再重装。
- 安卓工程由 CI 执行 `npx cap add android` 生成，`scripts/inject-permissions.mjs` 注入录音权限。`android/` 不提交仓库。
- 改动后必须跑 `npm test` 与 `npm run build`，两者都通过才算完成。
