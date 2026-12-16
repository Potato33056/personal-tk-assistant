# 运营中心 68、77、89、104、123、124 · 店铺行与汇总分开核对

## Goal

按 v3.3.2 计数口径和官网网页展示范围补已知字段。优先校正店铺行，汇总缺少本人依据时留空。

## Requirements

- 健康店铺行有商责率时优先，空值才读取独立普通率，保留零值。
- 插件、网页店铺行、网页顶卡和大盘各自按核实口径展示。不给缺失的私人汇总补推算。
- 不扩充上传的评价明细、买家身份和原始数据。使用隔离模拟店，保留 R11、比特、广州和两处 dist。

## Acceptance Criteria

- [x] 核对官网公开字段、格式、空值与 v3.3.2 同步记录数。
- [x] 模拟验证不同统计位置、分项过期或失败、空值、跨站点与新旧快照。
- [x] 回归相关测试，更新专项表、说明和交接。

## Notes

网页 124 的三组明细、图片和分页通过。已验店铺行和顶部使用不同来源，完整读取消除原始总数混淆。本人普通率、待办时间边界和原站明细留存待核，见 notes/ui-acceptance-checklist.md#ops-rating-rows。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
