# 运营中心 · 模拟店三张星轨样表

## Goal

用户允许模拟店按当前筛选导出保证金、在途、违规星轨样表。原站文件继续待核，不扩大权限。

## Requirements

- 只为本机启用且明确列入模拟清单的店铺开放「星轨样表」。访客、无店、混入其他站点、非本机和非模拟服务不能使用。
- 保证金、在途和违规列表按已应用的筛选及当前排序导出全部匹配记录，未提交的草稿不计入。文件名和界面明确标注星轨样表。
- 沿用原有受控文件样本的接口和用例，原件的列、格式和行范围不做结论。

## Acceptance Criteria

- [x] 核对筛选、排序、跨页、时间和金额、长 ID、特殊字符和表格公式防护。
- [x] 测试当前会话和店铺清单，过期、旧数据、页面切换和未授权场景不下发文件。
- [x] 独立浏览器下载三张样表并比对内容，运行回归，更新 Git、专项进度和交接文档。

## Notes

星轨样表仅对已声明的本机测试店有效。实测 42 条、8 店、6 店、1 店及阻断旧回执，原版列和范围未确认。离线 1,435 项通过，样表 4 项、原下载 5 项、菜单 17 项通过。详见 notes/ui-acceptance-checklist.md#ops-sample-sheets。

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- Lightweight tasks can remain PRD-only.
- For complex tasks, add `design.md` for technical design and `implement.md` for execution planning before `task.py start`.
