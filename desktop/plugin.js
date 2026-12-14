// Provider Lens — Hermes Desktop plugin (MIT). Plain ESM, no build step:
// imports only @hermes/plugin-sdk and react/jsx-runtime.
import { STATUSBAR_AREAS, host, atom, useValue, Badge, SegmentedControl, Switch, Tip } from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

const UNKNOWN = 'Provider unknown'
// Only IDs we can name without guessing. Anything else renders its raw ID as
// unknown; a vendor is never inferred from the model name.
const LABELS = {
  // Subscription logins: the ID itself says the plan pays.
  'claude-subscription-directsdk-experimental': 'Claude (sub)',
  'openai-codex': 'ChatGPT (sub)',
  'xai-oauth': 'xAI (sub)',
  'alibaba-coding-plan': 'Qwen (sub)',
  copilot: 'Copilot (sub)',
  // API keys: billed per token.
  'openai-api': 'OpenAI (API)',
  xai: 'xAI (API)',
  openrouter: 'OpenRouter (API)',
  deepseek: 'DeepSeek (API)',
  alibaba: 'Qwen (API)',
  qwen: 'Qwen (API)',
  minimax: 'MiniMax (API)',
  'minimax-cn': 'MiniMax (API)',
  // One ID, either kind of login: no suffix rather than a guess.
  anthropic: 'Claude (auth unknown)',
  nous: 'Nous',
  gemini: 'Google',
  'google-gemini': 'Google',
  'qwen-oauth': 'Qwen',
  'alibaba-token-plan': 'Qwen',
  'minimax-oauth': 'MiniMax',
  zai: 'Z.ai',
  kimi: 'Kimi',
  'kimi-coding': 'Kimi',
  'kimi-for-coding': 'Kimi'
}

function validId(raw) {
  return typeof raw === 'string' && raw.length > 0 && raw.length <= 160 && raw.trim().length > 0
    && !/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(raw)
}
// The payer map wins; otherwise Hermes' own catalog name for that exact slug
// (the native model picker's label); otherwise the raw ID, marked unknown.
function label(raw, names) {
  if (!validId(raw)) return UNKNOWN
  const key = raw.trim().toLowerCase()
  if (Object.prototype.hasOwnProperty.call(LABELS, key)) return LABELS[key]
  const named = names && Object.prototype.hasOwnProperty.call(names, raw) ? names[raw] : null
  return validId(named) ? named.trim() : `Unknown provider: ${raw.trim()}`
}

// Translate only the gateway's known diagnostic wording for presentation.
// This result never enters the provider state machine.
function fallbackCopy(raw, names) {
  const text = typeof raw === 'string' ? raw.trim().slice(0, 1000) : ''
  const accentColor = 'var(--ui-status-warning)'
  const match = /^(?:⚠\uFE0F?\s*)?Model fallback: (\S+) via (\S+) (?:could not respond|unavailable) \((.+)\); using (\S+) via (\S+)\.(?: Primary retry eligible in ~(\d+) s; recovery is not guaranteed\.)?$/s.exec(text)
  if (!match) {
    const setup = /^(?:⚠\uFE0F?\s*)?Provider fallback: ([^/\s]+)\/(\S+) unavailable; using ([^/\s]+)\/(\S+) for this response\.$/.exec(text)
    if (setup) {
      const [, fromProvider, fromModel, toProvider, toModel] = setup
      return {
        title: `[${label(fromProvider, names)}] ${fromModel} → [${label(toProvider, names)}] ${toModel}`,
        message: 'Fallback · Primary provider unavailable', meta: 'Primary retry: not reported', accentColor
      }
    }
    return { title: 'Provider fallback', message: text || 'Hermes reported a fallback for this chat.', accentColor }
  }
  const [, fromModel, fromProvider, reason, toModel, toProvider, retrySeconds] = match
  const http = /(?:^|:\s*)HTTP (\d{3}):\s*(\{.*\})$/s.exec(reason)
  let summary = reason
  if (http) {
    try {
      const details = JSON.parse(http[2])
      const error = typeof details?.error === 'string' ? details.error : details?.error?.message ?? details?.message
      if (typeof error === 'string' && error.trim()) summary = `${error.trim()} (HTTP ${http[1]})`
    } catch { /* retain the diagnostic as reported */ }
  }
  return {
    title: `[${label(fromProvider, names)}] ${fromModel} → [${label(toProvider, names)}] ${toModel}`,
    message: `Fallback · ${summary.replace(/\s+/g, ' ')}`,
    meta: retrySeconds === undefined ? 'Primary retry: not reported' : `Primary retry eligible in ~${retrySeconds} s · recovery not guaranteed`,
    accentColor
  }
}

