# R32 整合商品工作台尾号修复和运营中心

## Goal

从独立 Git 快照提供包含 3f8634a 和工作台直达的 Windows 离线体验，验证旧版升级及回退。

## Requirements

- 保留 R31 直达以及原订单授权、旧任务、网页入口和用户已确认的模拟导出。
- 仅从已提交来源构建。新包独立端口、独立目录，不改主分支、现有联测、现有安装及正式包。

## Acceptance Criteria

- [x] 核验新版商品工作台四份源文件及对应测试，跑整合回归和隔离浏览器内的数字尾号用例。
- [x] 验证从封装文件启动两个模块、工作台直达、导出、退出、升级和回退。
- [x] 记录可复验的来源、散列和未核实边界，保留旧版。

## Notes

R32 整合源码 f023e34。见 notes/operations-portable-kit.md#r32 和 notes/ui-acceptance-checklist.md#ops-r32-portable。浏览器及更新助手只用独立模拟副本。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
