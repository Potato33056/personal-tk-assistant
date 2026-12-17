# 复核 #204 本机只读助手的八项查询和筛选

## Goal

对照官网公开接入指南和 OpenAPI 说明，核定输入参数与查询结果范围。保留本机 DEMO 示例、地区配对与原有字段。禁止真实账号读写。

## Requirements

- 按已公开文本长度、站点与店铺 ID 格式核对。查询参数遗漏和显式空值分开处理。
- 只读测试样本。保留星轨模拟店 ID，不接入真实身份或原服务。
- 账户可见性先于分页和明细，错误不回显输入。

## Acceptance Criteria

- [x] 用本机工具和只读请求两路验证 8 类查询。
- [x] 逐项比对排序、筛选及已公开的输入说明，正常查询与历史示例保留。
- [x] 更新 #204、总进度和开发手册。实际账号返回格式仍待核。

## Notes

按公开说明核对 57 个输入参数和 41 个排序选项。原站响应字段、实际账号权限未核实。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
