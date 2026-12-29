import React from 'react';

const messages = {
    checking: ['Checking membership…', 'Your training log is available while Mosul connects.'],
    pending: ['Awaiting approval', 'Send your public ID privately to the person running this community. They can match it to your request.'],
    rejected: ['Request declined', 'Contact the community organizer if you think this was a mistake.'],
    suspended: ['Access suspended', 'Community sync is paused. Contact the community organizer about your access.'],
    unavailable: ['Unable to check membership', 'Check your connection and try again. Your training log is still available.']
};

export function MembershipStatus({ membership, onRefresh }) {
    const { status, pubkey } = membership;
    const [title, detail] = messages[status] || messages.unavailable;
    return (
        <section className="mx-auto mt-8 max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-300">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-400">Mosul Community</p>
            <h2 role="status" className="text-xl font-bold text-white">{title}</h2>
            <p className="text-sm">{detail}</p>
            {pubkey && <div className="rounded-lg bg-slate-900 p-3 text-xs">
                Public ID
                <code className="mt-1 block select-all break-all text-white">{pubkey}</code>
            </div>}
            <button type="button" disabled={status === 'checking'} onClick={onRefresh}
                className="w-full rounded-xl bg-blue-600 p-3 font-semibold text-white disabled:opacity-50">
                Check status
            </button>
            <p className="text-xs text-slate-400">Status updates automatically. To withdraw and delete your cloud account, turn off Community in Settings. Local workouts stay on this device.</p>
        </section>
    );
}
