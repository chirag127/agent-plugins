import type { ReactNode } from 'react';

/** A plain, scrollable table for the projects, compare and changelog pages. */
export function DataTable({ headers, rows }: { readonly headers: string[]; readonly rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col" className="bg-muted/50 p-2 text-left font-semibold">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are static and never reorder
            <tr key={index} className="border-t transition-colors hover:bg-accent/40">
              {row.map((cell, cellIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: cells are static and never reorder
                <td key={cellIndex} className="p-2 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