/* Module-scope atoms: the status-bar item is DATA chrome (icon/detail/title/
 * menuContent), so its label, its tooltip and its popover read one live state. */
const emptyState = () => ({ observed: null, committed: null, selected: null, next: null, queued: false, highlight: false, names: {} })
const $state = atom(emptyState())
const $settings = atom({ highlight: true, duration: 60000, popup: 'dismiss', system: false })

const ROUTING_ICON = jsxs('svg', {
  'aria-hidden': true, width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
  children: [
    jsx('circle', { cx: 6, cy: 19, r: 3 }),
    jsx('path', { d: 'M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15' }),
    jsx('path', { d: 'm18 2 3 3-3 3' })
  ]
}, 'routing')

/* Chip body: icon + one provider. DATA chrome renders `icon` and `detail` in
 * separate slots, so both live inside `detail` to share one colour (amber on a
 * fallback highlight). */
function ChipDetail() {
  const data = useValue($state)
  const options = useValue($settings)
  const shown = label(data.observed || data.committed, data.names)
  const color = data.highlight && options.highlight ? 'var(--ui-status-warning)'
    : data.observed ? undefined : 'var(--ui-text-tertiary)'
  return jsxs('span', {
    'aria-label': data.observed ? `Provider: ${shown}`
      : data.committed ? `Selected provider: ${shown}. Runtime not confirmed.` : UNKNOWN,
    className: 'inline-flex min-w-0 items-center gap-1',
    style: color ? { color } : undefined,
    children: [ROUTING_ICON, jsx('span', { className: 'truncate', children: shown })]
  })
}

function BarTip() {
  const data = useValue($state)
  const name = id => label(id, data.names)
  const lines = [data.observed
    ? `Provider: ${name(data.observed)} · ${data.observed} · Observed runtime`
    : data.committed
      ? `Selected route: ${name(data.committed)} · ${data.committed}`
      : UNKNOWN]
  if (!data.observed && data.committed) lines.push('Runtime not confirmed.')
  if (data.next && data.next !== data.observed) lines.push(`Next turn: ${name(data.next)} (not yet confirmed)`)
  if (data.queued && !data.next) lines.push('Next turn: selection changed (provider not reported)')
  if (data.observed && data.committed && data.committed !== data.observed) lines.push(`Selected route: ${name(data.committed)} · ${data.committed}`)
  return jsx('div', { children: lines.map(line => jsx('div', { children: line }, line)) })
}

/* ── Settings popover ───────────────────────────────────────────────────────
 * Route card on top (the selected route, catalog name first), then one group
 * of fallback-alert settings built from the app's own controls. Qualifiers
 * live in hover tips, not in paragraphs. */
const WARNING = 'var(--ui-status-warning)'
const EYEBROW = {
  fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.05em',
  textTransform: 'uppercase', color: 'var(--ui-text-tertiary)'
}
const DURATIONS = [['30000', '30 s'], ['60000', '1 min'], ['300000', '5 min']]
const POPUPS = [['off', 'Off'], ['temporary', '5 s'], ['dismiss', 'Until dismissed']]

function shortLabel(raw) {
  if (!validId(raw)) return null
  const key = raw.trim().toLowerCase()
  return Object.prototype.hasOwnProperty.call(LABELS, key) ? LABELS[key] : null
}

