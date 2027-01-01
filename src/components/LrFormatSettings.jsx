import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { companies as companiesApi } from '../services/api';
import { LR_FORMATS, DEFAULT_COPY_LABELS } from '../constants/lrFormats';

const INPUT =
  'w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500';
const LABEL = 'block text-sm font-medium text-slate-700 mb-2';
const CARD = 'bg-white rounded-lg border border-slate-200 p-6';

const DETAILS = [
  { key: 'lrTagline', label: 'Tagline', placeholder: 'Fleet Owner & Transport Contractor', max: 100, hint: 'Printed with the company name, except on Standard' },
  { key: 'lrJurisdiction', label: 'Jurisdiction City', placeholder: 'Ahmedabad', max: 40, hint: 'Prints "Subject to Ahmedabad jurisdiction"' },
  { key: 'lrTransporterId', label: 'Transporter ID', placeholder: 'TS000000000', max: 30, hint: 'Goods Consignment Note only' },
  { key: 'lrHsnCode', label: 'HSN / SAC Code', placeholder: '996791', max: 15, hint: 'Consignment Note with Charges only' },
];

const toForm = (company) => ({
  lrFormat: company?.lrFormat || 'standard',
  lrCopies: company?.lrCopies?.length ? company.lrCopies : [''],
  lrShowFreight: company?.lrShowFreight !== false,
  lrTagline: company?.lrTagline || '',
  lrJurisdiction: company?.lrJurisdiction || '',
  lrTransporterId: company?.lrTransporterId || '',
  lrHsnCode: company?.lrHsnCode || '',
  lrTerms: company?.lrTerms || '',
});

