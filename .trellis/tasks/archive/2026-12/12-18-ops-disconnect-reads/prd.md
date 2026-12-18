# 账号断开期间的报表和视频读取

## Goal

复验 182、190、193、194、201、206。在本机多窗口登录模拟中断开账号，确认原请求在读取结束前核对授权，历史和原操作号仍可查。

## Requirements

- 按官网连接和断开说明核对当前已连接范围。未接入真实 Ads 或发布授权。
- 只处理连接变化时仍在读取的本机数据。保留其他连接、历史发布记录、规则及原请求回执。
- 禁止真实平台请求，保留比特、云端、旧包和任务记录。

## Acceptance Criteria

- [x] 模拟第二窗口在报表、规则、视频读取过程中断开并可重新连接。原窗口不能得到已失效范围的数据。
- [x] 仅另一发布账号改变时原独立账号仍可读取。广告和发布连接相互独立。
- [x] 重连保留历史，回执核对与登录到期行为不变。更新测试、验收与交接。

## Notes

读取期间断开或重连时不交付旧结果。已验其他账号和两类连接互不影响、断开失败、登录到期、历史与排期。5 项专项、31 项广告、15 项发布及 1501 项全量通过。另有 64 项清单。未涉及平台真实授权。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
