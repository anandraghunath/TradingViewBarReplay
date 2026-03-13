import React, { useEffect, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { useReplayStore } from '../store/useReplayStore';

export const SettingsMenu: React.FC = () => {
    const lookbackDays = useReplayStore((state) => state.lookbackDays);
    const setLookbackDays = useReplayStore((state) => state.setLookbackDays);
    const [open, setOpen] = useState(false);
    const [draftDays, setDraftDays] = useState(String(lookbackDays));
    const popoverRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setDraftDays(String(lookbackDays));
    }, [lookbackDays]);

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (!popoverRef.current) return;
            if (popoverRef.current.contains(e.target as Node)) return;
            setOpen(false);
        };
        window.addEventListener('mousedown', onDown);
        return () => window.removeEventListener('mousedown', onDown);
    }, [open]);

    const applyDays = () => {
        const parsed = Number(draftDays);
        if (!Number.isFinite(parsed)) return;
        setLookbackDays(parsed);
    };

    return (
        <div className="relative" ref={popoverRef}>
            <button
                onClick={() => setOpen((v) => !v)}
                className={`p-1.5 rounded transition ${open ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                title="Settings"
            >
                <Settings size={16} />
            </button>
            {open && (
                <div className="absolute right-0 mt-2 z-50 w-64 rounded border border-[#2a2e39] bg-[#1e222d] shadow-xl p-3 flex flex-col gap-2">
                    <div className="text-sm font-semibold text-white">Settings</div>
                    <label className="text-xs text-[#787b86]">Lookback Window (days)</label>
                    <div className="flex items-center gap-2">
                        <input
                            type="number"
                            min={1}
                            max={3650}
                            step={1}
                            value={draftDays}
                            onChange={(e) => setDraftDays(e.target.value)}
                            className="w-full bg-[#131722] border border-[#2a2e39] rounded px-2 py-1 text-xs text-[#d1d4dc] outline-none focus:border-[#2962ff]"
                        />
                        <button
                            onClick={applyDays}
                            className="px-2 py-1 text-xs rounded bg-[#2962ff] text-white hover:bg-[#1e4eb8]"
                        >
                            Apply
                        </button>
                    </div>
                    <p className="text-[11px] text-[#787b86]">
                        Date jump anchors to 9:30 AM ET and places that point at 50% of the window.
                    </p>
                </div>
            )}
        </div>
    );
};

