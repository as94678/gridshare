// GridShare Prototype — Customer Expenses, Partner Payments & 3-Truck Smart Charging Views

window.GridShareViewsAnalytics = (function () {
  'use strict';

  const DATA = window.GridShareData;
  const CHARTS = window.GridShareCharts;
  const { esc, eur, kw, kwh, industryTag } = window.GridShareFmt;

  /**
   * VIEW 3: MY EXPENSES, PARTNER PAYMENTS & GRIDSHARE SUBSCRIPTION
   */
  function renderFinancialsView(ctx) {
    const { sim, state } = ctx;
    const pr = state.pricing;
    const s = sim.summary;
    const connectedFin = sim.partnerFinancials.filter((f) => f.connected);

    const rowsHtml = connectedFin.map((r) => `
      <tr data-open-partner="${esc(r.partnerId)}" style="cursor:pointer;">
        <td>
          <strong>${esc(r.name)}</strong>
          <div style="margin-top:4px;">${industryTag(r.industry)}</div>
        </td>
        <td class="right">${kwh(r.monthlySharedKwh)}</td>
        <td class="right">${kw(r.peakSharedKw)}</td>
        <td class="right mono">€${r.effectiveRate.toFixed(3)}</td>
        <td class="right" style="color:#ea580c;font-weight:800;">${eur(r.totalPaidToPartnerEur)}</td>
        <td class="right"><span class="tag tag-green">+${eur(r.partnerNetProfitEur)}</span></td>
      </tr>
    `).join('');

    return `
      <section class="kpi-grid">
        <div class="kpi-card accent-orange">
          <div class="kpi-label"><span>My Own Electric Bill</span></div>
          <div class="kpi-value">${eur(s.ownTotalBillEur)}</div>
          <div class="kpi-sub">${kwh(s.myOwnMonthlyKwh)} + ${kw(state.profile.ownContractedKw)} grid</div>
        </div>

        <div class="kpi-card accent-orange">
          <div class="kpi-label"><span>Paid to Partners</span><span class="tag tag-orange">${s.connectedCount} firms</span></div>
          <div class="kpi-value orange">${eur(s.totalPaidToPartnersEur)}</div>
          <div class="kpi-sub">Partners earn <strong>+${eur(s.totalPartnersProfitEur)}</strong> profit</div>
        </div>

        <div class="kpi-card accent-green">
          <div class="kpi-label"><span>GridShare Subscription</span><span class="tag tag-green">Flat SaaS</span></div>
          <div class="kpi-value green">${eur(s.subscriptionFeeEur)}</div>
          <div class="kpi-sub">Fixed monthly fee • €0 for donors</div>
        </div>

        <div class="kpi-card accent-green">
          <div class="kpi-label"><span>My Total Monthly Cost</span></div>
          <div class="kpi-value">${eur(s.totalExpenseWithGridShareEur)}</div>
          <div class="kpi-sub" style="color:#15803d;font-weight:700;">Saves +${eur(s.myMonthlySavingsEur)}/mo vs. public</div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Live Rate &amp; Subscription Simulator</h2>
          <button class="btn btn-outline btn-sm" id="btn-reset-pricing">↺ Reset</button>
        </div>
        <div class="card-body">
          <div class="tariff-grid">
            <div class="tariff-control">
              <div class="tariff-control-top"><span>Own Electric Rate</span><span class="tariff-val">€${pr.ownEnergyRate.toFixed(3)}/kWh</span></div>
              <input type="range" data-pricing="ownEnergyRate" min="0.06" max="0.24" step="0.005" value="${pr.ownEnergyRate}" />
            </div>
            <div class="tariff-control">
              <div class="tariff-control-top"><span>Partner Share Rate</span><span class="tariff-val">€${pr.partnerSharingRate.toFixed(3)}/kWh</span></div>
              <input type="range" data-pricing="partnerSharingRate" min="0.10" max="0.28" step="0.005" value="${pr.partnerSharingRate}" />
            </div>
            <div class="tariff-control">
              <div class="tariff-control-top"><span>Partner Headroom Fee</span><span class="tariff-val">€${pr.partnerCapacityFeePerKw.toFixed(2)}/kW</span></div>
              <input type="range" data-pricing="partnerCapacityFeePerKw" min="0.00" max="8.00" step="0.25" value="${pr.partnerCapacityFeePerKw}" />
            </div>
            <div class="tariff-control">
              <div class="tariff-control-top"><span>GridShare Subscription</span><span class="tariff-val">${eur(pr.subscriptionFeeEur)}/mo</span></div>
              <input type="range" data-pricing="subscriptionFeeEur" min="350" max="1200" step="50" value="${pr.subscriptionFeeEur}" />
            </div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Monthly Expense Breakdown — Paid to Each Partner</h2>
          <button class="btn btn-green btn-sm" id="btn-export-csv">⬇ Export CSV</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Neighbor Partner</th>
                <th class="right">Shared Energy</th>
                <th class="right">Peak Shared</th>
                <th class="right">Rate / kWh</th>
                <th class="right">I Pay Partner</th>
                <th class="right">Partner Profit</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="6" style="text-align:center;color:#76857b;">No partners connected.</td></tr>'}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="4">Subtotal Paid to Partners (${connectedFin.length} Connected)</td>
                <td class="right">${eur(s.totalPaidToPartnersEur)}</td>
                <td class="right">+${eur(s.totalPartnersProfitEur)} profit</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Payment vs. Partner Profit</h2>
            <div class="chart-legend">
              <span class="legend-item"><span class="legend-swatch" style="background:#fb923c;"></span>I Pay</span>
              <span class="legend-item"><span class="legend-swatch" style="background:#16a34a;"></span>Partner Profit</span>
            </div>
          </div>
          <div class="card-body">
            ${CHARTS.renderPartnerPaymentsChart(sim.partnerFinancials)}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">My Complete Monthly Summary</h2>
          </div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:12px;font-size:14px;">
            <div style="display:flex;justify-content:space-between;"><span>1. My Own Electric Energy (${kwh(s.myOwnMonthlyKwh)})</span><strong class="mono">${eur(s.ownEnergyCostEur)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>2. My Enexis Grid Fee (${kw(state.profile.ownContractedKw)})</span><strong class="mono">${eur(s.ownDsoGridFeeEur)}</strong></div>
            <div style="display:flex;justify-content:space-between;color:#ea580c;"><span>3. Paid to Neighbor Partners (${kwh(s.totalBorrowedMonthlyKwh)})</span><strong class="mono">${eur(s.totalPaidToPartnersEur)}</strong></div>
            <div style="display:flex;justify-content:space-between;color:#15803d;"><span>4. GridShare Monthly Subscription</span><strong class="mono">${eur(s.subscriptionFeeEur)}</strong></div>
            <hr style="border:none;border-top:1px solid #e4e8e1;margin:4px 0;" />
            <div style="display:flex;justify-content:space-between;font-size:16px;"><strong>Total With GridShare</strong><strong class="mono">${eur(s.totalExpenseWithGridShareEur)} / mo</strong></div>
            <div style="background:#eaf8ee;border:1px solid #bbf7d0;border-radius:12px;padding:12px 14px;display:flex;justify-content:space-between;color:#14532d;font-weight:800;">
              <span>Savings vs. Public Fast Charging (${eur(s.totalExpenseWithoutGridShareEur)})</span>
              <span class="mono">+${eur(s.myMonthlySavingsEur)} / mo</span>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  /**
   * VIEW 4: MY 3 ELECTRIC TRUCKS & 95% SAFETY GUARD
   */
  function renderTrucksView(ctx) {
    const { sim, state } = ctx;
    const hr = sim.hours[state.selectedHour];
    const isCurtailed = state.spikeActive;
    const count = state.profile.truckCount;

    // Build dynamic fleet list based on truckCount (starts with the 3 core Venlo trucks)
    const trucks = [];
    for (let i = 0; i < count; i++) {
      if (i < DATA.MY_TRUCKS.length) {
        trucks.push(DATA.MY_TRUCKS[i]);
      } else {
        trucks.push({
          id: 'TRK-0' + (i + 1),
          model: 'DAF XD Electric (420 kWh)',
          route: 'Venlo Regional Freight Loop',
          departure: '06:45',
          soc: 72,
          targetSoc: 94,
          chargerKw: 105,
          priority: i % 2 === 0 ? 'Flexible' : 'Critical'
        });
      }
    }

    const truckRows = trucks.map((t) => {
      const throttled = isCurtailed && t.priority === 'Flexible';
      const liveKw = throttled ? Math.round(t.chargerKw * 0.55) : t.chargerKw;
      const statusBadge = throttled
        ? '<span class="tag tag-orange">⚡ Soft-Throttled (-45%)</span>'
        : t.priority === 'Critical'
          ? '<span class="tag tag-green">🔒 Priority Locked</span>'
          : '<span class="tag tag-neutral">Smart Charging</span>';

      return `
        <tr>
          <td class="mono"><strong>${esc(t.id)}</strong></td>
          <td><strong>${esc(t.model)}</strong></td>
          <td>${esc(t.route)}</td>
          <td class="mono"><strong>${esc(t.departure)}</strong></td>
          <td>
            <div class="soc-bar"><div class="soc-fill" style="width:${t.soc}%;"></div></div>
            <span class="num">${t.soc}% → ${t.targetSoc}%</span>
          </td>
          <td class="right mono"><strong>${liveKw} kW</strong></td>
          <td>${statusBadge}</td>
        </tr>
      `;
    }).join('');

    return `
      <section class="alert-banner ${isCurtailed ? 'alert-orange' : 'alert-green'}">
        <div>
          <strong>${isCurtailed
            ? `⚡ Spike Test Active (${hr.label}): Flex loads trimmed -${kw(hr.curtailedTotalKw)} • Priority Trucks 100% Protected`
            : '🛡️ 95% Auto-Guard Active • All ' + count + ' Electric Trucks Guaranteed Charged on Time'}</strong>
        </div>
        <button class="btn ${isCurtailed ? 'btn-orange' : 'btn-green'} btn-sm" data-action="toggle-spike">
          ${isCurtailed ? '✕ Clear Spike' : '⚡ Test Grid Spike'}
        </button>
      </section>

      <section class="grid-3">
        <div class="kpi-card accent-orange">
          <div class="kpi-label"><span>Venlo Hub Load (${hr.label})</span></div>
          <div class="kpi-value orange">${hr.hubUtilizationPct}%</div>
          <div class="kpi-sub">95% Auto-Guard Limit</div>
        </div>
        <div class="kpi-card accent-green">
          <div class="kpi-label"><span>On-Time Departures</span></div>
          <div class="kpi-value green">${count} / ${count}</div>
          <div class="kpi-sub">100% TMS Dispatch SLA</div>
        </div>
        <div class="kpi-card accent-green">
          <div class="kpi-label"><span>ZE-Zone Fines Avoided</span></div>
          <div class="kpi-value green">€0 Fines</div>
          <div class="kpi-sub">Venlo ZE-Zone (€320/truck/day)</div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">My Venlo Electric Fleet (${count} Trucks)</h2>
          <span class="tag tag-green">OCPP 2.0.1 + TMS Sync</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Truck</th>
                <th>Model</th>
                <th>Route</th>
                <th>Departure</th>
                <th>Battery</th>
                <th class="right">Charger</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${truckRows}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  return Object.freeze({
    renderFinancialsView,
    renderTrucksView
  });
})();
