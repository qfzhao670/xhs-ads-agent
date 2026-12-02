const crypto = require('node:crypto')
const path = require('node:path')
const bounded = (value, min, max, fallback = min) => Math.min(max, Math.max(min, Number.isFinite(Number(value)) ? Number(value) : fallback))

function sanitizeAudio(items, total) {
  if (!Array.isArray(items)) throw new Error('音频轨道格式错误')
  if (total < .2) return []
  return items.slice(0, 30).flatMap(item => {
    const start = bounded(item.start, 0, total)
    const sourceDuration = Number(item.sourceDuration) > 0 && Number.isFinite(Number(item.sourceDuration)) ? Number(item.sourceDuration) : undefined
    const trimStart = bounded(item.trimStart, 0, sourceDuration ? Math.max(0, sourceDuration - .2) : 86400)
    const loop = item.loop === true
    const maximum = Math.min(total - start, !loop && sourceDuration ? sourceDuration - trimStart : total)
    if (!item.path || maximum < .2) return []
    const duration = bounded(item.duration, .2, maximum)
    return [{ id: String(item.id || crypto.randomUUID()), path: String(item.path), name: String(item.name || path.basename(item.path)),
      start, trimStart, duration, sourceDuration, volume: bounded(item.volume ?? .25, 0, 1), loop,
      fadeIn: bounded(item.fadeIn ?? 0, 0, duration / 2), fadeOut: bounded(item.fadeOut ?? 0, 0, duration / 2),
      ducking: item.ducking === true, duckVolume: bounded(item.duckVolume ?? .25, 0, 1) }]
  })
}

// Use actual shot positions, including overlap, and only sources the user kept audible.
function audibleRanges(project, transitionFor, transitionLength) {
  const ranges = []
  let cursor = 0
  project.shots.forEach((shot, index) => {
    if (index && transitionFor(project, index) !== 'none') cursor -= transitionLength(project.shots[index - 1], shot)
    const end = cursor + shot.end - shot.start
    const source = project.sources.find(source => source.id === shot.sourceId)
    if (source?.hasAudio && !(shot.sourceMuted ?? (project.audioMode === 'mute')) && (shot.sourceVolume ?? 1) > 0) {
      const previous = ranges.at(-1)
      if (previous && cursor <= previous.end + .001) previous.end = Math.max(previous.end, end)
      else ranges.push({ start: cursor, end })
    }
    cursor = end
  })
  return ranges
}

function musicFilter(item, input, output, total, ranges, actualDuration) {
  const available = actualDuration - item.trimStart
  if (available < .19) throw new Error(`音乐「${item.name}」的截取起点超出了文件时长`)
  const duration = Math.min(item.duration, total - item.start, item.loop ? Infinity : available)
  const chain = [`[${input}:a]aresample=48000`, `atrim=start=${item.trimStart}:duration=${Math.min(available, duration)}`, 'asetpts=PTS-STARTPTS']
  if (item.loop && duration > available) {
    // Tiny seam fades prevent a discontinuity click without changing the chosen segment.
    chain.push('afade=t=in:d=0.015', `afade=t=out:st=${Math.max(0, available - .015)}:d=0.015`, `aloop=loop=-1:size=${Math.round(available * 48000)}`, `atrim=duration=${duration}`)
  }
  if (item.fadeIn > 0) chain.push(`afade=t=in:d=${Math.min(item.fadeIn, duration / 2)}`)
  if (item.fadeOut > 0) { const fade = Math.min(item.fadeOut, duration / 2); chain.push(`afade=t=out:st=${duration - fade}:d=${fade}`) }
  // t is clip-local here. Lower the bed 0.3s before original sound, recover over 0.5s.
  const envelopes = item.ducking ? ranges.filter(range => range.end + .5 > item.start && range.start - .3 < item.start + duration).map(range => {
    const start = range.start - item.start, end = range.end - item.start
    const level = item.duckVolume ?? .25
    return `if(lt(t,${start - .3}),1,if(lt(t,${start}),1-(1-${level})*(t-(${start - .3}))/.3,if(lt(t,${end}),${level},if(lt(t,${end + .5}),${level}+(1-${level})*(t-(${end}))/.5,1))))`
  }) : []
  const envelope = envelopes.reduce((a, b) => a ? `min(${a},${b})` : b, '') || '1'
  chain.push(`volume='${item.volume}*(${envelope})':eval=frame`, `adelay=${Math.round(item.start * 1000)}:all=1[${output}]`)
  return chain.join(',')
}
module.exports = { sanitizeAudio, audibleRanges, musicFilter }
