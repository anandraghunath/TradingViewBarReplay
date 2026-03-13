import React, { useEffect, useMemo } from 'react';
import { useReplayStore } from '../store/useReplayStore';
import { applySelectedToolOptions, getAllLineTools, removeLineToolById } from '../utils/lineToolsRegistry';
import type { TimeframeStr } from '../types';

const TIMEFRAMES: TimeframeStr[] = ['1m', '5m', '15m', '1h', '4h', '1d'];

function applyTextAndColor(toolData: any, text: string, color: string): any {
    const next = { ...toolData, options: { ...(toolData.options ?? {}) } };
    const opts = next.options;

    if (opts.text && typeof opts.text === 'object') {
        opts.text = { ...opts.text, value: text };
        if (opts.text.font && typeof opts.text.font === 'object') {
            opts.text.font = { ...opts.text.font, color };
        }
        // Keep label text compact/wrapped so it remains bounded inside shaped tools like rectangles.
        opts.text = {
            ...opts.text,
            wordWrapWidth: Math.min(180, Math.max(80, Number(opts.text.wordWrapWidth ?? 140))),
            box: {
                ...(opts.text.box ?? {}),
                maxHeight: Math.min(120, Math.max(40, Number(opts.text.box?.maxHeight ?? 80)))
            }
        };
    }

    if (opts.line && typeof opts.line === 'object' && 'color' in opts.line) {
        opts.line = { ...opts.line, color };
    }
    if (opts.rectangle?.border && typeof opts.rectangle.border === 'object') {
        opts.rectangle = { ...opts.rectangle, border: { ...opts.rectangle.border, color } };
    }
    if (opts.levels && Array.isArray(opts.levels)) {
        opts.levels = opts.levels.map((lvl: any) => ({ ...lvl, color }));
    }
    if (opts.entryPtRectangle?.border && opts.entryStopLossRectangle?.border) {
        opts.entryPtRectangle = { ...opts.entryPtRectangle, border: { ...opts.entryPtRectangle.border, color: '#2ecc71' } };
        opts.entryStopLossRectangle = { ...opts.entryStopLossRectangle, border: { ...opts.entryStopLossRectangle.border, color: '#ef5350' } };
    }
    if (opts.entryPtText && typeof opts.entryPtText === 'object') {
        opts.entryPtText = { ...opts.entryPtText, value: text || opts.entryPtText.value };
    }
    if (opts.entryStopLossText && typeof opts.entryStopLossText === 'object') {
        opts.entryStopLossText = { ...opts.entryStopLossText, value: text || opts.entryStopLossText.value };
    }

    return next;
}

