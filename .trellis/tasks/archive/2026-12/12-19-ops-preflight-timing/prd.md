# 按原包核对商品同步预检时间与切换身份

## Goal

复核第 156 项及关联的手动任务、登录、开关和缓存。使用原包隔离函数与模拟响应，不连接商家服务。

## Requirements

- 只按原包已证实的预检条件决定是否读取。
- 保留个人版和原服务的边界，继续禁止猜测实际授权及响应。

## Acceptance Criteria

- [x] 用原包函数对比预检拒绝、空返回、异常、允许和服务指定的下一次时间。
- [x] 等待本机记录时切换身份，预检不能再以旧登录发起查询、保存或放行。手动旧任务仍保留。
- [x] 只用模拟数据复查商品读取与分批，不开启真实卖家页静默读取，更新开发文档和专项进度。

## Notes

原包函数 11 组模拟响应、三次身份核对、26 项专项和双站 60 秒触发通过。全量离线 1553 项通过。原服务授权与真实预检继续待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
