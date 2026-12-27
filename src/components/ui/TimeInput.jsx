import React from 'react';

export function TimeInput({ value, onChange, className }) {
    const [isFocused, setIsFocused] = React.useState(false);
    const mins = Math.floor(value || 0);
    const secs = Math.round(((value || 0) - mins) * 60);

    const handleMinChange = (e) => {
        const newMins = parseFloat(e.target.value) || 0;
        onChange(newMins + (secs / 60));
    };

    const handleSecChange = (e) => {
        let newSecs = parseFloat(e.target.value) || 0;
        if (newSecs >= 60) newSecs = 59;
        onChange(mins + (newSecs / 60));
    };

    return (
        <div className={`flex items-center gap-1 ${className}`}>
            <input
                type="number"
                value={mins || ''}
                onChange={handleMinChange}
                className="flex-[3] min-w-0 bg-slate-950 border border-slate-700 rounded p-2 text-center text-white font-mono focus:border-blue-500 outline-none"
                placeholder="mm"
            />
            <span className="text-slate-500">:</span>
            <input
                type="number"
                value={isFocused ? (secs === 0 ? '' : secs) : (secs < 10 ? `0${secs}` : secs)}
                onChange={handleSecChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                className="flex-[2] min-w-0 bg-slate-950 border border-slate-700 rounded p-2 text-center text-white font-mono focus:border-blue-500 outline-none"
                placeholder="ss"
            />
        </div>
    );
}
