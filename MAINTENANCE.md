# 轻画布开发交接 · 3.0.7

详见CHANGELOG.md。运行时双击index.html，选择本机数据文件夹。仓库不包含用户数据；首次使用新建数据文件夹并配置 API。不要改回必须命令启动的服务器。

## 文件
- index.html：由src/rebuild.py 生成，仅程序与空白种子。
- data/canvas.json：唯一用户状态，包括 API 配置；不可打印密钥或公开上传。
- data/assets/：原始图片；thumbnails/：可重建 WebP 预览。
- src/client-readable.js：继承的 React Flow 构建源码，lcAssetImage 负责可见范围与资源租约。
- src/browser-backend.js：文件夹存储、缩略图、按需原图读取、API 转发。

## 约束

- 提示词 focus 样式不得改变 padding、border 宽度或字号，避免点击时移动文字和重排换行；prompt-caret.mjs 覆盖实际拉高输入框、滚动、缩放与中文输入。
- lcCanvasHistory 不保存 input/note 的 prompt/systemPrompt，撤销恢复结构时合并 latestPrompts 中的当前文字；纯文字编辑不创建画布历史步骤。run.snapshot 保留当次提示词，不做历史清除。
- image-references.assign 可接收 previous workspace，记录明确断开后的旧编号；对单图连线清除旧排除状态，结合连接变更或同一输入节点的历史来源，仅修复可证明的一对一替换。未知手写编号和多图歧义仍严格校验。
- 移除参考图缩略图时，单图来源同步断线；旧多图来源仍可单独排除某张。不得直接修改用户 data 或生成历史来绕过校验。
- 原文与原图按用户选择发送；不润色、不自动重试、不换模型。
- 图片预览不得代替 API 参考原图。原图读写保持原始字节。
- 仅 Chrome/Edge 支持自动文件夹保存；临时模式内存持有新增图片。
- 历史使用不可变节点/连线引用共享，禁止原地修改节点、连线及 data；保持最多 60 步。
- 更新仅替换 HTML 与源码，禁止覆盖用户数据。此次按用户明确要求清空，属于一次性数据操作，不在构建脚本中重复执行。
- 新版本程序不会恢复旧 HTML 种子。原桌面版本的 API 配置保留在用户本机的数据文件夹；仓库副本不含 API 配置，首次使用需自行填写。

## 检查
Python 3 执行 src/rebuild.py；在src 目录 npm test。Node/Playwright/Chrome；可用 LC_PLAYWRIGHT 指向模块 URL、LC_BROWSER 指向浏览器。resources.mjs 覆盖资源生命周期；其他测试覆盖输入法、粘贴、布局、引用。测试不得调用付费 API。

## 每次更新必须执行
- 递增 `src/package.json` 的版本号；构建脚本从此处生成 HTML 标题、运行时及接口版本。
- 同步 README 当前版本、本文标题及更新日志；行为有变化时更新操作说明。
- 构建并验证后通过 CLI 提交、推送 GitHub，核对本地和远程一致。
- 左键拖动空白处固定为框选，中键拖动为平移，不恢复互斥模式按钮。

## 历史图片删除
- 永久删除生成图片必须二次确认；移除原图、生成副本、缩略图、缓存、画布/历史引用及空的生成记录。
- 删除前刷新保存队列，完成后刷新画布并清空撤销/重做历史和节点剪贴板，避免旧引用重新写回。
- 有运行中任务时暂停永久删除，防止图片被在途任务再次引用；磁盘删除失败时回滚。

## 原尺寸图片窗口
- 结果大图使用 data-image-viewer 链接打开专用窗口；读取所选结果的原始文件字节，默认适应窗口，点击切换原始像素，再点击恢复适应；不使用缩略图或重新生成。
- 图片窗口自行持有 Blob URL，关闭画布页后也不依赖画布缓存租约；弹出窗口被拦截时提示用户。

## 图片结果浮层关闭
- 图片结果的外侧遮罩按下鼠标时关闭，复用关闭按钮的保存与返回逻辑；点击内部或从内部拖到外面均不关闭。独立窗口不应用遮罩关闭。

## 引用与模型列表
- 图生图的 @ 候选和发送校验共用 candidates，仅允许直接输入连线的图片及自身附件；使用全画布稳定编号，不因筛选重排。聊天候选保留原有范围。
- 模型列表由 model-order.js 按版本和快照日期排序；不推断不同供应商或未知型号的发布日期，不改变已有节点的模型值。

