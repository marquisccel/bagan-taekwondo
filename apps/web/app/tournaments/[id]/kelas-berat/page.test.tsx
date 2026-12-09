import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { describe, expect, it, vi } from 'vitest';

import { api } from '../../../../lib/api';
import KelasBeratPage from './page';

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 't1' }) }));
vi.mock('../../../../lib/api', () => ({ api: { weightClasses: vi.fn(), saveWeightClasses: vi.fn() } }));
vi.mock('../../../../lib/dev-auth', () => ({ useDevAuth: vi.fn(() => ({ actorId: 'actor-1' })) }));

const table = {
  key: 'SEMI_PRESTASI|JUNIOR|FEMALE',
  stream: 'SEMI_PRESTASI',
  ageDivisionCode: 'JUNIOR',
  gender: 'FEMALE' as const,
  limits: [42, 44, 46],
  defaultLimits: [42, 44, 46],
  edited: false,
};

function renderPage() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <KelasBeratPage />
    </SWRConfig>,
  );
}

describe('Kelas Berat editor', () => {
  it('shows each table, blocks saving an invalid list, and saves only the changed table', async () => {
    vi.mocked(api.weightClasses).mockResolvedValue({ tables: [table] });
    vi.mocked(api.saveWeightClasses).mockResolvedValue({ ok: true });
    renderPage();
    const input = await screen.findByLabelText(/Semi Prestasi/);
    expect(input).toHaveValue('42, 44, 46');
    expect(screen.getByText(/Over 46 kg ditambahkan otomatis/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '44, 42' } });
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeDisabled();

    fireEvent.change(input, { target: { value: '42, 44, 47' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() =>
      expect(api.saveWeightClasses).toHaveBeenCalledWith('actor-1', {
        'SEMI_PRESTASI|JUNIOR|FEMALE': [42, 44, 47],
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/Unggah ulang/);
  });
});
