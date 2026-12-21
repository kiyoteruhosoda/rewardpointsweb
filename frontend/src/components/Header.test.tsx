/** Header: the account entry (an initial in a circle on narrow screens) and opening/closing the drawer. */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { renderWithProviders } from '../test-support/renderWithProviders'
import { Header } from './Header'

describe('Header', () => {
  it('the account entry has the initial circle and the user name', () => {
    renderWithProviders(<Header navOpen={false} onToggleNav={vi.fn()} />)

    // The name is hidden on narrow screens (index.css), so the screen-reader name goes in aria-label
    const account = screen.getByRole('link', { name: 'Account (manager)' })
    expect(account).toHaveAttribute('href', '/profile')
    expect(account).toHaveAttribute('title', 'manager')
    expect(account).toHaveTextContent('M')
    expect(account).toHaveTextContent('manager')
  })

  it('the drawer toggle button tells whether it is open', () => {
    const onToggleNav = vi.fn()
    renderWithProviders(<Header navOpen onToggleNav={onToggleNav} />)

    const toggle = screen.getByRole('button', { name: 'Menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(toggle)
    expect(onToggleNav).toHaveBeenCalled()
  })
})

describe('Header sign-out', () => {
  it('reports a sign-out that did not reach the server (task #1387)', async () => {
    const logout = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    renderWithProviders(<Header navOpen={false} onToggleNav={vi.fn()} />, { logout })
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    expect(await screen.findByText(/you are still signed in/)).toBeInTheDocument()
  })

  it('is busy until the sign-out is answered, and is not sent twice', async () => {
    let answer: () => void = () => undefined
    const logout = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          answer = resolve
        }),
    )
    renderWithProviders(<Header navOpen={false} onToggleNav={vi.fn()} />, { logout })
    const button = screen.getByRole('button', { name: 'Logout' })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(logout).toHaveBeenCalledTimes(1)
    expect(button).toBeDisabled()
    answer()
    await waitFor(() => {
      expect(button).toBeEnabled()
    })
  })

  it('says nothing when the sign-out went through', async () => {
    const logout = vi.fn(() => Promise.resolve())
    renderWithProviders(<Header navOpen={false} onToggleNav={vi.fn()} />, { logout })
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
    await waitFor(() => {
      expect(logout).toHaveBeenCalledOnce()
    })
    expect(screen.queryByText(/you are still signed in/)).not.toBeInTheDocument()
  })
})
