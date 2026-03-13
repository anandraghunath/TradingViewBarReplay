import { useEffect, useRef, useState } from 'react';
import { ChartWrapper } from './components/ChartWrapper';
import { ReplayBar } from './components/ReplayBar';
import { TimeframeSelector } from './components/TimeframeSelector';
import { Sidebar } from './components/Sidebar';
import { DataSelector } from './components/DataSelector';
import { TimezoneSelector } from './components/TimezoneSelector';
import { DateJumpSelector } from './components/DateJumpSelector';
import { DrawingToolPanel } from './components/DrawingToolPanel';
import { SettingsMenu } from './components/SettingsMenu';
import { useReplayStore } from './store/useReplayStore';
import { removeLineToolById } from './utils/lineToolsRegistry';

function App() {
    const fetchAvailableFiles = useReplayStore((state) => state.fetchAvailableFiles);
    const activeInstrument = useReplayStore((state) => state.activeInstrument);
    const setActiveInstrument = useReplayStore((state) => state.setActiveInstrument);
    const isToolPanelOpen = useReplayStore((state) => state.isToolPanelOpen);
    const setSelectedLineTool = useReplayStore((state) => state.setSelectedLineTool);
    const selectedLineTool = useReplayStore((state) => state.selectedLineTool);
    const [leftPanelPercent, setLeftPanelPercent] = useState(50);
    const chartAreaRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        fetchAvailableFiles();
    }, [fetchAvailableFiles]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const isEditable = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
            if (isEditable) return;

            if (e.key === 'Delete') {
                e.preventDefault();
                const selectedId = selectedLineTool?.data?.id;
                const instrumentId = selectedLineTool?.instrumentId;
                if (selectedId && instrumentId) {
                    removeLineToolById(instrumentId, selectedId);
                }
                setSelectedLineTool(null);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedLineTool, setSelectedLineTool]);

    const handleResizeStart = (e: React.MouseEvent<HTMLDivElement>) => {
        const container = chartAreaRef.current;
        if (!container) return;

        e.preventDefault();

        const onMove = (moveEvent: MouseEvent) => {
            const rect = container.getBoundingClientRect();
            if (!rect.width) return;

            const rawPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
            const clamped = Math.max(25, Math.min(75, rawPercent));
            setLeftPanelPercent(clamped);
        };

        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    };

    return (
        <div className="flex flex-col h-screen w-screen bg-[#131722] text-[#d1d4dc] overflow-hidden">
            <header className="h-12 border-b border-[#2a2e39] flex items-center px-4 justify-between bg-[#1e222d] z-10">
                <div className="flex items-center gap-4">
                    <TimezoneSelector />
                    <div className="w-px h-6 bg-[#2a2e39] mx-2"></div>
                    <TimeframeSelector />
                    <div className="w-px h-6 bg-[#2a2e39] mx-2"></div>
                    <DateJumpSelector />
                    <div className="w-px h-6 bg-[#2a2e39] mx-1"></div>
                    <SettingsMenu />
                </div>
                <ReplayBar />
            </header>

            <div className="flex flex-1 overflow-hidden relative">
                <DrawingToolPanel />
                <main ref={chartAreaRef} className="flex-1 relative bg-[#131722] p-2 flex items-stretch gap-0">
                    <section
                        className={`flex flex-col min-h-0 rounded border ${activeInstrument === 'left' ? 'border-[#2962ff]' : 'border-[#2a2e39]'} bg-[#131722]`}
                        style={{ width: `calc(${leftPanelPercent}% - 3px)` }}
                        onMouseDown={() => setActiveInstrument('left')}
                    >
                        <div className="h-11 border-b border-[#2a2e39] flex items-center justify-between px-3 shrink-0">
                            <div className="text-sm text-white">Left Instrument</div>
                            <DataSelector instrumentId="left" label="Data" />
                        </div>
                        <div className="flex-1 min-h-0">
                            <ChartWrapper instrumentId="left" onActivate={() => setActiveInstrument('left')} />
                        </div>
                    </section>

                    <div
                        className="w-1.5 mx-1 bg-[#2a2e39] hover:bg-[#2962ff] rounded cursor-col-resize transition"
                        onMouseDown={handleResizeStart}
                        title="Drag to resize chart panels"
                    />

                    <section
                        className={`flex flex-col min-h-0 rounded border ${activeInstrument === 'right' ? 'border-[#2962ff]' : 'border-[#2a2e39]'} bg-[#131722]`}
                        style={{ width: `calc(${100 - leftPanelPercent}% - 3px)` }}
                        onMouseDown={() => setActiveInstrument('right')}
                    >
                        <div className="h-11 border-b border-[#2a2e39] flex items-center justify-between px-3 shrink-0">
                            <div className="text-sm text-white">Right Instrument</div>
                            <DataSelector instrumentId="right" label="Data" />
                        </div>
                        <div className="flex-1 min-h-0">
                            <ChartWrapper instrumentId="right" onActivate={() => setActiveInstrument('right')} />
                        </div>
                    </section>
                </main>

                {isToolPanelOpen && <Sidebar />}
            </div>
        </div>
    );
}

export default App;
