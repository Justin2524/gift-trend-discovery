import { USER_AGENT } from '../config/policy'
// RFC 9309 longest user-agent token, merged equal groups, longest rule; Allow wins ties.
export function parseRobots(text: string, agent = USER_AGENT) {
  const groups: { agents: string[], rules: { allow: boolean, path: string }[], delay: number }[] = []
  let group: typeof groups[number] | null = null
  let hasDirectives = false
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = line.replace(/#.*$/, '').trim().match(/^([^:]+):\s*(.*)$/)
    if (!m) continue
    const key = m[1].trim().toLowerCase(), value = m[2].trim()
    if (key === 'user-agent') {
      if (!group || hasDirectives) { group = { agents: [], rules: [], delay: 0 }; groups.push(group); hasDirectives = false }
      group.agents.push(value.toLowerCase()); continue
    }
    if (!group) continue
    hasDirectives = true
    if ((key === 'allow' || key === 'disallow') && value.startsWith('/')) group.rules.push({ allow: key === 'allow', path: value })
    if (key === 'crawl-delay' && /^\d+(\.\d+)?$/.test(value)) group.delay = Math.max(group.delay, Number(value) * 1000)
  }
  const score = (g: typeof groups[number]) => Math.max(-1, ...g.agents.map(a => a === '*' ? 0 : agent.toLowerCase().includes(a) ? a.length : -1))
  const best = Math.max(-1, ...groups.map(score))
  const selected = groups.filter(g => best >= 0 && score(g) === best)
  return { rules: selected.flatMap(g => g.rules), delay: Math.max(0, ...selected.map(g => g.delay)) }
}
function octets(value: string) {
  return value.replace(/[^\x00-\x7F]/gu, c => encodeURIComponent(c)).replace(/%[0-9a-f]{2}/gi, h => {
    const c = String.fromCharCode(parseInt(h.slice(1), 16))
    return /[A-Za-z0-9_.~-]/.test(c) ? c : h.toUpperCase()
  })
}
export function robotsAllows(robots: ReturnType<typeof parseRobots>, url: string): boolean {
  const u = new URL(url), target = octets(u.pathname + u.search)
  let length = -1, allowed = true
  for (const rule of robots.rules) {
    const normalized = octets(rule.path), anchored = normalized.endsWith('$'), body = anchored ? normalized.slice(0,-1) : normalized
    const pattern = '^' + body.split('*').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : '')
    const size = Buffer.byteLength(body.replace(/\*/g, ''))
    if (new RegExp(pattern).test(target) && (size > length || size === length && rule.allow)) { length = size; allowed = rule.allow }
  }
  return allowed
}
