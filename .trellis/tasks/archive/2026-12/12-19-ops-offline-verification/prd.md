# 无极光登录和长测时复核运营中心未结项

## Goal

按原包和匿名页面核查当前可复现差异，未取得的证据留待核。

## Requirements

- 不登录极光，不启动长测，不接触真店、已有测试窗口、比特 R5 或广州服务。
- 只处理已核实行为和星轨已有功能中的数据保留、显示及一致性问题。未确认的云端规则、账号授权和文件格式继续单列。

## Acceptance Criteria

- [x] 旧库明细、店铺指标、二审与资金只向对应渠道返回允许的数据，保留旧历史和合法时间。
- [x] 核对资金、处罚和已搁置列表的公开提示。确认模拟发布的时长、授权变化与收据。
- [x] 整理 59 项可复核范围和仍缺的证据，运行离线和隔离浏览器回归，同步总表和验收记录。

## Notes

2026-12-19 逐项核对未结 59 项，本轮 12 项推进，40 项等待外部证据，7 项留待实体机联测。离线 1570 项通过，另核网页 51 项、菜单 19 项、模拟发布 15 项和五档插件布局。详见 notes/operations-same-account-handoff.md#ops-offline-verification。没有登录原站、调用真实平台或变更 R5。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
