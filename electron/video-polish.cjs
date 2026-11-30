const clean = (value, limit) => [...String(value || '').replace(/[\x00-\x1f<>]/g, '').trim()].slice(0, limit).join('')
// Keep the title readable across the opening sequence without changing any cuts.
function titleDuration(project) {
  const length = shot => Math.max(0, shot.end - shot.start)
  const total = project.shots.reduce((sum, shot, index) => {
    const transition = index && (shot.transition ? shot.transition !== 'none' : project.motionTransitions)
    return sum + length(shot) - (transition ? Math.min(.4, length(project.shots[index-1])/3, length(shot)/3) : 0)
  }, 0)
  if (!Number.isFinite(total) || total <= 0) throw new Error('没有可制作片头的视频画面')
  return Math.min(4.5, total)
}
function normalizePlan(raw, project) {
  const styles = ['youth', 'brush', 'poetic', 'city']
  const title = clean(raw.title, 8)
  if (!title) throw new Error('精修方案没有生成可用标题，请重试')
  const duration = titleDuration(project)
  return { title, subtitle: clean(raw.subtitle, 22), style: styles.includes(raw.style) ? raw.style : 'poetic', position: ['top','center','bottom'].includes(raw.position) ? raw.position : 'top', accent: { youth:'#f8ce69', brush:'#ebc78c', poetic:'#e2d7b5', city:'#83c9eb' }[styles.includes(raw.style)?raw.style:'poetic'], duration,
    enabled: true, existingTitle: raw.existingTitle === true, openingShotId: project.shots.some(shot => shot.id === raw.openingShotId) ? raw.openingShotId : project.shots[0].id, reason: clean(raw.reason, 160),
    transitions: Array.isArray(raw.transitions) ? raw.transitions.slice(0,project.shots.length).filter(x => x && typeof x === 'object').map(x => ({shotId:clean(x.shotId,50),effect:x.effect==='fade'?'fade':'none'})) : [] }
}
function titleOverlay(title) {
  return { id: 'polish-title', type: 'title', text: title.title, subtitle: title.subtitle || '', style: title.style, position: title.position, accent: title.accent, start: 0, end: title.duration }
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
  if (!project.polish) return
  const item = project.visualOverlays.find(item => item.type === 'title')
  project.polish.title = item ? { ...project.polish.title, ...item, title: item.text, duration: item.end - item.start, enabled: true } : { ...project.polish.title, enabled: false }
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
  result.visualOverlays = [titleOverlay(plan), ...result.visualOverlays.filter(item => item.id !== 'polish-title')]
  result.polish={ title:plan, titleTrackVersion:1, notes, createdAt:new Date().toISOString(), originalDuration:0 }
  result.version+=1;result.status='planned'
  return result
}
module.exports={normalizePlan,applyPlan,titleDuration,migrateTitleTrack,syncTitleMetadata}
