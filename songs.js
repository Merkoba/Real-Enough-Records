// Song list UI + playback engine (Tone.js 15).
// The notes themselves come from music.js

R.Songs = {}
R.Songs.current_song = -1
R.Songs.num_songs = 10
R.Songs.play_id = 0
R.Songs.compiled = {}
R.Songs.rig = null

// ---------- Titles (kept identical so old share links match) ----------

R.Songs.get_random_int = (min, max) => {
  return Math.floor(R.Songs.rng() * (max - min + 1) + min)
}

R.Songs.get_song_name = (n) => {
  let s = ``

  for (let i = 0; i < n; i++) {
    let word = R.words[R.Songs.get_random_int(0, R.words.length - 1)]
    s += (word[0].toUpperCase() + word.slice(1)) + ` `
  }

  return s.trim()
}

R.Songs.get_song = (num) => {
  if (!R.Songs.compiled[num]) {
    R.Songs.compiled[num] = R.Music.compose(R.hash, num, R.stimulant)
  }

  return R.Songs.compiled[num]
}

R.Songs.format_time = (secs) => {
  let s = Math.round(secs)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, `0`)}`
}

R.Songs.create_songs = () => {
  let container = R.$(`#songs`)
  container.innerHTML = ``
  R.Songs.rng = new Math.seedrandom(R.hash)
  R.Songs.titles = []

  for (let i = 0; i < R.Songs.num_songs; i++) {
    let song = R.Songs.get_song(i)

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

    let text = document.createElement(`span`)
    text.classList.add(`song_text`)

    let title = document.createElement(`span`)
    title.classList.add(`song_title`)
    title.textContent = R.Songs.get_song_name(R.Songs.get_random_int(1, 3))
    R.Songs.titles[i] = title.textContent

    let meta = document.createElement(`span`)
    meta.classList.add(`song_meta`)
    meta.textContent = `${song.name} · ${song.bpm} bpm · ${R.Songs.format_time(song.duration)}`

    text.append(title, meta)

    let eq = document.createElement(`span`)
    eq.classList.add(`eq`)

    for (let j = 0; j < 4; j++) {
      eq.append(document.createElement(`i`))
    }

    let progress = document.createElement(`span`)
    progress.classList.add(`song_progress`)

    play_button.append(num, toggle, text, eq, progress)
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

    // Separate from the row button (buttons can't nest)
    let download = document.createElement(`button`)
    download.type = `button`
    download.id = `song_download_${i}`
    download.classList.add(`song_download`)
    download.title = `Download as WAV`
    download.setAttribute(`aria-label`, `Download ${title.textContent}`)
    download.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8m0 0L4.5 6.5M8 10l3.5-3.5M3 13h10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`

    download.addEventListener(`click`, () => {
      R.Export.download_song(i)
    })

    item.append(play_button, download)
    container.append(item)
  }
}

// ---------- Audio graph ----------

// Master chain (song buses -> reverb/delay sends -> compressor -> limiter -> out).
// Built in whatever Tone context is current, so it also works for offline renders.
// reverb_node lets an offline render pass a ready-made convolver (Tone.Reverb builds
// its impulse asynchronously, which can't happen inside a synchronous offline setup)
R.Songs.build_master = (reverb_node = null) => {
  let m = {}
  m.nodes = []
  let keep = (n) => {
    m.nodes.push(n)
    return n
  }

  m.master_in = keep(new Tone.Gain(0.8))
  m.compressor = keep(new Tone.Compressor({ threshold: -18, ratio: 3, attack: 0.01, release: 0.2 }))
  m.limiter = keep(new Tone.Limiter(-1))
  m.master_in.chain(m.compressor, m.limiter, Tone.getDestination())

  m.reverb = keep(reverb_node || new Tone.Reverb({ decay: 3.2, preDelay: 0.02, wet: 1 }))
  m.reverb.connect(m.master_in)

  m.delay = keep(new Tone.FeedbackDelay({ delayTime: 0.3, feedback: 0.35, wet: 1 }))
  m.delay_tone = keep(new Tone.Filter({ type: `lowpass`, frequency: 2800 }))
  m.delay.chain(m.delay_tone, m.master_in)
  return m
}

R.Songs.init_audio = () => {
  if (R.Songs.master) {
    return
  }

  R.Songs.master = R.Songs.build_master()

  // Larger FFT so every bar averages a real band instead of one noisy bin
  R.Songs.analyser = new Tone.Analyser({ type: `fft`, size: 2048, smoothing: 0.85 })
  R.Songs.master.limiter.connect(R.Songs.analyser)
}

R.Songs.default_mix = {
  drums: -7, bass: -11, chords: -16, lead: -11, arp: -18,
}

// Loudness trims per sound (dB), measured by rendering each part solo
R.Songs.sound_gain = {
  bell: 9, supersaw: 4, saw: 2, acid: 2, soft: 2,
  skank: 11, ep: 7, stab: 6, piano: 4, warm: 2, organ: 2, pluck: 3, melodica: -3,
}

// Each builder returns [instrument, ...effects]
R.Songs.sounds = {
  // Leads
  square: () => [new Tone.MonoSynth({
    oscillator: { type: `square` },
    envelope: { attack: 0.005, decay: 0.15, sustain: 0.5, release: 0.2 },
    filter: { Q: 1, type: `lowpass`, rolloff: -24 },
    filterEnvelope: { attack: 0.005, decay: 0.2, sustain: 0.6, release: 0.3, baseFrequency: 700, octaves: 3.5 },
  })],
  saw: () => [new Tone.MonoSynth({
    portamento: 0.03,
    oscillator: { type: `sawtooth` },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.35 },
    filter: { Q: 2, type: `lowpass`, rolloff: -24 },
    filterEnvelope: { attack: 0.01, decay: 0.25, sustain: 0.5, release: 0.4, baseFrequency: 500, octaves: 4 },
  })],
  supersaw: () => [new Tone.Synth({
    oscillator: { type: `fatsawtooth`, count: 3, spread: 30 },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.7, release: 0.4 },
  }), new Tone.Filter({ type: `lowpass`, frequency: 5000 })],
  soft: () => [new Tone.Synth({
    oscillator: { type: `triangle` },
    envelope: { attack: 0.02, decay: 0.3, sustain: 0.5, release: 0.9 },
  })],
  flute: () => [new Tone.Synth({
    oscillator: { type: `sine` },
    envelope: { attack: 0.07, decay: 0.2, sustain: 0.8, release: 0.4 },
  }), new Tone.Vibrato({ frequency: 5, depth: 0.12 })],
  acid: () => [new Tone.MonoSynth({
    oscillator: { type: `sawtooth` },
    envelope: { attack: 0.003, decay: 0.2, sustain: 0.6, release: 0.1 },
    filter: { Q: 7, type: `lowpass`, rolloff: -24 },
    filterEnvelope: { attack: 0.003, decay: 0.18, sustain: 0.1, release: 0.1, baseFrequency: 220, octaves: 4.2 },
  })],
  bell: () => [new Tone.FMSynth({
    harmonicity: 3.01,
    modulationIndex: 10,
    envelope: { attack: 0.001, decay: 1.2, sustain: 0, release: 1.2 },
    modulationEnvelope: { attack: 0.001, decay: 0.4, sustain: 0, release: 0.5 },
  })],
  guitar: () => [new Tone.MonoSynth({
    portamento: 0.02,
    oscillator: { type: `sawtooth` },
    envelope: { attack: 0.004, decay: 0.5, sustain: 0.35, release: 0.3 },
    filter: { Q: 1.5, type: `lowpass`, rolloff: -24 },
    filterEnvelope: { attack: 0.004, decay: 0.3, sustain: 0.4, release: 0.3, baseFrequency: 900, octaves: 2.5 },
  }), new Tone.Distortion({ distortion: 0.35, wet: 0.6 })],
  fiddle: () => [new Tone.MonoSynth({
    portamento: 0.04,
    oscillator: { type: `sawtooth` },
    envelope: { attack: 0.04, decay: 0.2, sustain: 0.8, release: 0.25 },
    filter: { Q: 1, type: `lowpass`, rolloff: -12 },
    filterEnvelope: { attack: 0.05, decay: 0.2, sustain: 0.8, release: 0.3, baseFrequency: 1200, octaves: 2 },
  }), new Tone.Vibrato({ frequency: 6, depth: 0.1 })],
  melodica: () => [new Tone.MonoSynth({
    oscillator: { type: `square` },
    envelope: { attack: 0.03, decay: 0.1, sustain: 0.85, release: 0.2 },
    filter: { Q: 0.5, type: `lowpass`, rolloff: -12 },
    filterEnvelope: { attack: 0.03, decay: 0.1, sustain: 1, release: 0.2, baseFrequency: 1400, octaves: 1 },
  }), new Tone.Vibrato({ frequency: 4.5, depth: 0.06 })],

  // Bass
  pick: () => [new Tone.MonoSynth({
    oscillator: { type: `sawtooth` },
    envelope: { attack: 0.004, decay: 0.2, sustain: 0.6, release: 0.1 },
    filter: { Q: 1, type: `lowpass`, rolloff: -24 },
    filterEnvelope: { attack: 0.004, decay: 0.15, sustain: 0.3, release: 0.1, baseFrequency: 160, octaves: 2.6 },
  })],
  sub: () => [new Tone.MonoSynth({
    oscillator: { type: `triangle` },
    envelope: { attack: 0.01, decay: 0.3, sustain: 0.85, release: 0.25 },
    filter: { Q: 0.5, type: `lowpass`, rolloff: -24 },
    filterEnvelope: { attack: 0.01, decay: 0.2, sustain: 1, release: 0.2, baseFrequency: 300, octaves: 0.5 },
  })],
  synth: () => [new Tone.MonoSynth({
    oscillator: { type: `square` },
    envelope: { attack: 0.004, decay: 0.2, sustain: 0.5, release: 0.08 },
    filter: { Q: 2, type: `lowpass`, rolloff: -24 },
    filterEnvelope: { attack: 0.004, decay: 0.18, sustain: 0.25, release: 0.1, baseFrequency: 130, octaves: 3 },
  })],
  upright: () => [new Tone.MonoSynth({
    oscillator: { type: `triangle` },
    envelope: { attack: 0.005, decay: 0.6, sustain: 0.15, release: 0.25 },
    filter: { Q: 1, type: `lowpass`, rolloff: -12 },
    filterEnvelope: { attack: 0.005, decay: 0.25, sustain: 0.4, release: 0.2, baseFrequency: 260, octaves: 1.8 },
  })],

  // Chords
  pad: () => [R.Songs.poly(Tone.Synth, {
    oscillator: { type: `fatsawtooth`, count: 3, spread: 35 },
    envelope: { attack: 0.35, decay: 0.5, sustain: 0.7, release: 1.6 },
  }), new Tone.Filter({ type: `lowpass`, frequency: 1600 })],
  warm: () => [R.Songs.poly(Tone.Synth, {
    oscillator: { type: `fattriangle`, count: 3, spread: 25 },
    envelope: { attack: 0.6, decay: 0.5, sustain: 0.8, release: 2.2 },
  }), new Tone.Chorus({ frequency: 0.8, delayTime: 4, depth: 0.6, wet: 0.5 }).start()],
  power: () => [R.Songs.poly(Tone.Synth, {
    oscillator: { type: `fatsquare`, count: 2, spread: 15 },
    envelope: { attack: 0.004, decay: 0.1, sustain: 0.6, release: 0.08 },
  }), new Tone.Distortion({ distortion: 0.6 }), new Tone.Filter({ type: `lowpass`, frequency: 2600 })],
  ep: () => [R.Songs.poly(Tone.FMSynth, {
    harmonicity: 1,
    modulationIndex: 2.5,
    oscillator: { type: `sine` },
    modulation: { type: `sine` },
    envelope: { attack: 0.004, decay: 1.6, sustain: 0.25, release: 1 },
    modulationEnvelope: { attack: 0.004, decay: 0.5, sustain: 0.1, release: 0.5 },
  }), new Tone.Tremolo({ frequency: 4, depth: 0.25, spread: 120 }).start()],
  piano: () => [R.Songs.poly(Tone.Synth, {
    oscillator: { type: `custom`, partials: [1, 0.45, 0.25, 0.12, 0.06] },
    envelope: { attack: 0.003, decay: 1.1, sustain: 0.12, release: 0.7 },
  })],
  organ: () => [R.Songs.poly(Tone.Synth, {
    oscillator: { type: `custom`, partials: [1, 0.7, 0.45, 0, 0.3, 0, 0, 0.2] },
    envelope: { attack: 0.01, decay: 0.1, sustain: 0.9, release: 0.12 },
  }), new Tone.Tremolo({ frequency: 6, depth: 0.2, spread: 90 }).start()],
  stab: () => [R.Songs.poly(Tone.Synth, {
    oscillator: { type: `sawtooth` },
    envelope: { attack: 0.002, decay: 0.18, sustain: 0, release: 0.1 },
  }), new Tone.Filter({ type: `lowpass`, frequency: 2200, Q: 2 })],
  skank: () => [R.Songs.poly(Tone.Synth, {
    oscillator: { type: `square` },
    envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.05 },
  }), new Tone.Filter({ type: `bandpass`, frequency: 1400, Q: 0.8 })],

  // Arps
  pluck: () => [new Tone.Synth({
    oscillator: { type: `square` },
    envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.1 },
  }), new Tone.Filter({ type: `lowpass`, frequency: 3000 })],
  harp: () => [new Tone.Synth({
    oscillator: { type: `triangle` },
    envelope: { attack: 0.002, decay: 0.8, sustain: 0, release: 0.8 },
  })],
}

R.Songs.poly = (voice, options) => {
  let p = new Tone.PolySynth(voice, options)
  p.maxPolyphony = 24
  return p
}

R.Songs.kits = {
  rock: { kick: 50, kick_decay: 0.35, snare: 0.18, hat: 0.04, filter: 0 },
  electro: { kick: 45, kick_decay: 0.45, snare: 0.14, hat: 0.03, filter: 0 },
  dub: { kick: 42, kick_decay: 0.5, snare: 0.2, hat: 0.05, filter: 6000 },
  lofi: { kick: 48, kick_decay: 0.3, snare: 0.15, hat: 0.03, filter: 4500 },
  soft: { kick: 52, kick_decay: 0.25, snare: 0.12, hat: 0.03, filter: 7000 },
}

R.Songs.build_drums = (kit, out, keep) => {
  let k = R.Songs.kits[kit] || R.Songs.kits.rock
  let drums = {}

  let to_out = (node) => {
    keep(node)
    node.connect(out)
    return node
  }

  let noise = (type, decay, filter, vol) => {
    let n = keep(new Tone.NoiseSynth({
      noise: { type },
      envelope: { attack: 0.001, decay, sustain: 0, release: 0.05 },
      volume: vol,
    }))

    n.connect(to_out(new Tone.Filter(filter)))
    return n
  }

  drums.kick = keep(new Tone.MembraneSynth({
    pitchDecay: 0.04,
    octaves: 6,
    envelope: { attack: 0.001, decay: k.kick_decay, sustain: 0, release: 0.1 },
    volume: 2,
  }))

  drums.kick.connect(out)
  drums.kick.base_note = k.kick

  drums.snare = noise(`white`, k.snare, { type: `highpass`, frequency: 900 }, -6)

  drums.snare_body = keep(new Tone.MembraneSynth({
    pitchDecay: 0.01, octaves: 2,
    envelope: { attack: 0.001, decay: 0.09, sustain: 0, release: 0.05 },
    volume: -10,
  }))

  drums.snare_body.connect(out)
  drums.clap = noise(`pink`, 0.13, { type: `bandpass`, frequency: 1500, Q: 0.9 }, -2)
  drums.hat = noise(`white`, k.hat, { type: `highpass`, frequency: 8000 }, -12)
  drums.ohat = noise(`white`, 0.22, { type: `highpass`, frequency: 7500 }, -15)
  drums.crash = noise(`white`, 1.4, { type: `highpass`, frequency: 5000 }, -16)

  drums.rim = keep(new Tone.Synth({
    oscillator: { type: `triangle` },
    envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 },
    volume: -6,
  }))

  drums.rim.connect(out)
  return drums
}

R.Songs.build_rig = (song, master = R.Songs.master) => {
  let g = song.g
  let nodes = []
  let keep = (n) => {
    nodes.push(n)
    return n
  }

  let fx = g.fx
  let mix = Object.assign({}, R.Songs.default_mix, g.mix || {})

  // Song bus (fades in/out as a unit so stopping never clicks)
  let bus = keep(new Tone.Gain(0))
  let filter = keep(new Tone.Filter({ type: `lowpass`, frequency: g.cutoff || 18000, rolloff: -12 }))
  bus.chain(filter, master.master_in)

  let rev_bus = keep(new Tone.Gain(0))
  rev_bus.connect(master.reverb)
  let dly_bus = keep(new Tone.Gain(0))
  dly_bus.connect(master.delay)

  let channel = (name, pan, rev, dly, sound) => {
    let ch = keep(new Tone.Channel({ volume: mix[name] + (R.Songs.sound_gain[sound] || 0), pan }))
    ch.connect(bus)

    if (fx.reverb * rev > 0) {
      let s = keep(new Tone.Gain(fx.reverb * rev))
      ch.connect(s)
      s.connect(rev_bus)
    }

    if (fx.delay * dly > 0) {
      let s = keep(new Tone.Gain(fx.delay * dly))
      ch.connect(s)
      s.connect(dly_bus)
    }

    return ch
  }

  let make = (sound, ch, extra = []) => {
    let parts = R.Songs.sounds[sound]().concat(extra)
    parts.forEach(keep)
    parts[0].chain(...parts.slice(1), ch)
    return parts[0]
  }

  let inst = {}
  inst.lead = make(g.lead_sound, channel(`lead`, 0, 1, 1.2, g.lead_sound))
  inst.bass = make(g.bass_sound, channel(`bass`, 0, 0.15, song.genre === `dub` ? 0.2 : 0, g.bass_sound))

  let chord_extra = g.wobble ? [new Tone.Vibrato({ frequency: 0.6, depth: 0.08 })] : []
  inst.chords = make(g.chord_sound, channel(`chords`, -0.2, 1, g.chord_sound === `skank` ? 1.6 : 0.5, g.chord_sound), chord_extra)

  if (g.arp) {
    inst.arp = make(g.arp.sound, channel(`arp`, 0.3, 1, 1, g.arp.sound))
  }

  let drum_ch = channel(`drums`, 0, 0.5, g.kit === `dub` ? 0.6 : 0.1)
  let drum_in = drum_ch
  let kit = R.Songs.kits[g.kit]

  if (kit && kit.filter) {
    drum_in = keep(new Tone.Filter({ type: `lowpass`, frequency: kit.filter }))
    drum_in.connect(drum_ch)
  }

  Object.assign(inst, R.Songs.build_drums(g.kit, drum_in, keep))

  // Vinyl crackle for lo-fi
  if (g.crackle) {
    let crackle = keep(new Tone.Noise({ type: `pink`, volume: -36 }))
    let hp = keep(new Tone.Filter({ type: `highpass`, frequency: 2000 }))
    crackle.chain(hp, bus)
    crackle.start()
  }

  let now = Tone.now()
  bus.gain.setValueAtTime(0, now)
  bus.gain.linearRampToValueAtTime(Tone.dbToGain(g.gain || 0), now + 0.05)
  rev_bus.gain.setValueAtTime(1, now)
  dly_bus.gain.setValueAtTime(1, now)

  return { inst, nodes, bus, rev_bus, dly_bus, filter, song }
}

R.Songs.trigger = (rig, ev, time) => {
  let inst = rig.inst

  try {
    switch (ev.i) {
      case `kick`:
        inst.kick.triggerAttackRelease(inst.kick.base_note, 0.3, time, ev.v)
        break
      case `snare`:
        inst.snare.triggerAttackRelease(ev.d, time, ev.v)
        inst.snare_body.triggerAttackRelease(185, 0.08, time, ev.v)
        break
      case `clap`:
      case `hat`:
      case `ohat`:
      case `crash`:
        inst[ev.i].triggerAttackRelease(ev.i === `crash` ? 1.4 : ev.d, time, ev.v)
        break
      case `rim`:
        inst.rim.triggerAttackRelease(1600, 0.03, time, ev.v)
        break
      case `sweep`:
        rig.filter.frequency.cancelScheduledValues(time)
        rig.filter.frequency.setValueAtTime(ev.from, time)
        rig.filter.frequency.exponentialRampToValueAtTime(ev.to, time + ev.d)
        break
      default:
        if (inst[ev.i]) {
          inst[ev.i].triggerAttackRelease(ev.n, ev.d, time, ev.v)
        }
    }
  }
  catch (err) {
    // A dropped note is better than a crashed song
  }
}

R.Songs.dispose_rig = (rig) => {
  let now = Tone.now()

  for (let g of [rig.bus.gain, rig.rev_bus.gain, rig.dly_bus.gain]) {
    g.cancelScheduledValues(now)
    g.setValueAtTime(g.value, now)
    g.linearRampToValueAtTime(0, now + 0.15)
  }

  setTimeout(() => {
    for (let n of rig.nodes) {
      try {
        n.dispose()
      }
      catch (err) {
        // Already gone
      }
    }
  }, 600)
}

// ---------- Transport ----------

R.Songs.play = (num) => {
  // Must happen inside the click so browsers allow audio
  Tone.start()
  R.Songs.init_audio()

  if (R.Songs.current_song >= 0) {
    R.Songs.stop()
  }

  let song = R.Songs.get_song(num)
  let id = ++R.Songs.play_id
  let rig = R.Songs.build_rig(song)
  let transport = Tone.getTransport()

  transport.stop()
  transport.cancel(0)
  transport.position = 0
  transport.bpm.value = song.bpm

  R.Songs.master.delay.delayTime.rampTo(song.beat * 0.75, 0.05)
  R.Songs.master.delay.feedback.rampTo(song.g.fx.feedback, 0.05)

  for (let ev of song.events) {
    transport.schedule((time) => R.Songs.trigger(rig, ev, time), ev.time)
  }

  transport.schedule((time) => {
    let ms = Math.max(0, (time - Tone.now()) * 1000)

    setTimeout(() => {
      if (R.Songs.play_id === id) {
        R.Songs.finished(num)
      }
    }, ms)
  }, song.duration)

  R.Songs.rig = rig
  R.Songs.current_song = num
  transport.start(`+0.08`)

  R.Songs.set_button(num, true)
  R.Songs.set_deck(true)
}

R.Songs.stop = () => {
  R.Songs.play_id++

  let transport = Tone.getTransport()
  transport.stop()
  transport.cancel(0)

  if (R.Songs.rig) {
    R.Songs.dispose_rig(R.Songs.rig)
    R.Songs.rig = null
  }

  R.Songs.current_song = -1

  for (let i = 0; i < R.Songs.num_songs; i++) {
    R.Songs.set_button(i, false)
  }

  R.Songs.set_deck(false)
}

R.Songs.finished = (num) => {
  R.Songs.stop()

  if (R.on_song_end) {
    R.on_song_end(num)
  }
}

R.Songs.set_button = (num, playing) => {
  let button = R.$(`#play_button_${num}`)

  if (!button) {
    return
  }

  button.classList.toggle(`song_play_button_playing`, playing)
  R.$(`.icon`, button).className = `icon ${playing ? `icon_stop` : `icon_play`}`

  if (!playing) {
    R.$(`.song_progress`, button).style.width = `0`
  }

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
  let playing = R.Songs.current_song >= 0

  if (R.Songs.analyser && playing) {
    try {
      values = R.Songs.analyser.getValue()
    }
    catch (err) {
      values = null
    }
  }

  // Song progress on the active row
  if (playing && R.Songs.rig) {
    let pos = Math.max(0, Tone.getTransport().seconds) / R.Songs.rig.song.duration
    let bar = R.$(`#play_button_${R.Songs.current_song} .song_progress`)

    if (bar) {
      bar.style.width = `${Math.min(1, pos) * 100}%`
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
  let targets = new Array(bars).fill(0)

  if (values) {
    // Each bar averages a log-spaced band (50 Hz - 10 kHz) of FFT bins in linear power,
    // with a +5 dB/octave tilt (the synths fall off ~6 dB/oct) so the treble isn't dead
    let nyquist = Tone.getContext().sampleRate / 2
    let bin_hz = nyquist / values.length
    let lo_hz = 50
    let hi_hz = 10000

    for (let i = 0; i < bars; i++) {
      let f0 = lo_hz * Math.pow(hi_hz / lo_hz, i / bars)
      let f1 = lo_hz * Math.pow(hi_hz / lo_hz, (i + 1) / bars)
      let b0 = Math.max(1, Math.floor(f0 / bin_hz))
      let b1 = Math.min(values.length - 1, Math.max(b0, Math.ceil(f1 / bin_hz)))
      let power = 0

      for (let b = b0; b <= b1; b++) {
        let db = values[b]
        power += isFinite(db) ? Math.pow(10, db / 10) : 0
      }

      let db = 10 * Math.log10(power / (b1 - b0 + 1) + 1e-12)
      db += 5 * Math.log2(Math.sqrt(f0 * f1) / 1000)
      targets[i] = Math.max(0, Math.min(1, (db + 90) / 50))
    }

    // Light neighbour blur so adjacent bars move as a contour, not a comb
    targets = targets.map((t, i) => {
      let l = targets[Math.max(0, i - 1)]
      let r = targets[Math.min(bars - 1, i + 1)]
      return t * 0.6 + (l + r) * 0.2
    })
  }

  let active = false

  for (let i = 0; i < bars; i++) {
    // Eased attack and slow release so tops glide instead of twitching
    let level = R.Songs.levels[i]
    let target = targets[i]
    level += (target - level) * (target > level ? 0.45 : 0.1)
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

  if (playing || active) {
    requestAnimationFrame(R.Songs.draw)
  }
  else {
    R.Songs.drawing = false
  }
}

R.Songs.start = () => {
  R.Songs.compiled = {}
  R.Songs.create_songs()
}
