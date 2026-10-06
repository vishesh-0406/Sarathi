// Shared helpers for multiple-choice questions whose options look like "A) 24 days".

// A leading option letter followed by ")", "." or ":" e.g. "A) 24", "(b). text", "C: text"
const OPTION_PREFIX = /^\s*\(?([A-Ha-h])\s*[).:]\s*/;

/** Letter for an option: its own "A)" prefix if it has one, otherwise derived from its position. */
export function getOptionLetter(option, index) {
    const match = String(option ?? '').match(OPTION_PREFIX);
    return match ? match[1].toUpperCase() : String.fromCharCode(65 + index);
}

/** Option text without its "A)" style prefix. */
export function getOptionText(option) {
    const raw = String(option ?? '');
    const stripped = raw.replace(OPTION_PREFIX, '').trim();
    return stripped || raw.trim();
}

/** Normalizes a stored answer such as "B", "b", "B) 28 days" or "Option B" to "B" ('' when unknown). */
export function normalizeOptionLetter(value) {
    const s = String(value ?? '').trim();
    const match = s.match(/^(?:option\s*)?\(?([A-Ha-h])(?=$|[\s).:])/i);
    return match ? match[1].toUpperCase() : '';
}

/** True when the given option letter matches the question's correctOption. */
export function isCorrectOption(letter, correctOption) {
    const correct = normalizeOptionLetter(correctOption);
    return Boolean(correct) && normalizeOptionLetter(letter) === correct;
}

/** Options of a question mapped to { letter, text, raw }. */
export function getOptions(question) {
    return (question?.options || []).map((raw, index) => ({
        letter: getOptionLetter(raw, index),
        text: getOptionText(raw),
        raw
    }));
}
