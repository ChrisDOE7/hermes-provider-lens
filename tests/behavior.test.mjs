import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

function atom(value) {
  const listeners = new Set()
  return {
    get: () => value,
    set(v) { value = v; for (const f of [...listeners]) f(v) },
    listen(f) { listeners.add(f); return () => listeners.delete(f) }
  }
}

const PROVIDERS = [
  { slug: 'nous', name: 'Nous Portal' },
  { slug: 'xai-oauth', name: 'xAI Grok' }
]

function harness({ provider = 'nous', model = 'deepseek/deepseek-v4.1-flash-1017', providers = PROVIDERS } = {}) {
  const state = Object.fromEntries(Object.entries({
    focusedSessionId: 's1',
    focusedStoredSessionId: 'stored1',
    focusedSessionOwner: { connectionId: 'c1', profile: 'default' },
    focusedSessionProfile: 'default',
    gateway: 'open',
    busy: false
  }).map(([k, v]) => [k, atom(v)]))
  const events = new Map()
  const registrations = []
  const disposers = []
  const notices = []
  const os = []
  const values = new Map()
  const calls = []
  let request = async () => ({ provider, model, providers })
  let routes = connectionId => [{ connectionId, profile: 'default', targetProfile: 'default', mode: 'local' }]
  const host = {
    state,
    profileRoutes: async connectionId => routes(connectionId),
    requestProfile: (...args) => {
      calls.push(args)
      if (!args[0]?.targetProfile) return Promise.reject(Error('Profile route must include targetProfile'))
      return request(...args.slice(1))
    },
    notify: v => notices.push(v)
  }
  const ctx = {
    register: r => { registrations.push(r); return () => {} },
    onEvent(type, fn) {
      if (!events.has(type)) events.set(type, new Set())
      events.get(type).add(fn)
      const off = () => events.get(type).delete(fn)
      disposers.push(off)
      return off
    },
    onDispose: fn => disposers.push(fn),
    storage: { get: (k, d) => (values.has(k) ? values.get(k) : d), set: (k, v) => values.set(k, v) },
    os: { notify: v => { os.push(v); return Promise.resolve(true) } }
  }
  const sdk = {
    host, atom, useValue: a => a.get(),
    STATUSBAR_AREAS: { right: 'statusBar.right' },
    Popover: 'Popover', PopoverTrigger: 'PopoverTrigger', PopoverContent: 'PopoverContent',
    Tip: 'Tip', Switch: 'Switch'
  }
  const jsx = (type, props) => ({ type, props: props || {} })
  let now = 0
  let serial = 0
  const timers = new Map()
  const clock = {
    setTimeout(fn, ms) { const id = ++serial; timers.set(id, { fn, at: now + ms }); return id },
    clearTimeout(id) { timers.delete(id) },
    setInterval(fn, ms) { const id = ++serial; timers.set(id, { fn, at: now + ms, every: ms }); return id },
    clearInterval(id) { timers.delete(id) },
    advance(ms) {
      now += ms
      for (const [id, timer] of [...timers]) if (timer.at <= now) {
        if (timer.every) timers.set(id, { ...timer, at: now + timer.every }); else timers.delete(id)
        timer.fn()
      }
    },
    get size() { return timers.size }
  }
  return {
    state, ctx, sdk, jsx, clock, registrations, notices, os, values, calls,
    setRequest: f => { request = f },
    setRoutes: f => { routes = f },
    emit(type, payload, extra = {}) {
      for (const f of events.get(type) || []) {
        f({ type, session_id: 's1', connectionId: 'c1', profile: 'default', payload, ...extra })
      }
    },
    dispose() { disposers.forEach(f => f()) }
  }
}

async function load(h) {
  const code = await readFile(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
  const context = vm.createContext({ ...h.browser, setTimeout: h.clock.setTimeout, clearTimeout: h.clock.clearTimeout, setInterval: h.clock.setInterval, clearInterval: h.clock.clearInterval, Date, console, Promise })
  const mod = new vm.SourceTextModule(code, { context, identifier: 'plugin.js' })
  await mod.link(spec => {
    const values = spec === '@hermes/plugin-sdk' ? h.sdk
      : spec === 'react/jsx-runtime' ? { jsx: h.jsx, jsxs: h.jsx } : {}
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [k, v] of Object.entries(values)) this.setExport(k, v)
    }, { context })
  })
  await mod.evaluate()
  return mod.namespace.default
}

const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve)) }
const turn = (generation = 2, seq = 20) => ({ authority_epoch: 1, execution_generation: generation, admission_id: `turn-${generation}`, seq })
const boot = async (opts) => {
  const h = harness(opts)
  const plugin = await load(h)
  plugin.register(h.ctx)
  await settle()
  return h
}
function norm(node) {
  if (!node || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(norm)
  if (typeof node.type === 'function') return norm(node.type(node.props || {}))
  return { ...node, props: { ...node.props, children: norm(node.props?.children) } }
}
function nodes(node) {
  if (!node || typeof node !== 'object') return []
  if (Array.isArray(node)) return node.flatMap(nodes)
  return [node, ...nodes(node.props?.children)]
}
function tree(h) {
  return norm(h.registrations[0].data.detail)
}
function panel(h) {
  return norm(h.registrations[0].data.menuContent())
}
function tipText(h) {
  return text(norm(h.registrations[0].data.title))
}
function text(node) {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node !== 'object') return String(node)
  if (Array.isArray(node)) return node.map(text).join(' ')
  return text(node.props?.children)
}
const shown = h => text(tree(h))
const details = h => text(panel(h))
const control = (h, label) => nodes(panel(h)).find(n => n.props?.['aria-label'] === label)
// A segmented setting is a labelled group wrapping the app's SegmentedControl.
const segments = (h, label) => {
  const group = control(h, label)
  if (!group) return undefined
  const buttons = nodes(group).filter(n => n.type === 'button')
  const pressed = buttons.find(b => b.props['aria-pressed'])
  return { group, buttons, props: {
    options: buttons.map(b => ({ id: b.props['data-choice'], label: text(b) })),
    value: pressed?.props['data-choice'],
    disabled: buttons.every(b => b.props.disabled),
    onChange: id => buttons.find(b => b.props['data-choice'] === id).props.onClick()
  } }
}
const RUNTIME = provider => ({ provider, lazy: false, desktop_protocol: 'hermes-gateway-v1', running: false, revision: 7, model: 'same-model' })

