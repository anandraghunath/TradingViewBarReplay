import React from 'react';
import { useReplayStore } from '../store/useReplayStore';
import { MousePointer2, Minus, Square, TrendingUp, Waves } from 'lucide-react';

export const DrawingToolPanel: React.FC = () => {
    const activeInstrument = useReplayStore((state) => state.activeInstrument);
    const tool = useReplayStore((state) => state.instruments[state.activeInstrument].currentTool);
    const setTool = useReplayStore((state) => state.setTool);

    const tools = [
        { id: 'cursor', icon: <MousePointer2 size={16} />, label: 'Cursor' },
        { id: 'line', icon: <Minus size={16} />, label: 'Line' },
        { id: 'rectangle', icon: <Square size={16} />, label: 'Rectangle' },
        { id: 'longProjection', icon: <TrendingUp size={16} />, label: 'Long/Short' },
        { id: 'fib50', icon: <Waves size={16} />, label: 'Fib 50' }
    ] as const;

    return (
        <aside className="w-14 border-r border-[#2a2e39] bg-[#1e222d] p-2 flex flex-col gap-2 shrink-0">
            {tools.map((item) => (
                <button
                    key={item.id}
                    onClick={() => setTool(activeInstrument, item.id)}
                    className={`h-10 rounded flex items-center justify-center transition ${tool === item.id ? 'bg-[#2962ff] text-white' : 'text-[#d1d4dc] hover:bg-[#2a2e39]'}`}
                    title={item.label}
                >
                    {item.icon}
                </button>
            ))}
        </aside>
    );
};
