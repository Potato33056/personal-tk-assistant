# 处罚商品补查期间的设备登录状态

## Goal

分阶段核对清单、逐单补查及同店多商品保存。原登录在等待读取或写入期间到期需停止并保留原证据。

## Requirements

- 依据 P10 原包，只处理模拟服务明确给出的清单、工单和商品，不增加店铺访问。
- 检查到期时已保存证据、其他站点、查过与未查记录、商品明细是否变化。
- 验主同步、补查顺序、分批、去重和原有待核回执。

## Acceptance Criteria

- [x] 出现凭据到期后不返回新资料，也不留下半批数据或误标完成。
- [x] 核对同站多单、同号多站、停用等已有路径和截图证据。
- [x] 更新 Git、专项、项目与验收说明，不把模拟服务记作真实接入。

## Notes

模拟清单、工单与保存首末件期间到期均拒绝，保留旧资料与待核对编号。65 项补查与商品、46 项登录与同步通过。206 项逐条一致。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
