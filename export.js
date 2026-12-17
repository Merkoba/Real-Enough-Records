// Render every song offline and download them as a zip:
//   "<Band> - Greatest Hits.zip" -> "<Band> - Greatest Hits/01 - <Title>.wav", ...

R.Export = {}
R.Export.running = false
R.Export.cancelled = false
R.Export.sample_rate = 44100
R.Export.tail = 2.5

// ---------- Rendering ----------

// Same character as the live Tone.Reverb (decaying stereo noise), but built
// synchronously so the whole offline graph is wired before rendering starts
R.Export.make_impulse = (sample_rate, decay = 3.2, pre_delay = 0.02) => {
  let length = Math.ceil((decay + pre_delay) * sample_rate)
  let buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: sample_rate })
  let start = Math.floor(pre_delay * sample_rate)

  for (let c = 0; c < 2; c++) {
    let data = buffer.getChannelData(c)

    for (let i = start; i < length; i++) {
      let t = (i - start) / sample_rate
      data[i] = (Math.random() * 2 - 1) * Math.exp(-6.9 * t / decay)
    }
  }

  return buffer
}

// Tone never disposes finished one-shot sources (every note's oscillator / noise
// source) in offline contexts, so they all stay wired into the graph and render
// time grows quadratically with song length. Record when each one stops, and
// dispose it ourselves while the render is suspended past that point.
// One list per offline context, so several songs can render at once
R.Export.finished = new Map()
R.Export.patch_sources = () => {
  if (R.Export.patched) {
    return
  }

  R.Export.patched = true
  let proto = Object.getPrototypeOf(Tone.ToneOscillatorNode.prototype)
  let original = proto._onended

  proto._onended = function () {
    let list = R.Export.finished.get(this.context)

    if (list && !this._export_seen) {
      this._export_seen = true
      list.push({ node: this, time: Math.max(this._stopTime || 0, this.now()) + 0.25 })
    }

    return original.call(this)
  }
}

// Cleanup needs OfflineAudioContext.suspend(), which Tone's wrapped context doesn't
// expose, so hand Tone a native context. That fails in some browsers (Firefox lacks
// suspend, and Tone's listener setup rejects its native context), so fall back to
// a plain Tone offline context there: same audio, just slower to render
R.Export.native_ok = typeof OfflineAudioContext !== `undefined` &&
  typeof OfflineAudioContext.prototype.suspend === `function`

R.Export.make_context = (length, sr) => {
  if (R.Export.native_ok) {
    try {
      let native = new OfflineAudioContext(2, Math.ceil(length * sr), sr)
      let context = new Tone.OfflineContext(native)

      // Touching these runs Tone's lazy setup, which is where it throws
      void context.destination
      void context.listener
      return { context, native }
    }
    catch (err) {
      R.Export.native_ok = false
    }
  }

  return { context: new Tone.OfflineContext(2, length, sr), native: null }
}

R.Export.render_song = async (num) => {
  R.Export.patch_sources()

  let song = R.Songs.get_song(num)
  let sr = R.Export.sample_rate
  let length = song.duration + R.Export.tail
  let { context, native } = R.Export.make_context(length, sr)
  let impulse = R.Export.make_impulse(sr)
  let original = Tone.getContext()

  // Build synchronously while the offline context is the global one
  Tone.setContext(context)

  try {
    let master = R.Songs.build_master(new Tone.Convolver({ url: impulse, normalize: true }))
    master.delay.delayTime.value = song.beat * 0.75
    master.delay.feedback.value = song.g.fx.feedback

    let rig = R.Songs.build_rig(song, master)
    let transport = context.transport
    transport.bpm.value = song.bpm

    for (let ev of song.events) {
      transport.schedule((time) => R.Songs.trigger(rig, ev, time), ev.time)
    }

    transport.start(0)
  }
  finally {
    Tone.setContext(original)
  }

  let finished = []
  let next = 0
  let sorted = false

  if (native) {
    R.Export.finished.set(context, finished)
  }

  for (let t = 1; native && t < length; t += 1) {
    native.suspend(t).then(() => {
      // The clock pass has queued every source by the time rendering starts
      if (!sorted) {
        finished.sort((a, b) => a.time - b.time)
        sorted = true
      }

      while (next < finished.length && finished[next].time < t) {
        try {
          finished[next].node.dispose()
        }
        catch (err) {
          // Already gone
        }

        next++
      }

      native.resume()
    })
  }

  try {
    return await context.render()
  }
  finally {
    R.Export.finished.delete(context)
  }
}

