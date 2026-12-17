const R = {}

R.letters = `abcdefghijklmnopqrstuvwxyz`
R.hash_chars = `abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789`
R.entropy_pool = []
R.entropy_created = false
R.chosen_stimulant = false
R.started = false
R.band_created = false
R.hash_length = 24
R.play_all_running = false
R.loop_album = false
R.stimulants = [`booze`, `pills`, `love`, `weed`, `coffee`]

R.roles = [
  `Vocals`, `Lead guitar`, `Rhythm guitar`, `Bass`, `Drums`, `Keys`,
  `Synths`, `Theremin`, `Saxophone`, `Tambourine`, `Turntables`,
  `Cowbell`, `Kazoo`, `Vibes`, `Glockenspiel`, `Harmonica`,
]

R.member_colors = [
  [`#ff5c9a`, `#ffb547`],
  [`#8b6cff`, `#ff5c9a`],
  [`#3ee6c4`, `#8b6cff`],
  [`#ffb547`, `#3ee6c4`],
  [`#ff8a5c`, `#ffd36b`],
  [`#5cc8ff`, `#3ee6c4`],
]

R.init = () => {
  let mode = R.check_mode()

  R.setup_band_page()

  if (mode === `new`) {
    R.start_mouse_detection()
    R.start_sign()
    R.show_intro()
  }
  else if (mode === `existing`) {
    R.show_existing()
  }
}

R.$ = (s, parent = false) => {
  if (!parent) {
    parent = document
  }

  return parent.querySelector(s)
}

R.$$ = (s, parent = false, direct = false) => {
  if (!parent) {
    parent = document
  }

  let items = Array.from(parent.querySelectorAll(s))

  if (direct) {
    items = items.filter(node => node.parentNode === parent)
  }

  return items
}

R.get_param = (param) => {
  try {
    return new URLSearchParams(location.search).get(param)
  }
  catch (err) {
    return null
  }
}

R.check_mode = () => {
  R.eb_bname = (R.get_param(`bname`) || ``).substring(0, 50).trim()
  R.eb_hash = (R.get_param(`hash`) || ``).substring(0, 64).trim()
  R.eb_stim = R.get_param(`stim`)

  if (R.eb_bname && R.eb_hash) {
    return `existing`
  }

  return `new`
}

R.show_existing = () => {
  R.$(`#main`).style.display = `none`
  R.prepare_band(R.eb_bname, R.eb_hash, R.eb_stim, true)
}

R.show_intro = () => {
  let strings = [
    `Creating space...`,
    `Educating kernel...`,
    `Finding a comfy couch...`,
    `Band creator ready`,
  ]

  let finished = false

  // Runs once, either when the typing ends or when the intro is skipped
  let finish = () => {
    if (finished) {
      return
    }

    finished = true
    window.removeEventListener(`keydown`, skip, true)
    window.removeEventListener(`pointerdown`, skip, true)
    R.$(`#main`).classList.add(`raised`)
    let content = R.$(`#content`)

    setTimeout(() => {
      content.style.display = `flex`

      setTimeout(() => {
        content.classList.add(`visible`)
        R.started = true
        R.update_create_state()
      }, 30)
    }, 500)
  }

  // Any key or click jumps to the end of the intro
  let skip = (e) => {
    if (finished || e.ctrlKey || e.metaKey || e.altKey) {
      return
    }

    if (e.type === `keydown` && e.key === `Tab`) {
      return
    }

    typed.destroy()
    R.$(`#title`).textContent = strings[strings.length - 1]
    finish()
  }

  window.addEventListener(`keydown`, skip, true)
  window.addEventListener(`pointerdown`, skip, true)

  let typed = new Typed(`#title`, {
    strings: strings,
    typeSpeed: 40,
    backSpeed: 20,
    showCursor: false,
    onComplete: finish,
  })
}

