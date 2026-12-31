/* Suivi d'Épargne — front moderne.
   Données via le serveur local (/api/data) qui joint l'API Google Apps
   Script avec la clé secrète (jamais côté navigateur). */

const THEME_KEY = 'epargne_theme';
const HERO_MODE_KEY = 'epargne_hero_mode';
const BLUR_KEY = 'epargne_blur_header';
let DATA = null;
let PAGE = 'apercu';
let HERO_MODE = localStorage.getItem(HERO_MODE_KEY) || 'portefeuille';
let COMPTE_SEL = null; // compte affiché dans l'onglet Comptes (un seul à la fois)
let HEADER_BLUR = localStorage.getItem(BLUR_KEY) === null ? true : localStorage.getItem(BLUR_KEY) === '1'; // masqué par défaut

const EYE_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_CLOSED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>';
function applyHeaderBlur() {
  document.getElementById('hpTotal').classList.toggle('blurred', HEADER_BLUR);
  document.getElementById('blurBtn').innerHTML = HEADER_BLUR ? EYE_CLOSED : EYE_OPEN;
  const t = document.querySelector('.hero-min .total');
  if (t) t.classList.toggle('blurred', HEADER_BLUR);
  const bh = document.getElementById('blurHero');
  if (bh) bh.innerHTML = HEADER_BLUR ? EYE_CLOSED : EYE_OPEN;
}
document.getElementById('blurBtn').addEventListener('click', () => {
  HEADER_BLUR = !HEADER_BLUR;
  localStorage.setItem(BLUR_KEY, HEADER_BLUR ? '1' : '0');
  applyHeaderBlur();
});
applyHeaderBlur();

/* ---------- Thème nuit / clair ---------- */
function applyTheme(theme) {
  document.body.dataset.theme = theme;
  document.getElementById('themeBtn').textContent = theme === 'nuit' ? '☀️' : '🌙';
}
document.getElementById('themeBtn').addEventListener('click', () => {
  const next = document.body.dataset.theme === 'nuit' ? 'clair' : 'nuit';
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
});
applyTheme(localStorage.getItem(THEME_KEY) || 'nuit'); // mode nuit par défaut

/* Header figé : devient plus transparent quand on défile */
window.addEventListener('scroll', () => {
  document.querySelector('header').classList.toggle('scrolled', window.scrollY > 24);
}, { passive: true });

/* ---------- Navigation ---------- */
document.querySelectorAll('#nav button').forEach(btn => {
  btn.addEventListener('click', () => {
    PAGE = btn.dataset.p;
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('actif', b === btn));
    render();
  });
});

/* ---------- Formatage ---------- */
function fmt(n) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);
}
function sign(n) { return (n >= 0 ? '+' : '') + fmt(n); }
function pctStr(v) {
  // 1 chiffre après la virgule
  return v == null ? '' : (v >= 0 ? '+' : '') + (Math.round(v * 1000) / 10).toLocaleString('fr-FR') + ' %';
}
function eur2(v) {
  // montant avec 2 chiffres après la virgule (PRU, cours…)
  return typeof v === 'number' ? v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (v ?? '—');
}
function pct2(v) {
  // pourcentage avec 2 chiffres après la virgule (variation du jour)
  return v == null ? '' : (v >= 0 ? '+' : '') + (Math.round(v * 10000) / 100).toLocaleString('fr-FR') + ' %';
}
function pnlHtml(v, pct) {
  const cls = (v || 0) >= 0 ? 'pos' : 'neg';
  return `<span class="${cls}">${sign(v || 0)}${pct != null ? ` <small>(${pctStr(pct)})</small>` : ''}</span>`;
}
function pct1(frac) { return Math.round(frac * 100) + ' %'; } // entier, sans décimale

