export class RateLimit {
  count = 0; last = -Infinity
  constructor(public maximum: number, public delay: number, private now = Date.now, private sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))) {}
  async take() {
    if (this.count >= this.maximum) return false
    const wait = this.last + this.delay - this.now()
    if (wait > 0) await this.sleep(wait)
    this.last = this.now(); this.count++; return true
  }
}
