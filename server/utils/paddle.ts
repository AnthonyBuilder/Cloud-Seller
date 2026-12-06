import { createHmac, timingSafeEqual } from 'node:crypto'
import type { BillingInterval, PlanId } from '../../utils/plan-catalog'
import type { Currency } from '../../utils/plan-catalog'

type PaddleEnvironment = 'sandbox' | 'production'

function getPaddleEnvironment(): PaddleEnvironment {
  const config = useRuntimeConfig()
  const environment = String(process.env.PADDLE_ENVIRONMENT || config.paddleEnvironment || 'sandbox').trim()
  if (environment !== 'sandbox' && environment !== 'production') {
    throw createError({ statusCode: 503, statusMessage: 'PADDLE_ENVIRONMENT deve ser sandbox ou production.' })
  }
  return environment
}

function getPaddleApiKey() {
  const config = useRuntimeConfig()
  const apiKey = String(process.env.PADDLE_API_KEY || config.paddleApiKey || '').trim()
  if (!apiKey) {
    throw createError({ statusCode: 503, statusMessage: 'Paddle não está configurado. Defina PADDLE_API_KEY no servidor.' })
  }
  return apiKey
}

export function getPaddleWebhookSecret() {
  const config = useRuntimeConfig()
  const secret = String(process.env.PADDLE_WEBHOOK_SECRET || config.paddleWebhookSecret || '').trim()
  if (!secret) {
    throw createError({ statusCode: 503, statusMessage: 'Webhook do Paddle não está configurado. Defina PADDLE_WEBHOOK_SECRET no servidor.' })
  }
  return secret
}

export function getPaddlePriceId(planId: PlanId, currency: Exclude<Currency, 'BRL'>, interval: BillingInterval) {
  const name = `PADDLE_PRICE_${planId}_${currency}_${interval}`.toUpperCase()
  const priceId = process.env[name]?.trim()
  if (!priceId) {
    throw createError({ statusCode: 503, statusMessage: `Defina ${name} com o ID do preço no catálogo Paddle.` })
  }
  if (!/^pri_[a-z\d]{26}$/i.test(priceId)) {
    throw createError({ statusCode: 503, statusMessage: `${name} não contém um ID de preço Paddle válido.` })
  }
  return priceId
}

export async function paddleApiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = getPaddleEnvironment() === 'sandbox'
    ? 'https://sandbox-api.paddle.com'
    : 'https://api.paddle.com'
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${getPaddleApiKey()}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    const payload = await response.json() as {
      error?: {
        code?: unknown
        errors?: Array<{ code?: unknown; field?: unknown }>
      }
    }
    const errorCode = typeof payload.error?.code === 'string' ? payload.error.code : ''
    const errorFields = (payload.error?.errors || [])
      .flatMap(error => [error.field, error.code])
      .filter((value): value is string => typeof value === 'string')
    const diagnostics = [errorCode, ...errorFields].filter(Boolean).join(', ')
    throw createError({
      statusCode: 502,
      statusMessage: `Paddle API request failed with status ${response.status}${diagnostics ? ` (${diagnostics})` : ''}.`,
    })
  }

  return await response.json() as T
}

export function verifyPaddleWebhookSignature(payload: string, header: string, secret: string, now = Date.now()) {
  const parts = header.split(';').map(part => part.trim())
  const timestamp = parts.find(part => part.startsWith('ts='))?.slice(3)
  const signature = parts.find(part => part.startsWith('h1='))?.slice(3)
  if (!timestamp || !signature || !/^\d+$/.test(timestamp) || !/^[a-f\d]{64}$/i.test(signature)) {
    return false
  }
  if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > 5) {
    return false
  }

  const expected = createHmac('sha256', secret).update(`${timestamp}:${payload}`).digest()
  const received = Buffer.from(signature, 'hex')
  return received.length === expected.length && timingSafeEqual(received, expected)
}
