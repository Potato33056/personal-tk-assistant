# 运营中心 · 商品静默分页与手动优先

## Goal

把 P5 预检、分页校验、数量和完整快照连起来，用无真实网络的模拟浏览器验证。保留手动入口及待核对回执，禁止把原模式名称当作授权。

## Requirements

- 只对 v3.3.2 证实的卖家页面、读取模式和站点授权校验进行模拟。真实商家网络无触发入口，原服务授权未给定时不启动。
- 复用现有读取、数量汇报和商品终表。缺页、重复、切店和手动加载不能覆盖旧商品及旧回执。
- 明确区分 60 秒页面检查与 20 小时完整同步。无业务写请求进入原站，不更改登录规则和已有手动操作。

## Acceptance Criteria

- [x] 原包对照和离线测试涵盖权限变化、重复页、数量上下界、待核对任务、手动优先。
- [x] 隔离 Chromium 与本机服务按真实 60 秒复验，禁用外联和已有配置。
- [x] 跑关联与全量回归，更新逐项表、工作簿和开发交接。

## Notes

实际等待 60 秒，泰国三页乱序只完成一份，美国让位给手动。76 个商品用例、1,410 个离线用例、预检和普通手动路径通过。实际商家未启用定时读取，授权仍待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
