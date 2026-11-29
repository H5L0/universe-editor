# apps/editor/e2e/cases-pitfalls.md

本目录高频踩坑（从 `CLAUDE.md` 拆出，案例细节按需查）。排查「CI 偶发挂、本地稳过」的 flaky 有专门 skill **`fix-ci-e2e-flake`**——它的案例库是 flaky 知识的单一事实源。

- **E2E 默认静默不抢焦点**：`isE2E` 时主进程窗口 `showInactive()`、其余 `focus()` 降级（`UNIVERSE_E2E_SHOW=1` 恢复完整 show/focus）。
- **驱动焦点前先等启动焦点落定**：启动焦点恢复晚于 `waitForRestored()`，要补 `await workbench.waitForBootstrapFocusSettled()`，否则中途抢焦点、用例偶发失败且像回归（先例 `output/outputFind.spec.ts`）；断言“焦点到位”用 `focusedView`，别只看 `editorFocus`。
- **core suite 是用例级并行（`fullyParallel`）**：同一 spec 文件里的用例可能被拆到不同 worker 同时跑，**文件内用例不得共享可变资源**（module 级固定端口/路径/beforeAll 服务）——确需共享的文件加 `test.describe.configure({ mode: 'default' })` 退回文件内串行（先例 `workbench/update.spec.ts`）。扩展 suite 仍是文件级调度（每用例冷启一个 Electron）；机制见 `playwrightConfig.ts` 的 `fullyParallel` 注释。
- **产物 build 已自动兜底**：`pnpm e2e` / `pnpm --filter <ext> e2e` 前置 `scripts/e2e/ensure-e2e-build.mjs`。裸 `playwright test` 不跑守卫与 globalSetup（WSL 下弹窗）——一律走 `pnpm e2e`。
- **异步 ACP 会话**：`sendAcpPrompt` 的 await 只表示**派发**完成、不等渲染——依赖 timeline 高度/滚动的断言前先 `expect.poll` 等落地（skill `fix-ci-e2e-flake` 案例 15/34/41/100）。
- **可见性别用 `toBeVisible()`**：Allotment.Pane 用 CSS visibility 隐藏后代，DOM 可见性会误判。走 ContextKey + `expect.poll`。
- **长任务命令 fire-and-forget**：`showCommands` 之类内部 await 用户输入的命令必须 `void window.__E2E__!.runCommand(id)`，否则死锁。
- **终端 spec 别拿回显当 shell 输出**：`terminalInput` 的行由内核 tty 立即回显，缓冲区含某段文本 ≠ shell 执行过；定位锚行首（案例 87）。
- **比对临时目录路径走 platform helper**：`relativePathUnder` / `arePathsEqual`，别手搓 `replace(/\\/g,'/')`+`toLowerCase()`（eslint 拦）。
- **`page.viewportSize()` 在 Electron 下是 null**——位置/视口断言用 `page.evaluate(() => window.innerHeight)`。
- **冷启动后立即 toggle 配置**会撞 `UserSettingsSync.initialize` 的 hydration 竞态（配置事件订阅注册在 initialize 末尾，早于该点的写盘丢失且无补救）→ 先等探针 `whenUserSettingsInitialized`（`src/renderer/e2e/probe.ts:618`）。
- **script 里设 env 要跨平台**：用 `cross-env`——裸 `FOO=1 cmd` 在 Windows 非 bash 下不生效。
- **禁止**在 spec 里 mock main/renderer 服务；**禁止**断言 Monaco 内部 DOM（拿状态走 `getActiveEditorUri()` 等探针）。
