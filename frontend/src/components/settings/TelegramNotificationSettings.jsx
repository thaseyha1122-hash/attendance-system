import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  FileText,
  MapPinned,
  MessageSquareText,
  RefreshCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'

const TABS = [
  { id: 'bot',       icon: Bot,               label: 'Bot & Groups' },
  { id: 'events',    icon: ShieldCheck,       label: 'Alert Events' },
  { id: 'templates', icon: MessageSquareText, label: 'Templates & Preview' },
  { id: 'logs',      icon: FileText,          label: 'Recent Logs' },
]

const SAMPLE = {
  name: 'Sokha Chan',
  employee_id: 'EMP-1042',
  department: 'Outdoor Sales',
  date: '18 May 2026',
  time: '08:12 AM',
  check_in: '08:12 AM',
  check_out: '05:18 PM',
  working_hours: '9h 06m',
  status: 'Verified',
  location: 'Phnom Penh Office',
  late_minutes: '17',
  deduction_amount: '2.50',
  request_type: 'Manual Check In',
  reason: 'Traffic delay during customer visit.',
}

const FALLBACK_VARIABLES = [
  '{name}',
  '{employee_id}',
  '{department}',
  '{date}',
  '{time}',
  '{check_in}',
  '{check_out}',
  '{working_hours}',
  '{status}',
  '{location}',
  '{late_minutes}',
  '{deduction_amount}',
  '{request_type}',
  '{reason}',
]

const TEMPLATE_META = {
  check_in_success: { label: 'Check In Success' },
  check_out_success: { label: 'Check Out Success' },
  late_attendance: { label: 'Late Attendance Alert' },
  permission_request: { label: 'Permission Request' },
}

const TOGGLE_GROUPS = [
  {
    id: 'attendance',
    title: 'Attendance Notifications',
    icon: Clock,
    description: 'Core employee attendance lifecycle alerts.',
    items: [
      ['telegram_alert_check_in_success', 'Check In Success'],
      ['telegram_alert_check_out_success', 'Check Out Success'],
      ['telegram_alert_late_check_in', 'Late Check In Alert'],
      ['telegram_alert_missing_check_out', 'Missing Check Out Alert'],
      ['telegram_alert_attendance_edited', 'Attendance Edited Alert'],
    ],
  },
  {
    id: 'permission',
    title: 'Permission Request Notifications',
    icon: ClipboardList,
    description: 'Request, approval, and correction workflow notifications.',
    items: [
      ['telegram_alert_permission_new', 'New Permission Request'],
      ['telegram_alert_permission_approved', 'Permission Approved'],
      ['telegram_alert_permission_rejected', 'Permission Rejected'],
      ['telegram_alert_manual_check_in', 'Manual Check In Request'],
      ['telegram_alert_missing_check_out_request', 'Missing Check Out Request'],
    ],
  },
  {
    id: 'outdoor',
    title: 'Outdoor Sales Notifications',
    icon: MapPinned,
    description: 'Field check-ins, customer visits, reports, and route alerts.',
    items: [
      ['telegram_alert_outdoor_check_in', 'Outdoor Check In'],
      ['telegram_alert_visit_started', 'Customer Visit Started'],
      ['telegram_alert_visit_completed', 'Customer Visit Completed'],
      ['telegram_alert_daily_report', 'Daily Report Submitted'],
      ['telegram_alert_route_tracking', 'Route Tracking Alert'],
    ],
  },
  {
    id: 'security',
    title: 'Security & Login Notifications',
    icon: ShieldCheck,
    description: 'Instant alerts for successful and failed account sign-in attempts.',
    items: [
      ['telegram_alert_login_success', 'Successful Login Alert'],
      ['telegram_alert_login_failed', 'Failed Login Attempt Alert'],
    ],
  },
]

