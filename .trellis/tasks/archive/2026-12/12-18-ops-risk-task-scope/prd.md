# 阻止跨站检测任务和无效主图引起的在售商品误报

## Goal

核对 159、164、166～168 的检测任务身份和主图依据，修正与当前商品不符的结果进入本店及联防提示。

## Requirements

- 显式任务归属与当前登录账号、店铺、站点、商品号或图文冲突时，不能据此归集和传播检测结果。
- 保留可确认的历史格式、独立工单、个人词和有效主图。只读本地模拟，不发识别请求。
- 关联第 173 项。星轨判罚库里明确标作全局的两种写法，商品标志与证据范围一致。保留已忽略项，以及覆盖存在冲突时的「范围待核」。

## Acceptance Criteria

- [x] 核对原包图片标识、检测缓存与当前旧任务回查逻辑，先用模拟数据复现。
- [x] 验证跨账号、跨站、异店、商品、图片、标题、回执和旧格式，保留独立判罚与词库命中。
- [x] 验收大盘、商品页和插件徽标的一致性，核对构建、全量测试及进度与交接。

## Notes

复现无效图片、异站任务和全局品牌词差异。已通过 128 项专项、18 项网站菜单、插件双主题、隔离构建与 1521 项离线测试。206 项记录与清单逐条一致。仅用模拟数据，未触发真实检测。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