// ---------- WAV ----------

R.Export.encode_wav = (buffer) => {
  let channels = buffer.numberOfChannels
  let sr = buffer.sampleRate
  let length = buffer.length
  let data = []

  for (let c = 0; c < channels; c++) {
    data.push(buffer.getChannelData(c))
  }

  let fade = Math.min(length, Math.floor(sr * 1))
  let bytes = 44 + length * channels * 2
  let out = new ArrayBuffer(bytes)
  let view = new DataView(out)

  let str = (offset, s) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i))
    }
  }

  str(0, `RIFF`)
  view.setUint32(4, bytes - 8, true)
  str(8, `WAVE`)
  str(12, `fmt `)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, sr, true)
  view.setUint32(28, sr * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  str(36, `data`)
  view.setUint32(40, length * channels * 2, true)

  let pos = 44

  for (let i = 0; i < length; i++) {
    // Short fade over the last second so the reverb tail ends cleanly
    let gain = i > length - fade ? (length - i) / fade : 1

    for (let c = 0; c < channels; c++) {
      let v = Math.max(-1, Math.min(1, data[c][i] * gain))
      view.setInt16(pos, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      pos += 2
    }
  }

  return new Uint8Array(out)
}

// ---------- Zip (store only, WAV barely compresses anyway) ----------

R.Export.crc_table = null

R.Export.crc32 = (bytes) => {
  if (!R.Export.crc_table) {
    R.Export.crc_table = new Uint32Array(256)

    for (let n = 0; n < 256; n++) {
      let c = n

      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      }

      R.Export.crc_table[n] = c >>> 0
    }
  }

  let table = R.Export.crc_table
  let crc = 0xffffffff

  for (let i = 0; i < bytes.length; i++) {
    crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  }

  return (crc ^ 0xffffffff) >>> 0
}

R.Export.make_zip = (files) => {
  let encoder = new TextEncoder()
  let now = new Date()
  let dos_time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  let dos_date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  let parts = []
  let central = []
  let offset = 0

  for (let file of files) {
    let name = encoder.encode(file.name)
    let data = file.data || new Uint8Array(0)
    let crc = R.Export.crc32(data)

    let local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // UTF-8 names
    local.setUint16(8, 0, true) // stored
    local.setUint16(10, dos_time, true)
    local.setUint16(12, dos_date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, data.length, true)
    local.setUint16(26, name.length, true)
    local.setUint16(28, 0, true)

    let entry = new DataView(new ArrayBuffer(46))
    entry.setUint32(0, 0x02014b50, true)
    entry.setUint16(4, 20, true)
    entry.setUint16(6, 20, true)
    entry.setUint16(8, 0x0800, true)
    entry.setUint16(10, 0, true)
    entry.setUint16(12, dos_time, true)
    entry.setUint16(14, dos_date, true)
    entry.setUint32(16, crc, true)
    entry.setUint32(20, data.length, true)
    entry.setUint32(24, data.length, true)
    entry.setUint16(28, name.length, true)
    entry.setUint32(38, file.name.endsWith(`/`) ? 0x10 : 0, true)
    entry.setUint32(42, offset, true)

    parts.push(local, name, data)
    central.push(entry, name)
    offset += 30 + name.length + data.length
  }

  let central_size = central.reduce((sum, p) => sum + p.byteLength, 0)
  let end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, central_size, true)
  end.setUint32(16, offset, true)

  return new Blob([...parts, ...central, end], { type: `application/zip` })
}

// ---------- Flow ----------

