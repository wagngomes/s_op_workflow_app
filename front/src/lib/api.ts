const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/v1`

export type UploadType = 'HISTORY' | 'REGRESSORS' | 'COLLABORATION' | 'CONSENSUS' | 'ACTUAL'
export type ItemRouting = 'STATISTICAL' | 'NEW_PRODUCT'
export type ScenarioMemberRole = 'ANALYST' | 'APPROVER' | 'COLLABORATOR'

export interface ItemRecord {
  id: string
  code: string
  description: string | null
  supplier: string | null
  unitValue: string | null
  routing: ItemRouting
  active: boolean
}

export interface ItemsListResponse {
  items: ItemRecord[]
  total: number
  page: number
  limit: number
}

export interface ItemsUploadResult {
  processed: number
  errors: string[]
}

export interface PresignResponse {
  file_key: string
  presigned_url: string
  expires_at: string
}

export interface ImportJobResponse {
  job_id: string
  status: string
}

export interface ImportJobStatus {
  id: string
  status: string
  fileKey: string
  errorMessage: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
}

export interface UserSearchResult {
  id: string
  name: string
  email: string
  image: string | null
}

export interface ScenarioMemberInput {
  userId: string
  role: ScenarioMemberRole
}

export interface CreateScenarioInput {
  name: string
  shortHistoryThreshold?: number
  members?: ScenarioMemberInput[]
}

export interface Scenario {
  id: string
  name: string
  description: string | null
  status: string
  shortHistoryThreshold: number
  createdById: string
  createdBy: { name: string; email: string }
  createdAt: string
  updatedAt: string
  _count: { members: number }
}

export interface ScenariosPage {
  data: Scenario[]
  total: number
  page: number
  limit: number
}

async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, { ...init, credentials: 'include' })
}

export async function searchUsers(q: string): Promise<UserSearchResult[]> {
  const res = await apiFetch(`${API_BASE}/users/search?q=${encodeURIComponent(q)}`)
  if (!res.ok) return []
  return res.json() as Promise<UserSearchResult[]>
}

export async function createScenario(input: CreateScenarioInput): Promise<Scenario> {
  const res = await apiFetch(`${API_BASE}/scenarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: input.name,
      shortHistoryThreshold: input.shortHistoryThreshold ?? 3,
      members: input.members ?? [],
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? 'Erro ao criar cenário')
  }
  return res.json() as Promise<Scenario>
}

export async function listScenarios(page = 1, limit = 20): Promise<ScenariosPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  const res = await apiFetch(`${API_BASE}/scenarios?${params.toString()}`)
  if (!res.ok) throw new Error(`Falha ao listar cenários: ${res.status}`)
  return res.json() as Promise<ScenariosPage>
}

export async function deleteScenario(id: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/scenarios/${id}`, { method: 'DELETE' })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Erro ao excluir: ${res.status}`)
  }
}

export async function presignUpload(
  scenarioId: string,
  uploadType: UploadType,
  filename: string,
): Promise<PresignResponse> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/uploads/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ upload_type: uploadType, filename }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Presign failed: ${res.status}`)
  }
  return res.json() as Promise<PresignResponse>
}

export async function uploadFileToBucket(presignedUrl: string, file: File): Promise<void> {
  // Upload direto ao bucket — sem credenciais de sessão (URL já é autenticada via assinatura)
  const res = await fetch(presignedUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'text/csv' },
    body: file,
  })
  if (!res.ok) throw new Error(`Upload to storage failed: ${res.status}`)
}

export async function createImportJob(
  scenarioId: string,
  fileKey: string,
  idempotencyKey: string,
): Promise<ImportJobResponse> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/imports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_key: fileKey, idempotency_key: idempotencyKey }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Import failed: ${res.status}`)
  }
  return res.json() as Promise<ImportJobResponse>
}

export async function listItems(page = 1, limit = 50, search?: string): Promise<ItemsListResponse> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (search) params.set('search', search)
  const res = await apiFetch(`${API_BASE}/items?${params.toString()}`)
  if (!res.ok) throw new Error(`Falha ao listar itens: ${res.status}`)
  return res.json() as Promise<ItemsListResponse>
}

export async function uploadItemsCatalog(file: File): Promise<ItemsUploadResult> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await apiFetch(`${API_BASE}/items/upload`, { method: 'POST', body: formData })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Upload falhou: ${res.status}`)
  }
  return res.json() as Promise<ItemsUploadResult>
}

export async function getImportJobStatus(
  scenarioId: string,
  jobId: string,
): Promise<ImportJobStatus> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/imports/${jobId}`)
  if (!res.ok) throw new Error(`Job not found: ${res.status}`)
  return res.json() as Promise<ImportJobStatus>
}

