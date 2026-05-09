import { describe, expect, it } from 'vitest'
import { classifyExt } from './extensions'

describe('classifyExt', () => {
  it('classifies jpg extensions case-insensitively', () => {
    expect(classifyExt('.JPG')).toBe('jpg')
    expect(classifyExt('.jpeg')).toBe('jpg')
  })

  it('classifies raw extensions case-insensitively', () => {
    expect(classifyExt('.CR3')).toBe('raw')
    expect(classifyExt('.dng')).toBe('raw')
  })

  it('ignores unsupported extensions', () => {
    expect(classifyExt('.png')).toBeNull()
  })
})
