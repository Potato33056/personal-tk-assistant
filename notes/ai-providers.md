# 初版 AI 接入

**2026-12-19 商品风险初筛**　[自用 159、166、167](operations-ai-check.md)复用本人配置的文字模型，图文模式把主图内容随提示词发送。仅标题沿用原文字协议。模型服务和运营中心各自接收所需数据，运营中心仅接收图文结果摘要。未自动触发检测，未增加星轨次数限制。原版服务与自用入口分开核对。

**2026-12-13 易用性复验**　标题勾选跨页保留，未勾选按工作台范围处理。预览结果未明先核对本人 AI 服务记录，修改结果未明先查商家后台的商品标题。清除只作用于可清记录，保留待核对项。重开旧缓存沿用原恢复逻辑，行内隐藏与核对要求冲突的重试提示。图片工作室在可见记录有未连接的换图按钮时统一说明一次，保留原有服务商核对说明。[模拟验收](ui-acceptance-checklist.md#step-8-usability)

**开发版界面**　标题生成和应用分别提示额度与商家写入。图片工作室保留自由创作和九种工作流。复验单图、多图的原结果序号、删除本地记录、旧历史和未决结果，真实额度与效果另验。见[第 8 步保留项](ui-coverage.md#step-8-rest)和[模拟验收](ui-acceptance-checklist.md#step-8-rest)。

## 极光 v3.3.2 批量提示词与图片记录

- 批量改提示词的预览显示 Unicode 字数。查找替换显示未命中数，应用后可撤销。原版提示词上限取自其所选模型配置。星轨走本人服务，已有本地模型配置无相应上限字段。来源为 `jP9R3` 和新版模态框 `a281a4b06492625d3d8e` 的预览分支。
- 本机任务历史按实际记录的店铺或妙手账号／来源筛选，旧无标记任务仍可访问。显式标为 `media-cleared=1` 的结果不进入预览、下载和换图，全部清理时显示「文件已清理」。可用结果沿用原序号。合图多个结果仍使用生成时的参考图匹配当前商品槽位，同一槽位只为首个结果预填。对应 v3.3.2 的 `7iIhb`、`86tlO` 和 `77a4ec03a1e2ff094474`。
- 妙手旧判罚库品牌词结论分标题命中与独立主图风险处理，检测时间按北京时间显示。妙手「清理已完成」管理本机修图引用。极光配置中心的多表清理作用于极光本机库，云端侵权检测、视频生成和试做额度需要原服务。复核使用隔离历史和浏览器样例。

## 0.2.106 浏览器连接方式

保存配置、读取模型和执行 AI 直接使用配置的地址、协议和 Key。来源图与 AI 服务均不再要求逐站点授权。扩展站点权限清单保持原样。现有权限范围外的地址需要服务端允许浏览器跨域读取，阻断时提示网络或跨域问题。识图失败发生在付费提交前，已尝试发出的 AI 请求仍按实际回执核对。

## 0.2.37 当前接入

原标题多商品工作台、原生商品编辑、妙手标题／图片、美客多标题／详情以及九种图片工作流均使用本人配置。原始静态指令和可见参数沿用；原服务内部规划、报价及提示词未分发的部分明确记录为本人请求适配，详[交付表](../.trellis/tasks/11-24-business-parity-audit/research/0.2.37-parity-delivery.md)。不会用原作者任务／额度信息冒充本人服务结果。

Gemini底层每次仍生成一张；原多张工作流现在按用户选定数量明确逐次调用并记录实际输出，覆盖下文0.2.22“不额外循环”的阶段描述。Gemini参考图在授权实际来源后可由可信页面／worker下载并转换为真实MIME/base64，无需用户另行下载上传。原结构化工作流沿用其JPEG／PNG／WebP与5MiB原校验，自由创作保持底层GIF及服务商能力，不将两种表单规则混用。

每次付费调用前保存实际任务，固定服务／模型／Key与商品范围；切配置／切店停止尚未发送任务。网络／超时／模糊响应保留待核对，已知拒绝／未发不假报unknown；分组部分完成保留已经返回的图片，不重发整组。生成图可在任务历史明确选择商品和图片位置后实际替换。ERP仅有原URL转存证据，data URL不能当作ERP上传成功。

以下为早期实现与协议接口记录，涉及当前范围时以上述说明为准。

## 0.2.30 自有 AI 工作流

- 保存生效前可独立查询草稿配置的模型目录。兼容网关不提供模型列表时，可直接手填模型 ID。Key 与协议和规范化基础地址在同一个会话凭据内保存。旧版会话凭据升级后需要重新填写。
- 新接通爆款图复制、商品六宫格、商品精修、广告素材和社交配图。以原版控件、参考图数量和可见默认值构建自有接口的图片请求；原作者云端规划、报价、自动替换和视频服务继续保留原入口。
- 图片及标题任务逐条入 IndexedDB。图片记录可搜索、按生成状态筛选、预览、下载及删除本机记录。退出时未完成的请求显示待核对。

## 0.2.22 个人版限制复核

移除 UI 15MB／Blob 20MB 的自行添加文件门槛，前端与底层统一接受 PNG、JPEG、WebP、GIF。尺寸可填写服务商支持的值（含 auto），原三个尺寸保留为输入建议；Images 协议生成数量按用户输入的正整数在同一次请求的 n 字段传递，结果数组照常展示。Gemini 当前没有接入数量参数，仍为单次1张；没有猜测新参数或额外循环调用。真实格式、数量和尺寸可用性由服务商决定。本机试用 HTTP 代理原有25MB请求体限制仍适用，扩展直接请求不经过该代理。

模型 ID 不再额外限制为240字符；Claude 显式 maxTokens 不再被个人版裁成256–32768；默认预算不变。模型列表沿已接通协议的游标读取到结束，不再到10页就停止；服务端重复游标会明确报错，未知网关分页仍提示还有后续结果，不猜其协议。HTTPS、网站授权、Key 会话隔离、格式校验、取消／超时和不重复生成的约定保留。回归使用本地 stub，不调用真实付费服务。

`src/providers.js` 为不依赖第三方 SDK 的浏览器 ES module，所有请求由扩展可信页面或后台调用。没有访问原作者服务，没有运行真实生成或使用真实 Key。

## 调用约定

```js
import {presets,listModels,generateText,generateImage} from './providers.js';
const config={type:'openai',baseUrl:'https://api.openai.com/v1',apiKey:'在本机填写',textModel:'实际可用模型ID',imageModel:'实际可用图片模型ID'};
// 只读取模型列表，不生成内容。
const {models,hasMore,nextPageToken}=await listModels(config);
const result=await generateText(config,{prompt:'用户输入',system:'可选指令',signal:controller.signal});
// {text,model,id,usage}
const imageResult=await generateImage(config,{prompt:'用户输入',image:optionalFileOrDataUrlOrHttpsUrl,size:'1024x1024',signal:controller.signal});
// {images:[{url,mimeType,revisedPrompt?}],text,model,id,usage}
```

协议 `type` 为 `openai`、`compatible`、`anthropic` 或 `gemini`。`preset` 可选择同名预设或 `deepseek`、`qwen`、`kimi`、`glm`；传入具体 `type`、`baseUrl` 时优先使用显式值。`model` 可作为单次通用模型，`textModel`/`imageModel` 按能力覆盖。模型 ID 不写死，模型目录不证明媒体能力。

兼容预设只声明文字能力。兼容图片请求必须显式设置 `imageProtocol:'openai-images'`，该值表示用户确认网关支持对应端点，不代表已验证该网关。当前图片编辑使用 OpenAI 最新 JSON `images:[{image_url}]` 协议，部分旧网关仅支持 multipart，初版没有为其自动改协议或重提任务。Gemini 图片使用当前 Interactions 协议；文字使用 GenerateContent。Gemini 图片编辑当前接受本机 Blob/data URL，远程 URL 需先由用户下载上传；传入 `size:'宽x高'` 时仅换算为比例，最终像素尺寸由该图片模型默认值决定。Claude 仅文字。

基础地址按原路径拼接，不删除网关前缀、不自动补 `/v1`。应填写协议基础地址而不是完整生成端点。只允许 HTTPS，localhost 支持 HTTP；不允许 URL 内的账号、密码或查询凭据。请求不携带页面登录凭据、不跟随重定向；错误不回显请求 URL、请求体或 Key。

自 0.2.106 起调用方直接连接所填服务。Key 只保存在调用方决定的本机会话/本机配置中，模块自身不读写 storage。用户取消只停止等待，不宣称已取消服务端生成；超时同样提示核对远程结果。没有自动重试、自动换厂商或视频接口。图片输出 URL 只允许 HTTPS 或常见位图 data URL，不接受 SVG、脚本或 HTML。

模型列表按已接通协议的游标读取到结束；如返回 `hasMore:true`，说明服务商采用尚未接通的分页协议，本轮未获取全部模型。OpenAI compatible 只按其首个响应读取，网关可能自行分页；支持用户手动填写模型 ID。

## 2026-11 核对的官方依据

- OpenAI 文字使用 `POST /responses`，读取输出文本块：[Responses](https://developers.openai.com/api/reference/resources/responses/methods/create)。
- OpenAI 图片生成与编辑分别为 `/images/generations` 和 `/images/edits`；当前 GPT Image 返回 base64，编辑支持 JSON 图片引用：[生成](https://developers.openai.com/api/reference/resources/images/methods/generate)、[编辑](https://developers.openai.com/api/reference/resources/images/methods/edit)。
- Claude 使用 `/v1/messages`，版本头默认当前 `2026-10-21`；不发该版本已移除的采样参数，Key 以 Bearer 传输：[Messages](https://platform.claude.com/docs/en/api/messages/create)、[版本迁移](https://platform.claude.com/docs/en/api/migration-2026-10-21)。
- Gemini 文字支持 GenerateContent；当前原生图片文档采用带 `Api-Revision:2026-05-20` 的 Interactions：[GenerateContent](https://aistudio.google.com/api-reference/generate-content/generate-content)、[图片生成](https://aistudio.google.com/docs/image-generation)。
- 模型读取为官方列表接口：[OpenAI](https://developers.openai.com/api/reference/resources/models/methods/list)、[Claude](https://platform.claude.com/docs/en/api/models/list)、[Gemini](https://aistudio.google.com/api-reference/models)。
- 兼容预设地址：[DeepSeek](https://api-docs.deepseek.com/)、[百炼](https://www.alibabacloud.com/help/en/model-studio/base-url)、[Kimi](https://platform.kimi.com/docs/api/overview)、[Z.ai](https://zcode.z.ai/en/docs/configuration)。百炼区域与 Key 必须对应，预设仅提供北京地址，用户可改为所属工作区地址；Z.ai 预设为通用付费接口，不是 Coding Plan。

验证范围：仅静态检查和本地 HTTP stub 契约检查，不宣称真实服务可用、余额充足或模型有权限。真实调用需用户在本机填写 Key 后试用。

已通过：Node 24 语法检查；四种协议的文字/图片响应解析；OpenAI JSON 图片编辑请求；兼容图片能力显式开关；代理前缀保留；Gemini 模型列表分页；HTTP 401 错误脱敏；取消后停止等待；不支持的图片能力不会发请求。所有网络响应由本地 `fetch` stub 提供，真实服务请求次数为零。
