<div align="center">
  <img src="./build/icon.svg" width="92" alt="小红书运营自动化工坊图标" />

  **简体中文** · [English](./README_EN.md)

  # 小红书运营自动化工坊

  **把散落的业务素材，变成有依据、可审核、可持续复用的小红书内容资产。**

  一款本地优先的桌面工作台，覆盖素材沉淀、事实核对、选题策略、文案修订、双路线配图、终稿避重与 AI 自动化视频剪辑。

  [![Version](https://img.shields.io/badge/version-2.3.0-2563eb?style=flat-square)](./package.json)
  [![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
  [![Electron](https://img.shields.io/badge/Electron-45-47848f?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
  [![Windows build](https://img.shields.io/badge/Windows-build-0078d4?style=flat-square&logo=windows&logoColor=white)](./.github/workflows/build-windows.yml)
  ![Local first](https://img.shields.io/badge/data-local--first-16a34a?style=flat-square)

  [快速开始](#快速开始) · [产品理念](#产品理念) · [素材管理](#一先把素材变成资产) · [生成流程](#二再用一条可回溯的流程完成创作) · [AI 视频剪辑](#三ai-自动化视频剪辑) · [开发说明](#开发说明)
</div>

<br />

<div align="center">
  <img src="./docs/readme/workflow-06-real-photo-images.webp" width="100%" alt="小红书运营自动化工坊使用业务实拍图一键生成宣传套图" />
  <br />
  <sub>实拍图一键策划生成：系统围绕已确认文案自动选图、分组和排版，并保留手动编辑与 AI 装饰入口。</sub>
</div>

## 快速开始

第一次使用，按这条路线走：**打开软件 → 配置 AI → 建好素材库 → 生成第一篇文案**。先准备一份业务介绍就能开始，其他素材可以逐步补充。

### 1. 下载并打开软件

Windows 用户前往 [下载页面（Releases）](https://github.com/qfzhao670/xhs-ads-agent/releases/latest)，展开 **Assets**，下载名称含 `Setup`、以 `.exe` 结尾的安装包，安装后打开即可。安装包无需另装 Node.js。

macOS / Linux 用户或开发者可按下方的 [源码运行](#源码运行) 启动。

### 2. 申请阿里云 API Key，并填入设置

**API Key 可以理解为软件调用 AI 的通行证。** 下面以阿里云百炼的**华北2（北京）**地域为例。

1. **注册账号、开通服务**：打开 [阿里云百炼控制台](https://bailian.console.aliyun.com/)，注册或登录阿里云账号，按提示完成实名认证。满足条件后，首次进入会自动开通百炼服务，见 [官方开通说明](https://help.aliyun.com/zh/model-studio/faq-about-alibaba-cloud-model-studio)。
2. **创建密钥**：进入 [北京地域的 API Key 页面](https://bailian.console.aliyun.com/cn-beijing/model/settings/api-key)，点击「创建 API Key」，个人使用可选择自己的主账号和「默认业务空间」。这里申请的是百炼模型 API Key。
3. **复制保存**：创建后立即复制完整 Key，新版密钥关闭弹窗后无法再查看全文。具体入口与操作见 [官方 API Key 教程](https://help.aliyun.com/zh/model-studio/get-api-key)。

回到软件，打开「设置 → 文案与视觉理解模型」，按下表填写：

| 设置项 | 填什么                                                 | 用来做什么 |
| --- |-----------------------------------------------------| --- |
| 接口地址 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | 连接北京地域的百炼服务 |
| API Key | 刚才复制的完整 Key                                         | 授权软件调用模型 |
| 文案模型 | `qwen3.8-max`                                       | 整理事实、策划选题和写文案 |
| 视觉理解 / OCR 模型 | `qwen3.8-max`                                     | 识别图片中的文字、分析图片内容 |

以上配置对应官方的 [接口配置说明](https://help.aliyun.com/zh/model-studio/get-api-key) 和 [视觉模型说明](https://help.aliyun.com/zh/model-studio/qwen3-vl-plus)。**先试文案时，关闭下方「图片模型」开关，再点击「保存全部设置」**；需要 AI 配图时再展开下面的配置。

<details>
<summary><b>可选：开启 AI 配图</b></summary>

在「设置 → 图片模型」打开开关，填写后点击「保存全部设置」：

| 设置项 | 填什么 |
| --- | --- |
| 接入协议 | `DashScope 同步（官方推荐）` |
| 接口地址 | `https://dashscope.aliyuncs.com/api/v1` |
| API Key | 再粘贴一次同一把北京地域的百炼 Key |
| 模型名称 | `qwen-image-3.0-pro` |
| 输出尺寸 | `1080 × 1440（推荐）` |

此配置用于 AI 套图和实拍图的 AI 装饰；模型、接口地址、Key 必须属于同一地域。百炼也支持业务空间专属域名，详见 [官方图片模型文档](https://help.aliyun.com/zh/model-studio/qwen-image-generation-and-editing-api-reference)。

</details>

模型调用按使用量计费，免费额度与价格以 [百炼计费说明](https://help.aliyun.com/zh/model-studio/model-pricing) 和控制台为准。Key 请自行保管，不要放进素材文件或公开截图。

### 3. 创建项目，搭好素材库

点击「选择项目文件夹」，选择一个空文件夹并按提示创建项目，例如「我的咖啡店」。**一个项目对应一个业务或品牌**，素材和生成记录都会保存在这个文件夹里；下次直接打开它就能继续。

进入「素材管理」，按页面**上方业务资料、下方分类素材**的顺序准备。它们分别告诉 AI：**业务是什么、文章怎么写、图片怎么做**。

| 放在哪里 | 告诉 AI 什么 | 新手先准备什么 |
| --- | --- | --- |
| **业务原始素材（必需）** | 你的业务有哪些真实信息 | 一份业务介绍，写清产品或服务、适合谁、价格、时间、地点、服务范围。未知信息留空。 |
| **关键词（可后补）** | 用户会搜什么 | 几个与业务相关的搜索词，例如「杭州咖啡店」「周末探店」。 |
| **参考文案（可后补）** | 希望怎么组织和表达 | 几篇喜欢的同类笔记，填入标题、正文和话题，供模型参考结构与语气。 |
| **合规准则（建议先加）** | 有哪些话不能说 | 例如「不承诺未提供的服务」「价格以当期菜单为准」，并补充替代表达。 |
| **小红书图片（做 AI 套图时需要）** | 希望图片是什么风格 | 喜欢的封面和内容页样本，分别点击「上传封面」「上传内容页」。 |
| **业务实拍（做实拍宣传图时需要）** | 有哪些真实照片可用 | 自己的门店、产品、活动照片，点击「上传业务实拍」。 |

**先完成上方的业务原始素材：**把业务介绍保存为 `.md` 文件（Markdown，普通文字即可），点击「导入 Markdown」。可照着下面的提纲填写：

```text
业务名称：
产品或服务：
适合人群：
价格及包含内容：
时间、地点、预约方式：
服务范围与不包含的内容：
```

已有宣传图片，也可以拖入上方上传区，点击「开始提取」。PDF 需要模型接口支持文件输入；若提示不支持，可先将 PDF 转成图片再提取，或整理成 `.md` 导入。导入或重新提取会替换当前业务原始素材，多份资料请先合并或一起提取。

**再补充下方的分类素材：**关键词、参考文案、合规准则都可以点「新增」，量多时按「下载模板 → 填写 Excel → 批量导入」操作。保留要使用的条目为「生效」；图片上传后，等自动分析完成再去生成。

记住：**参考文案学写法，小红书图片学版式，业务原始素材提供事实，业务实拍提供真实画面。** 例如，别家笔记里的价格不能当作自己的价格，别家的门店照片也不能放进业务实拍。

### 4. 生成第一篇，再逐步完善

点击「前往文案生成」，按页面步骤操作：

1. **确认素材、核对事实**：点击「开始提取」，检查价格、日期等；有冲突时填写正确口径后重新提取。
2. **选择模式和选题**：产品介绍选「显式宣传」，经验分享选「生活化种草」；第一次先选一个选题生成文案。
3. **审核文案**：直接编辑，或告诉 AI 怎么改，满意后点击「确认文案」。
4. **配图并入库**：可选 AI 套图、实拍宣传图，也可先跳过配图；最后点击「确认入库」，下一轮选题会参考已入库内容避重。

看到第一篇内容进入终稿内容库，就完成了第一次使用。之后逐步补充关键词、参考文案和图片，继续复用这个项目即可。视频制作另见 [AI 自动化视频剪辑](#三ai-自动化视频剪辑)。

> [!IMPORTANT]
> 项目文件和 API Key 保存在本机；调用文案、OCR、视觉理解或图片模型时，当次任务需要的文本或图片会发送给你配置的模型服务商。视频 AI 分析与精修也会发送抽取的画面帧及相关文本，视频剪辑与合成在本机执行。请根据数据敏感级别选择合适的接口。

## 产品理念

通用 AI 对话擅长“写一篇”，却很难管理长期内容生产：业务资料散落、事实口径互相冲突、参考内容不可追溯，生成过的选题下一轮还会重复。

小红书运营自动化工坊把一次性对话变成一个持续积累的本地项目：

| 从 | 到 |
| --- | --- |
| 把所有资料一次性塞进提示词 | 将业务事实、关键词、参考文案、合规规则和图片分层管理 |
| 直接让模型开始写 | 先提取事实、处理冲突，再进入选题和创作 |
| 一篇笔记承担所有卖点 | 用微选题拆出多个清晰、互不重复的内容方向 |
| 文案与配图各自为战 | 让配图只服务于已经确认的文案与策略 |
| 生成完成就散落在聊天记录里 | 将终稿、版本、图片和策略统一入库，参与后续避重 |

> [!NOTE]
> “生活化种草”指更原生、更有独立内容价值的表达方式，不代表伪装普通用户或规避商业标识。产品仍要求内容以已确认事实为边界，并支持维护项目自己的合规准则。

## 一、先把素材变成资产

每个项目都拥有独立素材库。生成时只读取当前启用的内容，关闭“生效”即可暂时排除某条资产，无需删除。

> 下方产品截图统一采用双栏尺寸；点击任意截图可查看清晰原图。

| 资产 | 在生成中的作用 |
| --- | --- |
| **业务原始素材** | 作为事实来源，可直接导入 Markdown，也可从 PDF 或图片中提取。 |
| **关键词** | 管理核心词、长尾词、意图标签与建议槽位，帮助模型自然组织搜索表达。 |
| **参考文案** | 沉淀高表现内容的标题、正文和话题标签，提供结构与表达参考。 |
| **合规准则** | 维护禁用表达、风险类型、判定依据、处理方式与替代写法。 |
| **小红书图片** | 保存封面和内容页样本；自动提取视觉标签，供 AI 套图匹配参考。 |
| **业务实拍** | 客观分析现场照片的画面内容，生成宣传图时再按当前文案选图。 |

### 文案资产：可维护、可迁移

关键词、参考文案和合规准则均支持手动编辑、Excel 模板批量导入以及完整导出。

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/assets-keywords.webp"><img src="./docs/readme/assets-keywords.webp" width="100%" alt="关键词资产库" /></a>
      <p align="center"><b>关键词库</b><br /><sub>维护分类、词性、用户意图与建议用法</sub></p>
    </td>
    <td width="50%">
      <a href="./docs/readme/assets-copy-references.webp"><img src="./docs/readme/assets-copy-references.webp" width="100%" alt="高表现参考文案库" /></a>
      <p align="center"><b>参考文案库</b><br /><sub>沉淀标题、正文和话题标签，支持按需启用</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="./docs/readme/assets-compliance.webp"><img src="./docs/readme/assets-compliance.webp" width="100%" alt="项目合规准则库" /></a>
      <p align="center"><b>合规准则库</b><br /><sub>明确风险类型、判定依据、处理方式与替代表达</sub></p>
    </td>
    <td width="50%" valign="top">
      <p><b>统一的资产管理方式</b></p>
      <ul>
        <li>单条新增或编辑</li>
        <li>Excel 模板批量导入</li>
        <li>完整导出与跨项目迁移</li>
        <li>通过“生效”开关控制本轮是否读取</li>
      </ul>
    </td>
  </tr>
</table>

### 图片资产：参考样本与真实现场分开管理

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/assets-image-references.webp"><img src="./docs/readme/assets-image-references.webp" width="100%" alt="小红书图片参考库" /></a>
      <p align="center"><b>小红书图片参考库</b><br /><sub>学习优秀样本的构图、版式、风格与使用场景</sub></p>
    </td>
    <td width="50%">
      <a href="./docs/readme/assets-real-photos.webp"><img src="./docs/readme/assets-real-photos.webp" width="100%" alt="业务实拍图片库" /></a>
      <p align="center"><b>业务实拍图片库</b><br /><sub>只分析画面可见内容，按文案相关性排序选图</sub></p>
    </td>
  </tr>
</table>

两类图库互不混用：参考图库服务于 AI 图生图，业务实拍图库服务于真实照片排版。它们都支持带原图与完整标签的素材包导入、导出，方便在项目之间迁移。

## 二、再用一条可回溯的流程完成创作

```text
准备素材 → 核对事实 → 选择内容模式 → 选择微选题策略
        → 生成文案 → 审核确认 → 制作配图 → 确认入库
```

流程中的策略、文案修订、配图版本和最终结果都会保留；返回历史生成时，仍可查看当时采用的依据。

### 1. 确认素材，再核对业务事实

开始创作前，系统先检查业务原始素材和当前生效的内容资产。模型只提取素材实际包含的事实；遇到价格、日期、服务范围等冲突口径时，会集中列出并等待人工确认。

<table>
  <tr>
    <td width="50%"><a href="./docs/readme/workflow-01-materials.webp"><img src="./docs/readme/workflow-01-materials.webp" width="100%" alt="确认本轮生成依据" /></a></td>
    <td width="50%"><a href="./docs/readme/workflow-02-fact-check.webp"><img src="./docs/readme/workflow-02-fact-check.webp" width="100%" alt="核对业务事实与冲突口径" /></a></td>
  </tr>
  <tr>
    <td align="center"><b>准备素材</b><br /><sub>确认这轮生成实际读取的资产</sub></td>
    <td align="center"><b>核对事实</b><br /><sub>先统一冲突口径，再继续创作</sub></td>
  </tr>
</table>

事实整理与冲突识别会实时展示进度；开启“思考模式”时，也可以查看模型返回的推理文本。

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/workflow-03-mode.webp"><img src="./docs/readme/workflow-03-mode.webp" width="100%" alt="业务事实整理的实时执行过程" /></a>
      <p align="center"><b>过程可见</b><br /><sub>逐项反馈事实整理与冲突识别进度</sub></p>
    </td>
    <td width="50%" valign="top">
      <p><b>不是黑盒等待</b></p>
      <p>界面会持续显示已经整理的事实、已经发现的冲突和当前执行阶段；开启“思考模式”后，还可展开查看模型返回内容。</p>
    </td>
  </tr>
</table>

### 2. 选择表达模式与微选题

同一份业务资料可以选择两种不同的内容契约：

| 内容模式 | 适合什么内容 | 默认约束 |
| --- | --- | --- |
| **显式宣传** | 产品介绍、活动招募、服务说明与转化内容 | 可以承载更多业务信息，但仍保持单一主线。 |
| **生活化种草** | 场景经验、问题解法、知识内容与轻量业务承接 | 聚焦一个具体问题，先提供独立价值，再自然连接 1–2 个业务点。 |

系统会围绕已确认事实生成 3–5 个微选题，并明确写给谁、解决什么问题、如何承接业务，以及与历史终稿有何不同。可一次选择多个策略，分别生成多篇文案。

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/workflow-04-strategy.webp"><img src="./docs/readme/workflow-04-strategy.webp" width="100%" alt="微选题策略选择页面" /></a>
      <p align="center"><b>微选题策略</b><br /><sub>比较受众、问题、写作角度、业务承接与历史差异</sub></p>
    </td>
    <td width="50%" valign="top">
      <p><b>一轮可以选择多个方向</b></p>
      <ul>
        <li>从完整业务中拆出单一、清晰的小切口</li>
        <li>显示每个策略与历史内容的差异</li>
        <li>为每个选中策略分别追加最高优先级要求</li>
        <li>一次生成多篇互不相同的文案</li>
      </ul>
    </td>
  </tr>
</table>

### 3. 生成文案，保留每一次修订

每篇文案都可以直接编辑，也可以用自然语言提出修改要求。AI 修订会生成新版本而不是覆盖旧稿；如果要求改变了人群、角度或卖点，策略快照也会同步更新。

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/workflow-05-copy-review.webp"><img src="./docs/readme/workflow-05-copy-review.webp" width="100%" alt="小红书文案审核与 AI 修订页面" /></a>
      <p align="center"><b>文案审核与修订</b><br /><sub>直接编辑，或用自然语言生成新版本</sub></p>
    </td>
    <td width="50%" valign="top">
      <p><b>保留每一次有效修改</b></p>
      <ul>
        <li>多篇文案独立审核</li>
        <li>初稿和修订稿随时切换</li>
        <li>新版本不会覆盖旧稿</li>
        <li>确认后的版本才进入配图环节</li>
      </ul>
    </td>
  </tr>
</table>

### 4. 用两条路线完成配图

确认文案后，可任选一种方式制作 3:4 小红书配图，也可以暂时跳过。

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/workflow-06-ai-images.webp"><img src="./docs/readme/workflow-06-ai-images.webp" width="100%" alt="AI 生成完整小红书套图" /></a>
      <p align="center"><b>AI 生成套图</b><br /><sub>拆解翻页节奏，为每页匹配参考样本并生成新画面</sub></p>
    </td>
    <td width="50%">
      <a href="./docs/readme/workflow-06-real-photo-images.webp"><img src="./docs/readme/workflow-06-real-photo-images.webp" width="100%" alt="使用业务实拍图片制作宣传图" /></a>
      <p align="center"><b>实拍宣传图</b><br /><sub>按当前文案智能选图、分组与排版，保留真实业务画面</sub></p>
    </td>
  </tr>
</table>

AI 套图支持逐页导出、换图和按反馈重生成。实拍宣传图同时保留“保底排版”和“AI 装饰”两个版本，还可以手动选择 1–4 张照片、切换版式、调整标题和强调色。

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/workflow-06-real-photo-editor.webp"><img src="./docs/readme/workflow-06-real-photo-editor.webp" width="100%" alt="业务实拍宣传图的手动排版编辑器" /></a>
      <p align="center"><b>实拍图排版编辑器</b><br /><sub>手动换图、切换模板并调整标题与强调色</sub></p>
    </td>
    <td width="50%" valign="top">
      <p><b>自动生成后仍然可控</b></p>
      <ul>
        <li>每页选择 1–4 张业务实拍</li>
        <li>支持单图、对照、分镜等排版</li>
        <li>修改内容会保存为新版本</li>
        <li>可在保底图与 AI 装饰图之间切换</li>
      </ul>
    </td>
  </tr>
</table>

### 5. 确认入库，让下一轮自动避重

“确认文案”只表示该版本可以继续配图；“确认入库”才代表它成为正式内容资产。入库后，核心选题、目标人群、切入问题和业务承接方式会进入同模式的避重范围，图片只作为资产保存，不参与重复判断。

<table>
  <tr>
    <td width="50%">
      <a href="./docs/readme/workflow-07-archive.webp"><img src="./docs/readme/workflow-07-archive.webp" width="100%" alt="小红书文案与配图确认入库页面" /></a>
      <p align="center"><b>确认入库</b><br /><sub>选择最终文案与配图，沉淀为可复用内容资产</sub></p>
    </td>
    <td width="50%" valign="top">
      <p><b>入库才进入避重范围</b></p>
      <ul>
        <li>保存最终文字和选定图片</li>
        <li>记录内容模式与策略快照</li>
        <li>显式宣传与生活化种草分池避重</li>
        <li>图片作为资产保存，不参与重复判断</li>
      </ul>
    </td>
  </tr>
</table>

## 三、AI 自动化视频剪辑

在“宣传视频”中上传实拍视频，AI 会理解画面、选择片段、安排镜头顺序，自动生成第一版粗剪。无需先填写制作要求，也可以独立于图文生成流程使用。

```text
上传视频 → 确认素材 → AI 理解画面 → 自动粗剪与预览
        → 时间线调整 / 导入配乐 → AI 一键精修（可选） → 导出 MP4
```

| 环节 | 能做什么 |
| --- | --- |
| 素材导入与理解 | 支持 MP4、MOV、M4V、WebM、MKV；自动抽帧，分析可见场景、动作、画质与片段使用建议，保留可查看的分析记录。 |
| AI 自动粗剪 | 根据素材内容组织开头、主体和结尾，为每段素材选择有效片段，生成镜头序列与选择理由；时长随内容自然变化。 |
| 时间线编辑 | 调整镜头起止时间、前后顺序或删除片段；视频、附加文字、原声与配乐分轨展示，支持 16:9 横版和 9:16 竖版。 |
| 原声与配乐 | 逐段调节原声音量或静音；导入配乐后可截取、移动、循环、设置淡入淡出，并在保留原声的片段自动降低配乐音量。 |
| AI 一键精修 | 根据画面设计动态艺术字片头、主题文字、转场、镜头运动和轻量调色，生成 1080p 成片；片头文字和样式仍可继续编辑。 |
| 本地工程与导出 | 保存工程、素材和分析缓存，重复导入可复用已有分析；预览确认后导出 MP4，抽帧、剪辑与合成在本机完成。 |

使用时，先选择或打开业务项目，再进入“宣传视频”上传素材并开始剪辑。粗剪完成后可直接导出，也可在时间线上修改并点击“应用修改”更新预览，再执行“AI 一键精修”。素材分析、镜头规划和渲染过程会实时显示进度。

Windows 安装包内置 **FFmpeg（含 ffprobe）**；源码运行及 macOS / Linux 需自行安装。AI 自动粗剪需要配置文字模型、支持图片输入的视觉模型和 API Key。一键精修使用视觉模型分析画面并规划效果。

## 核心能力

| 能力 | 说明 |
| --- | --- |
| 事实驱动 | 从 Markdown、PDF 或图片中提取业务事实，发现冲突后由人工统一口径。 |
| 项目级资产库 | 关键词、参考文案、合规准则和两类图片素材长期积累、按需启用。 |
| 双内容模式 | 显式宣传与生活化种草使用不同的内容约束，并分池进行终稿避重。 |
| 微选题生产 | 从完整业务中拆出可持续生产的小切口，一轮可并行选择多个方向。 |
| 人机协同审稿 | 支持直接编辑、自然语言修订、版本保留与策略快照更新。 |
| 双路线配图 | 既能参考优秀样本生成新套图，也能用业务实拍完成可编辑宣传图。 |
| AI 自动化视频剪辑 | 从实拍素材自动生成粗剪，支持时间线调整、配乐混音、AI 视觉精修与 MP4 导出。 |
| 本地优先 | 项目资产以 JSON、Markdown 和图片文件保存在用户选择的文件夹中。 |

## 本地项目结构

每个业务项目都是一个普通文件夹，不依赖远程数据库：

```text
你的项目/
├── 小红书运营工坊.json
├── 业务原始素材.md
├── 项目数据/
│   ├── 关键词库.json
│   ├── 高表现参考文案库.json
│   ├── 合规性准则.json
│   ├── 小红书图片参考库.json
│   ├── 小红书图片参考库/
│   ├── 业务实拍图库.json
│   ├── 业务实拍图库/
│   └── 终稿内容库.json
├── 生成结果/
│   ├── 业务事实.md
│   ├── 配图记录.json
│   └── 文案、策略、图片与历史版本…
└── 宣传视频/
    ├── 素材库/               # 视频素材、抽帧与 AI 分析缓存
    └── <视频工程 ID>/        # 工程配置、预览与渲染文件
```

项目文件可以正常备份、同步，或加入你自己的版本管理流程。

## 开发说明

### 源码运行

支持 macOS、Windows 和 Linux，需要先安装 Git、Node.js 22 或更高版本及 npm。

```bash
git clone https://github.com/qfzhao670/xhs-ads-agent.git
cd xhs-ads-agent
npm ci
npm run dev
```

启动后按 [快速开始](#快速开始) 配置模型并创建项目。如需视频剪辑，源码运行、旧版安装包及 macOS / Linux 需自行安装 FFmpeg，确保 `ffmpeg` 和 `ffprobe` 可在终端运行（macOS 也会检测 Homebrew 常用安装路径）；Windows 新安装包已内置。

### 模型接口要求

| 用途 | 要求 |
| --- | --- |
| 文案生成与修订 | Chat Completions 兼容接口；模型需能稳定返回结构化 JSON。 |
| PDF / 图片素材提取 | 支持图片理解的视觉模型；PDF 还需接口支持文件输入。 |
| 两类图片自动打标 | 支持图片输入的视觉理解模型。 |
| AI 套图与实拍 AI 装饰（可选） | 支持图生图的图片模型；内置 DashScope Qwen Image 与 OpenAI 兼容协议配置。 |
| AI 视频粗剪与精修（可选） | 复用文字模型与视觉理解模型配置，使用 Chat Completions 兼容接口并返回结构化 JSON；视觉模型需支持图片输入。 |

### 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 同时启动 Vite 与 Electron 开发环境。 |
| `npm run check` | 执行 TypeScript 检查并构建前端。 |
| `npm test` | 运行 Electron 主进程的 Node.js 单元测试。 |
| `npm run package` | 构建当前平台未封装的应用目录。 |
| `npm run dist` | 构建当前平台安装包。 |
| `npm run dist:win` | 构建 Windows x64 NSIS 安装包。 |

### 技术栈

- React + TypeScript + Vite
- Electron + context-isolated preload bridge
- 本地 JSON、Markdown 与图片文件
- OpenAI 兼容的文案及视觉模型接口
- DashScope / OpenAI 兼容的图片生成接口
- FFmpeg / ffprobe 本地视频处理与音频混音

Windows 安装包可通过 GitHub Actions 手动构建，也可在推送 `v*` 标签时自动发布到 GitHub Releases。完整步骤见 [命令行打包说明](./docs/命令行打包说明.md)。

## 常见问题

<details>
<summary><b>为什么必须先核对事实？</b></summary>
<br />

同一批资料中经常同时存在旧价格、新价格、不同活动日期或不同服务范围。先确认口径，可以避免模型把互相冲突的信息拼进同一篇内容。

</details>

<details>
<summary><b>为什么 AI 套图按钮不可用？</b></summary>
<br />

AI 套图需要至少一张已完成视觉打标的样本。请先到“素材管理 → 小红书图片”上传封面或内容页参考图。

</details>

<details>
<summary><b>为什么实拍宣传图按钮不可用？</b></summary>
<br />

请先到“素材管理 → 业务实拍”上传真实照片，并等待客观画面分析完成。实拍素材不会被当作 AI 参考图使用。

</details>

<details>
<summary><b>图片生成中断后需要全部重来吗？</b></summary>
<br />

不需要。套图任务会保留已完成页面，再次继续时从未完成的位置恢复。

</details>