// Settings → LR Format: which layout Lorry Receipts print in, how many copies
// come out, and the details only an LR carries. Saved on the company record, so
// it applies to every LR the account downloads, old ones included.
export function LrFormatSettings({ canEdit }) {
  const { user } = useAuth();
  const [form, setForm] = useState(null);
  const [hasCompany, setHasCompany] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    companiesApi
      .get()
      .then(({ company }) => {
        if (cancelled) return;
        setHasCompany(Boolean(company));
        setForm(toForm(company));
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message || 'Failed to load the LR settings');
      });
    return () => { cancelled = true; };
  }, []);

  const setField = (key, value) => {
    setSaved(false);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Keeps what was typed for the copies that stay and suggests a name for the
  // new ones, including the first when it was printing without one.
  const setCopyCount = (count) =>
    setField(
      'lrCopies',
      Array.from({ length: count }, (_, i) => form.lrCopies[i] || (count > 1 ? DEFAULT_COPY_LABELS[i] : ''))
    );

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const { company } = await companiesApi.save({
        ...form,
        // The first save of any kind creates the company record, which needs a name.
        ...(hasCompany ? {} : { name: user?.company || '' }),
      });
      setHasCompany(true);
      setForm(toForm(company));
      setSaved(true);
    } catch (err) {
      setError(err.message || 'Failed to save the LR settings');
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 flex items-center gap-2">
        <AlertCircle className="w-5 h-5 shrink-0" />
        {loadError}
      </div>
    );
  }
  if (!form) return <p className="text-center py-12 text-slate-500">Loading...</p>;

  const copies = form.lrCopies.length;
  const perPage = LR_FORMATS.find((f) => f.id === form.lrFormat)?.perPage || 1;
  const pages = Math.ceil(copies / perPage);

  return (
    <div className="space-y-6">
      <div className={CARD}>
        <h2 className="text-xl font-semibold text-slate-900">LR Format</h2>
        <p className="text-sm text-slate-500 mt-1 mb-6">
          Every Lorry Receipt you download prints in this format, with your own company name, logo and signature.
        </p>
        <div role="radiogroup" aria-label="LR format" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {LR_FORMATS.map(({ id, name, description }) => {
            const selected = form.lrFormat === id;
            return (
              <div
                key={id}
                className={`rounded-lg border-2 overflow-hidden flex flex-col transition-colors ${
                  selected ? 'border-blue-600' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <label className={`flex-1 ${canEdit ? 'cursor-pointer' : ''}`}>
                  <span className="h-56 bg-slate-100 p-3 flex items-center justify-center">
                    <img
                      src={`/lr-formats/${id}.png`}
                      alt={`Sample of the ${name} format`}
                      className="max-h-full max-w-full object-contain shadow"
                    />
                  </span>
                  <span className="flex items-start gap-2 p-4 pb-2">
                    <input
                      type="radio"
                      name="lrFormat"
                      checked={selected}
                      onChange={() => setField('lrFormat', id)}
                      disabled={!canEdit}
                      className="w-4 h-4 mt-0.5 shrink-0 text-blue-600"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">{name}</span>
                      <span className="block text-xs text-slate-500 mt-1">{description}</span>
                    </span>
                  </span>
                </label>
                <a
                  href={`/lr-formats/${id}.png`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-4 pb-4 pl-10 text-xs text-blue-600 hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  View sample
                </a>
              </div>
            );
          })}
        </div>
      </div>

      <div className={CARD}>
        <h2 className="text-xl font-semibold text-slate-900">Copies</h2>
        <p className="text-sm text-slate-500 mt-1 mb-6">
          All copies come in one PDF, each with its own heading.
        </p>
        <div className="space-y-4 md:w-2/3">
          <div>
            <label htmlFor="lr-copy-count" className={LABEL}>Number of copies</label>
            <div className="flex items-center gap-3">
              <select
                id="lr-copy-count"
                value={copies}
                onChange={(e) => setCopyCount(Number(e.target.value))}
                disabled={!canEdit}
                className="w-24 px-4 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {DEFAULT_COPY_LABELS.map((_, i) => (
                  <option key={i} value={i + 1}>{i + 1}</option>
                ))}
              </select>
              <span className="text-sm text-slate-500">
                {pages} {pages === 1 ? 'page' : 'pages'} per LR
              </span>
            </div>
          </div>
          {form.lrCopies.map((label, i) => (
            <div key={i}>
              <label htmlFor={`lr-copy-${i}`} className={LABEL}>Heading on copy {i + 1}</label>
              <input
                id={`lr-copy-${i}`}
                type="text"
                value={label}
                maxLength={60}
                onChange={(e) => setField('lrCopies', form.lrCopies.map((l, j) => (j === i ? e.target.value : l)))}
                readOnly={!canEdit}
                placeholder="No heading"
                className={INPUT}
              />
            </div>
          ))}
        </div>
      </div>

      <div className={CARD}>
        <h2 className="text-xl font-semibold text-slate-900 mb-6">Printed Details</h2>
        <div className="space-y-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={form.lrShowFreight}
              onChange={(e) => setField('lrShowFreight', e.target.checked)}
              disabled={!canEdit}
              className="w-4 h-4 mt-0.5 text-blue-600"
            />
            <span>
              <span className="block text-sm font-medium text-slate-700">Show freight amounts on the LR</span>
              <span className="block text-xs text-slate-500 mt-1">
                When off, the LR prints TBB (to be billed) instead. Your invoices are not affected.
              </span>
            </span>
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {DETAILS.map(({ key, label, placeholder, max, hint }) => (
              <div key={key}>
                <label htmlFor={key} className={LABEL}>{label}</label>
                <input
                  id={key}
                  type="text"
                  value={form[key]}
                  maxLength={max}
                  onChange={(e) => setField(key, e.target.value)}
                  readOnly={!canEdit}
                  placeholder={placeholder}
                  className={INPUT}
                />
                <p className="text-xs text-slate-500 mt-1">{hint}</p>
              </div>
            ))}
          </div>

          <div>
            <label htmlFor="lrTerms" className={LABEL}>Terms and Declaration</label>
            <textarea
              id="lrTerms"
              rows={5}
              value={form.lrTerms}
              maxLength={1000}
              onChange={(e) => setField('lrTerms', e.target.value)}
              readOnly={!canEdit}
              placeholder={"1) Goods carried on owner's risk.\n2) ..."}
              className={INPUT}
            />
            <p className="text-xs text-slate-500 mt-1">
              Replaces the format&rsquo;s own terms. Leave blank to keep them. Long text prints smaller to fit.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}

      <div className="flex justify-end items-center gap-4">
        {saved && (
          <span className="flex items-center gap-2 text-sm text-green-700">
            <CheckCircle2 className="w-4 h-4" />
            LR format saved
          </span>
        )}
        {canEdit ? (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save LR Format'}
          </button>
        ) : (
          <p className="text-xs text-slate-500">Your role can view the LR format but not change it.</p>
        )}
      </div>
    </div>
  );
}
