# 星轨自有 AI 商品检测与运营中心结果归集

## Goal

实现自用 159、166、167，沿用图文模型配置、保留未知任务、隔离店铺及在售回流。

## Requirements

- 自用商品管理复用插件 AI 配置，图文初筛需本人点击。允许仅标题，分别标注已检查范围。原回执、跨页勾选、缺主图和旧待核任务保持。
- 每件保存任务编号和结果，未决不重发。仅回传有效的本人结果。服务分开保存本人模型和原版证据，只归集在售、同站及图文相符记录，重新生成徽标。
- 全程隔离模拟，禁止付费调用、真实商家访问、长测和线上更新。

## Acceptance Criteria

- [x] 验证四类协议、服务拒绝、取消与不可判定结果、账号和店铺变化、15 天时限、归集及跨店提示。
- [x] 验证深浅色和旧入口，更新自用进度，不替换原版对照。

模拟模型和隔离 MV3 验收通过。自用 184/206，原版复核 147/206。见 `notes/operations-ai-check.md` 和 `notes/ui-acceptance-checklist.md#ops-ai-159`。

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
