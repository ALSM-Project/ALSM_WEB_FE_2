import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveTsxRenderer } from './LiveTsxRenderer';

describe('LiveTsxRenderer (FE2)', () => {
  it('renders BMS TSX with real 3270 colors and grid dimensions on black legacy background', () => {
    const bmsTsx = `
      export function COSGN00() {
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(80, 1ch)', gridTemplateRows: 'repeat(24, 1.35em)' }}>
            <span style={{ gridRow: 2, gridColumn: '10 / span 20' }} className="whitespace-pre font-semibold text-white">{'CardDemo Sign-On'}</span>
            <span style={{ gridRow: 4, gridColumn: '5 / span 10' }} className="whitespace-pre text-green-400">{'User ID:'}</span>
            <input style={{ gridRow: 4, gridColumn: '20 / span 8' }} id="userid" name="userid" maxLength={8} className="bg-black text-green-400" />
          </div>
        );
      }
    `;

    render(<LiveTsxRenderer tsxCode={bmsTsx} screenName="COSGN00.bms" />);

    const title = screen.getByText('CardDemo Sign-On');
    expect(title.className).toContain('text-white');

    const label = screen.getByText('User ID:');
    expect(label.className).toContain('text-[#00dd00]');

    const input = document.querySelector('input[name="userid"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.style.gridRow).toBe('4');
    expect(input.style.gridColumn).toBe('20 / span 8');
  });

  it('renders DSPF GridItem TSX at real positions without hardcoded BMS fallback banner', () => {
    const dspfTsx = `
      export default function WORD() {
        return (
          <>
            <GridItem col={12} row={3}>
              <label>CUSTOMER INQUIRY</label>
            </GridItem>
            <GridItem col={12} row={5}>
              <Input maxLength={10} id='custid' name='custid' value={formData.custid} />
            </GridItem>
          </>
        );
      }
    `;

    render(<LiveTsxRenderer tsxCode={dspfTsx} screenName="WORD.dspf" />);

    expect(screen.queryByText('=== BMS 3270 TERMINAL ===')).not.toBeInTheDocument();
    expect(screen.queryByText('ENTER=Process   F3=Exit')).not.toBeInTheDocument();

    const heading = screen.getByText('CUSTOMER INQUIRY');
    expect(heading.style.gridRow).toBe('3');
    expect(heading.style.gridColumn).toBe('12 / span 16');

    const input = document.querySelector('input[name="custid"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.style.gridRow).toBe('5');
    expect(input.style.gridColumn).toBe('12 / span 10');
  });
});
