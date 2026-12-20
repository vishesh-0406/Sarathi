import { ChatIcon, LinkedInIcon, XTwitterIcon, ExternalLinkIcon } from './Icons';
import { getSourceLinkLabel, getSourcePlatform } from '../utils/source';

const PLATFORM_ICONS = {
    reddit: ChatIcon,
    linkedin: LinkedInIcon,
    x: XTwitterIcon,
    web: ChatIcon
};

const PLATFORM_CLASSES = {
    reddit: 'reddit-link',
    linkedin: 'linkedin-link',
    x: 'twitter-link',
    web: ''
};

/**
 * Clickable external link to a question's original post (with external arrow and hover underline).
 * When sourceStatus === 'archived_removed', labels it honestly as captured while live.
 */
function SourceLink({
    url,
    sourceName,
    sourceStatus,
    year,
    className = 'source-link',
    withPlatformClass = false,
    style
}) {
    if (!url) return null;

    const platform = getSourcePlatform(url);
    const label = getSourceLinkLabel(url, sourceStatus, sourceName);
    const Icon = PLATFORM_ICONS[platform];
    const classes = [
        className,
        'source-external-link',
        sourceStatus === 'archived_removed' ? 'is-archived-source' : '',
        withPlatformClass ? PLATFORM_CLASSES[platform] : ''
    ].filter(Boolean).join(' ');

    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={classes}
            title={sourceStatus === 'archived_removed'
                ? 'Question was extracted while the post was live; body was later removed on Reddit (click to open thread)'
                : `Open ${sourceName || 'original post'} in new tab`}
            style={style}
        >
            <Icon size={13} />
            <span>{label}{year && sourceStatus !== 'archived_removed' ? ` (${year})` : ''}</span>
            <ExternalLinkIcon size={11} />
        </a>
    );
}

export default SourceLink;