export interface ScenarioMember {
  role: string
  user: { id: string; name: string; email: string; image: string | null }
}

export interface ScenarioStatusLog {
  id: string
  fromStatus: string | null
  toStatus: string
  changedAt: string
  changedBy: { id: string; name: string; email: string }
}

export interface ScenarioDetail {
  id: string
  name: string
  description: string | null
  status: string
  createdAt: string
  createdBy: { id: string; name: string; email: string; image: string | null }
  members: ScenarioMember[]
  statusLogs: ScenarioStatusLog[]
  _count: { members: number }
}

export interface ScenarioMessage {
  id: string
  scenarioId: string
  userId: string
  content: string
  createdAt: string
  user: { id: string; name: string; email: string; image: string | null }
}

export interface MessagesPage {
  data: ScenarioMessage[]
  total: number
  page: number
  limit: number
}

export interface ScenarioStats {
  totalRows: number
  uniqueItems: number
  uniqueCDs: number
  byMonth: Array<{ month: string; total: number }>
  byBU: Array<{ bu: string; total: number }>
}

export interface DemandRow {
  id: string
  businessUnit: string
  divisao: string
  centro: string
  itemCode: string
  mes: number
  ano: number
  quantity: number
}

export interface DemandPage {
  data: DemandRow[]
  total: number
  page: number
  limit: number
}

export async function getScenarioDetail(scenarioId: string): Promise<ScenarioDetail> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}`)
  if (!res.ok) throw new Error(`Cenário não encontrado: ${res.status}`)
  return res.json() as Promise<ScenarioDetail>
}

export async function getScenarioStats(scenarioId: string): Promise<ScenarioStats> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/stats`)
  if (!res.ok) throw new Error(`Falha ao carregar stats: ${res.status}`)
  return res.json() as Promise<ScenarioStats>
}

export async function getScenarioDemand(
  scenarioId: string,
  page = 1,
  limit = 50,
  itemCode?: string,
): Promise<DemandPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (itemCode) params.set('itemCode', itemCode)
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/demand?${params.toString()}`)
  if (!res.ok) throw new Error(`Falha ao carregar dados: ${res.status}`)
  return res.json() as Promise<DemandPage>
}

// ─── Calendar ─────────────────────────────────────────────────────────────────

export interface CalendarEvent {
  id: string
  stage: string
  dueDate: string
  reminderDaysBefore: number
  note: string | null
  reminderSentAt: string | null
  createdAt: string
  createdBy: { id: string; name: string; email: string }
}

export interface CreateCalendarEventInput {
  stage: string
  dueDate: string
  reminderDaysBefore: number
  note?: string
}

export async function listCalendarEvents(scenarioId: string): Promise<CalendarEvent[]> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/calendar`)
  if (!res.ok) throw new Error(`Falha ao carregar calendário: ${res.status}`)
  return res.json() as Promise<CalendarEvent[]>
}

export async function createCalendarEvent(
  scenarioId: string,
  input: CreateCalendarEventInput,
): Promise<CalendarEvent> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/calendar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Erro ao criar evento: ${res.status}`)
  }
  return res.json() as Promise<CalendarEvent>
}

export async function deleteCalendarEvent(scenarioId: string, eventId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/calendar/${eventId}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`Erro ao excluir evento: ${res.status}`)
}

// ─── Distribution Centers ─────────────────────────────────────────────────────

export interface DCRecord {
  id: string
  code: string
  name: string | null
  active: boolean
  createdAt: string
}

export interface DCsPage {
  data: DCRecord[]
  total: number
  page: number
  limit: number
}

export interface DCImportResult {
  processed: number
  errors: string[]
}

export async function listDistributionCenters(page = 1, limit = 50, search?: string): Promise<DCsPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (search) params.set('search', search)
  const res = await apiFetch(`${API_BASE}/distribution-centers?${params.toString()}`)
  if (!res.ok) throw new Error(`Falha ao listar CDs: ${res.status}`)
  return res.json() as Promise<DCsPage>
}

export async function uploadDCsCatalog(file: File): Promise<DCImportResult> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await apiFetch(`${API_BASE}/distribution-centers/upload`, { method: 'POST', body: formData })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Upload falhou: ${res.status}`)
  }
  return res.json() as Promise<DCImportResult>
}

// ─── User management ──────────────────────────────────────────────────────────

