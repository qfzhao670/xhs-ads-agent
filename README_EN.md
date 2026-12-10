<div align="center">
  <img src="./build/icon.svg" width="96" alt="Rednote Copy Workshop icon" />

  [简体中文](./README.md) | **English**

  # Rednote Copy Workshop

  **A local-first, fact-driven desktop workspace for producing RedNote content**

  Manage the complete content workflow—from source materials, fact verification, and micro-topic strategy to copy review, image generation, final archiving, and AI video editing—with a traceable process.

  [![Version](https://img.shields.io/badge/version-2.2.0-2563eb?style=flat-square)](./package.json)
  [![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
  [![Electron](https://img.shields.io/badge/Electron-45-47848f?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
  [![Windows build](https://img.shields.io/badge/Windows-build-0078d4?style=flat-square&logo=windows&logoColor=white)](./.github/workflows/build-windows.yml)
  ![Local first](https://img.shields.io/badge/data-local--first-16a34a?style=flat-square)

  [Quick Start](#quick-start) • [Highlights](#highlights) • [Product Tour](#product-tour) • [AI Video Editing](#ai-video-editing) • [Workflow](#workflow) • [Development](#development-and-packaging)
</div>

<br />

<div align="center">
  <img src="./docs/images/00-generated-gallery.webp" width="100%" alt="Generated image set and page-by-page management in Rednote Copy Workshop" />
  <br />
  <sub>Captured from the running desktop application. The interface has not been redrawn with AI.</sub>
</div>

## Quick start

Start here: **Open the app → Configure AI → Set up your asset library → Generate your first post**. A short business description is enough to begin; you can add other materials over time. Chinese button labels are included below to help you find them in the app.

### 1. Download and open the app

On Windows, visit the [download page (Releases)](https://github.com/qfzhao670/xhs-ads-agent/releases/latest), expand **Assets**, and download the installer with `Setup` in its name and an `.exe` extension. Install it and open the app. No separate Node.js installation is needed.

On macOS / Linux, or for development, follow [Run from source](#run-from-source) below.

### 2. Create an Alibaba Cloud API key and configure the app

**An API key lets the app use your AI service account.** This example uses Alibaba Cloud Model Studio (百炼) in the **China (Beijing) / 华北2（北京）** region.

1. **Register and activate the service:** Open the [Model Studio console](https://bailian.console.aliyun.com/), register or sign in to Alibaba Cloud, and complete identity verification as prompted. The service activates automatically once the requirements are met; see the [official activation guide](https://help.aliyun.com/zh/model-studio/faq-about-alibaba-cloud-model-studio).
2. **Create a key:** Open the [Beijing API Key page](https://bailian.console.aliyun.com/cn-beijing/model/settings/api-key) and click **创建 API Key** (Create API Key). For personal use, select your main account and **默认业务空间** (Default Workspace). This creates a Model Studio API key.
3. **Copy and save it:** Copy the full key immediately. New keys cannot be viewed in full after you close the dialog. See the [official API key tutorial](https://help.aliyun.com/zh/model-studio/get-api-key) for details.

In the app, open **设置 → 文案与视觉理解模型** (Settings → Copywriting and Vision Models) and enter:

| Setting | Value | Purpose |
| --- | --- | --- |
| 接口地址 — API endpoint | `https://dashscope.aliyuncs.com/compatible-mode/v1` | Connect to Model Studio in Beijing |
| API Key | The full key you just copied | Authorize model requests |
| 文案模型 — Copywriting model | `qwen3.8-max` | Extract facts, plan topics, and write posts |
| 视觉理解 / OCR 模型 — Vision / OCR model | `qwen3.8-max` | Read text in images and analyze their contents |

For background, see the official [connection setup](https://help.aliyun.com/zh/model-studio/get-api-key) and [vision-model guide](https://help.aliyun.com/zh/model-studio/qwen3-vl-plus). **To try copywriting first, turn off 图片模型 (Image Model), then click 保存全部设置 (Save All Settings).** Expand the optional setup below when you need AI images.

<details>
<summary><b>Optional: enable AI images</b></summary>

Under **设置 → 图片模型** (Settings → Image Model), turn on the switch, enter these values, and click **保存全部设置** (Save All Settings):

| Setting | Value |
| --- | --- |
| 接入协议 — Protocol | `DashScope 同步（官方推荐）` — DashScope synchronous |
| 接口地址 — API endpoint | `https://dashscope.aliyuncs.com/api/v1` |
| API Key | Paste the same Beijing Model Studio key again |
| 模型名称 — Model name | `qwen-image-3.0-pro` |
| 输出尺寸 — Output size | `1080 × 1440（推荐）` — Recommended |

This enables AI image sets and AI decoration for real-photo layouts. The model, endpoint, and key must belong to the same region. Model Studio also supports workspace-specific domains; see the [official image-model documentation](https://help.aliyun.com/zh/model-studio/qwen-image-generation-and-editing-api-reference).

</details>

Model requests are billed by usage. Check the [Model Studio pricing guide](https://help.aliyun.com/zh/model-studio/model-pricing) and your console for prices and free allowances. Keep your key private; do not include it in source materials or public screenshots.

### 3. Create a project and build your asset library

Click **选择项目文件夹** (Choose Project Folder), select an empty folder, and follow the prompts to create a project, such as “My Coffee Shop.” **Use one project per business or brand.** Its materials and generation history stay in that folder; open the same folder next time to continue.

Open **素材管理** (Asset Management). Start with **business source materials at the top**, then add **categorized assets below**. Together, they tell AI **what your business offers, how to write, and how to create the images**.

| Where to put it | What it tells AI | What to add first |
| --- | --- | --- |
| **业务原始素材 — Business source materials (required)** | The facts about your business | A description of your products or services, audience, prices, dates, location, and service scope. Leave unknown details blank. |
| **关键词 — Keywords (add later)** | What readers search for | A few relevant search terms, such as “Hangzhou coffee shops” or “weekend café visits.” |
| **参考文案 — Reference posts (add later)** | How to structure and phrase the post | A few posts you like from the same category: title, body, and hashtags, as examples of structure and tone. |
| **合规准则 — Compliance rules (recommended early)** | Which claims to avoid | Rules such as “Do not promise services we do not offer” or “Use current menu prices,” with alternative wording. |
| **小红书图片 — RedNote images (needed for AI image sets)** | The visual style you want | Cover and content-page examples. Use **上传封面** (Upload Covers) and **上传内容页** (Upload Content Pages). |
| **业务实拍 — Real business photos (needed for real-photo layouts)** | Which real photos it can use | Your own store, product, or event photos. Click **上传业务实拍** (Upload Business Photos). |

**First, add the business source materials:** Save your business description as an `.md` file (Markdown; plain text is fine), then click **导入 Markdown** (Import Markdown). You can use this outline:

```text
Business name:
Products or services:
Target audience:
Prices and what is included:
Dates, location, and how to book:
Service scope and exclusions:
```

You can also drag promotional images into the upload area and click **开始提取** (Start Extraction). PDFs require file-input support from the model endpoint. If unsupported, convert the PDF to images first or prepare an `.md` file. Importing or extracting again replaces the current business source materials, so combine multiple documents or extract them together.

**Next, add categorized assets:** Use **新增** (Add) for individual keywords, reference posts, or rules. For larger batches, use **下载模板 → fill in the Excel template → 批量导入** (Download Template → Batch Import). Keep the entries you want to use set to **生效** (Enabled). After uploading images, wait for automatic analysis to finish before generating content.

Remember: **Reference posts guide the writing; RedNote images guide the layout; source materials supply facts; business photos supply real visuals.** Another café's prices are not your prices, and its store photos do not belong in your business-photo library.

### 4. Generate your first post, then improve your library

Click **前往文案生成** (Go to Copy Generation) and follow the on-screen steps:

1. **Confirm materials and verify facts:** Click **开始提取** (Start Extraction), check prices and dates, and resolve any conflicting information before extracting again.
2. **Choose a mode and topic:** Use **显式宣传** (Explicit Promotion) for product introductions or **生活化种草** (Native Lifestyle Content) for useful experience-based posts. Start with one topic and generate the copy.
3. **Review the copy:** Edit it directly or tell AI what to change. When satisfied, click **确认文案** (Confirm Copy).
4. **Create images and archive:** Choose an AI image set or a real-photo layout, or skip images for now. Click **确认入库** (Confirm and Archive) so future topic planning can avoid repeating this post.

Once the post appears in the final content library, you have completed your first run. Keep adding keywords, reference posts, and images to the same project as you work. For video creation, see [AI video editing](#ai-video-editing).

> [!IMPORTANT]
> Project files and API keys are stored locally; keys stay in the app's local data directory, outside project folders. When you invoke a copywriting, OCR, vision, or image model, the text or images needed for that task are sent to your configured provider. AI video analysis and polish also send extracted frames and related text; video editing and compositing run locally. Choose an endpoint appropriate for the sensitivity of your data.

## Why this tool exists

General-purpose AI chat can easily turn “write a RedNote post” into a one-off conversation: source materials are scattered, facts conflict, references cannot be traced, and every new post starts from scratch.

Rednote Copy Workshop turns content production into a reusable local project:

- Extract and confirm business facts from source materials before writing.
- Keep keywords, reference posts, compliance rules, and image samples inside the project for long-term reuse.
- Preserve strategies, revisions, images, and final drafts without overwriting earlier generations.
- Maintain separate archives for explicit promotion and native lifestyle content, with automatic topic deduplication within each mode.

## Highlights

| Capability | Description |
| --- | --- |
| Facts first | Extract business facts from Markdown, PDFs, or images; flag conflicting claims and resolve them before writing. |
| Two content contracts | Use **explicit promotion** to explain an offering clearly, or **native lifestyle content** to solve one concrete reader problem before introducing the business naturally. |
| Micro-topic strategies | Generate 3–5 focused angles at a time, select multiple strategies, and add high-priority instructions to each post. |
| Human-in-the-loop review | Edit directly on the canvas or request a revision in natural language; every version is retained. |
| Reusable content assets | Maintain keywords, compliance rules, and high-performing reference posts manually or through Excel import and export. |
| Reference-driven visuals | Tag strong visual samples, select references for every page, and generate traceable 3:4 RedNote image sets with version history. |
| AI video editing | Turn footage into an automatic rough cut, adjust the timeline and audio, apply AI visual polish, and export an MP4. |
| Local project storage | Keep business materials, JSON assets, Markdown drafts, and images in a folder you control. |

## Product tour

<table>
  <tr>
    <td width="50%">
      <img src="./docs/images/04-copy-review.webp" alt="Copy review and revision screen" />
      <p align="center"><b>Copy review</b><br /><sub>Manual editing, AI revisions, multiple drafts, and version confirmation</sub></p>
    </td>
    <td width="50%">
      <img src="./docs/images/01-asset-library.webp" alt="Content asset management screen" />
      <p align="center"><b>Asset management</b><br /><sub>Source materials, keywords, reference posts, and compliance rules</sub></p>
    </td>
  </tr>
</table>

### Resolve conflicting facts before writing

The model gathers conflicting claims from the source materials in one place. It rebuilds the final fact set only after a human confirms standards such as accommodation, schedules, pricing, or target audience.

<img src="./docs/images/02-fact-check.webp" width="100%" alt="Business fact conflict review screen" />

### Generate a complete image set from approved copy

The image workspace plans 4–6 vertical 3:4 pages and matches reference samples to the cover and each content page. Every page can be exported, regenerated, or revised with targeted feedback.

<img src="./docs/images/05-image-studio.webp" width="100%" alt="RedNote image set generation workspace" />

> [!NOTE]
> All images above are real product screenshots. They were only cropped, resized, and compressed as WebP files.

## AI video editing

Open **宣传视频** (Promotional Video) to upload footage and let AI analyze the visuals, select useful segments, and arrange a first cut. No production brief is required, and this workflow can be used independently of copy and image generation.

```text
Upload footage → Confirm materials → Analyze frames → Generate rough cut and preview
               → Adjust timeline / Add music → Apply AI polish (optional) → Export MP4
```

| Stage | Capabilities |
| --- | --- |
| Import and analysis | Accept MP4, MOV, M4V, WebM, and MKV files; extract frames and analyze visible scenes, actions, image quality, and suggested usage. Analysis records remain available for review. |
| Automatic rough cut | Organize an opening, body, and ending; select a useful segment from each source and provide shot-selection reasons. Duration follows the available content. |
| Timeline editing | Trim, reorder, or remove shots, with separate tracks for video, additional text, original audio, and music. Switch between 16:9 landscape and 9:16 portrait. |
| Audio and music | Adjust or mute original audio per shot. Import music, trim and position it, loop it, add fades, and lower its volume during shots that retain original audio. |
| AI visual polish | Design animated titles, theme text, transitions, camera motion, and subtle color adjustments, then render a 1080p result. Title text and styles remain editable. |
| Local projects and export | Save projects, footage, and analysis caches; reuse existing analysis when importing the same footage again. Preview the result and export an MP4, with frame extraction, editing, and compositing performed locally. |

Choose or open a business project, enter **宣传视频**, upload footage, and start editing. After the rough cut, export directly or adjust the timeline and click **应用修改** (Apply Changes) to refresh the preview before using **AI 一键精修** (AI Polish). The app shows progress during analysis, shot planning, and rendering.

Windows installers bundle **FFmpeg, including ffprobe**. Source builds and macOS / Linux require a local installation. Automatic rough cuts use the configured text model, image-capable vision model, and API key; AI polish uses the vision model to analyze footage and plan visual effects.

## Workflow

```text
Prepare materials → Verify facts → Choose a content mode → Select micro-topic strategies
                  → Generate copy → Review and approve → Create images (optional) → Archive
```

1. **Prepare materials**: Review the source material and currently enabled content assets.
2. **Verify facts**: Extract facts and pause for human resolution when conflicting claims are found.
3. **Choose a content mode**: Select explicit promotion or native lifestyle content, and add instructions for the current generation.
4. **Select strategies**: Choose one or more focused angles and add separate requirements for each post.
5. **Generate copy**: Produce a title, body, and hashtags for every selected strategy.
6. **Review and approve**: Edit directly or request an AI revision, then confirm the preferred version.
7. **Create images**: Generate cover and content pages from approved copy and the reference image library, with page-level regeneration.
8. **Archive**: Save the final text and images; the core strategy enters the deduplication scope for future content in the same mode.

## Project data

Each business project is an ordinary local folder and requires no separate database:

```text
your-project/
├── 小红书运营工坊.json       # Project identity and counters
├── 业务原始素材.md            # Source of truth for fact extraction
├── 项目数据/                  # Project data
│   ├── 关键词库.json          # Keyword library
│   ├── 高表现参考文案库.json  # High-performing reference posts
│   ├── 合规性准则.json        # Compliance rules
│   ├── 小红书图片参考库.json  # Visual reference index
│   └── 终稿内容库.json        # Final content library
├── 生成结果/                  # Facts, strategies, versions, images, and history
└── 宣传视频/                  # Video workspace
    ├── 素材库/               # Footage, extracted frames, and AI analysis caches
    └── <video-project-id>/   # Project settings, previews, and render files
```

These files can be backed up, synchronized, or added to your own version-control workflow.

## Development and packaging

### Run from source

Supported on macOS, Windows, and Linux. Install Git, Node.js 22 or later, and npm first.

```bash
git clone https://github.com/qfzhao670/xhs-ads-agent.git
cd xhs-ads-agent
npm ci
npm run dev
```

After startup, follow [Quick start](#quick-start) to configure models and create a project. For video editing with source runs, older installers, or macOS / Linux, install FFmpeg and make sure `ffmpeg` and `ffprobe` are available in your terminal. On macOS, the app also checks common Homebrew installation paths. New Windows installers bundle these tools.

### Model endpoint requirements

| Purpose | Requirement |
| --- | --- |
| Copywriting and revision | A Chat Completions-compatible endpoint; the model must reliably produce structured JSON. |
| PDF / image extraction | A vision-capable model; PDF extraction also requires file-input support from the configured endpoint. |
| Automatic tagging for both image libraries | A vision model that supports image input. |
| AI image sets and real-photo AI decoration (optional) | An image-to-image model; built-in configuration supports DashScope Qwen Image and OpenAI-compatible protocols. |
| AI video rough cuts and polish (optional) | Reuse the text and vision model settings with Chat Completions-compatible endpoints and structured JSON output; the vision model must support image input. |

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite and Electron together in development mode. |
| `npm run check` | Run TypeScript checks and build the frontend. |
| `npm test` | Run the Electron main-process Node.js unit tests. |
| `npm run package` | Build an unpacked application directory for the current platform. |
| `npm run dist` | Build an installer for the current platform. |
| `npm run dist:win` | Build the Windows x64 NSIS installer. |

### Tech stack

- React + TypeScript + Vite
- Electron with a context-isolated preload bridge
- Local JSON, Markdown, and image files
- OpenAI-compatible copywriting and vision model endpoints
- DashScope / OpenAI-compatible image generation endpoints
- FFmpeg / ffprobe for local video processing and audio mixing

The Windows installer can be built manually in GitHub Actions or published automatically to GitHub Releases when a `v*` tag is pushed. See the [command-line packaging guide](./docs/命令行打包说明.md) for the complete procedure.

## FAQ

<details>
<summary><b>The app says “configure a model first.”</b></summary>

Open **Settings** and confirm that the endpoint, API key, and model name are filled in. OCR and reference-image tagging additionally require a vision model that supports image input.

</details>

<details>
<summary><b>Why is image generation unavailable?</b></summary>

The image-to-image workflow needs at least one usable reference. Upload cover or content-page samples under **Asset Management → RedNote Images**, then wait for visual tagging to finish.

</details>

<details>
<summary><b>`npm run dev` reports that port 5173 is already in use.</b></summary>

Stop any previously started Vite or Electron development process, then run the command again. In development mode, the Electron main process connects to `http://127.0.0.1:5173`.

</details>
