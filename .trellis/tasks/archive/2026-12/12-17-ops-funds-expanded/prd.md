# 在途资金多店展开与筛选切换

## Goal

对照公开访客列表的排序、币种、页长与刷新，保持已核回款行并验证会话隔离。

## Requirements

- 核实公开页面多店展开、隐藏、还原、切换页长和刷新行为。
- 只在同一次列表内保留成功核对的回款明细，切换页面、账号或更新列表均释放。
- 不提前读取其他店铺，不改变星轨样表和原本的权限。

## Acceptance Criteria

- [x] 复测访客示例和两家本机模拟店，验证按键及金额各归原店。
- [x] 补回款错误、响应迟到及会话失效场景，运行离线和浏览器测试。
- [x] 同步 Git、206 项表和开发文档。

## Notes

公开访客两店排序和还原已核。模拟同号异站多店回款与迟到结果通过，50 项资金与样表、47 项网页和工作簿验收通过。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
