# AI 视觉精修：动态海报合成

入口只有「AI 一键精修」。模型根据实际镜头帧选择整套美术方向、语义分行、关键词、推进方式和转场落点，不再输出强度档位。

## 视觉体系

- kinetic：银蓝立体字、斜切轮廓、青蓝棱镜、扫光与轨道弧线，面向科技与模型。
- pop：荧光黄紫撞色、厚字与弹性拼贴，面向活动与青春场景。
- ink：劲笔书法、朱红与纸金，面向文化主题。
- 片头仍为两秒、画面居中。标题根据语义分成两行，禁止机械切断词语。
- 正片关键词以更短的大字切片进入；片尾延续主视觉。给实景留下无文字的观看时段。
- 镜头边界最多安排三次棱镜斜切或分层快门；编辑镜头后重新计算位置，避让锁定镜头及手动字幕。

## 架构

`video-polish.cjs` 校验模型方案；`video-look.cjs` 生成运镜滤镜、文字片段和衔接事件；`motion-design.js` 按绝对时间绘图，确保拖动与导出一致。`video-title.cjs` 在本地隔离 Electron 窗口逐帧生成透明图层。

所有艺术字与衔接共用一条透明 PNG 编码 MOV 动效轨道，只与原片合成一次。原片裁剪、拼接、动效轨道、画面合成和混音分别缓存。生成 MOV 后释放中间 PNG。人工编辑仍通过现有时间线保存；旧样式保留渲染兼容。

## GitHub 参考与实现边界

研究了以下原项目的实际源码与设计方式：

- [Remotion template-tiktok / Page.tsx](https://github.com/remotion-dev/template-tiktok/blob/main/src/CaptionedVideo/Page.tsx)：尺寸适配、描边与缩放入场、词级时间控制。
- [Motion Canvas / spring.ts](https://github.com/motion-canvas/motion-canvas/blob/main/packages/core/src/tweening/spring.ts)：弹性运动与时间可复现的动画编排。
- [GL Transitions](https://github.com/gl-transitions/gl-transitions)：以归一化进度控制方向遮罩的转场接口。

本项目采用独立实现的 Canvas 动画与 FFmpeg 合成，没有复制上述项目的代码，也没有引入 Remotion/Motion Canvas/GL 的运行时依赖。现有 Electron 环境即可离线绘制。字体继续使用本目录的 OFL 字体及操作系统中文黑体。

## 验证

`npm test` 检查方案限幅、语义分行、锁定镜头、镜头移动后的衔接位置和缓存；`npm run test:polish` 检查各风格横竖屏、动画成片、编辑持久化与失败回滚；`npm run test:look -- <project.json>` 在临时项目中用真实素材渲染并抽取关键帧。添加 `--live` 将调用当前应用配置的视觉模型，仍只写临时项目。
