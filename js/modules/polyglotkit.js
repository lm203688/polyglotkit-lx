/* PolyglotKit business module: AI translation and language workbench.
   Flow: paste or import text -> keep it on your device -> apply your terminology pairs locally,
   or use a bring-your-own-key model to translate, check terminology consistency and proofread
   -> save the result locally -> export (Pro).
   Free: unlimited manual term pairs and local history, up to ~20 AI runs per month (soft limit).
   Pro: unlimited AI runs + export. Translations are machine-generated and informational only;
   PolyglotKit is not a professional, certified, or legal translation service.
   Factory module contract: MODULE = { id, title, order, init(ctx), render(el) }. */
import { makeLimit } from './limit.js';

export const MODULE = {
  id: 'polyglotkit',
  title: 'Translate',
  order: 70,
  async init(ctx) {
    const api = makePolyglotkit(ctx.config, ctx);
    ctx.polyglotkit = api;
    return api;
  },
  render(el) { el.__api.render(el); }
};

const CAPTION = 'Translations are machine-generated and may contain errors. Review before use.';
const SCOPE = 'PolyglotKit translates the text you paste or import. Output is machine-generated and informational only; it is not a certified, professional, or legal translation and is not a substitute for a qualified human translator.';
const SENSITIVE = 'Translation text can contain business or personal data. Check your provider policy before sending sensitive content.';

function makeMonthLimit(prefix, max) {
  function monthKey() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function getUsage() { try { return parseInt(window.localStorage.getItem(prefix + monthKey()) || '0', 10) || 0; } catch (e) { return 0; } }
  function remaining() { return Math.max(0, max - getUsage()); }
  function recordUsage() { try { window.localStorage.setItem(prefix + monthKey(), String(getUsage() + 1)); } catch (e) {} }
  return { max, getUsage, remaining, recordUsage };
}

