import {
  Award, CheckCircle2, Clock3, Heart, Shield,
  Sparkles, Star, TrendingUp, Trophy, Users,
} from 'lucide-react'
import clsx from 'clsx'

const PREVIEW_QR_MATRIX = [
  '111111101010101111111',
  '100000100110101000001',
  '101110101101001011101',
  '101110100101101011101',
  '101110101011001011101',
  '100000101100101000001',
  '111111101010101111111',
  '000000001101000000000',
  '101101110110110110101',
  '010110001001011001010',
  '110011110110101110110',
  '001101001101000101001',
  '101011101011110110111',
  '000000001010010010010',
  '111111101101101011101',
  '100000100110010100110',
  '101110101011101110101',
  '101110100100110001011',
  '101110101101011101100',
  '100000101010100110011',
  '111111100110111011010',
]

function PreviewQrSvg() {
  return (
    <svg
      viewBox="0 0 21 21"
      className="h-14 w-14 block"
      shapeRendering="crispEdges"
      aria-label="Verification QR preview"
    >
      <rect width="21" height="21" fill="#ffffff" />
      {PREVIEW_QR_MATRIX.map((row, y) =>
        row.split('').map((cell, x) =>
          cell === '1' ? (
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#0f172a" />
          ) : null
        )
      )}
    </svg>
  )
}

export const BADGE_ICONS = {
  trophy: Trophy,
  award: Award,
  check: CheckCircle2,
  star: Star,
  clock: Clock3,
  trending: TrendingUp,
  users: Users,
  shield: Shield,
  sparkles: Sparkles,
  heart: Heart,
}

export const PLACEHOLDER_TOKENS = [
  '{{company_name}}',
  '{{employee_name}}',
  '{{employee_id}}',
  '{{department}}',
  '{{position}}',
  '{{certificate_title}}',
  '{{award_description}}',
  '{{award_period}}',
  '{{issue_date}}',
  '{{approved_by}}',
  '{{certificate_id}}',
]

export function resolveCertificateText(text, vars = {}) {
  if (!text) return ''
  return String(text)
    .replaceAll('{{company_name}}', vars.company_name ?? 'Company')
    .replaceAll('{{employee_name}}', vars.employee_name ?? 'Employee Name')
    .replaceAll('{{employee_id}}', vars.employee_id ?? 'EMP-001')
    .replaceAll('{{department}}', vars.department ?? 'Department')
    .replaceAll('{{position}}', vars.position ?? 'Position')
    .replaceAll('{{certificate_title}}', vars.certificate_title ?? 'Certificate')
    .replaceAll('{{award_description}}', vars.award_description ?? '')
    .replaceAll('{{award_period}}', vars.award_period ?? '')
    .replaceAll('{{issue_date}}', vars.issue_date ?? '')
    .replaceAll('{{approved_by}}', vars.approved_by ?? 'Management')
    .replaceAll('{{certificate_id}}', vars.certificate_id ?? 'CERT-2026-0001')
}

function borderDecoration(style, primary, accent) {
  if (style === 'none') {
    return {
      outer: { border: 'none', padding: '4px' },
      inner: { border: 'none' },
    }
  }
  if (style === 'double') {
    return {
      outer: { border: `6px solid ${primary}`, padding: '8px' },
      inner: { border: `2px solid ${accent}` },
    }
  }
  if (style === 'framed') {
    return {
      outer: { border: `10px solid ${primary}`, padding: '4px' },
      inner: { border: `1px solid ${accent}` },
    }
  }
  if (style === 'minimal') {
    return {
      outer: { borderTop: `8px solid ${primary}`, borderBottom: `8px solid ${accent}`, borderLeft: '1px solid #E2E8F0', borderRight: '1px solid #E2E8F0', padding: '4px' },
      inner: { border: 'none' },
    }
  }
  return {
    outer: { border: `3px solid ${primary}`, padding: '8px' },
    inner: { border: `1px dashed ${accent}` },
  }
}

