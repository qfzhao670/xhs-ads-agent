import { useState } from 'react'
import { Film, LoaderCircle, Plus, Scissors, Upload, X } from 'lucide-react'

export type PendingVideo = { path: string; name: string; size: number; duration?: number; width?: number; height?: number; thumb?: string; cacheHit?: boolean; error?: string; loading?: boolean }

const formatSize = (size: number) => size >= 1024 ** 3 ? `${(size / 1024 ** 3).toFixed(1)} GB` : `${(size / 1024 ** 2).toFixed(1)} MB`
const formatDuration = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export default function VideoUploadDialog({ files, addFiles, removeFile, chooseFiles, start, close, error }: {
  files: PendingVideo[]
  addFiles: (files: File[]) => void
  removeFile: (path: string) => void
  chooseFiles: () => void
  start: () => void
  close: () => void
  error: string
}) {
  const [dragging, setDragging] = useState(false)
  const ready = files.filter((file) => !file.loading && !file.error).length
  const preparing = files.some((file) => file.loading)
  const invalid = files.some((file) => file.error)

  return <div className="video-cache-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
    <section className="video-upload-dialog" role="dialog" aria-modal="true" aria-labelledby="video-upload-title">
      <header className="video-upload-header">
        <div><span className="video-upload-step">准备素材 <b>01 / 02</b></span><h2 id="video-upload-title">选好画面，再开始剪辑</h2><p>每段素材至少选取一个有效片段，由 AI 决定截取位置、时长和排列顺序。</p></div>
        <button className="video-icon-button" onClick={close} aria-label="关闭上传窗口"><X size={18} /></button>
      </header>
      <div className="video-upload-body">
        <div className={`video-upload-drop ${dragging ? 'dragging' : ''} ${files.length ? 'has-files' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDragging(true) }} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setDragging(true) }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false) }} onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(Array.from(event.dataTransfer.files)) }}>
          {files.length ? <><div className="video-upload-drop-heading"><div><Upload size={16} /><span>继续拖入视频，或</span><button type="button" onClick={chooseFiles}>选择文件</button></div><small>{files.length} 段视频</small></div><div className="video-upload-grid">{files.map((file, index) => <article className={`video-upload-card ${file.error ? 'invalid' : ''}`} key={file.path}>
          <div className="video-upload-frame">{file.thumb ? <img src={file.thumb} alt={`${file.name} 首帧预览`} /> : file.loading ? <LoaderCircle className="spin" size={27} /> : <Film size={27} />}
            {file.cacheHit && <span className="video-upload-cached" title="已有分析记录，剪辑时会复用">缓存命中</span>}
            <span className="video-upload-index">{String(index + 1).padStart(2, '0')}</span>
            {file.duration != null && <span className="video-upload-duration">{formatDuration(file.duration)}</span>}
            <button type="button" onClick={() => removeFile(file.path)} title={`移除 ${file.name}`} aria-label={`移除 ${file.name}`}><X size={16} /></button>
          </div>
          <div className="video-upload-info"><strong title={file.name}>{file.name}</strong><small>{file.error || (file.loading ? '正在读取首帧…' : `${formatSize(file.size)} · ${file.width} × ${file.height}`)}</small></div>
        </article>)}<button type="button" className="video-upload-add" onClick={chooseFiles}><Plus size={20} /><span>添加视频</span></button></div></> : <div className="video-upload-empty"><span className="video-upload-drop-icon"><Upload size={28} /></span><strong>把视频拖到这里</strong><span>或选择本地视频，支持多次添加</span><button type="button" className="video-button" onClick={chooseFiles}><Plus size={15} />选择视频</button><small>MP4 · MOV · M4V · WEBM · MKV</small></div>}
        </div>
        {error && <div className="video-feedback error" role="alert">{error}</div>}
      </div>
      <footer className="video-upload-footer"><span>{preparing ? '正在生成首帧预览…' : invalid ? '移除无法读取的视频后继续' : ready ? `已准备 ${ready} 段视频` : '添加视频后即可继续'}</span><div><button className="video-button" onClick={close}>取消</button><button className="video-button primary" onClick={start} disabled={!ready || preparing || invalid}><Scissors size={15} />开始剪辑</button></div></footer>
    </section>
  </div>
}
