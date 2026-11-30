import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Award, Ban, CheckCircle2, Copy, Eye, FileCheck2,
  History, Pencil, Plus, Printer, RefreshCcw, RotateCcw,
  Search, Send, Sparkles, X, XCircle,
} from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import { canAccess, employeeFullName } from '../utils/format'
import CertificateCanvas, { openCertificatePrintWindow } from '../components/certificates/CertificateCanvas'
import CertificateEditorModal from '../components/certificates/CertificateEditorModal'

const STATUS_BADGE = {
  draft: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  pending_approval: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
  issued: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
  revoked: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300',
}

const STATUS_LABEL = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  issued: 'Issued',
  revoked: 'Revoked',
}

export default function CertificatesPage({ user, appData, initialTab = 'templates' }) {
  const canManage = canAccess(user, ['certificates.manage'])
  const canApprove = canAccess(user, ['certificates.approve'])
  const canRevoke = canAccess(user, ['certificates.revoke'])

  const employees = appData?.employees || []
  const departments = appData?.departments || []
  const companySettings = appData?.appSettings || {}

  const [tab, setTab] = useState(initialTab)
  const [templates, setTemplates] = useState([])
  const [certificates, setCertificates] = useState([])
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState({ text: '', ok: true })

  // Gallery filters & modals
  const [tplCategory, setTplCategory] = useState('All')
  const [tplSearch, setTplSearch] = useState('')
  const [previewTpl, setPreviewTpl] = useState(null)
  const [editingTpl, setEditingTpl] = useState(null)

  // Issued filters & modals
  const [certSearch, setCertSearch] = useState('')
  const [certTemplateId, setCertTemplateId] = useState('')
  const [certDepartmentId, setCertDepartmentId] = useState('')
  const [certDate, setCertDate] = useState('')
  const [certStatus, setCertStatus] = useState('')
  const [viewingCert, setViewingCert] = useState(null)
  const [revokingCert, setRevokingCert] = useState(null)
  const [revokeReason, setRevokeReason] = useState('')

  // Issue workflow state
  const [issueStep, setIssueStep] = useState(1)
  const [certLanguage, setCertLanguage] = useState('en')
  const [selectedTplId, setSelectedTplId] = useState('')
  const [selectedEmpIds, setSelectedEmpIds] = useState([])
  const [empSearch, setEmpSearch] = useState('')
  const [empDeptFilter, setEmpDeptFilter] = useState('')
  const [issueForm, setIssueForm] = useState({
    title: '',
    award_period: new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }),
    issue_date: new Date().toISOString().slice(0, 10),
    description: '',
    achievement_details: '',
    approved_by_name: user?.name || 'Managing Director',
    approved_by_position: 'Managing Director',
    requires_approval: false,
  })
  const [issuing, setIssuing] = useState(false)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const notify = (text, ok = true) => {
    setNotice({ text, ok })
    window.setTimeout(() => setNotice({ text: '', ok: true }), 3200)
  }

  const loadTemplates = useCallback(async () => {
    try {
      const res = await api.get('/certificates/templates')
      const list = res.data || []
      setTemplates(list)
      if (!selectedTplId && list.length > 0) {
        const first = list[0]
        setSelectedTplId(String(first.id))
        setIssueForm((f) => ({
          ...f,
          title: f.title || first.config?.certificate_title || first.name,
          description: f.description || first.config?.award_description || '',
        }))
      }
    } catch {
      notify('Could not load certificate templates.', false)
    }
  }, [selectedTplId])

  const loadCertificates = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      if (certSearch.trim()) params.search = certSearch.trim()
      if (certTemplateId) params.template_id = certTemplateId
      if (certDepartmentId) params.department_id = certDepartmentId
      if (certDate) params.issue_date = certDate
      if (certStatus) params.status = certStatus
      const res = await api.get('/certificates', { params })
      setCertificates(res.data || [])
    } catch {
      notify('Could not load issued certificates.', false)
    } finally {
      setLoading(false)
    }
  }, [certSearch, certTemplateId, certDepartmentId, certDate, certStatus])

  useEffect(() => { loadTemplates() }, [loadTemplates])
  useEffect(() => {
    if (tab === 'issued') loadCertificates()
  }, [tab, loadCertificates])

  const categories = useMemo(
    () => ['All', ...new Set(templates.map((t) => t.category).filter(Boolean))],
    [templates],
  )

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase()
    return templates.filter((t) => {
      if (tplCategory !== 'All' && t.category !== tplCategory) return false
      if (q && !t.name.toLowerCase().includes(q) && !(t.description || '').toLowerCase().includes(q)) return false
      return true
    })
  }, [templates, tplCategory, tplSearch])

  const selectedTemplate = useMemo(
    () => templates.find((t) => String(t.id) === String(selectedTplId)) || templates[0] || null,
    [templates, selectedTplId],
  )

  const filteredIssueEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase()
    return employees.filter((e) => {
      if (empDeptFilter && String(e.department_id) !== String(empDeptFilter)) return false
      if (!q) return true
      return employeeFullName(e, '').toLowerCase().includes(q) || String(e.employee_code || '').toLowerCase().includes(q)
    })
  }, [employees, empSearch, empDeptFilter])

  const chooseTemplateForIssue = (tpl) => {
    setSelectedTplId(String(tpl.id))
    setIssueForm((f) => ({
      ...f,
      title: tpl.config?.certificate_title || tpl.name,
      description: tpl.config?.award_description || '',
      approved_by_position: tpl.config?.approved_by_position || f.approved_by_position,
    }))
    setTab('create')
    setIssueStep(2)
  }

  const duplicateTemplate = async (tpl) => {
    try {
      await api.post(`/certificates/templates/${tpl.id}/duplicate`)
      notify(`Duplicated "${tpl.name}".`)
      await loadTemplates()
    } catch (err) {
      notify(err.response?.data?.message || 'Could not duplicate template.', false)
    }
  }

  const switchIssueLanguage = (lang) => {
    setCertLanguage(lang)
    if (lang === 'km') {
      setIssueForm((f) => ({
        ...f,
        title: 'វិញ្ញាបនបត្របញ្ជាក់ស្នាដៃ',
        description: 'វិញ្ញាបនបត្រនេះត្រូវបានប្រគល់ជូនលោក/លោកស្រី {{employee_name}} ({{employee_id}}) ផ្នែក {{department}} ចំពោះការខិតខំប្រឹងប្រែង និងស្នាដៃល្អប្រសើរក្នុងខែ {{award_period}}។',
        approved_by_position: 'នាយកគ្រប់គ្រង',
      }))
    } else if (selectedTemplate) {
      setIssueForm((f) => ({
        ...f,
        title: selectedTemplate.config?.certificate_title || selectedTemplate.name,
        description: selectedTemplate.config?.award_description || '',
        approved_by_position: selectedTemplate.config?.approved_by_position || 'Managing Director',
      }))
    }
  }

  const issueConfigOverride = certLanguage === 'km'
    ? {
        font_family: 'khmer',
        recipient_prefix: 'សូមប្រគល់ជូន',
        footer_note: 'លេខកូដវិញ្ញាបនបត្រ៖ {{certificate_id}} · ថ្ងៃចេញ៖ {{issue_date}}',
      }
    : {}

  const submitIssue = async () => {
    if (!selectedTplId || selectedEmpIds.length === 0) {
      notify('Select a template and at least one employee.', false)
      return
    }
    setIssuing(true)
    try {
      await api.post('/certificates/issue', {
        template_id: Number(selectedTplId),
        employee_ids: selectedEmpIds.map(Number),
        ...issueForm,
        config_override: issueConfigOverride,
      })
      notify(issueForm.requires_approval ? 'Submitted for approval.' : 'Certificate(s) issued successfully.')
      setSelectedEmpIds([])
      setIssueStep(1)
      setTab('issued')
      await loadCertificates()
    } catch (err) {
      notify(err.response?.data?.message || 'Failed to issue certificate.', false)
    } finally {
      setIssuing(false)
    }
  }

  const openDetails = async (cert) => {
    try {
      const res = await api.get(`/certificates/${cert.id}`)
      setViewingCert(res.data)
    } catch {
      setViewingCert(cert)
    }
  }

  const approveCert = async (cert) => {
    try {
      await api.post(`/certificates/${cert.id}/approve`)
      notify(`Approved ${cert.certificate_code}.`)
      await loadCertificates()
    } catch (err) {
      notify(err.response?.data?.message || 'Could not approve.', false)
    }
  }

  const rejectCert = async (cert) => {
    const notes = window.prompt('Enter rejection reason:')
    if (!notes) return
    try {
      await api.post(`/certificates/${cert.id}/reject`, { notes })
      notify(`Returned ${cert.certificate_code} to Draft.`)
      await loadCertificates()
    } catch (err) {
      notify(err.response?.data?.message || 'Could not reject.', false)
    }
  }

  const reissueCert = async (cert) => {
    try {
      await api.post(`/certificates/${cert.id}/reissue`)
      notify(`Reissued ${cert.certificate_code}.`)
      await loadCertificates()
    } catch (err) {
      notify(err.response?.data?.message || 'Could not reissue.', false)
    }
  }

  const confirmRevoke = async () => {
    if (!revokingCert || !revokeReason.trim()) return
    try {
      await api.post(`/certificates/${revokingCert.id}/revoke`, { reason: revokeReason.trim() })
      notify(`Revoked ${revokingCert.certificate_code}.`)
      setRevokingCert(null)
      setRevokeReason('')
      await loadCertificates()
    } catch (err) {
      notify(err.response?.data?.message || 'Could not revoke.', false)
    }
  }

  const firstPreviewEmployee = employees.find((e) => String(e.id) === String(selectedEmpIds[0])) || employees[0]
  const issuePreviewVars = {
    company_name: companySettings?.company_name || 'Your Company',
    employee_name: firstPreviewEmployee ? employeeFullName(firstPreviewEmployee, 'Employee') : 'Employee Name',
    employee_id: firstPreviewEmployee?.employee_code || 'EMP-001',
    department: firstPreviewEmployee?.department?.name || 'Department',
    position: firstPreviewEmployee?.position?.name || 'Position',
    certificate_title: issueForm.title || selectedTemplate?.name || 'Certificate',
    award_description: issueForm.description || selectedTemplate?.config?.award_description || '',
    award_period: issueForm.award_period,
    issue_date: issueForm.issue_date,
    approved_by: issueForm.approved_by_name,
    certificate_id: 'CERT-PREVIEW',
  }

  return (
    <div className="space-y-4">
      {notice.text && (
        <div className={clsx(
          'rounded-xl border px-4 py-2.5 text-xs font-bold',
          notice.ok
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
            : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200',
        )}>
          {notice.text}
        </div>
      )}

      {/* Top Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
          {[
            { id: 'templates', label: 'Certificate Templates', icon: Sparkles, show: true },
            { id: 'create', label: 'Create Certificate', icon: Award, show: canManage },
            { id: 'issued', label: 'Issued Certificates', icon: FileCheck2, show: true },
          ].filter((t) => t.show).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={clsx(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition',
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400',
              )}
            >
              <item.icon size={14} />
              {item.label}
            </button>
          ))}
        </div>

        {canManage && tab === 'templates' && (
          <button
            type="button"
            onClick={() => setEditingTpl({ name: 'New Certificate Template', category: 'Performance', orientation: 'landscape', config: templates[0]?.config || {} })}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
          >
            <Plus size={14} />
            New Template
          </button>
        )}
      </div>

      {/* TAB 1: TEMPLATE GALLERY */}
      {tab === 'templates' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTplCategory(cat)}
                  className={clsx(
                    'h-7 rounded-lg px-2.5 text-xs font-bold transition',
                    tplCategory === cat
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300',
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
            <label className="relative w-full sm:w-60">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={tplSearch}
                onChange={(e) => setTplSearch(e.target.value)}
                placeholder="Search templates..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((tpl) => (
              <div key={tpl.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs transition hover:shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-center bg-slate-100/80 p-3 dark:bg-slate-950/60">
                  <div className={clsx('w-full', tpl.orientation === 'portrait' ? 'max-w-[145px]' : 'max-w-[260px]')}>
                    <CertificateCanvas
                      config={{ ...(tpl.config || {}), logo_url: tpl.config?.logo_url || companySettings?.company_logo_url }}
                      orientation={tpl.orientation}
                      vars={{ company_name: companySettings?.company_name || 'Your Company', award_period: 'Nov 2026', issue_date: '2026-11-29' }}
                      compact
                    />
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {tpl.category}
                      </span>
                      <span className="text-[10px] font-semibold uppercase text-slate-400">
                        A4 {tpl.orientation}
                      </span>
                    </div>
                    <h4 className="mt-2 text-sm font-bold text-slate-950 dark:text-white">{tpl.name}</h4>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{tpl.description}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPreviewTpl(tpl)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Eye size={13} />
                      Preview
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingTpl(tpl)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Pencil size={13} />
                          Customize
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateTemplate(tpl)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Copy size={13} />
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => chooseTemplateForIssue(tpl)}
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          Use
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: CREATE & ISSUE WORKFLOW */}
      {tab === 'create' && canManage && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {/* Stepper */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/30">
            {[
              [1, '1. Select Template'],
              [2, '2. Select Employee(s)'],
              [3, '3. Award Details'],
              [4, '4. Preview & Issue'],
            ].map(([stepNum, label]) => (
              <button
                key={stepNum}
                type="button"
                onClick={() => setIssueStep(stepNum)}
                className={clsx(
                  'h-8 rounded-lg px-3 text-xs font-bold transition',
                  issueStep === stepNum
                    ? 'bg-emerald-600 text-white'
                    : issueStep > stepNum
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'bg-white text-slate-500 border border-slate-200 dark:border-slate-700 dark:bg-slate-900',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-5">
            {issueStep === 1 && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {templates.map((tpl) => {
                    const active = String(tpl.id) === String(selectedTplId)
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          setSelectedTplId(String(tpl.id))
                          setIssueForm((f) => ({
                            ...f,
                            title: tpl.config?.certificate_title || tpl.name,
                            description: tpl.config?.award_description || '',
                          }))
                        }}
                        className={clsx(
                          'flex items-center gap-3 rounded-xl border p-3 text-left transition',
                          active
                            ? 'border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20 dark:bg-emerald-950/20'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800',
                        )}
                      >
                        <div className="w-20 shrink-0">
                          <CertificateCanvas config={tpl.config} orientation={tpl.orientation} compact />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{tpl.name}</p>
                          <p className="text-[11px] text-slate-500">{tpl.category} · A4 {tpl.orientation}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
                <div className="flex justify-end">
                  <button type="button" onClick={() => setIssueStep(2)} className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700">
                    Next: Select Employees
                  </button>
                </div>
              </div>
            )}

            {issueStep === 2 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={empSearch}
                      onChange={(e) => setEmpSearch(e.target.value)}
                      placeholder="Search employee or ID..."
                      className="h-9 w-56 rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <select
                      value={empDeptFilter}
                      onChange={(e) => setEmpDeptFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="">All Departments</option>
                      {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    {selectedEmpIds.length} selected
                  </span>
                </div>

                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                  {filteredIssueEmployees.map((emp) => {
                    const idStr = String(emp.id)
                    const checked = selectedEmpIds.includes(idStr)
                    return (
                      <label key={emp.id} className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => setSelectedEmpIds((prev) => checked ? prev.filter((x) => x !== idStr) : [...prev, idStr])}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                          />
                          <span className="font-bold text-slate-900 dark:text-white">{employeeFullName(emp)}</span>
                        </span>
                        <span className="text-slate-500">{emp.employee_code} · {emp.department?.name || '-'}</span>
                      </label>
                    )
                  })}
                </div>

                <div className="flex justify-between pt-2">
                  <button type="button" onClick={() => setIssueStep(1)} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600">Back</button>
                  <button
                    type="button"
                    disabled={selectedEmpIds.length === 0}
                    onClick={() => setIssueStep(3)}
                    className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Next: Award Details
                  </button>
                </div>
              </div>
            )}

            {issueStep === 3 && (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="font-bold text-slate-700 dark:text-slate-200">Certificate Language</span>
                  <div className="inline-grid grid-cols-2 gap-1 rounded-lg bg-slate-200/80 p-0.5 dark:bg-slate-900">
                    {[
                      { id: 'en', label: 'English' },
                      { id: 'km', label: 'Khmer (ខ្មែរ)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => switchIssueLanguage(opt.id)}
                        className={clsx(
                          'h-7 rounded-md px-3 text-xs font-bold transition',
                          certLanguage === opt.id
                            ? 'bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Certificate Title *</span>
                    <input
                      value={issueForm.title}
                      onChange={(e) => setIssueForm((f) => ({ ...f, title: e.target.value }))}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Issue Date *</span>
                    <input
                      type="date"
                      value={issueForm.issue_date}
                      onChange={(e) => setIssueForm((f) => ({ ...f, issue_date: e.target.value }))}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Award Period</span>
                    <input
                      value={issueForm.award_period}
                      onChange={(e) => setIssueForm((f) => ({ ...f, award_period: e.target.value }))}
                      placeholder="e.g. November 2026"
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Approved By Name</span>
                    <input
                      value={issueForm.approved_by_name}
                      onChange={(e) => setIssueForm((f) => ({ ...f, approved_by_name: e.target.value }))}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Approver Position</span>
                    <input
                      value={issueForm.approved_by_position}
                      onChange={(e) => setIssueForm((f) => ({ ...f, approved_by_position: e.target.value }))}
                      className="h-9 w-full rounded-lg border border-slate-200 px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase text-slate-400">Award Description (supports {'{{employee_name}}'}, {'{{award_period}}'}, etc.)</span>
                  <textarea
                    rows={3}
                    value={issueForm.description}
                    onChange={(e) => setIssueForm((f) => ({ ...f, description: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={issueForm.requires_approval}
                    onChange={(e) => setIssueForm((f) => ({ ...f, requires_approval: e.target.checked }))}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  Require manager approval before issuing to employee portal
                </label>

                <div className="flex justify-between pt-2">
                  <button type="button" onClick={() => setIssueStep(2)} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600">Back</button>
                  <button type="button" onClick={() => setIssueStep(4)} className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700">
                    Next: Preview & Issue
                  </button>
                </div>
              </div>
            )}

            {issueStep === 4 && selectedTemplate && (
              <div className="space-y-4">
                <div className="flex justify-center rounded-xl bg-slate-100 p-5 dark:bg-slate-950">
                  <div className={clsx('w-full', selectedTemplate.orientation === 'portrait' ? 'max-w-[420px]' : 'max-w-[700px]')}>
                    <CertificateCanvas
                      config={{
                        ...(selectedTemplate.config || {}),
                        ...issueConfigOverride,
                        certificate_title: issueForm.title,
                        award_description: issueForm.description,
                        approved_by_name: issueForm.approved_by_name,
                        approved_by_position: issueForm.approved_by_position,
                        logo_url: selectedTemplate.config?.logo_url || companySettings?.company_logo_url,
                      }}
                      orientation={selectedTemplate.orientation}
                      vars={issuePreviewVars}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <button type="button" onClick={() => setIssueStep(3)} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600">Back</button>
                  <button
                    type="button"
                    disabled={issuing}
                    onClick={submitIssue}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Send size={14} />
                    {issuing ? 'Issuing...' : issueForm.requires_approval ? `Submit ${selectedEmpIds.length} for Approval` : `Issue ${selectedEmpIds.length} Certificate(s)`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ISSUED CERTIFICATES MANAGEMENT */}
      {tab === 'issued' && (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-950 dark:text-white">Issued Certificates</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {certificates.length}
              </span>
            </div>
            <button
              type="button"
              onClick={loadCertificates}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 border-b border-slate-100 bg-slate-50/40 px-4 py-2.5 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-950/30">
            <input
              value={certSearch}
              onChange={(e) => setCertSearch(e.target.value)}
              placeholder="Search employee or cert ID..."
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <select
              value={certTemplateId}
              onChange={(e) => setCertTemplateId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All Templates</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select
              value={certDepartmentId}
              onChange={(e) => setCertDepartmentId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <input
              type="date"
              value={certDate}
              onChange={(e) => setCertDate(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <select
              value={certStatus}
              onChange={(e) => setCertStatus(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All Statuses</option>
              <option value="issued">Issued</option>
              <option value="pending_approval">Pending Approval</option>
              <option value="draft">Draft</option>
              <option value="revoked">Revoked</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5 text-left">Certificate ID</th>
                  <th className="px-3 py-2.5 text-left">Employee</th>
                  <th className="px-3 py-2.5 text-left">Title</th>
                  <th className="px-3 py-2.5 text-left">Period</th>
                  <th className="px-3 py-2.5 text-left">Issue Date</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                  <th className="px-3 py-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Loading certificates...</td></tr>
                ) : certificates.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No issued certificates found.</td></tr>
                ) : certificates.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-700 dark:text-slate-200">{cert.certificate_code}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-bold text-slate-900 dark:text-white">{employeeFullName(cert.employee)}</p>
                      <p className="text-[11px] text-slate-400">{cert.employee?.department?.name || '-'}</p>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-200">{cert.title}</td>
                    <td className="px-3 py-2.5 text-slate-500">{cert.award_period || '-'}</td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-600 dark:text-slate-300">{String(cert.issue_date || '').slice(0, 10)}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={clsx('inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold', STATUS_BADGE[cert.status] || STATUS_BADGE.draft)}>
                        {STATUS_LABEL[cert.status] || cert.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button type="button" onClick={() => openDetails(cert)} className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" title="View details">
                          <Eye size={13} />
                        </button>
                        <button type="button" onClick={() => openCertificatePrintWindow(cert)} className="grid h-7 w-7 place-items-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100" title="Print / PDF">
                          <Printer size={13} />
                        </button>
                        {canApprove && cert.status === 'pending_approval' && (
                          <>
                            <button type="button" onClick={() => approveCert(cert)} className="grid h-7 w-7 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Approve">
                              <CheckCircle2 size={13} />
                            </button>
                            <button type="button" onClick={() => rejectCert(cert)} className="grid h-7 w-7 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" title="Reject">
                              <XCircle size={13} />
                            </button>
                          </>
                        )}
                        {canManage && cert.status === 'revoked' && (
                          <button type="button" onClick={() => reissueCert(cert)} className="grid h-7 w-7 place-items-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Reissue">
                            <RotateCcw size={13} />
                          </button>
                        )}
                        {canRevoke && cert.status === 'issued' && (
                          <button type="button" onClick={() => setRevokingCert(cert)} className="grid h-7 w-7 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" title="Revoke">
                            <Ban size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Template Preview Modal */}
      {previewTpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <h4 className="text-sm font-bold text-slate-950 dark:text-white">{previewTpl.name}</h4>
              <button type="button" onClick={() => setPreviewTpl(null)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><X size={16} /></button>
            </div>
            <div className="flex justify-center bg-slate-100 p-5 dark:bg-slate-950">
              <div className={clsx('w-full', previewTpl.orientation === 'portrait' ? 'max-w-[380px]' : 'max-w-[660px]')}>
                <CertificateCanvas
                  config={{ ...(previewTpl.config || {}), logo_url: previewTpl.config?.logo_url || companySettings?.company_logo_url }}
                  orientation={previewTpl.orientation}
                  vars={{ company_name: companySettings?.company_name || 'Your Company', award_period: 'November 2026', issue_date: '2026-11-29' }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Editor Modal */}
      {editingTpl && (
        <CertificateEditorModal
          template={editingTpl}
          companySettings={companySettings}
          onClose={() => setEditingTpl(null)}
          onSaved={() => {
            setEditingTpl(null)
            notify('Template saved.')
            loadTemplates()
          }}
        />
      )}

      {/* View Details & History Modal */}
      {viewingCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div>
                <h4 className="text-sm font-bold text-slate-950 dark:text-white">{viewingCert.certificate_code} · {viewingCert.title}</h4>
                <p className="text-xs text-slate-500">Issued to {employeeFullName(viewingCert.employee)}</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => openCertificatePrintWindow(viewingCert)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700">
                  <Printer size={13} />
                  Download PDF / Print
                </button>
                <button type="button" onClick={() => setViewingCert(null)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><X size={16} /></button>
              </div>
            </div>
            <div className="space-y-4 overflow-y-auto p-5">
              <div className="flex justify-center rounded-xl bg-slate-100 p-4 dark:bg-slate-950">
                <div className={clsx('w-full', (viewingCert.snapshot?.orientation || 'landscape') === 'portrait' ? 'max-w-[340px]' : 'max-w-[600px]')}>
                  <CertificateCanvas
                    config={viewingCert.snapshot?.config || {}}
                    orientation={viewingCert.snapshot?.orientation || 'landscape'}
                    qrSvg={viewingCert.snapshot?.qr_svg || ''}
                  />
                </div>
              </div>
              {viewingCert.audit_logs?.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <History size={14} />
                    Audit History
                  </p>
                  <div className="space-y-1 text-xs text-slate-500">
                    {viewingCert.audit_logs.map((log) => (
                      <div key={log.id} className="flex justify-between gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{log.action.replaceAll('_', ' ')}</span>
                        <span>{log.actor?.name || 'System'} · {new Date(log.created_at).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Revoke Modal */}
      {revokingCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h4 className="text-sm font-bold text-slate-950 dark:text-white">Revoke {revokingCert.certificate_code}</h4>
            <p className="mt-1 text-xs text-slate-500">Provide a reason for revoking this certificate.</p>
            <textarea
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Reason for revocation..."
              className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => { setRevokingCert(null); setRevokeReason('') }} className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-600">Cancel</button>
              <button type="button" disabled={!revokeReason.trim()} onClick={confirmRevoke} className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">
                Confirm Revoke
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
