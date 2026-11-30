// Steep: the "Steep on it" study card (spec §5). A native <dialog>, so Esc and focus are handled by the browser.
(function (root) {
  'use strict';
  const P = () => root.Steep.progress;
  const U = () => root.Steep.util;
  let onCloseCb = null;
  let returnFocus = null;

  const $ = (sel) => document.querySelector(sel);

  function open(word, { onClose } = {}) {
    const e = root.WORDS.find((x) => x.word === word);
    if (!e) return;
    const dlg = $('#study');
    onCloseCb = onClose || null;
    returnFocus = document.activeElement;
    const s = P().stats(word);

    $('#study-word').textContent = e.word;
    $('#study-pos').textContent = e.pos;
    $('#study-misses').textContent = s.misses ? `missed ${s.misses}×` : 'not missed yet';
    $('#study-def').textContent = e.definition;
    const label = { new: 'New', learning: 'Learning', trouble: 'Trouble word', familiar: 'Familiar' }[P().status(word)];
    $('#study-stats').textContent = `${label}. ${root.Steep.bank ? root.Steep.bank.recordText(word) : ''}`;
    $('#study-sentences').innerHTML = e.sentences.map((x) => `<li>${U().highlightSentence(x)}</li>`).join('');
    $('#study-syn').innerHTML = pills(e.synonyms);
    $('#study-ant').innerHTML = pills(e.antonyms);
    $('#study-hook').textContent = e.hook;
    $('#study-once').hidden = !e.onceMeant;
    $('#study-once-text').textContent = e.onceMeant || '';

    const alt = $('#study-alt');
    alt.hidden = !(e.altSenses && e.altSenses.length);
    $('#study-alt-list').innerHTML = (e.altSenses || []).map((a) => `
      <li><p class="alt-def">${a.pos && a.pos !== e.pos ? `<span class="alt-pos">${U().esc(a.pos)}</span> ` : ''}${U().esc(a.definition)}</p>
      <p class="alt-sentence">${U().highlightSentence(a.sentence)}</p></li>`).join('');

    renderCheck(e);
    renderEase(e);

    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    dlg.querySelector('.study-body').scrollTop = 0;
    $('#study-close').focus();
  }

  function pills(list) {
    return list.length ? list.map((x) => `<li class="pill">${U().esc(x)}</li>`).join('') : '<li class="pill is-empty">none listed</li>';
  }

  // Quick check: pick the sentence that uses the word correctly.
  function renderCheck(e) {
    const opts = [{ text: e.check.right, ok: true }, { text: e.check.wrong, ok: false }];
    if (Math.random() < 0.5) opts.reverse();
    const box = $('#study-check-options');
    const result = $('#study-check-result');
    result.textContent = '';
    result.className = 'check-result';
    box.innerHTML = '';
    opts.forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'check-option';
      b.innerHTML = `<span class="check-mark" aria-hidden="true"></span><span>${U().highlightSentence(o.text)}</span>`;
      b.addEventListener('click', () => {
        box.querySelectorAll('button').forEach((x, i) => {
          x.disabled = true;
          const isRight = opts[i].ok;
          x.classList.add(isRight ? 'is-correct' : 'is-wrong');
          x.querySelector('.check-mark').innerHTML = U().icon(isRight ? 'check' : 'cross');
        });
        result.className = `check-result ${o.ok ? 'is-correct' : 'is-wrong'}`;
        result.textContent = o.ok
          ? 'Right. That sentence uses it correctly.'
          : 'Not quite. The other sentence uses it correctly; this one misuses the meaning.';
      });
      box.appendChild(b);
    });
  }

  function renderEase(e) {
    const s = P().peek(e.word);
    const b = $('#study-ease');
    b.hidden = !(s && s.tooEasy);
    b.onclick = () => {
      P().setTooEasy(e.word, false);
      b.hidden = true;
    };
  }

  function close() {
    const dlg = $('#study');
    if (dlg.open) dlg.close();
  }

  function handleClosed() {
    const cb = onCloseCb;
    const back = returnFocus;
    onCloseCb = null;
    // Run after the browser's own focus restore for <dialog>.
    setTimeout(() => {
      if (cb) cb();
      else if (back && document.contains(back)) back.focus();
    }, 0);
  }

  function init() {
    const dlg = $('#study');
    $('#study-done').addEventListener('click', close);
    $('#study-close').addEventListener('click', close);
    dlg.addEventListener('close', handleClosed);
    // Click on the backdrop closes too.
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg) close(); });
  }

  root.Steep = root.Steep || {};
  root.Steep.learn = { open, close, init, get isOpen() { return !!document.querySelector('#study')?.open; } };
})(typeof window !== 'undefined' ? window : globalThis);