test('registers a data status-bar item on the right with the Routing icon', async () => {
  const h = await boot()
  assert.equal(h.registrations[0].area, 'statusBar.right')
  assert.equal(h.registrations[0].data.variant, 'menu')
  assert.equal(typeof h.registrations[0].data.menuContent, 'function')
  assert.ok(nodes(tree(h)).some(n => n.type === 'svg' && n.props['aria-hidden'] === true))
  h.dispose()
})

test('a verified runtime event is the only thing shown as the observed provider', async () => {
  const h = await boot()
  // The snapshot is a selection, never the observed runtime. Its status lives in the tooltip.
  assert.equal(shown(h).trim(), 'Nous')
  assert.match(tipText(h), /Selected route: Nous Portal/)
  assert.doesNotMatch(tipText(h), /\bnous\b/)
  assert.match(tipText(h), /Runtime not confirmed/)
  assert.doesNotMatch(tipText(h), /Confirmed by the running agent/)
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  assert.match(shown(h), /Nous/)
  assert.doesNotMatch(details(h), /Observed runtime:/)
  assert.match(tipText(h), /Provider: Nous Portal Confirmed by the running agent\./)
  h.dispose()
})

test('an unverified selection is never presented as the active provider', async () => {
  const h = await boot()
  h.emit('session.info', { provider: 'xai-oauth', running: true, revision: 3 })
  await settle()
  assert.doesNotMatch(details(h), /Observed runtime: xAI/)
  assert.doesNotMatch(tipText(h), /Confirmed by the running agent/)
  h.dispose()
})

test('a same-model provider change is confirmed once and labelled as a change, not a fallback', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  h.emit('session.info', { ...RUNTIME('xai-oauth'), revision: 8 })
  await settle()
  assert.match(shown(h), /xAI/)
  assert.match(tipText(h), /Provider: xAI Grok Confirmed by the running agent\./)
  assert.doesNotMatch(tipText(h), /xai-oauth/)
  assert.equal(h.notices.length, 1)
  assert.equal(h.notices[0].title, 'Now using xAI (sub)')
  assert.equal(h.notices[0].message, 'Switched from Nous.')
  assert.equal(h.notices[0].icon, 'arrow-swap')
  assert.doesNotMatch(h.notices[0].title, /fallback/i)
  assert.equal(h.notices[0].kind, 'info')
  h.dispose()
})

test('an unmapped provider uses Hermes catalog name for its exact slug, never a model or another row', async () => {
  const providers = [...PROVIDERS, { slug: 'openai', name: 'OpenAI' }, { slug: 'groq', name: 'Groq', models: ['openai/gpt-oss'] }]
  const h = await boot({ providers })
  h.emit('session.info', RUNTIME('openai'))
  await settle()
  assert.equal(shown(h).trim(), 'OpenAI')
  assert.match(tipText(h), /Provider: OpenAI/)
  // A payer-map entry still wins over the catalog's wording.
  h.emit('session.info', { ...RUNTIME('nous'), revision: 8 })
  await settle()
  assert.equal(shown(h).trim(), 'Nous')
  // No catalog row for this slug: say so instead of borrowing a name.
  h.emit('session.info', { ...RUNTIME('together'), revision: 9 })
  await settle()
  assert.equal(shown(h).trim(), 'Unknown provider: together')
  h.dispose()
})

test('the catalog names are dropped when the focused chat changes', async () => {
  const h = await boot({ providers: [{ slug: 'openai', name: 'OpenAI' }] })
  h.setRequest(async () => ({ provider: 'openai', model: 'm', providers: [] }))
  h.state.focusedSessionId.set('s2')
  await settle()
  assert.equal(shown(h).trim(), 'Unknown provider: openai')
  h.dispose()
})

test('the chip changes before the browser delivers the neutral popup', async () => {
  const h = harness()
  h.browser = { requestAnimationFrame: f => h.clock.setTimeout(f, 16), cancelAnimationFrame: h.clock.clearTimeout }
  ;(await load(h)).register(h.ctx)
  await settle()
  h.emit('session.info', RUNTIME('nous'))
  h.emit('message.start', {}, turn())
  h.emit('session.usage', { provider: 'xai-oauth', api_calls: 1 }, turn(2, 21))
  assert.equal(shown(h).trim(), 'xAI (sub)')
  assert.equal(h.notices.length, 0)
  h.clock.advance(16)
  assert.equal(h.notices.length, 0)
  h.clock.advance(16)
  assert.deepEqual(h.notices.map(n => n.title), ['Now using xAI (sub)'])
  h.clock.advance(300)
  assert.equal(h.notices.length, 1)
  h.dispose()
})

test('a provider is observed from the active turn before its reply settles', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  h.setRequest(async method => method === 'session.info' ? RUNTIME('xai-oauth') : { provider: 'nous' })
  h.emit('message.start', {}, turn())
  assert.doesNotMatch(shown(h), /Nous/)
  assert.equal(h.notices.length, 0)
  h.emit('agent.step', { iteration: 1 }, turn(2, 21))
  await settle()
  assert.match(shown(h), /xAI/)
  assert.deepEqual(h.notices.map(n => n.title), ['Now using xAI (sub)'])
  h.dispose()
})

test('current execution usage confirms the provider; old, replayed and idle usage do not', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  h.emit('message.start', {}, turn())
  h.emit('session.usage', { provider: 'openrouter', api_calls: 4 }, turn(1, 21))
  h.emit('session.usage', { provider: 'openrouter', api_calls: 4 }, { ...turn(2, 22), replayed: true })
  h.emit('session.usage', { provider: 'openrouter', api_calls: 4 })
  assert.match(shown(h), /Provider unknown/)
  h.emit('session.usage', { provider: 'xai-oauth', api_calls: 5 }, turn(2, 23))
  assert.equal(shown(h).trim(), 'xAI (sub)')
  h.emit('session.usage', { provider: 'nous', api_calls: 4 }, turn(2, 22))
  assert.equal(shown(h).trim(), 'xAI (sub)')
  assert.deepEqual(h.notices.map(n => n.title), ['Now using xAI (sub)'])
  h.dispose()
})

