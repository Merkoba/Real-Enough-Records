// Seeded song composer.
// Turns (band hash, song number, stimulant) into a list of note events.
// Pure data, no audio: songs.js takes care of playback.

R.Music = {}

// ---------- RNG ----------

R.Music.make_rng = (seed) => {
  let rng = new Math.seedrandom(seed)

  let r = {
    float: () => rng(),
    int: (min, max) => Math.floor(rng() * (max - min + 1)) + min,
    pick: (arr) => arr[Math.floor(rng() * arr.length)],
    chance: (p) => rng() < p,
    weighted: (weights) => {
      let keys = Object.keys(weights)
      let total = keys.reduce((a, k) => a + weights[k], 0)
      let x = rng() * total

      for (let k of keys) {
        x -= weights[k]

        if (x < 0) {
          return k
        }
      }

      return keys[keys.length - 1]
    },
    shuffle: (arr) => {
      let a = arr.slice()

      for (let i = a.length - 1; i > 0; i--) {
        let j = Math.floor(rng() * (i + 1))
        let t = a[i]
        a[i] = a[j]
        a[j] = t
      }

      return a
    },
  }

  return r
}

// ---------- Theory ----------

R.Music.scales = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
}

// Chord progressions as scale degrees (0 = tonic), one chord per bar
R.Music.progressions = {
  pop: [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 4, 3], [0, 3, 5, 4], [3, 4, 0, 5]],
  minor: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 4, 0], [0, 5, 3, 4], [0, 2, 5, 4], [5, 6, 0, 0]],
  modal: [[0, 3, 0, 3], [0, 6, 0, 6], [0, 0, 6, 3], [0, 3, 0, 6], [0, 6, 3, 0]],
  dark: [[0, 1, 0, 1], [0, 0, 1, 0], [0, 5, 0, 1], [0, 6, 5, 1]],
  jazzy: [[1, 4, 0, 0], [1, 4, 0, 5], [3, 2, 1, 4], [0, 5, 1, 4], [3, 4, 2, 5]],
  lydian: [[0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 0, 4], [0, 2, 1, 0]],
  country: [[0, 3, 4, 0], [0, 0, 3, 4], [0, 4, 4, 0], [0, 3, 0, 4]],
  blues: [[0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], [0, 3, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4]],
}

R.Music.prog_family = {
  major: `pop`,
  minor: `minor`,
  dorian: `modal`,
  mixolydian: `modal`,
  phrygian: `dark`,
  lydian: `lydian`,
}

// ---------- Patterns (16 steps = 1 bar) ----------

// x = hit, o = ghost
R.Music.drum_patterns = {
  punk: { k: `x.....x.x.......`, s: `....x.......x...`, h: `x.x.x.x.x.x.x.x.` },
  dbeat: { k: `x.x...x.x.x...x.`, s: `....x.......x...`, h: `x.x.x.x.x.x.x.x.` },
  pop: { k: `x.......x.x.....`, s: `....x.......x...`, c: `....x.......x...`, h: `x.x.x.x.x.x.x.x.` },
  pop2: { k: `x..x....x.x.....`, s: `....x.......x...`, h: `xoxoxoxoxoxoxoxo` },
  four: { k: `x...x...x...x...`, c: `....x.......x...`, h: `oo.ooo.ooo.ooo.o`, oh: `..x...x...x...x.` },
  four2: { k: `x...x...x...x...`, c: `....x.......x..o`, h: `x.x.x.x.x.x.x.x.`, oh: `..x...x...x...x.` },
  shuffle: { k: `x.......x.....o.`, s: `....x.......x...`, h: `x.x.x.x.x.x.x.x.` },
  train: { k: `x...x...x...x...`, s: `..o.x.o...o.x.o.`, h: `x.x.x.x.x.x.x.x.` },
  onedrop: { k: `........x.......`, r: `........x.......`, h: `x.x.x.x.x.x.x.x.` },
  steppers: { k: `x...x...x...x...`, r: `........x.......`, h: `..x...x...x...x.` },
  boombap: { k: `x.....x...x.....`, s: `....x.......x...`, h: `x.x.x.x.x.x.x.x.` },
  boombap2: { k: `x..x......x..x..`, s: `....x.......x..o`, h: `x.x.x.xxx.x.x.x.` },
  ballad: { k: `x.......x.......`, r: `....x.......x...`, h: `x...x...x...x...` },
  bossa: { k: `x..x..x.x..x..x.`, r: `x..x..x...x..x..`, h: `x.x.x.x.x.x.x.x.` },
  halftime: { k: `x.........x.....`, s: `........x.......`, h: `x.x.x.x.x.x.x.x.` },
}

