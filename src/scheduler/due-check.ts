import { DAY } from '../config/policy'
import type { State } from '../schema'
export function dueCheck(state: State, now: string) {
 const t=Date.parse(now)
 if(!Number.isFinite(t)) throw new Error('Invalid clock')
 if(!state.lastSuccessfulRunAt && state.nextDueAt) throw new Error('Cadence anchor missing')
 if(state.lastSuccessfulRunAt) {
   const last=Date.parse(state.lastSuccessfulRunAt)
   if(!Number.isFinite(last) || state.nextDueAt!==new Date(last+14*DAY).toISOString()) throw new Error('Invalid cadence state')
   if(t<last+14*DAY) return 'not due'
 }
 if(state.lastAttemptAt) {
   const attempt=Date.parse(state.lastAttemptAt)
   if(!Number.isFinite(attempt)) throw new Error('Invalid attempt state')
   if(t-attempt<DAY) return 'already attempted within 24h'
 }
 return 'due'
}
export function markSuccess(state: State, at: string) {
 state.lastSuccessfulRunAt=at
 state.nextDueAt=new Date(Date.parse(at)+14*DAY).toISOString()
}
