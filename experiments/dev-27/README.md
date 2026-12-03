# DEV-27 参考资料与受限图片副本

本地业务阶段已取得实际证据，代码未提交；不代表整个产品或发布验收完成。实现 FR-110 / AT-074，依赖 DEV04/06 的本地成果。

资料默认只登记来源、版本定位、出处用途和访问/许可条件。URL 不后台抓取，书籍/模型不自动托管或解析全文；只有明确关联的本项目任务/Spec 将 reference IDs 带入上下文，不成为 Instructions。来源导入 Spec 保留原始粘贴字节和不可变资料快照，仍需显式发布；不同来源与通用草稿分别保存。

本地来源只接受原生授权目录 ID 与相对文件名。真实 Windows 文件句柄检查最终路径并报告大小/修改时间，不复制文件正文；检查状态有时间戳，不保证持续存在。缺失文件先验证最深已存在祖先，越界或悬空 junction 不冒充普通缺失。

图片副本只接受 JPG、静态 PNG、WebP（动画可含最多100帧），每份≤10MiB、总解码像素≤2000万，并发解码2份、处理10秒限额。固定 sharp0.35.6，全帧实际解码；APNG 因当前解码器不能验证所有帧而明确拒绝。保留校验后的原始字节，metadata/hash/BLOB 同一 SQLite 事务提交，副本不可变；读取前核对长度/hash。普通 API 不继承图片上传的10MiB例外。原请求重试先核对同一文件哈希；本机草稿不保存二进制。

迁移22新增资料、关联索引、图片 BLOB 与独立向前活动触发器。迁移1–21未改变，故障回滚/重试验证保留旧数据和校验和。下一迁移须使用23及以后。未来 DEV15/16负责逻辑导出与一致性备份，本票不冒充它们已实现。

| 验证入口 | 实际覆盖 | 证据 |
|---|---|---|
| `node --experimental-strip-types --test apps/api/test/references.test.ts apps/api/test/reference-files.test.ts apps/api/test/reference-context.test.ts apps/api/test/attachments.test.ts` | 项目/角色/撤销、关联、原始来源、上下文、条件分页、32MiB句柄元数据、缺失/越界/悬空链接、真实图片/动画/截断/像素/并发、回滚/重放/完整性、APNG与普通API限制 | `tmp/dev27-review-api-green.log`及最终完整检查 |
| `node experiments/dev-27/verify-ui.mjs` | 10项实际浏览器：引用/书籍、原件来源、原生草稿重启、并发字段合并、坏图片、服务端201后丢响应且同键仅一份副本、分页变化、可用/缺失/撤销本地来源、显式任务/Spec关联、390px | `evidence/ui-results.json`、`references-mobile.png` |
| `node experiments/dev-27/verify-review.mjs` | 5项独立审查回归：通用/A/B草稿隔离、未知请求独占、脏稿归档保护、过期书签恢复、引用变化上下文提示 | `evidence/review-results.json` |
| `npm run check` | 完整API/客户端/桌面测试、类型、构建与124个接口文档一致性 | 最终 `tmp/dev27-final-check.log` |

一次独立审查发现2项P1、5项P2、1项P3；4项后端与5项实际界面失败先复现，再单次修复并通过。没有循环复审。已完成DEV01–14/26、DEV14审查回归及DEV24安全原生API/界面回归；改动后的文档流程另复测。图片 fixture 为本地合成颜色图，未使用用户照片。

交互式目录选择本身仍 **not_run**：`computer-use/SKILL.md` 要求遵守其 `guidance.md`，后者禁止自动化 PowerShell 应用，当前选择器由该宿主承载；没有绕过该限制。界面本地来源场景由可信测试入口创建原生授权后，实际执行文件句柄检查与浏览器操作，不伪称人工选择已执行。独立产品登录、真实模型调用及发布门槛也未由本票替代。

Modern Web Guidance：完整读取 `forms` 和 `validate-input-after-interaction`；采用原生表单/可见标签、显式提交、`:user-invalid` 和保存后再禁用防重复。对应指导：“Client-side validation is for User Experience; Server-side validation is for Security.”
