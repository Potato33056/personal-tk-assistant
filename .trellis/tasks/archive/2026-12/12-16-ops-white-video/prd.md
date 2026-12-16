# 运营中心 202 · 已发视频转广告与白号挂商品

## Goal

核实发布记录、视频权限、广告户与商品的关系，在两个样例均开启时测试完整本机流程。

## Requirements

- 区分发到收件箱、已发布、失败、排期。已发布且已授权的视频可转新建广告。
- 先选有归属的店铺和商品，再选能挂该商品的白号视频。确认前不改，不能接触真实投放。
- 保留原有模拟账号、计划和素材操作。

## Acceptance Criteria

- [x] 从发布记录转入编辑，店户隔离、白号授权、指定商品、同视频互斥及批量上限均验。
- [x] 白号素材与手选视频合计上限验证，刷新和取消不产生副作用。
- [x] 跑离线、发布与广告模拟验收，按覆盖更新总表和验收记录。

## Notes

202 已用本机样例验收，203 只补公开状态。离线 1279、广告 23、发布 9 项通过。总表 127 项完成，79 项未完。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
