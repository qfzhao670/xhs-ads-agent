# 动态片头资源

`title.js` 使用确定性 Canvas 绘图：给定配置和时间，生成相同的透明帧。
`video-title.cjs` 在 Electron 隔离窗口加载本地字体，逐帧输出 PNG，再由 FFmpeg 合成到视频。新版架构与参考项目见 [VISUAL-DESIGN.md](VISUAL-DESIGN.md)。
不需要外部动画服务或额外 Chromium 安装。新生成方案采用 kinetic / pop / ink / neon / cinema；旧版工程会映射到对应的新风格。修改片头风格会联动全片自动视觉。

随应用打包的原始字体（SIL Open Font License，许可文本随文件提供）：

- Ma Shan Zheng: https://github.com/google/fonts/tree/main/ofl/mashanzheng
- ZCOOL XiaoWei: https://github.com/google/fonts/tree/main/ofl/zcoolxiaowei

精修仅负责视觉包装，不生成配音、配乐或自动修改已有声音。旧版自动生成的 polish-score 轨道在重新精修或渲染时移除，手动添加的音轨保留。

限制：书法动画是字形遮罩揭示，不是逐笔书写；片头默认两秒居中，标注位置由视觉模型选择上/下区域，未进行逐帧人脸追踪。
