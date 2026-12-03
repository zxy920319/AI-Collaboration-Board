# DEV-29 跨层需关注与手机直达

用户持续授权自主开发，沿用当前 SQLite/薄任务索引、普通浏览器本地刷新与原生决定恢复，不再询问是否继续。DEV25已有真实本地状态/恢复证据，live provider验收继续独立保留not_run。

目的：用户在当前项目树范围找到真正有问题的原始子卡，看到具体祖先路径，直达已有对话/审批/文件/恢复入口；回退保留筛选、状态页、滚动与草稿。统计按实际有问题ticket ID去重，祖先承载提示和多原因不重复计数，列数继续只数当前直接卡。

方案：不把后代混进当前三栏，不复制持久attention字段为另一套状态；采用服务端只读派生关注索引 + 原树的祖先承载标记 + 有界匹配清单。相比只在前端扫描卡片attention，该方案可纳入决定/outbox、原始问题、连接与Reference观察，同时权限/分页在服务端统一。

来源：ticket.attention、blocked原始状态、最新版已保存未accepted决定、pending provider_request（用原conversation_turn绑定ticket）、managed session连接/auth/目录问题、显式已观察missing/revoked本地Reference（显式任务/祖先/已发布Spec关联）。仅本机DB读，不访问网络、provider、文件内容或自动重新探测资源。unknown/failed/saved决定都需关注；accepted仅清除相应送达原因，其他原因独立保留。多条原因折叠在一个task匹配记录中。

范围：项目、分类后代、parent任务后代；排除取消/归档祖先范围。过滤只改变读视图。服务端返回去重total、各原因计数、当前直接卡carrier问题数及有界匹配页，祖先仅标carrier不算额外task。分页版本覆盖派生状态，即使effect状态变化未改ticket ETag也会失效旧游标。索引只读 owner，不能泄漏其他项目/凭据或Agent私有访问差异。迁移24仅增加native-effect派生索引，1–23冻结，失败回滚/重试验证。

界面：当前工作范围新增“需关注”筛选和原因，祖先卡上显示后代数量与直达匹配入口；匹配列表含完整祖先/分类路径和具体原因按钮。390px显示To do/In progress/Done单状态切换及各自直接卡数，关注数量单独说明。普通轮询保留正在阅读的匹配页、输入焦点和草稿。直达链接携安全同项目return位置，浏览器历史/state记录滚动，显式返回恢复原视图；不自动切换负责人/任务进度、不执行重试/审批/资源检查。

证据：真实嵌套孙卡多问题、范围权限/归档/取消、ID去重、列数、effectaccepted后独立原因、原始request映射、missing资源、分页与状态变化API；实际Edge390px直达处理与返回、滚动/原生草稿保留；原生live provider仍not_run，不借用凭据或推定发布通过。
