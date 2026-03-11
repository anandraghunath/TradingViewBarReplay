import { ChartWrapper } from './components/ChartWrapper';
import { ReplayBar } from './components/ReplayBar';
import { TimeframeSelector } from './components/TimeframeSelector';
import { Sidebar } from './components/Sidebar';
import { DataSelector } from './components/DataSelector';
import { TimezoneSelector } from './components/TimezoneSelector';


function App() {
    return (
        <div className="flex flex-col h-screen w-screen bg-[#131722] text-[#d1d4dc] overflow-hidden">
            {/* Top Bar */}
            <header className="h-12 border-b border-[#2a2e39] flex items-center px-4 justify-between bg-[#1e222d] z-10">
                <div className="flex items-center gap-4">
                    <h1 className="text-sm font-semibold text-white">TradingView Bar Replay</h1>
                    <DataSelector />
                    <div className="w-px h-6 bg-[#2a2e39] mx-2"></div>
                    <TimezoneSelector />
                    <div className="w-px h-6 bg-[#2a2e39] mx-2"></div>
                    <TimeframeSelector />
                </div>
                <ReplayBar />
            </header>

            {/* Main Content Area */}
            <div className="flex flex-1 overflow-hidden relative">
                <main className="flex-1 relative bg-[#131722]">
                    <ChartWrapper />
                </main>

                {/* Right Sidebar for Tool Settings */}
                <Sidebar />
            </div>

            {/* Bottom Status Bar */}
            <footer className="h-8 border-t border-[#2a2e39] flex items-center px-4 text-xs text-[#787b86] shrink-0 bg-[#131722] z-10 justify-between">
                <span>Data source: Local files</span>
                <span>Replay feature built with lightweight-charts</span>
            </footer>
        </div>
    );
}

export default App;
