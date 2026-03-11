import React from 'react';
import { useReplayStore } from '../store/useReplayStore';
import type { TimeframeStr } from '../types';

export const Sidebar: React.FC = () => {
    const { drawings, activeDrawingId, updateDrawing, removeDrawing } = useReplayStore();

    const activeDrawing = drawings.find(d => d.id === activeDrawingId);
    const timeframes: TimeframeStr[] = ['1m', '5m', '15m', '1H'];

    if (!activeDrawing) {
        return (
            <div className="w-64 border-l border-[#2a2e39] bg-[#1e222d] p-4 text-[#787b86] shrink-0 text-sm">
                <p>No drawing selected.</p>
                <p className="mt-2 text-xs">Select a drawing on the chart or use the Replay Bar to draw a new one.</p>
            </div>
        );
    }

    const toggleVisibility = (tf: TimeframeStr) => {
        let currentVFrames = activeDrawing.visibleTimeframes;

        // If empty, it means "visible on all timeframes".
        // When activating a specific filter, we might want to start by including the current timeframe
        if (currentVFrames.length === 0) {
            currentVFrames = [tf];
        } else {
            if (currentVFrames.includes(tf)) {
                currentVFrames = currentVFrames.filter(t => t !== tf);
            } else {
                currentVFrames = [...currentVFrames, tf];
            }
        }

        updateDrawing(activeDrawing.id, { visibleTimeframes: currentVFrames });
    };

    return (
        <div className="w-64 border-l border-[#2a2e39] bg-[#1e222d] p-4 shrink-0 flex flex-col gap-4 text-sm text-[#d1d4dc]">
            <h2 className="font-semibold text-white">Drawing Settings</h2>

            <div className="flex flex-col gap-1">
                <label className="text-[#787b86] text-xs">Type</label>
                <span className="capitalize">{activeDrawing.type}</span>
            </div>

            <div className="flex flex-col gap-1">
                <label className="text-[#787b86] text-xs">Text Label</label>
                <input
                    type="text"
                    value={activeDrawing.text}
                    onChange={(e) => updateDrawing(activeDrawing.id, { text: e.target.value })}
                    className="bg-[#131722] border border-[#2a2e39] rounded px-2 py-1 text-[#d1d4dc] outline-none focus:border-[#2962ff]"
                    placeholder="Enter label..."
                />
            </div>

            <div className="flex flex-col gap-1">
                <label className="text-[#787b86] text-xs">Color</label>
                <input
                    type="color"
                    value={activeDrawing.color}
                    onChange={(e) => updateDrawing(activeDrawing.id, { color: e.target.value })}
                    className="bg-transparent border-none cursor-pointer p-0 h-8 w-full"
                />
            </div>

            <div className="flex flex-col gap-2">
                <label className="text-[#787b86] text-xs">Visible Timeframes</label>
                <div className="flex flex-col gap-1">
                    {timeframes.map(tf => {
                        const isVisible = activeDrawing.visibleTimeframes.length === 0 || activeDrawing.visibleTimeframes.includes(tf);
                        return (
                            <label key={tf} className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isVisible}
                                    onChange={() => toggleVisibility(tf)}
                                    className="accent-[#2962ff]"
                                />
                                <span className={isVisible ? "text-white" : "text-[#787b86]"}>{tf}</span>
                            </label>
                        );
                    })}
                </div>
                <p className="text-xs text-[#787b86] mt-1">If all are unchecked, it will default to showing on all timeframes.</p>
            </div>

            <div className="mt-auto border-t border-[#2a2e39] pt-4">
                <button
                    onClick={() => removeDrawing(activeDrawing.id)}
                    className="w-full bg-[#ef5350] hover:bg-[#d32f2f] text-white py-1.5 rounded transition font-medium"
                >
                    Delete Drawing
                </button>
            </div>
        </div>
    );
};
