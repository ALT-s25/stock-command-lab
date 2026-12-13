# C++ 算法内核与复现

## 实际实现

浏览器运行 `engine/core.wasm`，该文件由本目录的 `core.cpp` 经 **Emscripten 3.1.74** 编译。`engine/engine.js` 只负责加载模块、传递 JSON 输入和读取输出，没有用 JavaScript 重新实现这些算法。

`core.cpp` 是接入时重构并加入动画事件的 C++ 内核，**并非你的原始文件逐字不改地直接编译**。原源码缺少统一主程序、部分结构定义与 Top3 调用方；这里用稳定的输入记录序号替代 SortRecord/HeapRecord 包装，补齐统一接口和这些调用方。排序控制流程、判定先后与 KCN/RMN 计数对应原实现。原始原始文件在完整源码包中另行保留。

数据筛选、按行业/日期汇总、页面状态与图形渲染由前端负责；排序、七种查找、BF、通配符实体识别、规则关系提取与邻接表的一跳股票查询由此 C++ 内核执行。

## 依赖

- WebAssembly：Emscripten 3.1.74，激活该 SDK 后确保 `em++` 可用。也可设置 `EMXX` 为其绝对路径。
- 原生 CLI：支持 C++17 的 g++ 或 clang++，可设置 `CXX`。
- `json.hpp` 已随源码附带，是 nlohmann/json 3.6.1；头文件保留原作者版权及 MIT 许可。

## 编译与运行

```bash
sh build.sh wasm
sh build.sh native
printf '%s\n' '{"type":"sort","algorithm":"heap","values":[7,11,33,6,1,2],"topK":3}' | ./core-native
```

WebAssembly 输出到相邻的 `engine/core.js` 和 `engine/core.wasm`。原生程序从 stdin 逐行读取 JSON，向 stdout 逐行返回 JSON。浏览器用 `await NativeEngine.run(request)` 调用。

## 接口

- `type:"sort"`，`algorithm:"insert"|"quick"|"heap"|"merge"`，`values:number[]`，可选 `direction:"asc"|"desc"`、`topK:3`、`trace:false`。省略方向时，插入、快排、归并默认升序，堆默认降序；堆默认提取前三项，设置 `topK:values.length` 可完成全量排序，升序使用小根堆、降序使用大根堆。结果 `result` 为原始输入序号，`values` 为排列后的数值；输入、结果和动画帧中的数值始终保留原始正负号，不通过数值取反实现方向。结果附带 `direction`、`task`（`full-sort` 或 `top-k`）、`heapType`、`inputLength` 和 `outputLength`。`comparisons/moves` 按原始代码各算法的计数口径统计，不代表统一定义的底层内存读写次数。
- `type:"search"`，`algorithm:"sequential"|"binary"|"bst"|"btree"|"trie"|"hashLinear"|"hashChain"`，`keys:string[]`、`target:string`。结果包括 `found`、`matches`、`asl`、`comparisons` 与结构/动画数据。
- `type:"bf"`，`text`、`pattern`，可选 `all:true`。BF 按原始实现逐 UTF-8 字节比较；`byteTi/bytePi` 是字节偏移，`ti/pi` 是界面字符位置。比较次数统计字节比较。
- `type:"entity"`，`text`、`rule`。每个 `*` 对应一个 UTF-8 字符，按原始的左右边界规则提取。
- `type:"relation"`，`text`、`entity1`、`entity2`、`rules:[{relation,rules:string[]}]`。每个 entity1 与其后最近的 entity2 配对，中间文字须严格匹配某条规则。
- `type:"neighbors"`，`entities`、`triples`、`entity`。数据格式与 data.js 相同；建正反邻接弧并头插，查找与目标直接相连的股票，再按原定九种属性顺序返回三元组。
- `type:"graphExpand"`，`entities`、`triples`、`entityId`，可选 `hops:0|1|2`（默认 1）、`nodeLimit`（默认 120）、`relations:string[]`。新增 C++ BFS 扩展，沿无向、无权关系图计算指定跳数内的全部实体，再按节点上限返回子图；`reachableCount`、`omittedNodeCount` 给出确切总量和显示省略量。返回原始 `nodeIds/edgeIds/nodes/edges`、BFS 顺序、深度和邻接弧。`complete:true` 表示范围计算已完成，`truncated:true` 表示显示节点受到限制。
- `type:"graphPath"`，`entities`、`triples`、`fromId`、`toId`，可选 `nodeLimit`（默认 2000）、`relations:string[]`。新增 C++ BFS 扩展，以无向关系边数量为距离；结果 `pathNodeIds/pathEdgeIds` 保留原始 ID。`status` 区分 `found`、`not-found`、`unknown-entity`、`limit-reached`；遍历达到上限不宣称不存在路径。自身到自身的距离为 0，未找到时为 -1。关系路径不表示金融因果。

