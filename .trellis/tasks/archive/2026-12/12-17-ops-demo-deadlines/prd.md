# 运营中心 · 申诉的日期、倒计时和待办筛选

## Goal

对照极光公开访客演示的申诉列表，分开核实给定日期、剩余天数和筛选。保持原商家截止时间、待办资格及历史状态。

## Requirements

- 只按可复核演示行为校正星轨示例。未显示的精确截止时间不推定为平台事实。
- 列表与大盘待办、详情、处理建议和筛选中的展示一致，保留无截止时间及不可申诉原态。
- 不得发起真实申诉或外站写入，仅使用无登录访客页和本机模拟资料。

## Acceptance Criteria

- [x] 测试早晚、跨日、临期和待办范围，保留登录数据的原时戳和已有申诉标记。
- [x] 核对大盘、日期列、详情和跳转，检查深浅色、窄屏及已存在筛选。
- [x] 执行离线和网页回归，更新进度表、交接文档和本地 Git。

## Notes

核 42 个截止栏及 04、07、18 时边界。29 项专项，1461 项离线和 45 项浏览器检查通过。保留原版导出及本人账号边界待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