test('a late fallback from a finished turn cannot change the chip or alert again', async () => {
  const h = await boot()
  h.emit('message.start', {}, turn())
  h.emit('session.usage', { provider: 'xai-oauth', api_calls: 1 }, turn(2, 21))
  h.emit('message.complete', {}, turn(2, 22))
  h.emit('status.update', { kind: 'fallback', text: 'Old fallback' }, turn(2, 23))
  assert.equal(shown(h).trim(), 'xAI (sub)')
  assert.equal(h.notices.length, 0)
  h.dispose()
})

test('a prior runtime read cannot overwrite a newer usage event', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  let release
  h.setRequest(async method => method === 'session.info' ? new Promise(resolve => { release = resolve }) : { provider: 'nous' })
  h.emit('message.start', {}, turn())
  h.emit('agent.step', { iteration: 1 }, turn(2, 21))
  await settle()
  h.emit('session.usage', { provider: 'xai-oauth', api_calls: 5 }, turn(2, 22))
  release(RUNTIME('nous'))
  await settle()
  assert.equal(shown(h).trim(), 'xAI (sub)')
  h.dispose()
})

test('a queued pick shows as the next turn while the runtime keeps its provider', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  h.emit('session.info', { provider: 'xai-oauth', running: true, revision: 9 })
  await settle()
  assert.match(shown(h), /Nous/)
  assert.match(details(h), /Next turn → xAI \(sub\) Not yet confirmed/)
  assert.equal(h.notices.length, 0)
  h.dispose()
})

test('a deferred receipt names no provider and says so', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  h.emit('session.updated', { operation: 'model', status: 'deferred', model: 'next-model', revision: 12 })
  await settle()
  assert.match(details(h), /Next turn → Selection changed Provider not reported/)
  h.dispose()
})

test('reported fallback separates the route, quota error and retry timing for display', async () => {
  const h = await boot()
  h.emit('status.update', { kind: 'fallback', text: '⚠️ Model fallback: grok-4.7 via xai-oauth could not respond (billing or quota exhausted: HTTP 402: {"error":"Grok Build usage balance exhausted"}); using deepseek/deepseek-v4.1-flash-1017 via nous. Primary retry eligible in ~59 s; recovery is not guaranteed.' })
  assert.equal(h.notices[0].title, 'Switched to Nous')
  assert.equal(h.notices[0].message, 'xAI (sub) reached its usage limit.')
  assert.equal(h.notices[0].meta, 'Retry in ~59 s')
  assert.equal(h.notices[0].detail, 'grok-4.7 → deepseek/deepseek-v4.1-flash-1017\nGrok Build usage balance exhausted (HTTP 402)')
  assert.equal(h.notices[0].icon, 'arrow-swap')
  assert.equal(h.notices[0].kind, 'warning')
  assert.equal(h.notices[0].accentColor, 'var(--ui-status-warning)')
  assert.doesNotMatch(tipText(h), /Confirmed by the running agent/)
  h.dispose()
})

test('the older "unavailable" fallback wording (Hermes 0.23) gets the same route display', async () => {
  const h = await boot()
  h.emit('status.update', { kind: 'fallback', text: '⚠️ Model fallback: grok-4.7 via xai-oauth unavailable (rate limited); using deepseek/deepseek-v4.1-flash-1017 via nous. Primary retry eligible in ~30 s; recovery is not guaranteed.' })
  assert.equal(h.notices[0].title, 'Switched to Nous')
  assert.equal(h.notices[0].message, 'xAI (sub) is rate-limited.')
  assert.equal(h.notices[0].meta, 'Retry in ~30 s')
  h.dispose()
})

test('fallback without retry timing says it was not reported', async () => {
  const h = await boot()
  h.emit('status.update', { kind: 'fallback', text: 'Model fallback: model-a via xai-oauth could not respond (provider overloaded); using model-b via nous.' })
  assert.equal(h.notices[0].message, 'xAI (sub) is unavailable right now.')
  assert.equal(h.notices[0].meta, 'Retry time not reported')
  h.dispose()
})

test('credential-resolution fallbacks also get a route and short reason', async () => {
  const h = await boot()
  h.emit('status.update', { kind: 'fallback', text: '⚠️ Provider fallback: xai-oauth/grok-4.7 unavailable; using nous/deepseek/deepseek-v4.1-flash-1017 for this response.' })
  assert.equal(h.notices[0].title, 'Switched to Nous')
  assert.equal(h.notices[0].message, 'xAI (sub) is unavailable.')
  assert.equal(h.notices[0].meta, 'Retry time not reported')
  assert.equal(h.notices[0].detail, 'grok-4.7 → deepseek/deepseek-v4.1-flash-1017')
  h.dispose()
})

test('a reported fallback highlights, notifies and never invents a destination', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  h.emit('status.update', { kind: 'fallback', text: 'Model fallback: something; using other-model via openrouter.' })
  await settle()
  assert.match(JSON.stringify(tree(h)), /--ui-status-warning/)
  assert.equal(h.notices.length, 1)
  assert.equal(h.notices[0].title, 'Provider fallback')
  assert.equal(h.notices[0].persistent, true)
  assert.equal(h.notices[0].durationMs, 0)
  assert.equal(h.os.length, 0)
  assert.doesNotMatch(tipText(h), /Confirmed by the running agent/)
  h.dispose()
})

test('text that merely mentions fallback and other sessions never alert', async () => {
  const h = await boot()
  h.emit('status.update', { kind: 'progress', text: 'provider fallback happened' })
  h.emit('status.update', { kind: 'fallback', text: 'x' }, { connectionId: 'other' })
  h.emit('status.update', { kind: 'fallback', text: 'x' }, { session_id: 'other-session' })
  h.emit('status.update', { kind: 'fallback', text: 'x' }, { replayed: true })
  await settle()
  assert.equal(h.notices.length, 0)
  h.dispose()
})