图扩展的实体和关系 ID 必须是非空且唯一的字符串，关系包含 `source/target/relation`；缺失端点的关系会跳过并计入 `invalidEdgeCount`。`nodeLimit` 允许 1 到 10000；省略 `relations` 表示使用全部关系，空数组表示不使用任何关系。`visitedCount`、`expandedCount` 和 `examinedArcs` 分别表示实际发现节点数、检查邻接表的节点数和检查的邻接弧数。原原始 `neighbors` 查询保持原接口及行为。

## 文本轨迹与源码同步

`bf/entity/relation` 在 C++ 中记录真实执行帧，`trace:false` 关闭保存轨迹。可选 `maxFrames` 默认 4000，允许 2 到 12000；超过上限时继续计算完整结果，保留最终 `done`，并返回 `traceTruncated:true`、`totalEvents` 和 `capturedEvents`。顶层 `textChars` 与 `patterns` 提供原文字符及实际模式。每帧的 `pattern`、`ti/pi`、`offset` 用于字符行对齐；`byteTi/bytePi/byteOffset` 保留真正参与 BF 的 UTF-8 字节偏移，不能将一个汉字的三次字节比较显示成三次字符位移。

帧包含 `kind/stage/sourceFocus`、`attempt`、`comparisons`、`matchedRanges` 与累计命中数 `hits`。范围使用字符半开区间 `[start,end)`，另有对应字节边界。实体识别按实际左边界 BF、通配字符推进、右边界检查分阶段记录；只有通配字符推进增加 `wildcardSteps`，不冒充字节比较。关系提取记录两个实体的 BF、多位置匹配、最近后继配对及规则比较。长度不等的规则不发生字节内容比较。新增文本计数来自当前 C++ 仪器化实现，原实体与关系源码没有提供 KCN/RMN 指标。

保留原始实体函数的边界行为：不足指定通配长度时仍可能输出截取到的非空实体，命中帧以 `clippedWildcard` 标明；仅星号规则只提取文本开头一次。关系查找保留每种实体最多 4096 个出现位置和每个 entity1 仅配最近后继 entity2 的规则。动画命中并非前端重新匹配产生。

排序兼容参数 `maxFrames`（2 到 12000）可启用 C++ 流式采样，默认 0 保留原策略。完整执行所有输入和计数，采样保留首末帧；`frame.event` 是原事件编号，`traceEvery` 给出采样间隔，`traceTruncated` 表示轨迹有省略。采样状态用于概览，相邻样本跨过的真实动作不能补造为连续动画。排序、七种查找和文本帧均有 `sourceFocus`；`source-catalog.js` 的 `entry.runtime.stages[key]` 给出真实文件和阶段行范围，并保证该范围包含在本条运行源码片段中。多行阶段范围不宣称精确对应一条机器操作。

## 连续轨迹窗口与原生章节

排序和 `bf/entity/relation` 的动作回放使用 `traceOffset`、`traceLimit`。任一字段存在即启用连续窗口：偏移从 0 开始，长度默认 192，允许 1 到 12000。窗口模式覆盖旧采样策略；`frames` 仅包含所请求的连续原生事件，不强行附加 `init` 或末尾 `done`。`frame.event` 从 1 开始，因此偏移 192 的首帧事件号为 193。同一输入多次调用为无状态完整计算，结果、总计数和每帧计数快照可重复；每次仅保存指定范围的帧。

窗口返回 `traceWindow:true`、`traceContinuity:"contiguous-window"`、`traceEvery:1`、`totalEvents`、`windowStart/windowEnd`（实际 0 基半开范围）、`hasMore`、`hasPrevious`、`requestedOffset` 与 `traceLimit`。偏移达到或超过总事件数时返回空帧，起止均为总事件数。窗口外的事件仍真实执行；完整 `result/comparisons/moves` 是全量结果，回放中的状态和计数应读取当前帧。仅当下一帧事件号等于当前号加 1 时可连续插值；拖动或跳轮属于明确导航跳转。

所有排序调用还返回完整轻量 `chapters`，每条包含 `id/kind/label/sourceFocus/range`、1 基含端点的 `startEvent/endEvent`、0 基半开 `startOffset/endOffset`。`event` 是 `startEvent` 的别名。章节均来自实际算法执行：插入的暂存到归位、快排一次分区、归并一次两段合并、堆的一次建堆调整或一次取顶及后续调整。章节不包含全局 `init/done`，不把整次排序伪称为一轮。最多返回 512 条，并以 `totalChapters/chaptersTruncated` 明示；287 股及 193 日常规输入的全部轮次均可覆盖。界面可按章节完整播放一轮、停下解释，再明确切换到下一轮。