// Wire up band page controls once
R.setup_band_page = () => {
  let play_all = R.$(`#play_all_button`)

  play_all.addEventListener(`click`, () => {
    if (R.play_all_running) {
      R.stop_play_all()
      R.Songs.stop()
    }
    else {
      R.play_all_songs()
    }
  })

  // Loop: when "Play all" reaches the last song it starts over. Remembered per browser
  try {
    R.loop_album = localStorage.getItem(`loop_album`) === `1`
  }
  catch (err) {
    R.loop_album = false
  }

  R.set_loop_button()

  R.$(`#loop_button`).addEventListener(`click`, () => {
    R.loop_album = !R.loop_album
    R.set_loop_button()
    R.toast(R.loop_album ? `Loop on: Play all repeats the album` : `Loop off`)

    try {
      localStorage.setItem(`loop_album`, R.loop_album ? `1` : `0`)
    }
    catch (err) {
      // Not saved, still works for this visit
    }
  })

  R.$(`#download_button`).addEventListener(`click`, () => {
    R.Export.start()
  })

  R.$(`#copy_button`).addEventListener(`click`, () => {
    R.copy_share_link()
  })

  R.$(`#share_link_input`).addEventListener(`focus`, (e) => {
    e.target.select()
  })
}

R.set_play_all_button = (running) => {
  let btn = R.$(`#play_all_button`)
  btn.classList.toggle(`active`, running)
  R.$(`.icon`, btn).className = `icon ${running ? `icon_stop` : `icon_play`}`
  R.$(`.txt`, btn).textContent = running ? `Stop` : `Play all`
}

R.set_loop_button = () => {
  let btn = R.$(`#loop_button`)
  btn.classList.toggle(`active`, R.loop_album)
  btn.setAttribute(`aria-pressed`, R.loop_album ? `true` : `false`)
}

R.stop_play_all = () => {
  R.play_all_running = false
  R.set_play_all_button(false)
}

// Plays every song start to finish, one after another
R.play_all_songs = () => {
  R.play_all_running = true
  R.set_play_all_button(true)
  R.Songs.play(0)
}

R.on_song_end = (num) => {
  if (!R.play_all_running) {
    return
  }

  if (num + 1 < R.Songs.num_songs) {
    R.Songs.play(num + 1)
  }
  else if (R.loop_album) {
    R.Songs.play(0)
  }
  else {
    R.stop_play_all()
  }
}

R.copy_share_link = async () => {
  let input = R.$(`#share_link_input`)
  let ok = false

  try {
    await navigator.clipboard.writeText(input.value)
    ok = true
  }
  catch (err) {
    try {
      input.select()
      ok = document.execCommand(`copy`)
    }
    catch (err2) {
      ok = false
    }
  }

  R.toast(ok ? `Link copied to clipboard` : `Couldn't copy, select the link manually`)
}

R.toast = (text) => {
  let toast = R.$(`#toast`)
  toast.textContent = text
  toast.classList.add(`shown`)
  clearTimeout(R.toast_timeout)

  R.toast_timeout = setTimeout(() => {
    toast.classList.remove(`shown`)
  }, 2200)
}

R.missing_requirements = () => {
  let missing = []

  if (!R.$(`#band_name`).value.trim()) {
    missing.push(`a band name`)
  }

  if (!R.chosen_stimulant) {
    missing.push(`a stimulant`)
  }

  if (!R.entropy_created) {
    missing.push(`more experience`)
  }

  return missing
}

R.update_create_state = () => {
  let ready = R.missing_requirements().length === 0
  R.$(`#create`).classList.toggle(`not_ready`, !ready)

  if (ready) {
    R.$(`#create_hint`).classList.remove(`shown`)
  }
}

