import { useEffect, useRef, useState } from 'react'
import { Check, CircleAlert, Film, Play, RotateCcw, Sparkles, X } from 'lucide-react'
import './video-polish-panel.css'

export type PolishRun = {
  status: 'running' | 'done' | 'error'
  startedAt: number
  finishedAt?: number
  progress: VideoProgress | null
  error?: string
  notes?: string[]
}
const stages = ['分析画面', '编排效果', '合成预览', '检查保存']
const elapsedLabel = (seconds: number) => seconds < 60 ? `${seconds} 秒` : `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`

export default function VideoPolishPanel({ run, project, disabled, onClose, onRetry, onPlay }: {
  run: PolishRun; project: VideoProject; disabled: boolean; onClose: () => void; onRetry: () => void; onPlay: () => void
}) {
  const [now, setNow] = useState(Date.now())
  const heading = useRef<HTMLHeadingElement>(null)
  const running = run.status === 'running'
  const done = run.status === 'done'
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [running, run.startedAt])
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [run.status])
  const event = run.progress
  const stage = done ? 4 : event?.polishStage ?? -1
  const elapsed = Math.max(0, Math.floor(((run.finishedAt ?? now) - run.startedAt) / 1000))
  const title = done ? '精修完成，看看新效果' : running ? '正在精修你的影片' : '精修暂未完成'
  const detail = event?.label || '正在准备当前工程…'
  const count = event?.polishTaskTotal ?? 0
  const current = event?.polishTaskCurrent ?? 0
  const percent = count > 0 ? Math.max(0, Math.min(100, Math.round(current / count * 100))) : null
  const shot = event?.shotIndex != null ? project.shots[event.shotIndex] : undefined
  const source = project.sources.find(item => item.id === shot?.sourceId) || project.sources[0]

  return <section className={`video-inspector polish-panel is-${run.status}`} aria-labelledby="polish-heading">
    <header className="polish-panel-header"><span><Sparkles size={14} />AI 精修</span>{!running && <button className="video-icon-button" aria-label="关闭精修结果" onClick={onClose}><X size={15} /></button>}</header>
    <div className="polish-panel-content">
    <div className="polish-orb" aria-hidden="true"><i /><i /><i /><span>{done ? <Check size={27} /> : running ? <Sparkles size={24} /> : <CircleAlert size={25} />}</span></div>
    <h2 id="polish-heading" ref={heading} tabIndex={-1}>{title}</h2>
    <p className="polish-caption">{done ? '新预览已就绪' : running ? '让每个镜头，更有表现力' : '可以重试，或返回继续编辑'}<span>{running ? '已用时' : '用时'} {elapsedLabel(elapsed)}</span></p>
    <ol className="polish-steps">{stages.map((label, index) => <li key={label} className={index < stage ? 'complete' : index === stage ? 'active' : ''} aria-current={index === stage ? 'step' : undefined}><span>{index < stage ? <Check size={12} /> : index + 1}</span><b>{label}</b><small>{index < stage ? '已完成' : index === stage ? running ? '进行中' : '已暂停' : '等待'}</small></li>)}</ol>
    {running && <div className="polish-task">
      <div className="polish-task-heading">{source?.thumb ? <img src={source.thumb} alt="素材缩略图" /> : <Film size={20} />}<span>{shot?.role || `${project.shots.length} 个镜头`}<small>{stage < 0 ? '准备预览' : stages[Math.min(stage, 3)]}</small></span></div>
      <p role="status" aria-live="polite">{detail}</p>
      <div className={`polish-task-meter ${percent === null ? 'indeterminate' : ''}`} role="progressbar" aria-label="当前任务进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? undefined}><i style={percent !== null ? { width: `${percent}%` } : undefined} /></div>
      <small className="polish-task-note">{percent !== null ? `当前任务 ${percent}%` : '处理中，完成后会自动更新'}{elapsed >= 60 && percent === null ? ' · 请保持应用开启' : ''}</small>
    </div>}
    {done && <div className="polish-result"><p>本次精修</p><ul>{[...new Set(run.notes?.length ? run.notes : ['已更新成片预览'])].map(note => <li key={note}><Check size={13} /><span>{note}</span></li>)}</ul></div>}
    {run.status === 'error' && <div className="polish-result"><p className="polish-error" role="alert">{run.error}</p></div>}
    </div>
    {!running && <footer className="polish-panel-actions"><button className="video-button primary" disabled={disabled} onClick={done ? onPlay : onRetry}>{done ? <Play size={15} /> : <RotateCcw size={14} />}{done ? '播放精修结果' : '重试精修'}</button><button className="polish-text-button" onClick={onClose}>{done ? '继续编辑' : '返回编辑'}</button></footer>}
  </section>
}
