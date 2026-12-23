const MARKDOWN_EDITORS = [
  'slash-command-expander',
  '.js-previewable-comment-form',
  '#review-changes-modal',
  '[data-testid="comment-composer"]',
  '[data-testid="markdown-editor-comment-composer"]',
  '[class*="MarkdownEditor-module"]',
  '[class*="ReviewMenuButton-module"]',
  // PR descriptions on the Overview tab have neither a form nor a slash-command-expander.
  'fieldset:has([data-testid="markdown-editor-footer"])',
].join(', ');

const COMMENT_INPUTS = [
  '.js-comment-field',
  'textarea[aria-labelledby="comment-composer-heading"]',
  '[name="issue[body]"]',
  '[name="pull_request[body]"]',
  '[name="comment[body]"]',
  '[name="discussion[body]"]',
].join(', ');

export const TEXTAREA_SELECTORS = `${COMMENT_INPUTS}, textarea, [role="textbox"]`;

export function isCommentField(element) {
  return Boolean(element.closest(`form, [role="form"], ${MARKDOWN_EDITORS}`));
}

export function isMarkdownField(element) {
  return element.matches(COMMENT_INPUTS) ||
    Boolean(element.closest(MARKDOWN_EDITORS)) ||
    element.closest('.ghg-has-gif-field')?.querySelector(TEXTAREA_SELECTORS) === element;
}
