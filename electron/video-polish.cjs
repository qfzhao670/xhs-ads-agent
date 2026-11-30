const { themes, normalizeStyle, normalizeLook, designOverlays } = require('./video-look.cjs')
const clean = (value, limit) => [...String(value || '').replace(/[\x00-\x1f<>]/g, '').trim()].slice(0, limit).join('')
// Keep the title readable across the opening sequence without changing any cuts.
function titleDuration(project) {
  const length = shot => Math.max(0, shot.end - shot.start)
  const total = project.shots.reduce((sum, shot, index) => {
    const transition = index && (shot.transition ? shot.transition !== 'none' : project.motionTransitions)
    return sum + length(shot) - (transition ? Math.min(.4, length(project.shots[index-1])/3, length(shot)/3) : 0)
  }, 0)
  if (!Number.isFinite(total) || total <= 0) throw new Error('没有可制作片头的视频画面')
  return Math.min(2, total)
}
function normalizePlan(raw, project) {
  const style = normalizeStyle(raw.style)
  const title = clean(raw.title, 8)
  if (!title) throw new Error('精修方案没有生成可用标题，请重试')
  const duration = titleDuration(project)
  const lines = Array.isArray(raw.titleLines) ? raw.titleLines.slice(0, 2).map(line => clean(line, 8)).filter(Boolean) : []
  return { ...(lines.length === 2 && lines.join('') === title ? { lines } : {}), look: normalizeLook(raw.look, project, style), title, subtitle: clean(raw.subtitle, 22), style, position: 'center', accent: themes[style].accent, duration,
    enabled: true, existingTitle: raw.existingTitle === true, openingShotId: project.shots.some(shot => shot.id === raw.openingShotId) ? raw.openingShotId : project.shots[0].id, reason: clean(raw.reason, 160),
    transitions: Array.isArray(raw.transitions) ? raw.transitions.slice(0,project.shots.length).filter(x => x && typeof x === 'object').map(x => ({shotId:clean(x.shotId,50),effect:x.effect==='fade'?'fade':'none'})) : [] }
}
function titleOverlay(title) {
  return { ...(title.lines ? { lines: title.lines } : {}), id: 'polish-title', type: 'title', text: title.title, subtitle: title.subtitle || '', style: title.style, position: title.position, accent: title.accent, start: 0, end: title.duration }
}
// Only migrate legacy projects once. A deleted title must stay deleted.
function migrateTitleTrack(project) {
  if (!project.polish || project.polish.titleTrackVersion) return
  if (project.polish.title?.title && !project.visualOverlays.some(item => item.type === 'title')) {
    project.visualOverlays.unshift(titleOverlay(project.polish.title))
  }
  project.polish.titleTrackVersion = 1
}
function syncTitleMetadata(project) {
  // Normalize retired styles once; never recreate clips that the user deleted.
  for (const clip of project.visualOverlays) {
    if (clip.type !== 'title') continue
    const style = normalizeStyle(clip.style)
    if (clip.style !== style) { clip.style = style; clip.accent = themes[style].accent }
  }
  if (!project.polish) return
  const item = project.visualOverlays.find(item => item.id === 'polish-title' && item.type === 'title')
    || (!project.polish.title?.id ? project.visualOverlays.find(item => item.type === 'title' && !item.variant) : undefined)
  if (!item) { project.polish.title = { ...project.polish.title, enabled: false }; return }
  const previousStyle = project.polish.look?.theme || project.polish.title?.style
  const changed = previousStyle !== item.style
  if (changed && (!item.accent || item.accent === project.polish.title?.accent || item.accent === themes[normalizeStyle(previousStyle)].accent)) item.accent = themes[item.style].accent
  item.accent ||= themes[item.style].accent
  project.polish.look ||= normalizeLook({}, project, item.style)
  project.polish.look.theme = item.style
  if (changed) project.polish.look.palette = themes[item.style].palette
  // Only AI-authored layers share the master style. Preserve text, timing, placement and manual layers.
  for (const clip of project.visualOverlays) {
    if (clip.type === 'title' && clip.id.startsWith('polish-')) { clip.style = item.style; clip.accent = item.accent }
  }
  project.polish.title = { ...project.polish.title, ...item, title: item.text, duration: item.end - item.start, enabled: true }
}

function applyPlan(project, plan) {
  const result = structuredClone(project)
  result.audioClips = result.audioClips.filter(clip => clip.id !== 'polish-score')
  const notes = []
  const editableTiming = !result.editProtected && !result.visualOverlays.length && !result.audioClips.length && !result.shots.some(s=>s.locked)
  if (editableTiming) {
    const index=result.shots.findIndex(s=>s.id===plan.openingShotId)
    if(index>0) { const [opening]=result.shots.splice(index,1); result.shots.unshift(opening); notes.push('已选择更适合的开场镜头') }
  }
  // Preserve explicit user transitions; replace only the old automatic carousel.
  result.shots.forEach((shot,index)=>{if(!shot.locked && shot.transition == null && editableTiming) shot.transition=index===0?'none':plan.transitions.find(x=>x.shotId===shot.id)?.effect || 'none'})
  if(editableTiming) { result.motionTransitions=false; notes.push('已优化自动转场，保留自然切换') }
  plan = { ...plan, enabled: true, duration: titleDuration(result) }
  const packaging = designOverlays(result, plan)
  result.visualOverlays = [titleOverlay(plan), ...packaging, ...result.visualOverlays.filter(item => !item.id.startsWith('polish-'))]
  result.polish={ look: plan.look, title:plan, titleTrackVersion:1, notes, createdAt:new Date().toISOString(), originalDuration:0 }
  result.version+=1;result.status='planned'
  return result
}
module.exports={normalizePlan,applyPlan,titleDuration,migrateTitleTrack,syncTitleMetadata}
