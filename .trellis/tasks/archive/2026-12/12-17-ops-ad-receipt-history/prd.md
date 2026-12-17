# 运营中心 · 广告调整回执与规则记录

## Goal

分清已核的调整前后值、自动规则记录保留与单户断开，保住模拟待核对请求。

## Requirements

- 对照官网第 4、6 节与规则更新说明，调整按账号和计划核对原值、目标及结果，历史可回看。
- 规则记录与手动调整、操作回执分开。仅限本机样例，未连接第三方，不执行真实自动规则。

## Acceptance Criteria

- [x] 本机验证成功、跳过、计划变更、重复编号和丢失回执，历史不跟随新值变化。
- [x] 检查 30 天边界和单户断开，不误清待核对记录，不泄漏其他广告账号。
- [x] 核对网页深浅、窄屏、原有批量操作，更新文档、专项及 Git。

## Notes

离线 1,391 项，广告 61 项及 1 项追加服务时钟检查，登录与双窗浏览器 31 项通过。单户撤权、旧编号、30 天边界、失联回查与分页验证。未接真实授权、自动执行或外部广告。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