/* ---------- Compteur animé du total ---------- */
function animateTotal(el, target) {
  const dur = 750, t0 = performance.now();
  function step(t) {
    const k = Math.min((t - t0) / dur, 1);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(target * eased);
    if (k < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* ---------- Graphiques ---------- */
const PALETTE = ['#7c5cff', '#4f8cff', '#22c58b', '#ffb020', '#ff5c7a', '#8b5cf6', '#2dd4bf', '#f472b6', '#a3e635', '#94a3b8', '#fb923c', '#38bdf8'];
/* Couleurs fixées par libellé (sinon couleur = position dans le tri) */
function sliceColor(label, i) {
  if (label === 'CRYPTO') return PALETTE[4]; // échange : CRYPTO prend la couleur de OR
  if (label === 'OR') return PALETTE[3];     // et OR prend la couleur de CRYPTO
  return PALETTE[i % PALETTE.length];
}

function graphItems(d, groupe) {
  return (d.graph || [])
    .filter(r => r.Groupe === groupe)
    .map(r => ({ label: r.Type, v: r.Montant || 0, r: r['Répartition'] || 0 }))
    .filter(x => x.v > 0)
    .sort((a, b) => b.v - a.v);
}

/* Donut SVG + légende */
function donutInner(items) {
  const total = items.reduce((a, x) => a + x.v, 0) || 1;
  const R = 70, C = 2 * Math.PI * R, cx = 90, cy = 90, sw = 26;
  let off = 0;
  const segs = items.map((x, i) => {
    const frac = x.v / total;
    const color = sliceColor(x.label, i);
    const el = `<circle class="slice" cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${color}" stroke-width="${sw}"
      stroke-dasharray="${(frac * C).toFixed(2)} ${(C - frac * C).toFixed(2)}" stroke-dashoffset="${(-off * C).toFixed(2)}"
      transform="rotate(-90 ${cx} ${cy})" data-label="${x.label}" data-val="${fmt(x.v)}" data-pct="${pct1(frac)}" data-color="${color}"></circle>`;
    off += frac;
    return el;
  }).join('');
  off = 0;
  const labels = items.map((x, i) => {
    const frac = x.v / total;
    const mid = (off + frac / 2) * 360 - 90;
    off += frac;
    if (frac < 0.055) return '';
    const rad = mid * Math.PI / 180;
    return `<text x="${(cx + R * Math.cos(rad)).toFixed(1)}" y="${(cy + R * Math.sin(rad) + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">${pct1(frac)}</text>`;
  }).join('');
  const legend = items.map((x, i) =>
    `<div class="lg-item"><span class="lg-dot" style="background:${sliceColor(x.label, i)}"></span>
     <span class="lg-label">${x.label}</span></div>`).join('');
  return `<div class="donut-wrap"><svg viewBox="0 0 180 180" class="donut">${segs}${labels}</svg><div class="legend">${legend}</div></div>`;
}
function donutCard(items, title) {
  if (!items.length) return '';
  return `<div class="card chart-card"><p class="label">${title}</p>${donutInner(items)}</div>`;
}

/* Carte du monde en chaleur (groupe "Pays" de l'API) */
const NAME2ISO = {
  'France': 'FR', 'USA': 'US', 'Chine': 'CN', 'Taïwan': 'TW', 'Corée du Sud': 'KR',
  'Royaume Unis': 'GB', 'Pays-Bas': 'NL', 'Suisse': 'CH', 'Allemagne': 'DE', 'Canada': 'CA',
  'Inde': 'IN', 'Japon': 'JP', 'Espagne': 'ES', 'Italie': 'IT', 'Australie': 'AU', 'Suède': 'SE',
  'Danemark': 'DK', 'Israel': 'IL', 'Finlande': 'FI', 'Belgique': 'BE', 'Thaïlande': 'TH',
  'Chili': 'CL', 'Norvège': 'NO', 'Irlande': 'IE', 'Malaisie': 'MY', 'Indonésie': 'ID', 'Brésil': 'BR',
};
function worldMap(paysItems) {
  const vals = {};
  let max = 0;
  paysItems.forEach(p => {
    const iso = NAME2ISO[p.label];
    if (iso) { vals[iso] = p.v; max = Math.max(max, p.v); }
  });
  const paths = Object.entries(WORLD_PATHS).map(([iso, entry]) => {
    const path = typeof entry === 'string' ? entry : entry.path; // {path, name} ou string
    const v = vals[iso];
    let attrs = 'fill="var(--border)"';
    let title = '';
    if (v != null && max > 0) {
      const k = v / max; // échelle linéaire : contraste fort entre pays investis
      attrs = `fill="var(--accent)" fill-opacity="${(0.25 + k * 0.75).toFixed(2)}"`;
      title = `<title>${iso} : ${fmt(v)}</title>`;
    }
    return `<path d="${path}" ${attrs} stroke="var(--bg)" stroke-width="1">${title}</path>`;
  }).join('');
  return `<svg viewBox="${WORLD_VIEWBOX}" class="worldmap" role="img" aria-label="Carte du monde">${paths}</svg>`;
}

/* ---------- Écrans ---------- */
/* Mini-courbe d'évolution (hero) : patrimoine ou PnL réalisé cumulé */
function heroChart(d, totalActuel) {
  const h = d.historique || [];
  let data;
  if (HERO_MODE === 'pnl') {
    const byYear = {};
    h.forEach(x => { byYear[x['Année']] = (byYear[x['Année']] || 0) + (x['PnL € annuel'] || 0); });
    const years = Object.keys(byYear).sort();
    let cum = 0;
    data = years.map(a => ({ a, v: (cum += byYear[a]) })); // PnL réalisé cumulé
  } else {
    const byYear = {};
    h.forEach(x => {
      if (typeof x['Portefeuille 31/12'] === 'number')
        byYear[x['Année']] = (byYear[x['Année']] || 0) + x['Portefeuille 31/12'];
    });
    data = Object.keys(byYear).sort().map(a => ({ a, v: byYear[a] }));
    // Dernier point = valeur live de la synthèse (identique au chiffre affiché)
    if (data.length && typeof totalActuel === 'number') data[data.length - 1].v = totalActuel;
  }
  if (data.length < 2) return '';
  const W = 1000, H = 170, P = 14, B = 30;
  const max = Math.max(...data.map(p => p.v)) * 1.05 || 1;
  const min = Math.min(...data.map(p => p.v));
  const xs = i => P + (i * (W - 2 * P)) / Math.max(data.length - 1, 1);
  const ys = v => (H - B) - ((v - min) / ((max - min) || 1)) * ((H - B) - 18);
  const pts = data.map((p, i) => [xs(i), ys(p.v)]);
  const line = smoothPath(pts);
  const last = pts.length - 1;
  const labels = [0, last].map(i => {
    const [x, y] = pts[i];
    const anchor = i === 0 ? 'start' : 'end';
    const xPad = i === 0 ? P : W - P;
    return `<g class="courbe-pt" style="animation-delay:${i === 0 ? '0.9s' : '1.05s'}">
      <circle cx="${x}" cy="${y}" r="5" fill="var(--accent)"/>
      <text x="${xPad}" y="${y - 10}" text-anchor="${anchor}" font-size="17" font-weight="700" fill="var(--text)">${fmt(data[i].v)}</text>
      <text x="${xPad}" y="${H - 6}" text-anchor="${anchor}" font-size="13" fill="var(--muted)">${data[i].a}</text>
    </g>`;
  }).join('');
  return `<svg class="min-chart" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <path class="courbe-line" d="${line}" pathLength="1" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
    ${labels}
  </svg>`;
}

function pageApercu(d) {
  const g = (d.synthese || []).find(x => x.Type === 'Global') || {};
  // Bandeau défilant au-dessus du patrimoine total : une information par valeur (position)
  const pos = (d.positions || []).filter(x => typeof x['Montant'] === 'number');
  let ticker = '';
  if (pos.length) {
    const half = pos.map(x => {
      const cls = (x['+/- latente'] || 0) >= 0 ? 'pos' : 'neg';
      return `<span class="tick-item"><span class="tick-top"><span class="tick-compte">${x['Type'] || ''}</span>` +
        `<strong>${x['Valeur'] || '—'}</strong></span>` +
        `<span class="tick-bot"><span class="tick-val">${fmt(x['Montant'])}</span>` +
        `<span class="tick-pnl ${cls}">${sign(x['+/- latente'] || 0)} · ${pctStr(x['+/- %'])}</span></span></span>`;
    }).join('<span class="tick-sep"></span>');
    ticker = `<div class="ticker" aria-hidden="true"><div class="ticker-track">${half}<span class="tick-sep"></span>${half}<span class="tick-sep"></span></div></div>`;
  }

  // Version minimale centrée (maquette C)
  let html = ticker + `<div class="hero-min">
    <p class="label">Patrimoine total</p>
    <div class="total-row">
      <p class="total" data-total="${g['Portefeuille'] || 0}">${fmt(g['Portefeuille'])}</p>
      <button type="button" class="blur-mini" id="blurHero" aria-label="Afficher / masquer le patrimoine" title="Afficher / masquer le patrimoine"></button>
    </div>
    <div><span class="badge">PnL global&nbsp;: ${pnlHtml(g['PnL € global'], g['PnL % global'])}</span></div>
    <div class="hero-toggle">
      <button type="button" data-m="portefeuille" class="${HERO_MODE === 'portefeuille' ? 'actif' : ''}">Patrimoine</button>
      <button type="button" data-m="pnl" class="${HERO_MODE === 'pnl' ? 'actif' : ''}">PnL réalisé</button>
    </div>
    ${heroChart(d, g['Portefeuille'])}
  </div>`;
  const cards = [
    ['PnL positions', g['PnL € positions'], g['PnL % positions']],
    ['PnL brut', g['PnL € brut'], g['PnL % brut']],
    ['PnL net', g['PnL € net'], g['PnL % net']],
  ];
  // valeur en gros, évolution % en dessous, sans triangle
  html += '<div class="stats-min">' + cards.map(([l, v, p]) => {
    const cls = (v || 0) >= 0 ? 'pos' : 'neg';
    return `<div class="stat-min"><p class="label">${l}</p><p class="val ${cls}">${sign(v || 0)}</p><p class="sub ${cls}">${pctStr(p)}</p></div>`;
  }).join('') + '</div>';

  // Répartitions (onglet "graph" de l'API)
  const enveloppe = graphItems(d, 'Enveloppe');
  const secteur = graphItems(d, 'Secteur');
  const region = graphItems(d, 'Région');
  const pays = graphItems(d, 'Pays');
  html += `<div class="section-title center">Répartition du portefeuille</div><div class="grid charts-grid">` +
    donutCard(enveloppe, "Type d'actif") +
    donutCard(secteur, 'Secteur') +
    (pays.length ? `<div class="card chart-card geo-card"><p class="label">Répartition géographique</p>
      <div class="geo-wrap"><div class="geo-map">${worldMap(pays)}
        <div class="map-legend"><span>${fmt(Math.min(...pays.map(p => p.v)))}</span><div class="map-legend-bar"></div><span>${fmt(Math.max(...pays.map(p => p.v)))}</span></div>
      </div><div class="geo-side">${donutInner(region)}</div></div></div>` : '') +
    '</div>';
  return html;
}

/* ---------- Onglet Comptes : une ligne par compte + sparkline % annuel ---------- */
function compteSparkline(d, type) {
  // PnL % global à chaque fin d'année = performance cumulée du compte ;
  // on ignore les lignes vides (l'API renvoie parfois une ligne '' en double)
  const rows = (d.historique || [])
    .filter(x => x.Type === type && typeof x['PnL % global'] === 'number')
    .sort((a, b) => String(a['Année']).localeCompare(String(b['Année'])));
  const W = 190, H = 62, P = 7;
  if (rows.length === 0) return '<div class="spark empty"></div>';
  if (rows.length === 1) {
    // pas d'historique sur l'année précédente : un point sur l'évolution de l'année en cours
    const v = rows[0]['PnL % global'];
    const color = v >= 0 ? 'var(--pos)' : 'var(--neg)';
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-label="PnL % global de ${type} en ${rows[0]['Année']}">
      <circle cx="${W / 2}" cy="${H / 2 - 6}" r="5" fill="${color}"/>
      <text x="${W / 2}" y="${H / 2 + 14}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${color}">${pct1(v)}</text>
      <text x="${W - P}" y="${H - 2}" text-anchor="end" font-size="9" fill="var(--muted)">${rows[0]['Année']}</text>
    </svg>`;
  }
  const vals = rows.map(r => r['PnL % global']);
  const max = Math.max(...vals, 1e-9), min = Math.min(...vals, -1e-9);
  const xs = i => P + (i * (W - 2 * P)) / (rows.length - 1);
  const ys = v => H - P - ((v - min) / (max - min)) * (H - 2 * P);
  const pts = vals.map((v, i) => [xs(i), ys(v)]);
  const line = smoothPath(pts);
  const aire = `${pts[0][0]},${H - P} ${line.replace('M', 'L')} ${pts[pts.length - 1][0]},${H - P}`;
  const zero = (min < 0 && max > 0)
    ? `<line x1="${P}" y1="${ys(0)}" x2="${W - P}" y2="${ys(0)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3 3"/>` : '';
  const gid = 'sg' + type.replace(/[^A-Za-z0-9]/g, '');
  const lastV = vals[vals.length - 1];
  const color = lastV >= 0 ? 'var(--pos)' : 'var(--neg)'; // vert si positif, rouge si négatif
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" aria-label="Évolution du PnL % global de ${type} par année">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity=".35"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    ${zero}
    <path d="${aire}" fill="url(#${gid})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>
    <text x="${W - P}" y="${Math.max(ys(lastV) - 6, 10)}" text-anchor="end" font-size="10.5" font-weight="700" fill="${color}">${pct1(lastV)}</text>
    <text x="${P}" y="${H - 2}" text-anchor="start" font-size="9" fill="var(--muted)">${rows[0]['Année']}</text>
    <text x="${W - P}" y="${H - 2}" text-anchor="end" font-size="9" fill="var(--muted)">${rows[rows.length - 1]['Année']}</text>
  </svg>`;
}

function positionsOf(d, compteType) {
  // rapproche les libellés : ex. « LIVRET A » (synthèse) = « LIVRET » (positions),
  // « PME » = « PEA-PME », « PER-O » = « PERO » ; on garde le candidat le plus proche
  const n = s => String(s).toUpperCase().replace(/[\s\-_]/g, '');
  const nt = n(compteType);
  const cands = (d.positions || []).filter(x => {
    const np = n(x.Type);
    return np === nt || np.includes(nt) || nt.includes(np);
  });
  if (!cands.length) return [];
  const best = Math.min(...cands.map(x => Math.abs(n(x.Type).length - nt.length)));
  return cands.filter(x => Math.abs(n(x.Type).length - nt.length) === best && typeof x['Montant'] === 'number');
}

function pageComptes(d) {
  const comptes = (d.synthese || []).filter(x => x.Type !== 'Global');
  if (!comptes.length) return '<p>Aucun compte.</p>';
  if (!COMPTE_SEL || !comptes.some(c => c.Type === COMPTE_SEL)) COMPTE_SEL = comptes[0].Type;
  const sel = comptes.find(c => c.Type === COMPTE_SEL);
  const rows = positionsOf(d, COMPTE_SEL);
  const investi = rows.reduce((a, x) => a + (x['Total achat'] || 0), 0);
  const pnlE = sel['PnL € global'] || 0, pnlP = sel['PnL % global'];
  const cls = pnlE >= 0 ? 'pos' : 'neg';
  const pills = comptes.map(c =>
    `<button type="button" class="pill${c.Type === COMPTE_SEL ? ' on' : ''}" data-type="${c.Type}">${c.Type}</button>`).join('');
  return `<div class="pills">${pills}</div>
    <div class="compte-hero">
      <div class="stats-min compte-stats">
        <div class="stat-min"><p class="label">Valeur du compte</p><p class="val">${fmt(sel['Portefeuille'])}</p><p class="sub">${rows.length} position${rows.length > 1 ? 's' : ''}</p></div>
        <div class="stat-min"><p class="label">PnL latent</p><p class="val ${cls}">${sign(pnlE)}</p><p class="sub ${cls}">${pctStr(pnlP)}</p></div>
        <div class="stat-min"><p class="label">Investi</p><p class="val">${fmt(investi)}</p><p class="sub">total achat</p></div>
      </div>
      ${compteSparkline(d, COMPTE_SEL)}
    </div>
    <div class="section-title">Valeurs du compte <small>${rows.length} ligne${rows.length > 1 ? 's' : ''}</small></div>` +
    (rows.length ? rows.map(positionRow).join('') : '<p>Aucune position.</p>');
}

function positionRow(x) {
  const v = x['Variation'];
  const vCls = (v || 0) >= 0 ? 'pos' : 'neg';
  const vTxt = v == null ? '' : ` <span class="${vCls}">${pct2(v)}</span>`;
  return `<div class="acc pos-row">
    <div class="pos-nom"><strong>${x['Valeur'] || '—'}</strong>
      <span class="cours-gros">${eur2(x['Cours'])} €${vTxt}</span></div>
    <div class="acc-detail"><span class="k">Qté</span> <b>${x['Quantité']}</b> · <span class="k">PRU</span> <b>${eur2(x['Prix de revient'])} €</b> · <span class="k">Achat</span> <b>${fmt(x['Total achat'])}</b></div>
    <div class="res">${fmt(x['Montant'])} ${pnlHtml(x['+/- latente'], x['+/- %'])}</div>
  </div>`;
}



function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

/* ---------- Onglet Cash flow : diagramme de Sankey depuis la page API cashflow ---------- */
function pageCashflow(d) {
  // détection tolérante : clé 'cashflow' ou première page contenant Type/Nom/Montant
  const cf = d.cashflow || Object.values(d).find(v => Array.isArray(v) && v.length && v[0] && 'Type' in v[0] && 'Nom' in v[0] && 'Montant' in v[0]) || [];
  const num = v => { const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
  const rows = cf
    .map(x => ({ Type: x.Type, Nom: x.Nom, Montant: num(x.Montant) }))
    .filter(x => x.Type && x.Nom && x.Montant !== null && x.Montant !== 0)
    .sort((a, b) => String(a.Type).localeCompare(String(b.Type)) || String(a.Nom).localeCompare(String(b.Nom)) || a.Montant - b.Montant);
  if (!rows.length) return '<p>Aucune donnée de cash flow.</p>';
  // Phases : revenus détaillés (Salaire, Primes — blocs pleins) -> Revenus (bloc plein fusionné)
  // -> Type (catégorie : Logement…, bloc plein) -> Nom (détail : Loyer, Charges…)
  const byType = {};
  rows.forEach(r => { byType[String(r.Type)] = (byType[String(r.Type)] || 0) + Math.abs(r.Montant); });
  const revenus = rows.filter(r => String(r.Type) === 'Revenu');
  const cats = Object.keys(byType).filter(t => t !== 'Revenu');
  const links = [];
  if (revenus.length && cats.length) {
    revenus.forEach(r => links.push({ s: String(r.Nom), t: 'Revenus', v: Math.abs(r.Montant) }));
    cats.forEach(t => links.push({ s: 'Revenus', t, v: byType[t] }));
    rows.filter(r => String(r.Type) !== 'Revenu').forEach(r => links.push({ s: String(r.Type), t: String(r.Nom), v: Math.abs(r.Montant) }));
  } else if (cats.length) {
    cats.forEach(t => links.push({ s: 'Revenus', t, v: byType[t] }));
    rows.filter(r => String(r.Type) !== 'Revenu').forEach(r => links.push({ s: String(r.Type), t: String(r.Nom), v: Math.abs(r.Montant) }));
  } else {
    rows.forEach(r => links.push({ s: String(r.Type), t: String(r.Nom), v: Math.abs(r.Montant) }));
  }
  const nodes = {};
  links.forEach(l => {
    nodes[l.s] = nodes[l.s] || { name: l.s, inn: 0, out: 0 };
    nodes[l.t] = nodes[l.t] || { name: l.t, inn: 0, out: 0 };
    nodes[l.s].out += l.v; nodes[l.t].inn += l.v;
  });
  const N = Object.values(nodes);
  N.forEach(n => { n.value = Math.max(n.inn, n.out); });
  // bloc « Revenus » plein : hauteur = total réel des revenus
  const revTotal = rows.filter(r => String(r.Type) === 'Revenu').reduce((s, r) => s + Math.abs(r.Montant), 0);
  if (revTotal > 0 && nodes['Revenus']) nodes['Revenus'].value = revTotal;
  // profondeur : sources (sans entrée) à gauche
  const depth = {};
  N.forEach(n => { if (n.inn === 0) depth[n.name] = 0; });
  let changed = true, guard = 0;
  while (changed && guard++ < 200) {
    changed = false;
    links.forEach(l => {
      if (depth[l.s] != null && (depth[l.t] == null || depth[l.t] < depth[l.s] + 1)) { depth[l.t] = depth[l.s] + 1; changed = true; }
    });
  }
  N.forEach(n => { if (depth[n.name] == null) depth[n.name] = 0; });
  const maxD = Math.max(...N.map(n => depth[n.name]), 1);

  const W = 1500, nodeW = 16, padL = 230, padR = 265, padT = 34, padB = 30, nodeGap = 24; /* padL large : libellés à gauche des barres */
  const cols = {};
  N.forEach(n => { (cols[depth[n.name]] = cols[depth[n.name]] || []).push(n); });
  const colVals = {}, colCounts = {};
  Object.keys(cols).forEach(k => {
    colVals[k] = cols[k].reduce((s, n) => s + n.value, 0);
    colCounts[k] = cols[k].length;
  });
  const maxVal = Math.max(...Object.values(colVals), 1);
  const maxCount = Math.max(...Object.values(colCounts), 1);
  const scale = Math.min(0.14, 480 / maxVal); // échelle px/€
  const H = Math.ceil(padT + padB + maxVal * scale + (maxCount - 1) * nodeGap); // hauteur calculée : rien n'est coupé
  const colX = dd => padL + dd * ((W - padL - padR - nodeW) / maxD);
  // groupe de chaque nœud de détail = sa catégorie (Type), pour ne pas mélanger les rubriques
  const byNamePre = Object.fromEntries(N.map(n => [n.name, n]));
  links.forEach(l => { if (byNamePre[l.t] && depth[l.t] === maxD) byNamePre[l.t].group = l.s; });
  const catsDesc = cats.slice().sort((a, b) => byType[b] - byType[a]);
  const rank = {}; catsDesc.forEach((c, i) => { rank[c] = i; });
  // position verticale : par rubrique (ordre décroissant des catégories) puis montant décroissant
  Object.keys(cols).forEach(k => {
    let y = padT;
    cols[k].sort((a, b) => ((rank[a.group] ?? -1) - (rank[b.group] ?? -1)) || (b.value - a.value)).forEach(n => {
      n.x = colX(+k); n.y = y; n.h = Math.max(n.value * scale, 3); y += n.h + nodeGap;
    });
  });
  const byName0 = Object.fromEntries(N.map(n => [n.name, n]));
  links.sort((a, b) => (byName0[a.t].y - byName0[b.t].y) || (byName0[a.s].y - byName0[b.s].y));
  // Couleurs : phase 2 = bleu pour 'Investissement', bordeaux pour les autres catégories ;
  // phase 3 (détails) = une couleur par thème de la phase 2, dans une palette distincte
  const BORDEAUX = '#8a2440', BLEU = '#4f8df7';
  const DETAIL_PALETTE = ['#b48cf7', '#f7b84f', '#4fd1c5', '#f78fb3', '#a3e635', '#facc15', '#7dd3fc', '#fda4af'];
  const catColor = {}, detailColor = {};
  catsDesc.forEach((c, i) => {
    catColor[c] = c === 'Investissement' ? BLEU : BORDEAUX;
    detailColor[c] = DETAIL_PALETTE[i % DETAIL_PALETTE.length];
  });
  N.forEach((n, i) => {
    if (depth[n.name] === maxD - 1 && catColor[n.name]) n.color = catColor[n.name];
    else if (depth[n.name] === maxD && n.group && detailColor[n.group]) n.color = detailColor[n.group];
    else if (depth[n.name] < maxD - 1) n.color = '#3ddc97'; // phase 1 (Salaire, Primes, Revenus) : même vert
    else n.color = sliceColor(n.name, i);
    n.outOff = 0; n.inOff = 0;
  });
  const byName = Object.fromEntries(N.map(n => [n.name, n]));

  const linkSvg = links.map(l => {
    const s = byName[l.s], t = byName[l.t];
    const theme = depth[l.s] === maxD - 1 ? l.s : (depth[l.t] === maxD - 1 ? l.t : (t.group || ''));
    const w = Math.max(l.v * scale, 1.5);
    const x1 = s.x + nodeW, y1 = s.y + s.outOff + w / 2;
    const x2 = t.x, y2 = t.y + t.inOff + w / 2;
    s.outOff += w; t.inOff += w;
    const mx = (x1 + x2) / 2;
    const sep = Math.min(2.5, Math.max(0.4, w * 0.25)); // liseré proportionné : les petits flux restent colorés
    return `<path data-theme="${esc(theme)}" d="M ${x1} ${y1 - w / 2} C ${mx} ${y1 - w / 2}, ${mx} ${y2 - w / 2}, ${x2} ${y2 - w / 2}
      L ${x2} ${y2 + w / 2} C ${mx} ${y2 + w / 2}, ${mx} ${y1 + w / 2}, ${x1} ${y1 + w / 2} Z"
      fill="${t.color}" fill-opacity="0.6" stroke="var(--bg)" stroke-width="${sep}"/>`;
  }).join('');

  const nodeSvg = N.map(n => {
    const lastCol = depth[n.name] === maxD;
    const label = `${esc(n.name)} : ${fmt(n.value)}`;
    const tw = label.length * 7.4 + 26;
    const bx = lastCol ? n.x + nodeW + 12 : n.x - 12 - tw; /* dernière phase : libellé à droite */
    const by = n.y + n.h / 2 - 13;
    const themeAttr = depth[n.name] === maxD - 1 ? ` data-theme="${esc(n.name)}" class="cat"` : (depth[n.name] === maxD && n.group ? ` data-theme="${esc(n.group)}"` : '');
    const lastColTxt = depth[n.name] === maxD;
    const tx = lastColTxt ? bx + 13 : bx + tw / 2;
    const anchor = lastColTxt ? 'start' : 'middle';
    return `<rect${themeAttr} x="${n.x}" y="${n.y}" width="${nodeW}" height="${n.h}" rx="3" fill="${n.color}"/>
      <rect x="${bx}" y="${by}" width="${tw}" height="26" rx="13" fill="var(--surface)" stroke="var(--border)"/>
      <text x="${tx}" y="${n.y + n.h / 2 + 4.5}" text-anchor="${anchor}" font-size="12.5" font-weight="600" fill="var(--text)">${label}</text>`;
  }).join('');

  // Phrase récapitulative adaptée aux données (les primes sont déjà lissées sur 12 mois dans le sheet)
  const revenuMensuel = rows.filter(r => String(r.Type) === 'Revenu').reduce((s, r) => s + Math.abs(r.Montant), 0);
  const invest = byType['Investissement'] || 0;
  const depenses = cats.reduce((s, t) => s + byType[t], 0) - invest;
  const reste = revenuMensuel - depenses - invest;
  const pct = v => Math.round(v * 100);
  const tauxEpargne = revenuMensuel > 0 ? pct(invest / revenuMensuel) : 0;
  const resume = `<p class="cf-resume">Votre taux d'épargne est de <strong>${tauxEpargne} %</strong>. ` +
    `Vous avez un revenu de <strong>${fmt(revenuMensuel)}</strong> par mois, ` +
    `des dépenses de <strong>${fmt(depenses)}</strong> et investissez <strong>${fmt(invest)}</strong> tous les mois, ` +
    `il vous reste <strong>${fmt(reste)}</strong> disponible.</p>`;

  return `${resume}<svg class="sankey" viewBox="0 0 ${W} ${H}">${linkSvg}${nodeSvg}</svg>`;
}

/* Courbe lissée (Catmull-Rom → Bézier) */
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

let HIST_SEL = null; // compte affiché dans l'onglet Historique ('Global' par défaut)
const HIST_MODE_KEY = 'epargne_hist_mode';
let HIST_MODE = localStorage.getItem(HIST_MODE_KEY) || 'portefeuille'; // patrimoine | pnl

function histRows(d, type) {
  const g = (d.synthese || []).find(x => x.Type === 'Global') || {};
  // Lignes valides, dédoublonnées (Année+Type) en gardant le plus grand 31/12
  const best = {};
  (d.historique || []).forEach(x => {
    if (typeof x['Portefeuille 31/12'] !== 'number') return;
    const k = String(x['Année']) + '|' + x['Type'];
    if (!best[k] || x['Portefeuille 31/12'] > best[k]['Portefeuille 31/12']) best[k] = x;
  });
  const h = Object.values(best);
  let rows;
  if (type === 'Global') {
    const annees = [...new Set(h.map(x => String(x['Année'])))].sort();
    rows = annees.map(a => {
      const L = h.filter(x => String(x['Année']) === a);
      const fin = L.reduce((s, x) => s + x['Portefeuille 31/12'], 0);
      const v = L.reduce((s, x) => s + (x['Versement'] || 0), 0);
      const r = L.reduce((s, x) => s + (x['Retrait'] || 0), 0);
      const pnl = L.reduce((s, x) => s + (x['PnL € annuel'] || 0), 0);
      return { annee: a, fin, v, r, pnl, pnlP: pnl / Math.max(fin - v + r, 1e-9) };
    });
  } else {
    rows = h.filter(x => x.Type === type)
      .sort((a, b) => String(a['Année']).localeCompare(String(b['Année'])))
      .map(x => ({ annee: String(x['Année']), fin: x['Portefeuille 31/12'], v: x['Versement'] || 0, r: x['Retrait'] || 0, pnl: x['PnL € annuel'] || 0, pnlP: x['PnL % annuel'] }));
  }
  // Dernière année (en cours) = valeur live de la synthèse
  const synth = type === 'Global' ? g : (d.synthese || []).find(x => x.Type === type) || {};
  if (rows.length && typeof synth['Portefeuille'] === 'number') rows[rows.length - 1].fin = synth['Portefeuille'];
  if (rows.length && typeof synth['PnL € global'] === 'number') rows[rows.length - 1].livePnl = synth['PnL € global'];
  // PnL réalisé cumulé par année (la dernière année = PnL live quand dispo)
  let cum = 0;
  rows.forEach((r, i) => {
    cum += r.pnl || 0;
    r.cum = (i === rows.length - 1 && typeof r.livePnl === 'number') ? r.livePnl : cum;
  });
  return rows;
}

function pageHistorique(d) {
  const comptes = (d.synthese || []).filter(x => x.Type !== 'Global').map(x => x.Type);
  if (!HIST_SEL || (HIST_SEL !== 'Global' && !comptes.includes(HIST_SEL))) HIST_SEL = 'Global';
  const rows = histRows(d, HIST_SEL);
  if (!rows.length) return '<p>Aucun historique.</p>';
  const pills = ['Global', ...comptes].map(t =>
    `<button type="button" class="pill${t === HIST_SEL ? ' on' : ''}" data-type="${t}" data-hist="1">${t}</button>`).join('');
  const toggle = `<div class="hero-toggle hist-toggle">
    <button type="button" data-m="portefeuille" class="${HIST_MODE === 'portefeuille' ? 'actif' : ''}">Patrimoine</button>
    <button type="button" data-m="pnl" class="${HIST_MODE === 'pnl' ? 'actif' : ''}">PnL réalisé</button>
  </div>`;

  // Courbe : patrimoine à fin d'année ou PnL réalisé cumulé selon le mode.
  // Une année N-1 à 0 est ajoutée UNIQUEMENT pour le graphique (pas dans les détails)
  const val = r => HIST_MODE === 'pnl' ? (r.cum || 0) : r.fin;
  const chartRows = rows.slice();
  if (chartRows.length) {
    const minA = Math.min(...chartRows.map(r => parseInt(r.annee, 10)));
    if (!chartRows.some(r => parseInt(r.annee, 10) === minA - 1)) {
      chartRows.unshift({ annee: String(minA - 1), fin: 0, cum: 0 });
    }
  }
  const W = 800, H = 240, P = 34;
  const max = Math.max(...chartRows.map(r => Math.max(val(r), 0)), 1) * 1.08 || 1;
  const min = Math.min(...chartRows.map(r => Math.min(val(r), 0)), 0);
  const xs = i => P + 10 + (i * (W - 2 * P - 20)) / Math.max(chartRows.length - 1, 1);
  const ys = v => H - P - ((v - min) / (max - min || 1)) * (H - 2 * P);
  const pts = chartRows.map((r, i) => [xs(i), ys(val(r))]);
  const line = smoothPath(pts);
  const aire = `${pts[0][0]},${H - P} ${line.replace('M', 'L')} ${pts[pts.length - 1][0]},${H - P}`;
  // En mode PnL : courbe verte/rouge selon le signe final, et base 0 en trait discret
  const lastV = val(rows[rows.length - 1]);
  const color = HIST_MODE === 'pnl' ? (lastV >= 0 ? 'var(--pos)' : 'var(--neg)') : 'var(--accent)';
  const zero = (HIST_MODE === 'pnl' && min < 0 && max > 0)
    ? `<line x1="${P}" y1="${ys(0)}" x2="${W - P}" y2="${ys(0)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3 3"/>` : '';
  const svg = `<svg class="courbe" viewBox="0 0 ${W} ${H}">
    <defs><linearGradient id="fillHist" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity=".35"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    ${zero}
    <path class="courbe-area" d="${aire}" fill="url(#fillHist)"/>
    <path class="courbe-line" d="${line}" pathLength="1" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
    ${pts.map(([x, y], i) => `<g class="courbe-pt" style="animation-delay:${(0.25 + i * 0.14).toFixed(2)}s">
      <circle cx="${x}" cy="${y}" r="5" fill="var(--surface)" stroke="${color}" stroke-width="3"/>
      <text x="${x}" y="${Math.max(y - 14, 14)}" text-anchor="middle" font-size="13" font-weight="700" fill="var(--text)">${fmt(val(chartRows[i]))}</text>
      <text x="${x}" y="${H - 10}" text-anchor="middle" font-size="12" fill="var(--muted)">${chartRows[i].annee}</text>
    </g>`).join('')}
  </svg>`;

  // Une bulle par année, style onglet Comptes
  const ligArr = rows.map((r, i) => {
    const first = i === 0; // première année : pas de % affiché
    const cls = (r.pnl || 0) >= 0 ? 'pos' : 'neg';
    const gCls = (r.cum || 0) >= 0 ? 'pos' : 'neg';
    const gPct = (r.cum || 0) / Math.max(r.fin - r.v + r.r, 1e-9);
    const pnlA = `${sign(r.pnl)}${!first && r.pnlP != null ? ` (${pctStr(r.pnlP)})` : ''}`;
    const pnlG = `${sign(r.cum || 0)}${!first ? ` (${pctStr(gPct)})` : ''}`;
    return `<div class="acc lig-annee">
      <span class="annee">${r.annee}</span>
      <div class="detail2">
        <div class="col"><span class="k">Versements</span><b>${fmt(r.v)}</b></div>
        <div class="col"><span class="k">Retraits</span><b>${fmt(r.r)}</b></div>
        <div class="col"><span class="k">PnL annuel</span><b class="${cls}">${pnlA}</b></div>
        <div class="col"><span class="k">PnL global</span><b class="${gCls}">${pnlG}</b></div>
      </div>
    </div>`;
  });
  // Détail : années du plus récent au plus ancien (le graphique reste chronologique)
  const lig = ligArr.reverse().join('');
  return `<div class="pills">${pills}</div>${toggle}${svg}${lig}`;
}

let SORTIE_ANNEE = ''; // filtre année de l'onglet Mouvements
let SORTIE_COMPTE = ''; // filtre compte de l'onglet Mouvements

function pageSorties(d) {
  const s = d.sortiesPosition || [];
  if (!s.length) return '<p>Aucune sortie.</p>';
  const annees = [...new Set(s.map(x => String(x['Année'])))].sort().reverse();
  const comptes = [...new Set(s.map(x => x['Type']))].sort();
  const rows = s.filter(x => (!SORTIE_ANNEE || String(x['Année']) === SORTIE_ANNEE) && (!SORTIE_COMPTE || x['Type'] === SORTIE_COMPTE))
    .sort((a, b) => String(b['Année']).localeCompare(String(a['Année'])) || (b['Montant'] || 0) - (a['Montant'] || 0)); // ordre décroissant
  const IC_FILTRE = '<svg class="ic-filtre" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>';
  const select = (kind, options, cur, label) =>
    `<span class="filtre-wrap"><select class="filtre" data-f="${kind}" aria-label="Filtrer par ${label}">
      <option value="">${label}</option>${options.map(o => `<option value="${o}"${o === cur ? ' selected' : ''}>${o}</option>`).join('')}
    </select>${IC_FILTRE}</span>`;
  const head = `<div class="lig-annee sortie head">
      <span class="annee">${select('annee', annees, SORTIE_ANNEE, 'Année')}</span>
      <div class="detail2">
        <div class="col"><span class="k">${select('compte', comptes, SORTIE_COMPTE, 'Compte')}</span></div>
        <div class="col"><span class="k">Valeur</span></div>
        <div class="col"><span class="k">Montant</span></div>
        <div class="col"><span class="k">+/- brut</span></div>
        <div class="col"><span class="k">+/- net</span></div>
      </div>
    </div>`;
  const lig = rows.map(x => {
    const cB = (x['Brut + / -'] || 0) >= 0 ? 'pos' : 'neg';
    const cN = (x['Net + / -'] || 0) >= 0 ? 'pos' : 'neg';
    return `<div class="acc lig-annee sortie">
      <span class="annee">${x['Année']}</span>
      <div class="detail2">
        <div class="col"><b>${x['Type']}</b></div>
        <div class="col"><b>${x['Valeur']}</b></div>
        <div class="col"><b>${fmt(x['Montant'])}</b></div>
        <div class="col"><b class="${cB}">${sign(x['Brut + / -'] || 0)}</b>${x['Brut %'] != null ? `<span class="pct ${cB}">${pctStr(x['Brut %'])}</span>` : ''}</div>
        <div class="col"><b class="${cN}">${sign(x['Net + / -'] || 0)}</b>${x['Net %'] != null ? `<span class="pct ${cN}">${pctStr(x['Net %'])}</span>` : ''}</div>
      </div>
    </div>`;
  }).join('');
  return `<div class="section-title">Sorties de position <small>${rows.length} ligne${rows.length > 1 ? 's' : ''}</small></div>${head}` +
    (rows.length ? lig : '<p>Aucune sortie pour ce filtre.</p>');
}

/* ---------- Rendu + chargement ---------- */
function render() {
  if (!DATA) return;
  const maj = DATA.derniereMiseAJour ? new Date(DATA.derniereMiseAJour) : null;
  const pages = { apercu: pageApercu, comptes: pageComptes, positions: pageCashflow, historique: pageHistorique, sorties: pageSorties };
  document.getElementById('app').innerHTML =
    `<div class="page">` +
    (pages[PAGE] || pageApercu)(DATA) + `</div>`;
  document.querySelector('footer').textContent = maj
    ? `Dernière mise à jour des données : ${maj.toLocaleString('fr-FR')}`
    : 'Lecture seule · données du Google Sheet « Mon épargne »';
  // Patrimoine total toujours visible en haut à droite du header
  const g0 = (DATA.synthese || []).find(x => x.Type === 'Global') || {};
  document.getElementById('hpTotal').textContent = fmt(g0['Portefeuille']);
  const total = document.querySelector('.hero-min .total');
  if (total) animateTotal(total, parseFloat(total.dataset.total || '0'));
  applyHeaderBlur();
  const bh = document.getElementById('blurHero');
  if (bh) bh.addEventListener('click', () => {
    HEADER_BLUR = !HEADER_BLUR;
    localStorage.setItem(BLUR_KEY, HEADER_BLUR ? '1' : '0');
    applyHeaderBlur();
  });
  document.querySelectorAll('.hero-toggle:not(.hist-toggle) button').forEach(b => {
    b.addEventListener('click', () => {
      HERO_MODE = b.dataset.m;
      localStorage.setItem(HERO_MODE_KEY, HERO_MODE);
      render();
    });
  });
  document.querySelectorAll('.hist-toggle button').forEach(b => {
    b.addEventListener('click', () => {
      HIST_MODE = b.dataset.m;
      localStorage.setItem(HIST_MODE_KEY, HIST_MODE);
      render();
    });
  });
  document.querySelectorAll('select.filtre').forEach(s => {
    s.addEventListener('change', () => {
      if (s.dataset.f === 'annee') SORTIE_ANNEE = s.value; else SORTIE_COMPTE = s.value;
      render();
    });
  });
  // Sankey interactif : clic sur un thème de la phase 2 = met en évidence ses détails
  const sk = document.querySelector('.sankey');
  if (sk) sk.addEventListener('click', (e) => {
    const el = e.target.closest('[data-theme]');
    if (!el) return;
    const th = el.dataset.theme;
    const wasActive = sk.dataset.active === th;
    sk.querySelectorAll('.dim').forEach(x => x.classList.remove('dim'));
    sk.classList.remove('filtering');
    if (!wasActive) {
      sk.dataset.active = th;
      sk.classList.add('filtering');
      sk.querySelectorAll('[data-theme]').forEach(x => { if (x.dataset.theme !== th) x.classList.add('dim'); });
    } else {
      delete sk.dataset.active;
    }
  });
  document.querySelectorAll('.pill').forEach(b => {
    b.addEventListener('click', () => {
      if (b.dataset.hist) HIST_SEL = b.dataset.type; else COMPTE_SEL = b.dataset.type;
      render();
    });
  });
  // Info-bulle au survol des parts de donut (même celles sans % affiché)
  const tip = document.getElementById('tooltip');
  document.querySelectorAll('.donut .slice').forEach(s => {
    s.addEventListener('mouseenter', () => { s.setAttribute('stroke-width', String(26 + 5)); });
    s.addEventListener('mousemove', (e) => {
      tip.innerHTML = `<strong>${s.dataset.label}</strong><br><span style="color:${s.dataset.color};font-weight:700">${s.dataset.val} · ${s.dataset.pct}</span> du portefeuille`;
      tip.style.display = 'block';
      const x = Math.min(e.clientX + 16, window.innerWidth - tip.offsetWidth - 12);
      const y = Math.min(e.clientY + 16, window.innerHeight - tip.offsetHeight - 12);
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
    });
    s.addEventListener('mouseleave', () => {
      s.setAttribute('stroke-width', '26');
      tip.style.display = 'none';
    });
  });
}

function renderErreur(message) {
  document.getElementById('nav').style.display = 'none';
  document.getElementById('app').innerHTML =
    `<div class="page"><div class="card err">
      <p class="label">Erreur</p>
      <p>${message}</p>
      <p class="sub">Vérifiez la configuration du serveur (API_URL / API_KEY dans .env)
        et le déploiement de la Web App Apps Script. La clé ne doit jamais figurer dans le code.</p>
    </div></div>`;
}

// En local : serveur Python (/api/data, clé dans .env).
// Sur GitHub Pages : fonction Netlify distante (CORS autorisée, clé côté serveur).
// Sur Netlify : /api/data est redirigé vers /.netlify/functions/data (netlify.toml).
const NETLIFY_FUNCTION_URL = 'https://luxury-trifle-767b6c.netlify.app/.netlify/functions/data';
const API_ENDPOINT =
  (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.endsWith('netlify.app'))
  ? '/api/data'
  : NETLIFY_FUNCTION_URL;

fetch(API_ENDPOINT)
  .then(async (response) => {
    let data;
    try { data = await response.json(); }
    catch { throw new Error("Réponse illisible du serveur."); }
    if (!response.ok || data.erreur) {
      throw new Error(data.message || (response.status === 403 ? 'Accès refusé : clé API invalide.' : `Erreur HTTP ${response.status}.`));
    }
    return data;
  })
  .then((data) => {
    DATA = data;
    document.getElementById('nav').style.display = 'flex';
    document.getElementById('headerPatrimoine').style.display = 'flex';
    render();
  })
  .catch((e) => renderErreur(e.message || "API injoignable."));
