// GridShare Prototype — Customer-Centric Capacity & Subscription Clearing Engine
// Pure immutable functions: calculates my 3-truck capacity gap, neighbor partner supply,
// my payments to each partner, each partner's sharing profit, and GridShare's subscription fee.

window.GridShareCalc = (function () {
  'use strict';

  // Normalized 24h charging curve for overnight e-truck depot charging (00:00 - 23:00)
  // Peaks 22:00 - 03:00 when trucks are parked; minimal midday top-up
  const FLEET_SHAPE_24H = Object.freeze([
    0.96, 1.00, 0.98, 0.88, 0.72, 0.45,
    0.12, 0.05, 0.04, 0.04, 0.06, 0.08,
    0.14, 0.12, 0.06, 0.05, 0.10, 0.22,
    0.45, 0.68, 0.84, 0.92, 0.96, 0.98
  ]);

  function buildMyDemand24h(profile) {
    const trucks = Math.max(1, Number(profile.truckCount) || 3);
    const chargerKw = Number(profile.chargerKwPerTruck) || 105;
    const baseKw = Number(profile.depotBaseLoadKw) || 25;
    const maxTruckLoad = trucks * chargerKw;

    return FLEET_SHAPE_24H.map((factor, h) => {
      const depotKw = (h >= 7 && h < 18) ? baseKw + 15 : baseKw;
      return Math.round(depotKw + maxTruckLoad * factor);
    });
  }

  /**
   * Computes 24-hour capacity flow between My Logistics Company and all Neighbor Partners.
   */
  function computeSimulation(profile, partners, pricing, spikeConfig) {
    const myDemand24h = buildMyDemand24h(profile);
    const connectedPartners = partners.filter((p) => p.connected);

    const totalHubContractedKw =
      profile.ownContractedKw +
      connectedPartners.reduce((s, p) => s + p.contractedKw, 0);
    const hubCurtailLimitKw = totalHubContractedKw * (pricing.curtailmentLimitPct / 100);

    const spikeActive = Boolean(spikeConfig && spikeConfig.active);
    const spikeHour = spikeActive ? spikeConfig.hour : -1;

    const hours = [];

    for (let h = 0; h < 24; h++) {
      const myRawDemandKw = myDemand24h[h];

      // Partner base load + optional stress-test surge
      const baseHubLoad = myRawDemandKw + connectedPartners.reduce((s, p) => s + (p.ownLoad24h[h] || 0), 0);
      const spikeTotalKw = (spikeActive && h === spikeHour)
        ? Math.max(300, Math.round(totalHubContractedKw * 0.99 - baseHubLoad))
        : 0;
      const perPartnerSpike = connectedPartners.length > 0
        ? Math.round(spikeTotalKw / connectedPartners.length)
        : 0;

      const rawHubLoadKw = baseHubLoad + spikeTotalKw;
      const neededCurtailKw = Math.max(0, rawHubLoadKw - hubCurtailLimitKw);
      const curtailmentTriggered = neededCurtailKw > 0;

      // Curtail flexible loads first (partner HVAC/BESS + my flexible truck TRK-03 max 50 kW)
      const myFlexCap = 50;
      const partnersFlexTotal = connectedPartners.reduce((s, p) => s + (p.flexibleLoadKw || 0), 0);
      const totalFlexPool = myFlexCap + partnersFlexTotal;

      const myCurtailedKw = (curtailmentTriggered && totalFlexPool > 0)
        ? Math.min(myFlexCap, Math.round(neededCurtailKw * (myFlexCap / totalFlexPool)))
        : 0;

      const myEffectiveDemandKw = Math.max(0, myRawDemandKw - myCurtailedKw);
      const myOwnSuppliedKw = Math.min(myEffectiveDemandKw, profile.ownContractedKw);
      const neededFromPartnersKw = Math.max(0, myEffectiveDemandKw - profile.ownContractedKw);

      // Compute each partner's available spare headroom at hour h
      const partnerStates = partners.map((p) => {
        const rawPartnerLoad = (p.ownLoad24h[h] || 0) + (p.connected ? perPartnerSpike : 0);
        const partnerCurtailedKw = (p.connected && curtailmentTriggered && totalFlexPool > 0)
          ? Math.min(p.flexibleLoadKw || 0, Math.round(neededCurtailKw * ((p.flexibleLoadKw || 0) / totalFlexPool)))
          : 0;
        const ownUsedKw = Math.max(0, rawPartnerLoad - partnerCurtailedKw);
        const spareHeadroomKw = p.connected ? Math.max(0, p.contractedKw - ownUsedKw) : 0;

        return {
          partnerId: p.id,
          name: p.name,
          industry: p.industry,
          connected: p.connected,
          contractedKw: p.contractedKw,
          ownUsedKw,
          curtailedKw: partnerCurtailedKw,
          spareHeadroomKw,
          sharedToMeKw: 0
        };
      });

      const totalAvailableSpareKw = partnerStates.reduce((s, p) => s + p.spareHeadroomKw, 0);
      const borrowedFromPartnersKw = Math.min(neededFromPartnersKw, totalAvailableSpareKw);
      const unservedShortageKw = Math.max(0, neededFromPartnersKw - totalAvailableSpareKw);

      // Allocate my borrowed capacity across connected partners proportional to spare headroom
      const finalPartnerStates = partnerStates.map((ps) => {
        const sharedToMeKw = (totalAvailableSpareKw > 0 && ps.spareHeadroomKw > 0 && borrowedFromPartnersKw > 0)
          ? Number(((ps.spareHeadroomKw / totalAvailableSpareKw) * borrowedFromPartnersKw).toFixed(1))
          : 0;
        return Object.assign({}, ps, { sharedToMeKw });
      });

      const curtailedTotalKw = myCurtailedKw + finalPartnerStates.reduce((s, p) => s + p.curtailedKw, 0);
      const effectiveHubLoadKw = myEffectiveDemandKw + finalPartnerStates.filter((p) => p.connected).reduce((s, p) => s + p.ownUsedKw, 0);
      const hubUtilizationPct = totalHubContractedKw > 0
        ? Number(((effectiveHubLoadKw / totalHubContractedKw) * 100).toFixed(1))
        : 0;

      hours.push({
        hour: h,
        label: String(h).padStart(2, '0') + ':00',
        myRawDemandKw,
        myEffectiveDemandKw,
        myCurtailedKw,
        myOwnSuppliedKw,
        borrowedFromPartnersKw: Number(borrowedFromPartnersKw.toFixed(1)),
        unservedShortageKw: Number(unservedShortageKw.toFixed(1)),
        totalAvailableSpareKw: Number(totalAvailableSpareKw.toFixed(1)),
        totalHubContractedKw,
        hubCurtailLimitKw: Number(hubCurtailLimitKw.toFixed(1)),
        effectiveHubLoadKw: Number(effectiveHubLoadKw.toFixed(1)),
        hubUtilizationPct,
        curtailedTotalKw: Number(curtailedTotalKw.toFixed(1)),
        curtailmentTriggered,
        partners: finalPartnerStates
      });
    }

    // Monthly Financial Calculations
    const days = pricing.daysPerMonth;
    const myOwnMonthlyKwh = Math.round(hours.reduce((s, hr) => s + hr.myOwnSuppliedKw, 0) * days);
    const totalBorrowedMonthlyKwh = Math.round(hours.reduce((s, hr) => s + hr.borrowedFromPartnersKw, 0) * days);
    const myTotalMonthlyKwh = myOwnMonthlyKwh + totalBorrowedMonthlyKwh;
    const peakMyDemandKw = Math.max(...hours.map((hr) => hr.myEffectiveDemandKw));
    const peakBorrowedKw = Math.max(...hours.map((hr) => hr.borrowedFromPartnersKw));
    const maxShortageKw = Math.max(...hours.map((hr) => hr.unservedShortageKw));

    // 1. My Own Electric Bill (own grid supply + own Enexis 150 kW transport fee)
    const ownEnergyCostEur = Math.round(myOwnMonthlyKwh * pricing.ownEnergyRate);
    const ownDsoGridFeeEur = Math.round(profile.ownContractedKw * pricing.dsoGridFeePerKw);
    const ownTotalBillEur = ownEnergyCostEur + ownDsoGridFeeEur;

    // 2. Itemized Payments to Each Neighbor Partner & Their Sharing Profit
    const partnerFinancials = partners.map((p) => {
      let dailySharedKwh = 0;
      let peakSharedKw = 0;
      let maxSpareKw = 0;
      let avgOwnUsedKw = 0;

      hours.forEach((hr) => {
        const ps = hr.partners.find((x) => x.partnerId === p.id);
        if (!ps) return;
        dailySharedKwh += ps.sharedToMeKw;
        avgOwnUsedKw += ps.ownUsedKw / 24;
        if (ps.sharedToMeKw > peakSharedKw) peakSharedKw = ps.sharedToMeKw;
        if (ps.spareHeadroomKw > maxSpareKw) maxSpareKw = ps.spareHeadroomKw;
      });

      const monthlySharedKwh = Math.round(dailySharedKwh * days);
      const effectiveRate = Number((pricing.partnerSharingRate * (p.rateMultiplier || 1)).toFixed(3));
      const energyPaymentEur = Math.round(monthlySharedKwh * effectiveRate);
      const capacityPaymentEur = Math.round(peakSharedKw * pricing.partnerCapacityFeePerKw);
      const totalPaidToPartnerEur = energyPaymentEur + capacityPaymentEur;

      // Partner's base energy pass-through cost vs. their pure sharing profit
      const partnerWholesaleCostEur = Math.round(monthlySharedKwh * pricing.partnerWholesaleCost);
      const partnerNetProfitEur = Math.max(0, totalPaidToPartnerEur - partnerWholesaleCostEur);

      return {
        partnerId: p.id,
        name: p.name,
        industry: p.industry,
        park: p.park,
        connected: p.connected,
        contractedKw: p.contractedKw,
        avgOwnUsedKw: Math.round(avgOwnUsedKw),
        maxSpareKw: Math.round(maxSpareKw),
        peakSharedKw: Number(peakSharedKw.toFixed(1)),
        monthlySharedKwh,
        effectiveRate,
        energyPaymentEur,
        capacityPaymentEur,
        totalPaidToPartnerEur,
        partnerWholesaleCostEur,
        partnerNetProfitEur
      };
    });

    const totalPaidToPartnersEur = partnerFinancials.reduce((s, r) => s + r.totalPaidToPartnerEur, 0);
    const totalPartnersProfitEur = partnerFinancials.reduce((s, r) => s + r.partnerNetProfitEur, 0);

    // 3. GridShare Monthly Subscription Fee (Our Business Model — 100% SaaS Subscription)
    const subscriptionFeeEur = Math.round(pricing.subscriptionFeeEur);

    // 4. Total Monthly Expense WITH GridShare vs. WITHOUT GridShare (Public Fast Charging)
    const totalExpenseWithGridShareEur = ownTotalBillEur + totalPaidToPartnersEur + subscriptionFeeEur;
    const altPublicChargingEur = Math.round(totalBorrowedMonthlyKwh * pricing.publicChargingRate);
    const totalExpenseWithoutGridShareEur = ownTotalBillEur + altPublicChargingEur;
    const myMonthlySavingsEur = totalExpenseWithoutGridShareEur - totalExpenseWithGridShareEur;
    const effectiveCostPerKwh = myTotalMonthlyKwh > 0
      ? Number((totalExpenseWithGridShareEur / myTotalMonthlyKwh).toFixed(3))
      : 0;

    return {
      hours,
      partnerFinancials,
      summary: {
        connectedCount: connectedPartners.length,
        totalPartnersCount: partners.length,
        totalHubContractedKw,
        peakMyDemandKw,
        peakBorrowedKw: Number(peakBorrowedKw.toFixed(1)),
        maxShortageKw: Number(maxShortageKw.toFixed(1)),
        myOwnMonthlyKwh,
        totalBorrowedMonthlyKwh,
        myTotalMonthlyKwh,
        ownEnergyCostEur,
        ownDsoGridFeeEur,
        ownTotalBillEur,
        totalPaidToPartnersEur,
        totalPartnersProfitEur,
        subscriptionFeeEur,
        totalExpenseWithGridShareEur,
        totalExpenseWithoutGridShareEur,
        altPublicChargingEur,
        myMonthlySavingsEur,
        effectiveCostPerKwh
      }
    };
  }

  function generatePartnerLoad24h(industry, contractedKw) {
    const cap = Number(contractedKw) || 800;
    const shapes = {
      'Data Center': [0.62, 0.61, 0.60, 0.60, 0.61, 0.63, 0.67, 0.72, 0.76, 0.79, 0.81, 0.82, 0.80, 0.79, 0.78, 0.77, 0.75, 0.73, 0.70, 0.67, 0.65, 0.64, 0.63, 0.62],
      'Manufacturing': [0.19, 0.18, 0.17, 0.17, 0.19, 0.25, 0.48, 0.78, 0.88, 0.91, 0.93, 0.92, 0.85, 0.89, 0.90, 0.83, 0.65, 0.43, 0.30, 0.24, 0.22, 0.20, 0.20, 0.19],
      'Cold Storage': [0.45, 0.43, 0.42, 0.42, 0.45, 0.52, 0.65, 0.78, 0.86, 0.90, 0.92, 0.89, 0.86, 0.88, 0.85, 0.80, 0.72, 0.64, 0.56, 0.52, 0.49, 0.47, 0.46, 0.45],
      'Solar & Warehousing': [0.18, 0.17, 0.17, 0.16, 0.17, 0.21, 0.28, 0.35, 0.41, 0.44, 0.46, 0.44, 0.41, 0.43, 0.40, 0.37, 0.32, 0.27, 0.24, 0.21, 0.20, 0.19, 0.19, 0.18],
      'Industrial Processing': [0.30, 0.28, 0.28, 0.28, 0.29, 0.37, 0.60, 0.81, 0.90, 0.93, 0.94, 0.93, 0.87, 0.91, 0.89, 0.80, 0.66, 0.49, 0.38, 0.34, 0.33, 0.31, 0.31, 0.30],
      'Logistics': [0.22, 0.21, 0.21, 0.21, 0.23, 0.31, 0.54, 0.80, 0.88, 0.91, 0.88, 0.83, 0.80, 0.85, 0.83, 0.74, 0.60, 0.45, 0.34, 0.28, 0.25, 0.24, 0.24, 0.22]
    };
    const arr = shapes[industry] || shapes['Manufacturing'];
    return arr.map((f) => Math.round(cap * f));
  }

  return Object.freeze({
    computeSimulation,
    generatePartnerLoad24h
  });
})();
