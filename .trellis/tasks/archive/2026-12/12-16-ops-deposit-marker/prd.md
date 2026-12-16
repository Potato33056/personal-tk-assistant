# 保证金人工标记及撤销的本机验证

## Goal

按公开提取状态、显示条件、确认与取消行为核对本机模拟服务。仅星轨已登录本人操作，不执行平台资金动作。

## Requirements

- 只按已确认的页面行为处理手动标记，不将用户标记当作真实提现凭证。
- 范围限星轨本机模拟服务，保留演示和非模拟环境原有说明，不调用外站资金或账号接口。

## Acceptance Criteria

- [x] 核清提取标记、取消入口、状态及过滤的已知条件。对未核的原站行为保留说明。
- [x] 验证本人模拟店按站点保存与撤销、未登录及设备会话不得操作、过期或授权变化后阻断。
- [x] 验证不改变资金、退款或同步回执，覆盖重复提交、响应丢失、重启、跨店和主题尺寸，更新进度与交接。

## Notes

验收通过。1215 项离线、双网页窗口、常规和部分读取、双配置同步、菜单与网页回归。141 保持部分实现。见 notes/ui-acceptance-checklist.md#ops-deposit-marker。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
