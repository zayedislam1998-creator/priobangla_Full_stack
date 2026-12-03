import type { User } from '../types';
import { authService } from '../services/authService';
import { libraryInput, libraryPrimary } from './ui/MediaPicker';
import React, { useState, useEffect } from 'react';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { UserPlus, Check, ArrowRight } from 'lucide-react';
import { sectionService } from '../services/sectionService';
import { PageConfig, Page } from '../types';
import { useSiteData } from '../hooks/useSiteData';
import Button from './ui/Button';
import Card from './ui/Card';
import SectionHeader from './ui/SectionHeader';
import { PageBanner } from './PageContent';
import { SectionRenderer } from './SectionRenderer';

export function RegistrationForm({ onRegistered }: { onRegistered?: (user: User) => void }) {
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [registered, setRegistered] = useState(false);
    async function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const input = new FormData(event.currentTarget);
        setBusy(true); setError('');
        try {
            const user = await authService.register(String(input.get('name')), String(input.get('email')), String(input.get('password')));
            setRegistered(true);
            onRegistered?.(user);
        } catch (cause) { setError((cause as Error).message); }
        finally { setBusy(false); }
    }
    return <Card className="mx-auto max-w-xl p-6">
        <h2 className="text-xl font-bold">Create your member account</h2>
        {registered ? <p className="mt-3 text-sm">Account created. Open your dashboard to apply for a membership package.</p> : <form className="mt-4 grid gap-3" onSubmit={submit}>
            <label className="text-sm font-semibold">Full name<input className={libraryInput} required maxLength={160} name="name" autoComplete="name"/></label>
            <label className="text-sm font-semibold">Email<input className={libraryInput} required maxLength={254} type="email" name="email" autoComplete="email"/></label>
            <label className="text-sm font-semibold">Password<input className={libraryInput} required minLength={12} maxLength={256} type="password" name="password" autoComplete="new-password"/></label>
            {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
            <button className={libraryPrimary} disabled={busy} type="submit">{busy ? 'Creating account…' : 'Create account'}</button>
        </form>}
    </Card>;
}

export const RegistrationPage = ({ onRegistered }: { onRegistered?: (user: User) => void }) => {
    const [pageConfig, setPageConfig] = useState<PageConfig | undefined>(undefined);
    const { getTxt } = useSiteData();

    useEffect(() => {
        setPageConfig(sectionService.getPageConfig(Page.REGISTRATION));
    }, []);

    if (!pageConfig) return null;

    const renderSection = (componentName: string) => {
        switch (componentName) {
            case 'PageBanner':
                return (
                    <PageBanner 
                        title="Join Us" 
                        subtitle={getTxt('registration_subtitle', 'Become a member of the Prio Bangla family.')} 
                        bgImage="/images/prio-bangla-logo-cutout.png" 
                        icon={<UserPlus size={28} />} 
                    />
                );
            case 'RegistrationForm':
                return <RegistrationForm onRegistered={onRegistered} />;
            default:
                return null;
        }
    };

    return (
        <PageLayoutRenderer pageConfig={pageConfig} renderSection={renderSection} />
    );
};
