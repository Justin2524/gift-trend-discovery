import type { SourcePolicy } from '../schema'
export const USER_AGENT = 'GiftTrendDiscovery/0.1.0'
export const DAY = 86400000
export const MAX_BODY_BYTES = 1024 * 1024
export const ROBOTS_TTL = 30 * DAY
const forbidden = /(^|\.)(xiaohongshu\.com|douyin\.com|weibo\.com|weibo\.cn|zhihu\.com|taobao\.com|tmall\.com|weixin\.qq\.com|baidu\.com)$/i
export function policyReason(s: SourcePolicy): string | null {
  if (forbidden.test(s.domain) || !['A', 'B'].includes(s.riskLevel) || s.requiresLogin) return 'unsafeSource'
  if (!s.enabled) return 'disabled'
  if (s.automatedAccess !== 'allowed' || !s.termsUrl || !s.termsCheckedAt || !s.approvalNote) return 'termsNotApproved'
  if (!s.robotsCheckedAt || !s.robotsStatus.startsWith('reviewed')) return 'robotsNotReviewed'
  if (!Number.isInteger(s.maxRequestsPerRun) || s.maxRequestsPerRun < 1 || s.maxRequestsPerRun > 30 || s.minimumDelayMs < 5000 || !Number.isFinite(s.minimumDelayMs)) return 'invalidLimits'
  if (!s.paths.length || !s.seeds.length || s.paths.some(p => !p.startsWith('/') || p.includes('..'))) return 'invalidPaths'
  return null
}
export function safeUrl(value: string, source?: SourcePolicy): string | null {
  try {
    const u = new URL(value)
    if (u.protocol !== 'https:' || u.port || u.username || u.password || u.search || u.hash) return null
    if (!/^[a-z][a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname) || forbidden.test(u.hostname)) return null
    const decoded = decodeURIComponent(u.pathname)
    if (/(?:1[3-9]\d{9})|%|@|\\|[\x00-\x20]/.test(decoded) || /(?:login|signin|passport|comment|profile|user|account|member|captcha|api)(?:[/.?_-]|$)/i.test(decoded)) return null
    if (source && (u.hostname !== source.domain || !source.paths.some(p => u.pathname === p || u.pathname.startsWith(p.endsWith('/') ? p : p + '/')))) return null
    return u.href
  } catch { return null }
}
export function validateRegistry(sources: SourcePolicy[]) {
  const domains = new Set<string>()
  for (const s of sources) {
    if (domains.has(s.domain)) throw new Error('Duplicate domain budget')
    domains.add(s.domain)
    if (s.enabled && (policyReason(s) || s.seeds.some(url => !safeUrl(url, s)))) throw new Error('Invalid enabled policy: ' + s.domain)
    new RegExp(s.articlePattern)
  }
}