const LATE_ITEMS = [
  ['telegram_late_notify_admin_group', 'Notify Admin Group'],
  ['telegram_late_notify_employee', 'Notify Employee'],
  ['telegram_late_include_deduction_amount', 'Include Deduction Amount'],
  ['telegram_late_include_late_minutes', 'Include Late Minutes'],
]

const GROUP_DESTINATIONS = [
  {
    event_key: 'login_security',
    name: 'Login & Security Alerts Group',
    title: 'Login & Security Alerts',
    description: 'Telegram group or topic for successful sign-ins and failed attempt alerts.',
    placeholder: '-1005555555555',
  },
  {
    event_key: 'office_attendance',
    name: 'Office Staff Attendance Group',
    title: 'Office Staff Attendance',
    description: 'Check-in and check-out messages only for Office Staff employees.',
    placeholder: '-1001111111111',
  },
  {
    event_key: 'outdoor_attendance',
    name: 'Outdoor Sales Attendance Group',
    title: 'Outdoor Sales Attendance',
    description: 'Check-in and check-out messages only for Outdoor Sales employees.',
    placeholder: '-1002222222222',
  },
  {
    event_key: 'outdoor_visit',
    name: 'Customer Visit Group',
    title: 'Customer Visit Notifications',
    description: 'Sent when an outdoor sales employee submits a customer visit. Includes seller info, customer details, GPS map link, and photo URLs.',
    placeholder: '-1009999999999',
    textOnly: true,
  },
  {
    event_key: 'office_permission_request',
    name: 'Office Staff Permission Request Group',
    title: 'Office Staff Permission Request',
    description: 'New request and approval/rejection messages only for Office Staff employees.',
    placeholder: '-1003333333333',
  },
  {
    event_key: 'outdoor_permission_request',
    name: 'Outdoor Sales Permission Request Group',
    title: 'Outdoor Sales Permission Request',
    description: 'New request and approval/rejection messages only for Outdoor Sales employees.',
    placeholder: '-1004444444444',
  },
  {
    event_key: 'office_late_attendance',
    name: 'Office Staff Late Attendance Group',
    title: 'Office Staff Late Attendance',
    description: 'Late check-in alerts only for Office Staff employees.',
    placeholder: '-1005555555555',
  },
  {
    event_key: 'outdoor_late_attendance',
    name: 'Outdoor Sales Late Attendance Group',
    title: 'Outdoor Sales Late Attendance',
    description: 'Late check-in alerts only for Outdoor Sales employees.',
    placeholder: '-1006666666666',
  },
]

function applyTemplate(template) {
  return String(template || '').replace(/\{[a-z_]+\}/g, (match) => SAMPLE[match.slice(1, -1)] ?? match)
}

function mapTemplates(rows = []) {
  return rows.reduce((acc, row) => {
    acc[row.type] = row
    return acc
  }, {})
}

function mapDestinations(rows = []) {
  return GROUP_DESTINATIONS.reduce((acc, item) => {
    const row = rows.find((dest) => dest.event_key === item.event_key) || {}
    acc[item.event_key] = {
      ...item,
      ...row,
      name: row.name || item.name,
      chat_id: row.chat_id || '',
      message_thread_id: row.message_thread_id || '',
      enabled: Boolean(row.id ? row.enabled : false),
      send_photo: Boolean(row.send_photo),
    }
    return acc
  }, {})
}

