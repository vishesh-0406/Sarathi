/*
 * Code editor (Monaco) themes shared by the IDE and the mock test.
 * Colours mirror the design tokens in index.css, because Monaco cannot read CSS variables.
 * Dark: --bg-surface #17181b, --bg-surface-elevated #1d1f23, --border-color #2a2c31, --accent #7c96f6.
 * Light: --bg-surface #ffffff, --bg-primary #f7f7f8, --border-color #e4e4e8, --accent #2f5bd8.
 */
const EDITOR_THEMES = {
    'sarathi-dark': {
        base: 'vs-dark',
        inherit: true,
        rules: [],
        colors: {
            'editor.background': '#17181b',
            'editor.foreground': '#ececef',
            'editorGutter.background': '#17181b',
            'editor.lineHighlightBackground': '#1d1f23',
            'editor.lineHighlightBorder': '#1d1f23',
            'editorLineNumber.foreground': '#4a4e57',
            'editorLineNumber.activeForeground': '#b0b3ba',
            'editorCursor.foreground': '#ececef',
            'editor.selectionBackground': '#7c96f640',
            'editor.inactiveSelectionBackground': '#7c96f624',
            'editor.wordHighlightBackground': '#7c96f61f',
            'editor.wordHighlightStrongBackground': '#7c96f62e',
            'editorBracketMatch.background': '#7c96f62a',
            'editorBracketMatch.border': '#3a3d44',
            'editorIndentGuide.background': '#22242a',
            'editorIndentGuide.activeBackground': '#3a3d44',
            'editorIndentGuide.background1': '#22242a',
            'editorIndentGuide.activeBackground1': '#3a3d44',
            'editorWidget.background': '#1d1f23',
            'editorWidget.border': '#2a2c31',
            'editorSuggestWidget.background': '#1d1f23',
            'editorSuggestWidget.border': '#2a2c31',
            'editorSuggestWidget.selectedBackground': '#22242a',
            'editorHoverWidget.background': '#1d1f23',
            'editorHoverWidget.border': '#2a2c31',
            'editorOverviewRuler.border': '#17181b',
            'scrollbar.shadow': '#00000000',
            'scrollbarSlider.background': '#2a2c31b3',
            'scrollbarSlider.hoverBackground': '#3a3d44',
            'scrollbarSlider.activeBackground': '#4a4e57'
        }
    },
    'sarathi-light': {
        base: 'vs',
        inherit: true,
        rules: [],
        colors: {
            'editor.background': '#ffffff',
            'editor.foreground': '#16171a',
            'editorGutter.background': '#ffffff',
            'editor.lineHighlightBackground': '#f7f7f8',
            'editor.lineHighlightBorder': '#f7f7f8',
            'editorLineNumber.foreground': '#b9bbc2',
            'editorLineNumber.activeForeground': '#45474f',
            'editorCursor.foreground': '#16171a',
            'editor.selectionBackground': '#2f5bd82e',
            'editor.inactiveSelectionBackground': '#2f5bd81a',
            'editor.wordHighlightBackground': '#2f5bd814',
            'editor.wordHighlightStrongBackground': '#2f5bd821',
            'editorBracketMatch.background': '#2f5bd81a',
            'editorBracketMatch.border': '#cfd0d6',
            'editorIndentGuide.background': '#ececef',
            'editorIndentGuide.activeBackground': '#cfd0d6',
            'editorIndentGuide.background1': '#ececef',
            'editorIndentGuide.activeBackground1': '#cfd0d6',
            'editorWidget.background': '#ffffff',
            'editorWidget.border': '#e4e4e8',
            'editorSuggestWidget.background': '#ffffff',
            'editorSuggestWidget.border': '#e4e4e8',
            'editorSuggestWidget.selectedBackground': '#ececef',
            'editorHoverWidget.background': '#ffffff',
            'editorHoverWidget.border': '#e4e4e8',
            'editorOverviewRuler.border': '#ffffff',
            'scrollbar.shadow': '#00000000',
            'scrollbarSlider.background': '#e4e4e8b3',
            'scrollbarSlider.hoverBackground': '#cfd0d6',
            'scrollbarSlider.activeBackground': '#b9bbc2'
        }
    }
};

// Registers both editor themes before Monaco creates an editor (re-registering is harmless)
export function defineEditorThemes(monaco) {
    Object.entries(EDITOR_THEMES).forEach(([name, data]) => monaco.editor.defineTheme(name, data));
}

// Monaco theme name for the app theme
export const editorThemeFor = (appTheme) => (appTheme === 'dark' ? 'sarathi-dark' : 'sarathi-light');
