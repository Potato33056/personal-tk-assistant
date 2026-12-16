# 运营中心 187～189 · 模拟建计划和视频素材

## Goal

按网站更新与公开界面核对店户、商品、视频权限和素材效果。在本机广告样例里验单建、批建、修改与查回。

## Requirements

- 先看官网可核对的控制与范围，只保留已证行为。未证的实际授权、投放与回执分开记录。
- 店铺决定广告户，商品和素材不能跨范围，统计缺失留空。
- 保留已有计划调整、原任务、明暗与密度，不增加正式入口或外部操作。

## Acceptance Criteria

- [x] 验证单建、批建、改商品和结束时间，部分成功与旧版本不能覆盖新计划。
- [x] 验证授权、过期、搜索与链接、素材指标和移除加回，未知回执不得重交。
- [x] 隔离页面与离线测试，按实际覆盖更新 206 项、专项进度及开发笔记。

## Notes

187～189 本机样例已验。1274 项离线、20 项隔离服务与 Chrome 验收通过。206 条逐行一致，126 项完成，80 项未完。真实平台授权及回执未接。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