export default function TelegramNotificationSettings({ notify }) {
  const [activeTab, setActiveTab] = useState('bot')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testingDestination, setTestingDestination] = useState(null)
  const [showDestinations, setShowDestinations] = useState(true)
  const [expandedDestKey, setExpandedDestKey] = useState(null)
  const [showToken, setShowToken] = useState(false)
  const [settings, setSettings] = useState({
    enabled: true,
    bot_token: '',
    chat_id: '',
    webhook_url: '',
    status: 'disconnected',
    last_notification_sent_at: null,
  })
  const [toggles, setToggles] = useState({})
  const [templates, setTemplates] = useState({})
  const [destinations, setDestinations] = useState({})
  const [variables, setVariables] = useState(FALLBACK_VARIABLES)
  const [activeTemplate, setActiveTemplate] = useState('check_in_success')
  const [logs, setLogs] = useState([])

  const template = templates[activeTemplate]
  const preview = useMemo(() => applyTemplate(template?.message_template), [template?.message_template])
  const connected = settings.status === 'connected'

  const notifyRef = useRef(notify)
  notifyRef.current = notify

  const showNotice = useCallback((text, ok = true) => notifyRef.current?.(text, ok), [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [res, destinationRes] = await Promise.all([
        api.get('/telegram-notifications'),
        api.get('/telegram-destinations'),
      ])
      setSettings((current) => ({ ...current, ...(res.data.settings || {}) }))
      setToggles(res.data.toggles || {})
      setTemplates(mapTemplates(res.data.templates || []))
      setDestinations(mapDestinations(destinationRes.data || []))
      setVariables(res.data.variables?.length ? res.data.variables : FALLBACK_VARIABLES)
      setLogs(res.data.logs || [])
    } catch {
      showNotice('Could not load Telegram notification settings.', false)
    } finally {
      setLoading(false)
    }
  }, [showNotice])

  useEffect(() => {
    loadData()
  }, [loadData])

  const setSetting = (key, value) => setSettings((current) => ({ ...current, [key]: value }))
  const toggle = (key) => setToggles((current) => ({ ...current, [key]: !current[key] }))
  const setDestinationField = (eventKey, key, value) => {
    setDestinations((current) => ({
      ...current,
      [eventKey]: {
        ...current[eventKey],
        [key]: value,
      },
    }))
  }
  const setTemplateField = (key, value) => {
    setTemplates((current) => ({
      ...current,
      [activeTemplate]: {
        ...current[activeTemplate],
        [key]: value,
      },
    }))
  }

  const saveAll = async () => {
    setSaving(true)
    try {
      await api.put('/telegram-notifications/settings', {
        enabled: Boolean(settings.enabled),
        bot_token: settings.bot_token || '',
        chat_id: settings.chat_id || '',
        webhook_url: settings.webhook_url || '',
      })
      await api.put('/telegram-notifications/toggles', { toggles })
      const destinationErrors = []
      await Promise.all(GROUP_DESTINATIONS.map(async ({ event_key }) => {
        const destination = destinations[event_key]
        if (!destination) return null

        const chatId = destination.chat_id ? String(destination.chat_id).trim() : ''
        if (!destination.id && !chatId) return null

        const payload = {
          name: destination.name || GROUP_DESTINATIONS.find((item) => item.event_key === event_key)?.name,
          event_key,
          chat_id: chatId,
          message_thread_id: destination.message_thread_id ? Number(destination.message_thread_id) : null,
          enabled: Boolean(destination.enabled && chatId),
          send_photo: Boolean(destination.send_photo),
        }

        try {
          return destination.id
            ? await api.put(`/telegram-destinations/${destination.id}`, payload)
            : await api.post('/telegram-destinations', payload)
        } catch (err) {
          const msg = err.response?.data?.message || err.message
          destinationErrors.push(`${payload.name}: ${msg}`)
        }
      }))
      if (template?.id) {
        const updated = await api.put(`/telegram-notifications/templates/${template.id}`, {
          message_template: template.message_template || '',
          is_active: Boolean(template.is_active),
        })
        setTemplates((current) => ({ ...current, [updated.data.type]: updated.data }))
      }
      await loadData()
      if (destinationErrors.length > 0) {
        showNotice(`Settings saved, but destination notice: ${destinationErrors.join('; ')}`, false)
      } else {
        showNotice('Telegram notification settings saved.')
      }
    } catch (ex) {
      showNotice(ex.response?.data?.message || 'Failed to save Telegram notification settings.', false)
    } finally {
      setSaving(false)
    }
  }

  const testConnection = async () => {
    setTesting(true)
    try {
      const res = await api.post('/telegram-notifications/test-connection')
      setSettings((current) => ({ ...current, ...(res.data.settings || {}), status: 'connected' }))
      showNotice(res.data.message || 'Telegram bot connection is active.')
    } catch (ex) {
      setSettings((current) => ({ ...current, status: 'disconnected' }))
      showNotice(ex.response?.data?.message || 'Telegram connection failed.', false)
    } finally {
      setTesting(false)
    }
  }

  const sendTest = async () => {
    if (!template?.message_template?.trim()) {
      showNotice('Template message is empty.', false)
      return
    }
    setTesting(true)
    try {
      const res = await api.post('/telegram-notifications/test', {
        type: activeTemplate,
        message: preview,
      })
      setSettings((current) => ({ ...current, ...(res.data.settings || {}) }))
      setLogs(res.data.logs || [])
      showNotice(res.data.message || 'Test notification sent successfully.')
    } catch (ex) {
      showNotice(ex.response?.data?.message || 'Could not send test notification.', false)
    } finally {
      setTesting(false)
    }
  }

  const testDestination = async (eventKey) => {
    const destination = destinations[eventKey]
    if (!destination?.id) {
      showNotice('Save this group destination before testing it.', false)
      return
    }

    setTestingDestination(eventKey)
    try {
      const res = await api.post(`/telegram-destinations/${destination.id}/test`)
      showNotice(res.data.message || 'Test message sent successfully.')
    } catch (ex) {
      showNotice(ex.response?.data?.message || 'Could not send destination test message.', false)
    } finally {
      setTestingDestination(null)
    }
  }

  const insertVariable = (variable) => {
    setTemplateField('message_template', `${template?.message_template || ''}${variable}`)
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200/85 bg-white p-10 text-center text-sm font-semibold text-slate-500 shadow-2xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        Loading Telegram notification system…
      </div>
    )
  }

  const activeDestCount = GROUP_DESTINATIONS.filter((item) => Boolean(destinations[item.event_key]?.enabled)).length

  return (
    <div className="space-y-4 pb-20 lg:pb-6">
      {/* Header Card */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/85 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-400">
            <Send size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-950 dark:text-white">Telegram Notifications</h2>
              <StatusPill active={connected} variant={connected ? 'success' : 'error'} icon={connected ? Wifi : WifiOff} label={connected ? 'Connected' : 'Disconnected'} />
              <StatusPill active={Boolean(settings.enabled)} variant={settings.enabled ? 'success' : 'muted'} label={settings.enabled ? 'Enabled' : 'Disabled'} />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {settings.last_notification_sent_at
                ? `Last notification sent ${new Date(settings.last_notification_sent_at).toLocaleString()}`
                : 'Configure your Telegram bot, group destinations, alert events, and message templates.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={saveAll}
          disabled={saving}
          className="hidden h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60 lg:inline-flex"
        >
          <Save size={15} />
          {saving ? 'Saving…' : 'Save Telegram Settings'}
        </button>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-950/50">
        {TABS.map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={clsx(
                'inline-flex h-9 items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition',
                active
                  ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-emerald-400 dark:ring-slate-700'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/60 dark:hover:text-white',
              )}
            >
              <Icon size={14} className={active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'} />
              <span>{t.label}</span>
              {t.id === 'bot' && (
                <span className="rounded-full bg-emerald-100/90 px-1.5 py-0.2 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                  {activeDestCount}/{GROUP_DESTINATIONS.length}
                </span>
              )}
              {t.id === 'logs' && logs.length > 0 && (
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {logs.length}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Tab 1: Bot & Group Destinations */}
      {activeTab === 'bot' && (
        <div className="space-y-4">
          <SettingsSection icon={Bot} title="Telegram Bot Connection" description="Connect your Telegram bot token and default fallback group.">
            <ToggleCard
              title="Enable Telegram Notifications"
              description="Allow the system to send attendance, permission, and outdoor sales alerts to Telegram."
              checked={Boolean(settings.enabled)}
              onChange={() => setSetting('enabled', !settings.enabled)}
            />
            <div className="grid gap-4 lg:grid-cols-2">
              <Field label="Bot Token">
                <div className="relative">
                  <input
                    className={clsx(inputCls, 'pr-10 font-mono')}
                    type={showToken ? 'text' : 'password'}
                    value={settings.bot_token || ''}
                    onChange={(event) => setSetting('bot_token', event.target.value)}
                    placeholder="1234567890:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  />
                  <button
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    type="button"
                    onClick={() => setShowToken((value) => !value)}
                    aria-label={showToken ? 'Hide bot token' : 'Show bot token'}
                  >
                    {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>
              <Field label="Default Chat ID / Group ID">
                <input
                  className={clsx(inputCls, 'font-mono')}
                  value={settings.chat_id || ''}
                  onChange={(event) => setSetting('chat_id', event.target.value)}
                  placeholder="-1001234567890"
                />
              </Field>
              <Field label="Webhook URL" wide>
                <input
                  className={clsx(inputCls, 'font-mono text-xs')}
                  value={settings.webhook_url || ''}
                  onChange={(event) => setSetting('webhook_url', event.target.value)}
                  placeholder="https://your-domain.com/api/telegram/webhook"
                />
              </Field>
            </div>
            <div className="flex flex-wrap gap-3">
              <SecondaryButton icon={Wifi} onClick={testConnection} loading={testing}>
                Test Connection
              </SecondaryButton>
            </div>
          </SettingsSection>

          {/* Group Destinations Clickable List */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setShowDestinations((v) => !v)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
            >
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-400">
                  <Send size={17} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-950 dark:text-white">Group Destinations</h3>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                      {activeDestCount}/{GROUP_DESTINATIONS.length} active
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click any destination in the list to configure its Telegram group chat ID.
                  </p>
                </div>
              </div>
              <ChevronDown
                size={18}
                className={clsx('shrink-0 text-slate-400 transition-transform duration-200', showDestinations && 'rotate-180')}
              />
            </button>

            {showDestinations && (
              <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                {GROUP_DESTINATIONS.map((item) => {
                  const destination = destinations[item.event_key] || item
                  const enabled = Boolean(destination.enabled)
                  const isVisit = item.event_key === 'outdoor_visit'
                  const isExpanded = expandedDestKey === item.event_key

                  return (
                    <div key={item.event_key} className="bg-white dark:bg-slate-900">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setExpandedDestKey((prev) => (prev === item.event_key ? null : item.event_key))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setExpandedDestKey((prev) => (prev === item.event_key ? null : item.event_key))
                          }
                        }}
                        className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                            {item.textOnly && (
                              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                                Text Only
                              </span>
                            )}
                            <span className={clsx(
                              'rounded-full px-2 py-0.5 text-[10px] font-bold',
                              enabled
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                            )}>
                              {enabled ? 'Enabled' : 'Disabled'}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {destination.chat_id ? `Chat ID: ${destination.chat_id}` : item.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-3" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            onClick={() => setDestinationField(item.event_key, 'enabled', !enabled)}
                            className={clsx('relative h-6 w-11 rounded-full transition-colors', enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600')}
                          >
                            <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', enabled ? 'left-[22px]' : 'left-0.5')} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedDestKey((prev) => (prev === item.event_key ? null : item.event_key))}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            aria-label={`Toggle ${item.title}`}
                          >
                            <ChevronDown
                              size={16}
                              className={clsx('transition-transform duration-200', isExpanded && 'rotate-180')}
                            />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/40">
                          <p className="mb-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.description}</p>
                          {!item.textOnly && (
                            <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                              <div className="flex items-center gap-2">
                                <Camera size={14} className="text-slate-400" />
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Send Photo with Alert</span>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={Boolean(destination.send_photo)}
                                onClick={() => setDestinationField(item.event_key, 'send_photo', !destination.send_photo)}
                                className={clsx('relative h-6 w-11 rounded-full transition-colors', destination.send_photo ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600')}
                              >
                                <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', destination.send_photo ? 'left-[22px]' : 'left-0.5')} />
                              </button>
                            </div>
                          )}
                          <div className="grid gap-3 lg:grid-cols-[1fr_140px_auto]">
                            <Field label="Group Chat ID">
                              <input
                                className={clsx(inputCls, 'font-mono')}
                                value={destination.chat_id || ''}
                                onChange={(event) => setDestinationField(item.event_key, 'chat_id', event.target.value)}
                                placeholder={item.placeholder}
                              />
                            </Field>
                            <Field label="Topic ID">
                              <input
                                className={clsx(inputCls, 'font-mono')}
                                value={destination.message_thread_id || ''}
                                onChange={(event) => setDestinationField(item.event_key, 'message_thread_id', event.target.value)}
                                placeholder="Optional"
                                type="number"
                                min="1"
                              />
                            </Field>
                            <div className="flex items-end">
                              <SecondaryButton
                                icon={Wifi}
                                onClick={() => testDestination(item.event_key)}
                                loading={testingDestination === item.event_key}
                              >
                                {isVisit ? 'Test Visit' : 'Test'}
                              </SecondaryButton>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Alert Events */}
      {activeTab === 'events' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {TOGGLE_GROUPS.map((group) => (
            <SettingsSection key={group.id} icon={group.icon} title={group.title} description={group.description}>
              <div className="space-y-2.5">
                {group.items.map(([key, label]) => (
                  <ToggleCard
                    key={key}
                    title={label}
                    checked={Boolean(toggles[key])}
                    onChange={() => toggle(key)}
                  />
                ))}
              </div>
            </SettingsSection>
          ))}

          <div className="lg:col-span-2">
            <SettingsSection icon={AlertTriangle} title="Late Attendance Alerts" description="Control who receives late alerts and which payroll details appear.">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {LATE_ITEMS.map(([key, label]) => (
                  <ToggleCard
                    key={key}
                    title={label}
                    checked={Boolean(toggles[key])}
                    onChange={() => toggle(key)}
                  />
                ))}
              </div>
            </SettingsSection>
          </div>
        </div>
      )}

      {/* Tab 3: Message Templates & Live Preview */}
      {activeTab === 'templates' && (
        <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
          <SettingsSection icon={MessageSquareText} title="Message Template Editor" description="Customize Telegram message formats with live variables.">
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(templates).map(([type, row]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setActiveTemplate(type)}
                  className={clsx(
                    'rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition',
                    activeTemplate === type
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/15 dark:border-emerald-500/70 dark:bg-emerald-950/30 dark:text-emerald-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-200 hover:bg-emerald-50/40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
                  )}
                >
                  {TEMPLATE_META[type]?.label || row.type}
                </button>
              ))}
            </div>

            <ToggleCard
              title="Template Active"
              description="Inactive templates remain saved but are not used by automation."
              checked={Boolean(template?.is_active)}
              onChange={() => setTemplateField('is_active', !template?.is_active)}
            />

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">Message Template</span>
              <textarea
                className="min-h-[220px] w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono text-xs leading-relaxed text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                value={template?.message_template || ''}
                onChange={(event) => setTemplateField('message_template', event.target.value)}
                placeholder="Write Telegram message template…"
              />
            </label>

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Insert Variable</p>
              <div className="flex flex-wrap gap-1.5">
                {variables.map((variable) => (
                  <button
                    key={variable}
                    type="button"
                    onClick={() => insertVariable(variable)}
                    className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    {variable}
                  </button>
                ))}
              </div>
            </div>
          </SettingsSection>

          <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
            <SettingsSection icon={Sparkles} title="Live Preview & Test" description="Preview the rendered message and send a test notification.">
              <TelegramPreview message={preview} />
              <div className="flex flex-wrap gap-2.5">
                <PrimaryButton icon={Send} onClick={sendTest} loading={testing}>
                  Send Test Message
                </PrimaryButton>
                <SecondaryButton icon={RefreshCcw} onClick={loadData}>
                  Refresh
                </SecondaryButton>
              </div>
            </SettingsSection>
          </div>
        </div>
      )}

      {/* Tab 4: Recent Logs */}
      {activeTab === 'logs' && (
        <SettingsSection
          icon={FileText}
          title="Recent Telegram Logs"
          description="Latest Telegram messages dispatched by the system."
          action={(
            <SecondaryButton icon={RefreshCcw} onClick={loadData}>
              Refresh
            </SecondaryButton>
          )}
        >
          {logs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm font-semibold text-slate-400 dark:border-slate-800">
              No Telegram logs yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
              {logs.map((log) => {
                const timestamp = log.sent_at || log.created_at
                const pillVariant = log.status === 'sent' ? 'success' : log.status === 'failed' ? 'error' : 'muted'
                return (
                  <div key={log.id} className="bg-white p-4 transition hover:bg-slate-50/70 dark:bg-slate-900 dark:hover:bg-slate-800/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{log.message_type}</p>
                        {timestamp && (
                          <span className="text-[11px] text-slate-400">
                            {new Date(timestamp).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <StatusPill active={log.status === 'sent'} variant={pillVariant} label={log.status} />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {log.telegram_message}
                    </p>
                    {log.error_message && (
                      <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                        <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                        <span>{log.error_message}</span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </SettingsSection>
      )}

      {/* Mobile Sticky Save */}
      <div className="sticky bottom-4 z-10 lg:hidden">
        <button
          type="button"
          onClick={saveAll}
          disabled={saving}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save size={16} />
          {saving ? 'Saving…' : 'Save Telegram Settings'}
        </button>
      </div>
    </div>
  )
}

function SettingsSection({ icon: Icon, title, description, action, children }) {
  return (
    <section className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-400">
            <Icon size={17} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">{title}</h3>
            {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="space-y-3.5">{children}</div>
    </section>
  )
}

function ToggleCard({ title, description, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700">
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900 dark:text-white sm:text-sm sm:font-semibold">{title}</p>
        {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={clsx('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600')}
      >
        <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  )
}

function TelegramPreview({ message }) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-[#eef7ff] p-4 dark:border-slate-800 dark:bg-slate-950">
      <div className="mb-3 flex items-center gap-3">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-[#2aabee] text-white">
          <Bot size={18} />
        </div>
        <div>
          <p className="text-xs font-bold text-slate-900 dark:text-white">Attendance Bot</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Real-time preview</p>
        </div>
      </div>
      <div className="rounded-xl bg-white px-4 py-3 shadow-2xs dark:bg-slate-900">
        <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-100">{message}</pre>
      </div>
    </div>
  )
}

function Field({ label, children, wide = false }) {
  return (
    <label className={clsx('block', wide && 'lg:col-span-2')}>
      <span className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">{label}</span>
      {children}
    </label>
  )
}

function StatusPill({ active, label, variant, icon: CustomIcon }) {
  const resolvedVariant = variant || (active ? 'success' : 'muted')
  const styles = {
    success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    error: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
    muted: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300',
  }
  const Icon = CustomIcon || (resolvedVariant === 'success' ? CheckCircle2 : resolvedVariant === 'error' ? XCircle : Clock)

  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize', styles[resolvedVariant])}>
      <Icon size={12} />
      {label}
    </span>
  )
}

function PrimaryButton({ icon: Icon, children, onClick, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex h-9 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
    >
      <Icon size={14} />
      {loading ? 'Working…' : children}
    </button>
  )
}

function SecondaryButton({ icon: Icon, children, onClick, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
    >
      <Icon size={14} />
      {loading ? 'Working…' : children}
    </button>
  )
}

const inputCls = 'h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white'
