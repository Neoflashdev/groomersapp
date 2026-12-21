import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { PriceBreakdownView } from '@/features/pricing/PriceBreakdown';
import { calculatePrice } from '@/domain/pricing';
import { defaultSettings } from '@/domain/defaults';
import { StatusBadge, VaccineChip, PhoneInput } from '@/components/shared';

describe('components', () => {
  it('price breakdown shows every traceable line', () => {
    const s = { ...defaultSettings('2026-01-01T00:00:00Z', 'UTC'), roundTo: 5 as const };
    const b = calculatePrice(
      { weightLb: 35, coatTypeId: 'curly', condition: 'light_matting', baseService: { name: 'Full groom', priceBySize: { small: 6000, medium: 7333, large: 9000, xl: 11000 }, flatPrice: null }, addons: [{ name: 'Nails', priceBySize: null, flatPrice: 1500 }] },
      s,
    );
    render(<PriceBreakdownView b={b} testId="calc" />);
    expect(screen.getByText('Full groom (Medium)')).toBeInTheDocument();
    expect(screen.getByText('Coat: Curly / doodle (+20%)')).toBeInTheDocument();
    expect(screen.getByText('Matting: Light matting')).toBeInTheDocument();
    expect(screen.getByText('Add-on: Nails')).toBeInTheDocument();
    expect(screen.getByText('Rounding')).toBeInTheDocument();
    expect(screen.getByTestId('calc-total')).toHaveTextContent('$115.00');
  });
  it('status and vaccine chips use text, not just color', () => {
    render(
      <>
        <StatusBadge status="no_show" />
        <VaccineChip status="missing_rabies" />
      </>,
    );
    expect(screen.getByText('No-show')).toBeInTheDocument();
    expect(screen.getByText('Missing rabies')).toBeInTheDocument();
  });
  it('phone input formats as you type and emits digits', async () => {
    const seen: string[] = [];
    function Wrap() {
      const [v, setV] = useState('');
      return <PhoneInput label="Phone" value={v} onChange={(d) => { seen.push(d); setV(d); }} />;
    }
    render(<Wrap />);
    await userEvent.type(screen.getByLabelText('Phone'), '5551234567');
    expect(screen.getByLabelText('Phone')).toHaveValue('(555) 123-4567');
    expect(seen.at(-1)).toBe('5551234567');
  });
});
