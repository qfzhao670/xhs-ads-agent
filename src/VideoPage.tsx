import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Clapperboard, Download, Film, FolderOpen, LoaderCircle, Plus, RefreshCw, Save, Trash2, WandSparkles } from 'lucide-react'
import './video-page.css'

const seconds = (value: number) => `${Math.floor(value / 60).toString().padStart(2, '0')}:${Math.floor(value % 60).toString().padStart(2, '0')}`
const duration = (shot: VideoShot) => Math.max(0, shot.end - shot.start)

function captionOverlays(project: VideoProject) {
  const width = project.aspect === '9:16' ? 720 : 1280
  const height = project.aspect === '9:16' ? 1280 : 720
  return project.shots.filter((shot) => shot.caption.trim()).map((shot) => {
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const context = canvas.getContext('2d')!
    const fontSize = project.aspect === '9:16' ? 43 : 39
    context.font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`
    const characters = [...shot.caption.trim()]
    const lines: string[] = []
    let line = ''
    for (const character of characters) {
      if (context.measureText(line + character).width > width - 120 && line) { lines.push(line); line = character }
      else line += character
    }
    if (line) lines.push(line)
    const shown = lines.slice(0, 3)
    const lineHeight = fontSize * 1.45
    const boxHeight = shown.length * lineHeight + 26
    const bottom = project.aspect === '9:16' ? 205 : 66
    const top = height - bottom - boxHeight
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

  useEffect(() => {
    let alive = true
    void window.workshop.listVideoProjects().then((result) => { if (alive && result.ok) setProjects(result.projects || []) })
    const dispose = window.workshop.onVideoProgress((payload) => { if (alive) setProgress(payload) })
    return () => { alive = false; dispose() }
  }, [])

  const total = useMemo(() => project?.shots.reduce((sum, shot) => sum + duration(shot), 0) || 0, [project?.shots])
  const current = project?.shots.find((shot) => shot.id === selectedShot) || project?.shots[0]
  const currentSource = project?.sources.find((source) => source.id === current?.sourceId)
  const previewReady = Boolean(project && project.previewVersion === project.version && project.status === 'ready' && !dirty)

  function update(next: Partial<VideoProject>, markDirty = true) {
    setProject((currentProject) => currentProject ? { ...currentProject, ...next } : currentProject)
    if (markDirty) setDirty(true)
  }
  function updateShot(id: string, changes: Partial<VideoShot>) {
    if (!project) return
    update({ shots: project.shots.map((shot) => shot.id === id ? { ...shot, ...changes } : shot) })
  }
  function reorder(index: number, direction: number) {
    if (!project || index + direction < 0 || index + direction >= project.shots.length) return
    const shots = [...project.shots]
    ;[shots[index], shots[index + direction]] = [shots[index + direction], shots[index]]
    update({ shots })
  }
  async function act(label: string, action: () => Promise<VideoResult>, onSuccess: (result: VideoResult) => void) {
    setBusy(label); setError(''); setMessage('')
    try {
      const result = await action()
      if (!result.ok) throw new Error(result.error || '操作失败')
      onSuccess(result)
      if (result.errors?.length) setMessage(result.errors.join('；'))
    } catch (reason) { setError(reason instanceof Error ? reason.message : '操作失败') }
    finally { setBusy(''); setProgress(null) }
  }
  function accept(result: VideoResult) {
    if (result.project) { setProject(result.project); setDirty(false); setSelectedShot((currentId) => result.project!.shots.some((shot) => shot.id === currentId) ? currentId : result.project!.shots[0]?.id || '') }
  }
  function refreshList() {
    void window.workshop.listVideoProjects().then((result) => { if (result.ok) setProjects(result.projects || []) })
  }
  function create() {
    void act('create', () => window.workshop.createVideoProject(), (result) => { accept(result); refreshList() })
  }
  function open(id: string) {
    void act('open', () => window.workshop.getVideoProject(id), accept)
  }
  function selectFiles() {
    if (!project) return
    void act('select', () => window.workshop.selectVideoFiles(project.id), accept)
  }
  function selectMusic() {
    if (!project) return
    void act('music', async () => { await persist(true); return window.workshop.selectVideoMusic(project.id) }, (result) => { accept(result); setMessage('配乐已选，更新预览后生效。') })
  }
  async function persist(includeShots: boolean) {
    if (!project) throw new Error('请先新建视频工程')
    const result = await window.workshop.saveVideoProject(project.id, { name: project.name, brief: project.brief, aspect: project.aspect, audioMode: project.audioMode, musicPath: project.musicPath, musicVolume: project.musicVolume, sources: project.sources, ...(includeShots ? { shots: project.shots } : {}) })
    if (!result.ok || !result.project) throw new Error(result.error || '保存失败')
    setProject(result.project); setDirty(false)
    return result.project
  }
  function generate() {
    if (!project) return
    void act('generate', async () => { await persist(true); const planned = await window.workshop.generateVideo(project.id); if (!planned.ok || !planned.project) return planned; return window.workshop.renderVideo(project.id, captionOverlays(planned.project)) }, (result) => { accept(result); refreshList(); setMessage('自动粗剪已生成，可以继续调整镜头。') })
  }
  function render() {
    if (!project) return
    void act('render', async () => { const saved = await persist(true); return window.workshop.renderVideo(project.id, captionOverlays(saved)) }, (result) => { accept(result); setMessage('预览已更新。') })
  }
  function save() {
    if (!project) return
    void act('save', async () => ({ ok: true, project: await persist(true) }), (result) => { accept(result); refreshList(); setMessage('工程已保存。') })
  }
  function exportVideo() {
    if (!project) return
    void act('export', async () => {
      if (dirty || project.previewVersion !== project.version) {
        const saved = await persist(true)
        const rendered = await window.workshop.renderVideo(project.id, captionOverlays(saved))
        if (!rendered.ok) return rendered
        accept(rendered)
      }
      return window.workshop.exportVideo(project.id)
    }, (result) => { if (result.savedPath) setMessage(`已导出：${result.savedPath}`) })
  }

  return <div className="video-page">
    <header className="video-heading"><div><span className="video-kicker"><Clapperboard size={16} /> 独立视频工作台</span><h1>宣传视频</h1><p>从原片中找到值得保留的画面，自动剪出一条时长自然的宣传片。</p></div><button className="video-button solid" onClick={create} disabled={!!busy}><Plus size={17} />新建工程</button></header>
    {!project ? <section className="video-empty"><Film size={40} /><h2>从一批原片开始</h2><p>选择视频，填写本次宣传目标；系统会按每 2 秒一帧理解画面，再规划分镜和自动粗剪。</p><button className="video-button solid" onClick={create} disabled={!!busy}>新建视频工程</button>{projects.length > 0 && <div className="video-recent"><h3>最近工程</h3>{projects.map((item) => <button key={item.id} onClick={() => open(item.id)}><Film size={16} /><span>{item.name}</span><small>{item.duration ? seconds(item.duration) : '尚未剪辑'}</small></button>)}</div>}</section> : <>
      <div className="video-projectbar"><label>工程名称 <input value={project.name} onChange={(event) => update({ name: event.target.value })} /></label><button className="video-button" onClick={() => { setProject(null); refreshList() }}>打开其他工程</button><button className="video-button" onClick={save} disabled={!!busy || !dirty}><Save size={15} />保存</button></div>
      <div className="video-workspace"><section className="video-intake"><div className="video-section-head"><h2>素材与目标</h2><button className="video-button" onClick={selectFiles} disabled={!!busy}><FolderOpen size={15} />添加视频</button></div><label className="video-field">这条视频要表达什么？<textarea rows={3} value={project.brief} onChange={(event) => update({ brief: event.target.value })} placeholder="例如：展示活动现场的互动氛围、参与过程和精彩瞬间" /></label><div className="video-format"><span>成片画幅</span><button className={project.aspect === '16:9' ? 'active' : ''} onClick={() => update({ aspect: '16:9' })}>16:9 横版</button><button className={project.aspect === '9:16' ? 'active' : ''} onClick={() => update({ aspect: '9:16' })}>9:16 竖版</button></div><div className="video-audio"><span>声音</span><label><input type="checkbox" checked={project.audioMode === 'keep'} onChange={(event) => update({ audioMode: event.target.checked ? 'keep' : 'mute' })} />保留原片声音</label><div><button className="video-button" onClick={selectMusic} disabled={!!busy}>选择配乐</button>{project.musicPath && <button className="video-button danger" onClick={() => update({ musicPath: '' })}>移除</button>}</div>{project.musicPath && <><small title={project.musicPath}>{project.musicPath.split(/[\\/]/).at(-1)}</small><label>配乐音量 <input type="range" min="0" max="1" step="0.05" value={project.musicVolume ?? 0.25} onChange={(event) => update({ musicVolume: Number(event.target.value) })} /></label></>}</div><div className="video-source-head"><h3>已选素材 <span>{project.sources.filter((source) => source.enabled).length} 条</span></h3><small>分析时每 2 秒抽取一帧</small></div><div className="video-sources">{project.sources.length ? project.sources.map((source) => <div key={source.id} className={`video-source ${source.enabled ? '' : 'off'}`}><input type="checkbox" checked={source.enabled} onChange={(event) => update({ sources: project.sources.map((item) => item.id === source.id ? { ...item, enabled: event.target.checked } : item) })} /><span className="video-thumb">{source.thumb ? <img src={source.thumb} alt="" /> : <Film size={18} />}</span><span className="video-source-name"><b title={source.path}>{source.name}</b><small>{seconds(source.duration)} · {source.width}×{source.height}</small>{source.summary && <em title={source.summary}>{source.summary}</em>}</span><label className="video-source-priority"><input type="checkbox" checked={Boolean(source.mustInclude)} onChange={(event) => update({ sources: project.sources.map((item) => item.id === source.id ? { ...item, mustInclude: event.target.checked } : item) })} />必选</label></div>) : <p className="video-hint">添加本地 MP4、MOV 或 WebM 素材后开始。</p>}</div><button className="video-button solid video-generate" onClick={generate} disabled={!!busy || !project.brief.trim() || !project.sources.some((source) => source.enabled)}>{busy === 'generate' ? <LoaderCircle size={17} className="spin" /> : <WandSparkles size={17} />}{project.shots.length ? '重新规划并自动剪辑' : '分析素材并自动剪辑'}</button></section>
      <section className="video-edit"><div className="video-section-head"><div><h2>粗剪预览</h2><p>{project.shots.length ? `${project.shots.length} 个镜头 · ${seconds(total)} ${project.durationReason ? `· ${project.durationReason}` : ''}` : '时长根据有效画面自动规划'}</p></div><span className={`video-status ${previewReady ? 'ready' : ''}`}>{previewReady ? '预览已更新' : project.shots.length ? '有待渲染的修改' : '等待生成'}</span></div>{previewReady ? <video key={`${project.id}-${project.previewVersion}`} className={`video-player ${project.aspect === '9:16' ? 'portrait' : ''}`} controls src={`xhs-video://preview/${project.id}/preview.mp4?v=${project.previewVersion}`} /> : <div className="video-player-placeholder"><Clapperboard size={32} /><span>{project.shots.length ? '点击更新预览查看当前修改' : '自动粗剪完成后在这里预览'}</span></div>}
        {project.shots.length > 0 && <><div className="video-section-head video-shot-heading"><h2>分镜与剪辑</h2><div><button className="video-button" onClick={render} disabled={!!busy}><RefreshCw size={15} />更新预览</button><button className="video-button solid" onClick={exportVideo} disabled={!!busy}><Download size={15} />导出 MP4</button></div></div><div className="video-timeline">{project.shots.map((shot, index) => { const source = project.sources.find((item) => item.id === shot.sourceId); return <button key={shot.id} className={current?.id === shot.id ? 'active' : ''} onClick={() => setSelectedShot(shot.id)} style={{ flexGrow: Math.max(1, duration(shot)) }}><span>{index + 1}</span>{source?.thumb && <img src={source.thumb} alt="" />}<b>{seconds(duration(shot))}</b></button> })}</div><div className="video-shots">{project.shots.map((shot, index) => { const source = project.sources.find((item) => item.id === shot.sourceId); return <button key={shot.id} className={current?.id === shot.id ? 'active' : ''} onClick={() => setSelectedShot(shot.id)}><span className="video-shot-number">{String(index + 1).padStart(2, '0')}</span><span><b>{shot.role || source?.name}</b><small>{source?.name} · {shot.start.toFixed(1)}–{shot.end.toFixed(1)} 秒</small></span><small>{seconds(duration(shot))}</small></button> })}</div></>}
      </section>
      <aside className="video-inspector"><h2>镜头调整</h2>{current && currentSource ? <><div className="video-inspector-thumb">{currentSource.thumb && <img src={currentSource.thumb} alt="" />}</div><label className="video-field">素材<select value={current.sourceId} onChange={(event) => { const source = project.sources.find((item) => item.id === event.target.value); if (source) updateShot(current.id, { sourceId: source.id, start: 0, end: Math.min(4, source.duration) }) }}>{project.sources.filter((source) => source.enabled).map((source) => <option value={source.id} key={source.id}>{source.name}</option>)}</select></label><div className="video-time-inputs"><label>入点（秒）<input type="number" min={0} max={current.end - 0.2} step={0.1} value={current.start} onChange={(event) => updateShot(current.id, { start: Number(event.target.value) })} /></label><label>出点（秒）<input type="number" min={current.start + 0.2} max={currentSource.duration} step={0.1} value={current.end} onChange={(event) => updateShot(current.id, { end: Number(event.target.value) })} /></label></div><div className="video-crop"><span>画面裁切位置</span><label>左右 <input type="range" min="0" max="1" step="0.05" value={current.cropX ?? 0.5} onChange={(event) => updateShot(current.id, { cropX: Number(event.target.value) })} /></label><label>上下 <input type="range" min="0" max="1" step="0.05" value={current.cropY ?? 0.5} onChange={(event) => updateShot(current.id, { cropY: Number(event.target.value) })} /></label></div><label className="video-field">字幕<input value={current.caption} onChange={(event) => updateShot(current.id, { caption: event.target.value })} placeholder="留空则不显示字幕" /></label><label className="video-field">镜头作用<input value={current.role} onChange={(event) => updateShot(current.id, { role: event.target.value })} /></label><p className="video-reason">{current.reason || '手动添加的镜头'}</p><label className="video-lock"><input type="checkbox" checked={current.locked} onChange={(event) => updateShot(current.id, { locked: event.target.checked })} />锁定镜头，重新规划时保留</label><div className="video-shot-actions"><button className="video-button" onClick={() => reorder(project.shots.findIndex((shot) => shot.id === current.id), -1)} disabled={project.shots[0]?.id === current.id}><ArrowUp size={15} />前移</button><button className="video-button" onClick={() => reorder(project.shots.findIndex((shot) => shot.id === current.id), 1)} disabled={project.shots.at(-1)?.id === current.id}><ArrowDown size={15} />后移</button><button className="video-button danger" onClick={() => { update({ shots: project.shots.filter((shot) => shot.id !== current.id) }); setSelectedShot('') }}><Trash2 size={15} />删除</button></div></> : <p className="video-hint">生成分镜后，选择一个镜头进行修改。</p>}{project.sources.length > 0 && <button className="video-button video-add-shot" onClick={() => { const source = project.sources.find((item) => item.enabled) || project.sources[0]; const shot = { id: crypto.randomUUID(), sourceId: source.id, start: 0, end: Math.min(source.duration, 4), caption: '', role: '新增镜头', reason: '手动添加', locked: false }; update({ shots: [...project.shots, shot] }); setSelectedShot(shot.id) }}><Plus size={15} />添加镜头</button>}</aside></div>
    </>}
    {(busy || progress) && <div className="video-progress" role="status">{busy && <LoaderCircle size={15} className="spin" />}{progress ? `${progress.label} ${progress.total > 1 ? `${progress.current}/${progress.total}` : ''}` : '处理中…'}</div>}
    {error && <div className="video-alert error" role="alert">{error}</div>}{message && <div className="video-alert"><Check size={15} />{message}</div>}
  </div>
}
