/**
 * The event list (task #1144): each event is a link to its own page, and a newly created
 * event opens on its page.
 */
import { fireEvent, screen } from '@testing-library/react'
import { Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as RewardEventsModule from '../services/rewardEvents'
import type { NewRewardEvent, RewardEvent, RewardEventBoard } from '../services/rewardEvents'
import { renderWithProviders } from '../test-support/renderWithProviders'
import { RewardEventsPage } from './RewardEventsPage'

const board = vi.fn<() => Promise<RewardEventBoard>>()
const create = vi.fn<(event: NewRewardEvent) => Promise<RewardEvent>>()

vi.mock('../services/rewardEvents', async (importOriginal) => ({
  ...(await importOriginal<typeof RewardEventsModule>()),
  rewardEvents: {
    board: () => board(),
    create: (_family: number, _ledger: number, event: NewRewardEvent) => create(event),
  },
}))

function event(overrides: Partial<RewardEvent> = {}): RewardEvent {
  return {
    id: 7,
    ledger_id: 20,
    title: 'はみがき',
    reward_points: 50,
    goal_count: 4,
    stickers: [{ number: 1, stuck_at: '2026-12-01T00:00:00Z' }],
    completed_at: null,
    created_at: '2026-11-30T00:00:00Z',
    deadline: null,
    is_expired: false,
    look: 'stickers',
    ...overrides,
  }
}

function boardOf(events: RewardEvent[], canModify = true): RewardEventBoard {
  return { ledger_id: 20, display_name: 'ハナ', can_modify: canModify, events }
}

function renderPage() {
  return renderWithProviders(<RewardEventsPage />, {
    route: '/families/1/ledgers/20/events',
    path: '/families/:familyId/ledgers/:ledgerId/events',
    extraRoutes: (
      <Route
        path="/families/:familyId/ledgers/:ledgerId/events/:eventId"
        element={<p>EVENT PAGE</p>}
      />
    ),
  })
}

describe('RewardEventsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists each event as a link to its own page with its progress', async () => {
    board.mockResolvedValue(
      boardOf([
        event(),
        event({ id: 8, title: 'かたづけ', completed_at: '2026-11-30T10:00:00Z', goal_count: 1 }),
      ]),
    )
    renderPage()

    const link = await screen.findByRole('link', { name: /はみがき/ })
    expect(link).toHaveAttribute('href', '/families/1/ledgers/20/events/7')
    expect(screen.getByRole('img', { name: '1 of 4 stickers' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /かたづけ/ })).toHaveAttribute(
      'href',
      '/families/1/ledgers/20/events/8',
    )
    // Stickers are stuck on the event's page, not here
    expect(screen.queryByRole('button', { name: /done once/ })).not.toBeInTheDocument()
  })

  it('a newly created event opens on its own page', async () => {
    board.mockResolvedValue(boardOf([]))
    create.mockResolvedValue(event({ id: 9, title: 'しゅくだい', stickers: [] }))
    renderPage()

    fireEvent.change(await screen.findByLabelText('Goal'), { target: { value: 'しゅくだい' } })
    fireEvent.change(screen.getByLabelText('Points for completing'), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))

    expect(await screen.findByText('EVENT PAGE')).toBeInTheDocument()
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'しゅくだい' }))
  })
})
