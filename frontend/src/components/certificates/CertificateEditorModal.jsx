import { useState } from 'react'
import { CopyPlus, RotateCcw, Save, Upload, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../../services/api'
import CertificateCanvas, { BADGE_ICONS, PLACEHOLDER_TOKENS } from './CertificateCanvas'

const TABS = [
  { id: 'design', label: 'Design' },
  { id: 'typography', label: 'Typography' },
  { id: 'content', label: 'Content' },
]

export default function CertificateEditorModal({ template, companySettings, onClose, onSaved }) {
  const [tab, setTab] = useState('design')
  const [name, setName] = useState(template?.name || 'Custom Certificate')
  const [category, setCategory] = useState(template?.category || 'Performance')
  const [description, setDescription] = useState(template?.description || '')
  const [orientation, setOrientation] = useState(template?.orientation || 'landscape')
  const [config, setConfig] = useState(() => ({ ...(template?.config || {}) }))
  const [saving, setSaving] = useState(false)
  const [uploadingField, setUploadingField] = useState('')
  const [error, setError] = useState('')

  const updateConfig = (key, val) => setConfig((prev) => ({ ...prev, [key]: val }))

  const uploadAsset = async (file, kind, targetKey) => {
    if (!file) return
    setUploadingField(targetKey)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('kind', kind)
      const res = await api.post('/certificates/assets', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      updateConfig(targetKey, res.data.url)
    } catch (err) {
      setError(err.response?.data?.message || 'Could not upload image.')
    } finally {
      setUploadingField('')
    }
  }

  const saveTemplate = async (asNew = false) => {
    if (!name.trim()) {
      setError('Template name is required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: asNew && name === template?.name ? `${name} (Custom)` : name.trim(),
        category,
        description,
        orientation,
        paper_size: 'A4',
        config,
      }
      if (!template?.id || asNew) {
        await api.post('/certificates/templates', payload)
      } else {
        await api.put(`/certificates/templates/${template.id}`, payload)
      }
      onSaved?.()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save template.')
    } finally {
      setSaving(false)
    }
  }

  const resetTemplate = () => {
    setName(template?.name || 'Custom Certificate')
    setCategory(template?.category || 'Performance')
    setDescription(template?.description || '')
    setOrientation(template?.orientation || 'landscape')
    setConfig({ ...(template?.config || {}) })
  }

  const previewVars = {
    company_name: companySettings?.company_name || 'Your Company',
    employee_name: 'Sokha Chan',
    employee_id: 'EMP-0012',
    department: 'Sales Department',
    position: 'Senior Executive',
    award_period: 'November 2026',
    issue_date: new Date().toISOString().slice(0, 10),
    approved_by: 'Managing Director',
    certificate_id: 'CERT-2026-0001',
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {template?.id ? `Customize: ${template.name}` : 'Create Certificate Template'}
            </h3>
            <p className="text-xs text-slate-500">Live 1:1 A4 preview with reusable placeholders</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetTemplate}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <RotateCcw size={13} />
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[360px_1fr]">
          {/* Left Controls */}
          <div className="flex flex-col overflow-y-auto border-b border-slate-100 p-4 lg:border-b-0 lg:border-r dark:border-slate-800">
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={clsx(
                    'h-7 rounded-lg text-xs font-bold transition',
                    tab === t.id
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'design' && (
              <div className="space-y-3 text-xs">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Template Name</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Category</span>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 px-2 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {['Performance', 'Excellence', 'Attendance', 'Culture', 'Milestone', 'Appreciation'].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Orientation</span>
                    <select
                      value={orientation}
                      onChange={(e) => setOrientation(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 px-2 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="landscape">A4 Landscape</option>
                      <option value="portrait">A4 Portrait</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    ['background_color', 'Background'],
                    ['primary_color', 'Primary'],
                    ['accent_color', 'Accent'],
                  ].map(([k, lbl]) => (
                    <label key={k} className="block">
                      <span className="mb-1 block text-[10px] font-bold uppercase text-slate-400">{lbl}</span>
                      <input
                        type="color"
                        value={config[k] || '#FFFFFF'}
                        onChange={(e) => updateConfig(k, e.target.value)}
                        className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Border Style</span>
                    <select
                      value={config.border_style || 'classic'}
                      onChange={(e) => updateConfig('border_style', e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 px-2 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="classic">Classic</option>
                      <option value="double">Double</option>
                      <option value="framed">Framed</option>
                      <option value="minimal">Minimal</option>
                      <option value="none">None (Canva / Custom BG)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Award Icon</span>
                    <select
                      value={config.badge_icon || 'award'}
                      onChange={(e) => updateConfig('badge_icon', e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 px-2 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {Object.keys(BADGE_ICONS).map((k) => (
                        <option key={k} value={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="space-y-2 pt-1">
                  {[
                    ['logo_url', 'logo', 'Company Logo'],
                    ['signature_url', 'signature', 'Signature Image'],
                    ['background_image_url', 'background', 'Background Image'],
                  ].map(([key, kind, label]) => (
                    <div key={key} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 px-3 py-2 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{label}</span>
                      <div className="flex items-center gap-1.5">
                        {config[key] && (
                          <button type="button" onClick={() => updateConfig(key, '')} className="text-[11px] font-semibold text-rose-600">
                            Clear
                          </button>
                        )}
                        <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          <Upload size={12} />
                          {uploadingField === key ? 'Uploading...' : 'Upload'}
                          <input type="file" accept="image/*" className="sr-only" onChange={(e) => uploadAsset(e.target.files?.[0], kind, key)} />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  {[
                    ['show_badge', 'Show Icon'],
                    ['show_logo', 'Show Logo'],
                    ['show_seal', 'Show Seal'],
                    ['show_qr', 'Show QR'],
                  ].map(([k, lbl]) => (
                    <label key={k} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={config[k] !== false}
                        onChange={(e) => updateConfig(k, e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      {lbl}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {tab === 'typography' && (
              <div className="space-y-3 text-xs">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Font Family</span>
                  <select
                    value={config.font_family || 'serif'}
                    onChange={(e) => updateConfig('font_family', e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="serif">Executive Serif (EN + Khmer)</option>
                    <option value="sans">Modern Sans (EN + Khmer)</option>
                    <option value="khmer">Khmer Primary (Kantumruy Pro / Battambang)</option>
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Title Size (px)</span>
                    <input
                      type="number"
                      min="18"
                      max="46"
                      value={config.title_size || 30}
                      onChange={(e) => updateConfig('title_size', Number(e.target.value))}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Body Size (px)</span>
                    <input
                      type="number"
                      min="10"
                      max="22"
                      value={config.body_size || 14}
                      onChange={(e) => updateConfig('body_size', Number(e.target.value))}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Text Alignment</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['left', 'center', 'right'].map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => updateConfig('text_align', al)}
                        className={clsx(
                          'h-8 rounded-lg border text-xs font-bold capitalize transition',
                          (config.text_align || 'center') === al
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
                        )}
                      >
                        {al}
                      </button>
                    ))}
                  </div>
                </label>
              </div>
            )}

            {tab === 'content' && (
              <div className="space-y-2.5 text-xs">
                {[
                  ['header_subtitle', 'Header / Company'],
                  ['certificate_title', 'Certificate Title'],
                  ['recipient_prefix', 'Recipient Intro'],
                  ['recipient_text', 'Recipient Placeholder'],
                  ['approved_by_name', 'Authorized Person'],
                  ['approved_by_position', 'Authorized Position'],
                  ['footer_note', 'Footer Note'],
                ].map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">{label}</span>
                    <input
                      value={config[key] || ''}
                      onChange={(e) => updateConfig(key, e.target.value)}
                      className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                ))}
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Award Description</span>
                  <textarea
                    rows={3}
                    value={config.award_description || ''}
                    onChange={(e) => updateConfig('award_description', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase text-slate-400">Click to copy placeholder</p>
                  <div className="flex flex-wrap gap-1">
                    {PLACEHOLDER_TOKENS.map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(tok)}
                        className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {tok}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{error}</p>
            )}
          </div>

          {/* Right Live Preview */}
          <div className="flex items-center justify-center overflow-auto bg-slate-100/80 p-5 dark:bg-slate-950">
            <div className={clsx('w-full', orientation === 'portrait' ? 'max-w-[420px]' : 'max-w-[680px]')}>
              <CertificateCanvas
                config={{ ...config, logo_url: config.logo_url || companySettings?.company_logo_url }}
                orientation={orientation}
                vars={previewVars}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Cancel
          </button>
          {template?.id && (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveTemplate(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
            >
              <CopyPlus size={14} />
              Save as New Template
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => saveTemplate(false)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-60"
          >
            <Save size={14} />
            {saving ? 'Saving...' : 'Save Template'}
          </button>
        </div>
      </div>
    </div>
  )
}