function RouteCard({ data, alert }) {
  const { selected } = data
  const slug = selected?.provider || null
  const name = selected?.name || slug || 'Not available'
  const chip = shortLabel(slug)
  const tone = alert ? WARNING : 'var(--ui-accent)'
  return jsxs('div', {
    style: { display: 'flex', alignItems: 'center', gap: '0.75rem' },
    children: [
      jsx('div', {
        'aria-hidden': true,
        style: {
          display: 'grid', placeItems: 'center', flex: '0 0 auto', width: '2.25rem', height: '2.25rem',
          borderRadius: '0.5rem', color: tone,
          background: `color-mix(in srgb, ${tone} 14%, transparent)`,
          boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${tone} 28%, transparent)`
        },
        children: ROUTING_ICON
      }),
      jsxs('div', {
        style: { minWidth: 0, flex: '1 1 auto' },
        children: [
          jsx('div', { style: EYEBROW, children: 'Selected route' }),
          jsx('div', {
            title: slug && slug !== name ? slug : undefined,
            style: {
              marginTop: '0.125rem', color: selected ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)',
              fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.3, overflowWrap: 'anywhere'
            },
            children: name
          }),
          chip && jsx('div', {
            style: { marginTop: '0.375rem', display: 'flex' },
            children: jsx(Badge, { variant: alert ? 'warn' : 'muted', children: alert ? `${chip} · fallback` : chip })
          })
        ]
      })
    ]
  })
}

function NextTurn({ data }) {
  const value = data.next && data.next !== data.observed ? label(data.next, data.names)
    : data.queued && !data.next ? 'Selection changed' : null
  if (!value) return null
  const hint = data.next ? 'Not yet confirmed' : 'Provider not reported'
  return jsxs('div', {
    style: {
      display: 'flex', alignItems: 'baseline', gap: '0.5rem', padding: '0.4rem 0.6rem',
      borderRadius: '0.375rem', background: 'var(--ui-bg-tertiary)', fontSize: '0.75rem'
    },
    children: [
      jsx('span', { style: { color: 'var(--ui-text-secondary)', flex: '0 0 auto' }, children: 'Next turn →' }),
      jsx('span', { style: { color: 'var(--ui-text-primary)', fontWeight: 500, minWidth: 0, overflowWrap: 'anywhere' }, children: value }),
      jsx('span', { style: { marginLeft: 'auto', color: 'var(--ui-text-tertiary)', flex: '0 0 auto' }, children: hint })
    ]
  })
}

function Setting({ title, tip, dim, children }) {
  const text = jsx('span', {
    style: { color: dim ? 'var(--ui-text-tertiary)' : 'var(--ui-text-primary)', cursor: tip ? 'help' : undefined },
    children: title
  })
  return jsxs('div', {
    style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', minHeight: '2rem', padding: '0.3rem 0' },
    children: [tip ? jsx(Tip, { label: tip, side: 'left', children: text }) : text, children]
  })
}

function Segments({ name, value, choices, change, disabled, fit }) {
  return jsx('div', {
    role: 'group', 'aria-label': name, 'aria-disabled': disabled || undefined,
    children: jsx(SegmentedControl, {
      // Content sizing: each option is as wide as its label, so "Until
      // dismissed" stays on one line and the group fits beside its row label.
      sizing: fit ? 'content' : 'equal', disabled: Boolean(disabled), value,
      options: choices.map(([id, text]) => ({ id, label: text })),
      onChange: id => { if (!disabled) change(id) }
    })
  })
}

function Toggle({ name, checked, change }) {
  return jsx(Switch, { 'aria-label': name, checked, onCheckedChange: on => change(on === true) })
}

function Panel() {
  const data = useValue($state)
  const options = useValue($settings)
  const update = patch => {
    const next = { ...$settings.get(), ...patch }
    $settings.set(next)
    try { storage?.set?.('settings', next) } catch { /* storage unavailable, session-only */ }
    if (patch.highlight === false) {
      clearHighlight()
      $state.set({ ...$state.get(), highlight: false })
    }
  }
  const alert = data.highlight && options.highlight
  return jsxs('div', {
    style: { display: 'grid', gap: '0.75rem', padding: '0.875rem', fontSize: '0.8125rem' },
    children: [
      jsx(RouteCard, { data, alert }),
      jsx(NextTurn, { data }),
      jsx('div', { style: { height: 1, background: 'var(--ui-stroke-secondary)', margin: '0 -0.875rem' } }),
      jsxs('div', { children: [
        jsx('div', { style: { ...EYEBROW, marginBottom: '0.25rem' }, children: 'When a fallback happens' }),
        jsx(Setting, {
          title: 'Highlight chip', tip: 'Tint the status-bar chip amber',
          children: jsx(Toggle, { name: 'Fallback highlight', checked: options.highlight, change: on => update({ highlight: on }) })
        }),
        jsx(Setting, {
          title: 'Highlight for', dim: !options.highlight,
          children: jsx(Segments, {
            name: 'Highlight duration', value: String(options.duration), choices: DURATIONS,
            disabled: !options.highlight, change: v => update({ duration: Number(v) })
          })
        }),
        jsx(Setting, {
          title: 'Popup', tip: 'In-app notice inside Hermes',
          children: jsx(Segments, {
            name: 'Fallback popup', value: options.popup, choices: POPUPS, fit: true,
            change: v => update({ popup: v })
          })
        }),
        jsx(Setting, {
          title: 'System notification', tip: 'Only while Hermes is in the background',
          children: jsx(Toggle, { name: 'System notifications', checked: options.system, change: on => update({ system: on }) })
        })
      ] })
    ]
  })
}

let storage = null
let highlightTimer = null
function clearHighlight() {
  if (highlightTimer !== null) clearTimeout(highlightTimer)
  highlightTimer = null
}

export default {
  id: 'provider-lens',
  name: 'Provider Lens',
  description: 'Status-bar chip naming the provider that serves the focused chat, with fallback alerts.',
  register(ctx) {
    storage = ctx.storage || null
    const saved = (storage?.get?.('settings', {}) || {})
    $settings.set({
      highlight: typeof saved.highlight === 'boolean' ? saved.highlight : true,
      duration: [30000, 60000, 300000].includes(saved.duration) ? saved.duration : 60000,
      popup: ['off', 'temporary', 'dismiss'].includes(saved.popup) ? saved.popup : 'dismiss',
      system: saved.system === true
    })
    $state.set(emptyState())

    let disposed = false
    let generation = 0
    let selectionGeneration = 0
    let snapshotTimer = null
    let observedRevision = -1
    let commitRevision = -1
    let lastObserved = null
    let providerNames = new Map()
    let execution = null
    const retiredEpochs = new Set()

    const stamp = event => {
      const epoch = event.authority_epoch
      const gen = event.execution_generation
      const admission = event.admission_id
      return (Number.isSafeInteger(epoch) || (typeof epoch === 'string' && epoch))
        && Number.isSafeInteger(gen) && gen >= 0 && typeof admission === 'string' && admission
        && Number.isSafeInteger(event.seq) && event.seq > 0
        ? { epoch: String(epoch), gen, admission, seq: event.seq } : null
    }
    const acceptTurnFrame = event => {
      const frame = stamp(event)
      if (!frame || !execution || execution.done || frame.epoch !== execution.epoch
        || frame.gen !== execution.gen || frame.admission !== execution.admission || frame.seq <= execution.seq) return false
      execution.seq = frame.seq
      return true
    }

    const publish = patch => $state.set({ ...$state.get(), ...patch })
    const clearObserved = () => {
      clearTimeout(snapshotTimer)
      snapshotTimer = null
      observedRevision = -1
      lastObserved = null
      publish({ observed: null, next: null, queued: false })
    }
    const clearAll = () => {
      clearObserved()
      providerNames.clear()
      commitRevision = -1
      publish({ committed: null, selected: null, names: {} })
    }
    const selectRoute = provider => publish({ committed: provider, selected: {
      provider, name: providerNames.get(provider) || null
    } })
    const notify = (title, message, presentation = {}, systemTitle = title, kind = 'warning') => {
      const options = $settings.get()
      if (options.popup !== 'off') {
        host.notify({
          kind,
          title,
          message,
          ...presentation,
          // A warning defaults to no expiry; Temporary must say how long.
          persistent: options.popup === 'dismiss',
          durationMs: options.popup === 'dismiss' ? 0 : 5000
        })
      }
      if (options.system && ctx.os?.notify) {
        const body = [systemTitle !== title ? title : '', message, presentation.meta].filter(Boolean).join('\n')
        void ctx.os.notify({ title: systemTitle, body })
      }
    }

    let noticeTimer = null
    let noticeFrame = null
    const clearChangeNotice = () => {
      clearTimeout(noticeTimer)
      if (noticeFrame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(noticeFrame)
      noticeTimer = noticeFrame = null
    }
    const announceChange = (from, to) => {
      clearChangeNotice()
      const deliver = () => {
        clearChangeNotice()
        if (!disposed && $state.get().observed === to) {
          const { names } = $state.get()
        // A plain change is news, not a warning; only a reported fallback is amber.
        notify('Provider change confirmed', `${label(from, names)} → ${label(to, names)}`, {}, 'Provider change confirmed', 'info')
        }
      }
      // Let the status chip paint first. A background window may not get frames.
      if (typeof requestAnimationFrame !== 'function') return deliver()
      noticeTimer = setTimeout(deliver, 250)
      noticeFrame = requestAnimationFrame(() => { noticeFrame = requestAnimationFrame(deliver) })
    }
    const observe = provider => {
      generation++ // Do not let an older runtime read overwrite newer evidence.
      const previous = lastObserved
      lastObserved = provider
      publish({ observed: provider, next: null, queued: false, committed: $state.get().selected?.provider || null })
      clearTimeout(snapshotTimer)
      snapshotTimer = setTimeout(() => {
        lastObserved = null
        publish({ observed: null })
      }, 120000)
      if (previous && previous !== provider) announceChange(previous, provider)
    }

    const owner = () => {
      const o = host.state.focusedSessionOwner?.get()
      const sid = host.state.focusedSessionId?.get()
      if (!o?.connectionId || !o?.profile || !sid || host.state.gateway?.get() !== 'open') return null
      return { connectionId: o.connectionId, profile: o.profile, sessionId: sid }
    }
    const owns = event => {
      const o = owner()
      return Boolean(o && event.session_id === o.sessionId
        && event.connectionId === o.connectionId && event.profile === o.profile)
    }

    // The catalog read is the native picker's hydration source. A confirmed model
    // receipt takes priority; runtime-only observations never replace that selection.
    const snapshot = (runtime = false) => {
      const token = runtime ? ++generation : ++selectionGeneration
      const stale = () => disposed || token !== (runtime ? generation : selectionGeneration)
      const revision = commitRevision
      const o = owner()
      if (!o) return
      Promise.resolve().then(async () => {
        if (typeof host.profileRoutes !== 'function' || typeof host.requestProfile !== 'function') {
          throw new Error('Owner routing unavailable')
        }
        const routes = await host.profileRoutes(o.connectionId)
        const matches = routes.filter(r => r.connectionId === o.connectionId
          && r.profile === o.profile && r.targetProfile)
        if (stale()) return
        if (matches.length !== 1) throw new Error('Owner route unavailable or ambiguous')
        const params = runtime ? { session_id: o.sessionId } : { session_id: o.sessionId, explicit_only: true }
        return host.requestProfile(matches[0], runtime ? 'session.info' : 'model.options', params, 4000)
      }).then(result => {
        if (stale()) return
        if (runtime) {
          if (result?.desktop_protocol === 'hermes-gateway-v1' && result.lazy === false && validId(result.provider)) {
            observe(result.provider)
          }
          return
        }
        for (const row of Array.isArray(result?.providers) ? result.providers : []) {
          if (validId(row?.slug) && validId(row?.name)) {
            providerNames.set(row.slug, row.name.trim() === 'custom' ? 'Custom' : row.name)
          }
        }
        publish({ names: Object.fromEntries(providerNames) })
        const selected = $state.get().selected
        if (revision !== commitRevision && selected) {
          // A late catalog can still name the newer confirmed provider.
          const name = providerNames.get(selected.provider)
          if (name) publish({ selected: { ...selected, name } })
        } else if (validId(result?.provider)) {
          selectRoute(result.provider)
        }
      }).catch(() => {
        if (runtime && !stale()) clearObserved()
      })
    }

    const reset = () => {
      generation++
      selectionGeneration++
      clearChangeNotice()
      execution = null
      retiredEpochs.clear()
      clearHighlight()
      clearAll()
      publish({ highlight: false })
      snapshot()
    }
    // The app recomputes focusedSessionOwner whenever its session list
    // refreshes (about every 10 s during a turn) and hands out a new object
    // with the same content each time. Reset only when the chat, its owner or
    // the socket state really changed, or every refresh blanks the chip and
    // drops the turn's confirmed provider.
    const focusKey = () => {
      const o = host.state.focusedSessionOwner?.get()
      return JSON.stringify([o?.connectionId ?? null, o?.profile ?? null,
        host.state.focusedSessionId?.get() ?? null, host.state.gateway?.get() ?? null])
    }
    let lastFocus = null
    const resetOnFocusChange = () => {
      const key = focusKey()
      if (key === lastFocus) return
      lastFocus = key
      reset()
    }
    const off = ['focusedSessionId', 'focusedSessionOwner', 'gateway']
      .map(key => host.state[key]?.listen?.(resetOnFocusChange)).filter(Boolean)
    ctx.onDispose(() => {
      disposed = true
      generation++
      selectionGeneration++
      clearChangeNotice()
      clearTimeout(snapshotTimer)
      clearHighlight()
      off.forEach(f => f())
    })

    // A reported fallback: the gateway published the switch before the fallback
    // answered. Its text carries no structured route, so it is shown as a
    // status signal and the route is re-read — never parsed for a vendor.
    ctx.onEvent('status.update', event => {
      if (!owns(event) || event.replayed === true || event.payload?.kind !== 'fallback') return
      const options = $settings.get()
      if (execution && (stamp(event) || !execution.done) && !acceptTurnFrame(event)) return
      generation++
      clearChangeNotice()
      clearObserved()
      publish({ committed: null })
      if (execution && !execution.done) execution.read = false
      if (options.highlight) {
        publish({ highlight: true })
        clearHighlight()
        highlightTimer = setTimeout(() => publish({ highlight: false }), options.duration)
      }
      const { title, message, ...presentation } = fallbackCopy(event.payload.text, $state.get().names)
      notify(title, message, presentation, 'Provider fallback')
    })

    // A verified runtime route: a canonical, non-lazy session.info that carries
    // the provider read off the actual agent, fenced by its revision.
    ctx.onEvent('session.info', event => {
      if (!owns(event) || event.replayed === true) return
      const p = event.payload || {}
      const provider = validId(p.provider) ? p.provider : null
      const isRuntime = p.desktop_protocol === 'hermes-gateway-v1' && p.lazy === false
      if (!isRuntime || !provider || !Number.isSafeInteger(p.revision)) {
        if (provider && p.running === true && $state.get().observed && provider !== $state.get().observed) {
          publish({ next: provider })
        }
        return
      }
      if ((stamp(event) || (execution && !execution.done)) && !acceptTurnFrame(event)) return
      if (p.revision < observedRevision) return
      if (p.revision === observedRevision && lastObserved && provider !== lastObserved) {
        // Two different runtime claims at one revision: fail closed, do not invent an order.
        clearObserved()
        return
      }
      observedRevision = p.revision
      observe(provider)
    })

    // A committed model receipt confirms the selection, never the running turn.
    ctx.onEvent('session.updated', event => {
      if (!owns(event) || event.replayed === true) return
      const p = event.payload || {}
      if (p.operation !== 'model') return
      if (p.status === 'refused' || p.status === 'confirmation_required') {
        publish({ next: null, queued: false })
        return
      }
      if (!Number.isSafeInteger(p.revision) || p.revision < 0 || p.revision <= commitRevision) return
      if (p.status === 'deferred') {
        // A deferred receipt is not a committed selection.
        publish({ next: null, queued: Boolean($state.get().observed) })
        return
      }
      if (validId(p.provider)) {
        commitRevision = p.revision
        selectRoute(p.provider)
        const observed = $state.get().observed
        if (observed && observed !== p.provider) publish({ next: p.provider })
      }
    })

    ctx.onEvent('message.start', event => {
      if (!owns(event) || event.replayed === true) return
      const frame = stamp(event)
      if (!frame || retiredEpochs.has(frame.epoch)) return
      if (execution?.epoch === frame.epoch && frame.gen <= execution.gen) return
      if (execution && execution.epoch !== frame.epoch) retiredEpochs.add(execution.epoch)
      execution = { ...frame, read: false, done: false }
      generation++
      clearChangeNotice()
      clearTimeout(snapshotTimer)
      observedRevision = -1
      publish({ observed: null, committed: null, next: null, queued: false })
    })

    const readTurnRoute = event => {
      if (!owns(event) || event.replayed === true || !acceptTurnFrame(event) || execution.read) return
      execution.read = true
      snapshot(true)
    }
    // The agent has been bound by its first step, rather than at message.start (the claim).
    ctx.onEvent('agent.step', readTurnRoute)
    ctx.onEvent('message.delta', event => {
      if (typeof event.payload?.text === 'string' && event.payload.text.length) readTurnRoute(event)
    })
    ctx.onEvent('tool.start', readTurnRoute)
    ctx.onEvent('session.usage', event => {
      if (!owns(event) || event.replayed === true || !validId(event.payload?.provider) || !acceptTurnFrame(event)) return
      execution.read = true
      observe(event.payload.provider)
    })
    for (const type of ['message.complete', 'message.error']) {
      ctx.onEvent(type, event => {
        if (!owns(event) || event.replayed === true || !acceptTurnFrame(event)) return
        execution.done = true
        generation++
        const { observed, selected } = $state.get()
        if (!observed && selected) publish({ committed: selected.provider })
      })
    }

    ctx.register({
      id: 'provider',
      area: STATUSBAR_AREAS.right,
      order: 130,
      data: {
        id: 'provider-lens:provider',
        detail: jsx(ChipDetail, {}),
        variant: 'menu',
        menuAlign: 'end',
        menuClassName: 'w-80 border-(--ui-stroke-secondary) p-0',
        menuContent: () => jsx(Panel, {}),
        title: jsx(BarTip, {}),
        toggleLabel: 'Provider Lens'
      }
    })
    resetOnFocusChange()
  }
}
