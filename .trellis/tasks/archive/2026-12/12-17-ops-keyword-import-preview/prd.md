# 运营中心 · 侵权词导入和生效状态

## Goal

依据公开词库的文件读取、导入预览、范围筛选和删除条件改进星轨个人词库，保留批次核对与权限。

## Requirements

- 核对 TXT、CSV、粘贴、UTF-8 和 GBK 文本，支持有引号的词和官网分隔符。导入前按原站规则统计有效、重复、跳过和分批，最多预览 50 条。
- 个人词只对本人有效，全局词需通过审核。核对审核状态、缺少归属、许可删除和排序。保留旧记录、默认原因、已完成批次和待核对回执。

## Acceptance Criteria

- [x] 离线核对引号、分隔符、首行、注释、去重和批次，复测个人词、范围与标题命中。
- [x] 用隔离的本机浏览器检查预览、编码回退、窄屏、深浅和紧凑、过期及失联。核对旧权限与账号隔离。
- [x] 更新操作记录、206 项清单和进度。

## Notes

词库、商品和只读查询 78 项，登录前后菜单 17 项，网页 30 项、419 组尺寸和 119 张截图，双站同编号与离线 1,384 项通过。预览与回执、归属和审核状态已核对。未触碰原站写入、真实店铺或 R5。保留全局词审核及撤销待核。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
