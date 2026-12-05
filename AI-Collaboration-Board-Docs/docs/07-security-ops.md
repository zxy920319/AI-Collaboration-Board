# 本地安全、运行与恢复（0.14）

## 1. 安装与本机边界

主交付为下载双击安装器，打包运行时与本地bridge，数据保存在安装目录外的用户数据目录。默认仅回环地址；不自动开放LAN/公网、不要求云注册/支付/托管服务。现有代码未实现安装/业务持久化，本章为开发和发布门槛。

安装器通过短时一次性高熵配对码建立本机owner cookie，配对码不入URL/query或日志，成功即消耗。Host严格校验回环受信端口，Origin严格同源，防DNS rebinding；非受信Origin即使可访问localhost也不能发起业务或provider动作。cookie HttpOnly/SameSite，HTTPS启用Secure；纯回环HTTP不得错误要求浏览器不接受的Secure配置。写入含CSRF及Origin；CORS无通配带凭据，GET不执行模型/业务命令。无静默远程控制入口。

## 2. 身份、凭据与项目隔离

owner session可撤销，闲置7天/绝对30天默认过期。agent token至少256bit，带pepper的HMAC-SHA-256或等价不可逆校验，明文一次显示；prefix用于识别，默认90天可更短。token轮换不改变Agent或assignment；撤销立即阻止后续写入。project grants分别约束read、plan、claim、execution、retro；禁止agent发布Instructions、修改授权或审批自己的工具权限。

Codex/provider/MCP凭据由本机OS凭据库或权限受限secret存储管理，不在浏览器localStorage、URL、聊天、Instructions、任务、审计payload、导出或日志中；认证只通过明确provider原生安全流程，不读取浏览器cookie/凭据。工具manifest和readiness不包含秘密，认证是独立人类授权。关闭owner窗口不代表结束外部AI；停用agent也不自动杀进程/释放任务。

## 3. 内容、文件与适配器

Markdown禁用原始HTML或严格净化；链接只允许http/https和明确内部路由，禁任意javascript/data/file方案；外链noopener。References保存来源与读取条件，不自动抓URL、探测内网或读取任意文件。目录授权来自原生选择器，真实canonical root只在本机受限存储；每次访问重验grant、路径穿越和symlink越界，上传只用随机blob ID而非用户路径。

图片仅JPG/PNG/WebP ≤10MiB，按真实解码校验并限制像素/内存，不信扩展名/MIME声明；去除不必要EXIF，禁SVG/HTML执行；受授权附件GET返回准确Content-Type与nosniff。背景shade0–65，来源/摄影师元数据保存，UI文本与任务正文语言不被语言切换覆写。

bridge仅固定provider适配器与受授权工具同步能力；无任意shell、远程URL抓取或浏览器凭据API。工具仅从manifest明确可信源按锁定版本/checksum同步，变更授权范围需人明确授权，安装不等于允许任意代码执行。provider请求按requestID/thread/expected turn答复，过期审批拒绝。managed单写者不能与Desktop另一写者并发；未知控制能力不得启用。

## 4. 完整备份与逻辑恢复

逻辑导出schema_version=2，精确ExportBundle及集合见OpenAPI；当前领域、修订、完成/ack、层级收口、会话观察、决定/送达、工具、资源及复盘历史均覆盖。manifest逐集合count/SHA-256，附件独立blob校验；SHA-256仅完整性检查不等于签名。无密码/令牌校验值/pepper/cookie/OS凭据/provider认证/真实目录授权。读取导出及凭据响应no-store，context与私有修订private,no-cache，授权后才处理304。

preview/apply只接受空workspace（已初始化owner可存在），JSON≤10MiB；验证版本、必填、枚举、对象总量、所有引用、同项目约束、层级/依赖无环、hash、ID碰撞及附件路径。apply携完整同包及preview_hash再校验，在单事务恢复。大数据集使用本机数据库+附件一致性备份，不把受限逻辑API当无限灾备。旧schema1不静默套用schema2，需显式迁移并生成报告。

schema2当前严格规定54个必填逻辑集合，逐集合manifest完整列出且不自动补缺。旧39集合草案尚未有本机导出实现，不作为可接受包静默转换。表/列覆盖清单必须声明业务投影、派生重建或排除；新增表/列使覆盖回归失败。身份/层级审计及provider effect采用有界字段的严格历史结构，不允许原始record/receipt任意JSON透传。秘密验证值、cookie、真实目录路径、连接能力和原始重放响应必须排除；历史输入校验不注入默认值。历史工具授权仅供追溯，不能因此恢复当前同步权限。

恢复保留历史作者principal historical_only，不导入登录秘密；本地owner为当前身份。active execution→stopped，关联票→blocked/resume_to=todo，未完成票清assignee/session、增epoch/row_version并使context过期，释放claims。所有agent disabled、sessions unbound/inactive/writer_state=none且不恢复有效目录授权；历史thread只供追溯。未决provider请求expired，未决发送unknown/reconcile_first，恢复不自动重发、唤醒或接管聊天。必须人工核对真实代码/provider状态后重新授权、绑定和start。

原生命令审批的导出展示仅保留明确分离的命令字段，不带provider的cwd目录元数据；用户自行写入命令/正文的文字不做猜测性改写。旧审批若只有无法区分目录前缀与用户原文的拼接展示，以EXPORT_SOURCE_REVIEW_REQUIRED拒绝完整导出并保留原记录，不能静默删改。

## 5. 本机灾备、升级与故障

交付经实际执行的SQLite一致性备份/恢复脚本，包含数据库与附件，secret另经安全机制备份。建议每日保留14份加每周4份，可由本机owner选择私有目标；目标RPO≤24小时/RTO≤4小时须演练，不是已达承诺。不得在WAL活跃时只复制主db文件宣称完整；使用受支持一致性备份或安全停机快照。恢复副本验证修订hash、数量、关系、附件、完成证据及上述停用转换，不连接外部provider/部署环境。

DB不可用503；请求超时查同一幂等键。provider超时可能已接受，delivery unknown先对账，禁止盲重试。升级前备份并演练迁移，schema不兼容拒绝ready，不让旧程序写新schema。数据目录外置，卸载给明确保留/删除数据选择；实际删除前显示具体范围，不把卸载等同账号关闭。

## 6. 审计与发布门槛

业务event/修订/completion/幂等历史追加不自动清理；结构化运行日志默认14天，可配，不含正文、cookie、token、连接串或私人路径。应用审计不具备抵抗本机数据库管理员篡改的外部公证能力。安装签名/升级/数据恢复、回环Origin保护、图片限制、凭据排除、provider错request/错turn拒绝、断线unknown对账与单写者均为正式发布必测门槛。未实现项在能力发现中如实禁用，不以原型按钮模拟成功。
