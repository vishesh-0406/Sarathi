import { useId, useState } from 'react';
import SourceLink from './SourceLink';
import { ChatIcon, ChevronDownIcon, ExternalLinkIcon } from './Icons';
import { formatPostDate, getReportCount, getSources } from '../utils/questions';
import './RealData.css';

/**
 * Source attribution for a question.
 * - Single post: clickable external link showing the subreddit / sourceStatus label + external arrow.
 * - Merged posts: interactive toggle + popover/list of every contributing post link.
 * - No URL fallback: neutral text label so broken links are never invented.
 */
function SourceList({ question, className = 'source-link', withPlatformClass = false, style, fallbackLabel }) {
    const [open, setOpen] = useState(false);
    const listId = useId();
    const sources = getSources(question);
    const reportCount = getReportCount(question);
    const sourceName = question?.source || fallbackLabel;
    const sourceStatus = question?.sourceStatus;

    if (sources.length === 0) {
        if (!sourceName) return null;
        return <span className="source-static-fallback">Source: {sourceName}</span>;
    }

    if (sources.length === 1) {
        return (
            <span className="source-list single">
                {reportCount > 1 && <span className="source-list-count">Reported in {reportCount} posts ·</span>}
                <SourceLink
                    url={sources[0].url}
                    sourceName={sourceName}
                    sourceStatus={sourceStatus}
                    year={question?.year}
                    className={className}
                    withPlatformClass={withPlatformClass}
                    style={style}
                />
            </span>
        );
    }

    return (
        <span className="source-list multi">
            <button
                type="button"
                className={`source-list-toggle ${sourceStatus === 'archived_removed' ? 'is-archived-source' : ''}`}
                onClick={() => setOpen(prev => !prev)}
                aria-expanded={open}
                aria-controls={listId}
                title={sourceStatus === 'archived_removed'
                    ? 'Captured while live; upstream post body was later removed'
                    : 'View all source posts'}
            >
                <ChatIcon size={13} />
                <span>
                    {sourceStatus === 'archived_removed'
                        ? `Captured while live (${reportCount} posts)`
                        : `${sourceName ? `Source: ${sourceName} · ` : ''}${reportCount} posts`}
                </span>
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