export const Sidebar: React.FC = () => {
    const selected = useReplayStore((state) => state.selectedLineTool);
    const activeInstrument = useReplayStore((state) => state.activeInstrument);
    const setSelectedLineTool = useReplayStore((state) => state.setSelectedLineTool);
    const setToolPanelOpen = useReplayStore((state) => state.setToolPanelOpen);
    const prefs = useReplayStore((state) => state.lineToolPrefs);
    const updatePref = useReplayStore((state) => state.updateLineToolPref);
    const timeframe = useReplayStore((state) => state.timeframe);

    const allTools = useMemo(() => getAllLineTools(activeInstrument), [activeInstrument, selected]);
    const selectedData = selected?.data && typeof selected.data === 'object' ? selected.data : null;
    const selectedId = selectedData && typeof selectedData.id === 'string' ? selectedData.id : null;
    const currentPref = selected && selectedId
        ? (prefs[selected.instrumentId][selectedId] ?? { text: '', color: '#2962ff', visibleTimeframes: [timeframe] as TimeframeStr[] })
        : null;

    useEffect(() => {
        if (!selected || !selectedId) return;
        const existing = prefs[selected.instrumentId][selectedId];
        if (existing) return;
        updatePref(selected.instrumentId, selectedId, { visibleTimeframes: [timeframe] });
    }, [selected, selectedId, prefs, timeframe, updatePref]);

    const onPickTool = (tool: any) => {
        setSelectedLineTool({ instrumentId: activeInstrument, data: tool });
    };

    const closePanel = () => setToolPanelOpen(false);

    const onApply = () => {
        if (!selected || !currentPref || !selectedId) return;
        const updated = applyTextAndColor(selected.data, currentPref.text, currentPref.color);
        applySelectedToolOptions(selected.instrumentId, updated);
        setSelectedLineTool({ ...selected, data: updated });
    };

    const toggleTf = (tf: TimeframeStr) => {
        if (!selected || !currentPref || !selectedId) return;
        const exists = currentPref.visibleTimeframes.includes(tf);
        const visibleTimeframes = exists
            ? currentPref.visibleTimeframes.filter((item) => item !== tf)
            : [...currentPref.visibleTimeframes, tf];
        updatePref(selected.instrumentId, selectedId, { visibleTimeframes });
    };

    const onDeleteSelected = () => {
        if (!selected || !selectedId) return;
        removeLineToolById(selected.instrumentId, selectedId);
        setSelectedLineTool(null);
    };

    const panelClassName = 'fixed right-4 top-16 z-40 w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5rem)] overflow-auto rounded border border-[#2a2e39] bg-[#1e222d] p-4 text-[#d1d4dc] shadow-2xl';

    if (!selected || !selectedId) {
        return (
            <div className={`${panelClassName} text-sm flex flex-col gap-3`}>
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-white">Drawing Tools</h2>
                    <button className="text-xs text-[#9aa0b2] hover:text-white" onClick={closePanel}>Close</button>
                </div>
                <p className="text-xs text-[#787b86]">Select a drawing to edit:</p>
                <div className="max-h-80 overflow-auto flex flex-col gap-1">
                    {allTools.length === 0 && <span className="text-xs text-[#787b86]">No drawings on this chart.</span>}
                    {allTools.map((tool: any) => (
                        <button
                            key={tool.id}
                            onClick={() => onPickTool(tool)}
                            className="text-left px-2 py-1 rounded bg-[#131722] hover:bg-[#2a2e39] text-[#d1d4dc] text-xs"
                        >
                            {tool.toolType} - {tool.id}
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className={`${panelClassName} flex flex-col gap-3 text-sm`}>
            <div className="flex items-center justify-between">
                <h2 className="font-semibold text-white">Edit Drawing</h2>
                <button className="text-xs text-[#9aa0b2] hover:text-white" onClick={closePanel}>Close</button>
            </div>
            <p className="text-xs text-[#787b86]">Type: {selected.data?.toolType}</p>
            <p className="text-xs text-[#787b86]">Current chart timeframe: {timeframe}</p>

            <div className="flex flex-col gap-1">
                <label className="text-[#787b86] text-xs">Text</label>
                <input
                    type="text"
                    value={currentPref?.text ?? ''}
                    onChange={(e) => updatePref(selected.instrumentId, selectedId, { text: e.target.value })}
                    className="bg-[#131722] border border-[#2a2e39] rounded px-2 py-1 text-[#d1d4dc] outline-none focus:border-[#2962ff]"
                    placeholder="Optional label text"
                />
            </div>

            <div className="flex flex-col gap-1">
                <label className="text-[#787b86] text-xs">Color</label>
                <input
                    type="color"
                    value={currentPref?.color ?? '#2962ff'}
                    onChange={(e) => updatePref(selected.instrumentId, selectedId, { color: e.target.value })}
                    className="bg-transparent border-none cursor-pointer p-0 h-8 w-full"
                />
            </div>

            <div className="flex flex-col gap-1">
                <label className="text-[#787b86] text-xs">Visible Timeframes</label>
                {TIMEFRAMES.map((tf) => {
                    const checked = (currentPref?.visibleTimeframes ?? []).includes(tf);
                    return (
                        <label key={tf} className="flex items-center gap-2 cursor-pointer text-xs">
                            <input type="checkbox" checked={checked} onChange={() => toggleTf(tf)} className="accent-[#2962ff]" />
                            <span>{tf}</span>
                        </label>
                    );
                })}
                <p className="text-[11px] text-[#787b86]">A drawing appears only on checked timeframes.</p>
            </div>

            <button onClick={onApply} className="bg-[#2962ff] hover:bg-[#1e4eb8] text-white py-1.5 rounded transition">
                Apply
            </button>
            <button onClick={onDeleteSelected} className="bg-[#ef5350] hover:bg-[#d32f2f] text-white py-1.5 rounded transition">
                Delete Selected
            </button>
        </div>
    );
};
