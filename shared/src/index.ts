// Tipos compartilhados entre front e api_node
// Modelo de dados completo definido na Etapa 1

export type ScenarioStatus =
  | 'draft'
  | 'importing'
  | 'imported'
  | 'forecasting'
  | 'forecasted'
  | 'pending_approval'
  | 'collaboration'
  | 'consensus'
  | 'approved'
  | 'published'
  | 'measuring'
  | 'closed'

export type ScenarioPhase =
  | 'import'
  | 'forecast'
  | 'approval'
  | 'collaboration'
  | 'consensus'
  | 'meeting'
  | 'publication'
  | 'measurement'

export type ScenarioRole = 'creator' | 'analyst' | 'approver' | 'collaborator'

export type JobStatus = 'pending' | 'running' | 'done' | 'failed'

export interface ApiResponse<T> {
  data: T
}

export interface ApiError {
  error: string
  message: string
}