test('highlight respects the configured duration and can be switched off', async () => {
  const h = harness()
  h.values.set('settings', { highlight: true, duration: 30000, popup: 'off', system: false })
  const plugin = await load(h)
  plugin.register(h.ctx)
  await settle()
  h.emit('status.update', { kind: 'fallback', text: 'x' })
  assert.match(JSON.stringify(tree(h)), /--ui-status-warning/)
  h.clock.advance(29999)
  assert.match(JSON.stringify(tree(h)), /--ui-status-warning/)
  h.clock.advance(1)
  assert.doesNotMatch(JSON.stringify(tree(h)), /--ui-status-warning/)
  h.emit('status.update', { kind: 'fallback', text: 'x' })
  control(h, 'Fallback highlight').props.onCheckedChange(false)
  assert.doesNotMatch(JSON.stringify(tree(h)), /--ui-status-warning/)
  assert.equal(h.values.get('settings').highlight, false)
  h.dispose()
  assert.equal(h.clock.size, 0)
})

test('route card: eyebrow and catalog name once (slug on hover), never the model', async () => {
  const h = await boot()
  const rows = nodes(panel(h))
  const name = rows.find(n => n.type === 'div' && n.props.children === 'Nous Portal')
  assert.ok(name, 'catalog name missing')
  assert.equal(name.props.title, 'nous')
  assert.equal(name.props.style.color, 'var(--ui-text-primary)')
  assert.ok(rows.some(n => n.type === 'div' && n.props.children === 'Selected route'))
  // The card names the provider once: no second chip-label line.
  assert.ok(!rows.some(n => n.props?.['data-chip-label']))
  assert.ok(!rows.some(n => n.type === 'Badge'), 'no badge chip')
  assert.doesNotMatch(details(h), /deepseek/)
  h.dispose()
})

test('route card logo: brand colours where the mark has them, no tinted frame', async () => {
  const icon = async provider => {
    const h = await boot({ provider })
    const box = nodes(panel(h)).find(n => n.props?.['data-route-icon'])
    h.dispose()
    return box
  }
  const claude = await icon('claude-subscription-directsdk-experimental')
  assert.equal(claude.props.style.background, undefined)
  assert.equal(claude.props.style.boxShadow, undefined)
  const svg = nodes(claude).find(n => n.type === 'svg')
  assert.equal(svg.props['data-provider-logo'], 'claude')
  assert.equal(svg.props['data-brand-color'], true)
  assert.ok(nodes(svg).some(n => n.type === 'path' && n.props.fill === '#D97757'))
  // Gemini's gradients get plugin-scoped ids that its paths reference.
  const gemini = nodes(await icon('gemini'))
  const ids = gemini.filter(n => n.type === 'linearGradient').map(n => n.props.id)
  assert.ok(ids.length === 3 && ids.every(id => id.startsWith('provider-lens-gemini-')))
  assert.ok(gemini.filter(n => n.type === 'path' && n.props.fill?.startsWith('url(')).every(n => ids.includes(n.props.fill.slice(5, -1))))
  // A black-and-white mark uses the text colour.
  const openai = nodes(await icon('openai-codex'))
  assert.equal(openai.find(n => n.type === 'svg').props.fill, 'currentColor')
  assert.equal(openai.find(n => n.type === 'span').props.style.color, 'var(--ui-text-primary)')
})

test('the duration control is disabled while the highlight is off', async () => {
  const h = await boot()
  assert.equal(segments(h, 'Highlight duration').props.disabled, false)
  control(h, 'Fallback highlight').props.onCheckedChange(false)
  assert.equal(segments(h, 'Highlight duration').props.disabled, true)
  segments(h, 'Highlight duration').props.onChange('300000')
  assert.equal(h.values.get('settings').duration, 60000)
  h.dispose()
})

test('provider menu shows status and settings without explanatory paragraphs', async () => {
  const h = await boot()
  assert.match(details(h), /Selected route\s+Nous Portal/)
  assert.doesNotMatch(details(h), /Observed runtime:/)
  assert.doesNotMatch(details(h), /Observed runtime comes from verified session events|Temporary shows for 5 seconds/)
  for (const name of ['Fallback highlight', 'Highlight duration', 'Fallback popup', 'System notifications']) {
    assert.ok(control(h, name), `missing setting: ${name}`)
  }
  h.dispose()
})

test('fallback runtime and its expiration never replace the selected Hermes provider', async () => {
  const h = await boot()
  h.emit('message.start', {}, turn())
  h.emit('status.update', { kind: 'fallback', text: 'Fallback warning' }, turn(2, 21))
  h.emit('session.usage', { provider: 'xai-oauth' }, turn(2, 22))
  await settle()
  assert.equal(shown(h).trim(), 'xAI (sub)')
  assert.match(details(h), /Selected route\s+Nous Portal/)
  assert.doesNotMatch(details(h), /deepseek\/deepseek-v4\.1-flash-1017/)
  h.clock.advance(120000)
  assert.equal(shown(h).trim(), 'Nous')
  assert.match(tipText(h), /Runtime not confirmed/)
  assert.match(details(h), /Selected route\s+Nous Portal/)
  h.dispose()
})

test('a confirmed Hermes pick updates the provider and ignores an older receipt and snapshot', async () => {
  const h = harness()
  let release
  h.setRequest(() => new Promise(resolve => { release = resolve }))
  ;(await load(h)).register(h.ctx)
  await settle()
  h.emit('session.updated', { operation: 'model', status: 'committed', provider: 'xai-oauth', model: 'grok-4.7', revision: 12 })
  h.emit('session.updated', { operation: 'model', status: 'committed', provider: 'nous', model: 'older', revision: 11 })
  h.emit('session.updated', { operation: 'model', status: 'deferred', provider: 'nous', model: 'queued', revision: 13 })
  release({ provider: 'nous', model: 'stale', providers: PROVIDERS })
  await settle()
  assert.match(details(h), /Selected route\s+xAI Grok/)
  assert.doesNotMatch(details(h), /grok-4\.7/)
  h.dispose()
})

