# 离线复验 R31 双行旧订单并提供可操作的本机样例

## Goal

核对商品工作台分支的真实界面交互是否适用于两行 White-2 旧单。使用合成输入复验取消、逐行确认及待补齐，提供无需安装的离线练习。保留已有 7 张练习单、整合包和两个分支。

## Requirements

- 从 R31 已验收的商品工作台源码读取匹配与确认逻辑，核对工作台新版提交，使用同一份合成旧单。不可推断真实工厂或订单规则。
- 仅使用无网络、无账户、无真实提交的本地演练，醒目标注模拟状态。与 7 张练习单、正式功能和两个开发分支隔离。
- 核对旧版界面和双件单。遵循星轨组件和外观规范。

## Acceptance Criteria

- [x] 确认购买属性到苹果 15、苹果 14 Pro 的映射，前后两张单保持不变。
- [x] 取消与确认保存分开核对，结果留在本次演练。无实际写入或外部请求。
- [x] 验证联机入口不参与本次流程，核对深浅色、密度、宽窄屏与实际合成数据，并记录来源。

## Notes

本地 Git 中直接提取 R31 的合成样例和订单逻辑，不写业务分支。八个尺寸匹配、取消、确认、回读、下一步和刷新通过，浏览器外部请求为零。见 notes/ui-acceptance-checklist.md#ops-legacy-order-practice。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
