import React from 'react';
import { Icons } from '../Icons';

/**
 * Modern In-App Dialog / Modal to replace all browser native confirm() and alert() dialogs
 * 
 * Props:
 * - isOpen: boolean
 * - title: string
 * - description: string | ReactNode
 * - type: 'danger' | 'warning' | 'info' | 'success'
 * - details: Array<{ label: string, value: string }>
 * - confirmText: string
 * - cancelText?: string (omit or pass null for single-button alert mode)
 * - onConfirm: () => void
 * - onCancel: () => void
 * - isWorking?: boolean
 */
export function AppModal({
    isOpen,
    title = 'Confirm Action',
    description = '',
    type = 'info',
    details = null,
    inputConfig = null, // { placeholder: string, defaultValue: string }
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    onConfirm,
    onCancel,
    isWorking = false
}) {
    const [inputValue, setInputValue] = React.useState(inputConfig?.defaultValue || '');

    React.useEffect(() => {
        if (isOpen && inputConfig) {
            setInputValue(inputConfig.defaultValue || '');
        }
    }, [isOpen, inputConfig]);

    if (!isOpen) return null;

    const isAlert = !cancelText;

    const typeConfig = {
        danger: {
            headerBg: 'from-red-950/80 via-rose-950/40 to-slate-900',
            borderColor: 'border-red-500/30',
            iconBg: 'bg-red-500/10 text-red-400 border-red-500/20',
            confirmBtn: 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/30 font-black',
            icon: <Icons.ShieldAlert size={28} />
        },
        warning: {
            headerBg: 'from-amber-950/80 via-yellow-950/40 to-slate-900',
            borderColor: 'border-amber-500/30',
            iconBg: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
            confirmBtn: 'bg-amber-500 hover:bg-amber-400 text-black shadow-amber-500/20 font-black',
            icon: <Icons.Key size={28} />
        },
        success: {
            headerBg: 'from-emerald-950/80 via-teal-950/40 to-slate-900',
            borderColor: 'border-emerald-500/30',
            iconBg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
            confirmBtn: 'bg-emerald-500 hover:bg-emerald-400 text-black shadow-emerald-500/20 font-black',
            icon: <Icons.ShieldCheck size={28} />
        },
        info: {
            headerBg: 'from-blue-950/80 via-indigo-950/40 to-slate-900',
            borderColor: 'border-blue-500/30',
            iconBg: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
            confirmBtn: 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30 font-bold',
            icon: <Icons.Activity size={28} />
        }
    };

    const config = typeConfig[type] || typeConfig.info;

    return (
        <div 
            className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
            onClick={(e) => {
                if (e.target === e.currentTarget && onCancel && !isWorking) {
                    onCancel();
                }
            }}
        >
            <div 
                className={`w-full max-w-md bg-slate-900 border ${config.borderColor} rounded-3xl overflow-hidden shadow-2xl flex flex-col animate-slide-up relative`}
                role="dialog"
                aria-modal="true"
            >
                {/* Header with gradient and icon */}
                <div className={`p-6 bg-gradient-to-b ${config.headerBg} border-b border-white/5 flex items-start gap-4`}>
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shrink-0 ${config.iconBg} shadow-sm`}>
                        {config.icon}
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                        <h3 className="text-lg font-black text-white uppercase tracking-tight leading-tight">
                            {title}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1 font-mono uppercase tracking-wider">
                            StrengthOpti Verification
                        </p>
                    </div>
                </div>

                {/* Body Description */}
                <div className="p-6 space-y-4">
                    {typeof description === 'string' ? (
                        <p className="text-sm text-slate-300 leading-relaxed font-medium whitespace-pre-wrap">
                            {description}
                        </p>
                    ) : (
                        description
                    )}

                    {/* Optional metadata / details box */}
                    {details && Array.isArray(details) && details.length > 0 && (
                        <div className="bg-slate-950/80 border border-white/10 rounded-2xl p-4 space-y-2.5">
                            {details.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between text-xs font-mono">
                                    <span className="text-slate-500 uppercase tracking-wider">{item.label}</span>
                                    <span className="text-slate-200 font-bold truncate max-w-[200px]">{item.value}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Optional Prompt Input */}
                    {inputConfig && (
                        <div className="pt-2">
                            <input
                                type="text"
                                value={inputValue}
                                onChange={(e) => setInputValue(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        onConfirm(inputValue);
                                    }
                                }}
                                placeholder={inputConfig.placeholder || 'Enter value...'}
                                autoFocus
                                className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all font-medium"
                            />
                        </div>
                    )}
                </div>

                {/* Actions Footer */}
                <div className="p-4 bg-slate-950/60 border-t border-white/5 flex items-center justify-end gap-3">
                    {!isAlert && (
                        <button
                            type="button"
                            disabled={isWorking}
                            onClick={onCancel}
                            className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-50"
                        >
                            {cancelText}
                        </button>
                    )}
                    <button
                        type="button"
                        disabled={isWorking}
                        onClick={() => onConfirm(inputValue)}
                        className={`px-6 py-3 rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg active:scale-95 flex items-center justify-center gap-2 ${config.confirmBtn} disabled:opacity-50`}
                    >
                        {isWorking && <Icons.Spinner size={14} className="animate-spin" />}
                        <span>{confirmText}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