test('the picker name is matched by provider ID, never by model or a different catalog row', async () => {
  const h = await boot({ provider: 'custom:example', model: 'vendor/exact-model', providers: [{ slug: 'different', name: 'Wrong Provider', models: ['vendor/exact-model'] }] })
  assert.match(details(h), /Selected route\s+custom:example/)
  assert.doesNotMatch(details(h), /Wrong Provider|vendor\/exact-model/)
  h.dispose()
})

test('choices are trackless button groups and switches, not native form controls', async () => {
  const h = await boot()
  assert.deepEqual([...segments(h, 'Highlight duration').props.options].map(o => o.id).slice(), ['30000', '60000', '300000'])
  assert.equal(segments(h, 'Highlight duration').props.value, '60000')
  assert.deepEqual([...segments(h, 'Fallback popup').props.options].map(o => o.id).slice(), ['off', 'temporary', 'dismiss'])
  // Labels such as "Until dismissed" stay on one line.
  assert.deepEqual([...segments(h, 'Fallback popup').props.options].map(o => o.label), ['Off', '5 s', 'Until dismissed'])
  assert.equal(control(h, 'Fallback highlight').type, 'Switch')
  assert.equal(control(h, 'System notifications').type, 'Switch')
  assert.ok(!nodes(panel(h)).some(n => ['select', 'input', 'option'].includes(n.type)))
  h.dispose()
})

test('popup and system notification settings are honoured and persisted', async () => {
  const h = await boot()
  assert.equal(segments(h, 'Fallback popup').props.value, 'dismiss')
  segments(h, 'Fallback popup').props.onChange('temporary')
  control(h, 'System notifications').props.onCheckedChange(true)
  h.emit('status.update', { kind: 'fallback', text: 'x' })
  assert.equal(h.notices[0].persistent, false)
  assert.equal(h.notices[0].durationMs, 5000)
  assert.equal(h.os.length, 1)
  assert.equal(h.values.get('settings').popup, 'temporary')
  assert.equal(h.values.get('settings').system, true)
  h.dispose()
})

test('switching focus clears the route immediately and fences the old reply', async () => {
  const h = harness()
  let releaseOld
  h.setRequest((_method, params) => params.session_id === 's1'
    ? new Promise(resolve => { releaseOld = resolve })
    : Promise.resolve({ provider: 'xai-oauth', model: 'm' }))
  const plugin = await load(h)
  plugin.register(h.ctx)
  await settle()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  assert.match(shown(h), /Nous/)
  h.state.focusedSessionId.set('s2')
  assert.match(shown(h), /Provider unknown/)
  releaseOld({ provider: 'nous', model: 'm' })
  await settle()
  // No verified runtime event for the new chat: only the committed selection may show.
  assert.match(details(h), /Selected route\s+xai-oauth/)
  assert.doesNotMatch(details(h), /Observed runtime: xAI/)
  h.dispose()
})

test('a session-list refresh that re-creates the same owner object keeps the confirmed provider', async () => {
  const h = await boot()
  h.emit('message.start', {}, turn())
  h.emit('session.usage', { provider: 'xai-oauth' }, turn(2, 21))
  await settle()
  assert.equal(shown(h).trim(), 'xAI (sub)')
  const reads = h.calls.length
  // Desktop recomputes the owner about every 10 s mid-turn: same content, new object.
  for (let i = 0; i < 5; i++) h.state.focusedSessionOwner.set({ connectionId: 'c1', profile: 'default' })
  h.state.gateway.set('open')
  await settle()
  assert.equal(shown(h).trim(), 'xAI (sub)')
  assert.doesNotMatch(shown(h), /Provider unknown/)
  assert.equal(h.calls.length, reads, 'no re-read for an unchanged owner')
  // The turn is still tracked: its usage keeps confirming the provider.
  h.emit('session.usage', { provider: 'xai-oauth' }, turn(2, 22))
  await settle()
  assert.equal(shown(h).trim(), 'xAI (sub)')
  h.dispose()
})

test('a real owner change still resets the chip', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  h.state.focusedSessionOwner.set({ connectionId: 'c1', profile: 'other' })
  assert.match(shown(h), /Provider unknown/)
  h.dispose()
})

const logoOf = node => nodes(node).find(n => n.type === 'svg')?.props['data-provider-logo'] ?? null

test('the chip shows the provider logo for mapped payers and the routing icon otherwise', async () => {
  const cases = [
    ['claude-subscription-directsdk-experimental', 'claude'], ['anthropic', 'claude'],
    ['openai-codex', 'openai'], ['openai-api', 'openai'], ['xai-oauth', 'xai'], ['xai', 'xai'],
    ['openrouter', 'openrouter'], ['nous', 'nousresearch'], ['gemini', 'gemini'],
    ['alibaba-coding-plan', 'qwen'], ['minimax-cn', 'minimax'], ['deepseek', 'deepseek'],
    ['zai', 'zai'], ['kimi-coding', 'kimi'], ['copilot', 'githubcopilot'],
    ['together', null]
  ]
  for (const [raw, logo] of cases) {
    const h = await boot()
    h.emit('session.info', RUNTIME(raw))
    await settle()
    assert.equal(logoOf(tree(h)), logo, raw)
    assert.ok(nodes(tree(h)).some(n => n.type === 'svg'), `${raw}: an icon is always drawn`)
    h.dispose()
  }
})

test('logos are monochrome: currentColor fill and bare paths only', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('openai-codex'))
  await settle()
  const svg = nodes(tree(h)).find(n => n.type === 'svg')
  assert.equal(svg.props.fill, 'currentColor')
  for (const path of nodes(svg).filter(n => n.type === 'path')) {
    assert.deepEqual(Object.keys(path.props).filter(k => k !== 'children'), ['d'])
  }
  h.dispose()
})

test('no route shows the routing icon, not a logo', async () => {
  const h = await boot()
  h.state.gateway.set('closed')
  assert.match(shown(h), /Provider unknown/)
  assert.equal(logoOf(tree(h)), null)
  h.dispose()
})

