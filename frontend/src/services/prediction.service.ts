import { api } from './api'
import type { ApiSuccessResponse } from '../types/auth.types'
import type { Board, History, Opportunity, PickStatus, Prediction, Standing, Totals } from '../types/prediction.types'

async function read<T>(path: string, signal: AbortSignal, params?: object) {
  const response = await api.get<ApiSuccessResponse<T>>(path, { signal, params })
  return response.data.data
}

export async function opportunities(matchId: string, signal: AbortSignal) {
  // Charge the entire round trip against the window. A slow response cannot buy extra time.
  const start = Date.now()
  const { serverTime, items } = await read<{ serverTime: string; items: Opportunity[] }>(
    '/matches/' + encodeURIComponent(matchId) + '/prediction-opportunities', signal)
  const offset = Date.parse(serverTime) - start
  return items.filter(item => item.available && item.status === 'OPEN' && item.matchId === matchId &&
    Date.parse(item.opensAt) <= Date.parse(serverTime))
    .map(window => ({ window, deadline: Date.parse(window.closesAt) - offset }))
    .filter(item => Number.isFinite(item.deadline))
}

export async function submitBucket(offer: Opportunity, bucket: string, signal: AbortSignal) {
  // Use the resolved cycle ID so a request in flight cannot roll into the next match.
  const response = await api.post<ApiSuccessResponse<{ prediction: Prediction }>>(
    '/matches/' + encodeURIComponent(offer.matchId) + '/predictions',
    { innings: offer.innings, over: offer.over, bucket }, { signal })
  return response.data.data.prediction
}

export async function submitPrediction(opportunityId: string, selection: string, signal: AbortSignal) {
  const response = await api.post<ApiSuccessResponse<{ prediction: Prediction }>>('/predictions',
    { opportunityId, selection }, { signal })
  return response.data.data.prediction
}

export function history(signal: AbortSignal, params: {
  matchId?: string; status?: PickStatus; cursor?: string; limit?: number
} = {}) {
  return read<History>('/predictions/me', signal, params)
}

export async function prediction(id: string, signal: AbortSignal) {
  return (await read<{ prediction: Prediction }>('/predictions/' + encodeURIComponent(id), signal)).prediction
}

export const summary = (signal: AbortSignal) => read<Totals>('/predictions/me/summary', signal)

function boardPath(matchId?: string) {
  return '/leaderboard' + (matchId ? '/matches/' + encodeURIComponent(matchId) : '')
}

export function standings(signal: AbortSignal, page: number, matchId?: string) {
  return read<Board>(boardPath(matchId), signal, { page, limit: 10 })
}

export async function personalRank(signal: AbortSignal, matchId?: string) {
  return (await read<{ entry: Standing }>(boardPath(matchId) + '/me', signal)).entry
}
