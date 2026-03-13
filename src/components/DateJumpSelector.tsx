import React, { useState } from 'react';
import { useReplayStore } from '../store/useReplayStore';

function toIsoDay(time: number): string {
    return new Date(time * 1000).toISOString().slice(0, 10);
}

export const DateJumpSelector: React.FC = () => {
    const jumpToDay = useReplayStore((state) => state.jumpToDay);
    const leftData = useReplayStore((state) => state.instruments.left.historical1mData);
    const rightData = useReplayStore((state) => state.instruments.right.historical1mData);
    const [selectedDate, setSelectedDate] = useState('');

    const leftFirst = leftData[0]?.time;
    const leftLast = leftData[leftData.length - 1]?.time;
    const rightFirst = rightData[0]?.time;
    const rightLast = rightData[rightData.length - 1]?.time;

    const hasBounds = leftFirst !== undefined && leftLast !== undefined && rightFirst !== undefined && rightLast !== undefined;
    const minTs = hasBounds ? Math.max(leftFirst, rightFirst) : undefined;
    const maxTs = hasBounds ? Math.min(leftLast, rightLast) : undefined;
    const hasOverlap = minTs !== undefined && maxTs !== undefined && minTs <= maxTs;
    const minDate = hasOverlap ? toIsoDay(minTs) : undefined;
    const maxDate = hasOverlap ? toIsoDay(maxTs) : undefined;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedDate || !hasOverlap) return;
        jumpToDay(selectedDate);
    };

    return (
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <span className="text-[#787b86] text-xs">Jump:</span>
            <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                min={minDate}
                max={maxDate}
                disabled={!hasOverlap}
                className="bg-[#131722] border border-[#2a2e39] text-[#d1d4dc] text-xs py-1 px-2 rounded outline-none focus:border-[#2962ff]"
            />
            <button
                type="submit"
                disabled={!selectedDate || !hasOverlap}
                className={`px-2 py-1 text-xs rounded transition ${selectedDate && hasOverlap ? 'bg-[#2962ff] text-white hover:bg-[#1e4eb8]' : 'bg-[#2a2e39] text-[#787b86] cursor-not-allowed'}`}
            >
                Go
            </button>
        </form>
    );
};
