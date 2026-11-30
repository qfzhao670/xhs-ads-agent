const clamp = (value, min, max, fallback = 0) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback
const themes = require('./title-assets/styles.json')
const legacyStyles = { youth: 'pop', brush: 'ink', poetic: 'cinema', city: 'kinetic', editorial: 'cinema' }
const normalizeStyle = style => Object.hasOwn(themes, style) ? style : legacyStyles[style] || 'kinetic'
function normalizeLook(raw = {}, project, theme = 'kinetic') {
  raw = raw && typeof raw === 'object' ? raw : {}
  const seen = new Set()
  return {
    version: 2, theme: Object.hasOwn(themes, theme) ? theme : 'kinetic',
    palette: ['neutral', 'cool', 'warm'].includes(raw.palette) ? raw.palette : themes[theme]?.palette || 'cool',
    shots: (Array.isArray(raw.shots) ? raw.shots : []).flatMap(item => {
      if (!item || !project.shots.some(shot => shot.id === item.shotId) || seen.has(item.shotId)) return []
      seen.add(item.shotId)
      return [{ shotId: item.shotId, motion: ['push', 'pull', 'left', 'right', 'punch'].includes(item.motion) ? item.motion : 'none',
        exposure: clamp(item.exposure, -.035, .035), warmth: clamp(item.warmth, -.025, .025),
        focusX: clamp(item.focusX, .2, .8, .5), focusY: clamp(item.focusY, .2, .8, .5),
        label: [...String(item.label || '').replace(/[<>\x00-\x1f]/g, '').trim()].slice(0, 8).join(''),
        labelPosition: item.labelPosition === 'top' ? 'top' : 'bottom',
        accentCut: ['prism', 'shutter', 'none'].includes(item.accentCut) ? item.accentCut : 'auto' }]
    }),
  }
}
function lookFilter(project, shot, width, height) {
  const look = project.polish?.look
  if (!look || shot.locked) return ''
  const item = look.shots.find(item => item.shotId === shot.id)
  const filters = []
  if (item && item.motion !== 'none' && shot.end - shot.start >= 1.2) {
    const frames = Math.max(1, Math.round((shot.end - shot.start) * 30) - 1)
    const p = `min(on/${frames},1)`
    const e = item.motion === 'punch' ? `1-pow(1-${p},4)` : `(${p})*(${p})*(3-2*(${p}))`
    const move = item.motion === 'punch' ? .12 : .075
    const z = ['push', 'punch'].includes(item.motion) ? `1+${move}*${e}` : item.motion === 'pull' ? `1+${move}*(1-${e})` : `${1 + move}`
    const x = item.motion === 'left' ? `1-${e}` : item.motion === 'right' ? e : String(item.focusX)
    filters.push(`scale=${width * 2}:${height * 2}:flags=lanczos`, `zoompan=z='${z}':x='(iw-iw/zoom)*(${x})':y='(ih-ih/zoom)*${item.focusY}':d=1:s=${width}x${height}:fps=30`)
  }
  const warmth = (item?.warmth || 0) + (look.palette === 'warm' ? .018 : look.palette === 'cool' ? -.018 : 0)
  filters.push(`eq=contrast=1.065:brightness=${item?.exposure || 0}:saturation=${look.theme === 'pop' ? 1.16 : 1.08}:gamma=1.025:gamma_weight=0.55`)
  filters.push(`colorbalance=rm=${warmth}:bm=${-warmth}:pl=1`)
  return filters.join(',')
}
function shotLayout(project) {
  let cursor = 0
  return project.shots.map((shot, index) => {
    const transition = index && (shot.transition ? shot.transition !== 'none' : project.motionTransitions)
    const overlap = transition ? Math.min(.4, (project.shots[index - 1].end - project.shots[index - 1].start) / 3, (shot.end - shot.start) / 3) : 0
    cursor -= overlap
    const start = cursor; cursor += shot.end - shot.start
    return { shot, start, end: cursor, cut: start + overlap / 2 }
  })
}
function designOverlays(project, plan) {
  const look = plan.look
  if (!look) return []
  const positions = shotLayout(project), total = positions.at(-1)?.end || 0
  const authored = project.visualOverlays.filter(item => !item.id.startsWith('polish-'))
  const overlaps = (start, end) => authored.some(item => item.start < end + .15 && item.end > start - .15)
  const result = []
  const common = { type: 'title', style: look.theme, accent: plan.accent, subtitle: '' }
  let lastEnd = 2.2
  for (const { shot, start, end } of positions) {
    const item = look.shots.find(item => item.shotId === shot.id)
    const from = Math.max(start + .32, lastEnd + .45)
    const to = Math.min(end - .2, from + 2.5, total - 2.8)
    if (!item?.label || shot.locked || result.length >= 3 || to - from < 1.5 || overlaps(from, to)) continue
    result.push({ ...common, id: `polish-label-${shot.id}`, variant: 'label', text: item.label, position: item.labelPosition, start: from, end: to })
    lastEnd = to
  }
  if (total >= 6 && !positions.at(-1).shot.locked && !overlaps(total - 2.4, total)) {
    result.push({ ...common, ...(plan.lines ? { lines: plan.lines } : {}), id: 'polish-outro', variant: 'outro', text: plan.title, subtitle: plan.subtitle, position: 'center', start: total - 2.4, end: total })
  }
  return result
}
// Recompute accents from the edited timeline: deleting/reordering a shot cannot leave a stale sweep.
function transitionAccents(project) {
  if (project.polish?.look?.version !== 2) return []
  const positions = shotLayout(project), total = positions.at(-1)?.end || 0
  const result = []
  const authored = project.visualOverlays.filter(item => !item.id.startsWith('polish-'))
  for (let index = 1; index < positions.length; index++) {
    const { shot, cut } = positions[index]
    const look = project.polish.look.shots.find(item => item.shotId === shot.id)
    if (shot.locked || positions[index - 1].shot.locked || look?.accentCut === 'none' || result.length >= 3 || cut < 2.3 || cut > total - 2 || (result.length && cut - result.at(-1).at < 2.3)) continue
    if (authored.some(item => item.start < cut + .25 && item.end > cut - .25)) continue
    result.push({ at: cut, duration: .5, kind: ['prism', 'shutter'].includes(look?.accentCut) ? look.accentCut : result.length % 2 ? 'shutter' : 'prism', theme: project.polish.look.theme, accent: project.polish.title?.accent || themes[normalizeStyle(project.polish.look.theme)].accent })
  }
  return result
}
module.exports = { themes, normalizeStyle, normalizeLook, lookFilter, designOverlays, transitionAccents }
