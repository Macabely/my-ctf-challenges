import './styles.css';
import 'highlight.js/styles/github-dark.css';
import {renderMarkdown} from './markdown';

const MAX_LENGTH = 60;

const input = document.querySelector<HTMLTextAreaElement>('#markdown-input')!;
const preview = document.querySelector<HTMLElement>('#preview')!;
const characterCount = document.querySelector<HTMLOutputElement>('#character-count')!;
const renderStatus = document.querySelector<HTMLElement>('#render-status')!;

function updateUrl(markdown: string): void {
  const fragment = encodeURIComponent(markdown);
  history.replaceState(null, '', fragment ? `#${fragment}` : location.pathname);
}

function render(markdown: string, updateFragment = false): void {
  characterCount.value = `${markdown.length} / ${MAX_LENGTH}`;

  if (markdown.length > MAX_LENGTH) {
    const extraCharacters = markdown.length - MAX_LENGTH;
    input.setAttribute('aria-invalid', 'true');
    renderStatus.textContent = `Input is ${extraCharacters} ${extraCharacters === 1 ? 'character' : 'characters'} too long.`;
    preview.replaceChildren();
    return;
  }

  input.removeAttribute('aria-invalid');
  renderStatus.textContent = '';
  preview.replaceChildren(renderMarkdown(markdown));

  if (updateFragment) {
    updateUrl(markdown);
  }
}

function initialMarkdown(): string {
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    renderStatus.textContent = 'The URL fragment is not valid encoded text.';
    return '';
  }
}

const markdown = initialMarkdown();
input.value = markdown;
render(markdown);

input.addEventListener('input', () => render(input.value, true));

