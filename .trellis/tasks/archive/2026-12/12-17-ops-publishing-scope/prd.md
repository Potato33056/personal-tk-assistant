# 运营中心 · 断开授权后的统计范围和历史

## Goal

依据已核官网政策，对照发布账号、视频数据、历史及广告分户保留。只使用本机模拟账号。

## Requirements

- 仅处理可复现的本机模拟问题。账号变化时不得混合旧统计、跨页结果或导出不一致的表格。
- 撤销、重连和查询隔离，保留历史、排期和其他账号。区分服务内存与网页已有展示。
- 正式账号、授权、撤销通知及远端数据清理由原版或受控授权另核。保留 R23 已封存的安装包和 R5 环境。

## Acceptance Criteria

- [x] 验证账号在读前、翻页和导出前变化，旧页不给出错户合计及下载，重读后可继续使用。
- [x] 检查断开及重连后历史保留与删除边界，不产生真实平台写入。
- [x] 执行离线及浏览器回归，更新专项执行进度、工作簿和开发交接。

## Notes

两个独立会话复现并修复首批混算。带图下载前核全部页、统计与账号。发布浏览器 15 项、专项 23 和 36 项、全量离线 1,456 项通过。206 行和工作簿一致。仅本机，正式授权、平台历史和财务商品删除范围待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
