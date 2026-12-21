/** System settings screen (edits the resolved value of env var > DB > default). */
import { useEffect, useState } from 'react'

import { ActionButton } from '../components/ActionButton'
import { PasskeyDomainNotice } from '../components/PasskeyDomainNotice'
import { useToast } from '../components/ToastNotification'
import { usePendingAction } from '../hooks/usePendingAction'
import { useReportError } from '../hooks/useReportError'
import { useI18n } from '../i18n'
import { api, errorMessageKey } from '../services/api'
import type { RelyingPartySettings } from '../services/relyingParty'
import { useAuth } from '../store/AuthContext'

interface SettingItem {
  key: string
  category: string
  label: string
  value_type: 'string' | 'integer' | 'boolean' | 'list'
  secret?: boolean
  choices?: [value: string, label: string][]
  /** If not empty, applying the change requires restarting that service. */
  restart_scopes: string[]
  /** A setting decided by environment variables only. Read-only (ADR-0056). */
  env_only?: boolean
  value: unknown
  default: unknown
  env_fallback: boolean
  stored: boolean
}

interface RestartRequirement {
  scopes: string[]
  keys: string[]
}

interface SaveResult {
  status: string
  restart_required: RestartRequirement | null
}

export function ConfigPage() {
  const { t } = useI18n()
  const { notify } = useToast()
  const reportError = useReportError()
  const { hasScope } = useAuth()
  const [items, setItems] = useState<SettingItem[]>([])
  const [edits, setEdits] = useState<Record<string, unknown>>({})
  const [pendingRestart, setPendingRestart] = useState<RestartRequirement | null>(null)

  const reload = () =>
    api.get<SettingItem[]>('/api/admin/config').then((data) => {
      setItems(data)
      setEdits({})
    })

  useEffect(() => {
    void reload().catch(reportError)
  }, [reportError])

  const [save, saving] = usePendingAction(async () => {
    // Saving can be rejected by the server (when a combination of settings is invalid).
    // Discarding the error shows nothing on screen and makes it look saved.
    try {
      const result = await api.put<SaveResult>('/api/admin/config', { values: edits })
      await reload()
      notify('success', t('common.saved'))
      setPendingRestart(result.restart_required)
    } catch (error) {
      notify('error', t(errorMessageKey(error)))
    }
  })

  const [requestRestart, restarting] = usePendingAction(async () => {
    try {
      await api.post('/api/admin/system/restart', {
        scopes: pendingRestart?.scopes ?? null,
        reason: 'system settings changed',
      })
      setPendingRestart(null)
      notify('success', t('config.restartRequested'))
    } catch (error) {
      // Keep the notice so the restart can be requested again
      notify('error', t(errorMessageKey(error)))
    }
  })

  const setValue = (key: string, value: unknown) => {
    setEdits((prev) => ({ ...prev, [key]: value }))
  }

  const currentValue = (item: SettingItem) => (item.key in edits ? edits[item.key] : item.value)

  // Use the translation if the dictionary has one; otherwise show the English the server returned.
  // Keeps the screen from breaking after a settings key is added and before its translation is.
  const translateOr = (key: string, fallback: string) => {
    const translated = t(key)
    return translated === key ? fallback : translated
  }

  const labelFor = (item: SettingItem) => translateOr(`config.field.${item.key}`, item.label)

  const choiceLabelFor = (item: SettingItem, value: string, label: string) =>
    translateOr(`config.choice.${item.key}.${value}`, label)

  /** Turns any setting value into a display string (never shows `[object Object]`). */
  const asText = (value: unknown): string => {
    if (value === null || value === undefined) return ''
    if (typeof value === 'string') return value
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
    if (Array.isArray(value)) return value.join(', ')
    return JSON.stringify(value)
  }

  const parseValue = (item: SettingItem, raw: string): unknown => {
    if (item.value_type === 'integer') return Number(raw)
    if (item.value_type === 'list') {
      return raw
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
    }
    return raw
  }

  const categories = [...new Set(items.map((i) => i.category))]

  // The two passkey settings are unusable if they disagree with the open URL, even when consistent with each other.
  // Extract them for comparison (uses the values being edited, so a fix shows up immediately).
  const rpIdItem = items.find((item) => item.key === 'WEBAUTHN_RP_ID')
  const originItem = items.find((item) => item.key === 'WEBAUTHN_ORIGIN')
  const passkeyDomain =
    rpIdItem && originItem
      ? {
          settings: {
            rpId: asText(currentValue(rpIdItem)),
            origin: asText(currentValue(originItem)),
          },
        }
      : null

  const applyPasskeyDomain = (next: RelyingPartySettings) => {
    setEdits((prev) => ({ ...prev, WEBAUTHN_RP_ID: next.rpId, WEBAUTHN_ORIGIN: next.origin }))
  }

  return (
    <div className="card">
      <h1>{t('config.title')}</h1>

      {pendingRestart && (
        <div className="notice">
          <p>{t('config.restartRequired', { keys: pendingRestart.keys.join(', ') })}</p>
          {hasScope('system:manage') ? (
            <ActionButton type="button" pending={restarting} onClick={requestRestart}>
              {t('config.restartNow')}
            </ActionButton>
          ) : (
            <p>{t('config.restartNeedsPermission')}</p>
          )}
        </div>
      )}

      {categories.map((category) => (
        <section key={category}>
          <h2>{t(`config.category.${category}`)}</h2>
          {category === 'passkey' && passkeyDomain && (
            <PasskeyDomainNotice
              settings={passkeyDomain.settings}
              location={window.location}
              onApply={applyPasskeyDomain}
            />
          )}
          {items
            .filter((item) => item.category === category)
            .map((item) => (
              <label key={item.key} className="config-row">
                <span>
                  {labelFor(item)} <code>{item.key}</code>
                  {item.env_only && <em>{t('config.envOnly')}</em>}
                  {item.env_fallback && !item.env_only && <em> ({t('config.envFallback')})</em>}
                  {item.restart_scopes.length > 0 && <em> ({t('config.needsRestart')})</em>}
                </span>
                {item.value_type === 'boolean' ? (
                  <input
                    type="checkbox"
                    checked={Boolean(currentValue(item))}
                    onChange={(e) => {
                      setValue(item.key, e.target.checked)
                    }}
                  />
                ) : item.choices ? (
                  <select
                    value={asText(currentValue(item))}
                    onChange={(e) => {
                      setValue(item.key, e.target.value)
                    }}
                  >
                    {item.choices.map(([value, label]) => (
                      <option key={value} value={value}>
                        {choiceLabelFor(item, value, label)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    disabled={item.env_only}
                    type={
                      item.secret ? 'password' : item.value_type === 'integer' ? 'number' : 'text'
                    }
                    value={asText(currentValue(item))}
                    onChange={(e) => {
                      setValue(item.key, parseValue(item, e.target.value))
                    }}
                  />
                )}
              </label>
            ))}
        </section>
      ))}
      <ActionButton
        type="button"
        pending={saving}
        onClick={save}
        disabled={Object.keys(edits).length === 0}
      >
        {t('config.save')}
      </ActionButton>
    </div>
  )
}
