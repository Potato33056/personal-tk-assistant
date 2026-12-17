# 运营中心 · R19 本机模拟更新包

## Goal

提供含排期核对和同账号模拟店指引的测试包。复验解压件、旧版升级与隔离的网页及插件，不改原有环境。

## Requirements

- 固定本地提交构建，在新的 18442 端口运行三种模拟入口，保留 R18、比特 R5 与广州。
- 打包排期失联核对、店铺演示与进度对照，更新说明和旧版检查覆盖 R6 至 R18。
- 不访问真实平台，不启用联测环境，不改变旧任务状态。

## Acceptance Criteria

- [x] 核对版本、整包、更新和 SHA-256，不覆盖原目录。
- [x] 复查扩展、网页、进度页、只读助手、配套服务和模拟升级。
- [x] 更新开发文档与本地 Git。

## Notes

本次 R19 以 782614e 构建。两种登录模式及排期失联查回通过。未预授访问权限时的账号变化单列 12-17-ops-first-addon-run，旧版和当前压缩包均保留。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
