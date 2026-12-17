# R25 本机更新与手动同步配对验收

## Goal

整合第八十三至八十六批，复验旧版升级、模拟店样表、会话及手动同步。

## Requirements

- 新建 R25 本机回环端口，使用独立模拟配置，保留 R24 以及原有 R5。
- 用当前已提交的服务和插件构建测试包，明确升级范围和实测版本。
- 比较 R24、R8 与 206 项的现状。原版未核行为和实体机保留待核。

## Acceptance Criteria

- [x] 核对解压件、配套服务、插件、原版格式待核的三份星轨模拟样表及校验值。
- [x] 复测窄屏和桌面、旧版迁移与回退、同机多配置以及会话失效。
- [x] 追加运行说明、专项执行进度和本地 Git。

## Notes

R25 以 3daab7c 为基线。12 组解压、51 项服务、10 组浏览器配对、19 版本升级、11 组重新登录均通过。交付与复验路径见 notes/operations-same-account-handoff.md#ops-r25-local。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
