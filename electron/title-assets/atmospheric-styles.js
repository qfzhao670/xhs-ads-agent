/* Original Canvas interpretations of glow layering and progress-driven slice masks.
 * Time is explicit: a repeated render of the same frame is bit-for-bit deterministic. */
(() => {
  const clamp = n => Math.max(0, Math.min(1, n))
  const ease = n => 1 - Math.pow(1 - clamp(n), 3)
  const sans = '"PingFang SC", "Microsoft YaHei", sans-serif'
  function diamond(x, y, r, fill) {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fillStyle = fill; ctx.fill()
  }
  function glyph(value, x, y, size, maxWidth, theme, accent, time, progress) {
    ctx.save(); ctx.translate(x, y)
    ctx.font = theme === 'cinema' ? `${size}px Poem` : `700 ${size}px ${sans}`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    ctx.scale(Math.min(1, maxWidth / Math.max(1, ctx.measureText(value).width)), 1)
    if (theme === 'neon') {
      ctx.fillStyle = 'rgba(18,9,35,.92)'; ctx.fillText(value, 0, 0)
      ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.shadowColor = accent
      for (const blur of [35, 17, 6]) { ctx.shadowBlur = blur; ctx.strokeText(value, 0, 0) }
      ctx.shadowBlur = 0; ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff4ff'; ctx.strokeText(value, 0, 0)
      // A moving cyan trace is confined to the letter outlines.
      ctx.save(); ctx.beginPath(); ctx.rect(-700 + ((time * 500) % 1500), -size, 95, size * 2); ctx.clip()
      ctx.strokeStyle = '#58f4ff'; ctx.shadowColor = '#58f4ff'; ctx.shadowBlur = 18; ctx.lineWidth = 4; ctx.strokeText(value, 0, 0); ctx.restore()
    } else {
      ctx.save(); ctx.beginPath(); ctx.rect(-700, -size * .6, 1400 * progress, size * 1.3); ctx.clip()
      ctx.shadowColor = '#100903'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5
      ctx.strokeStyle = '#755328'; ctx.lineWidth = 3; ctx.strokeText(value, 0, 0)
      const grad = ctx.createLinearGradient(-size, -size * .5, size, size * .7)
      for (const [at, color] of [[0, '#fff4c8'], [.25, accent], [.48, '#91642f'], [.55, '#fff0bd'], [.8, accent], [1, '#b97b30']]) grad.addColorStop(at, color)
      ctx.fillStyle = grad; ctx.fillText(value, 0, 0); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
      ctx.restore()
    }
    ctx.restore()
  }
  window.paintAtmospheric = (config, time, h, portrait) => {
    const theme = config.style, neon = theme === 'neon'
    const accent = config.accent || (neon ? '#ff76e8' : '#f2cc7e')
    const label = config.variant === 'label'
    const enter = ease(time / (neon ? .45 : .6)), fade = ease((config.duration - time) / .3)
    const opacity = clamp(time / .09) * fade
    const wantedY = config.position === 'top' ? h * .24 : config.position === 'bottom' ? h * .77 : h * .5
    ctx.save(); ctx.globalAlpha = opacity
    if (label) {
      const size = portrait ? 100 : 82, y = wantedY
      ctx.font = neon ? `700 ${size}px ${sans}` : `${size}px Poem`
      const w = Math.min(1050, Math.max(420, ctx.measureText(config.title).width + 140)), x = 90 + w / 2
      ctx.save(); ctx.translate((1 - enter) * -120, 0)
      ctx.fillStyle = neon ? 'rgba(19,9,40,.82)' : 'rgba(30,20,11,.85)'
      ctx.fillRect(90, y - size * .75, w, size * 1.5)
      ctx.strokeStyle = accent; ctx.lineWidth = neon ? 3 : 1
      if (neon) {
        ctx.shadowColor = accent; ctx.shadowBlur = 16; ctx.strokeRect(90, y - size * .75, w, size * 1.5); ctx.shadowBlur = 0
        ctx.strokeStyle = '#58f4ff'; ctx.beginPath(); ctx.moveTo(110, y + size * .9); ctx.lineTo(110 + (w - 40) * enter, y + size * .9); ctx.stroke()
      } else {
        ctx.strokeRect(82, y - size * .83, w + 16, size * 1.66)
        for (const yy of [y - size * .66, y + size * .66]) { ctx.beginPath(); ctx.moveTo(115, yy); ctx.lineTo(65 + w, yy); ctx.stroke() }
        diamond(90, y, 9, accent); diamond(90 + w, y, 9, accent)
      }
      glyph(config.title, x, y, size, w - 95, theme, accent, time, enter)
      ctx.restore(); ctx.restore(); return
    }
    const chars = [...config.title], suffix = ['研学', '之旅', '探索', '体验', '行动', '空间', '世界', '未来'].find(word => config.title.endsWith(word))
    const split = suffix ? chars.length - 2 : Math.ceil(chars.length / 2)
    const rows = config.lines?.length === 2 && config.lines.join('') === config.title ? config.lines : chars.length > 4 ? [chars.slice(0, split).join(''), chars.slice(split).join('')] : [config.title]
    const size = portrait ? 205 : rows.length === 2 ? 164 : 200, lineHeight = size * 1.15
    const half = rows.length * lineHeight / 2
    const y = Math.max(half + 80, Math.min(h - half - 110, wantedY - 20))
    const fog = ctx.createRadialGradient(640, y, 50, 640, y, portrait ? 1100 : 820)
    fog.addColorStop(0, neon ? 'rgba(12,3,30,.84)' : 'rgba(24,14,5,.82)'); fog.addColorStop(1, 'rgba(10,6,16,.12)')
    ctx.fillStyle = fog; ctx.fillRect(0, 0, 1280, h)
    if (neon) {
      // Continuous ribbons orbit the hollow lettering, instead of the solid metal extrusions.
      for (let ribbon = 0; ribbon < 3; ribbon++) {
        ctx.save(); ctx.strokeStyle = ribbon % 2 ? '#58f4ff' : accent; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 20; ctx.lineWidth = ribbon === 1 ? 3 : 1.5
        ctx.globalAlpha *= .65; ctx.beginPath()
        for (let x = -40; x <= 1320; x += 8) {
          const yy = y + Math.sin(x / 270 + time * .9 + ribbon * 1.8) * (half + 95) + Math.sin(x / 130 + time) * 22
          x === -40 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy)
        }
        ctx.stroke(); ctx.restore()
      }
      for (let i = 0; i < 24; i++) {
        const x = (i * 173 + time * (12 + i % 7)) % 1280, yy = y + Math.sin(i * 8.1) * (half + 200)
        ctx.save(); ctx.globalAlpha *= .25 + .35 * (Math.sin(time * 2 + i) + 1) / 2
        ctx.fillStyle = i % 2 ? '#58f4ff' : accent; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12; ctx.fillRect(x, yy, 3, 3); ctx.restore()
      }
    } else {
      // Symmetrical Art Deco fans, gold rules and a moving light reflection.
      ctx.save(); ctx.globalAlpha *= .4; ctx.strokeStyle = accent; ctx.lineWidth = 1
      for (const side of [-1, 1]) for (let i = 0; i < 15; i++) {
        const angle = (i / 14 - .5) * 1.35, originX = 640 + side * 560
        ctx.beginPath(); ctx.moveTo(originX, y); ctx.lineTo(originX - side * Math.cos(angle) * 260 * enter, y + Math.sin(angle) * 650 * enter); ctx.stroke()
      }
      ctx.restore()
      for (let inset = 0; inset < 3; inset++) {
        ctx.strokeStyle = accent; ctx.globalAlpha = opacity * (inset ? .28 : .7); ctx.lineWidth = 1
        const pad = 80 + inset * 14, top = y - half - 46 - inset * 12, bottom = y + half + 90 + inset * 12
        ctx.beginPath(); ctx.moveTo(pad, top + 35); ctx.lineTo(pad, top); ctx.lineTo(1280 - pad, top); ctx.lineTo(1280 - pad, top + 35); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(pad, bottom - 35); ctx.lineTo(pad, bottom); ctx.lineTo(1280 - pad, bottom); ctx.lineTo(1280 - pad, bottom - 35); ctx.stroke()
      }
      ctx.globalAlpha = opacity; diamond(640, y - half - 46, 10, accent)
    }
    rows.forEach((row, i) => {
      const p = ease((time - i * .12) / .55), yy = y + (i - (rows.length - 1) / 2) * lineHeight
      ctx.save(); ctx.translate(0, (1 - p) * 24); ctx.globalAlpha *= p
      glyph(row, 640, yy, size, 1000, theme, accent, time, p); ctx.restore()
    })
    if (config.subtitle) {
      ctx.save(); ctx.globalAlpha *= ease((time - .3) / .4); ctx.font = `${portrait ? 32 : 27}px ${neon ? sans : 'Poem'}`
      ctx.fillStyle = neon ? '#e9dfff' : '#f6e1b4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(config.subtitle, 640, y + half + 38, 1020); ctx.restore()
    }
    ctx.restore()
  }
  window.paintAtmosphericTransition = (effect, p, accent, secondary, deep) => {
    const envelope = Math.sin(p * Math.PI)
    if (effect.theme === 'neon') {
      const radius = envelope * 920
      ctx.fillStyle = deep; ctx.beginPath(); ctx.arc(640, 360, radius, 0, Math.PI * 2); ctx.fill()
      ctx.shadowBlur = 24; ctx.shadowColor = accent; ctx.strokeStyle = accent; ctx.lineWidth = 6; ctx.stroke()
      ctx.shadowBlur = 10; ctx.strokeStyle = secondary; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(640, 360, Math.max(0, radius - 18), 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0
    } else {
      for (let i = 0; i < 10; i++) {
        const center = (i + .5) * 128, w = Math.min(1, envelope * 1.3) * 130
        const gradient = ctx.createLinearGradient(center - w / 2, 0, center + w / 2, 0)
        gradient.addColorStop(0, deep); gradient.addColorStop(.5, secondary); gradient.addColorStop(.65, accent); gradient.addColorStop(1, deep)
        ctx.fillStyle = gradient; ctx.fillRect(center - w / 2, -1, w, 722)
      }
    }
  }
})()