R.start_mouse_detection = () => {
  let eb = R.$(`#entropy_box`)
  let ebt = R.$(`#entropy_text`)
  let bar = R.$(`#entropy_bar`)
  let sms = R.$(`#stimulants`)
  let create = R.$(`#create`)
  let name_input = R.$(`#band_name`)

  // Inner block so we can measure how full the box is
  let inner = document.createElement(`div`)
  ebt.append(inner)

  let entropy_function = (e) => {
    if (!R.started || R.entropy_created) {
      return
    }

    if (e.type === `touchmove`) {
      e.preventDefault()
    }

    // Every movement's position and sub-millisecond timing feeds the band's seed
    let point = e.touches && e.touches[0] ? e.touches[0] : e
    let x = Math.round(point.clientX || 0)
    let y = Math.round(point.clientY || 0)
    let t = performance.now()
    R.entropy_pool.push(`${x},${y},${t.toFixed(3)}`)

    let i = (x * 31 + y * 17 + Math.floor(t * 1000)) % R.letters.length
    let i2 = (x + y * 7 + Math.floor(t * 97)) % R.letters.length
    inner.textContent += R.letters[i] + R.letters[i2]
    eb.classList.add(`started`)

    let progress = Math.min(1, inner.offsetHeight / ebt.clientHeight)
    bar.style.width = `${progress * 100}%`

    if (inner.offsetHeight > ebt.clientHeight) {
      R.entropy_created = true
      eb.classList.add(`complete`)
      R.update_create_state()
    }
  }

  eb.addEventListener(`mousemove`, entropy_function)
  eb.addEventListener(`touchmove`, entropy_function, { passive: false })

  sms.addEventListener(`click`, (e) => {
    if (R.chosen_stimulant || !R.started) {
      return
    }

    let sm = e.target.closest(`.stimulant`)

    if (!sm) {
      return
    }

    R.chosen_stimulant = sm.dataset.type
    sms.classList.remove(`stimulants_active`)
    sm.classList.add(`chosen_stimulant`)

    for (let btn of R.$$(`.stimulant`, sms)) {
      btn.setAttribute(`aria-pressed`, btn === sm ? `true` : `false`)

      if (btn !== sm) {
        btn.disabled = true
      }
    }

    R.update_create_state()
  })

  name_input.addEventListener(`input`, () => {
    R.update_create_state()
  })

  name_input.addEventListener(`keydown`, (e) => {
    if (e.key === `Enter`) {
      create.click()
    }
  })

  create.addEventListener(`click`, () => {
    if (R.band_created || !R.started) {
      return
    }

    let missing = R.missing_requirements()

    if (missing.length) {
      let hint = R.$(`#create_hint`)
      hint.textContent = `Still need ${R.join_list(missing)}`
      hint.classList.add(`shown`)
      create.classList.remove(`shake`)
      void create.offsetWidth
      create.classList.add(`shake`)
      return
    }

    let bn = name_input.value.substring(0, 50).trim()
    let en = ebt.textContent.trim()
    let sn = R.$(`#sign_checkbox`).checked

    // Seed from everything the user did, including the full scribble trail
    let s = JSON.stringify([bn, R.chosen_stimulant, sn, en, R.entropy_pool.join(`;`), Date.now()])
    R.rng = new Math.seedrandom(s)
    R.prepare_band(bn, R.get_hash(), R.chosen_stimulant)
  })
}

R.join_list = (items) => {
  if (items.length <= 1) {
    return items.join(``)
  }

  return `${items.slice(0, -1).join(`, `)} and ${items[items.length - 1]}`
}

R.prepare_band = (bn, hash, stim, instant = false) => {
  // Guard against double clicks creating duplicate members / songs / synths
  if (R.band_created) {
    return
  }

  R.band_created = true

  let gbn = R.$(`#gen_band_name`)
  R.hash = hash
  R.rng = new Math.seedrandom(R.hash)
  R.country = R.countries[R.get_random_int(0, R.countries.length - 1)]
  R.$(`#country`).textContent = R.country
  R.set_stimulant(stim)
  R.show_members()
  R.$(`#avatar`).setAttribute(`data-jdenticon-value`, R.hash)
  jdenticon()

  let url = `${window.location.origin}${window.location.pathname}?bname=${encodeURIComponent(bn)}&hash=${encodeURIComponent(R.hash)}&stim=${R.stimulant}`
  R.$(`#share_link_input`).value = url
  document.title = `${R.camel(bn)} · Real Enough Records`

  // Set the current location to the share url if protocol is http(s)
  if (window.location.protocol === `http:` || window.location.protocol === `https:`) {
    window.history.replaceState(null, ``, url)
  }

  gbn.textContent = R.camel(bn)
  R.Songs.start()

  let reveal = () => {
    R.$(`#main`).style.display = `none`
    R.$(`#main_2`).style.display = `flex`
    window.scrollTo(0, 0)

    setTimeout(() => {
      R.$(`#content_2`).classList.add(`visible`)
      R.Songs.draw()
    }, 30)
  }

  if (instant) {
    reveal()
    return
  }

  R.$(`#title`).textContent = `Nice.`
  R.$(`#content`).classList.remove(`visible`)
  setTimeout(() => R.$(`#main`).classList.add(`leaving`), 400)
  setTimeout(reveal, 1100)
}

