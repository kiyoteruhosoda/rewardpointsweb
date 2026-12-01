/**
 * One event on its own page (task #1144, ADR-0042).
 *
 * The URL (`/families/:familyId/ledgers/:ledgerId/events/:eventId`) is meant to be opened directly:
 * from a home-screen bookmark, an NFC tag or another app. So the page shows the one card large,
 * offers to copy its own URL, and explains in words when it cannot open (no access to the family,
 * deleted event, wrong number) with a way back.
 *
 * Sticking works as on the old board: the sticker shows at once, is replaced by the server's
 * version on reply, and on failure the page reloads. The last sticker puts points into the ledger,
 * so the family (balances in the navigation; ADR-0021) is reloaded after completion.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { RewardEventCard, type RewardEventAction } from '../components/RewardEventCard'
import { useToast } from '../components/ToastNotification'
import { useRefreshOnReturn } from '../hooks/useRefreshOnReturn'
import { useI18n } from '../i18n'
import { ApiError, errorMessageKey } from '../services/api'
import { localDate } from '../services/eventDeadline'
import {
  eventListPath,
  eventPagePath,
  rewardEvents,
  type RewardEvent,
  type RewardEventPage as RewardEventPageData,
} from '../services/rewardEvents'
import { useFamily } from '../store/FamilyContext'

/** Why the page could not open the event. Each has its own wording and way back. */
type Unavailable = 'missing' | 'forbidden' | 'failed'

function unavailableReason(error: unknown): Unavailable {
  if (!(error instanceof ApiError)) return 'failed'
  if (error.code === 'reward_event_not_found') return 'missing'
  if (error.status === 403 || error.status === 404) return 'forbidden'
  return 'failed'
}

/** A path segment is a usable id only when it is a positive whole number. */
function idFrom(segment: string | undefined): number | null {
  if (segment === undefined || !/^\d+$/.test(segment)) return null
  const value = Number(segment)
  return value > 0 ? value : null
}

/** The page's own URL, with a button to copy it (for NFC tags and bookmarks). */
function EventPageAddress({ address }: { address: string }) {
  const { t } = useI18n()
  const { notify } = useToast()
  const field = useRef<HTMLInputElement>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
      notify('success', t('events.urlCopied'))
    } catch {
      // No clipboard (e.g. not a secure context): select the text so it can be copied by hand
      field.current?.select()
      notify('error', t('events.urlCopyFailed'))
    }
  }

  return (
    <section className="card event-address">
      <h2 className="event-address-title">{t('events.urlTitle')}</h2>
      <p className="event-address-hint">{t('events.urlHint')}</p>
      <div className="event-address-row">
        <label className="event-address-field">
          <span className="visually-hidden">{t('events.urlTitle')}</span>
          <input
            ref={field}
            type="text"
            readOnly
            value={address}
            onFocus={(focusEvent) => {
              focusEvent.target.select()
            }}
          />
        </label>
        <button
          type="button"
          className="event-address-copy"
          onClick={() => {
            void copy()
          }}
        >
          {t('events.urlCopy')}
        </button>
      </div>
    </section>
  )
}

