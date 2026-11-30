import { useEffect, useState } from 'react'
import { AlertTriangle, Award, CheckCircle2, ShieldCheck } from 'lucide-react'
import { api } from '../services/api'

export default function CertificateVerifyPage({ token }) {
  const [loading, setLoading] = useState(true)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    api.get(`/certificates/verify/${encodeURIComponent(token)}`)
      .then((res) => { if (!cancelled) setResult(res.data) })
      .catch((err) => { if (!cancelled) setError(err.response?.data?.message || 'Certificate could not be verified.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [token])

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={20} className="text-emerald-600" />
            <h1 className="text-base font-bold text-slate-950 dark:text-white">Certificate Verification</h1>
          </div>
        </div>

        <div className="p-6">
          {loading ? (
            <p className="py-8 text-center text-sm font-semibold text-slate-500">Verifying certificate...</p>
          ) : error || !result ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-center">
              <AlertTriangle size={28} className="mx-auto mb-2 text-rose-600" />
              <p className="text-sm font-bold text-rose-800">Verification Failed</p>
              <p className="mt-1 text-xs text-rose-600">{error || 'Invalid or unissued certificate.'}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className={`flex items-center gap-3 rounded-xl border p-3.5 ${
                result.verified
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}>
                {result.verified ? <CheckCircle2 size={22} className="shrink-0 text-emerald-600" /> : <AlertTriangle size={22} className="shrink-0 text-rose-600" />}
                <div>
                  <p className="text-sm font-bold">{result.verified ? 'Official Verified Certificate' : 'Certificate Revoked'}</p>
                  <p className="text-xs opacity-80">Status: {result.status}</p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
                {[
                  ['Certificate ID', result.certificate_code],
                  ['Employee Name', result.employee_name],
                  ['Certificate Title', result.title],
                  ['Award Period', result.award_period || '-'],
                  ['Issue Date', result.issue_date || '-'],
                  ['Issuing Organization', result.issuing_organization || '-'],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="font-semibold text-slate-500">{k}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 text-center">
            <a href="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800">
              <Award size={13} />
              Back to Portal
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
