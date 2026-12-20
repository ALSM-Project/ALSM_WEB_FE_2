import React from 'react';
import { RefreshCw, Inbox } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render?: (item: T, index: number) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  verticalAlign?: 'middle' | 'top';
  width?: string;
  minWidth?: string;
  maxWidth?: string;
  priority?: 'primary' | 'secondary' | 'low';
  /** Hide this column below a container-width breakpoint to prioritize primary columns on narrower containers */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  nowrap?: boolean;
  truncate?: boolean;
  numeric?: boolean;
  sticky?: 'left' | 'right';
  className?: string;
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T, index: number) => string | number;
  isLoading?: boolean;
  emptyMessage?: string;
  onRowClick?: (item: T) => void;
  /** Optional mobile card renderer shown below `md` breakpoint instead of the table */
  mobileCardRender?: (item: T, index: number) => React.ReactNode;
  density?: 'standard' | 'compact';
  tableLayout?: 'auto' | 'fixed';
  className?: string;
}

const HIDE_BELOW_CLASS: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden @[640px]:table-cell',
  md: 'hidden @[768px]:table-cell',
  lg: 'hidden @[960px]:table-cell',
  xl: 'hidden @[1120px]:table-cell',
  '2xl': 'hidden @[1280px]:table-cell',
};

const ALIGN_CLASS: Record<'left' | 'center' | 'right', string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  emptyMessage = 'No records found',
  onRowClick,
  mobileCardRender,
  density = 'standard',
  tableLayout = 'auto',
  className = '',
}: DataTableProps<T>) {
  const cellPad = density === 'compact' ? 'py-2 px-2.5 @[1120px]:px-3.5' : 'py-2.5 px-2.5 @[1120px]:px-3.5';

  return (
    <div className={`w-full min-w-0 max-w-full border border-[#DCE3EC] rounded-lg bg-white shadow-xs overflow-hidden ${className}`}>
      {mobileCardRender && (
        <div className="md:hidden divide-y divide-[#E8EDF4]">
          {isLoading ? (
            <div className="py-8 text-center text-xs text-[#8491A3]">
              <div className="flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#244A70]" />
                <span>Loading data...</span>
              </div>
            </div>
          ) : data.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8491A3]">
              <div className="flex flex-col items-center justify-center gap-1.5">
                <Inbox className="w-5 h-5 text-[#8491A3]" />
                <span className="font-medium">{emptyMessage}</span>
              </div>
            </div>
          ) : (
            data.map((item, index) => (
              <div
                key={keyExtractor(item, index)}
                onClick={onRowClick ? () => onRowClick(item) : undefined}
                className={onRowClick ? 'cursor-pointer hover:bg-[#F8FAFC] transition-colors' : ''}
              >
                {mobileCardRender(item, index)}
              </div>
            ))
          )}
        </div>
      )}

      <div
        className={`${mobileCardRender ? 'hidden md:block ' : ''}overflow-x-auto`}
        style={{ containerType: 'inline-size' }}
      >
        <table
          className={`w-full text-left border-collapse text-xs ${
            tableLayout === 'fixed' ? 'table-fixed' : 'table-auto'
          }`}
        >
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#DCE3EC]">
              {columns.map((col) => {
                const resolvedAlign = col.align ?? (col.numeric ? 'right' : col.key.toLowerCase() === 'actions' || col.key.toLowerCase() === 'action' ? 'center' : 'left');
                const stickyClass =
                  col.sticky === 'left'
                    ? 'sticky left-0 z-10 bg-[#F8FAFC]'
                    : col.sticky === 'right'
                    ? 'sticky right-0 z-10 bg-[#F8FAFC]'
                    : '';
                return (
                  <th
                    key={col.key}
                    style={{
                      width: col.width,
                      minWidth: col.minWidth,
                      maxWidth: col.maxWidth,
                    }}
                    className={`${cellPad} font-semibold text-[11px] uppercase tracking-wider text-[#475569] select-none whitespace-nowrap ${
                      ALIGN_CLASS[resolvedAlign]
                    } ${col.hideBelow ? HIDE_BELOW_CLASS[col.hideBelow] : ''} ${stickyClass} ${
                      col.headerClassName || col.className || ''
                    }`}
                  >
                    {col.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8EDF4]">
            {isLoading ? (
              <tr>
                <td colSpan={columns.length} className="py-8 text-center text-[#8491A3]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#244A70]" />
                    <span>Loading data...</span>
                  </div>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-8 text-center text-[#8491A3]">
                  <div className="flex flex-col items-center justify-center gap-1.5">
                    <Inbox className="w-5 h-5 text-[#8491A3]" />
                    <span className="font-medium">{emptyMessage}</span>
                  </div>
                </td>
              </tr>
            ) : (
              data.map((item, index) => {
                const isClickable = Boolean(onRowClick);
                return (
                  <tr
                    key={keyExtractor(item, index)}
                    onClick={isClickable ? () => onRowClick?.(item) : undefined}
                    className={`transition-colors ${
                      isClickable ? 'hover:bg-[#F4F7FB] cursor-pointer' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {columns.map((col) => {
                      const cellValue = (item as Record<string, React.ReactNode>)[col.key];
                      const resolvedAlign = col.align ?? (col.numeric ? 'right' : col.key.toLowerCase() === 'actions' || col.key.toLowerCase() === 'action' ? 'center' : 'left');
                      const vAlign = col.verticalAlign === 'top' ? 'align-top' : 'align-middle';
                      const stickyClass =
                        col.sticky === 'left'
                          ? 'sticky left-0 z-10 bg-white'
                          : col.sticky === 'right'
                          ? 'sticky right-0 z-10 bg-white'
                          : '';
                      return (
                        <td
                          key={col.key}
                          style={{
                            width: col.width,
                            minWidth: col.minWidth,
                            maxWidth: col.maxWidth,
                          }}
                          className={`${cellPad} text-[#17263A] ${vAlign} ${
                            ALIGN_CLASS[resolvedAlign]
                          } ${col.numeric ? 'tabular-nums font-medium whitespace-nowrap' : ''} ${
                            col.nowrap ? 'whitespace-nowrap' : ''
                          } ${col.truncate ? 'truncate' : ''} ${
                            col.hideBelow ? HIDE_BELOW_CLASS[col.hideBelow] : ''
                          } ${stickyClass} ${col.cellClassName || col.className || ''}`}
                        >
                          {col.render ? col.render(item, index) : cellValue}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default DataTable;
