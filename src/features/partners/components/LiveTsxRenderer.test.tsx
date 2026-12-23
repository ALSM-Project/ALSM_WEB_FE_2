import { fireEvent, render, screen } from '@testing-library/react';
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

  it('always draws a fixed 24x80 terminal and ignores items outside it (DSPF like BMS)', () => {
    const dspfTsx = `
      export default function ART201D() {
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(132, 0.75rem)', gridTemplateRows: 'repeat(27, 1.75rem)' }}>
            <GridItem col={100328} row={20161201}>
              <label></label>
            </GridItem>
            <GridItem col={4} row={2}>
              <label>Type options, press Enter.</label>
            </GridItem>
          </div>
        );
      }
    `;

    render(<LiveTsxRenderer tsxCode={dspfTsx} screenName="ART201D.dspf" />);

    expect(screen.getByText('80x24 Terminal Grid')).not.toBeNull();
    expect(screen.queryByText(/20161201/)).toBeNull();
    expect(screen.getByText('Type options, press Enter.')).not.toBeNull();
  });

  it('shows one DSPF record format at a time and switches with the tabs instead of overlapping them', () => {
    const dspfTsx = `
      export default function ART200D() {
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(80, 0.75rem)', gridTemplateRows: 'repeat(24, 1.75rem)' }}>
            <GridItem col={32} row={1} record="CTL01">
              <label>Work with Articles</label>
            </GridItem>
            <GridItem col={3} row={23} record="CTL01">
              <label>F3=Exit</label>
            </GridItem>
            <GridItem col={32} row={1} record="FMT02">
              <label>Article definition</label>
            </GridItem>
            <GridItem col={3} row={23} record="FMT02">
              <label>F12=Cancel</label>
            </GridItem>
          </div>
        );
      }
    `;

    render(<LiveTsxRenderer tsxCode={dspfTsx} screenName="ART200D.dspf" />);

    expect(screen.getByText('Work with Articles')).not.toBeNull();
    expect(screen.queryByText('Article definition')).toBeNull();
    expect(screen.queryByText('F12=Cancel')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'FMT02' }));

    expect(screen.getByText('Article definition')).not.toBeNull();
    expect(screen.getByText('F12=Cancel')).not.toBeNull();
    expect(screen.queryByText('Work with Articles')).toBeNull();
  });
});
