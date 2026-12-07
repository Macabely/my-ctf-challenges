import {marked} from 'marked';
import {highlightCodeBlocks} from './syntax-highlight';

marked.setOptions({gfm: true, breaks: true});

const BLOCKED_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'BASE',
  'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA',
]);

const BLOCKED_ATTRIBUTES = new Set(['tabindex', 'autofocus', 'contenteditable']);

function sanitize(root: ParentNode): void {
  for (const element of Array.from(root.querySelectorAll('*'))) {
    if (BLOCKED_TAGS.has(element.tagName)) {
      element.remove();
      continue;
    }

    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      if (
        name.startsWith('on') ||
        BLOCKED_ATTRIBUTES.has(name) ||
        ((name === 'href' || name === 'src') && value.startsWith('javascript:'))
      ) {
        element.removeAttribute(attribute.name);
      }
    }
  }
}

export function renderMarkdown(markdown: string): DocumentFragment {
  const template = document.createElement('template');
  template.innerHTML = marked.parse(markdown, {async: false});
  sanitize(template.content);
  highlightCodeBlocks(template.content);

  return template.content;
}
