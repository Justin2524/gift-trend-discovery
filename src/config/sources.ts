import type { SourcePolicy } from '../schema'
// No network source is approved or enabled in this distribution.
// Future additions require a documented permission review and policy checks.
export const sources: SourcePolicy[] = []
export { manualProviders } from '../manual/providers'