R.Music.drum_names = {
  k: `kick`, s: `snare`, c: `clap`, h: `hat`, oh: `ohat`, r: `rim`,
}

// r root, f fifth, o octave, t third, s sixth, b flat seven, a approach next root
// - sustain, . rest
R.Music.bass_patterns = {
  eighths: `r-r-r-r-r-r-r-r-`,
  octave: `r-o-r-o-r-o-r-o-`,
  synco: `r--r--r-r--r--o-`,
  walking: `r---t---f---a---`,
  walking2: `r---f---o---a---`,
  boogie: `r-t-f-s-o-s-f-t-`,
  rootfifth: `r-------f-------`,
  bossa: `r-----f-r-----f-`,
  dub: `r--.r.f-....o-t.`,
  dub2: `r---..r.f---..t-`,
  offbeat: `..r-..r-..r-..r-`,
  rolling: `.rrr.rrr.rrr.rrr`,
  lofi: `r-----.r--..f-..`,
  lofi2: `r--------.f---a.`,
  whole: `r---------------`,
}

// x = chord hit, - sustain, . rest
R.Music.chord_patterns = {
  pad: `x---------------`,
  half: `x-------x-------`,
  power8: `x-x-x-x-x-x-x-x-`,
  skank: `..x...x...x...x.`,
  stab: `x..x..x...x..x..`,
  stab2: `..x..x....x..x..`,
  keys: `x------x--------`,
  keys2: `x-----x---x-----`,
  offbeat: `..x-..x-..x-..x-`,
  comp: `....x-......x-..`,
  bossa: `x--x--x---x--x--`,
}

// ---------- Song forms ----------

R.Music.forms = {
  pop: [
    [[`intro`, 4], [`verse`, 8], [`chorus`, 8], [`verse`, 8], [`chorus`, 8], [`outro`, 4]],
    [[`intro`, 4], [`verse`, 8], [`chorus`, 8], [`bridge`, 4], [`chorus`, 8], [`outro`, 4]],
    [[`intro`, 2], [`verse`, 8], [`chorus`, 8], [`verse`, 4], [`chorus`, 8], [`outro`, 2]],
    [[`intro`, 2], [`verse`, 4], [`chorus`, 8], [`verse`, 4], [`chorus`, 8], [`outro`, 2]],
    [[`intro`, 4], [`verse`, 8], [`chorus`, 8], [`outro`, 4]],
    [[`intro`, 2], [`verse`, 8], [`chorus`, 8], [`outro`, 2]],
  ],
  club: [
    [[`intro`, 4], [`build`, 8], [`drop`, 8], [`break`, 4], [`drop`, 8], [`outro`, 4]],
    [[`intro`, 8], [`build`, 4], [`drop`, 8], [`break`, 4], [`build`, 4], [`drop`, 8], [`outro`, 4]],
    [[`intro`, 4], [`build`, 4], [`drop`, 8], [`break`, 8], [`drop`, 8], [`outro`, 4]],
  ],
  blues: [
    [[`intro`, 4], [`verse`, 12], [`solo`, 12], [`verse`, 12], [`outro`, 2]],
    [[`intro`, 4], [`verse`, 12], [`verse`, 12], [`solo`, 12], [`outro`, 2]],
    [[`intro`, 4], [`verse`, 12], [`solo`, 12], [`outro`, 2]],
  ],
}

// What plays in each kind of section
R.Music.roles = {
  intro: { drums: `intro`, bass: false, chords: true, lead: null, arp: false, big: false },
  verse: { drums: `full`, bass: true, chords: true, lead: `A`, arp: false, big: false },
  chorus: { drums: `full`, bass: true, chords: true, lead: `B`, arp: true, big: true },
  bridge: { drums: `half`, bass: true, chords: true, lead: null, arp: true, big: false },
  solo: { drums: `full`, bass: true, chords: true, lead: `S`, arp: false, big: true },
  build: { drums: `kick`, bass: true, chords: true, lead: null, arp: true, big: false },
  drop: { drums: `full`, bass: true, chords: true, lead: `B`, arp: true, big: true },
  break: { drums: `none`, bass: false, chords: true, lead: `A`, arp: false, big: false },
  outro: { drums: `hats`, bass: true, chords: true, lead: null, arp: false, big: false },
}

// ---------- Genres ----------