// Old links have no stimulant, so derive one from the hash
R.set_stimulant = (stim) => {
  if (!R.stimulants.includes(stim)) {
    let rng = new Math.seedrandom(`${R.hash}-stimulant`)
    stim = R.stimulants[Math.floor(rng() * R.stimulants.length)]
  }

  R.stimulant = stim
  R.$(`#stim_icon`).src = `img/${stim}.png`
  R.$(`#stim_name`).textContent = stim.charAt(0).toUpperCase() + stim.slice(1)
}

R.get_hash = () => {
  let hash = ``

  for (let i = 0; i < R.hash_length; i++) {
    hash += R.hash_chars[R.get_random_int(0, R.hash_chars.length - 1)]
  }

  return hash
}

R.start_sign = () => {
  let sc = R.$(`#sign_checkbox`)
  let scm = R.$(`#sign_message`)

  sc.checked = false

  sc.addEventListener(`change`, () => {
    if (sc.checked) {
      scm.textContent = `We will click Upload for you!`
      sc.disabled = true
      sc.closest(`.sign_row`).classList.add(`locked`)
    }
  })
}

R.get_random_int = (min, max) => {
  return Math.floor(R.rng() * (max - min + 1) + min)
}

R.show_members = () => {
  let members = R.$(`#members`)
  let n = R.get_random_int(2, 5)
  let names = []

  // Keep this RNG sequence untouched so old share links stay identical
  for (let i = 0; i < n; i++) {
    let name
    let wom = R.get_random_int(0, 1)

    if (wom === 0) {
      name = R.woman_names[R.get_random_int(0, R.woman_names.length - 1)]
    }
    else {
      name = R.man_names[R.get_random_int(0, R.man_names.length - 1)]
    }

    names.push(name)
  }

  // Cosmetic extras use their own RNG so they don't shift anything else
  let role_rng = new Math.seedrandom(`${R.hash}-roles`)
  let roles = R.roles.slice()

  members.innerHTML = ``

  names.forEach((name, i) => {
    let role = roles.splice(Math.floor(role_rng() * roles.length), 1)[0]
    let colors = R.member_colors[Math.floor(role_rng() * R.member_colors.length)]

    let item = document.createElement(`div`)
    item.classList.add(`member`)
    item.style.animationDelay = `${300 + i * 90}ms`

    let avatar = document.createElement(`div`)
    avatar.classList.add(`member_avatar`)
    avatar.style.background = `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`
    avatar.textContent = R.initials(name)

    let info = document.createElement(`div`)

    let name_el = document.createElement(`div`)
    name_el.classList.add(`member_name`)
    name_el.textContent = name

    let role_el = document.createElement(`div`)
    role_el.classList.add(`member_role`)
    role_el.textContent = role

    info.append(name_el, role_el)
    item.append(avatar, info)
    members.append(item)
  })

  R.$(`#member_count`).textContent = `${n}-piece`
}

R.initials = (name) => {
  return name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(s => s[0].toUpperCase())
    .join(``)
}

R.camel = (text) => {
  return text.toLowerCase()
    .split(` `)
    .map((s) => s.charAt(0).toUpperCase() + s.substring(1))
    .join(` `)
}
