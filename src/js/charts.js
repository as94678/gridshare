// GridShare Prototype — Minimal Orange & Green Customer Portal Charts

window.GridShareCharts = (function () {
  'use strict';

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatKw(v) {
    return Math.round(v).toLocaleString('en-US') + ' kW';
  }

  function formatEur(v) {
    return '€' + Math.abs(Math.round(v)).toLocaleString('en-US');
  }

  /**
   * My 24-Hour Capacity Chart:
   * - Orange bar: Supplied by My Own Grid (up to 150 kW)
   * - Green bar stacked on top: Borrowed from Neighbor Partners
   * - Dark dashed line: My Own Contracted Limit (150 kW)
   */
  function renderMyCapacity24hChart(sim, profile, selectedHour) {
    const W = 820;
    const H = 265;
    const pad = { top: 22, right: 20, bottom: 34, left: 56 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxPeak = Math.max(
      profile.ownContractedKw * 1.35,
      ...sim.hours.map((h) => h.myRawDemandKw * 1.12),
      100
    );

    const yScale = (kw) => pad.top + plotH - (kw / maxPeak) * plotH;
    const colW = plotW / 24;
    const barW = Math.max(14, colW * 0.64);

    let gridLines = '';
    for (let i = 0; i <= 4; i++) {
      const val = (maxPeak / 4) * i;
      const y = yScale(val);
      gridLines += `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="#ebeee8" stroke-width="1" />
        <text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#76857b">${Math.round(val)}</text>
      `;
    }

    let barsSvg = '';
    sim.hours.forEach((hr, idx) => {
      const cx = pad.left + idx * colW + colW / 2;
      const x = cx - barW / 2;

      const yOwnTop = yScale(hr.myOwnSuppliedKw);
      const hOwn = Math.max(0, yScale(0) - yOwnTop);

      const yBorrowedTop = yScale(hr.myOwnSuppliedKw + hr.borrowedFromPartnersKw);
      const hBorrowed = Math.max(0, yOwnTop - yBorrowedTop);

      const yShortageTop = yScale(hr.myEffectiveDemandKw);
      const hShortage = hr.unservedShortageKw > 0 ? Math.max(0, yBorrowedTop - yShortageTop) : 0;

      const isSelected = idx === selectedHour;
      const bgHighlight = isSelected
        ? `<rect x="${(pad.left + idx * colW + 1).toFixed(1)}" y="${pad.top}" width="${(colW - 2).toFixed(1)}" height="${plotH}" rx="6" fill="rgba(249, 115, 22, 0.1)" stroke="#f97316" stroke-width="1.5" />`
        : '';

      const tip = `${hr.label} | My Need: ${formatKw(hr.myEffectiveDemandKw)} | Own Grid: ${formatKw(hr.myOwnSuppliedKw)} | From Partners: +${formatKw(hr.borrowedFromPartnersKw)}`;

      barsSvg += `
        <g class="chart-hour-col" data-hour="${idx}" style="cursor:pointer;">
          <title>${esc(tip)}</title>
          ${bgHighlight}
          <rect x="${x.toFixed(1)}" y="${yOwnTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOwn.toFixed(1)}" rx="3" fill="${isSelected ? '#ea580c' : '#fb923c'}" />
          ${hBorrowed > 0 ? `<rect x="${x.toFixed(1)}" y="${yBorrowedTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${hBorrowed.toFixed(1)}" rx="3" fill="${isSelected ? '#15803d' : '#22c55e'}" />` : ''}
          ${hShortage > 0 ? `<rect x="${x.toFixed(1)}" y="${yShortageTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${hShortage.toFixed(1)}" rx="3" fill="#dc2626" />` : ''}
          ${idx % 2 === 0 || isSelected ? `<text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" font-weight="${isSelected ? '800' : '600'}" fill="${isSelected ? '#ea580c' : '#76857b'}">${String(idx).padStart(2, '0')}h</text>` : ''}
        </g>
      `;
    });

    const yOwnCap = yScale(profile.ownContractedKw);

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="auto" style="display:block;min-width:560px;" role="img" aria-label="My 24-hour capacity chart">
        ${gridLines}
        ${barsSvg}

        <!-- My Own Grid Contract Limit Line -->
        <line x1="${pad.left}" y1="${yOwnCap.toFixed(1)}" x2="${W - pad.right}" y2="${yOwnCap.toFixed(1)}" stroke="#142019" stroke-width="1.8" stroke-dasharray="6 4" />
        <rect x="${W - pad.right - 160}" y="${(yOwnCap - 21).toFixed(1)}" width="158" height="18" rx="5" fill="#142019" />
        <text x="${W - pad.right - 81}" y="${(yOwnCap - 9).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">My Own Limit: ${formatKw(profile.ownContractedKw)}</text>
      </svg>
    `;
  }

  /**
   * Individual Partner 24-Hour Availability & Sharing Chart (inside Partner Modal)
   */
  function renderPartner24hChart(partner, sim, selectedHour) {
    const W = 700;
    const H = 200;
    const pad = { top: 20, right: 16, bottom: 30, left: 52 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxKw = Math.max(partner.contractedKw * 1.14, 100);
    const yScale = (kw) => pad.top + plotH - (kw / maxKw) * plotH;
    const colW = plotW / 24;
    const barW = Math.max(10, colW * 0.64);

    let grid = '';
    for (let i = 0; i <= 3; i++) {
      const v = (maxKw / 3) * i;
      const y = yScale(v);
      grid += `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="#ebeee8" stroke-width="1" />
        <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#76857b">${Math.round(v)}</text>
      `;
    }

    let bars = '';
    sim.hours.forEach((hr, idx) => {
      const ps = hr.partners.find((x) => x.partnerId === partner.id);
      if (!ps) return;
      const cx = pad.left + idx * colW + colW / 2;
      const x = cx - barW / 2;

      const yOwn = yScale(ps.ownUsedKw);
      const hOwn = Math.max(0, yScale(0) - yOwn);

      const yShr = yScale(ps.ownUsedKw + ps.sharedToMeKw);
      const hShr = ps.sharedToMeKw > 0 ? Math.max(0, yOwn - yShr) : 0;

      bars += `
        <g>
          <title>${esc(`${hr.label} | Partner Used: ${formatKw(ps.ownUsedKw)} | Shared to Me: ${formatKw(ps.sharedToMeKw)} | Spare: ${formatKw(ps.spareHeadroomKw)}`)}</title>
          ${idx === selectedHour ? `<rect x="${(pad.left + idx * colW + 1).toFixed(1)}" y="${pad.top}" width="${(colW - 2).toFixed(1)}" height="${plotH}" fill="rgba(22,163,74,0.09)" />` : ''}
          <rect x="${x.toFixed(1)}" y="${yOwn.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOwn.toFixed(1)}" rx="2" fill="#fb923c" />
          ${hShr > 0 ? `<rect x="${x.toFixed(1)}" y="${yShr.toFixed(1)}" width="${barW.toFixed(1)}" height="${hShr.toFixed(1)}" rx="2" fill="#16a34a" />` : ''}
          ${idx % 3 === 0 ? `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="#76857b">${String(idx).padStart(2, '0')}h</text>` : ''}
        </g>
      `;
    });

    const yCap = yScale(partner.contractedKw);
    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="auto" style="display:block;">
        ${grid}
        ${bars}
        <line x1="${pad.left}" y1="${yCap.toFixed(1)}" x2="${W - pad.right}" y2="${yCap.toFixed(1)}" stroke="#142019" stroke-width="1.6" stroke-dasharray="5 3" />
        <text x="${W - pad.right - 4}" y="${(yCap - 6).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="700" fill="#142019">Partner Limit: ${formatKw(partner.contractedKw)}</text>
      </svg>
    `;
  }

  /**
   * Monthly Payments to Each Partner (Orange = What I Pay, Green = Partner Profit)
   */
  function renderPartnerPaymentsChart(partnerFinancials) {
    const active = partnerFinancials.filter((r) => r.connected && r.totalPaidToPartnerEur > 0)
      .sort((a, b) => b.totalPaidToPartnerEur - a.totalPaidToPartnerEur);
    if (!active.length) {
      return '<p style="color:#76857b;margin:0;">Connect at least one partner to share capacity.</p>';
    }

    const maxVal = Math.max(200, ...active.map((r) => r.totalPaidToPartnerEur));

    return active.map((r) => {
      const pctPay = (r.totalPaidToPartnerEur / maxVal) * 100;
      const pctProfit = (r.partnerNetProfitEur / maxVal) * 100;
      return `
        <div style="display:grid;grid-template-columns:190px 1fr 145px;gap:12px;align-items:center;padding:8px 0;">
          <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(r.name)}">${esc(r.name)}</div>
          <div style="background:#f3f5f0;height:16px;border-radius:99px;overflow:hidden;position:relative;">
            <div style="width:${pctPay.toFixed(1)}%;height:100%;background:#fb923c;border-radius:99px;"></div>
            <div style="position:absolute;left:0;top:0;width:${pctProfit.toFixed(1)}%;height:100%;background:#16a34a;border-radius:99px;"></div>
          </div>
          <div style="text-align:right;font-size:12.5px;font-variant-numeric:tabular-nums;">
            <strong style="color:#ea580c;">${formatEur(r.totalPaidToPartnerEur)}</strong>
            <span style="color:#15803d;font-weight:700;display:block;font-size:11px;">+${formatEur(r.partnerNetProfitEur)} profit</span>
          </div>
        </div>
      `;
    }).join('');
  }

  return Object.freeze({
    renderMyCapacity24hChart,
    renderPartner24hChart,
    renderPartnerPaymentsChart
  });
})();
