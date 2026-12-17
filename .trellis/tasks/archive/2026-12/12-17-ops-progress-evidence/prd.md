# 运营中心 · 64 项未结原因和版本对照

## Goal

按当前 206 项未结编号整理本机能复查的范围及尚缺证据。独立页面支持按类型筛查，保留版本历史与全部原状态。

## Requirements

- 逐项说明可以用本机复验的部分和仍缺的证据。按主要待核内容分组，每个未结编号只归一次。
- 独立筛选、关键词查找、历史区间、原表范围和深浅色。不能把当前分类追写到历史版本。
- 增加 R17 对比，按提交生成。保留 95 和 206 两套序号及原有验收范围。

## Acceptance Criteria

- [x] 从最新源码生成报告，核对 64 项、重复编号、错归已完成项与漏项。
- [x] 离线浏览器复核筛选、键盘、原历史区间与 320 至 1440 像素深浅色。
- [x] 专项表、交接、验证记录与本地 Git 同步。

## Notes

本机复查与未结原因一一对应 64 项。七类、14 个区间及 1,420 项离线检查通过。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
