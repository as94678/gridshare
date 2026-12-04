// GridShare Prototype — Customer Portal Core Views (Overview, Partners, Partner Detail Modal)

window.GridShareViews = (function () {
  'use strict';

  const DATA = window.GridShareData;
  const CHARTS = window.GridShareCharts;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function eur(val) {
    const n = Math.round(Number(val) || 0);
    return (n < 0 ? '-€' : '€') + Math.abs(n).toLocaleString('en-US');
  }

  function kw(val) {
    return Math.round(Number(val) || 0).toLocaleString('en-US') + ' kW';
  }

  function kwh(val) {
    return Math.round(Number(val) || 0).toLocaleString('en-US') + ' kWh';
  }

  function industryTag(industry) {
    const meta = DATA.INDUSTRY_META[industry] || { color: '#4a5a50', bg: '#f3f5f0' };
    return `<span class="tag" style="color:${meta.color};background:${meta.bg};">${esc(industry)}</span>`;
  }

  /**
   * VIEW 1: OVERVIEW — MY 3 ELECTRIC TRUCKS & LIVE NEIGHBOR CAPACITY
   */
  function renderOverviewView(ctx) {
    const { sim, state } = ctx;
    const hr = sim.hours[state.selectedHour];
    const s = sim.summary;
    const p = state.profile;

    const alerts = [];
    if (hr.unservedShortageKw > 0) {
      alerts.push(`
        <div class="alert-banner alert-orange">
          <div><strong>⚠ Capacity Shortage (${hr.label}):</strong> Need <strong>+${kw(hr.unservedShortageKw)}</strong> more. Connect another partner in Venlo.</div>
          <button class="btn btn-orange btn-sm" data-goto-view="partners">Connect Partners</button>
        </div>
      `);
    }
    if (hr.curtailmentTriggered) {
      alerts.push(`
        <div class="alert-banner alert-orange">
          <div><strong>⚡ 95% Auto-Guard Active (${hr.label}):</strong> Flex loads trimmed <strong>-${kw(hr.curtailedTotalKw)}</strong> • Priority trucks locked • <strong>€0 Enexis Fine</strong></div>
          <button class="btn btn-orange btn-sm" data-action="toggle-spike">Clear Spike</button>
        </div>
      `);
    }

    const activeSuppliers = hr.partners
      .filter((x) => x.connected)
      .sort((a, b) => b.sharedToMeKw - a.sharedToMeKw);

    const supplierRows = activeSuppliers.map((ps) => {
      const fin = sim.partnerFinancials.find((f) => f.partnerId === ps.partnerId);
      const maxScale = Math.max(ps.contractedKw, 100);
      const pctOwn = (ps.ownUsedKw / maxScale) * 100;
      const pctShared = (ps.sharedToMeKw / maxScale) * 100;

      return `
        <div class="flow-item" data-open-partner="${esc(ps.partnerId)}">
          <div class="flow-item-top">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="flow-company-name">${esc(ps.name)}</span>
              ${industryTag(ps.industry)}
            </div>
            <div>
              ${ps.sharedToMeKw > 0
                ? `<span class="tag tag-green">↗ Supplying +${kw(ps.sharedToMeKw)}</span>`
                : `<span class="tag tag-neutral">Spare ${kw(ps.spareHeadroomKw)}</span>`}
            </div>
          </div>
          <div class="bar-track">
            <div class="bar-seg-own" style="width:${pctOwn.toFixed(1)}%;"></div>
            ${pctShared > 0 ? `<div class="bar-seg-shared" style="width:${pctShared.toFixed(1)}%;"></div>` : ''}
          </div>
          <div class="bar-caption">
            <span>Their Use: <strong>${kw(ps.ownUsedKw)}</strong> / ${kw(ps.contractedKw)}</span>
            <span>My Monthly Payment: <strong style="color:#ea580c;">${eur(fin ? fin.totalPaidToPartnerEur : 0)}</strong></span>
          </div>
        </div>
      `;
    }).join('');

    return `
      ${alerts.join('')}

      <section class="kpi-grid">
        <div class="kpi-card accent-orange">
          <div class="kpi-label"><span>My Power Need (${hr.label})</span><span class="tag tag-orange">${p.truckCount} Trucks</span></div>
          <div class="kpi-value orange">${kw(hr.myEffectiveDemandKw)}</div>
          <div class="kpi-sub">My Own Grid Limit: <strong>${kw(p.ownContractedKw)}</strong></div>
        </div>

        <div class="kpi-card accent-green">
          <div class="kpi-label"><span>Borrowed Now (${hr.label})</span><span class="tag tag-green">${s.connectedCount} Partners</span></div>
          <div class="kpi-value green">+${kw(hr.borrowedFromPartnersKw)}</div>
          <div class="kpi-sub">${kwh(s.totalBorrowedMonthlyKwh)} / month</div>
        </div>

        <div class="kpi-card accent-orange">
          <div class="kpi-label"><span>Paid to Partners / mo</span></div>
          <div class="kpi-value">${eur(s.totalPaidToPartnersEur)}</div>
          <div class="kpi-sub">+ ${eur(s.subscriptionFeeEur)} GridShare Sub</div>
        </div>

        <div class="kpi-card accent-green">
          <div class="kpi-label"><span>My Monthly Savings</span><span class="tag tag-green">vs. Public</span></div>
          <div class="kpi-value green">+${eur(s.myMonthlySavingsEur)}</div>
          <div class="kpi-sub">Effective €${s.effectiveCostPerKwh.toFixed(3)} / kWh</div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">My 24-Hour Charging Capacity (Own Grid vs. Borrowed)</h2>
          <div class="chart-legend">
            <span class="legend-item"><span class="legend-swatch" style="background:#fb923c;"></span>My Own Grid (${kw(p.ownContractedKw)})</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#22c55e;"></span>Borrowed from Partners</span>
          </div>
        </div>

        <div class="time-controls">
          <button class="btn btn-green btn-sm" id="btn-play-24h">${state.isPlaying ? '⏸ Pause' : '▶ Play 24h'}</button>
          <div class="hour-readout">${hr.label}</div>
          <input type="range" id="hour-slider" class="hour-slider" min="0" max="23" step="1" value="${state.selectedHour}" aria-label="Hour" />
          <button class="btn btn-outline btn-sm" data-jump-hour="1">🌙 Night Charge (01:00)</button>
          <button class="btn btn-outline btn-sm" data-jump-hour="11">☀ Daytime (11:00)</button>
        </div>

        <div class="card-body">
          <div class="chart-wrap">
            ${CHARTS.renderMyCapacity24hChart(sim, p, state.selectedHour)}
          </div>
        </div>
      </section>

      <section class="grid-main-side">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Venlo Partners Supplying Me (${hr.label})</h2>
            <button class="btn btn-outline btn-sm" data-goto-view="partners">Manage Partners →</button>
          </div>
          <div class="card-body">
            <div class="flow-list">
              ${supplierRows || '<p style="color:#76857b;margin:0;">No connected partners. Go to Partners to connect.</p>'}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">My Depot Setup (Venlo)</h2>
          </div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:16px;">
            <div class="tariff-control">
              <div class="tariff-control-top"><span>My Electric Trucks</span><span class="tariff-val">${p.truckCount} Trucks</span></div>
              <input type="range" data-profile="truckCount" min="1" max="8" step="1" value="${p.truckCount}" />
            </div>

            <div class="tariff-control">
              <div class="tariff-control-top"><span>My Own Grid Limit</span><span class="tariff-val">${kw(p.ownContractedKw)}</span></div>
              <input type="range" data-profile="ownContractedKw" min="50" max="350" step="25" value="${p.ownContractedKw}" />
            </div>

            <div style="background:#eaf8ee;border:1px solid #bbf7d0;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px;font-size:13px;">
              <div style="display:flex;justify-content:space-between;"><span>Peak Night Demand</span><strong class="mono">${kw(s.peakMyDemandKw)}</strong></div>
              <div style="display:flex;justify-content:space-between;"><span>Peak Capacity Gap</span><strong class="mono" style="color:#ea580c;">${kw(s.peakBorrowedKw)}</strong></div>
              <div style="display:flex;justify-content:space-between;"><span>GridShare Subscription</span><strong class="mono" style="color:#15803d;">${eur(s.subscriptionFeeEur)} / mo</strong></div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  /**
   * VIEW 2: NEIGHBORING PARTNER COMPANIES
   */
  function renderPartnersView(ctx) {
    const { sim, state } = ctx;
    const hr = sim.hours[state.selectedHour];
    const industries = ['all'].concat(Object.keys(DATA.INDUSTRY_META));

    const filtered = state.partners.filter((p) => {
      const matchInd = state.filterIndustry === 'all' || p.industry === state.filterIndustry;
      const q = (state.searchQuery || '').trim().toLowerCase();
      const matchQ = !q ||
        p.name.toLowerCase().includes(q) ||
        p.industry.toLowerCase().includes(q) ||
        p.park.toLowerCase().includes(q);
      return matchInd && matchQ;
    });

    const cardsHtml = filtered.map((p) => {
      const ps = hr.partners.find((x) => x.partnerId === p.id);
      const fin = sim.partnerFinancials.find((f) => f.partnerId === p.id);

      return `
        <article class="partner-card ${p.connected ? '' : 'partner-disconnected'}" data-open-partner="${esc(p.id)}">
          <div class="partner-card-head">
            <div>
              <h3 class="partner-card-name">${esc(p.name)}</h3>
              <div class="partner-card-loc">${esc(p.park)} • ${p.distanceKm} km away</div>
            </div>
            <button
              class="btn btn-sm ${p.connected ? 'btn-green' : 'btn-outline'}"
              data-toggle-partner="${esc(p.id)}"
              title="Toggle capacity sharing connection"
            >
              ${p.connected ? '✓ Connected' : '+ Connect'}
            </button>
          </div>

          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${industryTag(p.industry)}
            <span class="tag tag-neutral">Limit ${kw(p.contractedKw)}</span>
            ${p.solarKw > 0 ? `<span class="tag tag-green">☀ ${p.solarKw} kWp</span>` : ''}
          </div>

          <div class="partner-stats-3">
            <div>
              <div class="pstat-label">Shared (${hr.label})</div>
              <div class="pstat-val" style="color:#15803d;">${p.connected ? '+' + kw(ps ? ps.sharedToMeKw : 0) : '0 kW'}</div>
            </div>
            <div>
              <div class="pstat-label">I Pay / mo</div>
              <div class="pstat-val" style="color:#ea580c;">${eur(fin ? fin.totalPaidToPartnerEur : 0)}</div>
            </div>
            <div>
              <div class="pstat-label">Their Profit</div>
              <div class="pstat-val" style="color:#15803d;">+${eur(fin ? fin.partnerNetProfitEur : 0)}</div>
            </div>
          </div>

          <div class="partner-card-foot">
            <span>Rate: <strong>€${fin ? fin.effectiveRate.toFixed(3) : '0.145'}/kWh</strong></span>
            <span style="color:#16a34a;font-weight:700;">View 24h Profile →</span>
          </div>
        </article>
      `;
    }).join('');

    return `
      <section class="filter-bar">
        <div class="chip-group">
          ${industries.map((ind) => `
            <button class="chip ${state.filterIndustry === ind ? 'active' : ''}" data-industry-chip="${esc(ind)}">
              ${ind === 'all' ? 'All (' + state.partners.length + ')' : esc(ind)}
            </button>
          `).join('')}
        </div>
        <input type="search" id="partner-search" class="search-input" placeholder="Search Venlo partner..." value="${esc(state.searchQuery)}" />
      </section>

      <section class="partner-grid">
        ${cardsHtml || '<div class="card"><div class="card-body">No matching partners.</div></div>'}
      </section>
    `;
  }

  /**
   * PARTNER DETAIL MODAL
   */
  function renderPartnerDetailModal(partner, sim, selectedHour) {
    const fin = sim.partnerFinancials.find((f) => f.partnerId === partner.id);
    const hr = sim.hours[selectedHour];
    const ps = hr.partners.find((x) => x.partnerId === partner.id);

    return `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
        ${industryTag(partner.industry)}
        <span class="tag ${partner.connected ? 'tag-green' : 'tag-neutral'}">${partner.connected ? 'Connected to My Hub' : 'Not Connected'}</span>
        <span class="tag tag-neutral">${esc(partner.park)} (${partner.distanceKm} km)</span>
        <span class="tag tag-neutral">${esc(partner.protocol)}</span>
      </div>

      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:18px;">
        <div class="kpi-card accent-orange" style="padding:14px;">
          <div class="kpi-label">Partner Limit</div>
          <div class="kpi-value" style="font-size:21px;">${kw(partner.contractedKw)}</div>
          <div class="kpi-sub">Used (${hr.label}): ${kw(ps ? ps.ownUsedKw : 0)}</div>
        </div>
        <div class="kpi-card accent-green" style="padding:14px;">
          <div class="kpi-label">Shared to Me</div>
          <div class="kpi-value green" style="font-size:21px;">+${kw(fin.peakSharedKw)}</div>
          <div class="kpi-sub">${kwh(fin.monthlySharedKwh)} / mo</div>
        </div>
        <div class="kpi-card accent-orange" style="padding:14px;">
          <div class="kpi-label">I Pay Them</div>
          <div class="kpi-value orange" style="font-size:21px;">${eur(fin.totalPaidToPartnerEur)}</div>
          <div class="kpi-sub">€${fin.effectiveRate.toFixed(3)} / kWh</div>
        </div>
        <div class="kpi-card accent-green" style="padding:14px;">
          <div class="kpi-label">Their Profit</div>
          <div class="kpi-value green" style="font-size:21px;">+${eur(fin.partnerNetProfitEur)}</div>
          <div class="kpi-sub">€0 GridShare fee</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div class="card-header" style="padding:12px 16px;">
          <h3 class="card-title" style="font-size:14px;">Partner 24-Hour Load &amp; Power Shared to Me</h3>
          <div class="chart-legend">
            <span class="legend-item"><span class="legend-swatch" style="background:#fb923c;"></span>Their Own Use</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#16a34a;"></span>Shared to Me</span>
          </div>
        </div>
        <div class="card-body" style="padding:14px;">
          ${CHARTS.renderPartner24hChart(partner, sim, selectedHour)}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header" style="padding:12px 16px;"><h3 class="card-title" style="font-size:14px;">Monthly Settlement With This Partner</h3></div>
          <div class="card-body" style="padding:14px 16px;font-size:13px;display:flex;flex-direction:column;gap:9px;">
            <div style="display:flex;justify-content:space-between;"><span>Shared Energy (${kwh(fin.monthlySharedKwh)})</span><strong class="mono">${eur(fin.energyPaymentEur)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>Headroom Fee (${kw(fin.peakSharedKw)})</span><strong class="mono">${eur(fin.capacityPaymentEur)}</strong></div>
            <hr style="border:none;border-top:1px solid #e4e8e1;margin:2px 0;" />
            <div style="display:flex;justify-content:space-between;color:#ea580c;"><strong>Total I Pay This Partner</strong><strong class="mono">${eur(fin.totalPaidToPartnerEur)}</strong></div>
            <div style="display:flex;justify-content:space-between;color:#15803d;"><strong>Partner Net Profit (100% kept)</strong><strong class="mono">+${eur(fin.partnerNetProfitEur)}</strong></div>
          </div>
        </div>
        <div class="card">
          <div class="card-header" style="padding:12px 16px;"><h3 class="card-title" style="font-size:14px;">Partner Site Info</h3></div>
          <div class="card-body" style="padding:14px 16px;font-size:13px;display:flex;flex-direction:column;gap:9px;">
            <div style="display:flex;justify-content:space-between;"><span>Business Park</span><strong>${esc(partner.park)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>Solar PV / BESS</span><strong>${partner.solarKw} kWp / ${partner.bessKwh} kWh</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>Max Spare Capacity</span><strong>${kw(fin.maxSpareKw)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>Contact</span><strong>${esc(partner.contact)}</strong></div>
          </div>
        </div>
      </div>
    `;
  }

  window.GridShareFmt = Object.freeze({ esc, eur, kw, kwh, industryTag });

  return Object.freeze({
    renderOverviewView,
    renderPartnersView,
    renderPartnerDetailModal
  });
})();
