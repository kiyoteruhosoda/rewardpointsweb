/** Signing out: the screen turns signed out only once the server took it (task #1387). */
import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as ApiModule from '../services/api'
import { ApiError } from '../services/api'
import { AuthProvider, useAuth, type AuthValue, type Me } from './AuthContext'

const { get, post, clearTokens } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  clearTokens: vi.fn(),
}))

vi.mock('../services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  api: { get, post },
  clearTokens,
  hasTokens: () => true,
}))

const ME: Me = {
  user_id: 1,
  username: 'parent',
  display_name: 'parent',
  email: null,
  scopes: [],
  must_change_password: false,
  has_password: true,
  display_device: false,
}

function renderAuth(): { current: () => AuthValue } {
  let latest: AuthValue | null = null
  function Probe() {
    latest = useAuth()
    return null
  }
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
  return {
    current: () => {
      if (latest === null) throw new Error('AuthProvider has not rendered')
      return latest
    },
  }
}

async function signedIn(): Promise<{ current: () => AuthValue }> {
  get.mockResolvedValue(ME)
  const auth = renderAuth()
  await waitFor(() => {
    expect(auth.current().user).toEqual(ME)
  })
  return auth
}

describe('AuthProvider logout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('turns the screen signed out only after the server took the sign-out', async () => {
    let finish: (value: unknown) => void = () => undefined
    post.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const auth = await signedIn()
    let done: Promise<void> = Promise.resolve()
    act(() => {
      done = auth.current().logout()
    })
    expect(post).toHaveBeenCalledWith('/api/auth/logout')
    // Leaving the page now would drop the request; the screen must not say signed out yet
    expect(auth.current().user).toEqual(ME)
    expect(clearTokens).not.toHaveBeenCalled()
    await act(async () => {
      finish({ status: 'ok' })
      await done
    })
    expect(auth.current().user).toBeNull()
    expect(clearTokens).toHaveBeenCalled()
  })

  it('when the request never reached the server, rejects and keeps the user signed in', async () => {
    post.mockRejectedValue(new TypeError('Failed to fetch'))
    const auth = await signedIn()
    await act(async () => {
      await expect(auth.current().logout()).rejects.toBeInstanceOf(TypeError)
    })
    // The cookie is still valid, so the screen must not look signed out
    expect(auth.current().user).toEqual(ME)
    expect(clearTokens).not.toHaveBeenCalled()
  })

  it('treats a server failure (5xx) the same as not reaching it', async () => {
    post.mockRejectedValue(new ApiError(502, 'unknown_error'))
    const auth = await signedIn()
    await act(async () => {
      await expect(auth.current().logout()).rejects.toBeInstanceOf(ApiError)
    })
    expect(auth.current().user).toEqual(ME)
  })

  it('counts a refusal answered by the server (4xx) as signed out', async () => {
    post.mockRejectedValue(new ApiError(401, 'invalid_token'))
    const auth = await signedIn()
    await act(() => auth.current().logout())
    expect(auth.current().user).toBeNull()
    expect(clearTokens).toHaveBeenCalled()
  })
})
