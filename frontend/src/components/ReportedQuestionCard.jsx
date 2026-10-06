import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import { CalendarIcon } from './Icons';
import { getDetailLevelLabel, getHiringTypeLabel, getReportCount } from '../utils/questions';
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
                {question.round && <span className="reported-chip">{question.round}</span>}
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
                <span className="reported-count">
                    {/* SourceList shows "Reported in N posts" itself when there are several */}
                    {[reportCount <= 1 ? 'Reported in 1 post' : null, question.source].filter(Boolean).join(' · ')}
                </span>
                <SourceList question={question} withPlatformClass />
            </div>
        </article>
    );
}

export default ReportedQuestionCard;