R.Music.genres = {
  punk: {
    name: `Punk`, bpm: [165, 192], scales: [`major`, `mixolydian`, `minor`],
    drums: [`punk`, `dbeat`], kit: `rock`,
    bass: { verse: [`eighths`], chorus: [`eighths`, `octave`] }, bass_sound: `pick`,
    chords: { verse: [`power8`], chorus: [`power8`] }, chord_sound: `power`, power: true,
    lead_sound: `square`, lead: { density: 0.45, grid: 8, base: 67 },
    fx: { reverb: 0.1, delay: 0.03, feedback: 0.2 }, form: `pop`,
    mix: { drums: -5, chords: -17 },
  },
  synthpop: {
    name: `Synthpop`, bpm: [112, 128], scales: [`major`, `minor`],
    drums: [`pop`, `pop2`], kit: `electro`,
    bass: { verse: [`octave`, `synco`], chorus: [`octave`] }, bass_sound: `synth`,
    chords: { verse: [`pad`, `stab`], chorus: [`pad`, `half`] }, chord_sound: `pad`,
    lead_sound: `saw`, lead: { density: 0.4, grid: 8, base: 67 },
    arp: { grid: 16, sound: `pluck` },
    fx: { reverb: 0.25, delay: 0.2, feedback: 0.35 }, form: `pop`,
  },
  techno: {
    name: `Techno`, bpm: [124, 132], scales: [`minor`, `phrygian`],
    drums: [`four`, `four2`], kit: `electro`,
    bass: { verse: [`offbeat`, `rolling`], chorus: [`rolling`] }, bass_sound: `acid`,
    chords: { verse: [`stab`, `stab2`], chorus: [`stab`, `stab2`] }, chord_sound: `stab`,
    lead_sound: `acid`, lead: { density: 0.55, grid: 16, base: 60 },
    fx: { reverb: 0.2, delay: 0.25, feedback: 0.45 }, form: `club`, sweeps: true,
    mix: { drums: -4 },
  },
  trance: {
    name: `Trance`, bpm: [134, 140], scales: [`minor`],
    drums: [`four`, `four2`], kit: `electro`,
    bass: { verse: [`offbeat`], chorus: [`rolling`, `offbeat`] }, bass_sound: `synth`,
    chords: { verse: [`pad`], chorus: [`pad`, `half`] }, chord_sound: `pad`,
    lead_sound: `supersaw`, lead: { density: 0.5, grid: 8, base: 72 },
    arp: { grid: 16, sound: `pluck` },
    fx: { reverb: 0.35, delay: 0.25, feedback: 0.4 }, form: `club`, sweeps: true,
  },
  synthwave: {
    name: `Synthwave`, bpm: [84, 104], scales: [`minor`, `dorian`],
    drums: [`halftime`, `pop`], kit: `electro`,
    bass: { verse: [`octave`], chorus: [`octave`, `eighths`] }, bass_sound: `synth`,
    chords: { verse: [`pad`], chorus: [`pad`] }, chord_sound: `pad`,
    lead_sound: `saw`, lead: { density: 0.35, grid: 8, base: 67 },
    arp: { grid: 16, sound: `pluck` },
    fx: { reverb: 0.4, delay: 0.25, feedback: 0.4 }, form: `pop`,
  },
  blues: {
    name: `Blues`, bpm: [80, 104], swing: 1, scales: [`major`], progs: `blues`, dominant: true,
    drums: [`shuffle`], kit: `rock`,
    bass: { verse: [`walking`, `boogie`], chorus: [`walking`, `boogie`] }, bass_sound: `upright`,
    chords: { verse: [`comp`, `keys`], chorus: [`comp`, `half`] }, chord_sound: `organ`,
    lead_sound: `guitar`, lead: { density: 0.45, grid: 8, base: 64 }, blue: true,
    fx: { reverb: 0.3, delay: 0.06, feedback: 0.2 }, form: `blues`,
    mix: { drums: -6 },
  },
  honky: {
    name: `Honky-tonk`, bpm: [104, 132], swing: 0.4, scales: [`major`], progs: `country`,
    drums: [`train`], kit: `rock`,
    bass: { verse: [`rootfifth`], chorus: [`rootfifth`, `walking2`] }, bass_sound: `upright`,
    chords: { verse: [`offbeat`], chorus: [`offbeat`] }, chord_sound: `piano`,
    lead_sound: `fiddle`, lead: { density: 0.5, grid: 8, base: 67 },
    fx: { reverb: 0.2, delay: 0.05, feedback: 0.2 }, form: `pop`,
    mix: { drums: -7 },
  },
  dub: {
    name: `Dub`, bpm: [68, 80], swing: 0.3, scales: [`minor`, `dorian`],
    drums: [`onedrop`, `steppers`], kit: `dub`,
    bass: { verse: [`dub`, `dub2`], chorus: [`dub`, `dub2`] }, bass_sound: `sub`,
    chords: { verse: [`skank`], chorus: [`skank`] }, chord_sound: `skank`,
    lead_sound: `melodica`, lead: { density: 0.3, grid: 8, base: 67 },
    fx: { reverb: 0.3, delay: 0.5, feedback: 0.6 }, form: `pop`,
    mix: { bass: -8 },
  },
  lofi: {
    name: `Lo-fi`, bpm: [72, 88], swing: 0.5, swing_unit: 16, scales: [`major`, `dorian`],
    progs: `jazzy`, seventh: true,
    drums: [`boombap`, `boombap2`], kit: `lofi`,
    bass: { verse: [`lofi`, `lofi2`], chorus: [`lofi`, `lofi2`] }, bass_sound: `upright`,
    chords: { verse: [`keys`, `keys2`], chorus: [`keys`, `keys2`] }, chord_sound: `ep`,
    lead_sound: `soft`, lead: { density: 0.3, grid: 8, base: 67 },
    fx: { reverb: 0.25, delay: 0.15, feedback: 0.3 }, form: `pop`,
    cutoff: 3400, crackle: true, wobble: true, humanize: 0.014, gain: 4,
    mix: { chords: -14, bass: -8 },
  },
  ballad: {
    name: `Ballad`, bpm: [64, 78], scales: [`major`],
    drums: [`ballad`], kit: `soft`,
    bass: { verse: [`whole`, `rootfifth`], chorus: [`rootfifth`] }, bass_sound: `sub`,
    chords: { verse: [`half`, `pad`], chorus: [`half`] }, chord_sound: `piano`,
    lead_sound: `soft`, lead: { density: 0.35, grid: 8, base: 67 },
    arp: { grid: 8, sound: `harp` },
    fx: { reverb: 0.45, delay: 0.12, feedback: 0.3 }, form: `pop`,
    mix: { drums: -7 },
  },
  bossa: {
    name: `Bossa nova`, bpm: [120, 140], scales: [`lydian`, `major`], seventh: true,
    drums: [`bossa`], kit: `soft`,
    bass: { verse: [`bossa`], chorus: [`bossa`] }, bass_sound: `upright`,
    chords: { verse: [`bossa`], chorus: [`bossa`] }, chord_sound: `ep`,
    lead_sound: `flute`, lead: { density: 0.35, grid: 8, base: 72 },
    fx: { reverb: 0.3, delay: 0.1, feedback: 0.25 }, form: `pop`,
    mix: { drums: -9 },
  },
  dreampop: {
    name: `Dream pop`, bpm: [90, 112], scales: [`major`, `lydian`], seventh: true,
    drums: [`pop`, `halftime`], kit: `soft`,
    bass: { verse: [`eighths`, `rootfifth`], chorus: [`eighths`] }, bass_sound: `pick`,
    chords: { verse: [`pad`], chorus: [`pad`] }, chord_sound: `warm`,
    lead_sound: `bell`, lead: { density: 0.3, grid: 8, base: 72 },
    arp: { grid: 8, sound: `pluck` },
    fx: { reverb: 0.6, delay: 0.35, feedback: 0.45 }, form: `pop`,
  },
}