test('the route card tile shows the selected provider logo', async () => {
  const h = await boot()
  const tile = nodes(panel(h)).find(n => n.props?.['data-route-icon'])
  assert.equal(logoOf(tile), 'nousresearch')
  h.dispose()
})

test('provider logos can be switched off, persist, and are read back on load', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('openai-codex'))
  await settle()
  assert.equal(control(h, 'Provider logos').type, 'Switch')
  assert.equal(control(h, 'Provider logos').props.checked, true)
  control(h, 'Provider logos').props.onCheckedChange(false)
  assert.equal(logoOf(tree(h)), null)
  assert.equal(h.values.get('settings').logos, false)
  const tile = nodes(panel(h)).find(n => n.props?.['data-route-icon'])
  assert.equal(logoOf(tile), null)
  h.dispose()
  const again = harness()
  again.values.set('settings', { logos: false })
  ;(await load(again)).register(again.ctx)
  await settle()
  again.emit('session.info', RUNTIME('openai-codex'))
  await settle()
  assert.equal(logoOf(tree(again)), null)
  again.dispose()
})

test('the fallback highlight still tints the chip, logo included', async () => {
  const h = await boot()
  h.emit('message.start', {}, turn())
  h.emit('status.update', { kind: 'fallback', text: 'x' }, turn(2, 21))
  // Until the fallback provider is confirmed the chip is amber with no logo.
  assert.equal(tree(h).props.style.color, 'var(--ui-status-warning)')
  assert.equal(logoOf(tree(h)), null)
  h.emit('session.usage', { provider: 'xai-oauth' }, turn(2, 22))
  await settle()
  assert.equal(tree(h).props.style.color, 'var(--ui-status-warning)')
  assert.equal(logoOf(tree(h)), 'xai')
  h.dispose()
})

test('chip style: icon only shows just the logo; the name stays where no logo names the provider', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('openai-codex'))
  await settle()
  assert.equal(segments(h, 'Chip style').props.value, 'full')
  assert.deepEqual([...segments(h, 'Chip style').props.options].map(o => o.label), ['Icon', 'Icon + name'])
  segments(h, 'Chip style').props.onChange('icon')
  assert.equal(h.values.get('settings').chip, 'icon')
  assert.equal(shown(h).trim(), '')
  assert.equal(logoOf(tree(h)), 'openai')
  assert.equal(tree(h).props['aria-label'], 'Provider: ChatGPT (sub)')
  // No logo for this provider: the name stays.
  h.emit('session.info', { ...RUNTIME('together'), revision: 8 })
  await settle()
  assert.equal(shown(h).trim(), 'Unknown provider: together')
  // Logos off: the style control is disabled and the chip shows the name.
  control(h, 'Provider logos').props.onCheckedChange(false)
  assert.equal(segments(h, 'Chip style').props.disabled, true)
  h.emit('session.info', { ...RUNTIME('openai-codex'), revision: 9 })
  await settle()
  assert.equal(shown(h).trim(), 'ChatGPT (sub)')
  h.dispose()
})

test('a saved icon-only chip style is read back on load', async () => {
  const h = harness()
  h.values.set('settings', { chip: 'icon' })
  ;(await load(h)).register(h.ctx)
  await settle()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  assert.equal(shown(h).trim(), '')
  assert.equal(logoOf(tree(h)), 'nousresearch')
  h.dispose()
})

test('the tooltip names the provider by Hermes full name, never by its technical ID', async () => {
  const h = await boot({ provider: 'claude-subscription-directsdk-experimental',
    providers: [{ slug: 'claude-subscription-directsdk-experimental', name: 'Claude Code (subscription)' }] })
  assert.equal(shown(h).trim(), 'Claude Code (sub)')
  assert.match(tipText(h), /^Selected route: Claude Code \(subscription\) Runtime not confirmed\.$/)
  assert.doesNotMatch(tipText(h), /directsdk/)
  // The ID stays reachable on hover over the name in the popover.
  const name = nodes(panel(h)).find(n => n.type === 'div' && n.props.children === 'Claude Code (subscription)')
  assert.equal(name.props.title, 'claude-subscription-directsdk-experimental')
  // Without a catalog name the tooltip falls back to the chip label.
  h.emit('session.info', { ...RUNTIME('deepseek'), revision: 8 })
  await settle()
  assert.match(tipText(h), /^Provider: DeepSeek \(API\) Confirmed by the running agent\./)
  h.dispose()
})

test('compact settings: only the chosen option is filled, small switches, accented group headings', async () => {
  const h = await boot()
  for (const name of ['Chip style', 'Highlight duration', 'Fallback popup']) {
    const { group, buttons } = segments(h, name)
    assert.equal(group.props.style.background, undefined, `${name}: no track`)
    const filled = buttons.filter(b => /bg-\(--ui-bg-tertiary\)/.test(b.props.className))
    assert.equal(filled.length, 1, `${name}: one filled option`)
    assert.equal(filled[0].props['aria-pressed'], true)
  }
  for (const name of ['Provider logos', 'Fallback highlight', 'System notifications']) {
    assert.equal(control(h, name).props.size, 'xs')
  }
  const headings = nodes(panel(h)).filter(n => n.type === 'div' && ['Display', 'When a fallback happens'].includes(n.props.children))
  assert.equal(headings.length, 2)
  for (const hd of headings) assert.match(hd.props.style.color, /--ui-accent/)
  // Choosing the active option again is a no-op.
  segments(h, 'Fallback popup').props.onChange('dismiss')
  assert.equal(h.values.get('settings'), undefined)
  h.dispose()
})

const CLAUDE = 'claude-subscription-directsdk-experimental'
const WINDOWS = [
  { label: 'Current session', used_percent: 83, resets_at: '2026-12-21T00:30:00+00:00', scope: 'account' },
  { label: 'Current week', used_percent: 19, resets_at: '2026-12-26T11:00:00+00:00', scope: 'account' },
  { label: 'Opus weekly', used_percent: 50, scope: 'model' }
]
const quota = h => nodes(panel(h)).find(n => n.props?.['data-quota'])
const bars = h => nodes(quota(h)).filter(n => n.props?.['data-window']).map(n => [n.props['data-window'], text(n).replace(/\s+/g, '')])

