# 运营中心 194、197、198、201～203 · 发布账号模拟连接与断开

## Goal

用纯本机模拟账号核对连接、重连、断开和资料清理，不对外授权。

## Requirements

- 依据官网发布页和 2.8、3.2 公告。断开影响限于当前发布账号，取消不写入，确认后清除国家、标签、备注。
- 只用预置的模拟身份，关闭真实账号连接、撤销和任务投递。不触碰广告授权、正式服务、商家、比特或广州。
- 保留旧模拟排期和已发布结果。多页冲突和待核回执必须刷新读取。

## Acceptance Criteria

- [x] 仅显式本机模拟可操作。三种连接动作均核对账号、版本、结果与读回。
- [x] 两页冲突、取消、断开再接、最后一户、已发视频与模拟排期回归通过。
- [x] 实测深浅色、键盘、窄屏、重启、旧库兼容。更新总表、专项和验收记录。

## Notes

通过 1314 项离线、10 组发布、27 项广告和 30 项网页模拟。只操作预置发布账号，断开及补充数据权限已区分，未连接外部平台。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
