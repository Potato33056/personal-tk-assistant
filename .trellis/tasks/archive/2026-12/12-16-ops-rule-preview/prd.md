# 运营中心 190～192 · 广告自动规则和试运行

## Goal

按公开表单核条件、分组、模板及规则记录，只在登录后的回环模拟服务试跑，不接真实投放。

## Requirements

- 保本 ROI 与频率、模板默认值和生成逻辑以公开页面为准，区分早期按数值生成和后续新手模板。
- 活动旧户、店铺与计划范围、缺失指标和未核冲突要能区分。试运行只产生独立日志，禁止真实执行。
- 保留现有广告、发布、商务中心与普通模式，支持明暗和密度。

## Acceptance Criteria

- [x] 核对计划和视频模板、生成器、条件校验、频率和范围。
- [x] 验证日志、重复请求、冲突、权限和零计划改动，真实自动执行待证。
- [x] 运行离线与隔离浏览器验收，更新原表、待办和开发笔记。

## Notes

191/192 通过，190 部分，193 真实平台待证。1296 项离线、27 项广告、9 项发布、15 项菜单通过，206 项表按行复核，剩 77 项。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