## 文件夹连接诊断
- 选择、授权和准备数据时显示不同进度；AbortError 同时可能表示取消选择或读写授权未完成，不要只提示“尚未选择”。
- 文件句柄支持 queryPermission/requestPermission 时检查并请求所选目录的 readwrite 授权。
- 保存已选文件夹位置到浏览器仅为便捷功能，不得阻止已经完成数据准备的画布打开。

## 横向节点布局

- 图片粘贴位置共用 pastePlacement；canvasPointer 仅记录当前画布的屏幕坐标，粘贴开始时转换为当前 Flow 坐标并在异步读取前固定。不要在高频指针事件中更新 React state。
- 鼠标定位粘贴不经过 km 避让，也不调用 fitView；系统图片与内部图片副本共用该规则，多选副本保留组内偏移。没有当前画布的鼠标记录时沿用中心回退，普通文字节点复制行为保持不变。

- node-snapping.js 为拖动吸附共用计算：边缘对边缘、中心对中心，阈值为 8 个屏幕 CSS 像素，按缩放换算；多选按整体边界移动，不变形。Alt 临时绕过，结束后清除辅助线。
- 顶部悬浮操作面板已移除，原操作在右上角画布操作菜单；手动全图布局保留为菜单中的“整理布局”，与默认拖动吸附区分。
- 多图生成只发一次请求，预建按 resultIndex 分开的节点；run.outputAssets 按稳定索引记录原图 ID，删除图片不重排索引。展示、参考解析和发送共用 idsOf。
- 复制/粘贴复用原始资源 ID，图片结果副本必须是 image 参考节点；优先读取内部剪贴板元数据，避免使用系统剪贴板中重编码后的图片替代原文件。对外发送仍调用原有 loadAsset，不走缩略图。

- React Flow 使用 selectionMode Partial，框选仅需部分重叠；mouse-controls.mjs 验证正向/反向边角相交、不相交不选中及重载后行为。保留左键框选、中键平移。
- 新结果与继续输入使用 lc16Right，按源节点实际宽度向右排列，碰撞时向下避让；自动布局复用转置后的分层算法。
- 不自动改写已有画布位置；手动整理布局保留未选节点及原有节点字段，支持撤销重做。

## 原生比例与连线

- lcCanvasFlowNode 只在传给 React Flow 时提供初始宽度及固定头部端口几何，测量后的 handleBounds 优先；避免端口测量延迟导致生成线缺失，不向 API 或 data 添加显示元数据。
- lcCanvasEdge 按当前缩放补偿 strokeWidth，保持屏幕线宽；外层 HTML 的 CSS 缩放不能仅依赖 SVG non-scaling-stroke。generation-edges.mjs 覆盖端口测量延迟和离屏双结果。
- image-sizing.js 共用 GPT Image 2.0、2.5、2.6 的模型能力、原生尺寸计算与输出参数校验。4K 档保留所选比例，在 API 边长和像素上限内取最大尺寸。手填尺寸严格校验。前端预览和后端请求共用此实现。
- Images API 的 JSON 和 multipart 请求共用输出参数。按返回的格式保存原始文件和 MIME，SVG 仅在图片上下文中预览，动画保留在 GIF 原文件内。项目权限和 GIF 像素预算由 API 校验。
- 官方 OpenAI 生图预置在读取时合并 GPT Image 2 系列列表，既有提供商自定义模型与节点选择均按原数据读取。
- 不做本地缩放/补边；返回实际尺寸不符时保留原始字节并记录 warning，结果节点与详情均显示。旧记录不改写。
- 横向端口固定距顶部 25px；节点显式设置 sourcePosition Right / targetPosition Left，与实际 handle 方向一致。
- native-sizing.mjs 覆盖比例/尺寸限制、模拟请求参数、生成中/完成后的长节点连线、返回尺寸差异及原始字节一致性。不得用真实密钥调用付费 API 做回归。

## 模型费用

- image-costs.js 是生图计价的共用实现；官方 Standard USD 表标注来源与核价日期。文本输入、图片输入、图片输出分别使用对应单价，禁止统一输入价或用图片数量二次乘算 Token 费用。
- 发送时将 imagePricing 写入 snapshot，完成时保存 USD cost/costBasis。历史记录在详情中纯计算展示，不改写 data。
- 未知模型、负数/无效用量、缺失/不一致分类不得冒充完整总价。已知部分仅标注部分费用，非 USD 手动价格不转换。
- direct Images API 不套用 GPT Image 2/2.5 的 Responses 缓存优惠，不采用 Batch 单价。
- image-costs.mjs 包含计价单测、模拟接口完成保存、历史展示无改写和桌面/窄屏布局验证，禁止使用真实 API 做费用回归。

## 聊天文档 · 3.0

