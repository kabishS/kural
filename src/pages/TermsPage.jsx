import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calendar, FileText, Mail, Globe } from 'lucide-react';
import { VoxlyLogo } from '../components/VoxlyLogo';
import { ThemeToggleButton } from '../components/Buttons';
import {
  TERMS_EFFECTIVE_DATE,
  TERMS_LAST_UPDATED,
  TERMS_SECTIONS,
} from '../data/terms';

export default function TermsPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-surface)', color: 'var(--color-on-surface)' }}>
      {/* Top Bar */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: 'var(--color-surface)',
          borderBottom: '1px solid var(--color-outline-variant)',
          backdropFilter: 'blur(10px)',
        }}
      >
        <div
          style={{
            maxWidth: 960,
            margin: '0 auto',
            padding: '14px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <Link to="/" className="brand-link">
            <VoxlyLogo />
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ThemeToggleButton />
            <Link to="/auth?mode=signup" className="btn btn-primary">
              Sign up
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ maxWidth: 900, margin: '0 auto', padding: '40px 24px 72px' }}>
        <div className="stack-lg">
          <div>
            <Link
              to="/"
              className="text-label-md primary-text"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Back to Kural
            </Link>
          </div>

          <section
            className="vox-card stack-md"
            style={{
              padding: '32px',
              borderTop: '4px solid var(--color-primary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="badge badge--primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FileText size={14} aria-hidden="true" />
                Legal Document
              </span>
              <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={14} aria-hidden="true" />
                Effective Date: {TERMS_EFFECTIVE_DATE}
              </span>
              <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                Last Updated: {TERMS_LAST_UPDATED}
              </span>
            </div>

            <h1 className="text-headline-lg" style={{ color: 'var(--color-on-surface)', margin: 0 }}>
              KURAL – TERMS &amp; CONDITIONS
            </h1>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '12px 24px',
                fontSize: 14,
                color: 'var(--color-on-surface-variant)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Globe size={15} aria-hidden="true" />
                Website:{' '}
                <a href="https://kural.company" className="primary-text">
                  https://kural.company
                </a>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Mail size={15} aria-hidden="true" />
                Contact Email:{' '}
                <a href="mailto:kuralcompanyteam@gmail.com" className="primary-text">
                  kuralcompanyteam@gmail.com
                </a>
              </span>
            </div>
          </section>

          <article className="vox-card stack-lg" style={{ padding: '32px' }}>
            {TERMS_SECTIONS.map((section) => (
              <section
                key={section.number}
                id={`section-${section.number}`}
                className="stack-sm"
                style={{
                  paddingBottom: section.number === TERMS_SECTIONS.length ? 0 : 24,
                  borderBottom:
                    section.number === TERMS_SECTIONS.length
                      ? 'none'
                      : '1px solid var(--color-outline-variant)',
                }}
              >
                <h2 className="text-title-lg" style={{ color: 'var(--color-on-surface)', margin: 0 }}>
                  {section.number}. {section.title}
                </h2>

                {section.intro && (
                  <p className="text-body-md muted-text" style={{ margin: 0, lineHeight: 1.7 }}>
                    {section.intro}
                  </p>
                )}

                {section.paragraphs?.map((para, idx) => (
                  <p
                    key={idx}
                    className="text-body-md muted-text"
                    style={{ margin: 0, lineHeight: 1.7 }}
                  >
                    {para}
                  </p>
                ))}

                {section.bullets && (
                  <ul
                    className="text-body-md muted-text"
                    style={{
                      margin: 0,
                      paddingLeft: 22,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      lineHeight: 1.65,
                    }}
                  >
                    {section.bullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}

                {section.contact && (
                  <div
                    className="stack-xs"
                    style={{
                      marginTop: 4,
                      padding: '16px 20px',
                      borderRadius: 12,
                      background: 'var(--color-surface-container-low)',
                      border: '1px solid var(--color-outline-variant)',
                      fontSize: 14,
                    }}
                  >
                    <strong>{section.contact.team}</strong>
                    <span>
                      Website:{' '}
                      <a href={section.contact.website} className="primary-text">
                        {section.contact.website}
                      </a>
                    </span>
                    <span>
                      Email:{' '}
                      <a href={`mailto:${section.contact.email}`} className="primary-text">
                        {section.contact.email}
                      </a>
                    </span>
                  </div>
                )}

                {section.outro && (
                  <p
                    className="text-body-md"
                    style={{
                      margin: 0,
                      lineHeight: 1.7,
                      color:
                        section.number === TERMS_SECTIONS.length
                          ? 'var(--color-on-surface)'
                          : 'var(--color-on-surface-variant)',
                      fontWeight: section.number === TERMS_SECTIONS.length ? 600 : 400,
                    }}
                  >
                    {section.outro}
                  </p>
                )}
              </section>
            ))}
          </article>
        </div>
      </main>
    </div>
  );
}
