import { useState } from 'react'
import { Check, Clapperboard, Film, Layers3, ScanEye, Sparkles } from 'lucide-react'
import './video-processing.css'

const steps = ['整理素材', '扫描画面', '理解内容', '规划剪辑', '制作预览']
const stepFor = (phase?: string) => ({ importing: 0, selected: 0, extracting: 1, analyzing: 2, planning: 3, rendering: 4, compositing: 4, done: 4 }[phase || 'importing'] ?? 0)
const seconds = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n % 60)).padStart(2, '0')}`

export default function VideoProcessing({ progress, history }: { progress: VideoProgress | null; history: VideoProgress[] }) {
  const [selectedFrame, setSelectedFrame] = useState('')
  const active = stepFor(progress?.phase)
  const frameMap = new Map<string, VideoProgress>()
  const shotMap = new Map<number, VideoProgressShot>()
  const sources = new Map<string, VideoProgress>()
  const rendered = new Set<number>()
  for (const event of history) {
    if (event.kind === 'frame-queued' || event.kind === 'frame-done') frameMap.set(`${event.sourceId || event.sourceHash || event.sourceName}:${event.frameIndex}`, event)
    if (event.kind === 'plan-shot' && event.shotIndex !== undefined && event.shot) shotMap.set(event.shotIndex, event.shot)
    if (event.kind === 'planning-source' && event.sourceName) sources.set(event.sourceName, event)
    if (event.kind === 'render-shot' && event.shotIndex !== undefined) rendered.add(event.shotIndex)
  }
  const frames = [...frameMap.entries()].slice(-20)
  const recent = frames.find(([key]) => key === selectedFrame)?.[1] || frames.at(-1)?.[1]
  const shots = [...shotMap.entries()].sort((a, b) => a[0] - b[0])
  const currentShot = shots.find(([index]) => index === progress?.shotIndex)?.[1] || shots.find(([index]) => !rendered.has(index))?.[1] || shots.at(-1)?.[1]
  const isPlanning = active === 3
  const isRendering = active === 4
  const totalFrames = progress?.frameCount || Math.max(progress?.total || 0, frames.length)
  const doneFrames = [...frameMap.values()].filter((frame) => frame.kind === 'frame-done').length
  const progressCurrent = isRendering ? rendered.size : isPlanning ? shots.length : progress?.phase === 'analyzing' ? progress.current : progress?.current || 0
  const progressTotal = isRendering ? Math.max(progress?.shotTotal || 0, shots.length, 1) : isPlanning ? Math.max(progress?.shotTotal || 0, shots.length, 1) : Math.max(progress?.total || 0, 1)

  return <section className="vp" role="status" aria-live="polite">
    <header className="vp-header"><div className="vp-header-title"><span className="vp-symbol"><Sparkles size={19} /></span><div><small>AI VIDEO WORKFLOW</small><h2>{isRendering ? '正在制作成片' : isPlanning ? '正在编排分镜' : '正在理解视频素材'}</h2></div></div><div className="vp-header-status"><span className="vp-live-dot" />{progress?.label || '正在准备素材…'}</div></header>
    <div className="vp-stepbar">{steps.map((step, index) => <div key={step} className={index < active ? 'done' : index === active ? 'active' : ''}><span>{index < active ? <Check size={12} /> : String(index + 1).padStart(2, '0')}</span><b>{step}</b></div>)}</div>

    {!isPlanning && !isRendering && <div className="vp-analysis">
      <div className="vp-frame-stage"><div className="vp-stage-top"><span><ScanEye size={15} /> 逐帧视觉分析</span><b>{recent ? `${seconds(recent.frameAt || 0)} / ${recent.sourceName}` : '等待画面进入'}</b></div><div className="vp-frame-visual">{recent?.thumbnail ? <img src={recent.thumbnail} alt={`${recent.sourceName} ${seconds(recent.frameAt || 0)} 的视频画面`} /> : progress?.thumbnail ? <img src={progress.thumbnail} alt="当前视频素材" /> : <div className="vp-visual-empty"><Film size={46} /><span>视频画面即将显示</span></div>}{recent?.kind !== 'frame-done' && <div className="vp-scan-line" />}<span className="vp-frame-badge">{recent?.kind === 'frame-done' ? '已识别' : '识别中'}</span></div><div className="vp-stage-foot"><span>每 2 秒提取一帧</span><strong>{totalFrames ? `${Math.min(progress?.current || doneFrames, totalFrames)} / ${totalFrames} 帧` : '准备抽帧'}</strong></div></div>
      <div className="vp-insight-panel"><div className="vp-panel-label">FRAME INSIGHT <span>{recent?.frameInsight?.scope === 'segment' ? '分段结果' : '逐帧结果'}</span></div>{recent?.frameInsight ? <div className="vp-insight-content"><h3>{recent.frameInsight.scene}</h3><dl><div><dt>动作</dt><dd>{recent.frameInsight.action || '静态画面或无明确动作'}</dd></div><div><dt>画质</dt><dd>{recent.frameInsight.quality || '未标注'}</dd></div><div><dt>剪辑建议</dt><dd>{recent.frameInsight.recommendation || '等待分镜规划'}</dd></div></dl></div> : <div className="vp-insight-wait"><span className="vp-pulse"><ScanEye size={26} /></span><h3>{progress?.phase === 'extracting' ? '正在提取真实画面' : '模型正在读取这一组画面'}</h3><p>识别结果会逐帧出现在这里，供你查看画面内容、动作和剪辑建议。</p></div>}<div className="vp-insight-footer"><span>当前素材</span><strong>{recent?.sourceName || progress?.sourceName || '准备中'}</strong></div></div>
      <div className="vp-frame-strip"><div className="vp-strip-heading"><div><span className="vp-live-dot" /><strong>画面扫描记录</strong><small>点击缩略图查看识别结果</small></div><b>{doneFrames} 帧已识别</b></div><div className="vp-frame-list">{frames.length ? frames.map(([key, frame]) => <button key={key} type="button" className={`vp-frame-card ${key === selectedFrame ? 'selected' : ''} ${frame.kind === 'frame-done' ? 'done' : 'pending'}`} onClick={() => setSelectedFrame(key)}><div>{frame.thumbnail && <img src={frame.thumbnail} alt="" />}<span>{frame.kind === 'frame-done' ? <Check size={11} /> : <span className="vp-mini-spinner" />}</span></div><b>{seconds(frame.frameAt || 0)}</b><small>{frame.kind === 'frame-done' ? (frame.frameInsight?.scene || '已识别') : '分析中'}</small></button>) : <div className="vp-strip-empty">正在准备逐帧扫描记录…</div>}</div></div>
    </div>}

    {(isPlanning || isRendering) && <div className="vp-editing"><div className="vp-editing-main"><div className="vp-section-heading"><div><small>{isPlanning ? '01 / SELECT' : '02 / CUT'}</small><h3>{isPlanning ? '从素材中选择有效片段' : '按分镜顺序裁剪画面'}</h3></div><span>{isPlanning ? `${sources.size} 段素材进入规划` : `${rendered.size} / ${Math.max(shots.length, 1)} 个镜头已剪好`}</span></div>{isPlanning ? <div className="vp-source-board">{[...sources.values()].map((source) => <div key={source.sourceName} className="vp-source-card"><div>{source.thumbnail ? <img src={source.thumbnail} alt="" /> : <Film size={24} />}</div><strong>{source.sourceName}</strong><p>{source.insight || '画面识别已完成'}</p><span><Check size={12} /> 已纳入比较</span></div>)}{!sources.size && <div className="vp-board-placeholder"><Layers3 size={35} /><p>正在整理已识别的画面与有效片段…</p></div>}</div> : <div className="vp-render-stage"><div className="vp-render-preview">{currentShot?.thumbnail ? <img src={currentShot.thumbnail} alt="当前剪辑镜头" /> : <Clapperboard size={45} />}<div className="vp-render-index">{progress?.phase === 'compositing' ? '正在合成成片' : `镜头 ${String((progress?.shotIndex || 0) + 1).padStart(2, '0')} / ${String(shots.length).padStart(2, '0')}`}</div></div><div className="vp-render-meta"><span>当前镜头</span><h4>{currentShot?.role || '准备剪辑'}</h4><p>{currentShot?.reason || '正在根据规划裁剪视频片段'}</p><div><span>{currentShot?.sourceName || '素材'}</span><strong>{currentShot ? `${seconds(currentShot.start)} → ${seconds(currentShot.end)}` : ''}</strong></div></div></div>}</div><div className="vp-sequence"><div className="vp-section-heading"><div><small>{isPlanning ? '02 / ARRANGE' : '03 / ASSEMBLE'}</small><h3>分镜排序</h3></div><span>{shots.length ? `预计 ${seconds(shots.reduce((sum, [, shot]) => sum + shot.end - shot.start, 0))}` : '正在规划合适的时长'}</span></div><div className="vp-shot-list">{shots.length ? shots.map(([index, shot]) => <div key={shot.id} className={`vp-shot ${rendered.has(index) ? 'rendered' : progress?.shotIndex === index && isRendering ? 'cutting' : ''}`}><span className="vp-shot-number">{String(index + 1).padStart(2, '0')}</span><div className="vp-shot-thumb">{shot.thumbnail && <img src={shot.thumbnail} alt="" />}</div><div className="vp-shot-copy"><strong>{shot.role || shot.sourceName}</strong><span>{shot.sourceName} · {(shot.end - shot.start).toFixed(1)} 秒</span><small>{shot.reason || '已加入分镜'}</small></div><span className="vp-shot-status">{rendered.has(index) ? <Check size={15} /> : progress?.shotIndex === index && isRendering ? <span className="vp-mini-spinner" /> : '待剪'}</span></div>) : <div className="vp-sequence-empty"><span>01</span><span>02</span><span>03</span><p>正在确定开头、主体与结尾的镜头顺序</p></div>}</div></div></div>}

    <footer className="vp-footer"><div><span>{isRendering ? '剪辑进度' : isPlanning ? '分镜进度' : '分析进度'}</span><strong>{progress?.label || '正在准备'}</strong></div><div className="vp-progress-track"><span style={{ width: `${Math.min(100, Math.max(3, progressCurrent / progressTotal * 100))}%` }} /></div><b>{Math.min(progressCurrent, progressTotal)} / {progressTotal}</b></footer>
  </section>
}
