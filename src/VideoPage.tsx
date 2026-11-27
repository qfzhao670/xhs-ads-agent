import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, Clapperboard, Download, Film, FolderOpen, LoaderCircle, Music2, Plus, RefreshCw, Save, Scissors, Trash2, WandSparkles, X } from 'lucide-react'
import './video-page.css'

const clockTime = (value: number) => `${Math.floor(value / 60).toString().padStart(2, '0')}:${Math.floor(value % 60).toString().padStart(2, '0')}`
const shotDuration = (shot: VideoShot) => Math.max(0, shot.end - shot.start)

function captionOverlays(project: VideoProject) {
  const width = project.aspect === '9:16' ? 720 : 1280
  const height = project.aspect === '9:16' ? 1280 : 720
  return project.shots.filter((shot) => shot.caption.trim()).map((shot) => {
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const context = canvas.getContext('2d')!
    const fontSize = project.aspect === '9:16' ? 43 : 39
    context.font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`
    const lines: string[] = []
    let line = ''
    for (const character of [...shot.caption.trim()]) {
      if (context.measureText(line + character).width > width - 120 && line) { lines.push(line); line = character }
      else line += character
    }
    if (line) lines.push(line)
    const shown = lines.slice(0, 3)
    const lineHeight = fontSize * 1.45
    const boxHeight = shown.length * lineHeight + 26
    const top = height - (project.aspect === '9:16' ? 205 : 66) - boxHeight
    context.fillStyle = 'rgba(12, 21, 35, .72)'
    context.beginPath(); context.roundRect(38, top, width - 76, boxHeight, 12); context.fill()
    context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = '#fff'
    shown.forEach((text, index) => context.fillText(text, width / 2, top + 23 + lineHeight * (index + .5)))
    return { shotId: shot.id, dataUrl: canvas.toDataURL('image/png') }
  })
}

export default function VideoPage() {
  const [projects, setProjects] = useState<NonNullable<VideoResult['projects']>>([])
  const [project, setProject] = useState<VideoProject | null>(null)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<VideoProgress | null>(null)
  const [selectedShot, setSelectedShot] = useState('')
  const [dirty, setDirty] = useState(false)
  const player = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    let alive = true
    void window.workshop.listVideoProjects().then((result) => { if (alive && result.ok) setProjects(result.projects || []) })
    const dispose = window.workshop.onVideoProgress((payload) => { if (alive) setProgress(payload) })
    return () => { alive = false; dispose() }
  }, [])

  const total = useMemo(() => project?.shots.reduce((sum, shot) => sum + shotDuration(shot), 0) || 0, [project?.shots])
  const current = project?.shots.find((shot) => shot.id === selectedShot)
  const currentSource = project?.sources.find((source) => source.id === current?.sourceId)
  const hasPreview = Boolean(project && project.previewVersion > 0)
  const previewReady = Boolean(project && hasPreview && project.previewVersion === project.version && project.status === 'ready' && !dirty)

  function update(next: Partial<VideoProject>) {
    setProject((existing) => existing ? { ...existing, ...next } : existing)
    setDirty(true)
  }
  function updateShot(id: string, changes: Partial<VideoShot>) {
    if (project) update({ shots: project.shots.map((shot) => shot.id === id ? { ...shot, ...changes } : shot) })
  }
  function reorder(index: number, direction: number) {
    if (!project || index + direction < 0 || index + direction >= project.shots.length) return
    const shots = [...project.shots]
    ;[shots[index], shots[index + direction]] = [shots[index + direction], shots[index]]
    update({ shots })
  }
  function refreshList() {
    void window.workshop.listVideoProjects().then((result) => { if (result.ok) setProjects(result.projects || []) })
  }
  function accept(result: VideoResult) {
    if (!result.project) return
    setProject(result.project)
    setDirty(false)
    setSelectedShot((id) => result.project!.shots.some((shot) => shot.id === id) ? id : '')
  }
  async function act(label: string, action: () => Promise<VideoResult>, onSuccess: (result: VideoResult) => void) {
    setBusy(label); setError(''); setMessage(''); setProgress(null)
    try {
      const result = await action()
      if (!result.ok) throw new Error(result.error || '操作失败')
      onSuccess(result)
      if (result.errors?.length) setMessage(result.errors.join('；'))
    } catch (reason) { setError(reason instanceof Error ? reason.message : '操作失败') }
    finally { setBusy(''); setProgress(null) }
  }
  async function persist() {
    if (!project) throw new Error('请先选择视频素材')
    const result = await window.workshop.saveVideoProject(project.id, {
      name: project.name, aspect: project.aspect, audioMode: project.audioMode,
      musicPath: project.musicPath, musicVolume: project.musicVolume, shots: project.shots,
    })
    if (!result.ok || !result.project) throw new Error(result.error || '保存失败')
    setProject(result.project); setDirty(false)
    return result.project
  }
  async function autoCut(id: string, errors: string[] = []): Promise<VideoResult> {
    const planned = await window.workshop.generateVideo(id)
    if (!planned.ok || !planned.project) return planned
    const rendered = await window.workshop.renderVideo(id, captionOverlays(planned.project))
    return { ...rendered, errors }
  }
  function create() {
    void act('import', async () => {
      const created = await window.workshop.createVideoProject()
      if (!created.ok || !created.project) return created
      setProject(created.project)
      const selected = await window.workshop.selectVideoFiles(created.project.id)
      if (!selected.ok || !selected.project || !selected.project.sources.length) return selected
      setProject(selected.project)
      return autoCut(created.project.id, selected.errors)
    }, (result) => { accept(result); setSelectedShot(''); refreshList(); if (result.project?.shots.length) setMessage('自动剪辑完成，可以直接预览或导出。') })
  }
  function open(id: string) {
    void act('open', () => window.workshop.getVideoProject(id), (result) => { accept(result); setSelectedShot('') })
  }
  function addFiles() {
    if (!project) return
    void act('import', async () => {
      if (dirty) await persist()
      const count = project.sources.length
      const selected = await window.workshop.selectVideoFiles(project.id)
      if (!selected.ok || !selected.project || selected.project.sources.length === count) return selected
      setProject(selected.project)
      return autoCut(project.id, selected.errors)
    }, (result) => { accept(result); setSelectedShot(''); refreshList(); if (result.project?.shots.length) setMessage(project.shots.length ? '已根据新增素材重新剪辑。' : '自动剪辑完成，可以直接预览或导出。') })
  }
  function generate() {
    if (!project || !project.sources.length) return
    void act('generate', async () => { if (dirty) await persist(); return autoCut(project.id) }, (result) => { accept(result); setSelectedShot(''); setMessage('已重新剪出一版。') })
  }
  function render() {
    if (!project) return
    void act('render', async () => { const saved = await persist(); return window.workshop.renderVideo(project.id, captionOverlays(saved)) }, (result) => { accept(result); setMessage('修改已应用到预览。') })
  }
  function save() {
    if (!project) return
    void act('save', async () => ({ ok: true, project: await persist() }), (result) => { accept(result); refreshList(); setMessage('工程已保存。') })
  }
  function selectMusic() {
    if (!project) return
    void act('music', async () => { if (dirty) await persist(); return window.workshop.selectVideoMusic(project.id) }, (result) => { accept(result); setMessage('配乐已选择，更新预览后生效。') })
  }
  function exportVideo() {
    if (!project) return
    void act('export', async () => {
      if (!previewReady) {
        const saved = await persist()
        const rendered = await window.workshop.renderVideo(project.id, captionOverlays(saved))
        if (!rendered.ok) return rendered
        accept(rendered)
      }
      return window.workshop.exportVideo(project.id)
    }, (result) => { if (result.savedPath) setMessage(`已导出：${result.savedPath}`) })
  }
  function returnToProjects() {
    if (dirty && !window.confirm('当前修改尚未保存，确定返回工程列表吗？')) return
    setProject(null); setSelectedShot(''); refreshList()
  }
  function chooseShot(id: string, index: number) {
    setSelectedShot(id)
    if (previewReady && player.current) player.current.currentTime = project!.shots.slice(0, index).reduce((sum, shot) => sum + shotDuration(shot), 0) + 0.05
  }

  if (!project) return <div className="video-page video-home">
    <div className="video-home-heading"><div><h1>宣传视频</h1><p>选择原始视频，系统自动理解画面、规划时长并剪出预览。</p></div><button className="video-button primary" onClick={create} disabled={!!busy}>{busy === 'import' ? <LoaderCircle size={17} className="spin" /> : <Plus size={17} />}选择视频，自动生成</button></div>
    {projects.length ? <section className="video-recent"><h2>最近生成</h2><div>{projects.map((item) => <button key={item.id} onClick={() => open(item.id)} disabled={!!busy}><span className="video-recent-icon"><Film size={19} /></span><span className="video-recent-copy"><strong>{item.name}</strong><small>{item.duration ? `${clockTime(item.duration)} 成片` : '尚未生成'}　{new Date(item.updatedAt).toLocaleDateString('zh-CN')}</small></span><span aria-hidden="true">↗</span></button>)}</div></section> : <div className="video-home-empty"><Clapperboard size={40} strokeWidth={1.4} /><h2>从视频到成片，只需选择素材</h2><p>可以一次选择多段视频。完成后可删减镜头、调整顺序和字幕。</p><button className="video-button primary" onClick={create} disabled={!!busy}>选择视频</button></div>}
    {(busy || progress) && <div className="video-feedback" role="status"><LoaderCircle size={16} className="spin" />{progress?.label || '正在准备视频…'}</div>}
    {error && <div className="video-feedback error" role="alert">{error}</div>}
  </div>

  return <div className="video-page video-editor">
    <header className="video-editor-header"><div className="video-project-heading"><button className="video-icon-button" title="返回工程列表" aria-label="返回工程列表" onClick={returnToProjects} disabled={!!busy}><ArrowLeft size={18} /></button><div><input aria-label="工程名称" value={project.name} onChange={(event) => update({ name: event.target.value })} /><span>{project.sources.length} 段素材{project.shots.length ? `　·　自动剪出 ${project.shots.length} 个镜头　${clockTime(total)}` : '　·　等待自动剪辑'}</span></div></div><div className="video-header-actions">{dirty && <span className="video-unsaved">未保存</span>}{dirty && <button className="video-button quiet" onClick={save} disabled={!!busy}><Save size={15} />保存</button>}<button className="video-button quiet" onClick={addFiles} disabled={!!busy}><Plus size={16} />添加视频</button>{project.shots.length > 0 && <button className="video-button primary" onClick={exportVideo} disabled={!!busy}><Download size={16} />导出 MP4</button>}</div></header>
    {project.sources.length ? <>
      <section className="video-viewer"><div className="video-viewer-head"><div><h2>{project.shots.length ? '成片预览' : '准备自动剪辑'}</h2><span>{project.shots.length ? (previewReady ? '可直接导出' : '有修改待应用') : '素材已导入'}</span></div><div>{project.shots.length > 0 && <button className="video-button quiet" onClick={generate} disabled={!!busy}><WandSparkles size={16} />重新剪一版</button>}{project.shots.length > 0 && !previewReady && <button className="video-button primary" onClick={render} disabled={!!busy}><RefreshCw size={16} />应用修改</button>}{!project.shots.length && <button className="video-button primary" onClick={generate} disabled={!!busy}><WandSparkles size={16} />重试自动剪辑</button>}</div></div><div className={`video-stage ${project.aspect === '9:16' ? 'portrait' : ''}`}>{hasPreview ? <video ref={player} key={`${project.id}-${project.previewVersion}`} controls src={`xhs-video://preview/${project.id}/preview.mp4?v=${project.previewVersion}`} /> : <div className="video-stage-empty">{busy ? <LoaderCircle size={36} className="spin" /> : <Clapperboard size={36} strokeWidth={1.3} />}<span>{busy ? '正在制作预览…' : '自动剪辑完成后在这里预览'}</span></div>}{hasPreview && !previewReady && <span className="video-stale">这里仍是修改前的画面</span>}</div></section>
      {project.shots.length > 0 && <section className="video-storyboard"><div className="video-section-title"><div><h2>镜头顺序</h2><span>点击镜头，做简单调整</span></div><span className="video-total">{clockTime(total)}</span></div><div className="video-shot-strip">{project.shots.map((shot, index) => { const source = project.sources.find((item) => item.id === shot.sourceId); return <button key={shot.id} className={`video-shot ${current?.id === shot.id ? 'selected' : ''}`} onClick={() => chooseShot(shot.id, index)}><span className="video-shot-image">{source?.thumb && <img src={source.thumb} alt="" />}<b>{String(index + 1).padStart(2, '0')}</b></span><span className="video-shot-info"><strong>{shot.role || '片段'}</strong><small>{shotDuration(shot).toFixed(1)} 秒</small></span></button> })}</div>{current && currentSource && <div className="video-quick-edit"><div className="video-quick-title"><span><Scissors size={17} />调整镜头 {String(project.shots.indexOf(current) + 1).padStart(2, '0')}</span><button className="video-icon-button" aria-label="收起镜头调整" title="收起" onClick={() => setSelectedShot('')}><X size={17} /></button></div><div className="video-quick-fields"><label>开始 <input type="number" min={0} max={current.end - 0.2} step={0.1} value={current.start} onChange={(event) => updateShot(current.id, { start: Number(event.target.value) })} /><span>秒</span></label><label>结束 <input type="number" min={current.start + 0.2} max={currentSource.duration} step={0.1} value={current.end} onChange={(event) => updateShot(current.id, { end: Number(event.target.value) })} /><span>秒</span></label><label className="video-caption-field">字幕 <input value={current.caption} onChange={(event) => updateShot(current.id, { caption: event.target.value })} placeholder="留空不显示字幕" /></label></div><div className="video-quick-actions"><button className="video-icon-button" title="前移镜头" aria-label="前移镜头" onClick={() => reorder(project.shots.indexOf(current), -1)} disabled={project.shots[0]?.id === current.id}><ArrowUp size={17} /></button><button className="video-icon-button" title="后移镜头" aria-label="后移镜头" onClick={() => reorder(project.shots.indexOf(current), 1)} disabled={project.shots.at(-1)?.id === current.id}><ArrowDown size={17} /></button><button className="video-button danger" onClick={() => { update({ shots: project.shots.filter((shot) => shot.id !== current.id) }); setSelectedShot('') }}><Trash2 size={16} />删除镜头</button></div></div>}</section>}
      <div className="video-bottom-tools"><details className="video-detail"><summary><span><FolderOpen size={17} />原始素材 <small>{project.sources.length} 段</small></span><ChevronDown size={16} /></summary><div className="video-source-list">{project.sources.map((source) => <div className="video-source" key={source.id}><span>{source.thumb && <img src={source.thumb} alt="" />}</span><div><strong title={source.path}>{source.name}</strong><small>{clockTime(source.duration)}　{source.width}×{source.height}</small></div></div>)}</div></details><details className="video-detail"><summary><span><Music2 size={17} />成片设置 <small>{project.aspect} · {project.audioMode === 'keep' ? '保留现场声音' : '静音'}</small></span><ChevronDown size={16} /></summary><div className="video-output-settings"><label>画幅 <select value={project.aspect} onChange={(event) => update({ aspect: event.target.value as VideoProject['aspect'] })}><option value="16:9">16:9 横版</option><option value="9:16">9:16 竖版</option></select></label><label className="video-check"><input type="checkbox" checked={project.audioMode === 'keep'} onChange={(event) => update({ audioMode: event.target.checked ? 'keep' : 'mute' })} />保留原片声音</label><div className="video-music-row"><button className="video-button quiet" onClick={selectMusic} disabled={!!busy}>{project.musicPath ? '更换配乐' : '选择配乐'}</button>{project.musicPath && <button className="video-button danger" onClick={() => update({ musicPath: '' })}>移除配乐</button>}</div>{project.musicPath && <><small className="video-music-name">{project.musicPath.split(/[\\/]/).at(-1)}</small><label>配乐音量 <input type="range" min="0" max="1" step="0.05" value={project.musicVolume ?? 0.25} onChange={(event) => update({ musicVolume: Number(event.target.value) })} /></label></>}</div></details></div>
    </> : <div className="video-import-empty"><FolderOpen size={36} strokeWidth={1.4} /><h2>选择视频，自动生成粗剪</h2><p>一次可以选择多段素材；无需填写目标或设置时长。</p><button className="video-button primary" onClick={addFiles} disabled={!!busy}>选择视频</button></div>}
    {(busy || progress) && <div className="video-feedback" role="status"><LoaderCircle size={16} className="spin" />{progress ? `${progress.label}${progress.total > 1 ? ` ${progress.current}/${progress.total}` : ''}` : '正在处理视频…'}</div>}
    {error && <div className="video-feedback error" role="alert">{error}</div>}{message && <div className="video-feedback success"><Check size={16} />{message}</div>}
  </div>
}