// Each stimulant leans towards some genres
R.Music.stimulant_genres = {
  coffee: { punk: 4, synthpop: 3, techno: 1, honky: 1 },
  booze: { blues: 4, honky: 3, punk: 1 },
  weed: { dub: 4, lofi: 4, dreampop: 1 },
  pills: { techno: 3, trance: 3, synthwave: 2 },
  love: { ballad: 3, bossa: 3, dreampop: 3 },
}

// ---------- Helpers ----------

R.Music.hz = (midi) => {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

R.Music.mod = (n, m) => {
  return ((n % m) + m) % m
}

// Place a pitch class at or above a minimum midi note
R.Music.place = (pc, min) => {
  return min + R.Music.mod(pc - min, 12)
}

// Pitch classes of the chord built on a scale degree
R.Music.chord_pcs = (song, deg) => {
  let s = song.scale
  let d = R.Music.mod(deg, 7)

  if (song.dominant) {
    let root = song.root + R.Music.scales.major[d]
    return [0, 4, 7, 10].map(i => R.Music.mod(root + i, 12))
  }

  let size = song.seventh ? 4 : 3
  let pcs = []

  for (let i = 0; i < size; i++) {
    pcs.push(R.Music.mod(song.root + s[(d + i * 2) % 7], 12))
  }

  return pcs
}

// Close voicing around a center note (keeps voice leading smooth)
R.Music.voicing = (song, deg, center) => {
  return R.Music.chord_pcs(song, deg)
    .map(pc => R.Music.place(pc, center - 6))
    .sort((a, b) => a - b)
}

R.Music.bass_root = (song, deg) => {
  return R.Music.place(R.Music.chord_pcs(song, deg)[0], 33)
}

R.Music.degree_midi = (song, deg, base) => {
  let oct = Math.floor(deg / 7)
  return base + oct * 12 + song.scale[R.Music.mod(deg, 7)]
}

// Nearest scale degree that belongs to the chord
R.Music.snap = (deg, chord_deg) => {
  let best = deg

  for (let dist = 0; dist <= 3; dist++) {
    for (let cand of [deg - dist, deg + dist]) {
      let rel = R.Music.mod(cand - chord_deg, 7)

      if (rel === 0 || rel === 2 || rel === 4) {
        return cand
      }
    }
  }

  return best
}

R.Music.step_time = (song, step) => {
  if (!song.swing) {
    return step * song.step
  }

  if (song.swing_unit === 16) {
    let eighth = Math.floor(step / 2)
    let off = step % 2 ? (0.5 + song.swing / 6) : 0
    return (eighth + off) * song.beat / 2
  }

  // Swung eighths: the off-beat moves towards the last triplet
  let beat = Math.floor(step / 4)
  let f = (step % 4) / 4
  let m = 0.5 + song.swing / 6
  let sf = f <= 0.5 ? (f / 0.5) * m : m + ((f - 0.5) / 0.5) * (1 - m)
  return (beat + sf) * song.beat
}

// ---------- Melody ----------

R.Music.step_moves = { '-1': 4, '1': 4, '-2': 2, '2': 2, '0': 1.5, '3': 0.7, '-3': 0.7, '4': 0.3, '-4': 0.3 }

R.Music.make_motif = (rng, density, grid, bars = 2) => {
  let steps = bars * 16
  let inc = 16 / grid
  let notes = []

  for (let s = 0; s < steps; s += inc) {
    let strength = s % 8 === 0 ? 1.5 : (s % 4 === 0 ? 1.15 : (s % 2 === 0 ? 0.8 : 0.55))

    // Leave some breathing room at the end of the phrase
    if (s >= steps - 4 && rng.chance(0.6)) {
      continue
    }

    if (rng.float() < density * strength) {
      notes.push({ step: s })
    }
  }

  if (notes.length < 3) {
    notes = [{ step: 0 }, { step: 4 }, { step: 8 }, { step: 12 }]
  }

  let deg = rng.pick([0, 2, 4, 4, 7])

  notes.forEach((n, i) => {
    let next = i < notes.length - 1 ? notes[i + 1].step : steps
    n.len = Math.min(next - n.step, 8)

    if (n.len > inc && rng.chance(0.25)) {
      n.len = inc
    }

    if (i > 0) {
      deg += parseInt(rng.weighted(R.Music.step_moves))
      deg = Math.max(-3, Math.min(10, deg))
    }

    n.deg = deg
    n.blue = rng.chance(0.35)
  })

  return notes
}

R.Music.copy_motif = (motif) => {
  return motif.map(n => Object.assign({}, n))
}

// Same start, different ending
R.Music.vary_motif = (rng, motif) => {
  let m = R.Music.copy_motif(motif)
  let half = m.filter(n => n.step >= 16)

  if (rng.chance(0.5)) {
    let shift = rng.pick([-2, -1, 1, 2])
    half.forEach(n => n.deg += shift)
  }
  else {
    let deg = half.length ? half[0].deg : 0

    half.forEach((n, i) => {
      if (i > 0) {
        deg += parseInt(rng.weighted(R.Music.step_moves))
      }

      n.deg = Math.max(-3, Math.min(10, deg))
    })
  }

  return m
}

// Resolve the phrase home to the tonic
R.Music.cadence_motif = (motif) => {
  let m = R.Music.copy_motif(motif)
  let last = m[m.length - 1]
  last.deg = Math.abs(last.deg - 7) < Math.abs(last.deg) ? 7 : 0
  last.len = Math.max(last.len, 32 - last.step)
  last.tonic = true
  return m
}

// ---------- Composer ----------

// Genres for a whole album: each pick makes that genre less likely next time
R.Music.album_genres = (hash, stimulant, count) => {
  let rng = R.Music.make_rng(`${hash}-${stimulant}-album`)
  let weights = Object.assign({}, R.Music.stimulant_genres[stimulant] || R.Music.stimulant_genres.coffee)
  let list = []

  for (let i = 0; i < count; i++) {
    let genre = rng.weighted(weights)
    weights[genre] *= 0.45
    list.push(genre)
  }

  return list
}

R.Music.compose = (hash, num, stimulant) => {
  let rng = R.Music.make_rng(`${hash}-${num}-${stimulant}-music`)
  let genre = R.Music.album_genres(hash, stimulant, num + 1)[num]
  let g = R.Music.genres[genre]

  let song = { genre, g, name: g.name }
  song.bpm = rng.int(g.bpm[0], g.bpm[1])
  song.beat = 60 / song.bpm
  song.step = song.beat / 4
  song.bar = song.beat * 4
  song.swing = g.swing || 0
  song.swing_unit = g.swing_unit || 8
  song.root = rng.int(0, 11)
  song.scale_name = rng.pick(g.scales)
  song.scale = R.Music.scales[song.scale_name]
  song.seventh = !!g.seventh
  song.dominant = !!g.dominant

  let family = g.progs || R.Music.prog_family[song.scale_name]
  let progs = R.Music.progressions[family]
  song.prog_verse = rng.pick(progs)
  song.prog_chorus = rng.chance(0.5) ? rng.pick(progs) : song.prog_verse

  song.drums = { verse: rng.pick(g.drums), chorus: rng.pick(g.drums) }
  song.bass = { verse: rng.pick(g.bass.verse), chorus: rng.pick(g.bass.chorus) }
  song.chord_pat = { verse: rng.pick(g.chords.verse), chorus: rng.pick(g.chords.chorus) }
  song.intro_drums = rng.pick([`none`, `hats`, `kick`, `full`])
  song.arp_order = rng.pick([`up`, `down`, `updown`, `random`])
  song.arp_perm = rng.shuffle([0, 1, 2, 3, 4])
  song.lift = rng.pick([2, 3, 4])
  song.lead_base = R.Music.place(song.root, g.lead.base - 5)

  // Motifs: the hooks that make a song recognizable
  let L = g.lead
  let A = R.Music.make_motif(rng, L.density, L.grid)
  let B = R.Music.make_motif(rng, Math.min(0.85, L.density + 0.12), L.grid)

  song.motifs = {
    A, A2: R.Music.vary_motif(rng, A), Acad: R.Music.cadence_motif(A),
    B, B2: R.Music.vary_motif(rng, B), Bcad: R.Music.cadence_motif(B),
  }

  // Pick an arrangement that lasts a reasonable time
  let forms = R.Music.forms[g.form]
  let bars_of = (f) => f.reduce((a, s) => a + s[1], 0)
  let fits = forms.filter(f => {
    let secs = bars_of(f) * song.bar
    return secs >= 45 && secs <= 110
  })

  let form = fits.length ? rng.pick(fits) : forms.slice().sort((a, b) => {
    return Math.abs(bars_of(a) * song.bar - 80) - Math.abs(bars_of(b) * song.bar - 80)
  })[0]

  song.sections = form.map(([type, bars]) => ({ type, bars }))
  song.total_bars = bars_of(form)

  R.Music.arrange(song, rng)

  song.duration = song.total_bars * song.bar + 1.5
  return song
}

R.Music.arrange = (song, rng) => {
  let g = song.g
  let events = []
  let seen = new Set()
  let humanize = g.humanize || 0.005

  let add = (inst, step, len, notes, vel) => {
    let key = `${inst}:${step}`

    if (seen.has(key)) {
      return
    }

    seen.add(key)
    let t = R.Music.step_time(song, step)
    let d = R.Music.step_time(song, step + len) - t

    if (step > 0) {
      t += (rng.float() * 2 - 1) * humanize
    }

    events.push({
      time: Math.max(0, t),
      i: inst,
      n: notes,
      d: Math.max(0.04, d * 0.92),
      v: Math.max(0.05, Math.min(1, vel + (rng.float() * 2 - 1) * 0.06)),
    })
  }

  let fx = (kind, step, data) => {
    events.push(Object.assign({ time: R.Music.step_time(song, step), i: kind }, data))
  }

  let bar0 = 0
  let sections = song.sections

  sections.forEach((sec, si) => {
    let role = R.Music.roles[sec.type]
    let kind = role.big ? `chorus` : `verse`
    let prog = kind === `chorus` ? song.prog_chorus : song.prog_verse
    let next_sec = sections[si + 1]
    let is_last = !next_sec
    let offset = (sec.type === `intro` && prog.length === 12) ? 8 : 0

    let chord_at = (b) => {
      if (is_last && b >= sec.bars - 1) {
        return 0
      }

      return prog[(offset + b) % prog.length]
    }

    sec.chord_at = chord_at

    // Filter sweeps for club music
    if (g.sweeps && (sec.type === `intro` || sec.type === `build`)) {
      fx(`sweep`, bar0 * 16, { from: sec.type === `intro` ? 300 : 700, to: 16000, d: sec.bars * song.bar })
    }

    for (let b = 0; b < sec.bars; b++) {
      let s0 = (bar0 + b) * 16
      let deg = chord_at(b)
      let next_deg = b + 1 < sec.bars ? chord_at(b + 1) : (next_sec ? song.prog_verse[0] : 0)

      // Final bar: one big ringing chord
      if (is_last && b === sec.bars - 1) {
        add(`chords`, s0, 20, R.Music.voicing(song, 0, 62).map(R.Music.hz), 0.7)
        add(`bass`, s0, 16, R.Music.hz(R.Music.bass_root(song, 0)), 0.85)
        add(`kick`, s0, 1, 50, 0.9)
        add(`crash`, s0, 1, null, 0.6)
        add(`lead`, s0, 16, R.Music.hz(R.Music.degree_midi(song, 0, song.lead_base)), 0.55)
        continue
      }

      R.Music.add_drums(song, rng, add, sec, role, kind, b, s0, next_sec)

      if (role.bass) {
        R.Music.add_bass(song, add, song.bass[kind], deg, next_deg, s0)
      }

      if (role.chords) {
        R.Music.add_chords(song, add, song.chord_pat[kind], deg, s0)
      }

      if (role.arp && g.arp) {
        R.Music.add_arp(song, add, deg, s0)
      }
    }

    if (role.lead) {
      R.Music.add_lead(song, rng, add, sec, role.lead, bar0)
    }

    bar0 += sec.bars
  })

  events.sort((a, b) => a.time - b.time)
  song.events = events
}

R.Music.add_drums = (song, rng, add, sec, role, kind, b, s0, next_sec) => {
  let mode = role.drums

  if (mode === `intro`) {
    mode = song.intro_drums
  }

  if (mode === `none`) {
    return
  }

  let pat = R.Music.drum_patterns[song.drums[kind]]
  let last_bar = b === sec.bars - 1
  let fill = last_bar && next_sec && (R.Music.roles[next_sec.type].big || b % 4 === 3)
  let roll = sec.type === `build` && b >= sec.bars - 2
  let roll_inst = pat.s ? `s` : (pat.c ? `c` : `r`)

  let allowed = {
    full: [`k`, `s`, `c`, `h`, `oh`, `r`],
    hats: [`h`, `oh`, `r`],
    kick: [`k`, `h`, `oh`],
    half: [`k`, `h`, `r`],
  }[mode]

  for (let key of Object.keys(pat)) {
    if (!allowed.includes(key)) {
      continue
    }

    let line = pat[key]

    for (let i = 0; i < 16; i++) {
      let ch = line[i]

      if (ch === `.`) {
        continue
      }

      if (mode === `half` && key === `k` && i !== 0) {
        continue
      }

      if (key === roll_inst && ((fill && i >= 12) || roll)) {
        continue
      }

      let vel = ch === `x` ? 0.85 : 0.35
      add(R.Music.drum_names[key], s0 + i, 1, key === `k` ? 50 : null, vel)
    }
  }

  if (roll) {
    let first = b === sec.bars - 2
    let every = first ? 2 : 1

    for (let i = 0; i < 16; i += every) {
      let progress = (first ? i / 32 : 0.5 + i / 32)
      add(R.Music.drum_names[roll_inst], s0 + i, 1, null, 0.3 + progress * 0.6)
    }
  }
  else if (fill && allowed.includes(roll_inst)) {
    for (let i = 12; i < 16; i++) {
      add(R.Music.drum_names[roll_inst], s0 + i, 1, null, 0.45 + (i - 12) * 0.15)
    }
  }

  if (role.big && b === 0) {
    add(`crash`, s0, 1, null, 0.7)
  }
}

R.Music.add_bass = (song, add, name, deg, next_deg, s0) => {
  let pat = R.Music.bass_patterns[name]
  let root = R.Music.bass_root(song, deg)
  let pcs = R.Music.chord_pcs(song, deg)
  let third = root + R.Music.mod(pcs[1] - pcs[0], 12)
  let next_root = R.Music.bass_root(song, next_deg)

  let note_for = (ch) => {
    switch (ch) {
      case `r`: return root
      case `f`: return root + 7
      case `o`: return root + 12
      case `t`: return third
      case `s`: return root + 9
      case `b`: return root + 10
      case `a`: return next_root === root ? root + 7 : next_root - 1
    }

    return root
  }

  for (let i = 0; i < 16; i++) {
    let ch = pat[i]

    if (ch === `.` || ch === `-`) {
      continue
    }

    let len = 1

    while (i + len < 16 && pat[i + len] === `-`) {
      len++
    }

    add(`bass`, s0 + i, len, R.Music.hz(note_for(ch)), i % 4 === 0 ? 0.9 : 0.72)
  }
}

R.Music.add_chords = (song, add, name, deg, s0) => {
  let pat = R.Music.chord_patterns[name]
  let notes

  if (song.g.power) {
    let r = R.Music.bass_root(song, deg) + 12
    notes = [r, r + 7, r + 12]
  }
  else {
    notes = R.Music.voicing(song, deg, 62)
  }

  let hz = notes.map(R.Music.hz)

  for (let i = 0; i < 16; i++) {
    if (pat[i] !== `x`) {
      continue
    }

    let len = 1

    while (i + len < 16 && pat[i + len] === `-`) {
      len++
    }

    add(`chords`, s0 + i, len, hz, i % 4 === 0 ? 0.75 : 0.6)
  }
}

R.Music.add_arp = (song, add, deg, s0) => {
  let tones = R.Music.voicing(song, deg, 72)
  tones = tones.concat([tones[0] + 12]).slice(0, 5)
  let seq

  switch (song.arp_order) {
    case `up`: seq = tones; break
    case `down`: seq = tones.slice().reverse(); break
    case `updown`: seq = tones.concat(tones.slice(1, -1).reverse()); break
    default: seq = song.arp_perm.filter(i => i < tones.length).map(i => tones[i])
  }

  let inc = 16 / song.g.arp.grid
  let k = 0

  for (let i = 0; i < 16; i += inc) {
    add(`arp`, s0 + i, inc, R.Music.hz(seq[k % seq.length]), i % 4 === 0 ? 0.7 : 0.5)
    k++
  }
}

R.Music.add_lead = (song, rng, add, sec, kind, bar0) => {
  let m = song.motifs
  let phrases = Math.floor(sec.bars / 2)
  let plan = []
  let offset = 0

  if (kind === `A`) {
    if (phrases === 6) {
      // 12 bar blues: call and response
      plan = [m.A, null, m.A2, null, m.Acad, null]
    }
    else if (phrases >= 4) {
      plan = [m.A, m.A2, m.A, m.Acad]
    }
    else {
      plan = [m.A, m.Acad].slice(-phrases)
    }

    if (sec.type === `break`) {
      offset = 7
    }
  }
  else if (kind === `B`) {
    offset = song.lift
    plan = phrases >= 4 ? [m.B, m.B, m.B2, m.Bcad] : [m.B, m.Bcad].slice(-phrases)
  }
  else if (kind === `S`) {
    offset = 2

    for (let p = 0; p < phrases; p++) {
      let motif = R.Music.make_motif(rng, Math.min(0.9, song.g.lead.density + 0.3), 16)
      plan.push(p === phrases - 1 ? R.Music.cadence_motif(motif) : motif)
    }
  }

  plan.forEach((motif, p) => {
    if (!motif) {
      return
    }

    let base_bar = p * 2

    motif.forEach(n => {
      let b = base_bar + Math.floor(n.step / 16)
      let chord_deg = sec.chord_at(b)
      let deg = n.deg + offset
      let strong = n.step % 8 === 0 || n.len >= 6 || n.tonic

      if (strong) {
        deg = R.Music.snap(deg, chord_deg)
      }

      let midi = R.Music.degree_midi(song, deg, song.lead_base)
      let step = (bar0 + base_bar) * 16 + n.step
      let vel = n.step % 8 === 0 ? 0.8 : 0.68

      // Bluesy grace note: slide into the major third from the minor third
      if (song.g.blue && n.blue && !strong && R.Music.mod(midi - song.root, 12) === 4) {
        add(`lead`, step, 0.5, R.Music.hz(midi - 1), vel * 0.8)
        add(`lead`, step + 0.5, Math.max(0.5, n.len - 0.5), R.Music.hz(midi), vel)
        return
      }

      add(`lead`, step, n.len, R.Music.hz(midi), vel)
    })
  })
}