export function RewardEventPage() {
  const params = useParams<{ familyId: string; ledgerId: string; eventId: string }>()
  const { t } = useI18n()
  const { notify } = useToast()
  const navigate = useNavigate()
  const { reload: reloadFamily } = useFamily()
  const [page, setPage] = useState<RewardEventPageData | null>(null)
  const [unavailable, setUnavailable] = useState<Unavailable | null>(null)
  const [today, setToday] = useState('')
  const [freshNumber, setFreshNumber] = useState<number | null>(null)
  const [justCompleted, setJustCompleted] = useState(false)
  const [pending, setPending] = useState<RewardEventAction | null>(null)

  const family = idFrom(params.familyId)
  const ledger = idFrom(params.ledgerId)
  const eventId = idFrom(params.eventId)

  const reload = useCallback(async () => {
    if (family === null || ledger === null || eventId === null) {
      setUnavailable(family === null || ledger === null ? 'forbidden' : 'missing')
      return
    }
    try {
      setPage(await rewardEvents.one(family, ledger, eventId))
      setToday(localDate(new Date()))
      setUnavailable(null)
    } catch (error) {
      setPage(null)
      setUnavailable(unavailableReason(error))
    }
  }, [family, ledger, eventId])

  useEffect(() => {
    setPage(null)
    setUnavailable(null)
    setJustCompleted(false)
    void reload()
  }, [reload])

  // Stickers placed on another device do not reach this screen
  useRefreshOnReturn(reload)

  if (page === null || family === null || ledger === null) {
    if (unavailable === null) return <p className="loading">{t('common.loading')}</p>
    return <EventUnavailable reason={unavailable} family={family} ledger={ledger} />
  }

  const event = page.event
  const listPath = eventListPath(family, ledger)

  const replace = (updated: RewardEvent) => {
    setPage((current) => (current === null ? current : { ...current, event: updated }))
  }

  /** Run one action at a time. On failure, report it and reload (dropping what was shown early). */
  const run = async (action: RewardEventAction, work: () => Promise<void>, rethrow = false) => {
    if (pending !== null) return
    setPending(action)
    try {
      await work()
    } catch (error) {
      notify('error', t(errorMessageKey(error)))
      await reload()
      if (rethrow) throw error
    } finally {
      setPending(null)
    }
  }

  const stick = () => {
    const number = event.stickers.length + 1
    void run('stick', async () => {
      // Show the sticker without waiting for the reply. If the tap feels slow, it gets tapped twice.
      replace({
        ...event,
        stickers: [...event.stickers, { number, stuck_at: new Date().toISOString() }],
      })
      setFreshNumber(number)
      const updated = await rewardEvents.stick(family, ledger, event.id, number)
      replace(updated)
      if (updated.completed_at !== null && event.completed_at === null) {
        setJustCompleted(true)
        notify('success', t('events.completed', { points: updated.reward_points }))
        await reloadFamily()
      }
    })
  }

  const peel = () => {
    const number = event.stickers.length
    if (!window.confirm(t('events.confirmPeel', { number }))) return
    void run('peel', async () => {
      replace(await rewardEvents.peel(family, ledger, event.id, number))
    })
  }

  /** Rethrows on failure (keeps the deadline input open). */
  const changeDeadline = (deadline: string | null) =>
    run(
      'deadline',
      async () => {
        replace(await rewardEvents.changeDeadline(family, ledger, event.id, deadline))
      },
      true,
    )

  const remove = () => {
    if (!window.confirm(t('events.confirmRemove', { title: event.title }))) return
    void run('remove', async () => {
      await rewardEvents.remove(family, ledger, event.id)
      notify('success', t('events.removed'))
      void navigate(listPath, { replace: true })
    })
  }

  return (
    <div className="page event-page">
      <div className="page-heading page-heading-row">
        <h1>{t('events.pageTitle', { name: page.display_name })}</h1>
        <div className="page-heading-links">
          <Link className="page-heading-link" to={listPath}>
            {t('events.backToList')}
          </Link>
          <Link className="page-heading-link" to={`/families/${family}/ledgers/${ledger}`}>
            {t('events.backToLedger')}
          </Link>
        </div>
      </div>

      {!page.can_modify && <p className="event-note">{t('events.readOnly')}</p>}

      <RewardEventCard
        event={event}
        canModify={page.can_modify}
        pending={pending}
        freshNumber={freshNumber}
        freshlyCompleted={justCompleted}
        today={today}
        onStick={stick}
        onChangeDeadline={changeDeadline}
        onPeel={peel}
        onRemove={remove}
      />

      <EventPageAddress
        address={`${window.location.origin}${eventPagePath(family, ledger, event.id)}`}
      />
    </div>
  )
}

interface UnavailableProps {
  reason: Unavailable
  family: number | null
  ledger: number | null
}

/** Why the event cannot be shown, in words, with a way back. */
function EventUnavailable({ reason, family, ledger }: UnavailableProps) {
  const { t } = useI18n()
  const message =
    reason === 'missing'
      ? t('events.pageMissing')
      : reason === 'forbidden'
        ? t('events.pageForbidden')
        : t('events.pageFailed')
  // Without access to the family the event list would refuse too, so lead to the families instead
  const back =
    reason !== 'forbidden' && family !== null && ledger !== null ? (
      <Link className="page-heading-link" to={eventListPath(family, ledger)}>
        {t('events.backToList')}
      </Link>
    ) : (
      <Link className="page-heading-link" to="/families">
        {t('events.toFamilies')}
      </Link>
    )

  return (
    <div className="page">
      <div className="card event-unavailable" role="alert">
        <h1 className="event-unavailable-title">{t('events.pageUnavailableTitle')}</h1>
        <p>{message}</p>
        <div className="page-heading-links">{back}</div>
      </div>
    </div>
  )
}