文本旧 `maxFrames` 截断模式保留兼容，返回 `traceContinuity:"prefix-with-terminal"`、`prefixEnd` 和 `terminalEvent`；前缀到终帧之间有未保存事件，不能当作相邻动作播放。连续窗口模式没有这一终帧跳跃。

`elapsedUs` 由 C++ steady_clock 实测，计时范围为原生内核执行，排除输入 JSON 解析和输出序列化。启用动画时会包含构造动画轨迹的成本，结果中的 `timingScope` 有所标识。它不是交易延迟，也不应与不同设备的耗时直接比较。

## 保留的算法细节

- 插入：每项固定暂存和放回各一次搬移，升序时严格大于才后移，降序时严格小于才后移，保持稳定。
- 快排：首项为枢轴，先从右向左扫描，填坑；指针相遇时的自赋值仍计搬移。
- 堆：左右相等选左，暂存记录与优先孩子相等立即停止；大根堆选择较大孩子，小根堆选择较小孩子。动画为暂存、复制补位、写回。取顶和末项补位不计入原始 HeapAdjust 的计数。
- 归并：同值优先取左，写临时区不增加 RMN，写回原数组才增加。
- B 树：三阶；成功 ASL 按访问结点数统计。
- Trie：ASCII 字符索引，图形只输出本次查询路径和相邻分支，计算使用完整树。
- 哈希：`sum(unsigned_char(key[i])*i*i) % 397`，i 从零开始；线性表长 400，拉链采用头插。

排序 `order` 是逻辑槽位，暂存记录对应的空位为 `-1`；`held` 单列暂存项。`actualOrder`、`values` 是实际底层状态，复制期间允许暂时存在重复或旧值。归并回写也是按实际赋值记录。

## 验证

原生测试覆盖空输入、单项、重复值、四种排序、七种查找、汉字 BF、实体及关系提取，共 235 个案例。真实 WebAssembly 对全部 300 个股票英文名分别执行七种成功查找，共 2100 次；各 ASL 与真实比较次数平均值一致。`verification.json` 保存结果。

参考数据 C40、2025-10-17 的 Top3 成交量为 33,372,299、11,232,214、7,777,700，堆内比较 14 次、搬移 17 次。ST 纳川顺序查找比较 199 次，哈希初始地址 246。

方向扩展后，真实 WebAssembly 通过 1,416 个全量排序案例，覆盖全部 55 个行业的成交量、收盘价和涨跌幅，四种算法的升降序，以及全市场、空输入、单项、重复值和负值；另检查 1,674 个动画帧中的原始数值、记录身份及堆性质。默认 C40 Top3 仍为 14 次比较、17 次搬移、40 帧。`sort-direction-verification.json` 保存本次源码及 WASM 的 SHA-256 与验证结果。

`teacher/` 保存上传压缩包内全部 20 个 C++ 原文件，逐字节复制；`teacher/manifest.json` 保存原路径、字节数和 SHA-256。页面的 `source-catalog.js` 同时提供原始完整原文件和实际 `core.cpp` 的逐行片段，并单独标明多跳展开、最短路径为新增扩展。读取模块明确区分原始本地文件流读取与网页预转换数据、C++ JSON 输入接口。

图扩展与源码目录验证通过 1,610 次展开、165 次路径查询及 21,329 帧检查，覆盖全部 1,439 个真实实体、关系筛选、节点上限、断连、缺失 ID、零跳、自身路径和环；原始 C36 一跳查询仍返回 14 只股票、126 条属性三元组。另核对全部 20 个原文件和 46 段运行源码片段，结果见 `graph-catalog-verification.json`。新增图功能编译后曾重新运行排序与七种查找验证，报告中的源码和 WASM 哈希对应当次验证版本。

本次文本轨迹版本与之前 WASM 对照通过 267 个文本案例、9,690 个帧检查、52 个排序回归和 28 个查找回归；包括中文、四字节字符、失配、多命中、空输入与帧截断。另校验 215 个源码阶段范围。`text-verification.json` 保存该次版本哈希与实际 287 股、193 日输入的轨迹大小和运行时间；其他报告保留各自验证版本的哈希。采样上限 240 时，287 股插入排序记录 42,417 个事件、保存 167 帧，193 日归并记录 4,520 个事件、保存 143 帧。

连续窗口版本通过 2,242 次窗口请求、38,975 帧连续性检查、822 个章节首末检查及 48 个旧接口回归。小/中规模分页拼接逐字段等于完整轨迹；真实 287 股插入与 193 日归并的首、中、末窗口保持原结果和计数，分别提供 286、192 个完整章节。文本验证包含单事件分页、中文及四字节字符、通配、多命中和无命中。最新源码/WASM 哈希与每页体积、耗时见 `window-verification.json`；前述历史报告记录各自验证时版本。