test('route card shows remaining subscription quota as two bars, account windows only', async () => {
  const h = await boot({ provider: CLAUDE, providers: [{ slug: CLAUDE, name: 'Claude Code (subscription)', usage: { windows: WINDOWS } }] })
  assert.ok(quota(h), 'quota block missing')
  assert.match(text(quota(h)), /^Remaining/)
  assert.deepEqual(bars(h), [['5h', '5h17%'], ['Week', 'Week81%']])
  const fills = nodes(quota(h)).filter(n => n.props?.['data-bar'] !== undefined).map(n => n.props.style.width)
  assert.deepEqual(fills, ['17%', '81%'])
  // Low remaining turns amber. Hovering shows only the reset, in the app's
  // own tooltip after 100 ms (no native title, no repeated percentage).
  const five = nodes(quota(h)).find(n => n.props?.['data-window'] === '5h')
  assert.equal(five.props.title, undefined)
  assert.match(five.props['data-tip'], /^Resets (in |now|\w{2,4}\.? )/)
  assert.doesNotMatch(five.props['data-tip'], /%|profile/)
  const tip = nodes(quota(h)).find(n => n.type === 'Tip' && n.props.label === five.props['data-tip'])
  assert.ok(tip, 'app tooltip missing')
  assert.equal(tip.props.delayDuration, 100)
  h.dispose()
  const low = await boot({ provider: CLAUDE, providers: [{ slug: CLAUDE, name: 'C', usage: { windows: [{ label: 'Session', used_percent: 90, scope: 'account' }] } }] })
  assert.ok(nodes(quota(low)).some(n => n.props?.style?.background === 'var(--ui-status-warning)'))
  low.dispose()
})

test('no quota block for API keys, credential pools or missing usage', async () => {
  for (const row of [
    { slug: 'openrouter', name: 'OpenRouter' },
    { slug: 'xai-oauth', name: 'xAI', usage: { accounts: [{ id: 'a', windows: [{ label: 'Session', used_percent: 10 }], state: 'ready' }] } },
    { slug: CLAUDE, name: 'C', usage: { windows: [] } }
  ]) {
    const h = await boot({ provider: row.slug, providers: [row] })
    assert.equal(quota(h), undefined, row.slug)
    h.dispose()
  }
})

test('quota is re-read after a turn ends (throttled), without touching the selection', async () => {
  const h = await boot({ provider: CLAUDE, providers: [{ slug: CLAUDE, name: 'C', usage: { windows: WINDOWS } }] })
  h.setRequest(async () => ({ provider: 'nous', providers: [{ slug: CLAUDE, name: 'C', usage: { windows: [{ label: 'Session', used_percent: 95, scope: 'account' }] } }] }))
  h.emit('message.start', {}, turn())
  h.emit('message.complete', {}, turn(2, 21))
  await settle()
  assert.deepEqual(bars(h), [['5h', '5h5%']])
  assert.match(details(h), /Selected route\s+C/, 'selection unchanged')
  h.dispose()
})

// Hermes withholds the chat's own reading where it cannot prove the chat's
// login (plugin providers such as Claude Code): the chat read has no usage.
const split = (chatRow, profileRow) => async (method, params) => method === 'session.info'
  ? RUNTIME(CLAUDE)
  : { provider: CLAUDE, providers: [params?.session_id ? chatRow : profileRow] }

test('no chat reading: the profile reading stands in', async () => {
  const h = harness({ provider: CLAUDE })
  h.setRequest(split({ slug: CLAUDE, name: 'C', usage: null }, { slug: CLAUDE, name: 'C', usage: { windows: WINDOWS } }))
  ;(await load(h)).register(h.ctx)
  await settle(); await settle()
  assert.deepEqual(bars(h), [['5h', '5h17%'], ['Week', 'Week81%']])
  const five = nodes(quota(h)).find(n => n.props?.['data-window'] === '5h')
  assert.doesNotMatch(five.props['data-tip'], /profile/)
  // Both reads were made: with and without the chat.
  const reads = h.calls.filter(c => c[1] === 'model.options').map(c => Boolean(c[2]?.session_id))
  assert.ok(reads.includes(true) && reads.includes(false))
  h.dispose()
})

test('the chat reading wins over the profile reading when Hermes has it', async () => {
  const h = harness({ provider: CLAUDE })
  h.setRequest(split({ slug: CLAUDE, name: 'C', usage: { windows: [{ label: 'Session', used_percent: 40, scope: 'account' }] } },
    { slug: CLAUDE, name: 'C', usage: { windows: WINDOWS } }))
  ;(await load(h)).register(h.ctx)
  await settle(); await settle()
  assert.deepEqual(bars(h), [['5h', '5h60%']])
  assert.equal(nodes(quota(h)).find(n => n.props?.['data-window']).props['data-tip'], undefined)
  h.dispose()
})

