/** Requesting a password reset link: a failed request is shown and the form stays (task #1387). */
import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ApiModule from '../services/api'
import { ApiError } from '../services/api'
import { renderWithProviders } from '../test-support/renderWithProviders'
import { ForgotPasswordPage } from './ForgotPasswordPage'

const { apiPost } = vi.hoisted(() => ({ apiPost: vi.fn() }))

vi.mock('../services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  api: { post: apiPost },
}))

const SENT = /If the account has an email address, a reset link has been sent/

function submitUsername() {
  renderWithProviders(<ForgotPasswordPage />)
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'parent' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
}

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('says the link was sent once the server accepted the request', async () => {
    apiPost.mockResolvedValue({ status: 'accepted' })
    submitUsername()
    expect(await screen.findByText(SENT)).toBeInTheDocument()
    expect(apiPost).toHaveBeenCalledWith('/api/auth/forgot-password', { username: 'parent' })
  })

  it('shows the reason when the request fails and keeps the form for another try', async () => {
    apiPost.mockRejectedValue(new ApiError(429, 'too_many_attempts'))
    submitUsername()
    expect(
      await screen.findByText('Too many failed attempts. Please wait a while and try again.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send reset link' })).toBeEnabled()
    expect(screen.queryByText(SENT)).not.toBeInTheDocument()
  })
})
