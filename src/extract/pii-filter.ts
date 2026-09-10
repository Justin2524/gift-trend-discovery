export function hasPII(value: string) {
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+?86[ -]?)?1[3-9]\d{9}|@[\p{L}\p{N}_-]+|(?:user(?:name|id)?|profile|uid|微信号|手机号|用户名)\s*[:=：/]|\b(?:\d{1,3}\.){3}\d{1,3}\b/iu.test(value)
}
export function safeFact(value: unknown, max = 100): string | null {
  if (typeof value !== 'string') return null
  const clean = value.replace(/\s+/g,' ').trim()
  return !clean || clean.length > max || hasPII(clean) ? null : clean
}
