import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import CompanyLogo from './CompanyLogos';
import CompanyOnboardingModal from './CompanyOnboardingModal';
import MockAssessmentModal from './MockAssessmentModal';
import { 
    TargetIcon, 
    TrophyIcon, 
    BookmarkIcon, 
    BrainIcon, 
    SparklesIcon, 
    PlayIcon, 
    ArrowRightIcon, 
    CheckIcon,
    SpinnerIcon,
    CalendarIcon,
    FlameIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANY_NAMES_PRODUCT_FIRST } from '../constants/companies';
import EmptyState from './EmptyState';
import './Tracker.css';

const ALL_COMPANIES = COMPANY_NAMES_PRODUCT_FIRST;

function Tracker({ onSolveQuestion, onOpenAuth, onSelectRoadmap }) {
    const { user, token, isAuthenticated, updateTargetCompany, updateTargetPlacementDate, toggleBookmark } = useAuth();
    // Last successful tracker payload is kept while refreshing so background refreshes never blank the page
    const [trackerState, setTrackerState] = useState({ key: null, data: null, error: null });
    const [reloadCount, setReloadCount] = useState(0);
    const [openingQuestionId, setOpeningQuestionId] = useState(null);
    const [openQuestionError, setOpenQuestionError] = useState(null);
    const [activeTab, setActiveTab] = useState('solved'); // 'solved' | 'bookmarks' | 'reports'
    const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);
    const [updatingCompany, setUpdatingCompany] = useState(false);
    const [dateModalOpen, setDateModalOpen] = useState(false);
    const [customDate, setCustomDate] = useState('');
    const [updatingDate, setUpdatingDate] = useState(false);
    const [hoveredCell, setHoveredCell] = useState(null);
    const [onboardingModalOpen, setOnboardingModalOpen] = useState(false);
    const [mockModal, setMockModal] = useState({
        isOpen: false,
        company: 'Amazon',
        roundNumber: 1,
        roundTitle: '',
        isComprehensive: false
    });

    const handleOpenMockTest = (roundNum, rTitle, isComp = false) => {
        if (!isAuthenticated) {
            if (onOpenAuth) onOpenAuth('login');
            return;
        }
        setMockModal({
            isOpen: true,
            company: trackerData?.targetCompany || user?.targetCompany || 'Amazon',
            roundNumber: roundNum,
            roundTitle: rTitle || (isComp ? `Full Comprehensive Simulation` : `Round ${roundNum} Assessment`),
            isComprehensive: isComp
        });
    };

    const handleCloseMockTest = () => {
        setMockModal(prev => ({ ...prev, isOpen: false }));
    };

    // Refetch whenever the session, target company or solved count changes, or a refresh is requested
    const requestKey = token ? `${token}|${user?.targetCompany}|${user?.solvedCount}|${reloadCount}` : null;

    useEffect(() => {
        if (!token || !requestKey) return undefined;
        const controller = new AbortController();

        fetch(`${API_BASE_URL}/user/tracker`, {
            headers: { 'Authorization': `Bearer ${token}` },
            signal: controller.signal
        })
            .then(async (res) => {
                const json = await res.json().catch(() => ({}));
                if (!res.ok || !json.success) {
                    throw new Error(json.message || `Failed to load tracker (HTTP ${res.status})`);
                }
                setTrackerState({ key: requestKey, data: json.tracker, error: null });
            })
            .catch((err) => {
                if (err.name === 'AbortError') return;
                console.error('Error fetching tracker metrics:', err);
                setTrackerState(prev => ({ ...prev, key: requestKey, error: err.message || 'Unable to connect to tracker service' }));
            });

        return () => controller.abort();
    }, [token, requestKey]);

    const trackerData = trackerState.data;
    const loading = Boolean(requestKey) && trackerState.key !== requestKey;
    const error = trackerState.key === requestKey ? trackerState.error : null;

    // Refresh tracker metrics in the background (keeps the current data on screen)
    const refreshTracker = () => setReloadCount(c => c + 1);

    const handleTestCompleted = () => {
        // Silently update tracker metrics and heatmap without unmounting the modal or showing a full-page loader
        refreshTracker();
    };

    // Tracker lists only carry a question summary: load the full question (statement, test cases) before opening the IDE
    const handleOpenQuestion = async (summary) => {
        const questionId = summary?._id || summary?.questionId;
        if (!questionId || openingQuestionId) return;
        setOpeningQuestionId(questionId);
        setOpenQuestionError(null);
        try {
            const res = await fetch(`${API_BASE_URL}/questions/${encodeURIComponent(questionId)}`);
            const question = await res.json().catch(() => null);
            if (!res.ok || !question?._id) {
                throw new Error(question?.message || `Could not load this question (HTTP ${res.status})`);
            }
            onSolveQuestion(question);
        } catch (err) {
            setOpenQuestionError(`Could not open "${summary?.title || 'question'}": ${err.message || 'network error'}`);
        } finally {
            setOpeningQuestionId(null);
        }
    };

    const handleSelectCompany = async (comp) => {
        setCompanyDropdownOpen(false);
        if (comp === trackerData?.targetCompany) return;

        try {
            setUpdatingCompany(true);
            const res = await updateTargetCompany(comp);
            if (res.success) {
                refreshTracker();
            }
        } catch (err) {
            console.error('Failed to update target company:', err);
        } finally {
            setUpdatingCompany(false);
        }
    };

    const handleSetPlacementDays = async (days) => {
        const target = new Date();
        target.setDate(target.getDate() + days);
        await savePlacementDate(target.toISOString());
    };

    const handleSaveCustomDate = async (e) => {
        e.preventDefault();
        if (!customDate) return;
        await savePlacementDate(new Date(customDate).toISOString());
    };

    const savePlacementDate = async (dateStr) => {
        try {
            setUpdatingDate(true);
            const res = await updateTargetPlacementDate(dateStr);
            if (res.success) {
                setDateModalOpen(false);
                refreshTracker();
            }
        } catch (err) {
            console.error('Failed to update target date:', err);
        } finally {
            setUpdatingDate(false);
        }
    };

    const handleRemoveBookmark = async (qId) => {
        const res = await toggleBookmark(qId);
        if (res.success) {
            refreshTracker();
        }
    };

    // GUEST PREVIEW MODE
    if (!isAuthenticated) {
        return (
            <div className="tracker-container">
                <div className="tracker-guest-banner">
                    <div className="guest-banner-icon">
                        <SparklesIcon size={32} />
                    </div>
                    <div className="guest-banner-content">
                        <h2>Sankalp — Personalized Placement Readiness & Milestone Tracker</h2>
                        <p>
                            Sign in to get a formula-based 0–100% placement readiness score tailored to your dream company,
                            see how many real questions you have practised in each round, track your daily solving heatmap, and maintain a consistent prep streak.
                        </p>
                    </div>
                    <button className="guest-auth-btn" onClick={() => onOpenAuth('login')}>
                        Sign In to Unlock Score
                    </button>
                </div>

                {/* Simulated Preview Grid */}
                <div className="tracker-preview-grid">
                    <div className="preview-card preview-score-card">
                        <div className="preview-gauge-placeholder">
                            <div className="gauge-circle-outer">
                                <span className="gauge-number-preview">--%</span>
                                <span className="gauge-label-preview">Placement Ready</span>
                            </div>
                        </div>
                        <h3>Dream Target: Amazon</h3>
                        <p className="preview-sub">Track how much of your target company's real interview questions you have practised.</p>
                    </div>

                    <div className="preview-card">
                        <h3><TargetIcon size={18} /> Round Practice Coverage</h3>
                        <ul className="preview-milestone-list">
                            <li><span className="dot dot-med"></span> See how many real questions you have practised in each hiring round</li>
                            <li><span className="dot dot-low"></span> Rounds are built from candidates' own interview reports</li>
                        </ul>
                    </div>

                    <div className="preview-card">
                        <h3><FlameIcon size={18} /> Daily Activity Heatmap & Countdown</h3>
                        <p className="preview-sub" style={{ marginBottom: '10px' }}>Example: set your drive date to get a daily practice pace</p>
                        <div className="preview-heatmap-grid">
                            {Array.from({ length: 28 * 7 }).map((_, i) => (
                                <div key={i} className={`mini-cell lvl-${(i % 5 === 0) ? 2 : (i % 7 === 0) ? 4 : (i % 3 === 0) ? 1 : 0}`}></div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (loading && !trackerData) {
        return (
            <div className="tracker-container tracker-loading-state">
                <SpinnerIcon size={36} className="tracker-spin" />
                <p>Computing Sankalp Placement Readiness Metrics & Heatmap...</p>
            </div>
        );
    }

    if ((error || !trackerData) && !loading) {
        return (
            <div className="tracker-container">
                <div className="tracker-error-banner">
                    <p>⚠️ {error || 'Unable to load readiness data'}</p>
                    <button className="retry-btn" onClick={refreshTracker}>Retry</button>
                </div>
            </div>
        );
    }

    const {
        targetCompany,
        readinessScore,
        readinessTier,
        readinessColor,
        stats = {},
        topicMastery = {},
        roundClearance = [],
        heatmap = { days: [], currentStreak: 0, longestStreak: 0, totalActiveDays: 0, totalActivities: 0 },
        countdown,
        insights = {},
        recommendedQuestions = [],
        solvedHistory = [],
        bookmarks = []
    } = trackerData;

    // Countdown values: use ?? so a real 0 is shown; "—" when no target date is set
    const dayNumber = trackerData.dayNumber ?? 1;
    const daysRemaining = countdown?.daysRemaining ?? null;
    const dailyPace = countdown?.dailyTargetPace ?? 0;
    // Pace is based on the target company's gradable real questions (capped benchmark)
    const paceLabel = (countdown?.targetBenchmark ?? 0) === 0
        ? 'no gradable questions yet'
        : dailyPace === 0
            ? 'goal reached'
            : `${dailyPace} problem${dailyPace === 1 ? '' : 's'}/day`;
    const targetDateLabel = countdown?.formattedTargetDate ?? 'Not set';
    const quizAccuracy = stats.totalQuizzesAttempted > 0
        ? `${Math.round(((stats.correctQuizzes ?? 0) / stats.totalQuizzesAttempted) * 100)}%`
        : '—';

    // Calculate SVG circle progress
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (readinessScore / 100) * circumference;

    // Group heatmap into 28 weeks (columns of 7 days)
    const weeks = [];
    const totalDays = heatmap.days.length;
    for (let i = 0; i < totalDays; i += 7) {
        weeks.push(heatmap.days.slice(i, i + 7));
    }

    // Determine month labels for heatmap
    const monthLabels = [];
    let lastMonth = '';
    weeks.forEach((w, wIdx) => {
        if (w.length > 0) {
            const d = new Date(w[0].date);
            const m = d.toLocaleString('default', { month: 'short' });
            if (m !== lastMonth && wIdx % 4 === 0) {
                monthLabels.push({ index: wIdx, label: m });
                lastMonth = m;
            }
        }
    });

    return (
        <div className="tracker-container">
            {/* 0. DAY-BY-DAY ROADMAP CALIBRATION BANNER */}
            <div className="day-tracker-banner">
                <div className="day-tracker-left">
                    <div className="day-number-badge">
                        <span className="day-prefix">DAY</span>
                        <span className="day-val">{dayNumber}</span>
                    </div>
                    <div className="day-tracker-info">
                        <div className="day-title-row">
                            <h3 className="day-banner-title">
                                {targetCompany} SDE Placement Roadmap
                            </h3>
                            <span className="day-status-pill">
                                Active Calibration
                            </span>
                        </div>
                        <p className="day-banner-sub">
                            {daysRemaining !== null ? (
                                <>
                                    Day {dayNumber} of {daysRemaining + dayNumber} •
                                    <strong> {daysRemaining} Day{daysRemaining === 1 ? '' : 's'} Remaining</strong> until campus drive •
                                </>
                            ) : (
                                <>Day {dayNumber} • <strong>No campus drive date set</strong> • </>
                            )}
                            Recommended pace: <strong>{paceLabel}</strong>
                        </p>
                    </div>
                </div>
                <div className="day-tracker-actions">
                    <button 
                        type="button" 
                        className="recalibrate-btn"
                        onClick={() => setOnboardingModalOpen(true)}
                        title="Change target company or reconfigure campus drive timeline"
                    >
                        <SparklesIcon size={14} />
                        <span>Recalibrate Roadmap</span>
                    </button>
                </div>
            </div>

            {/* 1. HERO READINESS GAUGE & TARGET ENTERPRISE BANNER */}
            <div className="tracker-hero-card">
                <div className="tracker-gauge-section">
                    <div className="svg-gauge-wrapper">
                        <svg className="svg-gauge" width="136" height="136" viewBox="0 0 136 136">
                            <circle
                                className="gauge-bg"
                                cx="68"
                                cy="68"
                                r={radius}
                                strokeWidth="10"
                            />
                            <circle
                                className="gauge-fill"
                                cx="68"
                                cy="68"
                                r={radius}
                                strokeWidth="10"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                                stroke={readinessColor}
                            />
                        </svg>
                        <div className="gauge-inner-content">
                            <span className="gauge-score" style={{ color: readinessColor }}>{readinessScore}%</span>
                            <span className="gauge-score-label">Readiness</span>
                        </div>
                    </div>

                    <div className="hero-text-details">
                        <div className="hero-title-row">
                            <h2>Placement Readiness Index</h2>
                            <span className="readiness-tier-badge" style={{ borderColor: readinessColor, color: readinessColor }}>
                                {readinessTier}
                            </span>
                        </div>
                        <p className="hero-description">
                            A simple formula: target-company questions solved, difficulty mix, aptitude accuracy and
                            topic spread. Every goal is capped by the real questions available, so practising all of
                            them counts as full marks.
                        </p>

                        <div className="hero-action-pills-row">
                            {/* Target Company Switcher */}
                            <div className="target-company-switcher">
                                <span className="switcher-label">Target Enterprise:</span>
                                <div className="company-dropdown-relative">
                                    <button
                                        type="button"
                                        className="company-select-pill"
                                        onClick={() => setCompanyDropdownOpen(!companyDropdownOpen)}
                                        disabled={updatingCompany}
                                    >
                                        <CompanyLogo name={targetCompany} size={18} />
                                        <span className="selected-company-name">{targetCompany}</span>
                                        <span className="caret">▾</span>
                                    </button>

                                    {companyDropdownOpen && (
                                        <div className="company-dropdown-menu">
                                            {ALL_COMPANIES.map(comp => (
                                                <button
                                                    key={comp}
                                                    type="button"
                                                    className={`company-menu-item ${comp === targetCompany ? 'active' : ''}`}
                                                    onClick={() => handleSelectCompany(comp)}
                                                >
                                                    <CompanyLogo name={comp} size={16} />
                                                    <span>{comp}</span>
                                                    {comp === targetCompany && <CheckIcon size={13} />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Placement Drive Countdown Pill */}
                            <button
                                type="button"
                                className="countdown-display-pill"
                                onClick={() => setDateModalOpen(true)}
                                title="Adjust your campus placement target date"
                            >
                                <CalendarIcon size={16} />
                                <span className="countdown-pill-text">
                                    <span className="countdown-days-bold">{daysRemaining !== null ? `${daysRemaining} Day${daysRemaining === 1 ? '' : 's'}` : '—'}</span>
                                    <span className="countdown-date-sub">Drive Target: {targetDateLabel}</span>
                                </span>
                                <span className="edit-date-badge">Edit</span>
                            </button>

                            {/* Daily Pace Recommended */}
                            <div className="pace-display-pill">
                                <FlameIcon size={16} color="#f97316" />
                                <span>Pace: <strong>{paceLabel}</strong></span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 4 Quick Stat Pills */}
                <div className="hero-stats-row">
                    <div className="stat-pill-card">
                        <div className="stat-pill-icon"><TrophyIcon size={18} /></div>
                        <div className="stat-pill-data">
                            <span className="stat-val">{stats.totalSolved}</span>
                            <span className="stat-lbl">Problems Solved</span>
                        </div>
                    </div>

                    <div className="stat-pill-card">
                        <div className="stat-pill-icon"><TargetIcon size={18} /></div>
                        <div className="stat-pill-data">
                            <span className="stat-val">{stats.targetCompanySolved}</span>
                            <span className="stat-lbl">{targetCompany} Specific</span>
                        </div>
                    </div>

                    <div className="stat-pill-card">
                        <div className="stat-pill-icon"><BookmarkIcon size={18} filled color="#fbbf24" /></div>
                        <div className="stat-pill-data">
                            <span className="stat-val">{stats.totalBookmarks}</span>
                            <span className="stat-lbl">Bookmarked</span>
                        </div>
                    </div>

                    <div className="stat-pill-card">
                        <div className="stat-pill-icon"><BrainIcon size={18} /></div>
                        <div className="stat-pill-data">
                            <span className="stat-val" title={stats.totalQuizzesAttempted > 0 ? `${stats.correctQuizzes ?? 0} of ${stats.totalQuizzesAttempted} correct` : 'No aptitude questions attempted yet'}>
                                {quizAccuracy}
                            </span>
                            <span className="stat-lbl">Aptitude Accuracy</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* DATE PICKER MODAL (OPTION A) */}
            {dateModalOpen && (
                <div className="tracker-modal-overlay" onClick={() => setDateModalOpen(false)}>
                    <div
                        className="tracker-modal-card"
                        onClick={e => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="tracker-date-modal-title"
                    >
                        <div className="modal-header">
                            <h3 id="tracker-date-modal-title"><CalendarIcon size={18} /> Set Campus Placement Drive Target</h3>
                            <button className="close-modal-btn" onClick={() => setDateModalOpen(false)} aria-label="Close">✕</button>
                        </div>
                        <p className="modal-subtitle">
                            Configure when your target company campus drives begin to calibrate your daily study pace.
                        </p>

                        <div className="preset-buttons-row">
                            <button type="button" className="preset-btn" onClick={() => handleSetPlacementDays(30)} disabled={updatingDate}>
                                30 Days (1 Month)
                            </button>
                            <button type="button" className="preset-btn" onClick={() => handleSetPlacementDays(45)} disabled={updatingDate}>
                                45 Days (Standard)
                            </button>
                            <button type="button" className="preset-btn" onClick={() => handleSetPlacementDays(60)} disabled={updatingDate}>
                                60 Days (2 Months)
                            </button>
                            <button type="button" className="preset-btn" onClick={() => handleSetPlacementDays(90)} disabled={updatingDate}>
                                90 Days (Quarter)
                            </button>
                        </div>

                        <form onSubmit={handleSaveCustomDate} className="custom-date-form">
                            <label className="form-label" htmlFor="tracker-custom-date">Or Pick Exact Date:</label>
                            <div className="date-input-row">
                                <input
                                    id="tracker-custom-date"
                                    type="date"
                                    className="custom-date-input"
                                    value={customDate}
                                    min={new Date().toISOString().split('T')[0]}
                                    onChange={e => setCustomDate(e.target.value)}
                                    required
                                />
                                <button type="submit" className="save-date-btn" disabled={updatingDate || !customDate}>
                                    {updatingDate ? 'Saving...' : 'Set Date'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 2. LIVE ACTIVITY HEATMAP CARD (LEETCODE / GITHUB STYLE) */}
            <div className="tracker-card heatmap-card">
                <div className="card-header-clean">
                    <div className="heatmap-header-title">
                        <h3><FlameIcon size={20} color="#f97316" /> Activity Heatmap & Consistency</h3>
                        <span className="live-pulse-badge">Auto-updated</span>
                    </div>
                    <div className="heatmap-stats-strip">
                        <div className="h-stat-chip">
                            <span className="h-stat-icon">🔥</span>
                            <span className="h-stat-label">Current Streak:</span>
                            <strong>{heatmap.currentStreak} Days</strong>
                        </div>
                        <div className="h-stat-chip">
                            <span className="h-stat-icon">⚡</span>
                            <span className="h-stat-label">Longest Streak:</span>
                            <strong>{heatmap.longestStreak} Days</strong>
                        </div>
                        <div className="h-stat-chip">
                            <span className="h-stat-icon">📅</span>
                            <span className="h-stat-label">Active Days:</span>
                            <strong>{heatmap.totalActiveDays}</strong>
                        </div>
                        <div className="h-stat-chip">
                            <span className="h-stat-icon">🏆</span>
                            <span className="h-stat-label">Total Submissions:</span>
                            <strong>{heatmap.totalActivities}</strong>
                        </div>
                    </div>
                </div>

                <p className="heatmap-desc">
                    Every solved coding problem in any round, Aptitude test, and mock assessment updates this activity map automatically.
                </p>

                {/* Heatmap Grid Wrapper */}
                <div className="heatmap-scroll-container">
                    <div className="heatmap-grid-outer">
                        {/* Day of Week Labels (Mon, Wed, Fri) */}
                        <div className="heatmap-day-labels">
                            <span></span>
                            <span>Mon</span>
                            <span></span>
                            <span>Wed</span>
                            <span></span>
                            <span>Fri</span>
                            <span></span>
                        </div>

                        {/* 28-Week Heatmap Columns */}
                        <div className="heatmap-weeks-container">
                            {weeks.map((week, wIdx) => (
                                <div key={wIdx} className="heatmap-week-column">
                                    {week.map((day) => (
                                        <div
                                            key={day.date}
                                            className={`heatmap-cell level-${day.level}`}
                                            onMouseEnter={() => setHoveredCell(day)}
                                            onMouseLeave={() => setHoveredCell(null)}
                                        />
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Tooltip Overlay */}
                    {hoveredCell && (
                        <div className="heatmap-tooltip">
                            <strong>{hoveredCell.count} question{hoveredCell.count === 1 ? '' : 's'} solved / attempted</strong>
                            <span>on {new Date(hoveredCell.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        </div>
                    )}

                    {/* Legend Bar */}
                    <div className="heatmap-footer-legend">
                        <span className="legend-label">Less</span>
                        <div className="legend-cells">
                            <div className="heatmap-cell level-0"></div>
                            <div className="heatmap-cell level-1"></div>
                            <div className="heatmap-cell level-2"></div>
                            <div className="heatmap-cell level-3"></div>
                            <div className="heatmap-cell level-4"></div>
                        </div>
                        <span className="legend-label">More</span>
                    </div>
                </div>
            </div>

            {/* 3. ROUND-BY-ROUND PRACTICE COVERAGE */}
            <div className="tracker-card round-clearance-card">
                <div className="card-header-clean">
                    <div>
                        <h3><TargetIcon size={20} color="#34d399" /> Round Practice Coverage</h3>
                        <p className="card-sub-explain">
                            How many of the gradable questions reported for each <strong>{targetCompany}</strong> round you have practised.
                            This measures your coverage of real questions, not a probability of clearing the round.
                        </p>
                    </div>
                    <span className="header-meta-tag">{roundClearance.length} Hiring Stages</span>
                </div>

                <div className="round-clearance-grid">
                    {roundClearance.map((rc) => (
                        <div key={rc.roundNumber} className="round-prob-card">
                            <div className="round-prob-card-header">
                                <div className="round-prob-badge">Round {rc.roundNumber}</div>
                                <span className={`prob-status-chip status-${rc.status.toLowerCase().replace(/[\s—]+/g, '-')}`} style={{ borderColor: rc.statusColor, color: rc.statusColor }}>
                                    {rc.status}
                                </span>
                            </div>

                            <h4 className="round-prob-name">{rc.name}</h4>
                            <p className="round-prob-sub">{rc.description}</p>

                            {/* Coverage meter: practised / gradable real questions in this round */}
                            <div className="clearance-meter-wrap">
                                <div className="clearance-meter-header">
                                    <span className="prob-value" style={{ color: rc.statusColor }}>
                                        {rc.gradableQuestions > 0 ? `${rc.coveragePercent}%` : '—'}
                                    </span>
                                    <span className="quota-tag">
                                        {rc.gradableQuestions > 0
                                            ? `${rc.practisedCount} of ${rc.gradableQuestions} gradable practised`
                                            : `${rc.totalQuestions} question${rc.totalQuestions === 1 ? '' : 's'} to rehearse`}
                                    </span>
                                </div>
                                <div className="meter-bar-track">
                                    <div
                                        className="meter-bar-fill"
                                        style={{
                                            width: `${Math.min(100, rc.coveragePercent)}%`,
                                            backgroundColor: rc.statusColor
                                        }}
                                    ></div>
                                </div>
                            </div>

                            {/* Topics reported in this round's real questions */}
                            <div className="round-focus-strip">
                                {rc.reportedTopics?.map(({ topic, count }) => (
                                    <span key={topic} className="focus-pill">{topic} ({count})</span>
                                ))}
                            </div>

                            {/* Strategic Stage Tip */}
                            <div className="round-prob-tip">
                                <span>💡 {rc.roundTip}</span>
                            </div>

                            {/* Action Buttons: Practice in Roadmap & Take Round Mock Test */}
                            <div className="round-actions-stack">
                                <button
                                    type="button"
                                    className={`round-mock-trigger-btn ${rc.gradableQuestions > 0 && rc.coveragePercent >= 100 ? 'unlocked-ready' : ''}`}
                                    onClick={() => handleOpenMockTest(rc.roundNumber, `${rc.name} Mock Assessment`, false)}
                                >
                                    <TargetIcon size={14} />
                                    <span>
                                        {rc.gradableQuestions > 0 && rc.coveragePercent >= 100
                                            ? `🎯 Take Round ${rc.roundNumber} Mock Test (all practised)`
                                            : `Take Round ${rc.roundNumber} Mock Test`}
                                    </span>
                                </button>

                                {onSelectRoadmap && (
                                    <button
                                        type="button"
                                        className="round-practice-cta"
                                        onClick={() => onSelectRoadmap(targetCompany)}
                                    >
                                        <span>Practice Round {rc.roundNumber} in Roadmap</span>
                                        <ArrowRightIcon size={13} />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* 3.5 100% COMPREHENSIVE COMPANY MOCK SIMULATION BANNER */}
            <div className={`comp-sim-banner ${readinessScore >= 100 ? 'unlocked' : 'standard'}`}>
                <div className="comp-sim-left">
                    <div className="comp-sim-badge-wrap">
                        <TrophyIcon size={26} color={readinessScore >= 100 ? '#fbbf24' : '#a1a1aa'} />
                    </div>
                    <div className="comp-sim-info">
                        <div className="comp-sim-status-row">
                            <span className={`comp-status-chip ${readinessScore >= 100 ? 'is-ready' : 'is-progress'}`}>
                                {readinessScore >= 100 ? '🎉 100% READINESS ACHIEVED — MOCK SIMULATION UNLOCKED' : `Readiness Progress: ${readinessScore}% / 100%`}
                            </span>
                        </div>
                        <h4 className="comp-sim-title">Full {targetCompany} Comprehensive Campus Drive Simulation</h4>
                        <p className="comp-sim-sub">
                            End-to-end placement drive simulation covering all recruitment rounds under timed conditions. 
                            Generates a complete multi-round diagnostic report card with actionable Weak Zone remediation.
                        </p>
                    </div>
                </div>
                <div className="comp-sim-right">
                    <button
                        type="button"
                        className={`comp-sim-action-btn ${readinessScore >= 100 ? 'highlight' : ''}`}
                        onClick={() => handleOpenMockTest(0, `Full ${targetCompany} Comprehensive Campus Drive Simulation`, true)}
                    >
                        <span>{readinessScore >= 100 ? 'Take 100% Full Mock Test' : 'Take Diagnostic Simulation'}</span>
                        <ArrowRightIcon size={14} />
                    </button>
                </div>
            </div>

            {/* 4. CORE TOPIC MASTERY (6 PILLARS) */}
            <div className="tracker-card mastery-card">
                <div className="card-header-clean">
                    <h3><BrainIcon size={18} /> Algorithmic Topic Mastery Radar</h3>
                    <span className="header-meta-tag">6 Core Placement Pillars</span>
                </div>
                <div className="mastery-grid">
                    {Object.entries(topicMastery).map(([topicName, info]) => {
                        // Goals are capped by the real gradable questions available for each pillar
                        const target = info.target ?? 0;
                        const pct = target > 0 ? Math.min(100, Math.round((info.solved / target) * 100)) : 0;
                        return (
                            <div key={topicName} className="mastery-item">
                                <div className="mastery-item-head">
                                    <span className="topic-name">{topicName}</span>
                                    <span className="topic-counts" title={`${info.available ?? 0} gradable real question(s) available`}>
                                        {target > 0 ? `${info.solved} practised · goal ${target}` : 'No gradable questions yet'}
                                        {info.isMastered && <span className="mastery-tier-badge" title="Goal reached">★ Goal reached</span>}
                                    </span>
                                </div>
                                <div className="mastery-bar-wrap">
                                    <div
                                        className="mastery-bar-fill"
                                        style={{
                                            width: `${pct}%`,
                                            backgroundColor: pct >= 80 ? '#34d399' : pct >= 40 ? '#e4e4e7' : '#fbbf24'
                                        }}
                                    ></div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* 5. STRATEGIC INSIGHTS & NEXT 3 RECOMMENDED PROBLEMS */}
            <div className="tracker-card ai-insights-card">
                <div className="card-header-clean">
                    <h3><SparklesIcon size={18} /> Placement Insights & Recommended Focus</h3>
                    <span className="header-meta-tag">Customized for {targetCompany}</span>
                </div>

                <div className="ai-advice-banner">
                    {insights.strategicAdvice && <p className="ai-advice-text">💡 {insights.strategicAdvice}</p>}
                </div>

                <div className="insights-pills-row">
                    <div className="insight-col">
                        <span className="insight-lbl">Strengths:</span>
                        <div className="insight-chips">
                            {(insights.strengths || []).map((str, idx) => (
                                <span key={idx} className="chip chip-strength">✓ {str}</span>
                            ))}
                        </div>
                    </div>
                    <div className="insight-col">
                        <span className="insight-lbl">Critical Blindspots:</span>
                        <div className="insight-chips">
                            {(insights.blindspots || []).map((b, idx) => (
                                <span key={idx} className="chip chip-blindspot">⚠ {b}</span>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Recommended Questions Cards */}
                <div className="recommended-questions-section">
                    <h4 className="rec-section-title">Highest-Yield Problems to Solve Next</h4>
                    {openQuestionError && (
                        <div className="tracker-error-banner" role="alert">
                            <p>⚠️ {openQuestionError}</p>
                        </div>
                    )}
                    {recommendedQuestions.length === 0 && (
                        <EmptyState
                            compact
                            message={`No questions to recommend for ${targetCompany} right now. Sarathi only recommends questions from real candidates' posts — check back after the next data update, or switch your target company.`}
                        />
                    )}
                    <div className="rec-cards-grid">
                        {recommendedQuestions.map((q) => (
                            <div key={q._id} className="rec-problem-card">
                                <div className="rec-card-top">
                                    <div className="rec-tags">
                                        <span className="company-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <CompanyLogo name={q.company || targetCompany} size={14} />
                                            <span>{q.company || targetCompany}</span>
                                        </span>
                                        {q.difficulty && (
                                            <span className={`diff-badge ${q.difficulty.toLowerCase()}`}>
                                                {q.difficulty}
                                            </span>
                                        )}
                                    </div>
                                    {(q.round || q.topic) && <span className="rec-round-tag">{q.round || q.topic}</span>}
                                </div>

                                <h5 className="rec-title">{q.title}</h5>
                                <p className="rec-snippet">
                                    {String(q.problemStatement || '').length > 110
                                        ? `${q.problemStatement.slice(0, 110)}...`
                                        : q.problemStatement}
                                </p>

                                <button
                                    type="button"
                                    className="rec-solve-btn"
                                    onClick={() => handleOpenQuestion(q)}
                                    disabled={Boolean(openingQuestionId)}
                                >
                                    {openingQuestionId === q._id ? <SpinnerIcon size={12} /> : <PlayIcon size={12} />}
                                    <span>{openingQuestionId === q._id ? 'Opening...' : (q.category && q.category !== 'DSA' ? 'Open Question' : 'Solve in IDE')}</span>
                                    <ArrowRightIcon size={12} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* 6. ACTIVITY & REVISION HUB (SOLVED HISTORY / BOOKMARKS) */}
            <div className="tracker-card activity-hub-card">
                <div className="activity-tabs-header">
                    <div className="activity-tabs">
                        <button
                            type="button"
                            className={`activity-tab ${activeTab === 'solved' ? 'active' : ''}`}
                            onClick={() => setActiveTab('solved')}
                        >
                            <TrophyIcon size={15} />
                            <span>Solved Questions ({solvedHistory.length})</span>
                        </button>
                        <button
                            type="button"
                            className={`activity-tab ${activeTab === 'bookmarks' ? 'active' : ''}`}
                            onClick={() => setActiveTab('bookmarks')}
                        >
                            <BookmarkIcon size={15} filled={activeTab === 'bookmarks'} color="#fbbf24" />
                            <span>Bookmarked Revision ({bookmarks.length})</span>
                        </button>
                        <button
                            type="button"
                            className={`activity-tab ${activeTab === 'reports' ? 'active' : ''}`}
                            onClick={() => setActiveTab('reports')}
                        >
                            <BrainIcon size={15} />
                            <span>Diagnostic Reports ({(trackerData?.mockTestReports || []).length})</span>
                        </button>
                    </div>
                </div>

                <div className="activity-tab-content">
                    {openQuestionError && (
                        <div className="tracker-error-banner" role="alert">
                            <p>⚠️ {openQuestionError}</p>
                        </div>
                    )}
                    {activeTab === 'solved' && (
                        solvedHistory.length === 0 ? (
                            <div className="empty-activity-state">
                                <p>No questions solved yet. Start coding in the IDE to track your history and light up your activity heatmap!</p>
                            </div>
                        ) : (
                            <div className="activity-table-wrapper">
                                <table className="activity-table">
                                    <thead>
                                        <tr>
                                            <th>Problem Title</th>
                                            <th>Company</th>
                                            <th>Difficulty</th>
                                            <th>Language</th>
                                            <th>Solved At</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {solvedHistory.map((item, idx) => (
                                            <tr key={idx}>
                                                <td className="problem-title-cell">{item.title}</td>
                                                <td>
                                                    <span className="table-company-chip">
                                                        <CompanyLogo name={item.company} size={14} />
                                                        <span>{item.company}</span>
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={`diff-badge ${(item.difficulty || 'medium').toLowerCase()}`}>
                                                        {item.difficulty}
                                                    </span>
                                                </td>
                                                <td><span className="lang-code-tag">{item.language}</span></td>
                                                <td className="date-cell">
                                                    {new Date(item.solvedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                                </td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="table-action-btn"
                                                        onClick={() => handleOpenQuestion({ _id: item.questionId, title: item.title })}
                                                        disabled={Boolean(openingQuestionId)}
                                                    >
                                                        {openingQuestionId === item.questionId ? 'Opening...' : 'Review'}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    )}

                    {activeTab === 'bookmarks' && (
                        bookmarks.length === 0 ? (
                            <div className="empty-activity-state">
                                <p>No bookmarked questions yet. Click the ☆ Bookmark button in the IDE to save questions for revision.</p>
                            </div>
                        ) : (
                            <div className="activity-table-wrapper">
                                <table className="activity-table">
                                    <thead>
                                        <tr>
                                            <th>Problem Title</th>
                                            <th>Company</th>
                                            <th>Difficulty</th>
                                            <th>Category</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {bookmarks.map((bm) => (
                                            <tr key={bm._id}>
                                                <td className="problem-title-cell">{bm.title}</td>
                                                <td>
                                                    <span className="table-company-chip">
                                                        <CompanyLogo name={bm.company} size={14} />
                                                        <span>{bm.company}</span>
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={`diff-badge ${(bm.difficulty || 'medium').toLowerCase()}`}>
                                                        {bm.difficulty}
                                                    </span>
                                                </td>
                                                <td><span className="cat-badge">{bm.category}</span></td>
                                                <td className="actions-cell">
                                                    <button
                                                        type="button"
                                                        className="table-action-btn solve-act-btn"
                                                        onClick={() => handleOpenQuestion(bm)}
                                                        disabled={Boolean(openingQuestionId)}
                                                    >
                                                        {openingQuestionId === bm._id ? 'Opening...' : 'Solve'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="table-action-btn remove-act-btn"
                                                        onClick={() => handleRemoveBookmark(bm._id)}
                                                        title="Remove from bookmarks"
                                                    >
                                                        Remove
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    )}

                    {activeTab === 'reports' && (
                        (trackerData?.mockTestReports || []).length === 0 ? (
                            <div className="empty-activity-state">
                                <p>No mock test reports yet. Take a Round Mock Test above or launch the Full Simulation to generate your diagnostic assessment!</p>
                            </div>
                        ) : (
                            <div className="reports-cards-grid">
                                {(trackerData?.mockTestReports || []).map((rep, idx) => (
                                    <div key={idx} className={`past-report-card ${rep.passed ? 'passed' : 'needs-work'}`}>
                                        <div className="past-report-head">
                                            <div>
                                                <span className={`report-round-tag ${rep.isComprehensive ? 'comp' : 'round'}`}>
                                                    {rep.isComprehensive ? 'Full Campus Drive Simulation' : `Round ${rep.roundNumber}`}
                                                </span>
                                                <h4 className="past-report-title">{rep.roundTitle}</h4>
                                            </div>
                                            <div className="past-report-score">
                                                <span className="score-val">{rep.score == null ? '—' : `${rep.score}%`}</span>
                                                <span className={`score-sub ${rep.passed ? 'pass' : 'fail'}`}>
                                                    {rep.passed ? 'Passed' : rep.score == null ? 'Self-review only' : 'Needs Practice'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="past-report-zones">
                                            <div className="zone-mini-col">
                                                <span className="zone-mini-lbl">🟢 Strong:</span>
                                                <div className="zone-mini-tags">
                                                    {(rep.strongZones || []).slice(0, 3).map((z, zIdx) => (
                                                        <span key={zIdx} className="mini-tag strong">{z}</span>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="zone-mini-col">
                                                <span className="zone-mini-lbl">🔴 Weak:</span>
                                                <div className="zone-mini-tags">
                                                    {(rep.weakZones || []).slice(0, 3).map((z, zIdx) => (
                                                        <span key={zIdx} className="mini-tag weak">{z}</span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="past-report-foot">
                                            <span className="rep-date">
                                                {new Date(rep.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                            </span>
                                            <button
                                                type="button"
                                                className="retake-test-btn"
                                                onClick={() => handleOpenMockTest(rep.roundNumber, rep.roundTitle, rep.isComprehensive)}
                                            >
                                                <span>Retake Assessment</span>
                                                <ArrowRightIcon size={12} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )
                    )}
                </div>
            </div>

            {/* COMPANY ONBOARDING / RECALIBRATION MODAL */}
            <CompanyOnboardingModal
                isOpen={onboardingModalOpen}
                onClose={() => setOnboardingModalOpen(false)}
                onComplete={() => {
                    setOnboardingModalOpen(false);
                    refreshTracker();
                }}
            />

            {/* MOCK ASSESSMENT MODAL */}
            {/* Mounted only while open, so every opening starts a fresh assessment session */}
            {mockModal.isOpen && (
                <MockAssessmentModal
                    company={mockModal.company}
                    roundNumber={mockModal.roundNumber}
                    roundTitle={mockModal.roundTitle}
                    isComprehensive={mockModal.isComprehensive}
                    onClose={handleCloseMockTest}
                    onSolveQuestion={handleOpenQuestion}
                    onTestCompleted={handleTestCompleted}
                />
            )}
        </div>
    );
}

export default Tracker;
