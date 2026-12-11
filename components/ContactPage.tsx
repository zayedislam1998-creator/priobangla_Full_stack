import React, { useState, useEffect } from 'react';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { Mail, Phone, MapPin, Send } from 'lucide-react';
import { contentService } from '../services/contentService';
import { sectionService } from '../services/sectionService';
import { PageConfig, Page } from '../types';
import { useSiteData } from '../hooks/useSiteData';
import Button from './ui/Button';
import Card from './ui/Card';
import SectionHeader from './ui/SectionHeader';
import { PageBanner } from './PageContent';
import { SectionRenderer } from './SectionRenderer';

export const ContactContent = () => {
    const [form, setForm] = useState({ name: '', email: '', message: '', website: '' });
    const [submissionStatus, setSubmissionStatus] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const { getTxt } = useSiteData();

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setSubmissionStatus('');
        setSubmitting(true);
        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) throw new Error(result?.error || 'Your message could not be sent. Please try again.');
            setForm({ name: '', email: '', message: '', website: '' });
            setSubmissionStatus('Your message has been received. Our team will follow up by email.');
        } catch (error) {
            setSubmissionStatus(error instanceof Error ? error.message : 'Your message could not be sent. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="grid gap-4 md:gap-6 lg:grid-cols-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 lg:gap-4">
                <Card className="p-4 sm:p-5">
                    <h3 className="text-sm sm:text-lg font-bold text-slate-900">Email</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 break-all">
                        {getTxt('contact_email', 'info@priobangla.org')}
                    </p>
                </Card>
                <Card className="p-4 sm:p-5">
                    <h3 className="text-sm sm:text-lg font-bold text-slate-900">Phone</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600">
                        {getTxt('contact_phone', '+1 (555) 123-4567')}
                    </p>
                </Card>
                <Card className="p-4 sm:p-5">
                    <h3 className="text-sm sm:text-lg font-bold text-slate-900">Address</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600">
                        {getTxt('contact_address', 'Arlington, VA 22204')}
                    </p>
                </Card>
                <Card className="bg-charcoal p-4 sm:p-5 text-white">
                    <h3 className="text-sm sm:text-lg font-bold">AI Nearby Search is unavailable</h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-300">This integration is deferred. Please use the contact form to reach our team.</p>
                </Card>
            </div>

            <Card className="p-4 md:p-6">
                <SectionHeader
                    eyebrow="Message"
                    title="Send us a message"
                    description="We usually reply within 1-2 business days."
                    className="mb-5"
                />
                <form className="space-y-4" onSubmit={handleSubmit}>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <input
                            placeholder="Full Name"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                            value={form.name}
                            onChange={event => setForm({ ...form, name: event.target.value })}
                            maxLength={160}
                            autoComplete="name"
                            required
                        />
                        <input
                            placeholder="Email Address"
                            type="email"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                            value={form.email}
                            onChange={event => setForm({ ...form, email: event.target.value })}
                            maxLength={254}
                            autoComplete="email"
                            required
                        />
                    </div>
                    <textarea
                        placeholder="Tell us more..."
                        rows={5}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                        value={form.message}
                        onChange={event => setForm({ ...form, message: event.target.value })}
                        maxLength={5000}
                        required
                    />
                    <label className="hidden" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={event => setForm({ ...form, website: event.target.value })}/></label>
                    {submissionStatus && <p role="status" aria-live="polite" className="text-sm text-slate-700">{submissionStatus}</p>}
                    <Button type="submit" disabled={submitting} className="w-full justify-center">
                        <Send size={16} className="mr-2" />
                        {submitting ? 'Sending…' : 'Send Message'}
                    </Button>
                </form>
            </Card>
        </div>
    );
};

export const ContactPage = () => {
    const [pageConfig, setPageConfig] = useState<PageConfig | undefined>(undefined);
    const { getTxt } = useSiteData();

    useEffect(() => {
        const init = async () => {
            await sectionService.initialize();
            setPageConfig(sectionService.getPageConfig(Page.CONTACT));
        };
        init();
    }, []);

    if (!pageConfig) return null;

    const renderSection = (componentName: string) => {
        switch (componentName) {
            case 'PageBanner':
                return (
                    <PageBanner
                        title="Contact"
                        subtitle={getTxt('contact_subtitle', "Reach out for collaborations and partnerships.")}
                        bgImage="/images/prio-bangla-logo-cutout.png"
                        icon={<Mail size={28} />}
                    />
                );
            case 'ContactContent':
                return <ContactContent />;
            default:
                return null;
        }
    };

    return (
        <PageLayoutRenderer pageConfig={pageConfig} renderSection={renderSection} />
    );
};
