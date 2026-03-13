import React, { useEffect } from 'react';
import { useReplayStore } from '../store/useReplayStore';
import { Play, Pause, SkipForward, FastForward, Scissors, Link2, RotateCcw } from 'lucide-react';

export const ReplayBar: React.FC = () => {
    const activeInstrument = useReplayStore((state) => state.activeInstrument);
    const instrument = useReplayStore((state) => state.instruments[state.activeInstrument]);
    const isTimeSyncEnabled = useReplayStore((state) => state.isTimeSyncEnabled);

    const togglePlaying = useReplayStore((state) => state.togglePlaying);
    const setSpeed = useReplayStore((state) => state.setSpeed);
    const stepForward = useReplayStore((state) => state.stepForward);
    const stepBarForward = useReplayStore((state) => state.stepBarForward);
    const resetCut = useReplayStore((state) => state.resetCut);
    const toggleCutMode = useReplayStore((state) => state.toggleCutMode);
    const setTimeSyncEnabled = useReplayStore((state) => state.setTimeSyncEnabled);

    useEffect(() => {
        let intervalId: number;

        if (instrument.isPlaying) {
            const delayMs = 1000 / instrument.speedMultiplier;
            intervalId = window.setInterval(() => {
                stepForward(activeInstrument);
            }, delayMs);
        }

        return () => {
            if (intervalId) clearInterval(intervalId);
        };
    }, [instrument.isPlaying, instrument.speedMultiplier, stepForward, activeInstrument]);

    return (
        <div className="flex items-center gap-4 text-sm">
            <div className="text-xs text-[#787b86]">
                Controls: <span className="text-[#d1d4dc] capitalize">{activeInstrument}</span>
            </div>

            <div className="w-px h-6 bg-[#2a2e39]"></div>

            <div className="flex items-center gap-2">
                <button
                    onClick={() => setTimeSyncEnabled(!isTimeSyncEnabled)}
                    className={`px-2 py-1 rounded transition flex items-center gap-1 ${isTimeSyncEnabled ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Sync cut and step by timestamp across left/right charts"
                >
                    <Link2 size={14} />
                    Sync Time
                </button>
                <button
                    onClick={() => toggleCutMode(activeInstrument)}
                    className={`p-1.5 rounded transition ${instrument.isCutModeActive ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Jump To (Cut)"
                >
                    <Scissors size={16} />
                </button>

                <button
                    onClick={() => togglePlaying(activeInstrument)}
                    className="p-1.5 rounded text-[#d1d4dc] hover:bg-[#2a2e39] transition"
                >
                    {instrument.isPlaying ? <Pause size={18} /> : <Play size={18} />}
                </button>
                <button
                    onClick={() => resetCut(activeInstrument)}
                    className="p-1.5 rounded text-[#d1d4dc] hover:bg-[#2a2e39] transition"
                    title="Reset cut and show latest candles"
                >
                    <RotateCcw size={18} />
                </button>
                <button
                    onClick={() => stepForward(activeInstrument)}
                    disabled={instrument.isPlaying}
                    className={`p-1.5 rounded transition ${instrument.isPlaying ? 'text-[#363c4e] cursor-not-allowed' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title="Step 1 Update"
                >
                    <SkipForward size={18} />
                </button>
                <button
                    onClick={() => stepBarForward(activeInstrument)}
                    disabled={instrument.isPlaying}
                    className={`p-1.5 rounded transition ${instrument.isPlaying ? 'text-[#363c4e] cursor-not-allowed' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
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
                        value={instrument.speedMultiplier}
                        onChange={(e) => setSpeed(activeInstrument, Number(e.target.value))}
                        className="w-24 accent-[#2962ff]"
                    />
                    <span className="w-8 text-right text-[#d1d4dc]">{instrument.speedMultiplier}x</span>
                </div>
            </div>
        </div>
    );
};
