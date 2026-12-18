const COMMENT_CONTAINERS = [
  'form',
  'slash-command-expander',
  '.js-previewable-comment-form',
  '[role="form"]',
  '[data-testid="comment-composer"]',
  '[data-testid="markdown-editor-comment-composer"]',
  '[class*="MarkdownEditor-module"]',
  '[class*="ReviewMenuButton-module"]',
  // PR descriptions on the Overview tab have neither a form nor a slash-command-expander.
  'fieldset:has([data-testid="markdown-editor-footer"])',
].join(', ');

export function isCommentField(element) {
  return Boolean(element.closest(COMMENT_CONTAINERS));
}
