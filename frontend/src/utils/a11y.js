/**
 * Keyboard handler for non-button elements that act as buttons (role="button"):
 * activates on Enter and Space like a native button.
 */
export function onActivateKey(handler) {
    return (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            handler(event);
        }
    };
}
