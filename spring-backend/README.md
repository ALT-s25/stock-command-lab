# Spring Boot 本地后端

Java 17+ / Spring Boot 3.5.15 / Maven，内嵌 Tomcat。原有 18 份 C++ 教学源码保留；前端继续使用原生 JavaScript 与 C++ / WebAssembly。

## 构建和启动

在项目目录执行 `mvn -f spring-backend/pom.xml package`。修改网页后也需要构建。
双击 `start.cmd`。启动器会验证本项目的旧进程，按程序包 SHA256 创建 `.local/runtime` 独立副本，更新构建文件不会覆盖正在运行的副本。
网址为 http://127.0.0.1:8766 。使用原有 Windows 加密 AI 密钥；日志为 `.local/spring-时间.log`。

## 数据维护

服务启动时读取随包提供的原始 `stocks.txt` 及 `detail` 行情文件，保留股票原始顺序。网页资料的完整快照用于图表和展示。
修改、删除、恢复与导入保存在 `.local/course/<版本>/state.json`，同时生成该版本的 `new_stocks.txt`；`current` 指向完整提交的版本。先完成两份版本文件，再原子切换指针，避免半保存。
服务端是修改的唯一来源。前端启动时取得修改快照，对市场、查找、排序、图谱和问答统一应用。操作后刷新以重建所有索引；并发旧页面以版本号冲突提示刷新。
旧浏览器数据不会静默覆盖服务端：在市场研究的数据维护中选择“迁移此浏览器的旧修改”，确认后合并。服务端已有记录优先，原 localStorage 保留作为备份。
导入 stocks.txt 支持课程原有 300 个代码，保留配套历史行情。导入文件顺序成为有效顺序；未列出的代码标记为删除，重复和未知代码拒绝整批导入。没有实现任意新股票的行情上传。

## 课程功能接口

- GET `/api/course/state`：修改、历史与版本。
- GET `/api/course/record?pos=1` 或 `?name=乐鑫科技`：完整资料与所有历史行情；pos 从 1 开始。
- POST `/api/course/records/{id}`：`{revision,patch:{company}}` 或 `{revision,patch:{deleted}}`。
- GET `/api/course/export`：下载当前有效记录的 new_stocks.txt。
- POST `/api/course/import`：UTF-8 text/plain，原始股票字段格式。
- POST `/api/course/migrate`：确认后的浏览器旧修改与旧历史迁移。
- POST `/api/course/trie`：英文前缀索引。53 个标准分支（大小写字母、空格），另设 ASCII 标点兼容分支；数据中有 36 个带标点／数字的英文名称，不删除或改写字符。ASL 为原始英文名称长度之和除以股票数。
- POST `/api/course/rules`：Java Unicode BF 匹配。连续 * 各匹配一个汉字，返回全部完整匹配；关系采用任务书四组固定短语。
- GET `/api/ai/status`：AI 配置状态。
- POST `/api/ai/chat`：智能模式调用 DeepSeek，明确区分图谱数据与一般知识。`mode:course` 先检索本地图谱。未命中直接返回固定文本，命中后调用 DeepSeek 依据检索结果生成回答。

## 验证

`node scripts/test-course-algorithms.mjs`：300 英文名的六种 C++ 查找与 ASL、四种课程排序场景、双向图谱与九属性顺序。
`node scripts/test-trades.mjs`：交易算法、树形动画读写、前缀及整数精度。
本轮隔离 Java 服务测试还覆盖维护、导出、导入顺序、重启持久化、迁移、版本冲突、英文 Trie、BF、问答和浏览器页面切换。测试数据不写入真实 `.local/course`。

## 实现边界

英文 Trie 与新增课程 BF 验收入口由 Java 执行；原有中文/代码查询及原教学动画仍保留 C++ 实现。不能把两者混写为全部由原 C++ 文件直接执行。
任务 15/16 的本地 CPU 实现与教学树不是昇腾 NPU 实测。华为平台运行材料需对应本人实际完成结果。