test('several accounts for the provider: no bars, a short hint says why', async () => {
  const pool = { accounts: [{ id: 'a', windows: [{ label: 'Session', used_percent: 10 }] }, { id: 'b', windows: [] }] }
  const h = harness({ provider: CLAUDE })
  h.setRequest(split({ slug: CLAUDE, name: 'C', usage: null }, { slug: CLAUDE, name: 'C', usage: pool }))
  ;(await load(h)).register(h.ctx)
  await settle(); await settle()
  assert.equal(quota(h), undefined)
  const hint = nodes(panel(h)).find(n => n.props?.['data-quota-hint'])
  assert.equal(text(hint), 'Quota hidden · 2 accounts signed in')
  assert.ok(nodes(panel(h)).some(n => n.type === 'Tip' && /can't tell which/.test(n.props.label)))
  h.dispose()
})

test('a last-known reading shows dimmed, its time in the tooltip', async () => {
  const last = { windows: [], last_known: { windows: WINDOWS, as_of: '2026-12-21T07:15:00+00:00', reason: 'rate_limited' } }
  const h = harness({ provider: CLAUDE })
  h.setRequest(split({ slug: CLAUDE, name: 'C', usage: null }, { slug: CLAUDE, name: 'C', usage: last }))
  ;(await load(h)).register(h.ctx)
  await settle(); await settle()
  const five = nodes(quota(h)).find(n => n.props?.['data-window'] === '5h')
  assert.equal(five.props.style.opacity, 0.6)
  assert.match(five.props['data-tip'], / · Last known, \d/)
  h.dispose()
})

test('a fallback onto an API key says it is now billed per token', async () => {
  const h = await boot()
  h.emit('status.update', { kind: 'fallback', text: '⚠️ Model fallback: claude-opus-5-5 via claude-subscription-directsdk-experimental could not respond (HTTP 429: {"error":{"message":"Usage limit reached for this window"}}); using gpt-5.5 via openrouter. Primary retry eligible in ~300 s; recovery is not guaranteed.' })
  assert.equal(h.notices[0].title, 'Switched to OpenRouter (API)')
  assert.equal(h.notices[0].message, 'Claude Code (sub) reached its usage limit.')
  assert.equal(h.notices[0].meta, 'Now billed per token · retry in ~5 min')
  h.dispose()
  const sub = await boot()
  sub.emit('status.update', { kind: 'fallback', text: '⚠️ Model fallback: a via claude-subscription-directsdk-experimental could not respond (timeout); using b via openai-codex.' })
  assert.doesNotMatch(sub.notices[0].meta, /billed/)
  sub.dispose()
})

test('when the primary is confirmed again after a fallback, one "Back on" notice replaces the change notice', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME(CLAUDE))
  await settle()
  h.emit('message.start', {}, turn())
  h.emit('status.update', { kind: 'fallback', text: '⚠️ Model fallback: a via claude-subscription-directsdk-experimental could not respond (rate limited); using b via openai-codex. Primary retry eligible in ~240 s; recovery is not guaranteed.' }, turn(2, 21))
  assert.match(tipText(h), /Fallback from Claude Code \(sub\) · retry in ~4 min/)
  h.emit('session.usage', { provider: 'openai-codex' }, turn(2, 22))
  await settle()
  h.emit('message.complete', {}, turn(2, 23))
  h.emit('message.start', {}, turn(3, 30))
  h.emit('session.usage', { provider: CLAUDE }, turn(3, 31))
  await settle()
  const last = h.notices.at(-1)
  assert.equal(last.title, 'Back on Claude Code (sub)')
  assert.equal(last.kind, 'success')
  assert.equal(last.icon, 'pass')
  assert.ok(!h.notices.some(n => /^Now using/.test(n.title)))
  assert.doesNotMatch(tipText(h), /Fallback from/)
  h.dispose()
})

test('the chip content sits on the status-bar line like its neighbours (top-aligned, not on the SVG baseline)', async () => {
  const h = await boot()
  assert.equal(tree(h).props.style.verticalAlign, 'top')
  h.emit('status.update', { kind: 'fallback', text: 'x' })
  assert.equal(tree(h).props.style.verticalAlign, 'top')
  assert.equal(tree(h).props.style.color, 'var(--ui-status-warning)')
  h.dispose()
})

test('a disconnect shows unknown rather than a stale provider', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  h.state.gateway.set('connecting')
  assert.match(shown(h), /Provider unknown/)
  h.dispose()
})

test('an ambiguous owner route fails closed', async () => {
  const h = harness()
  h.setRoutes(connectionId => [
    { connectionId, profile: 'default', targetProfile: 'default' },
    { connectionId, profile: 'default', targetProfile: 'other' }
  ])
  const plugin = await load(h)
  plugin.register(h.ctx)
  await settle()
  assert.match(shown(h), /Provider unknown/)
  h.dispose()
})

test('a verified route expires instead of claiming the provider forever', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  assert.match(shown(h), /Nous/)
  h.clock.advance(120000)
  assert.doesNotMatch(tipText(h), /Confirmed by the running agent/)
  h.dispose()
})

test('conflicting runtime claims at one revision fail closed', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('nous'))
  await settle()
  h.emit('session.info', { ...RUNTIME('xai-oauth'), revision: 7 })
  await settle()
  assert.doesNotMatch(tipText(h), /Confirmed by the running agent/)
  h.dispose()
})

test('provider labels name known payers and refuse to guess the rest', async () => {
  const cases = [
    ['claude-subscription-directsdk-experimental', '^Claude Code \\(sub\\)$'],
    ['anthropic', 'Claude \\(auth unknown\\)'],
    ['openai-codex', 'ChatGPT \\(sub\\)'],
    ['openai-api', 'OpenAI \\(API\\)'],
    ['xai-oauth', 'xAI \\(sub\\)'],
    ['xai', 'xAI \\(API\\)'],
    ['openrouter', 'OpenRouter \\(API\\)'],
    ['deepseek', 'DeepSeek \\(API\\)'],
    ['alibaba-coding-plan', 'Qwen \\(sub\\)'],
    ['alibaba', 'Qwen \\(API\\)'],
    ['minimax-cn', 'MiniMax \\(API\\)'],
    ['nous', '^Nous$'],
    ['gemini', '^Google$'],
    ['qwen-oauth', '^Qwen$'],
    ['zai', '^Z\\.ai$'],
    ['some-unknown-payer', 'Unknown provider: some-unknown-payer']
  ]
  for (const [raw, expected] of cases) {
    const h = await boot()
    h.emit('session.info', RUNTIME(raw))
    await settle()
    assert.match(shown(h).trim(), new RegExp(expected))
    h.dispose()
  }
})

test('unsafe provider IDs are not rendered into chrome', async () => {
  const h = await boot()
  h.emit('session.info', RUNTIME('evil\u202eevil'))
  await settle()
  assert.doesNotMatch(shown(h), /evil/)
  assert.doesNotMatch(tipText(h), /Confirmed by the running agent/)
  h.dispose()
})

test('unload retires every listener', async () => {
  const h = await boot()
  h.dispose()
  h.emit('status.update', { kind: 'fallback', text: 'x' })
  assert.equal(h.notices.length, 0)
})
