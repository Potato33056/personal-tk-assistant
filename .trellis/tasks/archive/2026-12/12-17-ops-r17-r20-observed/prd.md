# 运营中心 · R17、R18 分项计时与 R20 登录后计时

## Goal

跟踪三个独立本机版本的实时时钟。按实测版本区分账号、健康数据、分项和商品，保留双实体机待验。

## Requirements

- 按 R17、R18 分别检查两个独立配置的 6 小时健康设置和 15 小时自动同步。记录 US 关页、TH 身份变化和恢复后的数据，核对没有重复上传。
- 对 R17、R18 两个本机配套版本分别记录七组指标和商品目录，按实际时钟复验 5、15、30、60 分钟重试和 15、20 小时更新。
- R20 通过个人中心操作登录和重新登录，复核两个模拟店绑定、时间保留、关页、15 小时到期及第一次重新访问。
- R20 的风险提示用独立临时配置核对重登后的待检测 15 分钟、普通 1 小时缓存。另用隔离服务核对限流后 1 小时仅恢复受影响分项。
- 只用独立测试目录、临时账号、模拟商家、本机临时库。保留原机配置，不更改时钟、正式包或已发出的更新包。

## Acceptance Criteria

- [x] 以各次实际检查点、进程退出状态与最终断言为准。覆盖计时前、到期后、恢复与再开，无跨站误读及重复写入。
- [x] 结论与具体构建点和测试方式对应，不能由一个版本推出另一个版本结论。
- [x] 更新 206 项专项、交接、进度总表及本地 Git，明确异机、原服务尚缺依据。

## Notes

最后一项 R18 商品计时实际经过 20 小时 40 秒。记录 passed 为 true，进程正常退出。只有泰国站写入商品差异，美国站未改。第一百零一批总表及 12 月 18 日追加的三版独立计时验收记录可查。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
