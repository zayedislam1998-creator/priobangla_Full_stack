import React from 'react';

const SPONSOR_MESSAGE =
  'This Program is supported in part of the Arlington, Virginia Cultural Affairs Division of Arlington Economic Development and The Arlington Commission for the Art';

const SponsorMessage: React.FC<{ duplicate?: boolean }> = ({ duplicate = false }) => (
  <div className="sponsor-marquee__item" aria-hidden={duplicate || undefined}>
    <span className="sponsor-marquee__logo-frame">
      <img
        src="/images/arlington-arts-logo.png"
        alt={duplicate ? '' : 'Arlington Arts'}
        className="sponsor-marquee__logo"
      />
    </span>
    <span className="sponsor-marquee__divider" aria-hidden="true" />
    <span className="sponsor-marquee__message">
      This Program is supported in part of the{' '}
      <strong className="sponsor-marquee__arlington">Arlington</strong>, Virginia Cultural Affairs Division of{' '}
      <strong className="sponsor-marquee__arlington">Arlington</strong> Economic Development and The{' '}
      <strong className="sponsor-marquee__arlington">Arlington</strong> Commission for the Art
    </span>
    <span className="sponsor-marquee__spark" aria-hidden="true">✦</span>
  </div>
);

const SponsorMarquee: React.FC = () => (
  <aside
    className="sponsor-marquee"
    aria-label={`Program sponsor: ${SPONSOR_MESSAGE}`}
  >
    <div className="sponsor-marquee__eyebrow" aria-hidden="true">
      <span />
      Community arts partner
      <span />
    </div>
    <div className="sponsor-marquee__viewport">
      <div className="sponsor-marquee__track">
        <SponsorMessage />
        <SponsorMessage duplicate />
      </div>
    </div>
  </aside>
);

export default SponsorMarquee;
