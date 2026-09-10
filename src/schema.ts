import type { IntelligenceMetadata } from './manual/schema'
export type SourceRiskLevel = 'A' | 'B' | 'C' | 'D' | 'E'
export interface SourcePolicy {
  acquisitionMode?: 'approvedWeb' | 'openApi' | 'openDataset'
  domain: string; publisher: string; riskLevel: SourceRiskLevel; enabled: boolean
  robotsCheckedAt: string | null; robotsStatus: string
  termsUrl: string | null; termsCheckedAt: string | null
  automatedAccess: 'allowed' | 'disallowed' | 'unclear'; requiresLogin: boolean
  approvalNote: string; maxRequestsPerRun: number; minimumDelayMs: number
  paths: string[]; seeds: string[]; articlePattern: string
}
export interface Signal {
  canonicalType: string; growth: number | null; metric: string | null; period: string | null
  giftContext: boolean; seasonal: boolean; shortLived: boolean
}
export interface TrendEvidence {
  intelligence?: IntelligenceMetadata
  id: string; sourceUrl: string; domain: string; publisher: string
  publishedAt: string | null; fetchedAt: string; pageTitle: string
  sourceRiskLevel: SourceRiskLevel; extractedGiftTerms: string[]; signals: Signal[]
  originPublisher: string | null; reportName: string | null; originUrl: string | null
  statisticsFingerprint: string | null; runIds: string[]
}
export interface GiftTrendCandidate {
  id: string; canonicalType: string; nameZh: string; region: 'CN'
  trendType: 'evergreen' | 'rising' | 'seasonal' | 'fad'
  interests: string[]; purposes: string[]; possiblePriceBands: string[]; examples: string[]
  sourceCount: number; independentSourceCount: number; firstSeenAt: string; lastSeenAt: string
  confidence: number; confidenceBreakdown: Record<string, number>; evidenceIds: string[]
  catalogMatch: 'existing' | 'nearDuplicate' | 'newCandidate'
  existingGiftIds: string[]; existingFamilyIds: string[]
  reviewStatus: 'discovered' | 'observed' | 'validated' | 'catalogCandidate' | 'rejected'
  why: string[]; rejectionReason: string | null
}
export interface State {
  schemaVersion: 1; lastSuccessfulRunAt: string | null; nextDueAt: string | null
  lastAttemptAt: string | null; latestRunId: string | null
  evidence: TrendEvidence[]; cache: Record<string, any>; sourceState: Record<string, any>
  successfulRuns: string[]
}
