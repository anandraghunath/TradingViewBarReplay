import React, { useEffect } from 'react';
import { useReplayStore } from '../store/useReplayStore';
import { Play, Pause, SkipForward, FastForward, Scissors, Square, Minus } from 'lucide-react';

export const ReplayBar: React.FC = () => {
    const {
        isPlaying,
        togglePlaying,
        speedMultiplier,
        setSpeed,
        stepForward,
        stepBarForward,
        isCutModeActive,
        toggleCutMode,
        currentTool,
        setTool
    } = useReplayStore();

    useEffect(() => {
        let intervalId: number;

        if (isPlaying) {
            // e.g. speed = 1 -> 1 step per second
            // e.g. speed = 10 -> 10 steps per second
            const delayMs = 1000 / speedMultiplier;
            intervalId = window.setInterval(() => {
                stepForward();
            }, delayMs);
        }

        return () => {
            if (intervalId) clearInterval(intervalId);
        };
    }, [isPlaying, speedMultiplier, stepForward]);

    return (
        <div className="flex items-center gap-4 text-sm">
            {/* Tool Selector */}
            <div className="flex items-center gap-1 bg-[#131722] p-1 rounded">
                <button
                    onClick={toggleCutMode}
                    className={`p-1.5 rounded transition ${isCutModeActive ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Jump To (Cut)"
                >
                    <Scissors size={16} />
                </button>
                <button
                    onClick={() => setTool('cursor')}
                    className={`px-2 py-1 rounded transition ${currentTool === 'cursor' && (!isCutModeActive) ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                >
                    Cursor
                </button>
                <button
                    onClick={() => setTool('line')}
                    className={`p-1.5 rounded transition ${currentTool === 'line' ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Line"
                >
                    <Minus size={16} />
                </button>
                <button
                    onClick={() => setTool('rectangle')}
                    className={`p-1.5 rounded transition ${currentTool === 'rectangle' ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Rectangle"
                >
                    <Square size={16} />
                </button>
            </div>

            <div className="w-px h-6 bg-[#2a2e39]"></div>

            {/* Playback Controls */}
            <div className="flex items-center gap-2">
                <button
                    onClick={togglePlaying}
                    className="p-1.5 rounded text-[#d1d4dc] hover:bg-[#2a2e39] transition"
                >
                    {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                </button>
                <button
                    onClick={stepForward}
                    disabled={isPlaying}
                    className={`p-1.5 rounded transition ${isPlaying ? 'text-[#363c4e] cursor-not-allowed' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Step 1 Update"
                >
                    <SkipForward size={18} />
                </button>
                <button
                    onClick={stepBarForward}
                    disabled={isPlaying}
                    className={`p-1.5 rounded transition ${isPlaying ? 'text-[#363c4e] cursor-not-allowed' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Step Next Bar"
                >
                    <FastForward size={18} />
                </button>

                <div className="flex items-center gap-2 ml-4">
                    <span className="text-[#787b86]">Speed:</span>
                    <input
                        type="range"
                        min="1"
                        max="50"
                        value={speedMultiplier}
                        onChange={(e) => setSpeed(Number(e.target.value))}
                        className="w-24 accent-[#2962ff]"
                    />
                    <span className="w-8 text-right text-[#d1d4dc]">{speedMultiplier}x</span>
                </div>
            </div>
        </div>
    );
};
