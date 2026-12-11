import React, { CSSProperties } from 'react';
import { PageSection } from '../types';
import {
  normalizeSectionLayout,
  normalizeSectionSeparator,
  PADDING_MAP,
} from '../services/sectionService';
import { SandboxedSectionCode } from './SandboxedSectionCode';

interface SectionRendererProps {
  section: PageSection;
  children: React.ReactNode;
}

const BG_MAP: Record<string, string> = {
  white: 'bg-white',
  light: 'bg-slate-50',
  dark: 'bg-slate-900 text-white',
  brand: 'bg-brand-600 text-white',
};

export const SectionRenderer: React.FC<SectionRendererProps> = ({ section, children }) => {
  if (!section.visible) return null;

  const bgClass = BG_MAP[section.backgroundColor] || '';
  const customBg = !BG_MAP[section.backgroundColor] && section.backgroundColor !== 'white'
    ? { backgroundColor: section.backgroundColor } : {};

  const heightStyle = section.height !== 'auto' ? { height: section.height } : {};
  const legacySeparator = normalizeSectionSeparator(section.separator);
  const separators = Array.isArray(section.subSections)
    ? section.subSections.map(normalizeSectionSeparator)
    : legacySeparator.enabled ? [legacySeparator] : [];
  const separatorNodes = separators.map((separator, separatorIndex) => {
    const hasContent = separator.kind !== 'code'
      || separator.codeColumns.some(column => column.html.trim().length > 0);
    if (!separator.enabled || !hasContent) return null;
    return (
      <div
        key={separator.id}
        aria-hidden={separator.kind === 'code' ? undefined : true}
        data-section-separator-for={section.id}
        data-subsection-index={separatorIndex}
        data-separator-kind={separator.kind}
        className={`w-full ${separator.kind === 'divider' ? 'flex items-center justify-center' : ''}`}
        style={separator.kind === 'space' ? { height: separator.size } : undefined}
      >
        {separator.kind === 'divider' && <div style={{ width: '100%', borderTop: '1px solid #e2e8f0' }} />}
        {separator.kind === 'code' && (
          <div
            className="grid w-full"
            style={{ gridTemplateColumns: `repeat(${separator.columns}, minmax(0, 1fr))` }}
            data-code-columns={separator.columns}
          >
            {separator.codeColumns.map((column, index) => (
              column.html.trim() ? (
                <SandboxedSectionCode
                  key={column.id}
                  html={column.html}
                  customCss={column.customCss}
                  title={`Custom section code column ${index + 1}`}
                />
              ) : <div key={column.id} />
            ))}
          </div>
        )}
      </div>
    );
  });

  // Sections with the new layout model have no implicit spacing. Older pages
  // retain their legacy frame until their configs are intentionally migrated.
  if (!section.layout) {
    const paddingClass = PADDING_MAP[section.padding] || PADDING_MAP.normal;
    const maxWidthStyle = section.maxWidth !== 'full' ? { maxWidth: section.maxWidth } : {};
    return (
      <>
        <section
          id={section.id}
          className={`w-full ${paddingClass} ${bgClass} overflow-hidden`}
          style={{ ...heightStyle, ...customBg }}
          data-section-id={section.id}
          data-section-type={section.sectionType}
        >
          <div className="mx-auto h-full px-4 sm:px-6 lg:px-8" style={maxWidthStyle}>
            {children}
          </div>
        </section>
        {separatorNodes}
      </>
    );
  }

  const layout = normalizeSectionLayout(section.layout);
  const gadgetOwnsWidth = layout.mode === 'gadget-full-width';
  const horizontalInset = gadgetOwnsWidth ? 0 : layout.gutterX + layout.paddingX;
  const mobilePadX = gadgetOwnsWidth
    ? 0
    : layout.mobilePaddingX !== undefined
      ? layout.mobilePaddingX
      : Math.min(12, horizontalInset);
  const mobilePadTop = gadgetOwnsWidth
    ? 0
    : layout.mobilePaddingY !== undefined
      ? layout.mobilePaddingY
      : Math.min(16, layout.paddingTop);
  const mobilePadBottom = gadgetOwnsWidth
    ? 0
    : layout.mobilePaddingY !== undefined
      ? layout.mobilePaddingY
      : Math.min(16, layout.paddingBottom);
  const visibilityClass = layout.deviceVisibility === 'desktop'
    ? 'hidden md:block'
    : layout.deviceVisibility === 'mobile'
      ? 'md:hidden'
      : '';
  const contentStyle = {
    '--section-width-percent': `${layout.widthPercent}%`,
    '--section-pad-x': `${horizontalInset}px`,
    '--section-pad-top': `${gadgetOwnsWidth ? 0 : layout.paddingTop}px`,
    '--section-pad-bottom': `${gadgetOwnsWidth ? 0 : layout.paddingBottom}px`,
    '--section-mobile-pad-x': `${mobilePadX}px`,
    '--section-mobile-pad-top': `${mobilePadTop}px`,
    '--section-mobile-pad-bottom': `${mobilePadBottom}px`,
    width: gadgetOwnsWidth ? '100%' : undefined,
    maxWidth: gadgetOwnsWidth || section.maxWidth === 'full' ? 'none' : section.maxWidth,
  } as CSSProperties;

  return (
    <>
      <section
        id={section.id}
        className={`page-section-frame w-full ${bgClass} ${visibilityClass}`}
        style={{
          ...heightStyle,
          ...customBg,
          margin: 0,
          marginBottom: 0,
          minHeight: layout.minHeight === 'auto' ? undefined : layout.minHeight,
          overflow: layout.overflow,
        }}
        data-section-id={section.id}
        data-section-type={section.sectionType}
        data-layout-mode={layout.mode}
        data-device-visibility={layout.deviceVisibility || 'all'}
      >
        <div
          className={`page-section-frame__content h-full ${
            gadgetOwnsWidth ? 'page-section-frame__content--gadget' : 'page-section-frame__content--section'
          }`}
          style={contentStyle}
        >
          {children}
        </div>
      </section>
      {separatorNodes}
    </>
  );
};
