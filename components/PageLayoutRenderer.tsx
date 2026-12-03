import React, { useEffect, useState } from 'react';
import { sectionService } from '../services/sectionService';
import { PageConfig } from '../types';
import { SectionRenderer } from './SectionRenderer';


interface PageLayoutRendererProps {
    pageConfig: PageConfig;
    renderSection: (componentName: string) => React.ReactNode;
}

export const PageLayoutRenderer: React.FC<PageLayoutRendererProps> = ({ pageConfig, renderSection }) => {
    const [, refresh] = useState(0);
    useEffect(() => sectionService.subscribe(() => refresh(value => value + 1)), []);
    const current = sectionService.getPageConfig(pageConfig.pageId) ?? pageConfig;
    const sortedSections = [...current.sections].sort((a, b) => a.order - b.order);
    const bannerSection = sortedSections.find(s => s.componentName === 'PageBanner');
    const otherSections = sortedSections.filter(s => s.componentName !== 'PageBanner');

    return (
        <>
            {bannerSection && (
                <SectionRenderer key={bannerSection.id} section={bannerSection}>
                    {renderSection(bannerSection.componentName)}
                </SectionRenderer>
            )}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-6 w-full flex flex-col space-y-4 md:space-y-6">
                {otherSections.map(section => (
                    <div key={section.id} className="w-full">
                        <SectionRenderer section={section}>
                            {renderSection(section.componentName)}
                        </SectionRenderer>
                    </div>
                ))}
            </div>
        </>
    );
};
