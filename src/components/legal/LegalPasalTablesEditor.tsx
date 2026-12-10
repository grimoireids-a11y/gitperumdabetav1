import React, { useState } from 'react';
import { ClipboardPaste, Plus, Table as TableIcon, Trash2 } from 'lucide-react';
import { LegalContentTable } from '../../types/legalProduct';
import { parseClipboardTableData } from '../../lib/legalTableParser';

interface LegalPasalTablesEditorProps {
  tables: LegalContentTable[];
  onChange: (nextTables: LegalContentTable[]) => void;
  onInsertTokenInText?: (token: string) => void;
  contextLabel?: string;
}

export const LegalPasalTablesEditor: React.FC<LegalPasalTablesEditorProps> = ({
  tables,
  onChange,
  onInsertTokenInText,
  contextLabel = 'Pasal',
}) => {
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteBuffer, setPasteBuffer] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  const createEmptyTable = (): LegalContentTable => ({
    id: `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    caption: '',
    placement: 'after_text',
    headers: ['Aspek', 'Uraian / Ketentuan', 'Keterangan'],
    rows: [
      { cells: ['', '', ''] },
      { cells: ['', '', ''] },
    ],
  });

  const handleAddEmptyTable = () => {
    onChange([...tables, createEmptyTable()]);
  };

  const handleApplyPastedTable = (htmlData: string, plainData: string) => {
    setPasteError(null);
    const parsed = parseClipboardTableData(htmlData, plainData);
    if (!parsed) {
      setPasteError(
        'Format tabel belum terbaca. Salin tabel langsung dari Microsoft Word/Excel lalu Ctrl+V di kotak ini, atau pisahkan kolom dengan Tab / garis "|".'
      );
      return false;
    }

    const nextTable: LegalContentTable = {
      id: `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      caption: '',
      placement: 'after_text',
      headers: parsed.headers,
      rows: parsed.rows,
    };
    onChange([...tables, nextTable]);
    setPasteBuffer('');
    setShowPasteBox(false);
    return true;
  };

  const updateTable = (tableId: string, patch: Partial<LegalContentTable>) => {
    onChange(tables.map((t) => (t.id === tableId ? { ...t, ...patch } : t)));
  };

  const removeTable = (tableId: string) => {
    onChange(tables.filter((t) => t.id !== tableId));
  };

  const addColumn = (tbl: LegalContentTable) => {
    const nextHeaders = [...tbl.headers, `Kolom ${tbl.headers.length + 1}`];
    const nextRows = tbl.rows.map((r) => ({ cells: [...r.cells, ''] }));
    updateTable(tbl.id, { headers: nextHeaders, rows: nextRows });
  };

  const removeColumn = (tbl: LegalContentTable, colIdx: number) => {
    if (tbl.headers.length <= 1) return;
    const nextHeaders = tbl.headers.filter((_, idx) => idx !== colIdx);
    const nextRows = tbl.rows.map((r) => ({
      cells: r.cells.filter((_, idx) => idx !== colIdx),
    }));
    updateTable(tbl.id, { headers: nextHeaders, rows: nextRows });
  };

  const updateHeader = (tbl: LegalContentTable, colIdx: number, val: string) => {
    const nextHeaders = tbl.headers.map((h, idx) => (idx === colIdx ? val : h));
    updateTable(tbl.id, { headers: nextHeaders });
  };

  const addRow = (tbl: LegalContentTable) => {
    const newRow = { cells: new Array(tbl.headers.length).fill('') };
    updateTable(tbl.id, { rows: [...tbl.rows, newRow] });
  };

  const removeRow = (tbl: LegalContentTable, rowIdx: number) => {
    if (tbl.rows.length <= 1) {
      updateTable(tbl.id, {
        rows: [{ cells: new Array(tbl.headers.length).fill('') }],
      });
      return;
    }
    updateTable(tbl.id, { rows: tbl.rows.filter((_, idx) => idx !== rowIdx) });
  };

  const updateCell = (
    tbl: LegalContentTable,
    rowIdx: number,
    colIdx: number,
    val: string
  ) => {
    const nextRows = tbl.rows.map((r, rI) =>
      rI === rowIdx
        ? {
            cells: tbl.headers.map((_, cI) =>
              cI === colIdx ? val : String(r.cells?.[cI] || '')
            ),
          }
        : r
    );
    updateTable(tbl.id, { rows: nextRows });
  };

  return (
    <div className="space-y-2.5 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
          <TableIcon className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span>
            Tabel / Kolom {contextLabel} ({tables.length}) · Gunakan{' '}
            <code className="px-1 py-0.5 bg-slate-100 rounded text-[10px]">*teks*</code> untuk huruf miring
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPasteError(null);
              setShowPasteBox((v) => !v);
            }}
            className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-teal-700" />
            Tempel Tabel Word / Excel
          </button>
          <button
            type="button"
            onClick={handleAddEmptyTable}
            className="px-2.5 py-1 border border-teal-300 bg-teal-50/70 hover:bg-teal-50 text-teal-800 rounded text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Tabel
          </button>
        </div>
      </div>

      {showPasteBox && (
        <div className="border border-slate-300 rounded-lg p-3 bg-white space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-800">
              Tempel (Ctrl+V) Tabel dari Microsoft Word atau Excel di Sini:
            </span>
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              className="text-[11px] text-slate-500 hover:text-slate-900"
            >
              Tutup
            </button>
          </div>
          <textarea
            rows={4}
            value={pasteBuffer}
            onChange={(e) => setPasteBuffer(e.target.value)}
            onPaste={(e) => {
              const html = e.clipboardData?.getData('text/html') || '';
              const plain = e.clipboardData?.getData('text/plain') || '';
              if (html.includes('<table') || plain.includes('\t') || plain.includes('|')) {
                e.preventDefault();
                handleApplyPastedTable(html, plain);
              }
            }}
            placeholder="Klik di kotak ini lalu tekan Ctrl+V langsung dari tabel MS Word / Excel — kolom dan baris otomatis terbentuk."
            className="w-full px-2.5 py-2 border border-slate-300 rounded bg-slate-50/50 text-xs font-mono"
          />
          {pasteError && (
            <div className="text-[11px] text-rose-700 font-medium">{pasteError}</div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => handleApplyPastedTable('', pasteBuffer)}
              className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-semibold"
            >
              Konversi Jadi Tabel
            </button>
          </div>
        </div>
      )}

      {tables.map((tbl, tIdx) => {
        const tokenLabel = `[[TABEL_${tIdx + 1}]]`;
        return (
          <div
            key={tbl.id}
            className="border border-slate-300 rounded-lg bg-white overflow-hidden"
          >
            {/* Table Toolbar */}
            <div className="px-3 py-2 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <span className="text-[11px] font-bold text-slate-800 whitespace-nowrap">
                  Tabel {tIdx + 1}
                </span>
                <input
                  type="text"
                  value={tbl.caption || ''}
                  onChange={(e) => updateTable(tbl.id, { caption: e.target.value })}
                  placeholder="Judul / Keterangan Tabel (opsional)..."
                  className="flex-1 min-w-[160px] max-w-xs px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                />
                <select
                  value={tbl.placement || 'after_text'}
                  onChange={(e) =>
                    updateTable(tbl.id, {
                      placement: e.target.value as 'after_text' | 'before_text',
                    })
                  }
                  className="px-2 py-1 border border-slate-300 rounded bg-white text-[11px] font-medium"
                  title="Posisi tabel apabila tidak menggunakan penanda di dalam teks"
                >
                  <option value="after_text">Posisi: Di bawah teks {contextLabel}</option>
                  <option value="before_text">Posisi: Di atas teks {contextLabel}</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {onInsertTokenInText && (
                  <button
                    type="button"
                    onClick={() => onInsertTokenInText(tokenLabel)}
                    className="px-2 py-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded text-[11px] font-medium whitespace-nowrap"
                    title={`Sisipkan ${tokenLabel} ke kotak teks ${contextLabel} untuk meletakkan tabel di sela-sela ayat`}
                  >
                    Sisipkan {tokenLabel}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => addColumn(tbl)}
                  className="px-2 py-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" /> Kolom
                </button>
                <button
                  type="button"
                  onClick={() => addRow(tbl)}
                  className="px-2 py-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" /> Baris
                </button>
                <button
                  type="button"
                  onClick={() => removeTable(tbl.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                  title="Hapus Tabel"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Grid */}
            <div className="overflow-x-auto p-2.5">
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-50">
                    {tbl.headers.map((header, cIdx) => (
                      <th
                        key={cIdx}
                        className="border border-slate-300 p-1.5 align-middle min-w-[130px]"
                      >
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={header}
                            onChange={(e) => updateHeader(tbl, cIdx, e.target.value)}
                            placeholder={`Judul Kolom ${cIdx + 1}`}
                            className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-bold text-center text-[11px] text-slate-900"
                          />
                          {tbl.headers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeColumn(tbl, cIdx)}
                              className="p-0.5 text-slate-400 hover:text-rose-600 shrink-0"
                              title="Hapus Kolom"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="border border-slate-300 w-9 bg-slate-50 text-[10px] text-slate-500 font-semibold">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tbl.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/40">
                      {tbl.headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          className="border border-slate-300 p-1 align-top"
                        >
                          <textarea
                            rows={2}
                            value={row.cells?.[cIdx] || ''}
                            onChange={(e) => updateCell(tbl, rIdx, cIdx, e.target.value)}
                            placeholder="Isi sel..."
                            className="w-full px-2 py-1 border border-slate-200 rounded bg-white text-[11px] leading-snug resize-y"
                          />
                        </td>
                      ))}
                      <td className="border border-slate-300 p-1 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => removeRow(tbl, rIdx)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          title="Hapus Baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
};
