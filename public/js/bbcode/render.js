// Safe, CSP-strict DOM renderer for parsed F-List BBCode AST.
// Uses zero innerHTML and zero inline styles; authentic F-List interactive [spoiler] and [collapse].

import { STUDIO_LIMITS } from './spec.js';

const FLIST_SITE = 'https://www.f-list.net';
const FLIST_STATIC = 'https://static.f-list.net';

function isSafeHref(url) {
  return /^(https?|ftps?|irc):\/\//i.test(String(url || ''));
}

function createOfflineMediaBadge(doc, kind, label) {
  const badge = doc.createElement('span');
  badge.className = `fl-media-badge fl-media-${kind}`;
  badge.title = `${kind === 'icon' ? 'Avatar' : 'Eicon'}: ${label} (enable Live Avatars/Eicons to load from static.f-list.net)`;

  const tagEl = doc.createElement('span');
  tagEl.className = 'fl-media-kind';
  tagEl.textContent = kind === 'icon' ? 'ICON' : 'EICON';

  const nameEl = doc.createElement('span');
  nameEl.className = 'fl-media-name';
  nameEl.textContent = label;

  badge.appendChild(tagEl);
  badge.appendChild(nameEl);
  return badge;
}

function renderNode(doc, node, options) {
  if (node.type === 'text') {
    return doc.createTextNode(node.value);
  }

  const tag = node.tag;

  const renderChildrenInto = (el) => {
    for (const child of node.children || []) {
      const rendered = renderNode(doc, child, options);
      if (rendered) el.appendChild(rendered);
    }
    return el;
  };

  switch (tag) {
    case 'b':
      return renderChildrenInto(doc.createElement('strong'));
    case 'i':
      return renderChildrenInto(doc.createElement('em'));
    case 'u':
      return renderChildrenInto(doc.createElement('u'));
    case 's':
      return renderChildrenInto(doc.createElement('del'));
    case 'sub':
      return renderChildrenInto(doc.createElement('sub'));
    case 'sup':
      return renderChildrenInto(doc.createElement('sup'));
    case 'noparse': {
      const span = doc.createElement('span');
      span.className = 'fl-noparse';
      return renderChildrenInto(span);
    }
    case 'color': {
      const span = doc.createElement('span');
      span.className = `${node.color}Text`;
      return renderChildrenInto(span);
    }
    case 'big': {
      const span = doc.createElement('span');
      span.className = 'bigText';
      return renderChildrenInto(span);
    }
    case 'small': {
      const span = doc.createElement('span');
      span.className = 'smallText';
      return renderChildrenInto(span);
    }
    case 'heading': {
      const h2 = doc.createElement('h2');
      h2.className = 'fl-heading';
      return renderChildrenInto(h2);
    }
    case 'left': {
      const span = doc.createElement('span');
      span.className = 'leftText';
      return renderChildrenInto(span);
    }
    case 'center': {
      const span = doc.createElement('span');
      span.className = 'centerText';
      return renderChildrenInto(span);
    }
    case 'right': {
      const span = doc.createElement('span');
      span.className = 'rightText';
      return renderChildrenInto(span);
    }
    case 'justify': {
      const span = doc.createElement('span');
      span.className = 'justifyText';
      return renderChildrenInto(span);
    }
    case 'indent': {
      const div = doc.createElement('div');
      div.className = 'indentText';
      return renderChildrenInto(div);
    }
    case 'hr':
      return doc.createElement('hr');
    case 'quote': {
      const bq = doc.createElement('blockquote');
      bq.className = 'fl-quote';
      const header = doc.createElement('div');
      header.className = 'quoteHeader';
      header.textContent = 'Quote:';
      bq.appendChild(header);
      const body = doc.createElement('div');
      body.className = 'quoteBody';
      renderChildrenInto(body);
      bq.appendChild(body);
      return bq;
    }
    case 'row': {
      const div = doc.createElement('div');
      div.className = 'fl-row';
      return renderChildrenInto(div);
    }
    case 'col': {
      const div = doc.createElement('div');
      div.className = `fl-col fl-col-${node.colSize || 'auto'}`;
      return renderChildrenInto(div);
    }
    case 'spoiler': {
      const wrapper = doc.createElement('span');
      wrapper.className = 'fl-spoiler';

      const revealBtn = doc.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'fl-spoiler-trigger';
      revealBtn.textContent = '[click to show spoiler]';
      revealBtn.setAttribute('aria-expanded', 'false');

      const revealed = doc.createElement('span');
      revealed.className = 'fl-spoiler-content';
      revealed.hidden = true;
      renderChildrenInto(revealed);

      const hideBtn = doc.createElement('button');
      hideBtn.type = 'button';
      hideBtn.className = 'fl-spoiler-hide';
      hideBtn.textContent = '[hide]';
      hideBtn.title = 'Re-hide spoiler';
      revealed.appendChild(doc.createTextNode(' '));
      revealed.appendChild(hideBtn);

      revealBtn.addEventListener('click', () => {
        revealBtn.hidden = true;
        revealBtn.setAttribute('aria-expanded', 'true');
        revealed.hidden = false;
      });

      hideBtn.addEventListener('click', () => {
        revealed.hidden = true;
        revealBtn.hidden = false;
        revealBtn.setAttribute('aria-expanded', 'false');
      });

      wrapper.appendChild(revealBtn);
      wrapper.appendChild(revealed);
      return wrapper;
    }
    case 'collapse': {
      const card = doc.createElement('div');
      card.className = 'bbcode-collapse';

      const header = doc.createElement('button');
      header.type = 'button';
      header.className = 'bbcode-collapse-header';
      header.setAttribute('aria-expanded', 'false');

      const chevron = doc.createElement('span');
      chevron.className = 'bbcode-collapse-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.textContent = '▸';

      const titleSpan = doc.createElement('span');
      titleSpan.className = 'bbcode-collapse-title';
      titleSpan.textContent = node.title || '';

      header.appendChild(chevron);
      header.appendChild(titleSpan);

      const bodyWrap = doc.createElement('div');
      bodyWrap.className = 'bbcode-collapse-body';

      const inner = doc.createElement('div');
      inner.className = 'bbcode-collapse-inner';
      renderChildrenInto(inner);
      bodyWrap.appendChild(inner);

      header.addEventListener('click', () => {
        const nextOpen = !card.classList.contains('is-open');
        card.classList.toggle('is-open', nextOpen);
        header.setAttribute('aria-expanded', String(nextOpen));
      });

      card.appendChild(header);
      card.appendChild(bodyWrap);
      return card;
    }
    case 'url': {
      const span = doc.createElement('span');
      span.className = 'fl-url-wrap';
      if (node.invalid || !isSafeHref(node.href)) {
        span.className = 'fl-url-bad';
        span.textContent = node.display;
        return span;
      }

      const icon = doc.createElement('span');
      icon.className = 'fl-link-glyph';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '🔗';
      span.appendChild(icon);

      const a = doc.createElement('a');
      a.href = node.href;
      a.target = '_blank';
      a.rel = 'nofollow noreferrer noopener';
      a.className = 'user-link';
      a.title = node.href;
      a.textContent = node.display;
      span.appendChild(a);

      if (node.domain) {
        const dom = doc.createElement('span');
        dom.className = 'link-domain';
        dom.textContent = ` [${node.domain}]`;
        span.appendChild(dom);
      }
      return span;
    }
    case 'user': {
      const a = doc.createElement('a');
      a.href = `${FLIST_SITE}/c/${encodeURIComponent(node.value)}`;
      a.target = '_blank';
      a.rel = 'nofollow noreferrer noopener';
      a.className = 'character-link';
      a.textContent = node.value;
      return a;
    }
    case 'icon': {
      const a = doc.createElement('a');
      a.href = `${FLIST_SITE}/c/${encodeURIComponent(node.value)}`;
      a.target = '_blank';
      a.rel = 'nofollow noreferrer noopener';
      a.className = 'character-icon-link';
      a.title = node.value;

      if (options.liveMedia) {
        if (options.imagesLeft <= 0) {
          return doc.createTextNode(`[icon]${node.value}[/icon]`);
        }
        options.imagesLeft -= 1;
        const img = doc.createElement('img');
        img.src = `${FLIST_STATIC}/images/avatar/${encodeURIComponent(node.value.toLowerCase())}.png`;
        img.alt = node.value;
        img.title = node.value;
        img.className = 'character-avatar icon';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {
          img.replaceWith(createOfflineMediaBadge(doc, 'icon', node.value));
        });
        a.appendChild(img);
      } else {
        a.appendChild(createOfflineMediaBadge(doc, 'icon', node.value));
      }
      return a;
    }
    case 'eicon': {
      if (options.liveMedia) {
        if (options.imagesLeft <= 0) {
          return doc.createTextNode(`[eicon]${node.value}[/eicon]`);
        }
        options.imagesLeft -= 1;
        const img = doc.createElement('img');
        const ext = options.animateEicons === false ? 'png' : 'gif';
        img.src = `${FLIST_STATIC}/images/eicon/${encodeURIComponent(node.value.toLowerCase())}.${ext}`;
        img.alt = node.value;
        img.title = `[eicon]${node.value}[/eicon]`;
        img.className = 'character-avatar icon';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {
          img.replaceWith(createOfflineMediaBadge(doc, 'eicon', node.value));
        });
        return img;
      }
      return createOfflineMediaBadge(doc, 'eicon', node.value);
    }
    case 'img': {
      const badge = doc.createElement('span');
      badge.className = 'fl-inline-img-badge';
      badge.textContent = `[Inline Image #${node.inlineId}${node.alt ? `: ${node.alt}` : ''}]`;
      badge.title = 'F-List profile inline images resolve using your private profile inline metadata on F-List.';
      return badge;
    }
    case 'channel': {
      const span = doc.createElement('span');
      span.className = 'fl-channel-tag';
      span.title = `F-Chat public channel: ${node.label}`;
      const hash = doc.createElement('span');
      hash.className = 'fl-channel-prefix';
      hash.setAttribute('aria-hidden', 'true');
      hash.textContent = '# ';
      span.appendChild(hash);
      span.appendChild(doc.createTextNode(node.label));
      return span;
    }
    case 'session': {
      const span = doc.createElement('span');
      span.className = 'fl-channel-tag fl-session-tag';
      span.title = `F-Chat private room (${node.channelId})`;
      const lock = doc.createElement('span');
      lock.className = 'fl-channel-prefix';
      lock.setAttribute('aria-hidden', 'true');
      lock.textContent = '🔒 ';
      span.appendChild(lock);
      span.appendChild(doc.createTextNode(node.label));
      return span;
    }
    default:
      return doc.createTextNode('');
  }
}

export function renderAstToFragment(ast, options = {}) {
  const doc = options.document || document;
  const renderOptions = { ...options, imagesLeft: STUDIO_LIMITS.livePreviewImages };
  const root = doc.createElement('span');
  root.className = 'bbcode';
  for (const child of ast.children || []) {
    const rendered = renderNode(doc, child, renderOptions);
    if (rendered) root.appendChild(rendered);
  }
  return root;
}