export interface UserRecord {
  id: string
  name: string
  email: string
  image: string | null
  role: string
  createdAt: string
}

export interface UsersPage {
  data: UserRecord[]
  total: number
  page: number
  limit: number
}

export async function listUsers(page = 1, limit = 50, search?: string): Promise<UsersPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (search) params.set('search', search)
  const res = await apiFetch(`${API_BASE}/users?${params.toString()}`)
  if (!res.ok) throw new Error(`Falha ao listar usuários: ${res.status}`)
  return res.json() as Promise<UsersPage>
}

export async function updateUserRole(userId: string, role: 'ADMIN' | 'USER'): Promise<UserRecord> {
  const res = await apiFetch(`${API_BASE}/users/${userId}/role`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Erro ao atualizar role: ${res.status}`)
  }
  return res.json() as Promise<UserRecord>
}

// ─── Forecast ─────────────────────────────────────────────────────────────────

export interface ForecastParams {
  forecastLength: number
  historyMonths: number | null
  numValidations: number
  modelList: string[]
}

export interface ForecastJobRef {
  job_id: string
  status: string
}

export interface ForecastRunStats {
  totalItems: number
  itemsOk: number
  itemsFailed: number
  processingSeconds: number
  forecastLength: number
  autotsVersion: string
}

export interface ForecastJob {
  id: string
  status: string
  errorMessage: string | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  params: Record<string, unknown>
  runStats: ForecastRunStats | null
}

export interface ForecastItemStat {
  itemCode: string
  modelUsed: string
  mape: number | null
  mae: number | null
  smape: number | null
  seriesLength: number
  hadError: boolean
  errorMessage: string | null
}

export async function triggerForecast(scenarioId: string, params: ForecastParams): Promise<ForecastJobRef> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/forecast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { message?: string }).message ?? `Erro ao disparar forecast: ${res.status}`)
  }
  return res.json() as Promise<ForecastJobRef>
}

export async function getForecastJob(scenarioId: string, jobId: string): Promise<ForecastJob> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/forecast/jobs/${jobId}`)
  if (!res.ok) throw new Error(`Job não encontrado: ${res.status}`)
  return res.json() as Promise<ForecastJob>
}

export async function getLatestForecastJob(scenarioId: string): Promise<ForecastJob | null> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/forecast/latest`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Erro ao carregar job: ${res.status}`)
  return res.json() as Promise<ForecastJob>
}

export async function getForecastItemStats(scenarioId: string, jobId: string): Promise<ForecastItemStat[]> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/forecast/jobs/${jobId}/items`)
  if (!res.ok) throw new Error(`Erro ao carregar estatísticas: ${res.status}`)
  return res.json() as Promise<ForecastItemStat[]>
}

export interface ChartPoint { period: string; quantity: number }

export interface ForecastChartData {
  historical: ChartPoint[]
  forecast: ChartPoint[]
}

export interface ForecastChartFilters {
  items: string[]
  bus: string[]
  cds: string[]
}

export async function getForecastChartData(
  scenarioId: string,
  jobId: string,
  filters: { item?: string; bu?: string; cd?: string } = {},
): Promise<ForecastChartData> {
  const params = new URLSearchParams()
  if (filters.item) params.set('item', filters.item)
  if (filters.bu)   params.set('bu',   filters.bu)
  if (filters.cd)   params.set('cd',   filters.cd)
  const qs = params.toString() ? `?${params.toString()}` : ''
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/forecast/jobs/${jobId}/chart${qs}`)
  if (!res.ok) throw new Error(`Erro ao carregar dados do gráfico: ${res.status}`)
  return res.json() as Promise<ForecastChartData>
}

export async function getForecastChartFilters(scenarioId: string): Promise<ForecastChartFilters> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/forecast/filters`)
  if (!res.ok) throw new Error(`Erro ao carregar filtros: ${res.status}`)
  return res.json() as Promise<ForecastChartFilters>
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export async function listMessages(scenarioId: string, page = 1, limit = 50): Promise<MessagesPage> {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/messages?${params.toString()}`)
  if (!res.ok) throw new Error(`Falha ao carregar mensagens: ${res.status}`)
  return res.json() as Promise<MessagesPage>
}

export async function sendMessage(scenarioId: string, content: string): Promise<ScenarioMessage> {
  const res = await apiFetch(`${API_BASE}/scenarios/${scenarioId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  })
  if (!res.ok) throw new Error(`Falha ao enviar mensagem: ${res.status}`)
  return res.json() as Promise<ScenarioMessage>
}
