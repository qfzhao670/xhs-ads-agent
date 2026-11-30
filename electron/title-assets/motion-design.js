/* Original frame-addressable motion graphics. No wall-clock animation or random state.
 * Design references: Remotion's scale/word entrances, Motion Canvas' spring timing,
 * and GL Transitions' progress-driven directional masks. See VISUAL-DESIGN.md. */
(() => {
  const palettes = {
    kinetic: ['#83f5ff', '#3658ff', '#101a42'],
    pop: ['#e9ff65', '#8d40ff', '#231044'],
    ink: ['#ff633d', '#e6c79a', '#211b18'],
    neon: ['#ff76e8', '#58f4ff', '#130d32'],
    cinema: ['#f2cc7e', '#b88743', '#211710'],
  }
  const sat = n => Math.min(1, Math.max(0, n))
  const out = n => 1 - Math.pow(1 - sat(n), 4)
  const spring = n => n <= 0 ? 0 : 1 - Math.exp(-9 * n) * Math.cos(12 * n)
  const font = '"PingFang SC", "Microsoft YaHei", sans-serif'
  function poly(points, color) {
    ctx.fillStyle = color; ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill()
  }
  function star(x, y, radius, time, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(time)
    const points = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, r = i % 2 ? radius * .23 : radius; return [Math.cos(a) * r, Math.sin(a) * r] })
    poly(points, color); ctx.restore()
  }
  function lettering(value, x, y, size, maxWidth, theme, progress, time, accent, outline = false) {
    ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, theme === 'ink' ? -.07 : -.13, 1, 0, 0)
    ctx.font = theme === 'ink' ? `${size * 1.08}px Brush` : `900 ${size}px ${font}`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    const fit = Math.min(1, maxWidth / Math.max(1, ctx.measureText(value).width)); ctx.scale(fit, 1)
    if (outline) {
      ctx.strokeStyle = accent; ctx.lineWidth = 1.4; ctx.strokeText(value, 0, 0); ctx.restore(); return
    }
    if (theme === 'pop') {
      const chars = [...value], advance = size * 1.03, left = -(chars.length - 1) * advance / 2
      chars.forEach((char, index) => {
        ctx.save(); ctx.translate(left + index * advance, Math.sin(index * 2.2) * size * .07)
        ctx.rotate((index % 2 ? 1 : -1) * .055 + (1 - progress) * .1)
        ctx.fillStyle = index % 2 ? accent : '#fff9ec'; ctx.strokeStyle = '#231044'; ctx.lineWidth = 7
        ctx.fillRect(-size * .51, -size * .55, size * 1.02, size * 1.12); ctx.strokeRect(-size * .51, -size * .55, size * 1.02, size * 1.12)
        ctx.fillStyle = index % 2 ? '#231044' : palettes.pop[1]; ctx.fillText(char, 0, 0); ctx.restore()
      }); ctx.restore(); return
    }
    if (theme === 'ink') {
      ctx.shadowColor = '#160d09'; ctx.shadowBlur = 5; ctx.fillStyle = '#fff4d9'
      ctx.fillText(value, 0, 0); ctx.restore(); return
    }
    const secondary = palettes[theme][1]
    // Solid extruded edge is visible even against bright footage.
    ctx.lineWidth = 5; ctx.strokeStyle = palettes[theme][2]; ctx.strokeText(value, 0, 0)
    for (let depth = 10; depth > 0; depth--) {
      ctx.fillStyle = depth > 4 ? palettes[theme][2] : secondary
      ctx.fillText(value, depth * .9, depth * 1.1)
    }
    const chrome = ctx.createLinearGradient(0, -size * .55, size * .12, size * .55)
    if (theme === 'kinetic') {
      for (const [stop, color] of [[0, '#ffffff'], [.35, '#efffff'], [.47, '#91b8d3'], [.5, '#eefeff'], [.57, '#b5f5ff'], [.83, accent], [1, '#6089ff']]) chrome.addColorStop(stop, color)
    } else if (theme === 'pop') { chrome.addColorStop(0, '#ffffff'); chrome.addColorStop(.48, '#ffffff'); chrome.addColorStop(1, accent) }
    else { chrome.addColorStop(0, '#fff9e7'); chrome.addColorStop(1, '#e8d1ad') }
    ctx.fillStyle = chrome; ctx.fillText(value, 0, 0)
    // A short chromatic echo resolves into a crisp, stationary headline.
    const echo = (1 - sat(progress)) * 25
    if (echo > .2) {
      ctx.globalAlpha *= .32; ctx.fillStyle = accent; ctx.fillText(value, -echo, 0)
      ctx.fillStyle = secondary; ctx.fillText(value, echo, 0)
    }
    ctx.restore()
  }
  window.paintMotionDesign = (config, time, h, portrait) => {
    if (['neon', 'cinema'].includes(config.style)) { window.paintAtmospheric(config, time, h, portrait); return }
    const theme = palettes[config.style] ? config.style : 'kinetic'
    const [primary, secondary, deep] = palettes[theme], accent = config.accent || primary
    const label = config.variant === 'label', outro = config.variant === 'outro'
    const enter = out(time / .38), exit = out((config.duration - time) / .24)
    const alpha = sat(time / .07) * exit
    const y = config.position === 'top' ? h * .25 : config.position === 'bottom' ? h * .77 : h * .5
    ctx.save(); ctx.globalAlpha = alpha
    if (label) {
      const size = portrait ? 106 : 87
      const centerY = y
      // A moving outline precedes the solid word: this is a punchy caption, not a lower-third UI.
      ctx.save(); ctx.globalAlpha *= .27
      lettering(config.title, 600 - 80 * enter, centerY - size * .62, size * 1.2, 1010, theme, 1, time, accent, true)
      ctx.restore()
      ctx.save(); ctx.translate((1 - enter) * -240, 0); ctx.rotate(-.018)
      ctx.font = `900 ${size}px ${font}`
      const w = Math.min(1020, Math.max(330, ctx.measureText(config.title).width + 110))
      ctx.save()
      if (theme === 'ink') { ctx.globalAlpha *= .9; ctx.fillStyle = '#6d241d'; ctx.fillRect(65, centerY - size * .66, w + 35, size * 1.32) }
      if (theme === 'kinetic') poly([[88, centerY - size * .65], [88 + w, centerY - size * .65], [65 + w, centerY + size * .65], [65, centerY + size * .65]], deep)
      ctx.restore()
      ctx.fillStyle = accent; ctx.fillRect(78, centerY - size * .65, 6, size * 1.3)
      lettering(config.title, 85 + w / 2, centerY, size, w - 65, theme, enter, time, accent)
      poly([[w + 110, centerY - 26], [w + 140, centerY - 26], [w + 124, centerY + 26], [w + 94, centerY + 26]], accent)
      ctx.restore(); ctx.restore(); return
    }
    const words = [...config.title]
    const suffix = ['研学', '之旅', '探索', '体验', '行动', '营地', '计划', '空间', '世界', '课堂', '未来'].find(word => config.title.endsWith(word))
    const split = suffix ? words.length - [...suffix].length : Math.ceil(words.length / 2)
    const authoredLines = Array.isArray(config.lines) && config.lines.length === 2 && config.lines.join('') === config.title
    const rows = authoredLines ? config.lines : words.length > 4 ? [words.slice(0, split).join(''), words.slice(split).join('')] : [config.title]
    const size = portrait ? 220 : rows.length === 2 ? 182 : 222
    const lineHeight = size * 1.04
    const halfBlock = rows.length * lineHeight / 2
    const headlineY = Math.max(halfBlock + 48, Math.min(h - halfBlock - (config.subtitle ? 92 : 48), y - (config.subtitle ? 18 : 0)))
    const veil = ctx.createRadialGradient(640, headlineY, 50, 640, headlineY, portrait ? 980 : 740)
    veil.addColorStop(0, outro ? 'rgba(6,10,25,.78)' : 'rgba(6,10,25,.65)'); veil.addColorStop(1, 'rgba(6,10,25,.10)')
    ctx.fillStyle = veil; ctx.fillRect(0, 0, 1280, h)
    if (theme === 'kinetic') {
      // A dimensional frame around the typography, with gaps that keep the scene visible.
      ctx.save(); ctx.translate(640, headlineY); ctx.rotate(-.25 + time * .12)
      ctx.strokeStyle = accent; ctx.lineWidth = 1.5; ctx.globalAlpha *= .48
      ctx.beginPath(); ctx.ellipse(0, 0, 510 + (1 - enter) * 200, portrait ? 330 : 245, 0, .2, Math.PI * 1.7); ctx.stroke()
      ctx.lineWidth = 6; ctx.strokeStyle = secondary
      ctx.beginPath(); ctx.ellipse(0, 0, 530, portrait ? 345 : 260, 0, .4 + time, 1.1 + time); ctx.stroke(); ctx.restore()
      const wedge = (1 - enter) * 140
      poly([[0, h * .2 + wedge], [175, h * .1 + wedge], [70, h * .45 + wedge], [0, h * .5 + wedge]], secondary)
      poly([[1280, h * .67 - wedge], [1140, h * .88 - wedge], [1280, h * .78 - wedge]], accent)
    } else if (theme === 'pop') {
      ctx.save(); ctx.translate(1090, headlineY - 180); ctx.rotate(-.2 + time * .08); ctx.globalAlpha *= .9
      star(0, 0, 170 * enter, 0, secondary); ctx.restore()
      ctx.save(); ctx.globalAlpha *= .5
      for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
        const radius = Math.max(1, 5 - Math.abs(col - 3.5) * .7)
        ctx.beginPath(); ctx.fillStyle = accent; ctx.arc(100 + col * 20, headlineY + 40 + row * 20, radius, 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
      poly([[0, h * .12], [270 * enter, h * .18], [210 * enter, h * .26], [0, h * .2]], accent)
      poly([[1280, h * .78], [1060, h * .85], [1100, h * .94], [1280, h * .87]], secondary)
    } else {
      // Deterministic irregular brush edges and ink flecks, rather than geometric tech ornaments.
      ctx.save(); ctx.globalAlpha *= .8
      for (let band = 0; band < 3; band++) {
        const yy = headlineY - 180 + band * 170
        const points = Array.from({ length: 24 }, (_, i) => [120 + i * 44 * enter, yy + Math.sin(i * 2.7 + band) * 15])
        for (let i = 23; i >= 0; i--) points.push([120 + i * 44 * enter, yy + 68 + Math.sin(i * 1.9) * 11])
        poly(points, band === 1 ? '#2b1b18' : '#6d241d')
      }
      for (let i = 0; i < 18; i++) {
        const x = i % 2 ? 110 + Math.sin(i * 4.2) * 85 : 1150 + Math.sin(i * 2.6) * 80
        ctx.fillStyle = accent; ctx.beginPath(); ctx.ellipse(x, headlineY + Math.sin(i * 1.7) * 280, 2 + i % 5, 3 + i % 7, i, 0, Math.PI * 2); ctx.fill()
      }
      ctx.restore()
    }
    ctx.save(); ctx.globalAlpha *= .6 * (1 - sat(time / .9))
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? accent : '#fff'; const yy = h * (.12 + i * .095)
      ctx.fillRect(-200 + ((time * 1600 + i * 271) % 1600), yy, 80 + i * 16, i % 3 === 0 ? 3 : 1)
    }
    ctx.restore()
    star(1055, headlineY - Math.min(240, lineHeight), portrait ? 55 : 40, time * .55, accent)
    rows.forEach((row, index) => {
      const yy = headlineY + (index - (rows.length - 1) / 2) * lineHeight
      const lag = index * .065, p = out((time - lag) / .36), bounce = spring(Math.max(0, time - lag) / .65)
      ctx.save(); ctx.globalAlpha *= .18
      lettering(row, 640 + (index ? 45 : -45), yy + (index ? 45 : -42), size * 1.2, 1100, theme, 1, time, accent, true); ctx.restore()
      ctx.save(); ctx.translate(640, yy); ctx.scale(.82 + .18 * bounce, .82 + .18 * bounce)
      ctx.translate((1 - p) * (index ? 230 : -230), (1 - p) * 25)
      lettering(row, 0, 0, size, 980, theme, p, time, accent); ctx.restore()
    })
    if (config.subtitle) {
      const yy = headlineY + rows.length * lineHeight / 2 + 42
      const subtitleSize = portrait ? 34 : 27
      ctx.save(); ctx.globalAlpha *= out((time - .22) / .3); ctx.font = `600 ${subtitleSize}px ${font}`
      const w = Math.min(1060, ctx.measureText(config.subtitle).width + 64)
      ctx.fillStyle = accent; ctx.translate(640, yy); ctx.transform(1, 0, -.12, 1, 0, 0)
      ctx.fillRect(-w / 2, -26, w, 52); ctx.fillStyle = deep; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(config.subtitle, 0, 0, w - 40); ctx.restore()
    }
    // One glint crosses the lettering during its settled hold.
    if (time > .55 && time < 1.1) {
      const glintX = 230 + ((time - .55) / .55) * 820
      ctx.save(); ctx.globalAlpha *= .7 * Math.sin((time - .55) / .55 * Math.PI)
      star(glintX, headlineY - lineHeight * .38, 18, 0, '#fff'); ctx.restore()
    }
    ctx.restore()
  }
  function sweep(effect, time, width, height) {
    const p = sat((time - effect.at + effect.duration / 2) / effect.duration)
    if (p <= 0 || p >= 1) return
    const [primary, secondary, deep] = palettes[effect.theme] || palettes.kinetic
    const accent = effect.accent || primary
    ctx.save(); ctx.scale(width / 1280, height / 720)
    if (effect.theme === 'neon' || effect.theme === 'cinema') {
      window.paintAtmosphericTransition(effect, p, accent, secondary, deep)
    } else if (effect.theme === 'ink') {
      const edge = -500 + p * 5000
      const points = [[edge - 3000, -10], [edge, -10]]
      for (let y = 0; y <= 740; y += 16) points.push([edge + Math.sin(y * .045) * 65 + Math.sin(y * .19) * 22, y])
      points.push([edge - 3000, 740]); poly(points, '#211b18')
      ctx.strokeStyle = accent; ctx.lineWidth = 12; ctx.beginPath()
      for (let y = 0; y <= 740; y += 16) { const x = edge + Math.sin(y * .045) * 65 + Math.sin(y * .19) * 22; y ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }; ctx.stroke()
    } else if (effect.theme === 'pop') {
      const envelope = Math.sin(p * Math.PI)
      for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
        ctx.save(); ctx.translate((col + .5) * 214, (row + .5) * 181)
        const scale = Math.min(1.08, envelope * 1.5); ctx.rotate((1 - scale) * (row % 2 ? -.5 : .5)); ctx.scale(scale, scale)
        ctx.fillStyle = (row + col) % 3 === 0 ? accent : (row + col) % 3 === 1 ? secondary : deep; ctx.fillRect(-108, -92, 216, 184); ctx.restore()
      }
    } else if (effect.kind === 'shutter') {
      for (let i = 0; i < 6; i++) {
        const shifted = sat(p + (i - 2.5) * .016)
        const x = -3400 + shifted * 6000
        ctx.fillStyle = i % 2 ? secondary : deep
        ctx.fillRect(x, i * 120, 3000, 121)
        ctx.fillStyle = accent; ctx.fillRect(x, i * 120, 20, 121)
        ctx.fillStyle = '#fff'; ctx.fillRect(x + 30, i * 120, 3, 121)
      }
    } else {
      const x = -2600 + p * 4400
      ctx.transform(1, 0, -.25, 1, 0, 0)
      const gradient = ctx.createLinearGradient(x, 0, x + 2100, 720)
      gradient.addColorStop(0, secondary); gradient.addColorStop(.43, deep); gradient.addColorStop(.85, secondary); gradient.addColorStop(1, accent)
      ctx.fillStyle = gradient; ctx.fillRect(x, -10, 2100, 750)
      ctx.fillStyle = accent; ctx.fillRect(x + 2080, -10, 45, 750)
      ctx.fillStyle = '#fff'; ctx.fillRect(x + 2140, -10, 5, 750)
      ctx.globalAlpha = .2; ctx.fillStyle = '#fff'; ctx.fillRect(x + 1500, -10, 10, 750)
    }
    ctx.restore()
  }
  let composed
  window.drawComposition = (config, time, width, height) => {
    composed ||= document.createElement('canvas'); composed.width = width; composed.height = height
    const target = composed.getContext('2d')
    for (const item of config.titles) {
      if (time < item.start || time >= item.end) continue
      window.drawTitle({ ...item, title: item.text, duration: item.end - item.start }, time - item.start, width, height, false)
      target.drawImage(canvas, 0, 0)
    }
    canvas.width = width; canvas.height = height; ctx.drawImage(composed, 0, 0)
    for (const effect of config.accents) sweep(effect, time, width, height)
    return canvas.toDataURL('image/png')
  }
})()
