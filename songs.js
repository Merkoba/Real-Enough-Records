R.Songs = {}
R.Songs.num_synths = 7
R.Songs.num_loops = 14
R.Songs.current_song = -1
R.Songs.num_songs = 10

R.Songs.get_random_int = (min, max, exclude = undefined) => {
  let num = Math.floor(R.Songs.rng() * (max - min + 1) + min)

  if (exclude !== undefined) {
    if (num === exclude) {
      if (num + 1 <= max) {
        num = num + 1
      }
      else if (num - 1 >= min) {
        num = num - 1
      }
    }
  }

  return num
}

R.Songs.notes = [
  `C2`, `E2`, `G2`, `A2`,
  `C3`, `D3`, `E3`, `G3`, `A3`, `B3`,
  `C4`, `D4`, `E4`, `G4`, `A4`, `B4`, `C5`,
]

R.Songs.speeds = [
  `1n`, `2n`, `3n`, `4n`, `5n`, `6n`, `7n`, `8n`, `9n`,
]

R.Songs.delays = [
  100, 200, 300, 400, 600, 700, 800, 900,
]

R.Songs.releases = [
  0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9,
]

R.Songs.get_random_note = () => {
  return R.Songs.notes[R.Songs.get_random_int(0, R.Songs.notes.length - 1)]
}

R.Songs.get_random_speed = () => {
  return R.Songs.speeds[R.Songs.get_random_int(0, R.Songs.speeds.length - 1)]
}

R.Songs.get_random_delay = () => {
  return R.Songs.delays[R.Songs.get_random_int(0, R.Songs.delays.length - 1)]
}

R.Songs.get_random_release = () => {
  return R.Songs.releases[R.Songs.get_random_int(0, R.Songs.releases.length - 1)]
}

R.Songs.get_song_name = (n) => {
  let s = ``

  for (let i = 0; i < n; i++) {
    let word = R.words[R.Songs.get_random_int(0, R.words.length - 1)]
    s += (word[0].toUpperCase() + word.slice(1)) + ` `
  }

  return s.trim()
}

R.Songs.create_songs = () => {
  let container = R.$(`#songs`)
  container.innerHTML = ``
  R.Songs.rng = new Math.seedrandom(R.hash)

  for (let i = 0; i < R.Songs.num_songs; i++) {
    let item = document.createElement(`li`)
    item.classList.add(`song`)
    item.style.animationDelay = `${400 + i * 60}ms`

    let play_button = document.createElement(`button`)
    play_button.type = `button`
    play_button.id = `play_button_${i}`
    play_button.classList.add(`song_play_button`)

    let num = document.createElement(`span`)
    num.classList.add(`song_num`)
    num.textContent = String(i + 1).padStart(2, `0`)

    let toggle = document.createElement(`span`)
    toggle.classList.add(`song_toggle`)
    let icon = document.createElement(`span`)
    icon.classList.add(`icon`, `icon_play`)
    toggle.append(icon)

    let title = document.createElement(`span`)
    title.classList.add(`song_title`)
    title.textContent = R.Songs.get_song_name(R.Songs.get_random_int(1, 3))

    let eq = document.createElement(`span`)
    eq.classList.add(`eq`)

    for (let j = 0; j < 4; j++) {
      eq.append(document.createElement(`i`))
    }

    play_button.append(num, toggle, title, eq)
    play_button.setAttribute(`aria-label`, `Play ${title.textContent}`)

    play_button.addEventListener(`click`, () => {
      // Picking a song manually cancels "Play all"
      R.stop_play_all()

      if (R.Songs.current_song === i) {
        R.Songs.stop()
      }
      else {
        R.Songs.play(i)
      }
    })

    item.append(play_button)
    container.append(item)
  }
}

