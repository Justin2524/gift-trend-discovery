export type ManualSourceType = 'platformAI' | 'publicRanking' | 'publicArticle' | 'communityDiscussion' | 'searchTrend' | 'manualObservation'
export type AcquisitionMode = 'openApi' | 'openDataset' | 'approvedWeb' | 'manual'
export type Strength = 'weak' | 'medium' | 'strong'
export type SourceBasis = 'officialSalesRanking' | 'officialQuantifiedData' | 'majorMedia' | 'industryResearch' | 'publicArticle' | 'personalBlog' | 'unknown'
export type Direction = 'rising' | 'stable' | 'falling' | 'unknown'
export interface ManualInput {
 provider: string; sourceType: ManualSourceType; sourceLabel: string; observedAt: string; region: 'CN'
 queryTemplateId?: string; sourceUrl?: string; publisher?: string; publishedAt?: string; originUrl?: string; reportName?: string
 claimType: 'trend' | 'ranking' | 'growth' | 'recommendation' | 'communitySignal'
 rawGiftLabel: string; trendDirection?: Direction; trendNature?: 'evergreen' | 'seasonal' | 'fad' | 'unknown'; priceBand?: string; occasion?: string[]; interests?: string[]
 sourceBasis?: SourceBasis; rank?: number; quantitative?: { metric: 'sales' | 'orders' | 'transactions' | 'demand'; changePercent: number; period: '14d' | '30d' | '90d' | 'yearOnYear' | 'monthOnMonth' }
 period?: '14d' | '30d' | '90d'; audience?: 'youngAdults18to25' | 'students' | 'adultRecipients' | 'general'
 notes?: string
}
export interface ManualEvidence extends ManualInput {
 id: string; acquisitionMode: 'manual'; normalizedGiftType: string; examples: string[]
 evidenceStrength: Strength; sourceReliability: number; reliabilityTier: number; requiresCorroboration: boolean
 sourceFamily: string; cycleId: string; synthetic: boolean
}
export interface ManualCycleStatus {
 cycleId: string; startAt: string; endAt: string
 taobaoAI: 'pending' | 'completed' | 'skipped'; xiaohongshuAI: 'pending' | 'completed' | 'skipped'; rankingReview: 'pending' | 'completed' | 'skipped'
}
export interface ManualStore {
 schemaVersion: 1; synthetic: boolean; evidence: ManualEvidence[]; cycles: ManualCycleStatus[]
}
export interface IntelligenceMetadata {
 provider: string; acquisitionMode: AcquisitionMode; sourceType: ManualSourceType | 'news'
 sourceFamily: string; sourceReliability: number; evidenceStrength: Strength; requiresCorroboration: boolean
 observedAt: string; cycleId?: string; trendDirection?: Direction; synthetic: boolean
}
