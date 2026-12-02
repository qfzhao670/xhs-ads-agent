import { Music2, Play, RefreshCw, Trash2 } from 'lucide-react'

type Props = {
  clip: VideoAudioClip
  total: number
  originalCount: number
  onChange: (changes: Partial<VideoAudioClip>) => void
  onReplace: () => void
  onRemove: () => void
  onPreview: () => void
}

export default function VideoMusicEditor({ clip, total, originalCount, onChange, onReplace, onRemove, onPreview }: Props) {
  const available = Math.max(.2, (clip.sourceDuration ?? total + clip.trimStart) - clip.trimStart)
  const maxDuration = Math.max(.2, Math.min(total - clip.start, clip.loop ? total : available))
  const change = (patch: Partial<VideoAudioClip>) => {
    const next = { ...clip, ...patch }
    next.start = Math.max(0, Math.min(total - .2, next.start))
    next.trimStart = Math.max(0, Math.min(Math.max(0, (next.sourceDuration ?? Infinity) - .2), next.trimStart))
    next.duration = Math.max(.2, Math.min(next.duration, total - next.start, next.loop ? Infinity : (next.sourceDuration ?? Infinity) - next.trimStart))
    next.fadeIn = Math.min(next.fadeIn ?? 0, next.duration / 2)
    next.fadeOut = Math.min(next.fadeOut ?? 0, next.duration / 2)
    onChange(next)
  }
  return <div className="video-music-editor">
    <div className="video-music-file"><Music2 size={20} /><div><strong title={clip.name}>{clip.name}</strong><small>{clip.sourceDuration ? `音乐全长 ${clip.sourceDuration.toFixed(1)} 秒 · ` : ''}使用 {clip.duration.toFixed(1)} 秒</small></div></div>
    <fieldset><legend>截取与位置</legend>
      <label>视频中开始于 <span><input aria-label="配乐时间线起点" type="number" min="0" max={Math.max(0, total - .2)} step="0.1" value={clip.start} onChange={e => change({ start: Number(e.target.value) })} /> 秒</span></label>
      <label>从音乐第几秒开始 <span><input aria-label="配乐素材起点" type="number" min="0" max={clip.sourceDuration ? clip.sourceDuration - .2 : undefined} step="0.1" value={clip.trimStart} onChange={e => change({ trimStart: Number(e.target.value) })} /> 秒</span></label>
      <label>播放时长 <span><input aria-label="配乐时长" type="number" min="0.2" max={maxDuration} step="0.1" value={clip.duration} onChange={e => change({ duration: Number(e.target.value) })} /> 秒</span></label>
      <label className="music-check"><input type="checkbox" checked={!!clip.loop} onChange={e => change({ loop: e.target.checked })} />音乐不足时循环</label>
      <button className="video-button music-fill" onClick={() => change({ duration: total - clip.start, loop: available < total - clip.start || !!clip.loop })}>铺满到视频结尾</button>
    </fieldset>
    <fieldset><legend>音量与过渡</legend>
      <label className="music-slider">配乐音量 <output>{Math.round(clip.volume * 100)}%</output><input aria-label="配乐音量" type="range" min="0" max="1" step="0.01" value={clip.volume} onChange={e => change({ volume: Number(e.target.value) })} /></label>
      <div className="music-fades"><label>淡入 <span><input aria-label="配乐淡入秒数" type="number" min="0" max={clip.duration / 2} step="0.1" value={clip.fadeIn ?? 0} onChange={e => change({ fadeIn: Number(e.target.value) })} /> 秒</span></label><label>淡出 <span><input aria-label="配乐淡出秒数" type="number" min="0" max={clip.duration / 2} step="0.1" value={clip.fadeOut ?? 0} onChange={e => change({ fadeOut: Number(e.target.value) })} /> 秒</span></label></div>
    </fieldset>
    <fieldset className="music-duck"><legend>原声避让</legend>
      <label className="music-check"><input type="checkbox" checked={!!clip.ducking} onChange={e => change({ ducking: e.target.checked })} />保留原声时降低配乐</label>
      {clip.ducking && <label className="music-slider">降至配乐音量的 <output>{Math.round((clip.duckVolume ?? .25) * 100)}%</output><input aria-label="原声期间配乐保留比例" type="range" min="0" max="1" step="0.05" value={clip.duckVolume ?? .25} onChange={e => change({ duckVolume: Number(e.target.value) })} /></label>}
      <p>{originalCount ? `当前有 ${originalCount} 段保留原声。` : '当前原声均已静音；在原视频音频轨道中可逐段开启。'}{clip.ducking ? '开启原声的整段画面会降低配乐，前后平滑过渡。' : '配乐保持设定音量。'}</p>
    </fieldset>
    <button className="video-button primary music-preview" onClick={onPreview}><Play size={14} />应用并试听</button>
    <div className="music-actions"><button className="video-button" onClick={onReplace}><RefreshCw size={14} />替换音乐</button><button className="video-button danger" onClick={onRemove}><Trash2 size={14} />删除</button></div>
  </div>
}
