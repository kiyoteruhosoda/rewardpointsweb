/**
 * One child's events as a list to pick from (ADR-0042, task #1144).
 *
 * Each event has its own page (`…/events/:eventId`, RewardEventPage) where stickers are stuck.
 * This screen only lists them: goal, progress, reward and deadline, each row linking to that page.
 * In-progress first (nearest deadline first), then expired (ADR-0043), then completed.
 *
 * Creating an event stays here, and a newly created event opens on its own page.
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { DeadlineBadge } from '../components/EventDeadline'
import { RewardEventForm } from '../components/RewardEventForm'
import { useToast } from '../components/ToastNotification'
import { useRefreshOnReturn } from '../hooks/useRefreshOnReturn'
import { useI18n } from '../i18n'
import { errorMessageKey } from '../services/api'
import { localDate } from '../services/eventDeadline'
import { parseUtc } from '../services/families'
import {
  eventPagePath,
  rewardEvents,
  type NewRewardEvent,
  type RewardEvent,
  type RewardEventBoard,
} from '../services/rewardEvents'

function byCompletion(a: RewardEvent, b: RewardEvent): number {
  return (b.completed_at ?? '').localeCompare(a.completed_at ?? '')
}

/** Nearest deadline first. Events without a deadline go last, in creation order. */
function byDeadline(a: RewardEvent, b: RewardEvent): number {
  if (a.deadline !== b.deadline) {
    if (a.deadline === null) return 1
    if (b.deadline === null) return -1
    return a.deadline.localeCompare(b.deadline)
  }
  return a.id - b.id
}

interface RowProps {
  event: RewardEvent
  to: string
  today: string
}

/** One row of the list: a link to the event's own page. */
function EventRow({ event, to, today }: RowProps) {
  const { t, locale } = useI18n()
  const count = event.stickers.length
  const completed = event.completed_at !== null
  const filled = { '--filled': `${(100 * count) / event.goal_count}%` } as CSSProperties
  const className = completed
    ? 'event-row event-row-completed'
    : event.is_expired
      ? 'event-row event-row-expired'
      : 'event-row'

  return (
    <li>
      <Link className={className} to={to}>
        <span className="event-row-main">
          <span className="event-row-title">{event.title}</span>
          <span className="event-row-tags">
            <span className="event-card-reward">
              {t('events.reward', { points: event.reward_points })}
            </span>
            {event.look !== 'stickers' && (
              <span className="event-row-look">{t(`events.lookTag.${event.look}`)}</span>
            )}
            {completed && event.completed_at !== null ? (
              <span className="event-row-done">
                {t('events.completedOn', {
                  date: parseUtc(event.completed_at).toLocaleDateString(locale),
                })}
              </span>
            ) : (
              <DeadlineBadge event={event} today={today} />
            )}
          </span>
        </span>
        <span className="event-row-progress">
          <span className="event-row-count">
            {t('events.progress', { count, goal: event.goal_count })}
          </span>
          <span
            className="event-row-meter"
            style={filled}
            role="img"
            aria-label={t('events.progressLabel', { count, goal: event.goal_count })}
          />
        </span>
        <span className="event-row-chevron" aria-hidden="true">
          ›
        </span>
      </Link>
    </li>
  )
}

export function RewardEventsPage() {
  const { familyId, ledgerId } = useParams<{ familyId: string; ledgerId: string }>()
  const { t } = useI18n()
  const { notify } = useToast()
  const navigate = useNavigate()
  const [board, setBoard] = useState<RewardEventBoard | null>(null)
  const [failed, setFailed] = useState(false)
  // "Today" for counting remaining days: the device calendar when loaded, advanced on each reload
  const [today, setToday] = useState('')

  const family = Number(familyId)
  const ledger = Number(ledgerId)

  const reload = useCallback(
    () =>
      rewardEvents
        .board(family, ledger)
        .then((result) => {
          setBoard(result)
          setToday(localDate(new Date()))
          setFailed(false)
        })
        .catch((error: unknown) => {
          setFailed(true)
          notify('error', t(errorMessageKey(error)))
        }),
    [family, ledger, notify, t],
  )

  useEffect(() => {
    setBoard(null)
    void reload()
  }, [reload])

  // Stickers placed on another device do not reach this screen
  useRefreshOnReturn(reload)

  /** Rethrow when creation fails (the input keeps its content). Opens the new event's page. */
  const create = async (event: NewRewardEvent) => {
    let created: RewardEvent
    try {
      created = await rewardEvents.create(family, ledger, event)
    } catch (error) {
      notify('error', t(errorMessageKey(error)))
      throw error
    }
    notify('success', t('events.created'))
    void navigate(eventPagePath(family, ledger, created.id))
  }

  if (board === null) {
    return failed ? (
      <div className="page">
        <p className="error">{t('events.unavailable')}</p>
        <Link to="/families">{t('events.toFamilies')}</Link>
      </div>
    ) : (
      <p className="loading">{t('common.loading')}</p>
    )
  }

  const open = board.events.filter((event) => event.completed_at === null)
  const inProgress = open.filter((event) => !event.is_expired).sort(byDeadline)
  const expired = open.filter((event) => event.is_expired).sort(byDeadline)
  const completed = board.events.filter((event) => event.completed_at !== null).sort(byCompletion)

  const rows = (events: RewardEvent[]) => (
    <ul className="event-list">
      {events.map((event) => (
        <EventRow
          key={event.id}
          event={event}
          to={eventPagePath(family, ledger, event.id)}
          today={today}
        />
      ))}
    </ul>
  )

  return (
    <div className="page">
      <div className="page-heading page-heading-row">
        <h1>{t('events.title', { name: board.display_name })}</h1>
        <Link className="page-heading-link" to={`/families/${family}/ledgers/${ledger}`}>
          {t('events.backToLedger')}
        </Link>
      </div>

      {board.can_modify && (
        // Keep it open when there are none yet (the first thing to do is create one)
        <details className="card event-create" open={board.events.length === 0}>
          <summary>{t('events.createTitle')}</summary>
          <p className="event-create-hint">{t('events.createHint')}</p>
          <RewardEventForm onCreate={create} today={today} />
        </details>
      )}

      {board.events.length === 0 ? (
        <p className="event-empty">
          {board.can_modify ? t('events.empty') : t('events.emptyChild')}
        </p>
      ) : (
        <>
          <p className="event-note">{t('events.listHint')}</p>
          {inProgress.length > 0 && (
            <section className="event-section">
              <h2 className="event-section-title">{t('events.inProgressSection')}</h2>
              {rows(inProgress)}
            </section>
          )}
          {expired.length > 0 && (
            <section className="event-section">
              <h2 className="event-section-title">{t('events.expiredSection')}</h2>
              {rows(expired)}
            </section>
          )}
          {completed.length > 0 && (
            <section className="event-section">
              <h2 className="event-section-title">{t('events.completedSection')}</h2>
              {rows(completed)}
            </section>
          )}
        </>
      )}
    </div>
  )
}
