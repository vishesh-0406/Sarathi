import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { CompanyLogo } from './CompanyLogos';
import { TargetIcon, CalendarIcon, CheckIcon, SpinnerIcon, ArrowRightIcon } from './Icons';
import { COMPANIES, PRODUCT_COMPANIES, SERVICE_COMPANIES, getCompanyTypeLabel } from '../constants/companies';
import './CompanyOnboardingModal.css';

const ALL_COMPANIES = [...PRODUCT_COMPANIES, ...SERVICE_COMPANIES].map(c => ({
    name: c.name,
    type: getCompanyTypeLabel(c.type),
    role: c.role,
    rounds: c.rounds
}));

const isKnownCompany = (name) => COMPANIES.some(c => c.name === name);

function CompanyOnboardingModal({ isOpen, onClose, onComplete }) {
    const { user, completeOnboarding } = useAuth();
    const initialCompany = isKnownCompany(user?.targetCompany) ? user.targetCompany : 'Amazon';
    const [selectedCompany, setSelectedCompany] = useState(initialCompany);
    const [selectedDays, setSelectedDays] = useState(45);
    const [customDate, setCustomDate] = useState('');
    const [isCustomDate, setIsCustomDate] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [syncKey, setSyncKey] = useState(`${isOpen}:${user?._id}:${user?.targetCompany}`);

    // Re-sync the preselected company whenever the modal reopens or the signed-in user / target changes
    const currentSyncKey = `${isOpen}:${user?._id}:${user?.targetCompany}`;
    if (currentSyncKey !== syncKey) {
        setSyncKey(currentSyncKey);
        setSelectedCompany(initialCompany);
        setError(null);
    }

    if (!isOpen) return null;

    const handleSelectPresetDays = (days) => {
        setSelectedDays(days);
        setIsCustomDate(false);
        setCustomDate('');
    };

    const handleSelectCustomDate = (val) => {
        setCustomDate(val);
        setIsCustomDate(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);

        try {
            let targetDateISO;
            if (isCustomDate && customDate) {
                targetDateISO = new Date(customDate).toISOString();
            } else {
                const target = new Date();
                target.setDate(target.getDate() + selectedDays);
                targetDateISO = target.toISOString();
            }

            const res = await completeOnboarding(selectedCompany, targetDateISO);
            if (res.success) {
                if (onComplete) onComplete(res.user);
                if (onClose) onClose();
            } else {
                setError(res.error || 'Failed to complete onboarding');
            }
        } catch (err) {
            setError(err.message || 'Error initializing roadmap');
        } finally {
            setSubmitting(false);
        }
    };

    const selectedCompObj = ALL_COMPANIES.find(c => c.name === selectedCompany) || ALL_COMPANIES[0];

    // Rendered into <body> so a transformed/animated page wrapper (e.g. the Sankalp view) can't
    // become the containing block of this fixed overlay and squeeze it into the page area.
    return createPortal(
        <div className="onboard-overlay">
            <div
                className="onboard-modal-card"
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-labelledby="onboard-modal-title"
            >
                <div className="onboard-body">
                    {/* Header */}
                    <div className="onboard-header">
                        <p className="onboard-eyebrow">Roadmap setup</p>
                        <h2 className="onboard-title" id="onboard-modal-title">What company are you preparing for?</h2>
                        <p className="onboard-subtitle">
                            Sarathi plans your daily practice, round milestones and mock tests around the
                            company and campus drive date you choose here.
                        </p>
                    </div>

                    {error && <div className="onboard-error-banner" role="alert">{error}</div>}

                    {/* Company Selection Grid */}
                    <div className="onboard-section">
                        <label className="onboard-section-label">
                            <TargetIcon size={15} />
                            <span>1. Choose your target company</span>
                            <span className="onboard-section-count">{ALL_COMPANIES.length} available</span>
                        </label>

                        <div className="onboard-company-grid">
                            {ALL_COMPANIES.map(comp => {
                                const isSelected = selectedCompany === comp.name;
                                return (
                                    <button
                                        type="button"
                                        key={comp.name}
                                        className={`onboard-comp-tile ${isSelected ? 'selected' : ''}`}
                                        onClick={() => setSelectedCompany(comp.name)}
                                        aria-pressed={isSelected}
                                    >
                                        <div className="tile-top-bar">
                                            <CompanyLogo name={comp.name} size={28} />
                                            {isSelected && (
                                                <span className="tile-check-icon">
                                                    <CheckIcon size={14} color="currentColor" />
                                                </span>
                                            )}
                                        </div>
                                        <span className="tile-comp-name">{comp.name}</span>
                                        <span className="tile-comp-type">{comp.type} · {comp.rounds} rounds</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Placement Drive Countdown / Target Timeline */}
                    <div className="onboard-section">
                        <label className="onboard-section-label">
                            <CalendarIcon size={15} />
                            <span>2. When is your placement drive?</span>
                        </label>

                        <div className="timeline-preset-row">
                            {[
                                { days: 30, label: '30 days', desc: 'Fast track' },
                                { days: 45, label: '45 days', desc: 'Standard (recommended)' },
                                { days: 60, label: '60 days', desc: 'About 2 months' },
                                { days: 90, label: '90 days', desc: 'Thorough prep' },
                            ].map(item => (
                                <button
                                    key={item.days}
                                    type="button"
                                    className={`timeline-preset-btn ${!isCustomDate && selectedDays === item.days ? 'selected' : ''}`}
                                    onClick={() => handleSelectPresetDays(item.days)}
                                    aria-pressed={!isCustomDate && selectedDays === item.days}
                                >
                                    <span className="preset-label">{item.label}</span>
                                    <span className="preset-desc">{item.desc}</span>
                                </button>
                            ))}
                        </div>

                        <div className="custom-date-strip">
                            <label className="custom-date-text" htmlFor="onboard-custom-date">Or pick the exact drive date</label>
                            <input
                                id="onboard-custom-date"
                                type="date"
                                className="onboard-date-input"
                                value={customDate}
                                min={new Date().toISOString().split('T')[0]}
                                onChange={e => handleSelectCustomDate(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Summary of the choices above */}
                    <div className="onboard-summary-box">
                        <div className="summary-left">
                            <CompanyLogo name={selectedCompany} size={32} />
                            <div className="summary-text">
                                <h4 className="summary-comp-name">{selectedCompany} placement roadmap</h4>
                                <p className="summary-rounds-info">
                                    <span>{selectedCompObj.rounds} rounds (usual process)</span>
                                    <span className="summary-sep" aria-hidden="true">·</span>
                                    <span>{selectedCompObj.role}</span>
                                    <span className="summary-sep" aria-hidden="true">·</span>
                                    <span>{isCustomDate ? `Target date: ${customDate || 'selected'}` : `${selectedDays}-day timeline`}</span>
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Action Footer */}
                <div className="onboard-footer">
                    {user?.hasCompletedOnboarding && (
                        <button
                            type="button"
                            className="onboard-cancel-btn"
                            onClick={onClose}
                            disabled={submitting}
                        >
                            Keep current ({user.targetCompany})
                        </button>
                    )}
                    <button
                        type="button"
                        className="onboard-submit-btn"
                        onClick={handleSubmit}
                        disabled={submitting}
                    >
                        {submitting ? (
                            <>
                                <SpinnerIcon size={16} />
                                <span>Setting up your roadmap…</span>
                            </>
                        ) : (
                            <>
                                <span>Start roadmap for {selectedCompany}</span>
                                <ArrowRightIcon size={16} className="btn-arrow" />
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}

export default CompanyOnboardingModal;
