# 店铺明细和插件读取完成前的会话复核

## Goal

沿用第八十五批已核登录保护，检查读取资金、商品和配套权限时网页退出、插件重登和超时的迟到回包。

## Requirements

- 复核 v3.3.2 的认证结果归属和实际已确认的网页读取范围。保持星轨现有时限、其他设备会话和本机模拟功能。
- 只读查询完成后必须仍属于原会话。不要把过期时的记录或权限交给新会话。保留旧任务及不明确提交的回执，不重新提交。
- 不测试真人店铺、不接外部权限或付费接口。

## Acceptance Criteria

- [x] 在临时数据库复现查询时退出、到期和设备重登的情况，分别覆盖财务与商品读取。
- [x] 验证会话独立性和原功能，复验本机网页及插件授权、模拟导出、回款和旧任务。
- [x] 专项进度、工作簿与 Git 只记录本机结果，未证实的权限与有效期继续待核。

## Notes

模拟查询超时或退出测试先失败，修复后登录 12 项、服务回归 36 项、隔离浏览器及联动服务 83 项、离线 1,476 项无跳过。三份样表筛选、登录期限与已有回执不变。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
