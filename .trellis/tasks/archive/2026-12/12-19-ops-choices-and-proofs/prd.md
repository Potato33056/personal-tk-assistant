# 对齐选品取消勾选和侵权商品的证据入口

## Goal

按匿名公开页面复核 163、164、172、176 的已知提示和操作。

## Requirements

- 不得访问原账号、执行查询或下载原站文件。仅在本机模拟榜单测试。
- 保留原有选品分页与导出保护，不推断权限和可用的比对数据。

## Acceptance Criteria

- [x] 在网页和插件共用的模拟榜单显示已选条数，取消勾选保留筛选、分页、排序和收藏，不发请求。
- [x] 侵权商品区分本人判罚、判罚库样本与品牌词来源。无标题不编造商品名，空列表按当前查询提示。
- [x] 复核深浅主题与窄屏、原按钮及历史。原站导出文件和跨页范围保持待核。

## Notes

2026-12-19。截至本批，147/206。商品目录 36 项、选品网页 11 项、插件独立配置、菜单 19 项和网页检查 51 项通过，离线回归 1562 项通过。仅核对原站匿名公开文案，未使用原账号。163、164、172、176 线上数据及原站导出待核。见 notes/ui-acceptance-checklist.md#ops-choice-proofs。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
