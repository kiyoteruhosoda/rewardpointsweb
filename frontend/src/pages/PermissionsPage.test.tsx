/** Admin lists: a list that cannot be loaded says so instead of looking empty (task #1387). */
import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ApiModule from '../services/api'
import { ApiError } from '../services/api'
import { renderWithProviders } from '../test-support/renderWithProviders'
import { PermissionsPage } from './PermissionsPage'
import { SystemLogsPage } from './SystemLogsPage'

const { apiGet } = vi.hoisted(() => ({ apiGet: vi.fn() }))

vi.mock('../services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  api: { get: apiGet },
}))

describe('admin lists that fail to load', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('the permission list shows the reason', async () => {
    apiGet.mockRejectedValue(new ApiError(503, 'unknown_error'))
    renderWithProviders(<PermissionsPage />)
    expect(await screen.findByText('Something went wrong.')).toBeInTheDocument()
  })

  it('the log list shows the reason', async () => {
    apiGet.mockRejectedValue(new TypeError('Failed to fetch'))
    renderWithProviders(<SystemLogsPage />)
    expect(await screen.findByText('Something went wrong.')).toBeInTheDocument()
  })
})
