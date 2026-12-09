// Files live in public/sounds/. If a file is missing, a short synthesized beep plays instead.
const FILES = {
  happy: { src: 'sounds/happy.mp3', ms: 5000, notes: [523, 659, 784, 1047] },
  ghee: { src: 'sounds/ghee.mp3', ms: 0, notes: [300, 200] },
  aaa: { src: 'sounds/aaa.mp3', ms: 0, notes: [900, 1100, 900, 1100, 900] }
}

function beep(notes) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = f
      o.connect(g); g.connect(ctx.destination)
      g.gain.value = 0.15
      o.start(ctx.currentTime + i * 0.18)
      o.stop(ctx.currentTime + i * 0.18 + 0.15)
    })
  } catch { /* no audio available */ }
}

export function play(kind) {
  const f = FILES[kind]
  const a = new Audio(f.src)
  a.play().then(() => { if (f.ms) setTimeout(() => a.pause(), f.ms) }).catch(() => beep(f.notes))
  a.onerror = () => beep(f.notes)
}