R.Export.safe_name = (text) => {
  let s = text.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ``).replace(/\s+/g, ` `).trim()
  s = s.replace(/[. ]+$/, ``)
  return s || `Untitled`
}

// Rendered WAVs, shared by album and single-song downloads (one promise per song,
// so a song requested by both is only rendered once)
R.Export.wavs = {}

R.Export.get_wav = (i) => {
  if (!R.Export.wavs[i]) {
    R.Export.wavs[i] = R.Export.render_song(i).then((buffer) => R.Export.encode_wav(buffer))
    R.Export.wavs[i].catch(() => delete R.Export.wavs[i])
  }

  return R.Export.wavs[i]
}

R.Export.band_name = () => {
  return R.Export.safe_name(R.$(`#gen_band_name`).textContent)
}

R.Export.track_name = (i) => {
  let title = R.Export.safe_name(R.Songs.titles[i] || `Track ${i + 1}`)
  return `${String(i + 1).padStart(2, `0`)} - ${title}`
}

R.Export.save = (blob, filename) => {
  let url = URL.createObjectURL(blob)
  let a = document.createElement(`a`)
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60 * 1000)
}

// ---------- Single song ----------

R.Export.download_song = async (i) => {
  let btn = R.$(`#song_download_${i}`)

  if (btn.classList.contains(`busy`)) {
    return
  }

  btn.classList.add(`busy`)
  btn.setAttribute(`aria-busy`, `true`)

  try {
    let wav = await R.Export.get_wav(i)
    R.Export.save(new Blob([wav], { type: `audio/wav` }), `${R.Export.band_name()} - ${R.Export.track_name(i)}.wav`)
  }
  catch (err) {
    console.error(err)
    R.toast(`Couldn't render that song`)
  }
  finally {
    btn.classList.remove(`busy`)
    btn.removeAttribute(`aria-busy`)
  }
}

// ---------- Whole album ----------

R.Export.set_button = (text, running) => {
  let btn = R.$(`#download_button`)
  btn.classList.toggle(`active`, running)
  R.$(`.txt`, btn).textContent = text
  btn.setAttribute(`aria-label`, running ? `Cancel rendering` : `Download all songs`)
}

R.Export.start = async () => {
  if (R.Export.running) {
    R.Export.cancelled = true
    R.Export.set_button(`Cancelling…`, true)
    return
  }

  R.Export.running = true
  R.Export.cancelled = false

  let band = R.Export.band_name()
  let folder = `${band} - Greatest Hits`
  let total = R.Songs.num_songs
  let tracks = new Array(total)
  let queued = 0
  let done = 0

  // Each offline render runs on its own audio thread, so a few at once is much faster
  let workers = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))
  R.Export.set_button(`Rendering 0/${total}`, true)

  let worker = async () => {
    while (queued < total && !R.Export.cancelled) {
      let i = queued++
      tracks[i] = { name: `${folder}/${R.Export.track_name(i)}.wav`, data: await R.Export.get_wav(i) }
      done++

      if (!R.Export.cancelled) {
        R.Export.set_button(`Rendering ${done}/${total}`, true)
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: workers }, worker))
    let files = [{ name: `${folder}/` }, ...tracks]

    if (R.Export.cancelled) {
      R.toast(`Download cancelled`)
      return
    }

    let link = R.$(`#share_link_input`).value
    let info = `${band}\nBig in ${R.country}\n\n${R.Songs.titles.map((t, i) => `${i + 1}. ${t}`).join(`\n`)}\n\n${link}\n`
    files.push({ name: `${folder}/About.txt`, data: new TextEncoder().encode(info) })

    R.Export.set_button(`Zipping…`, true)
    R.Export.save(R.Export.make_zip(files), `${folder}.zip`)
    R.toast(`Greatest Hits downloaded`)
  }
  catch (err) {
    console.error(err)
    R.toast(`Couldn't render the songs`)
  }
  finally {
    R.Export.running = false
    R.Export.cancelled = false
    R.Export.set_button(`Download`, false)
  }
}