- documents.js 共用格式、尺寸、连线解析及本地 DOCX 文字预览。文档 ID 使用独立 documentIds，不混入图片 assetIds/@ 编号/缩略图。
- 独立 document 节点通过 reference 连线引用；UI 与请求每次按当前连线计算，不把链接附件复制到目标节点，不引入 excludedDocumentIds。断开/删除节点即移除当前引用。直接附件单独保存在输入 documentIds。
- snapshot.documentIds 保存本次完整文档引用用于清理保留；currentDocumentIds 保存本轮直接及链接文档，用于显式对话历史。结果节点不继承输入 documentIds。
- Responses input_file 的 filename 使用原文件名，file_data 在发送时经 loadAsset 物化为原文件 MIME + Base64。原文件统一存 data/assets，复用备份与恢复；清理必须同时检查节点和历史快照 documentIds。
- 文档总量校验按请求中的实际文件出现次数计算，包含对话历史；不自动切换协议/模型或静默忽略文档。禁止付费 API 回归。
- 文档预览复用安全 Markdown 渲染；PDF 使用本地 Blob iframe，DOCX 只解析 word/document.xml 的文字，不执行宏/外链；关闭释放 Blob URL 并恢复焦点。旧 DOC 提供原文件下载。
- documents.mjs 覆盖原始字节、多格式附件、预览与关闭、剪贴板节点、实际端口连接/断开/重连、换文件与删除、刷新恢复、历史和清理保留、协议与大小限制。

## 图片选择与历史切换 · 3.0.4

- 细节等级复用 params.quality，不引入另一套参数；nE 与 lc13NodeOptions 同步展示，后端仍按原值发送 quality。
- 点击结果图片先更新 selected，再调用原 read；参考图片在 mousedown 选中后继续走原链接读取原始字节，保留拖拽。选中只改变节点底色，不滤镜处理原图。
- lcImageHistory 维护全画布图片顺序并处理方向键；rE 按 runId+assetId 挂载，使图片与详情一致。filmstrip 同步图库选中位置。首尾不循环，输入控件/修饰键/IME 不拦截。
- recoverInterruptedRuns 在安装数据文件夹或临时种子后，将本页不在 active 中的 queued/running 改为 unknown 并保存；保留记录及已有结果，不恢复/重发网络请求。已有手动再次发送确认继续生效。
- image-controls.mjs 覆盖参数与摘要、原有点击打开、选中灰底、跨生成记录的图库切换、边界与输入框方向键、中断记录持久化且零外部请求。

## 框选与输入 · 3.0.4

- React Flow 的 nodesselection-rect 位于节点上方，不应拦截内部编辑控件。仅将其 pointer-events 改为 none，保留框选、选中背景及通过节点标题栏进行多选拖动。
- prompt-caret.mjs 必须先真实拖动框选，再验证点击定位、编辑、中文 IME、拉高/滚动/缩放及多选后标题栏整体拖动；仅点击标题选择无法复现此问题。
- M8 共用细节等级的中文短标签，折叠摘要直接显示 M8[quality]；接口参数值仍使用原来的 low/medium/high 等。

## TXT · 3.0.4

- documents.js 将 txt 识别为 text/plain。TXT 可用于 Chat Completions/Responses，其他文档仍要求 Responses；格式和请求总量校验继续共用。
- TXT 请求片段以 lcTextDocument 引用本地资源，发送前 materialize 读取 loadAsset 原文件并严格 UTF-8 解码，按协议生成 text/input_text；元标记不会发给上游，也不把正文副本塞入画布或请求快照。原文件字节、换行和 BOM 不变。
- 画布空白处 drop 共用 pasteImages 的附件节点创建与保存逻辑，位置直接使用 drop 的屏幕坐标转换，避免沿用过期鼠标位置；节点内 drop 继续作为附件添加并阻止冒泡。
- txt-documents.mjs 覆盖缩放/平移下拖入位置、原始字节、纯文本预览、实际端口连接与断开、两种协议的全文、聊天节点直接拖入，以及无效 UTF-8 在外部请求前失败。

## Markdown 聊天兼容 · 3.0.4

- documents.isText 同时识别 TXT 与 MD；Chat Completions 允许两者混用，Word/PDF 仍拒绝并指向 Responses。
- Chat Completions 的 MD 与 TXT 共用 lcTextDocument 物化为完整原文，保留 Markdown 语法。Responses 的 MD 仍使用 input_file，避免改变已经支持的原文件流程。
- txt-documents.mjs 必须模拟 MD + TXT 同时发送，分别断言原文、换行、标记清理；documents.mjs 保留 Responses 中 MD 文件的原始字节校验。