export function makePolyglotkit(config, ctx) {
  const cfg = config || {};
  const lk = cfg.polyglotkit || {};
  const maxChars = lk.maxChars || 12000;
  const aiLimit = (ctx && ctx.limit) || makeLimit({ prefix: 'lingokit_ai_', max: 20 });
  const isPro = () => Boolean(ctx && ctx.pro && ctx.pro.isPro && ctx.pro.isPro());
  let source = '';
  let output = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function apiKey() { return (ctx.settings && ctx.settings.getKey) ? ctx.settings.getKey() : ''; }

  /* ---------- data ---------- */
  async function listTerms() { return (await ctx.db.getAll('terms')).sort((a, b) => String(a.src || '').localeCompare(String(b.src || ''))); }
  async function addTerm(rec) {
    const src = String(rec.src || '').trim();
    const dst = String(rec.dst || '').trim();
    if (!src || !dst) return { ok: false, error: 'A term pair needs both a source and a target word.' };
    const id = await ctx.db.add('terms', { src, dst, createdAt: new Date().toISOString() });
    return { ok: true, id };
  }
  async function removeTerm(id) { await ctx.db.remove('terms', id); return { ok: true }; }
  async function listHistory() { return (await ctx.db.getAll('history')).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 30); }
  async function saveHistory(rec) {
    const text = String(rec.source || '').trim();
    if (!text) return { ok: false, error: 'Nothing to save yet.' };
    const id = await ctx.db.add('history', { source: text, target: String(rec.target || '').trim(), note: String(rec.note || '').trim(), createdAt: new Date().toISOString() });
    return { ok: true, id };
  }
  async function deleteHistory(id) { await ctx.db.remove('history', id); return { ok: true }; }

  /* ---------- local terminology consistency (Free, no AI) ---------- */
  function applyTerms(text, terms) {
    let out = String(text || '');
    const used = [];
    (terms || []).forEach((t) => {
      const src = String(t.src || '').trim();
      const dst = String(t.dst || '').trim();
      if (!src || src === dst) return;
      const re = new RegExp(src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const before = out.length;
      out = out.replace(re, dst);
      if (out.length !== before) used.push({ src, dst, hits: (String(text || '').match(re) || []).length });
    });
    return { ok: true, out, used };
  }
  function consistencyReport(text, terms) {
    const found = [];
    (terms || []).forEach((t) => {
      const src = String(t.src || '').trim();
      if (!src) return;
      const re = new RegExp(src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const hits = (String(text || '').match(re) || []).length;
      if (hits) found.push({ src, dst: String(t.dst || '').trim(), hits });
    });
    const missing = [];
    (terms || []).forEach((t) => {
      const src = String(t.src || '').trim();
      if (!src) return;
      const re = new RegExp(src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      if (!(String(text || '').match(re) || []).length) missing.push({ src, dst: String(t.dst || '').trim() });
    });
    return { ok: true, found, missing, checked: (terms || []).length };
  }

  /* ---------- AI (BYOK, no proxy; Pro) ---------- */
  async function aiRun(kind, text, terms, opts) {
    opts = opts || {};
    const body = String(text || '').trim();
    if (!body) return { ok: false, error: 'Paste or import some text first.' };
    if (!isPro() && aiLimit.remaining() === 0) {
      return { ok: false, error: 'Free plan AI runs are used up this month (up to ~' + aiLimit.max + '). Pro removes the limit.' };
    }
    const clip = body.length > maxChars ? body.slice(0, maxChars) + '\n[...truncated]' : body;
    const gloss = (terms || []).map((t) => '- ' + t.src + ' -> ' + t.dst).join('\n');
    const ask = { kind, text: clip, gloss };
    const r = await ctx.gemini.extract(JSON.stringify(ask), { mock: !!opts.mock, apiKey: apiKey(), provider: 'gemini' });
    if (!r.ok) return { ok: false, error: r.error || 'AI request failed.' };
    if (!isPro()) aiLimit.recordUsage();
    return { ok: true, kind, data: r.data, truncated: body.length > maxChars, chars: body.length };
  }
  async function translate(text, opts) { return aiRun('translate', text, await listTerms(), opts); }
  async function checkConsistency(text, opts) { return aiRun('consistency', text, await listTerms(), opts); }
  async function proofread(text, opts) { return aiRun('proofread', text, await listTerms(), opts); }

  /* ---------- export (Pro) ---------- */
  function exportMd(sourceText) {
    if (!isPro()) return { ok: false, error: 'Export is a Pro feature. Upgrade to Pro to export.' };
    const terms = [];
    const lines = ['PolyglotKit translation notes', 'Generated ' + new Date().toISOString(), '', '## Source', '', String(sourceText || '').trim(), '', '## Result', '', String(output || '').trim(), '', CAPTION];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'polyglotkit-notes.md';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { ok: true, file: 'polyglotkit-notes.md', terms };
  }

  /* ---------- UI ---------- */
  async function render(el) {
    const api = el.__api;
    const terms = await listTerms();
    const history = await listHistory();
    const monthLeft = aiLimit.remaining();
    el.innerHTML =
      '<div class="panel"><h2>Text</h2>' +
      '<textarea data-x="body" rows="10" placeholder="Paste text here, or import a .txt file."></textarea>' +
      '<div class="row"><button class="ghost" data-x="import">Import a .txt file</button>' +
      '<button class="ghost" data-x="cleartext">Clear</button></div>' +
      '<input data-x="file" type="file" accept=".txt,.md,text/plain" hidden />' +
      '<p class="muted small" data-x="notice"></p>' +
      '</div>' +
      '<div class="panel"><h2>Terminology pairs</h2>' +
      '<p class="muted small">Add the words you always want translated the same way. Applying pairs is a local operation and does not use AI.</p>' +
      '<div class="grid">' +
      '<label><span>Source word</span><input data-x="tsrc" maxlength="80" placeholder="onboarding" /></label>' +
      '<label><span>Target word</span><input data-x="tdst" maxlength="80" placeholder="onboarding" /></label>' +
      '</div>' +
      '<div class="row"><button class="primary" data-x="addterm">Add term pair</button>' +
      '<button class="ghost" data-x="applyterms">Apply pairs to the text</button></div>' +
      '<div class="list" data-x="terms"></div>' +
      '</div>' +
      '<div class="panel"><h2>Result</h2>' +
      '<textarea data-x="out" rows="10" placeholder="Translated or processed text appears here."></textarea>' +
      '<div class="row"><button class="ghost" data-x="copyout">Copy result</button>' +
      '<button class="ghost" data-x="savehist">Save to history</button>' +
      '<button class="ghost" data-x="export">Export .md (Pro)</button></div>' +
      '<p class="muted small">' + CAPTION + '</p>' +
      '</div>' +
      '<div class="panel"><h2>AI (bring your own key)</h2>' +
      '<label><span>Target language</span><input data-x="lang" maxlength="40" placeholder="English" /></label>' +
      '<p class="muted small">Uses your own Gemini key, sent directly from your browser to the provider. We are not in the middle and we do not store the request. ' + (isPro() ? 'Pro: unlimited AI runs.' : 'Free: up to ~' + aiLimit.max + ' AI runs per month, ' + monthLeft + ' left.') + '</p>' +
      '<div class="row"><button class="primary" data-x="translate">Translate</button>' +
      '<button class="ghost" data-x="consistency">Check terminology consistency</button>' +
      '<button class="ghost" data-x="proofread">Proofread</button>' +
      '<button class="ghost" data-x="demomock">Offline preview</button></div>' +
      '<div data-x="out-ai" class="small"></div>' +
      '<p class="muted small">' + CAPTION + '</p>' +
      '<p class="muted small">' + SCOPE + '</p>' +
      '<p class="muted small">' + SENSITIVE + '</p>' +
      '</div>' +
      '<div class="panel"><h2>History</h2><div class="list" data-x="history"></div>' +
      '<p class="muted small">History stays on your device in IndexedDB. Nothing is uploaded to us.</p>' +
      '</div>';

    function q(s) { return el.querySelector(s); }
    q('[data-x="body"]').value = source;
    q('[data-x="out"]').value = output;

    function renderTerms() {
      const box = q('[data-x="terms"]');
      if (!terms.length) { box.innerHTML = '<p class="muted">No term pairs yet. Add one above to keep terminology consistent.</p>'; return; }
      box.innerHTML = terms.map((t) =>
        '<div class="item"><b>' + esc(t.src) + '</b> &rarr; <b>' + esc(t.dst) + '</b>' +
        '<span class="grow"></span><button class="ghost" data-dt="' + esc(t.id) + '">Remove</button></div>').join('');
      box.querySelectorAll('[data-dt]').forEach((b) => {
        b.addEventListener('click', async () => { await api.removeTerm(Number(b.dataset.dt)); terms.splice(terms.findIndex((x) => String(x.id) === b.dataset.dt), 1); renderTerms(); });
      });
    }
    function renderHistory() {
      const box = q('[data-x="history"]');
      if (!history.length) { box.innerHTML = '<p class="muted">No saved translations yet.</p>'; return; }
      box.innerHTML = history.map((h) =>
        '<div class="item"><b>' + esc(String(h.source || '').slice(0, 60)) + '</b> <span class="muted small">' + esc(String(h.target || '').slice(0, 60)) + '</span>' +
        '<span class="grow"></span><button class="ghost" data-open="' + esc(h.id) + '">Open</button>' +
        '<button class="ghost" data-dh="' + esc(h.id) + '">Delete</button></div>').join('');
      box.querySelectorAll('[data-open]').forEach((b) => {
        b.addEventListener('click', () => { const h = history.find((x) => String(x.id) === b.dataset.open); if (h) { source = h.source || ''; output = h.target || ''; q('[data-x="body"]').value = source; q('[data-x="out"]').value = output; } });
      });
      box.querySelectorAll('[data-dh]').forEach((b) => {
        b.addEventListener('click', async () => { await api.deleteHistory(Number(b.dataset.dh)); await render(el); });
      });
    }
    function showAi(r) {
      const box = q('[data-x="out-ai"]');
      if (!r.ok) { box.innerHTML = '<p class="muted small">' + esc(r.error || 'AI request failed.') + '</p>'; return; }
      const d = r.data || {};
      const items = d.issues || [];
      box.innerHTML =
        '<p><b>' + esc(d.summary || 'Done.') + '</b></p>' +
        (items.length ? '<ul>' + items.map((i) => '<li>' + esc(String(i.text || i.term || i.title || '')) + (i.suggestion || i.replacement ? ' &rarr; <b>' + esc(i.suggestion || i.replacement) + '</b>' : '') + (i.reason ? ' <span class="muted small">(' + esc(i.reason) + '</span>)' : '') + '</li>').join('') + '</ul>' : '') +
        '<p class="muted small">' + CAPTION + '</p>';
      const text = r.kind === 'translate' ? String(d.summary || '') : String(q('[data-x="body"]').value || '');
      if (r.kind === 'translate' && text) { output = text; q('[data-x="out"]').value = output; }
    }

    q('[data-x="addterm"]').addEventListener('click', async () => {
      const r = await api.addTerm({ src: q('[data-x="tsrc"]').value, dst: q('[data-x="tdst"]').value });
      q('[data-x="notice"]').textContent = r.ok ? 'Term pair added.' : r.error;
      if (r.ok) { terms.push({ id: r.id, src: q('[data-x="tsrc"]').value.trim(), dst: q('[data-x="tdst"]').value.trim() }); q('[data-x="tsrc"]').value = ''; q('[data-x="tdst"]').value = ''; renderTerms(); }
    });
    q('[data-x="applyterms"]').addEventListener('click', () => {
      const r = api.applyTerms(q('[data-x="body"]').value, terms);
      output = r.out; source = q('[data-x="body"]').value; q('[data-x="out"]').value = output;
      q('[data-x="notice"]').textContent = r.used.length ? 'Applied ' + r.used.length + ' term pair(s) locally.' : 'No term pairs matched the text.';
    });
    q('[data-x="import"]').addEventListener('click', () => { const f = q('[data-x="file"]'); f.click(); });
    q('[data-x="file"]').addEventListener('change', async () => {
      const f = q('[data-x="file"]').files && q('[data-x="file"]').files[0];
      if (!f) return;
      source = await f.text(); q('[data-x="body"]').value = source;
      q('[data-x="notice"]').textContent = 'Imported ' + f.name + ' (' + source.length + ' characters) on this device.';
    });
    q('[data-x="cleartext"]').addEventListener('click', () => { source = ''; output = ''; q('[data-x="body"]').value = ''; q('[data-x="out"]').value = ''; });
    q('[data-x="copyout"]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(q('[data-x="out"]').value); q('[data-x="notice"]').textContent = 'Copied to your clipboard.'; } catch (e) { q('[data-x="notice"]').textContent = 'Copy failed - select the text manually.'; } });
    q('[data-x="savehist"]').addEventListener('click', async () => {
      const r = await api.saveHistory({ source: q('[data-x="body"]').value, target: q('[data-x="out"]').value, note: q('[data-x="lang"]').value });
      q('[data-x="notice"]').textContent = r.ok ? 'Saved to history on this device.' : r.error;
      renderHistory();
    });
    q('[data-x="export"]').addEventListener('click', () => {
      const r = api.exportMd(q('[data-x="body"]').value);
      q('[data-x="notice"]').textContent = r.ok ? 'Exported ' + r.file + ' to your device.' : r.error;
    });
    function showAsync() {
      const box = q('[data-x="out-ai"]');
      box.innerHTML = '<p class="muted small">Working... keep this tab open.</p>';
    }
    function bindAsync(btn, fn) {
      q(btn).addEventListener('click', () => {
        showAsync();
        fn().then(showAi);
      });
    }
    bindAsync('[data-x="translate"]', () => api.translate(q('[data-x="body"]').value, { mock: false }));
    bindAsync('[data-x="consistency"]', () => api.checkConsistency(q('[data-x="body"]').value, { mock: false }));
    bindAsync('[data-x="proofread"]', () => api.proofread(q('[data-x="body"]').value, { mock: false }));
    bindAsync('[data-x="demomock"]', () => api.translate(q('[data-x="body"]').value, { mock: true }));

    renderTerms();
    renderHistory();
  }

  return {
    listTerms, addTerm, removeTerm, listHistory, saveHistory, deleteHistory,
    applyTerms, consistencyReport, translate, checkConsistency, proofread, exportMd, render
  };
}