export default function CertificateCanvas({
  config = {},
  orientation = 'landscape',
  vars = {},
  qrSvg = '',
  compact = false,
  className = '',
}) {
  const bg = config.background_color || '#FFFFFF'
  const primary = config.primary_color || '#1E3A8A'
  const accent = config.accent_color || '#D97706'
  const BadgeIcon = BADGE_ICONS[config.badge_icon] || Award
  const border = borderDecoration(config.border_style || 'classic', primary, accent)
  const align = config.text_align || 'center'

  const fontStack = config.font_family === 'sans'
    ? 'Inter, "Kantumruy Pro", "Noto Sans Khmer", sans-serif'
    : config.font_family === 'khmer'
      ? '"Kantumruy Pro", "Battambang", "Noto Sans Khmer", serif'
      : 'Georgia, "Times New Roman", "Kantumruy Pro", "Noto Sans Khmer", serif'

  const subtitle = resolveCertificateText(config.header_subtitle || '{{company_name}}', vars)
  const title = resolveCertificateText(config.certificate_title || 'Certificate', vars)
  const prefix = resolveCertificateText(config.recipient_prefix || 'This certificate is proudly presented to', vars)
  const recipient = resolveCertificateText(config.recipient_text || '{{employee_name}}', vars)
  const description = resolveCertificateText(config.award_description || '', vars)
  const achievement = resolveCertificateText(config.achievement_details || '', vars)
  const footerNote = resolveCertificateText(config.footer_note || '', vars)
  const approverName = resolveCertificateText(config.approved_by_name || '{{approved_by}}', vars)
  const approverPos = resolveCertificateText(config.approved_by_position || 'Authorized Signatory', vars)

  return (
    <div
      className={clsx(
        'relative overflow-hidden bg-white shadow-sm select-none',
        orientation === 'portrait' ? 'aspect-[210/297]' : 'aspect-[297/210]',
        className,
      )}
      style={{
        backgroundColor: bg,
        backgroundImage: config.background_image_url ? `url(${config.background_image_url})` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        fontFamily: fontStack,
        ...border.outer,
      }}
    >
      <div
        className={clsx(
          'flex h-full w-full flex-col justify-between',
          compact ? 'p-3' : 'p-6 sm:p-8',
        )}
        style={border.inner}
      >
        {/* Top Header */}
        <div className={clsx('flex items-center gap-3', align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center')}>
          {config.show_logo !== false && config.logo_url && (
            <img
              src={config.logo_url}
              alt="Logo"
              className={clsx('object-contain', compact ? 'h-5 max-w-[44px]' : 'h-10 max-w-[110px]')}
            />
          )}
          <div className={clsx(align === 'center' && 'text-center', align === 'right' && 'text-right')}>
            <p
              className={clsx('font-bold uppercase tracking-[0.2em]', compact ? 'text-[7px]' : 'text-[11px]')}
              style={{ color: accent }}
            >
              {subtitle}
            </p>
          </div>
        </div>

        {/* Center Body */}
        <div className={clsx('my-auto space-y-2', align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left')}>
          {config.show_badge !== false && (
            <div className={clsx('flex items-center gap-2', align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start')}>
              <span
                className={clsx('inline-flex items-center justify-center rounded-full', compact ? 'h-5 w-5' : 'h-11 w-11')}
                style={{ backgroundColor: `${accent}1A`, color: accent }}
              >
                <BadgeIcon size={compact ? 11 : 22} />
              </span>
            </div>
          )}

          <h2
            className="font-bold leading-tight tracking-wide"
            style={{
              color: primary,
              fontSize: compact ? '11px' : `${Number(config.title_size || 30)}px`,
            }}
          >
            {title}
          </h2>

          <p className={clsx('text-slate-500', compact ? 'text-[7px]' : 'text-xs')}>
            {prefix}
          </p>

          <p
            className={clsx('font-bold tracking-tight', compact ? 'text-[10px]' : 'text-2xl sm:text-3xl')}
            style={{ color: '#0F172A' }}
          >
            {recipient}
          </p>

          <div
            className={clsx('mx-auto h-0.5', compact ? 'w-10' : 'w-32', align === 'left' && 'mx-0', align === 'right' && 'ml-auto mr-0')}
            style={{ backgroundColor: accent }}
          />

          <p
            className={clsx('mx-auto max-w-2xl leading-relaxed text-slate-700', compact ? 'line-clamp-2 text-[6.5px]' : '')}
            style={!compact ? { fontSize: `${Number(config.body_size || 14)}px` } : undefined}
          >
            {description}
          </p>

          {!compact && achievement && (
            <p className="mx-auto max-w-xl text-xs font-semibold" style={{ color: primary }}>
              {achievement}
            </p>
          )}
        </div>

        {/* Footer: Signature + Seal + QR */}
        <div className={clsx('flex items-end justify-between gap-3 pt-2', compact && 'pt-1')}>
          <div className="min-w-0 text-left">
            {!compact && footerNote && (
              <p className="text-[10px] font-medium text-slate-500">{footerNote}</p>
            )}
          </div>

          <div className="flex items-end gap-4">
            {config.show_seal !== false && (
              <div
                className={clsx('grid shrink-0 place-items-center rounded-full border-2 font-bold uppercase tracking-wider', compact ? 'h-5 w-5 text-[5px]' : 'h-12 w-12 text-[8px]')}
                style={{ borderColor: accent, color: accent }}
              >
                Official
              </div>
            )}

            <div className="text-center">
              {config.signature_url && !compact && (
                <img src={config.signature_url} alt="Signature" className="mx-auto mb-1 h-9 max-w-[110px] object-contain" />
              )}
              <div className={clsx('border-t border-slate-400 pt-1', compact ? 'w-12' : 'w-36')}>
                <p className={clsx('font-bold text-slate-900', compact ? 'text-[6px]' : 'text-xs')}>{approverName}</p>
                {!compact && <p className="text-[10px] text-slate-500">{approverPos}</p>}
              </div>
            </div>

            {config.show_qr !== false && !compact && (
              <div className="flex shrink-0 flex-col items-center rounded-lg border border-slate-200/90 bg-white p-1.5 shadow-2xs">
                {qrSvg ? (
                  <img src={qrSvg} alt="Verify QR" className="h-14 w-14 block rounded-xs" />
                ) : (
                  <PreviewQrSvg />
                )}
                <span className="mt-1 text-[7px] font-bold uppercase tracking-wider text-slate-400">
                  Scan to verify
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export function openCertificatePrintWindow(certificate) {
  const snapshot = certificate?.snapshot || {}
  const cfg = snapshot.config || {}
  const orientation = snapshot.orientation || certificate?.template?.orientation || 'landscape'
  const emp = snapshot.employee || {}
  const vars = {
    company_name: snapshot.company_name || '',
    employee_name: emp.name || '',
    employee_id: emp.employee_code || '',
    department: emp.department || '',
    position: emp.position || '',
    certificate_title: certificate?.title || cfg.certificate_title || '',
    award_description: certificate?.description || cfg.award_description || '',
    award_period: certificate?.award_period || '',
    issue_date: certificate?.issue_date || '',
    approved_by: certificate?.approved_by_name || cfg.approved_by_name || '',
    certificate_id: certificate?.certificate_code || '',
  }

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const bg = cfg.background_color || '#FFFFFF'
  const primary = cfg.primary_color || '#1E3A8A'
  const accent = cfg.accent_color || '#D97706'
  const borderCss = cfg.border_style === 'none'
    ? 'border: none;'
    : cfg.border_style === 'double'
    ? `border: 6px solid ${primary}; outline: 2px solid ${accent}; outline-offset: -12px;`
    : cfg.border_style === 'framed'
      ? `border: 10px solid ${primary}; outline: 1px solid ${accent}; outline-offset: -14px;`
      : cfg.border_style === 'minimal'
        ? `border-top: 8px solid ${primary}; border-bottom: 8px solid ${accent}; border-left: 1px solid #cbd5e1; border-right: 1px solid #cbd5e1;`
        : `border: 3px solid ${primary}; outline: 1px dashed ${accent}; outline-offset: -10px;`

  const fontStack = cfg.font_family === 'sans'
    ? 'Inter, "Kantumruy Pro", "Noto Sans Khmer", sans-serif'
    : 'Georgia, "Kantumruy Pro", "Battambang", "Noto Sans Khmer", serif'

  const win = window.open('', '_blank', 'width=1050,height=760')
  if (!win) return

  win.document.write(`<!DOCTYPE html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${esc(vars.certificate_id)} - ${esc(vars.employee_name)}</title>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
      <link href="https://fonts.googleapis.com/css2?family=Battambang:wght@400;700&family=Kantumruy+Pro:wght@400;600;700&display=swap" rel="stylesheet" />
      <style>
        @page { size: A4 ${orientation}; margin: 10mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { margin: 0; background: #fff; font-family: ${fontStack}; }
        .sheet {
          width: 100%;
          height: ${orientation === 'portrait' ? '275mm' : '188mm'};
          background-color: ${esc(bg)};
          ${cfg.background_image_url ? `background-image: url('${esc(cfg.background_image_url)}'); background-size: cover; background-position: center;` : ''}
          ${borderCss}
          padding: 18mm 20mm;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          text-align: ${esc(cfg.text_align || 'center')};
        }
        .header { display: flex; align-items: center; justify-content: ${cfg.text_align === 'left' ? 'flex-start' : cfg.text_align === 'right' ? 'flex-end' : 'center'}; gap: 12px; }
        .logo { height: 42px; max-width: 120px; object-fit: contain; }
        .subtitle { font-size: 12px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: ${esc(accent)}; margin: 0; }
        .title { font-size: ${Number(cfg.title_size || 30)}px; font-weight: 700; color: ${esc(primary)}; margin: 10px 0 8px; }
        .prefix { font-size: 13px; color: #64748b; margin: 0 0 8px; }
        .recipient { font-size: 30px; font-weight: 700; color: #0f172a; margin: 0 0 10px; }
        .divider { width: 120px; height: 2px; background: ${esc(accent)}; margin: ${cfg.text_align === 'left' ? '0 0 12px' : cfg.text_align === 'right' ? '0 0 12px auto' : '0 auto 12px'}; }
        .desc { font-size: ${Number(cfg.body_size || 14)}px; line-height: 1.65; color: #334155; max-width: 680px; margin: 0 auto; }
        .achieve { font-size: 12px; font-weight: 600; color: ${esc(primary)}; margin: 10px auto 0; max-width: 620px; }
        .footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
        .foot-note { font-size: 10px; color: #64748b; text-align: left; }
        .sign-wrap { display: flex; align-items: flex-end; gap: 18px; }
        .seal { width: 52px; height: 52px; border-radius: 999px; border: 2px solid ${esc(accent)}; color: ${esc(accent)}; display: grid; place-items: center; font-size: 9px; font-weight: 700; text-transform: uppercase; }
        .sig-box { text-align: center; }
        .sig-img { height: 38px; max-width: 120px; object-fit: contain; display: block; margin: 0 auto 4px; }
        .sig-line { width: 150px; border-top: 1px solid #64748b; padding-top: 4px; }
        .sig-name { font-size: 12px; font-weight: 700; color: #0f172a; margin: 0; }
        .sig-pos { font-size: 10px; color: #64748b; margin: 2px 0 0; }
        .qr-box { display: flex; flex-direction: column; align-items: center; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; padding: 5px; }
        .qr { width: 58px; height: 58px; display: block; }
        .qr-label { font-size: 7px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin: 3px 0 0; }
      </style>
    </head>
    <body>
      <div class="sheet">
        <div class="header">
          ${cfg.show_logo !== false && cfg.logo_url ? `<img class="logo" src="${esc(cfg.logo_url)}" alt="Logo" />` : ''}
          <p class="subtitle">${esc(resolveCertificateText(cfg.header_subtitle || '{{company_name}}', vars))}</p>
        </div>
        <div>
          <h1 class="title">${esc(resolveCertificateText(vars.certificate_title, vars))}</h1>
          <p class="prefix">${esc(resolveCertificateText(cfg.recipient_prefix || 'This certificate is proudly presented to', vars))}</p>
          <p class="recipient">${esc(resolveCertificateText(cfg.recipient_text || '{{employee_name}}', vars))}</p>
          <div class="divider"></div>
          <p class="desc">${esc(resolveCertificateText(vars.award_description, vars))}</p>
          ${cfg.achievement_details ? `<p class="achieve">${esc(resolveCertificateText(cfg.achievement_details, vars))}</p>` : ''}
        </div>
        <div class="footer">
          <div class="foot-note">${esc(resolveCertificateText(cfg.footer_note || '', vars))}</div>
          <div class="sign-wrap">
            ${cfg.show_seal !== false ? `<div class="seal">Official</div>` : ''}
            <div class="sig-box">
              ${cfg.signature_url ? `<img class="sig-img" src="${esc(cfg.signature_url)}" alt="Signature" />` : ''}
              <div class="sig-line">
                <p class="sig-name">${esc(resolveCertificateText(cfg.approved_by_name || '{{approved_by}}', vars))}</p>
                <p class="sig-pos">${esc(cfg.approved_by_position || 'Authorized Signatory')}</p>
              </div>
            </div>
            ${cfg.show_qr !== false && snapshot.qr_svg ? `<div class="qr-box"><img class="qr" src="${snapshot.qr_svg}" alt="QR" /><p class="qr-label">Scan to verify</p></div>` : ''}
          </div>
        </div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
    </body>
  </html>`)
  win.document.close()
}
