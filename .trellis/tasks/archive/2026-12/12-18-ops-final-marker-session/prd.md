# 保证金标记和发布账号标签的保存核验

## Goal

检查网页登录在单笔提取标记、取消标记及批量更新账号期间到期，核对整批撤回且其他店铺与账号无变化。

## Requirements

- 对照已核实的店铺标记和账号批量编辑范围。登录期限沿用星轨自身定义。
- 所有模拟写入在原登录有效期内完成，失效不落地，保留其他会话、记录和授权边界。
- 不操作真实店、资金、平台、云服务或比特。
- 关联 37、82～85。网页单向交接在等待设备锁期间也受同一网页登录和 60 秒交接期限限制。过期不更换已有设备登录，不中断正在同步的模拟店。

## Acceptance Criteria

- [x] 在隔离服务复现写入末尾到期，检查标记版本、批量变更和旧登录。
- [x] 核对关联发布、排期、连接与模拟样表，离线回归无新增失败。
- [x] 更新 84、141、194、198 和关联项的进度与交接，保留历史。

## Notes

已验标记、批量资料、排期和单向交接末次检查。沿用星轨现有时限。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
