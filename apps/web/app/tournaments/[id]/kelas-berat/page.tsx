'use client';

import { parseUnderLimitsText, validateUnderLimits } from '@bagantkd/rules';
import { useEffect, useMemo, useState } from 'react';

import { api } from '../../../../lib/api';
import { useDevAuth } from '../../../../lib/dev-auth';
import { useApiSWR } from '../../../../lib/use-api-swr';

const STREAM_LABEL: Record<string, string> = { SEMI_PRESTASI: 'Semi Prestasi', PRESTASI: 'Prestasi' };
const DIVISION_LABEL: Record<string, string> = {
  PRA_CADET_A: 'Pra Cadet A',
  PRA_CADET_B: 'Pra Cadet B',
  PRA_CADET_C: 'Pra Cadet C',
  PRA_CADET: 'Pra Cadet',
  CADET: 'Cadet',
  JUNIOR: 'Junior',
  SENIOR: 'Senior',
};
const GENDER_LABEL: Record<string, string> = { MALE: 'Putra', FEMALE: 'Putri' };
const GENDER_ORDER: Record<string, number> = { MALE: 0, FEMALE: 1 };
const DIVISION_ORDER = Object.keys(DIVISION_LABEL);

const toText = (limits: readonly number[]): string => limits.join(', ');

/** Editor for the weight-class tables: one line of "Under" limits (kg) per division and gender. The
 * "Over" class after the highest limit is added automatically. Saved edits apply to the next upload
 * of the participant workbook. */
export default function KelasBeratPage() {
  const auth = useDevAuth();
  const { data, error, mutate } = useApiSWR(auth.actorId ? ['weight-classes', auth.actorId] : null, () =>
    api.weightClasses(auth.actorId),
  );
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (data) setDraft(Object.fromEntries(data.tables.map((t) => [t.key, toText(t.limits)])));
  }, [data]);

  const tables = useMemo(
    () =>
      [...(data?.tables ?? [])].sort(
        (a, b) =>
          a.stream.localeCompare(b.stream) ||
          (GENDER_ORDER[a.gender] ?? 9) - (GENDER_ORDER[b.gender] ?? 9) ||
          DIVISION_ORDER.indexOf(a.ageDivisionCode) - DIVISION_ORDER.indexOf(b.ageDivisionCode),
      ),
    [data],
  );

  const problems = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const t of tables) out[t.key] = validateUnderLimits(parseUnderLimitsText(draft[t.key] ?? ''));
    return out;
  }, [tables, draft]);
  const hasProblem = Object.values(problems).some((p) => p.length > 0);

  const save = async (reset: boolean) => {
    if (!data) return;
    setSaving(true);
    setMessage(null);
    try {
      const overrides: Record<string, readonly number[]> = {};
      if (!reset)
        for (const t of data.tables) {
          const next = parseUnderLimitsText(draft[t.key] ?? '');
          if (next.join(',') !== t.defaultLimits.join(',')) overrides[t.key] = next;
        }
      await api.saveWeightClasses(auth.actorId, overrides);
      await mutate();
      setMessage({
        kind: 'ok',
        text: 'Tersimpan. Unggah ulang file peserta (.xlsx) agar kelas baru dipakai.',
      });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Gagal menyimpan.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="content content-wide">
      <h1 className="page-title">Kelas Berat</h1>
      <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>
        Tulis batas Under (kg) dari yang teringan, dipisah koma. Kelas Over otomatis ditambahkan setelah batas
        tertinggi. Perubahan berlaku pada unggahan file peserta berikutnya.
      </p>
      {error ? <div className="state-error">Gagal memuat kelas berat: {error.message}</div> : null}
      {!data && !error ? <div className="state-loading">Memuat kelas berat…</div> : null}
      {tables.map((t) => {
        const probs = problems[t.key] ?? [];
        return (
          <div className="panel" key={t.key} style={{ marginBottom: 10, padding: 12 }}>
            <label htmlFor={`wc-${t.key}`} style={{ fontWeight: 600 }}>
              {STREAM_LABEL[t.stream] ?? t.stream} · {DIVISION_LABEL[t.ageDivisionCode] ?? t.ageDivisionCode}{' '}
              · {GENDER_LABEL[t.gender] ?? t.gender}
              {t.edited ? <span style={{ color: 'var(--amber, #b7791f)' }}> (diubah)</span> : null}
            </label>
            <input
              id={`wc-${t.key}`}
              style={{ width: '100%', marginTop: 6 }}
              value={draft[t.key] ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [t.key]: e.target.value }))}
              aria-invalid={probs.length > 0}
            />
            {probs.length > 0 ? (
              <div style={{ color: 'var(--red)', fontSize: 12, marginTop: 4 }}>{probs.join('; ')}</div>
            ) : (
              <div style={{ color: 'var(--text-dim)', fontSize: 12, marginTop: 4 }}>
                Over {parseUnderLimitsText(draft[t.key] ?? '').at(-1) ?? '-'} kg ditambahkan otomatis
              </div>
            )}
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button
          type="button"
          className="btn"
          disabled={saving || hasProblem || !data}
          onClick={() => void save(false)}
        >
          {saving ? 'Menyimpan…' : 'Simpan'}
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          disabled={saving || !data}
          onClick={() => void save(true)}
        >
          Kembalikan ke bawaan
        </button>
      </div>
      {message ? (
        <div
          role="status"
          style={{ marginTop: 10, color: message.kind === 'ok' ? 'var(--green, #2f855a)' : 'var(--red)' }}
        >
          {message.text}
        </div>
      ) : null}
    </main>
  );
}
