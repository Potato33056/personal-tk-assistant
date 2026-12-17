# 运营中心 · R18 本机模拟更新包

## Goal

独立的 R18 本机模拟包，包括搁置、商品读取、评价、资金页、只读助手与 206 项核验依据。

## Requirements

- 独立版本 0.2.118.18，从 Git 提交构建，保留用户旧副本。仅模拟账户、本机回环和新目录。
- 核对逐项依据、旧版本升级、插件 ID 和旧任务。真实时钟在配套副本隔离运行，另记长时验收。

## Acceptance Criteria

- [x] 核对版本、整包、更新和 SHA-256，不覆盖原目录。
- [x] 复查扩展、网页、进度页、只读助手、配套服务和模拟升级。
- [x] 更新开发文档与本地 Git。

## Notes

基于 d03a1ca，见 [R18 本机复现说明](bundle/README.md)。15 个网页入口、12 个旧版升级、4 组插件界面、43 项并发与历史、50 项配套验证、双站标记和实际 60 秒商品延迟通过。自然计时按独立报告验收。模拟排期失联风险转 12-17-ops-post-time-review。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
