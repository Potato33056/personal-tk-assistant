# 运营中心 197 与 203，发布时区、确认与取消

## Goal

保留真实发布禁用状态，按官网已核对的时区、日期和提示补本机模拟排期与到期前取消。

## Requirements

- 对照官网后续发布页面的当地时间、北京时间、快捷时刻和排期窗口。
- 即时、定时与草稿的提示分开。只在回环模拟验证，不提交平台，不把排期当成已发布。
- 原视频、标题、封面和账号分组保留。原版未核实的结果和授权单列。

## Acceptance Criteria

- [x] 核对 18 个时区选项、跨日、夏令时、5 分钟至 10 天及确认时重检。
- [x] 本机模拟排期只保存必要的测试信息。验证取消、并发、过期和未授权。
- [x] 核对深浅色、密度与窄屏，复验媒体和统计。更新进度、测试和文档。

## Notes

第 197 项已验本机排期和取消，算部分实现。203 缺真实回执。全量 1241 项、发布页 7 组和菜单 15 项通过。详见 notes/ui-acceptance-checklist.md#ops-posting-time。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