R.Songs.create_instruments = () => {
  R.Songs.synth_1 = new Tone.DuoSynth({
    vibratoAmount: 0.5,
    vibratoRate: 5,
    portamento: 0.1,
    harmonicity: 1.005,
    volume: 5,
    voice0: {
      volume: -2,
      oscillator: {
        type: `sawtooth`
      },
      filter: {
        Q: 1,
        type: `lowpass`,
        rolloff: -24
      },
      envelope: {
        attack: 0.01,
        decay: 0.25,
        sustain: 0.4,
        release: 1.2
      },
      filterEnvelope: {
        attack: 0.001,
        decay: 0.05,
        sustain: 0.3,
        release: 2,
        baseFrequency: 100,
        octaves: 4
      }
    },
    voice1: {
      volume: -10,
      oscillator: {
        type: `sawtooth`
      },
      filter: {
        Q: 2,
        type: `bandpass`,
        rolloff: -12
      },
      envelope: {
        attack: 0.25,
        decay: 4,
        sustain: 0.1,
        release: 0.8
      },
      filterEnvelope: {
        attack: 0.05,
        decay: 0.05,
        sustain: 0.7,
        release: 2,
        baseFrequency: 5000,
        octaves: -1.5
      }
    }
  }).toMaster()

  R.Songs.synth_2 = new Tone.PolySynth(3, Tone.Synth, {
    oscillator: {
      type: `fatsawtooth`,
      count: 3,
      spread: 30
    },
    envelope: {
      attack: 0.01,
      decay: 0.1,
      sustain: 0.5,
      release: 0.4,
      attackCurve: `exponential`
    },
  }).toMaster()

  R.Songs.synth_3 = new Tone.PolySynth(2, Tone.Synth, {
    oscillator: {
      type: `fatsawtooth`,
      count: 2,
      spread: 20
    },
    envelope: {
      attack: 0.05,
      decay: 0.3,
      sustain: 0.3,
      release: 0.8,
      attackCurve: `linear`
    },
  }).toMaster()

  R.Songs.synth_4 = new Tone.FMSynth({
    harmonicity: 1,
    modulationIndex: 3.5,
    carrier: {
      oscillator: {
        type: `custom`,
        partials: [0, 1, 0, 2]
      },
      envelope: {
        attack: 0.08,
        decay: 0.3,
        sustain: 0,
      },
    },
    modulator: {
      oscillator: {
        type: `square`
      },
      envelope: {
        attack: 0.1,
        decay: 0.2,
        sustain: 0.3,
        release: 0.01
      },
    }
  }).toMaster()

  R.Songs.synth_5 = new Tone.FMSynth({
    harmonicity: 1,
    modulationIndex: 0.1,
    carrier: {
      oscillator: {
        type: `custom`,
        partials: [0, 1, 0, 2]
      },
      envelope: {
        attack: 0.6,
        decay: 0.3,
        sustain: 0,
      },
    },
    modulator: {
      oscillator: {
        type: `square`
      },
      envelope: {
        attack: 0.1,
        decay: 10,
        sustain: 4,
        release: 1
      },
    }
  }).toMaster()

  R.Songs.synth_6 = new Tone.FMSynth({
    harmonicity: 1,
    modulationIndex: 10,
    carrier: {
      oscillator: {
        type: `custom`,
        partials: [0, 1, 0, 2]
      },
      envelope: {
        attack: 0.6,
        decay: 0.3,
        sustain: 0,
      },
    },
    modulator: {
      oscillator: {
        type: `square`
      },
      envelope: {
        attack: 0.1,
        decay: 10,
        sustain: 4,
        release: 1
      },
    }
  }).toMaster()

  R.Songs.synth_7 = new Tone.FMSynth({
    harmonicity: 3,
    modulationIndex: 33,
    carrier: {
      oscillator: {
        type: `custom`,
        partials: [0, 4, 0, 2]
      },
      envelope: {
        attack: 0.6,
        decay: 0.3,
        sustain: 0,
      },
    },
    modulator: {
      oscillator: {
        type: `square`
      },
      envelope: {
        attack: 0.1,
        decay: 10,
        sustain: 4,
        release: 1
      },
    }
  }).toMaster()

  for (let i = 1; i <= R.Songs.num_loops; i++) {
    let player = new Tone.Player({
      url: `./audio/loop_${i}.mp3`,
      loop: true,
      onload: () => {
        R.Songs.on_loop_loaded(player)
      },
    }).toMaster()

    R.Songs[`loop_${i}`] = player
  }

  try {
    R.Songs.analyser = new Tone.Analyser(`fft`, 64)
    Tone.Master.connect(R.Songs.analyser)
  }
  catch (err) {
    R.Songs.analyser = null
  }
}

R.Songs.resume_audio = () => {
  try {
    if (Tone.context.state !== `running`) {
      Tone.context.resume()
    }
  }
  catch (err) {
    // Ignore, nothing else we can do
  }
}

// Only start a freshly loaded loop if it still belongs to the song that's playing
R.Songs.on_loop_loaded = (player) => {
  if (player.pending_song === undefined) {
    return
  }

  let song = player.pending_song
  player.pending_song = undefined

  let current = (player === R.Songs.loop1) || (player === R.Songs.loop2)

  if (current && (R.Songs.current_song === song) && (player.state !== `started`)) {
    player.start()
  }
}

