import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Alert, Client, ClientInput, ClientStatus, Invoice, Me, Overview } from '../../shared/types'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  const response = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: {
      accept: 'application/json',
      ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(rest.headers ?? {}),
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })

  if (!response.ok) {
    let message = response.statusText
    let code: string | undefined
    try {
      const body = (await response.json()) as { error?: string; message?: string }
      message = body.message ?? body.error ?? message
      code = body.error
    } catch {
      /* no JSON body */
    }
    throw new ApiError(response.status, message, code)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

// Auth

export const useMe = () =>
  useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/auth'), retry: false, staleTime: 60_000 })

export const useSignIn = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api<Me>('/auth', { method: 'POST', json: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['me'] }),
  })
}

export function startOAuth(provider: 'google' | 'apple') {
  window.location.assign(`/api/oauth/start/${provider}`)
}

export const signOut = async () => {
  await api('/auth', { method: 'DELETE' })
  window.location.assign('/')
}

// Queries

export const useOverview = () =>
  useQuery({ queryKey: ['overview'], queryFn: () => api<Overview>('/hub/overview') })

export const useClients = () =>
  useQuery({ queryKey: ['clients'], queryFn: () => api<{ items: Client[] }>('/hub/clients') })

export const useInvoices = () =>
  useQuery({
    queryKey: ['invoices'],
    queryFn: () =>
      api<{
        items: Invoice[]
        clients: {
          id: string
          companyName: string
          monthlyFee: number
          subscriptionAmount: number
          billingInterval: 'monthly' | 'annual'
        }[]
      }>('/hub/billing'),
  })

export const useAlerts = (filter: 'open' | 'resolved' | 'all') =>
  useQuery({
    queryKey: ['alerts', filter],
    queryFn: () =>
      api<{ items: Alert[]; open: number }>(
        `/hub/alerts?resolved=${filter === 'open' ? '0' : filter === 'resolved' ? '1' : 'all'}`,
      ),
  })

// Mutations

export function useInvalidate() {
  const client = useQueryClient()
  return (...keys: string[]) => Promise.all(keys.map((key) => client.invalidateQueries({ queryKey: [key] })))
}

export function useApiMutation<TInput, TResult>(
  run: (input: TInput) => Promise<TResult>,
  invalidates: string[],
  options?: { onSuccess?: (result: TResult, input: TInput) => void },
) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: run,
    onSuccess: async (result, input) => {
      await invalidate(...invalidates)
      options?.onSuccess?.(result, input)
    },
  })
}

export const useCreateClient = () =>
  useApiMutation(
    (input: ClientInput) => api<{ client: Client }>('/hub/clients', { method: 'POST', json: input }),
    ['clients', 'overview', 'invoices'],
  )

export const useUpdateClient = () =>
  useApiMutation(
    (input: { id: string; patch: Partial<ClientInput> & { status?: ClientStatus } }) =>
      api<{ client: Client }>(`/hub/clients/${input.id}`, { method: 'PATCH', json: input.patch }),
    ['clients', 'overview'],
  )

export const useDeleteClient = () =>
  useApiMutation((id: string) => api<{ deleted: boolean }>(`/hub/clients/${id}`, { method: 'DELETE' }), [
    'clients',
    'overview',
    'invoices',
    'alerts',
  ])

export const useGenerateSso = () =>
  useMutation({
    mutationFn: (clientId: string) =>
      api<{ url: string; expires_in: number }>('/hub/generate-sso', {
        method: 'POST',
        json: { client_id: clientId },
      }),
  })

export interface IssueInvoiceResult {
  invoice: Invoice | null
  warnings: string[]
}

export const useIssueInvoice = () =>
  useApiMutation(
    (input: { clientId: string; amount?: number }) =>
      api<IssueInvoiceResult>('/hub/billing', {
        method: 'POST',
        json: { client_id: input.clientId, amount: input.amount },
      }),
    ['invoices', 'clients', 'overview'],
  )

export const useUpdateInvoice = () =>
  useApiMutation(
    (input: { id: string; status: 'paid' | 'unpaid' }) =>
      api<{ invoice: Invoice }>(`/hub/invoices/${input.id}`, { method: 'PATCH', json: { status: input.status } }),
    ['invoices', 'clients', 'overview'],
  )

export const useResolveAlert = () =>
  useApiMutation(
    (input: { id: string; resolved: boolean }) =>
      api<{ alert: Alert }>(`/hub/alerts/${input.id}`, { method: 'PATCH', json: { resolved: input.resolved } }),
    ['alerts', 'overview', 'clients'],
  )
