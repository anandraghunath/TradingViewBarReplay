import React from 'react';
import { useReplayStore } from '../store/useReplayStore';

const IANATimezones = [
    { label: 'Local (Browser)', value: Intl.DateTimeFormat().resolvedOptions().timeZone },
    { label: 'UTC', value: 'UTC' },
    { label: 'New York (EST/EDT)', value: 'America/New_York' },
    { label: 'Chicago (CST/CDT)', value: 'America/Chicago' },
    { label: 'Denver (MST/MDT)', value: 'America/Denver' },
    { label: 'Los Angeles (PST/PDT)', value: 'America/Los_Angeles' }
];

export const TimezoneSelector: React.FC = () => {
    const { timezone, setTimezone } = useReplayStore();

    return (
        <div className="flex items-center gap-2">
            <span className="text-[#787b86] text-xs">Timezone:</span>
            <select
                className="bg-[#131722] border border-[#2a2e39] text-[#d1d4dc] text-xs py-1 px-2 rounded outline-none w-36 focus:border-[#2962ff]"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
            >
                {IANATimezones.map(tz => (
                    <option key={tz.label + tz.value} value={tz.value}>{tz.label}</option>
                ))}
            </select>
        </div>
    );
};
