const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { renderKey } = require('./video-render-cache.cjs')
const { registerVideoHandlers } = require('./video-workflow.cjs')

function media(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || `${command} failed`)
  return result.stdout
}

test('video projects stay in the selected folder, reuse vision analysis, and render independent tracks', async (t) => {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) return t.skip('ffmpeg unavailable')
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'xhs-video-test-'))
  const otherRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'xhs-video-other-'))
  const previousFetch = global.fetch
  try {
    const source = path.join(root, 'sample.mp4')
    const audio = path.join(root, 'sound.wav')
    const overlay = path.join(root, 'overlay.png')
    media('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-y', source])
    media('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=660:sample_rate=48000', '-t', '3', '-y', audio])
    media('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=320x180', '-frames:v', '1', '-y', overlay])

    let visionCalls = 0
    let planningCalls = 0
    global.fetch = async (_url, options) => {
      const request = JSON.parse(options.body)
      assert.equal(request.enable_thinking, false)
      const content = request.messages[1].content
      let answer
      if (Array.isArray(content)) { visionCalls += 1; answer = { frames: content.filter((part) => part.type === 'image_url').map((_, index) => ({ scene: `第${index + 1}帧彩色测试画面`, action: '色块变化', quality: '清晰', recommendation: '适合入片' })), summary: '彩色测试画面', bestMoment: '画面清晰', quality: '良好' } }
      else {
        planningCalls += 1
        const sources = JSON.parse(content.match(/素材：(\[[\s\S]*?\])。已锁定镜头：/)[1])
        answer = { shots: [{ sourceId: sources[0].id, start: 0, end: 1.3, role: '开场', reason: '画面清晰', caption: '测试字幕' }, { sourceId: sources[0].id, start: 1.3, end: 2.6, role: '主体', reason: '继续展示画面', caption: '' }, { sourceId: sources[0].id, start: 2.6, end: 4, role: '结尾', reason: '收束主题', caption: '' }], reason: '按可用画面规划 4 秒' }
      }
      const serialized = JSON.stringify(answer)
      if (JSON.parse(options.body).stream) {
        const pieces = serialized.match(/.{1,17}/gu) || []
        return { ok: true, headers: { get: () => 'text/event-stream' }, body: new ReadableStream({ start(controller) { for (const piece of pieces) controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`)); controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n')); controller.close() } }) }
      }
      return { ok: true, json: async () => ({ choices: [{ message: { content: serialized } }] }) }
    }

    const handlers = {}
    let selectedRoot = root
    let selectedFile = source
    registerVideoHandlers({
      ipcMain: { handle(name, handler) { handlers[name] = handler } },
      dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [selectedFile] }) },
      getProjectRoot: () => selectedRoot,
      getSettings: async () => ({ apiKey: 'test', baseUrl: 'http://example.test/v1', model: 'text', visionModel: 'vision' }),
    })
    const events = []
    const event = { sender: { send(_name, payload) { events.push(payload) } } }
    const call = async (name, ...args) => {
      const result = await handlers[name](event, ...args)
      assert.equal(result.ok, true, `${name}: ${result.error}`)
      return result
    }

    const chosen = (await call('video:choose')).files
    assert.deepEqual(chosen.map((file) => file.path), [source])
    assert.ok(chosen[0].thumb.startsWith('data:image/jpeg;base64,'))
    assert.ok(chosen[0].duration >= 3.9)
    const dropped = (await call('video:preview-files', [source])).files
    assert.ok(dropped[0].thumb.startsWith('data:image/jpeg;base64,'))
    assert.equal(dropped[0].cacheHit, false)
    assert.equal(visionCalls, 0)
    assert.equal(planningCalls, 0)
    assert.deepEqual((await call('video:list')).projects, [])
    const first = (await call('video:create')).project
    assert.equal(first.audioMode, 'mute')
    const staged = await call('video:import', first.id, chosen.map((file) => file.path))
    assert.equal(staged.project.sources.length, 1)
    assert.equal(visionCalls, 0)
    assert.equal(planningCalls, 0)
    await call('video:generate', first.id)
    assert.equal(visionCalls, 1)
    assert.equal(planningCalls, 1)
    assert.equal((await call('video:preview-files', [source])).files[0].cacheHit, true)
    const copiedSource = path.join(root, 'sample-copy.mp4')
    await fs.copyFile(source, copiedSource)
    assert.equal((await call('video:preview-files', [copiedSource])).files[0].cacheHit, true)
    assert.ok(events.some((item) => item.kind === 'frame-queued'))
    assert.ok(events.some((item) => item.kind === 'frame-stream' && item.frameIndex === 0 && item.frameInsight.scene.includes('彩色测试画面')))
    assert.ok(events.some((item) => item.kind === 'frame-done' && item.frameInsight.scene.includes('彩色测试画面')))
    assert.ok(events.some((item) => item.kind === 'shot-stream' && item.shotDraft.role.includes('开场')))
    assert.ok(events.some((item) => item.kind === 'planning-stream' && item.insight.includes('规划')))
    assert.ok(events.some((item) => item.kind === 'source-ready'))
    assert.ok(events.some((item) => item.kind === 'source-complete'))
    assert.ok(events.some((item) => item.kind === 'plan-shot' && item.shot.role === '开场'))
    const cache = (await call('video:library')).materials[0]
    assert.equal(cache.frameCount, 2)
    const detail = await call('video:cache-detail', cache.hash)
    assert.equal(detail.frames.length, 2)
    assert.equal(detail.frames[0].insight.scope, 'frame')
    assert.ok(detail.frames[0].thumbnail.startsWith('data:image/jpeg;base64,'))

    selectedRoot = otherRoot
    assert.deepEqual((await call('video:list')).projects, [])
    selectedRoot = root
    const second = (await call('video:create')).project
    const imported = (await call('video:select', second.id)).project
    assert.equal(imported.sources[0].cached, true)
    const legacyFile = path.join(root, '宣传视频', second.id, 'project.json')
    const legacyProject = JSON.parse(await fs.readFile(legacyFile, 'utf8'))
    legacyProject.introTitle = '旧片头'
    await fs.writeFile(legacyFile, JSON.stringify(legacyProject))
    const planned = (await call('video:generate', second.id)).project
    assert.equal(visionCalls, 1)
    assert.equal(planningCalls, 2)
    assert.equal(Object.hasOwn(planned, 'introTitle'), false)
    assert.equal(planned.motionTransitions, true)
    assert.ok(events.some((item) => item.kind === 'cache-hit' && item.sourceId === imported.sources[0].id))
    assert.ok(events.some((item) => item.kind === 'source-complete' && item.sourceId === imported.sources[0].id && item.reused))
    assert.equal(planned.visualOverlays.length, 1)

    selectedFile = audio
    const withAudio = (await call('video:select-music', second.id)).project
    assert.equal(withAudio.audioClips[0].ducking, true)
    assert.equal(withAudio.audioClips[0].sourceDuration, 3)
    assert.equal(withAudio.audioClips[0].fadeIn, .5)
    const replacement = (await call('video:select-music', second.id, { path: audio, replaceId: withAudio.audioClips[0].id })).project
    assert.equal(replacement.audioClips.length, 1)
    assert.equal(replacement.audioClips[0].id, withAudio.audioClips[0].id)
    assert.notEqual(replacement.audioClips[0].path, withAudio.audioClips[0].path)
    assert.ok(withAudio.audioClips[0].path.startsWith(path.join(root, '宣传视频', second.id, 'audio')))
    const image = `data:image/png;base64,${(await fs.readFile(overlay)).toString('base64')}`
    const rendered = (await call('video:render', second.id, [{ id: planned.visualOverlays[0].id, dataUrl: image }])).project
    assert.equal(rendered.status, 'ready')
    const preview = path.join(root, '宣传视频', second.id, 'preview.mp4')
    const info = JSON.parse(media('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', preview]))
    assert.ok(info.streams.some((stream) => stream.codec_type === 'video'))
    assert.ok(info.streams.some((stream) => stream.codec_type === 'audio'))
    assert.ok(Number(info.format.duration) >= 3.1 && Number(info.format.duration) <= 3.3)

    // Audio-only edits reuse all cuts and the assembled video.
    const parts = path.join(root, '宣传视频', second.id, 'render-parts')
    const cutFiles = [...rendered.shots.map(shot => `shot-${renderKey(shot.id)}.mp4`), 'combined.mp4', 'visual-composite.mp4'].map(name => path.join(parts, name))
    const stamps = await Promise.all(cutFiles.map(async file => (await fs.stat(file)).mtimeMs))
    await call('video:save', second.id, { audioClips: rendered.audioClips.map(clip => ({ ...clip, volume: .2 })) })
    await call('video:render', second.id, [{ id: planned.visualOverlays[0].id, dataUrl: image }])
    assert.deepEqual(await Promise.all(cutFiles.map(async file => (await fs.stat(file)).mtimeMs)), stamps)
    // Source volume edits preserve the encoded video, including its text overlay.
    const renderPreview = () => call('video:render', second.id, [{ id: planned.visualOverlays[0].id, dataUrl: image }])
    const videoHash = () => media('ffmpeg', ['-v', 'error', '-i', preview, '-map', '0:v:0', '-c', 'copy', '-f', 'hash', '-'])
    const rms = (start = 0, duration = 10) => {
      const decoded = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(start), '-i', preview, '-t', String(duration), '-map', '0:a:0', '-f', 'f32le', '-ac', '1', '-'], { maxBuffer: 8_000_000 })
      assert.equal(decoded.status, 0)
      let sum = 0
      for (let offset = 0; offset < decoded.stdout.length; offset += 4) sum += decoded.stdout.readFloatLE(offset) ** 2
      return Math.sqrt(sum / (decoded.stdout.length / 4))
    }
    await call('video:save', second.id, { audioClips: [] })
    await renderPreview()
    assert.ok(rms() < .00001, 'new projects default to silent original audio')
    await call('video:save', second.id, { audioMode: 'keep' })
    await renderPreview()
    const originalHash = videoHash(), originalRms = rms()
    await call('video:save', second.id, { shots: rendered.shots.map(shot => ({ ...shot, sourceVolume: .25 })) })
    await renderPreview()
    assert.equal(videoHash(), originalHash)
    assert.ok(rms() / originalRms > .22 && rms() / originalRms < .28, 'source volume must actually change')
    assert.deepEqual(await Promise.all(cutFiles.map(async file => (await fs.stat(file)).mtimeMs)), stamps)
    // Muting one clip preserves its volume and leaves the other source clips audible.
    const perClip = rendered.shots.map((shot, index) => ({ ...shot, sourceVolume: .25, sourceMuted: index === 0 }))
    await call('video:save', second.id, { shots: perClip })
    const reopened = (await call('video:get', second.id)).project
    assert.equal(reopened.shots[0].sourceMuted, true)
    assert.equal(reopened.shots[1].sourceMuted, false)
    assert.equal(reopened.shots[0].sourceVolume, .25)
    const beforeMuteRender = events.length
    await renderPreview()
    const muteEvents = events.slice(beforeMuteRender)
    assert.ok(!muteEvents.some(item => item.kind === 'render-active'), 'mute-only edits must never trigger picture rendering')
    assert.equal(muteEvents.filter(item => item.kind === 'render-shot' && item.label.includes('已复用')).length, rendered.shots.length)
    assert.ok(muteEvents.some(item => item.label.includes('正在更新原声音量')))
    assert.equal(videoHash(), originalHash)
    assert.ok(rms(.2, .4) < .00001, 'only the first clip is silent')
    assert.ok(rms(1.4, .3) > .001, 'the second clip remains audible')
    // Legacy globally muted projects can enable a single clip without enabling others.
    await call('video:save', second.id, { audioMode: 'mute', shots: rendered.shots.map((shot, index) => ({ ...shot, sourceVolume: .25, ...(index === 1 ? { sourceMuted: false } : {}) })) })
    await renderPreview()
    assert.ok(rms(.2, .4) < .00001)
    assert.ok(rms(1.4, .3) > .001)
    // Unmute restores the saved level, without touching neighboring clips.
    await call('video:save', second.id, { audioMode: 'keep', shots: perClip.map(shot => ({ ...shot, sourceMuted: false })) })
    await renderPreview()
    assert.ok(rms(.2, .4) > .001)
    assert.ok(rms() / originalRms > .22 && rms() / originalRms < .28)
    assert.deepEqual(await Promise.all(cutFiles.map(async file => (await fs.stat(file)).mtimeMs)), stamps)
    // Reset to legacy controls for the existing global-mute compatibility checks.
    await call('video:save', second.id, { shots: rendered.shots })
    await call('video:save', second.id, { audioMode: 'mute' })
    await renderPreview()
    assert.equal(videoHash(), originalHash)
    assert.ok(rms() < .00001, 'muted source must be silent')
    await call('video:save', second.id, { audioClips: rendered.audioClips })
    await renderPreview()
    assert.equal(videoHash(), originalHash)
    assert.ok(rms() > .001, 'source mute must not mute background music')
    await call('video:save', second.id, { audioMode: 'keep', shots: rendered.shots })
    await renderPreview()
    assert.deepEqual(await Promise.all(cutFiles.map(async file => (await fs.stat(file)).mtimeMs)), stamps)
    // Changing one crop only invalidates that shot and downstream composites.
    await call('video:save', second.id, { shots: rendered.shots.map((shot, index) => index === 1 ? { ...shot, cropX: .2 } : shot) })
    await call('video:render', second.id, [{ id: planned.visualOverlays[0].id, dataUrl: image }])
    const changed = await Promise.all(cutFiles.map(async file => (await fs.stat(file)).mtimeMs))
    assert.equal(changed[0], stamps[0]); assert.equal(changed[2], stamps[2])
    assert.notEqual(changed[1], stamps[1]); assert.notEqual(changed[3], stamps[3])

    // Reordering retains all per-shot caches, then rebuilds only the assembly.
    const cropped = (await call('video:get', second.id)).project
    await call('video:save', second.id, { shots: [...cropped.shots].reverse() })
    await renderPreview()
    const reordered = await Promise.all(cutFiles.map(async file => (await fs.stat(file)).mtimeMs))
    assert.deepEqual(reordered.slice(0, 3), changed.slice(0, 3))
    assert.notEqual(reordered[3], changed[3])
    await call('video:save', second.id, { shots: cropped.shots })
    await renderPreview()

    await fs.cp(path.join(root, '宣传视频'), path.join(otherRoot, '宣传视频'), { recursive: true })
    selectedRoot = otherRoot
    const moved = (await call('video:get', second.id)).project
    assert.ok(moved.sources[0].path.startsWith(path.join(otherRoot, '宣传视频', '素材库')))
    assert.ok(moved.audioClips[0].path.startsWith(path.join(otherRoot, '宣传视频', second.id, 'audio')))
    const customized = (await call('video:save', second.id, { shots: moved.shots.map((shot, index) => ({ ...shot, sourceVolume: .5, transition: index === 1 ? 'none' : index === 2 ? 'circleopen' : undefined })) })).project
    assert.equal(customized.shots[1].transition, 'none')
    assert.equal(customized.shots[2].transition, 'circleopen')
    await call('video:render', second.id, [{ id: planned.visualOverlays[0].id, dataUrl: image }])
    const mixedPreview = path.join(otherRoot, '宣传视频', second.id, 'preview.mp4')
    const mixedInfo = JSON.parse(media('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', mixedPreview]))
    assert.ok(Number(mixedInfo.format.duration) >= 3.5 && Number(mixedInfo.format.duration) <= 3.7)
    assert.ok(events.some((item) => item.kind === 'render-active'))
    assert.ok(events.some((item) => item.kind === 'render-shot'))
    const removed = await call('video:cache-delete', cache.hash)
    assert.equal(removed.detachedProjects, 2)
    assert.equal((await call('video:library')).materials.length, 0)
    const detached = (await call('video:get', second.id)).project
    assert.ok(detached.sources[0].path.startsWith(path.join(otherRoot, '宣传视频', second.id, 'media')))
    assert.equal(detached.sources[0].summary, '')
    await fs.access(path.join(otherRoot, '宣传视频', second.id, 'preview.mp4'))
    const withoutSource = (await call('video:source-delete', second.id, detached.sources[0].id)).project
    assert.equal(withoutSource.sources.length, 0)
    assert.equal(withoutSource.shots.length, 0)
    assert.equal(withoutSource.previewVersion, 0)
    await assert.rejects(fs.access(detached.sources[0].path))
    await call('video:delete', second.id)
    assert.ok(!(await call('video:list')).projects.some((item) => item.id === second.id))
  } finally {
    global.fetch = previousFetch
    await fs.rm(root, { recursive: true, force: true })
    await fs.rm(otherRoot, { recursive: true, force: true })
  }
})
