/**
 * One event per page (task #1144): opened directly by URL, the one card can be stuck on, and
 * when it cannot open the page says why and how to get back. The page also offers its own URL.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../services/api'
import type * as RewardEventsModule from '../services/rewardEvents'
import type { RewardEvent, RewardEventPage as PageData } from '../services/rewardEvents'
import { renderWithProviders } from '../test-support/renderWithProviders'
import { RewardEventPage } from './RewardEventPage'

const one = vi.fn<(family: number, ledger: number, eventId: number) => Promise<PageData>>()
const stick = vi.fn<(eventId: number, number: number) => Promise<RewardEvent>>()
const remove = vi.fn<(eventId: number) => Promise<undefined>>()

vi.mock('../services/rewardEvents', async (importOriginal) => ({
  ...(await importOriginal<typeof RewardEventsModule>()),
  rewardEvents: {
    one: (family: number, ledger: number, eventId: number) => one(family, ledger, eventId),
    stick: (_family: number, _ledger: number, eventId: number, number: number) =>
      stick(eventId, number),
    remove: (_family: number, _ledger: number, eventId: number) => remove(eventId),
  },
}))

function event(overrides: Partial<RewardEvent> = {}): RewardEvent {
  return {
    id: 7,
    ledger_id: 20,
    title: 'はみがき',
    reward_points: 50,
    goal_count: 3,
    stickers: [{ number: 1, stuck_at: '2026-12-01T00:00:00Z' }],
    completed_at: null,
    created_at: '2026-11-30T00:00:00Z',
    deadline: null,
    is_expired: false,
    look: 'stickers',
    ...overrides,
  }
}

function pageOf(overrides: Partial<PageData> = {}): PageData {
  return { ledger_id: 20, display_name: 'ハナ', can_modify: true, event: event(), ...overrides }
}

function renderPage(route = '/families/1/ledgers/20/events/7') {
  return renderWithProviders(<RewardEventPage />, {
    route,
    path: '/families/:familyId/ledgers/:ledgerId/events/:eventId',
    extraRoutes: (
      <>
        <Route path="/families/:familyId/ledgers/:ledgerId/events" element={<p>EVENT LIST</p>} />
        <Route path="/families" element={<p>FAMILIES</p>} />
      </>
    ),
  })
}

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
}

describe('RewardEventPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    one.mockResolvedValue(pageOf())
  })

  it('opens the one event named in the URL', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'はみがき' })).toBeInTheDocument()
    expect(one).toHaveBeenCalledWith(1, 20, 7)
    expect(screen.getByRole('link', { name: 'All events' })).toHaveAttribute(
      'href',
      '/families/1/ledgers/20/events',
    )
  })

  it('sticks the next sticker on the page', async () => {
    stick.mockResolvedValue(
      event({
        stickers: [
          { number: 1, stuck_at: '2026-12-01T00:00:00Z' },
          { number: 2, stuck_at: '2026-12-01T01:00:00Z' },
        ],
      }),
    )
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /Mark “はみがき” done once/ }))

    await waitFor(() => {
      expect(stick).toHaveBeenCalledWith(7, 2)
    })
  })

  it('goes back to the list after deleting the event', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    remove.mockResolvedValue(undefined)
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete: はみがき' }))

    expect(await screen.findByText('EVENT LIST')).toBeInTheDocument()
    expect(remove).toHaveBeenCalledWith(7)
  })

  it('a child sees the card without the ways to change it', async () => {
    one.mockResolvedValue(pageOf({ can_modify: false }))
    renderPage()

    expect(await screen.findByText('Only parents can add stickers.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /done once/ })).not.toBeInTheDocument()
  })

  it('a deleted event says so and leads back to the list', async () => {
    one.mockRejectedValue(new ApiError(404, 'reward_event_not_found'))
    renderPage()

    expect(await screen.findByText(/This event was not found/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'All events' }))
    expect(await screen.findByText('EVENT LIST')).toBeInTheDocument()
  })

  it('another family says so and leads to the families, not the list it cannot open', async () => {
    one.mockRejectedValue(new ApiError(403, 'family_access_denied'))
    renderPage()

    expect(await screen.findByText(/can't view this family's events/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'All events' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Go to families' }))
    expect(await screen.findByText('FAMILIES')).toBeInTheDocument()
  })

  it('a number that is not an id is treated as a missing event without asking the server', async () => {
    renderPage('/families/1/ledgers/20/events/abc')

    expect(await screen.findByText(/This event was not found/)).toBeInTheDocument()
    expect(one).not.toHaveBeenCalled()
  })

  it('copies the page URL for bookmarks and NFC tags', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    stubClipboard(writeText)
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Copy link' }))

    const expected = `${window.location.origin}/families/1/ledgers/20/events/7`
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expected)
    })
    expect(screen.getByRole('textbox', { name: 'Link to this page' })).toHaveValue(expected)
    expect(await screen.findByText('Link copied.')).toBeInTheDocument()
  })

  it('where copying is not allowed, says to copy by hand', async () => {
    stubClipboard(() => Promise.reject(new Error('not allowed')))
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Copy link' }))

    expect(await screen.findByText(/copy it by hand/)).toBeInTheDocument()
  })
})
