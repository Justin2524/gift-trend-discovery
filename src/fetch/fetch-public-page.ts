import type { SourcePolicy, State } from '../schema'
import { DAY, MAX_BODY_BYTES, policyReason, ROBOTS_TTL, safeUrl, USER_AGENT } from '../config/policy'
import { parseRobots, robotsAllows } from './robots'
import { RateLimit } from './rate-limit'
export const challenge = /captcha|cf-chl-|challenge-platform|verify (?:you are|that you are) human|access denied|enable javascript (?:and cookies|to continue)|安全验证|人机验证|登录后(?:查看|阅读)|请先登录|扫码登录/i
export function retryAfter(value: string | null, now: number) {
  if (!value) return now + DAY
  const time = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value)
  return Number.isFinite(time) ? Math.max(now + DAY, time) : now + DAY
}
export class PublicFetcher {
  metrics = { requestsMade: 0, requestsSkipped: 0, robotsBlocks: 0, http403: 0, http429: 0, pagesParsed: 0 }
  events: { domain: string, reason: string }[] = []
  private stopped = false
  private budget: RateLimit
  constructor(public source: SourcePolicy, private state: State, private fetchFn: typeof fetch = fetch, private now = Date.now, sleep?: (ms: number) => Promise<void>) {
    this.budget = new RateLimit(source.maxRequestsPerRun, source.minimumDelayMs, now, sleep)
  }
  private skip(reason: string) { this.metrics.requestsSkipped++; this.events.push({domain: this.source.domain, reason}); return null }
  private block(reason: string, retry: string | null = null, indefinite = false) {
    this.stopped = true
    this.state.sourceState[this.source.domain] = { ...this.state.sourceState[this.source.domain], blockedUntil: new Date(retryAfter(retry, this.now())).toISOString(), requiresReview: indefinite }
    return this.skip(reason)
  }
  private async request(url: string, robots = false): Promise<any> {
    if (!await this.budget.take()) return this.skip('requestLimit')
    this.metrics.requestsMade++
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 20000)
    try {
      const previous = this.state.cache[url]
      const headers: Record<string,string> = { 'User-Agent': USER_AGENT, Accept: robots ? 'text/plain' : 'text/html' }
      if (!robots && previous?.etag) headers['If-None-Match'] = previous.etag
      if (!robots && previous?.lastModified) headers['If-Modified-Since'] = previous.lastModified
      const response = await this.fetchFn(url, { headers, redirect: 'manual', credentials: 'omit', signal: controller.signal })
      if ([401,403,429].includes(response.status)) {
        if (response.status === 403) this.metrics.http403++
        if (response.status === 429) this.metrics.http429++
        await response.body?.cancel()
        return this.block('sourceBlocked:' + response.status, response.headers.get('retry-after'), response.status !== 429)
      }
      // No redirects, including robots redirects: approval is scoped to the exact host/path.
      if (response.status >= 300 && response.status !== 304 && response.status < 400) { await response.body?.cancel(); return this.block('sourceBlocked:redirect', null, true) }
      if (response.status === 304) { await response.body?.cancel(); return !robots && previous ? { cached: true } : this.skip('cacheMiss304') }
      if (response.status !== 200) { await response.body?.cancel(); return this.skip('httpError:' + response.status) }
      const contentType = response.headers.get('content-type') || ''
      if (!(robots ? /text\/plain/i : /text\/html|application\/xhtml\+xml/i).test(contentType)) { await response.body?.cancel(); return this.skip('unsupportedContentType') }
      if (Number(response.headers.get('content-length')) > MAX_BODY_BYTES) { await response.body?.cancel(); return this.skip('responseTooLarge') }
      const reader = response.body?.getReader()
      if (!reader) return this.skip('emptyBody')
      let size = 0
      const chunks: Uint8Array[] = []
      while (true) {
        const {done, value} = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_BODY_BYTES) { await reader.cancel(); return this.skip('responseTooLarge') }
        chunks.push(value)
      }
      const body = Buffer.concat(chunks).toString('utf8')
      if (challenge.test(body)) return this.block('sourceBlocked:challenge', null, true)
      // Validator values are opaque, short, and never treated as HTML or logged.
      const validator = (v: string | null) => v && v.length <= 160 && !/[\r\n@]/.test(v) ? v : null
      return { body, etag: validator(response.headers.get('etag')), lastModified: validator(response.headers.get('last-modified')) }
    } catch { return this.block('sourceBlocked:networkOrTimeout') }
    finally { clearTimeout(timeout) }
  }
  async checkRobots(): Promise<any> {
    const reason = policyReason(this.source)
    if (reason) return this.skip(reason)
    const s = this.state.sourceState[this.source.domain] || {}
    if (this.stopped || s.requiresReview || Date.parse(s.blockedUntil) > this.now()) return this.skip('sourceBlocked')
    if (!s.robots || this.now() - Date.parse(s.robotsAt) >= ROBOTS_TTL || !Number.isFinite(Date.parse(s.robotsAt))) {
      const result = await this.request('https://' + this.source.domain + '/robots.txt', true)
      if (result && /<html|<!doctype/i.test(result.body)) { this.stopped = true; return this.skip('robotsInvalid') }
      if (!result) { this.stopped = true; return this.skip('robotsUnavailable') }
      s.robots = parseRobots(result.body); s.robotsAt = new Date(this.now()).toISOString()
      this.state.sourceState[this.source.domain] = s
    }
    this.budget.delay = Math.max(this.source.minimumDelayMs, s.robots.delay)
    return s.robots
  }
  async page(url: string): Promise<any> {
    if (!safeUrl(url, this.source)) return this.skip('unsafeUrl')
    const robots = await this.checkRobots()
    if (!robots) return null
    if (!robotsAllows(robots, url)) { this.metrics.robotsBlocks++; return this.skip('blockedByRobots') }
    // An excessive crawl-delay should not hold a daily LaunchAgent indefinitely.
    if (this.budget.delay > 60000) return this.skip('crawlDelayRequiresReview')
    return this.request(url)
  }
}
