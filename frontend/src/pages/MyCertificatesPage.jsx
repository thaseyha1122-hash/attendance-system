import { useEffect, useState } from 'react'
import { Award, Download, Eye, RefreshCcw, X } from 'lucide-react'
import clsx from 'clsx'
import { api } from '../services/api'
import CertificateCanvas, { openCertificatePrintWindow } from '../components/certificates/CertificateCanvas'

export default function MyCertificatesPage() {
  const [certificates, setCertificates] = useState([])
  const [loading, setLoading] = useState(true)
  const [viewing, setViewing] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/certificates/my')
      setCertificates(res.data || [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
            <Award size={18} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">My Certificates</h3>
            <p className="text-xs text-slate-500">View and download your official recognition certificates</p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCcw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading your certificates...
        </div>
      ) : certificates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <Award size={28} className="mx-auto mb-2 text-slate-300" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No certificates issued yet</p>
          <p className="mt-1 text-xs text-slate-500">Your awarded certificates will appear here once issued.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {certificates.map((cert) => (
            <div key={cert.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-center bg-slate-100/80 p-3 dark:bg-slate-950/60">
                <div className={clsx('w-full', (cert.snapshot?.orientation || 'landscape') === 'portrait' ? 'max-w-[145px]' : 'max-w-[260px]')}>
                  <CertificateCanvas
                    config={cert.snapshot?.config || {}}
                    orientation={cert.snapshot?.orientation || 'landscape'}
                    compact
                  />
                </div>
              </div>
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      {cert.certificate_code}
                    </span>
                    <span className="text-[11px] text-slate-400">{String(cert.issue_date || '').slice(0, 10)}</span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-bold text-slate-950 dark:text-white">{cert.title}</h4>
                  {cert.award_period && (
                    <p className="mt-0.5 text-xs text-slate-500">Period: {cert.award_period}</p>
                  )}
                </div>
                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setViewing(cert)}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Eye size={13} />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => openCertificatePrintWindow(cert)}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Download size={13} />
                    Download PDF
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div>
                <h4 className="text-sm font-bold text-slate-950 dark:text-white">{viewing.title}</h4>
                <p className="text-xs text-slate-500">{viewing.certificate_code}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openCertificatePrintWindow(viewing)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Download size={13} />
                  Download PDF
                </button>
                <button type="button" onClick={() => setViewing(null)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="flex justify-center bg-slate-100 p-5 dark:bg-slate-950">
              <div className={clsx('w-full', (viewing.snapshot?.orientation || 'landscape') === 'portrait' ? 'max-w-[360px]' : 'max-w-[640px]')}>
                <CertificateCanvas
                  config={viewing.snapshot?.config || {}}
                  orientation={viewing.snapshot?.orientation || 'landscape'}
                  qrSvg={viewing.snapshot?.qr_svg || ''}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
