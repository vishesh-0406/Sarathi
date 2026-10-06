import { DocumentIcon } from './Icons';
import { noReportsMessage } from '../utils/questions';
import './RealData.css';

/**
 * Friendly empty state. With no `message`, explains that the company has no reviewed
 * Reddit reports yet (Sarathi never fills the gap with invented questions).
 */
function EmptyState({ company, what, title, message, children, compact = false }) {
    return (
        <div className={`real-empty-state ${compact ? 'compact' : ''}`} role="status">
            <span className="real-empty-icon" aria-hidden="true"><DocumentIcon size={compact ? 18 : 22} /></span>
            <div className="real-empty-body">
                {title && <strong className="real-empty-title">{title}</strong>}
                <p>{message || noReportsMessage(company, what)}</p>
                {children}
            </div>
        </div>
    );
}

export default EmptyState;
