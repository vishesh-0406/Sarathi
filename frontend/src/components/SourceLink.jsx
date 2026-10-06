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
 * External link to a question's source. Search-result URLs are labelled
 * "Search related discussions" so they are never presented as the original post.
 */
function SourceLink({ url, className = 'source-link', withPlatformClass = false, style }) {
    if (!url) return null;

    const platform = getSourcePlatform(url);
    const label = getSourceLinkLabel(url);
    const Icon = PLATFORM_ICONS[platform];
    const classes = [className, withPlatformClass ? PLATFORM_CLASSES[platform] : ''].filter(Boolean).join(' ');

    return (
        <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={classes}
            title={label}
            style={style}
        >
            <Icon size={13} /> {label} <ExternalLinkIcon size={11} />
        </a>
    );
}

export default SourceLink;
