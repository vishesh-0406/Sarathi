import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import { CalendarIcon } from './Icons';
import { getDetailLevelLabel, getHiringTypeLabel, getReportCount, getRoundBucket } from '../utils/questions';
import './RealData.css';

/**
 * A question exactly as a candidate reported it, without invented answer options:
 * statement, topic / company / round / year chips, detail level and the source post(s).
 */
function ReportedQuestionCard({ question, headerRight, children, className = '' }) {
    if (!question) return null;
    const detailLabel = getDetailLevelLabel(question);
    const reportCount = getReportCount(question);
    const hiringType = getHiringTypeLabel(question.provenance?.hiringType);
    const role = question.provenance?.role;
    const showTitle = question.title && question.title.trim() !== String(question.problemStatement || '').trim();

    return (
        <article className={`reported-question-card ${className}`}>
            <div className="reported-card-top">
                <span className="reported-kind-pill">Reported question</span>
                {headerRight}
            </div>

            <div className="reported-chip-row">
                {question.topic && <span className="reported-chip topic">{question.topic}</span>}
                {question.company && (
                    <span className="reported-chip">
                        <CompanyLogo name={question.company} size={14} /> {question.company}
                    </span>
                )}
                {(() => {
                    const roundBucket = getRoundBucket(question);
                    const hasDistinctRaw = Boolean(
                        question.round && question.round.trim().toLowerCase() !== roundBucket.toLowerCase()
                    );
                    return (
                        <>
                            <span className="reported-chip">{roundBucket}</span>
                            {hasDistinctRaw && (
                                <span className="reported-chip" title="Exact round reported in the source post">
                                    {question.round}
                                </span>
                            )}
                        </>
                    );
                })()}
                {question.year && (
                    <span className="reported-chip">
                        <CalendarIcon size={12} /> {question.year}
                    </span>
                )}
                {(role || hiringType) && (
                    <span className="reported-chip">{[role, hiringType].filter(Boolean).join(' · ')}</span>
                )}
            </div>

            {showTitle && <h3 className="reported-title">{question.title}</h3>}
            {question.problemStatement && <p className="reported-statement">{question.problemStatement}</p>}

            <p className="reported-note">
                {detailLabel && <strong>{detailLabel}. </strong>}
                Candidates reported this question without answer options, so there is nothing to score —
                solve it on paper and compare with the discussion in the post.
            </p>

            {children}

            <div className="reported-card-footer">
                {reportCount > 1 && <span className="reported-count">Merged provenance</span>}
                <SourceList question={question} withPlatformClass fallbackLabel={question.source || 'Reddit'} />
            </div>
        </article>
    );
}

export default ReportedQuestionCard;