R.Songs.play = (num) => {
  if (R.Songs.current_song >= 0) {
    R.Songs.stop()
  }

  R.Songs.resume_audio()
  R.Songs.set_button(num, true)
  R.Songs.set_deck(true)

  R.Songs.rng = new Math.seedrandom(`${R.hash}-${num}`)
  R.Songs.current_song = num

  let s1 = R.Songs.get_random_int(1, R.Songs.num_synths)
  let s2 = R.Songs.get_random_int(1, R.Songs.num_synths, s1)

  let syn1 = R.Songs[`synth_${s1}`]
  let syn2 = R.Songs[`synth_${s2}`]

  R.Songs.synth_1_interval = setInterval(() => {
    syn1.triggerAttackRelease(R.Songs.get_random_note(), R.Songs.get_random_release())
  }, R.Songs.get_random_delay())

  R.Songs.synth_2_interval = setInterval(() => {
    syn2.triggerAttackRelease(R.Songs.get_random_note(), R.Songs.get_random_release())
  }, R.Songs.get_random_delay())

  let ls1 = R.Songs.get_random_int(1, R.Songs.num_loops)
  let ls2 = R.Songs.get_random_int(1, R.Songs.num_loops, ls1)

  R.Songs.loop1 = R.Songs[`loop_${ls1}`]
  R.Songs.loop2 = R.Songs[`loop_${ls2}`]

  let start_loop = (loop) => {
    if (!loop) {
      return
    }

    if (loop.loaded) {
      loop.start()
    }
    else {
      loop.pending_song = num
    }
  }

  start_loop(R.Songs.loop1)
  start_loop(R.Songs.loop2)
}

R.Songs.stop = () => {
  clearInterval(R.Songs.synth_1_interval)
  clearInterval(R.Songs.synth_2_interval)

  for (let loop of [R.Songs.loop1, R.Songs.loop2]) {
    if (!loop) {
      continue
    }

    loop.pending_song = undefined

    if (loop.state === `started`) {
      loop.stop()
    }
  }

  R.Songs.loop1 = null
  R.Songs.loop2 = null
  R.Songs.current_song = -1

  for (let i = 0; i < R.Songs.num_songs; i++) {
    R.Songs.set_button(i, false)
  }

  R.Songs.set_deck(false)
}

R.Songs.set_button = (num, playing) => {
  let button = R.$(`#play_button_${num}`)

  if (!button) {
    return
  }

  button.classList.toggle(`song_play_button_playing`, playing)
  R.$(`.icon`, button).className = `icon ${playing ? `icon_stop` : `icon_play`}`

  let title = R.$(`.song_title`, button).textContent
  button.setAttribute(`aria-label`, `${playing ? `Stop` : `Play`} ${title}`)
}

// Vinyl spin, tonearm and visualizer
R.Songs.set_deck = (playing) => {
  R.$(`#vinyl`).classList.toggle(`playing`, playing)
  R.$(`#tonearm`).classList.toggle(`on`, playing)
  R.$(`#visualizer`).classList.toggle(`live`, playing)

  if (playing && !R.Songs.drawing) {
    R.Songs.drawing = true
    requestAnimationFrame(R.Songs.draw)
  }
}

R.Songs.draw = () => {
  let canvas = R.$(`#visualizer`)
  let ctx = canvas.getContext(`2d`)
  let dpr = window.devicePixelRatio || 1
  let w = Math.round(canvas.clientWidth * dpr)
  let h = Math.round(canvas.clientHeight * dpr)

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }

  ctx.clearRect(0, 0, w, h)

  let values = null

  if (R.Songs.analyser && (R.Songs.current_song >= 0)) {
    try {
      values = R.Songs.analyser.getValue()
    }
    catch (err) {
      values = null
    }
  }

  let bars = 40
  let gap = 3 * dpr
  let bw = (w - gap * (bars - 1)) / bars
  let grad = ctx.createLinearGradient(0, 0, w, 0)
  grad.addColorStop(0, `#ff5c9a`)
  grad.addColorStop(0.5, `#ffb547`)
  grad.addColorStop(1, `#3ee6c4`)
  ctx.fillStyle = grad

  R.Songs.levels = R.Songs.levels || new Array(bars).fill(0)
  let active = false

  for (let i = 0; i < bars; i++) {
    let target = 0

    if (values) {
      let db = values[Math.floor(i / bars * values.length * 0.85)]
      target = isFinite(db) ? Math.max(0, Math.min(1, (db + 100) / 80)) : 0
    }

    // Smooth falloff
    let level = R.Songs.levels[i]
    level = target > level ? target : level * 0.9
    R.Songs.levels[i] = level

    if (level > 0.01) {
      active = true
    }

    let bh = Math.max(2 * dpr, level * h)
    let x = i * (bw + gap)
    let r = Math.min(bw / 2, 3 * dpr)
    ctx.beginPath()

    if (ctx.roundRect) {
      ctx.roundRect(x, h - bh, bw, bh, r)
    }
    else {
      ctx.rect(x, h - bh, bw, bh)
    }

    ctx.fill()
  }

  if ((R.Songs.current_song >= 0) || active) {
    requestAnimationFrame(R.Songs.draw)
  }
  else {
    R.Songs.drawing = false
  }
}

R.Songs.start = () => {
  R.Songs.create_instruments()
  R.Songs.create_songs()
}
