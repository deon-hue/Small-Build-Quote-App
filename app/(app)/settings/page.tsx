'use client'

import { useState, useEffect, useRef } from 'react'
import NumInput from '@/components/NumInput'
import { useApp } from '@/contexts/AppContext'
import type { Settings } from '@/lib/types'
import XeroConnectionCard from '@/components/XeroConnectionCard'
import NotificationSettings from '@/components/NotificationSettings'
import MailAddresses from '@/components/MailAddresses'
import { shrinkLogo } from '@/lib/image-shrink'
import XeroAccountMapping from '@/components/XeroAccountMapping'
import './touch.css'
import './sections.css'

/** The sections of Company Setup, and which saved settings each one owns (a section's Save writes only these). Sections with no keys (alerts, accounting) save themselves. */
type SectionId = 'company' | 'invoicing' | 'accounting' | 'quotes' | 'alerts'
const SECTIONS: { id: SectionId; label: string; icon: string; hint: string; keys: (keyof Settings)[] }[] = [
  { id: 'company', label: 'Company', icon: '🏢', hint: 'Logo, name, contact details', keys: ['logo', 'name', 'tagline', 'contact', 'phone', 'email', 'website', 'vatNumber', 'companyNumber', 'address'] },
  { id: 'invoicing', label: 'Invoicing', icon: '🧾', hint: 'Terms, invoice defaults, bank details', keys: ['terms', 'extra', 'invoicePaymentDays', 'invoiceVatDefault', 'invoicePaymentMethods', 'invoiceAccountName', 'invoiceBankName', 'invoiceSortCode', 'invoiceAccountNumber', 'invoiceDefaultNotes'] },
  { id: 'accounting', label: 'Accounting', icon: '🧮', hint: 'Xero connection and accounts', keys: [] },
  { id: 'quotes', label: 'Quotes and website', icon: '🌐', hint: 'Get-a-Quote page estimate', keys: ['defaultMarkup', 'vatRate', 'vatRegistered'] },
  { id: 'alerts', label: 'Alerts and email', icon: '🔔', hint: 'Notifications, email addresses', keys: [] },
]
const SECTION_KEY = 'sbc_settings_section'
const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export default function SettingsPage() {
  const { settings, saveSettings, loading } = useApp()
  const [form, setForm] = useState<Settings>(settings)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [section, setSection] = useState<SectionId>('company')
  const [savedSection, setSavedSection] = useState<SectionId | null>(null)
  // remember the last section opened on this computer
  useEffect(() => {
    try { const v = localStorage.getItem(SECTION_KEY) as SectionId | null; if (v && SECTIONS.some(x => x.id === v)) setSection(v) } catch { /* private window */ }
  }, [])
  function chooseSection(id: SectionId) {
    setSection(id)
    try { localStorage.setItem(SECTION_KEY, id) } catch { /* private window */ }
  }
  const logoInputRef = useRef<HTMLInputElement>(null)

  // When the saved settings change (after a save), take them in for every setting EXCEPT ones being edited and not saved yet, so saving one section never throws away another section's typing
  const lastSaved = useRef<Settings>(settings)
  useEffect(() => {
    const prev = lastSaved.current
    lastSaved.current = settings
    setForm(cur => {
      const next: Settings = { ...settings }
      for (const sec of SECTIONS) for (const k of sec.keys) if (!sameValue(cur[k], prev[k])) (next as unknown as Record<string, unknown>)[k] = cur[k]
      return next
    })
  }, [settings])

  /** the section's own settings that have been changed and not saved */
  const changedKeys = (id: SectionId) => (SECTIONS.find(x => x.id === id)?.keys ?? []).filter(k => !sameValue(form[k], settings[k]))
  /** Save ONE section: only its own settings are written (on top of what is already saved), so another section's half-typed changes are never saved by accident */
  async function handleSave() {
    const sec = SECTIONS.find(x => x.id === section)
    if (!sec || sec.keys.length === 0) return
    setSaving(true)
    try {
      const patch: Partial<Settings> = {}
      for (const k of sec.keys) (patch as Record<string, unknown>)[k] = form[k]
      await saveSettings({ ...settings, ...patch })
      setSaved(true); setSavedSection(sec.id)
      setTimeout(() => setSaved(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  async function handleLogoFile(file: File) {
    if (!file.type.startsWith('image/')) return
    const small = await shrinkLogo(file)
    if (small.size > 3 * 1024 * 1024) { alert('Logo too large — max 3MB.'); return }
    const reader = new FileReader()
    reader.onload = e => setForm(f => ({ ...f, logo: e.target?.result as string }))
    reader.readAsDataURL(small)
  }

  if (loading) return <div style={{ padding: 40, color: 'var(--muted)' }}>Loading…</div>

  const f = (key: keyof Settings) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm(prev => ({ ...prev, [key]: e.target.value }))
  })

  return (
    <div className="st-page st-shell" style={{ maxWidth: 1040 }}>
      {/* Touch header (phone/tablet only) */}
      <div className="tp-head">
        <div>
          <div className="tp-kicker">Company</div>
          <h1 className="tp-title">Settings</h1>
        </div>
      </div>

      <div className="st-layout">
        <nav className="st-nav" aria-label="Company setup sections">
          {SECTIONS.map(x => (
            <button key={x.id} type="button" className={'st-nav-item' + (section === x.id ? ' on' : '')} onClick={() => chooseSection(x.id)} aria-current={section === x.id ? 'page' : undefined}>
              <span className="st-nav-ic" aria-hidden="true">{x.icon}</span>
              <span className="st-nav-tx"><span className="st-nav-lb">{x.label}</span><span className="st-nav-hint">{x.hint}</span></span>
              {changedKeys(x.id).length > 0 && <span className="st-dot" title="Changes not saved yet" />}
            </button>
          ))}
        </nav>
        <div className="st-body">

      {section === 'alerts' && (<>
        {/* Alerts on your phone and tablet */}
        <NotificationSettings />

        {/* This company's own addresses for supplier quotes and documents */}
        <MailAddresses />
      </>)}

      {/* Company logo */}
      {section === 'company' && (<>
      <div className="card">
        <div className="card-hd">Company Logo</div>
        <div className="st-logo" style={{ padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 20 }}>
          {form.logo
            ? <div>
                <img src={form.logo} alt="Logo" style={{ height: 64, maxWidth: 200, objectFit: 'contain', border: '1px solid var(--border)', borderRadius: 4 }} />
              </div>
            : <div style={{ width: 120, height: 64, background: 'var(--warm)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--muted)' }}>
                No logo
              </div>
          }
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-sm btn-outline" onClick={() => logoInputRef.current?.click()}>
              {form.logo ? 'Change Logo' : 'Upload Logo'}
            </button>
            {form.logo && (
              <button className="btn-sm btn-danger" onClick={() => setForm(f => ({ ...f, logo: '' }))}>Remove</button>
            )}
          </div>
          <input ref={logoInputRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => { const file = e.target.files?.[0]; if (file) handleLogoFile(file) }} />
        </div>
      </div>

      {/* Company details */}
      <div className="card">
        <div className="card-hd">Company Details</div>
        <div style={{ padding: '18px 20px' }}>
          <div className="row2">
            <div className="fg"><label>Company Name</label><input {...f('name')} placeholder="Your company name" /></div>
            <div className="fg"><label>Tagline</label><input {...f('tagline')} placeholder="Building Extensions & Renovations" /></div>
          </div>
          <div className="row2">
            <div className="fg"><label>Contact Name</label><input {...f('contact')} placeholder="John Smith" /></div>
            <div className="fg"><label>Phone</label><input {...f('phone')} placeholder="01234 567890" /></div>
          </div>
          <div className="fg"><label>Email</label><input type="email" {...f('email')} placeholder="info@company.co.uk" /></div>
          <div className="row2">
            <div className="fg"><label>Website</label><input {...f('website')} placeholder="www.yourcompany.co.uk" /></div>
            <div className="fg"><label>VAT Number</label><input {...f('vatNumber')} placeholder="Leave blank if not VAT registered" /></div>
          </div>
          <div className="fg"><label>Company Number</label><input {...f('companyNumber')} placeholder="Limited companies only — leave blank for sole traders" /></div>
          <div className="fg"><label>Address</label><textarea value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))} rows={2} placeholder="123 High Street&#10;London EC1A 1BB" /></div>
        </div>
      </div>

      </>)}

      {/* Public Get-a-Quote estimate */}
      {section === 'quotes' && (<>
      <div className="card">
        <div className="card-hd">Get-a-Quote Page Estimate</div>
        <div style={{ padding: '18px 20px' }}>
          <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 14, lineHeight: 1.5 }}>
            The instant estimate your website visitors see. It starts from your Back Office rates, adds your markup, then adds VAT on top if you are VAT registered.
          </div>
          <div className="row2">
            <div className="fg">
              <label>Markup on costs (%)</label>
              <NumInput type="number" min={0} max={200} step={0.5}
                value={form.defaultMarkup ?? 20}
                onChange={e => setForm(p => ({ ...p, defaultMarkup: e.target.value === '' ? 0 : Number(e.target.value) }))} />
            </div>
            <div className="fg">
              <label>VAT rate (%)</label>
              <NumInput type="number" min={0} max={100} step={0.5}
                value={form.vatRate ?? 20} disabled={!form.vatRegistered}
                onChange={e => setForm(p => ({ ...p, vatRate: e.target.value === '' ? 0 : Number(e.target.value) }))} />
            </div>
          </div>
          <div className="fg">
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={form.vatRegistered ?? false}
                onChange={e => setForm(p => ({ ...p, vatRegistered: e.target.checked }))}
                style={{ width: 'auto', accentColor: 'var(--moss)' }}
              />
              <span>We are VAT registered — add VAT to the website estimate</span>
            </label>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-hd">Enquiry form</div>
        <div style={{ padding: '18px 20px', fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>
          The public enquiry form, its link, QR code and embed code are set up from the Leads page (the Enquiry form button).{' '}
          <a href="/quote-requests" style={{ color: 'var(--moss)', fontWeight: 600 }}>Open Leads</a>
        </div>
      </div>
      </>)}

      {/* Terms */}
      {section === 'invoicing' && (<>
      <div className="card">
        <div className="card-hd">Payment Terms</div>
        <div style={{ padding: '18px 20px' }}>
          <div className="fg">
            <label>Payment Terms</label>
            <textarea value={form.terms} onChange={e => setForm(p => ({ ...p, terms: e.target.value }))} rows={4} />
          </div>
          <div className="fg">
            <label>Additional Terms / Exclusions</label>
            <textarea value={form.extra} onChange={e => setForm(p => ({ ...p, extra: e.target.value }))} rows={4} />
          </div>
        </div>
      </div>

      {/* Invoice defaults */}
      <div className="card">
        <div className="card-hd">Invoice Defaults</div>
        <div style={{ padding: '18px 20px' }}>

          {/* VAT + payment days */}
          <div className="row2" style={{ alignItems: 'flex-end' }}>
            <div className="fg">
              <label>Default Payment Due</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <NumInput
                  type="number" min={1} max={365}
                  value={form.invoicePaymentDays ?? 30}
                  onChange={e => setForm(p => ({ ...p, invoicePaymentDays: +e.target.value }))}
                  style={{ width: 80 }}
                />
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>days after issue date</span>
              </div>
            </div>
            <div className="fg">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.invoiceVatDefault ?? true}
                  onChange={e => setForm(p => ({ ...p, invoiceVatDefault: e.target.checked }))}
                  style={{ width: 'auto', accentColor: 'var(--moss)' }}
                />
                <span>Include VAT by default on new invoices</span>
              </label>
            </div>
          </div>

          {/* Payment methods */}
          <div className="fg" style={{ marginTop: 4 }}>
            <label>Accepted Payment Methods</label>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
              {['Bank Transfer', 'BACS', 'Cheque', 'Cash', 'Card'].map(method => {
                const checked = (form.invoicePaymentMethods ?? []).includes(method)
                return (
                  <label key={method} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      style={{ width: 'auto', accentColor: 'var(--moss)' }}
                      onChange={() => {
                        const current = form.invoicePaymentMethods ?? []
                        setForm(p => ({
                          ...p,
                          invoicePaymentMethods: checked
                            ? current.filter(m => m !== method)
                            : [...current, method],
                        }))
                      }}
                    />
                    {method}
                  </label>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bank details */}
      <div className="card">
        <div className="card-hd">Bank Details</div>
        <div style={{ padding: '18px 20px' }}>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14, lineHeight: 1.5 }}>
            These appear automatically on every invoice PDF in a dedicated Payment Details block.
          </p>
          <div className="row2">
            <div className="fg">
              <label>Account Name</label>
              <input
                value={form.invoiceAccountName ?? ''}
                onChange={e => setForm(p => ({ ...p, invoiceAccountName: e.target.value }))}
                placeholder="Smith Building Ltd"
              />
            </div>
            <div className="fg">
              <label>Bank Name</label>
              <input
                value={form.invoiceBankName ?? ''}
                onChange={e => setForm(p => ({ ...p, invoiceBankName: e.target.value }))}
                placeholder="Lloyds Bank"
              />
            </div>
          </div>
          <div className="row2">
            <div className="fg">
              <label>Sort Code</label>
              <input
                value={form.invoiceSortCode ?? ''}
                onChange={e => setForm(p => ({ ...p, invoiceSortCode: e.target.value }))}
                placeholder="12-34-56"
              />
            </div>
            <div className="fg">
              <label>Account Number</label>
              <input
                value={form.invoiceAccountNumber ?? ''}
                onChange={e => setForm(p => ({ ...p, invoiceAccountNumber: e.target.value }))}
                placeholder="12345678"
              />
            </div>
          </div>
          <div className="fg">
            <label>Default Invoice Notes</label>
            <textarea
              value={form.invoiceDefaultNotes ?? ''}
              onChange={e => setForm(p => ({ ...p, invoiceDefaultNotes: e.target.value }))}
              rows={3}
              placeholder="e.g. Please use the invoice number as your payment reference."
            />
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
              Pre-fills the Notes field on every new invoice. You can still edit it per invoice.
            </div>
          </div>
        </div>
      </div>

      </>)}

      {/* Save: only the section on screen, and only when it has settings of its own */}
      {SECTIONS.find(x => x.id === section)!.keys.length > 0 && (
        <div className="st-save" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : `💾 Save ${SECTIONS.find(x => x.id === section)!.label.toLowerCase()}`}
          </button>
          {saved && savedSection === section
            ? <span style={{ fontSize: 13, color: 'var(--moss)', fontWeight: 500 }}>✓ Saved</span>
            : changedKeys(section).length > 0 && <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>Changes in this section are not saved yet</span>}
        </div>
      )}

      {/* Xero accounting integration */}
      {section === 'accounting' && (
        <div>
          <XeroConnectionCard />
          <XeroAccountMapping />
        </div>
      )}
        </div>
      </div>
    </div>
  )
}
