import { describe, it, expect } from 'vitest'
import { activationCodeSchema } from '@/app/lib/schemas'

describe('activationCodeSchema', () => {
  it('accepts a non-empty code within the length limit', () => {
    const result = activationCodeSchema.safeParse({ activationCode: 'CODE-123' })

    expect(result.success).toBe(true)
  })

  it('rejects an empty code with the "required" message', () => {
    const result = activationCodeSchema.safeParse({ activationCode: '' })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Activation code is required')
    }
  })

  it('rejects a code longer than 128 characters with the "too long" message', () => {
    const result = activationCodeSchema.safeParse({ activationCode: 'x'.repeat(129) })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Activation code is too long')
    }
  })

  it('accepts a code of exactly 128 characters', () => {
    const result = activationCodeSchema.safeParse({ activationCode: 'x'.repeat(128) })

    expect(result.success).toBe(true)
  })
})