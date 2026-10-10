import { useId, useState } from 'react';
import SourceLink from './SourceLink';
import { ChatIcon, ChevronDownIcon, ExternalLinkIcon } from './Icons';
import { formatPostDate, getReportCount, getSources } from '../utils/questions';
import './RealData.css';

/**
 * Source attribution for a question. One source renders the usual "View original post on Reddit"
 * link; several sources render "Reported in N posts" with an expandable list of every post.
 */
function SourceList({ question, className = 'source-link', withPlatformClass = false, style }) {
    const [open, setOpen] = useState(false);
    const listId = useId();
    const sources = getSources(question);
    const reportCount = getReportCount(question);

    if (sources.length === 0) return null;

    if (sources.length === 1) {
        return (
            <span className="source-list single">
                {reportCount > 1 && <span className="source-list-count">Reported in {reportCount} posts ·</span>}
                <SourceLink url={sources[0].url} className={className} withPlatformClass={withPlatformClass} style={style} />
            </span>
        );
    }

    return (
        <span className="source-list multi">
            <button
                type="button"
                className="source-list-toggle"
                onClick={() => setOpen(prev => !prev)}
                aria-expanded={open}
                aria-controls={listId}
            >
                <ChatIcon size={13} /> Reported in {reportCount} posts
                <span className={`source-list-chevron ${open ? 'open' : ''}`} aria-hidden="true"><ChevronDownIcon size={12} /></span>
            </button>
            {open && (
                <ul className="source-list-items" id={listId}>
                    {sources.map((s, idx) => {
                        const date = formatPostDate(s.postedAt);
                        return (
                            <li key={`${s.url}-${idx}`}>
                                <a href={s.url} target="_blank" rel="noopener noreferrer">
                                    <span className="source-list-title">{s.postTitle || `Post ${idx + 1} on Reddit`}</span>
                                    <ExternalLinkIcon size={11} />
                                </a>
                                {date && <span className="source-list-date">{date}</span>}
                            </li>
                        );
                    })}
                </ul>
            )}
        </span>
    );
}

export default SourceList;
