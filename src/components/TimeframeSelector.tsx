import React, { useState } from 'react';
import { useReplayStore } from '../store/useReplayStore';
import type { TimeframeStr } from '../types';

function isValidTimeframe(tf: string): tf is TimeframeStr {
    const s = tf.trim().toLowerCase();
    return /^[0-9]+[mhd]$/.test(s);
}

export const TimeframeSelector: React.FC = () => {
    const { timeframe, setTimeframe } = useReplayStore();
    const [customVal, setCustomVal] = useState('');

    const presets: TimeframeStr[] = ['1m', '5m', '15m', '1h', '4h', '1d'];

    const handleCustomSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const cleaned = customVal.trim().toLowerCase();

        if (!isValidTimeframe(cleaned)) {
            alert("Invalid timeframe. Use formats like 5m, 1h, or 2d.");
            return;
        }

        setTimeframe(cleaned);
    };

    return (
        <div className="flex items-center gap-1">
            {presets.map((tf) => (
                <button
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-2 py-1 text-sm font-medium rounded transition ${timeframe === tf
                            ? 'bg-[#2a2e39] text-[#2962ff]'
                            : 'text-[#d1d4dc] hover:bg-[#2a2e39]'
                        }`}
                >
                    {tf}
                </button>
            ))}

            <form onSubmit={handleCustomSubmit} className="flex items-center ml-2 relative group">
                <input
                    type="text"
                    value={customVal}
                    onChange={(e) => setCustomVal(e.target.value)}
                    placeholder="e.g. 45m, 2D"
                    className="bg-[#131722] border border-[#2a2e39] rounded px-2 py-1 text-xs text-[#d1d4dc] w-24 outline-none focus:border-[#2962ff]"
                />
            </form>

            {/* Display active custom timeframe if not in presets */}
            {!presets.includes(timeframe) && (
                <span className="ml-2 px-2 py-1 text-sm font-medium rounded bg-[#2a2e39] text-[#2962ff] border border-[#2962ff]">
                    {timeframe}
                </span>
            )}
        </div>
    );
};
