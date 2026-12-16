# 运营中心 · 206 项逐版进度核对

## Goal

用本地 Git 中两个编号表按同一编号比较每版变化。区分整项完成、未完成但阶段变化和只更新记录。输出可随本机测试包离线查看的对照记录。

## Requirements

- 汇总一期 01～95 和增补 96～206，排除项目总表的另行编号、复测与打包次数。
- 按原编号和状态核对 09:34、R7、R8 与后续各次交付。个人店铺、真实权限和本机样例分开说明。
- 复用星轨主题和密度，脱离仓库后仍可按编号、名称、变动种类和进度查找。

## Acceptance Criteria

- [x] 检查两个表内的漏项、重号、异常分类和 72 项待办分组。
- [x] 复算 R8 时的 104、52 及后续新完成、不同状态变化，保留每版编号和说明。
- [x] 本地单文件脱机浏览，标准、紧凑、三种主题、320 至 1440 和键盘筛选通过，更新开发文档。

## Notes

10 个版本和 11 个区间复算通过，09:34 到 R8 有 52 项记录有更新且没有新增完成。离线浏览器外部请求 0，异常 0。1361 项离线测试通过，详见 notes/ui-acceptance-checklist.md#ops-progress-audit。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
