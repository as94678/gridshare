// GridShare Prototype — Customer Portal State & Event Controller

(function () {
  'use strict';

  const DATA = window.GridShareData;
  const CALC = window.GridShareCalc;
  const VIEWS = Object.assign({}, window.GridShareViews, window.GridShareViewsAnalytics);

  const VIEW_TITLES = {
    overview: 'Overview',
    partners: 'Neighbor Partners',
    financials: 'Expenses & Fees',
    trucks: 'My Electric Trucks'
  };

  let state = {
    activeView: 'overview',
    selectedHour: 1, // 01:00 overnight charging window where 3 trucks borrow partner power
    isPlaying: false,
    spikeActive: false,
    searchQuery: '',
    filterIndustry: 'all',
    profile: Object.assign({}, DATA.DEFAULT_PROFILE),
    pricing: Object.assign({}, DATA.DEFAULT_PRICING),
    partners: DATA.INITIAL_PARTNERS.slice(),
    detailPartnerId: null
  };

  let playTimer = null;
  let toastTimer = null;

  function setState(patch) {
    state = Object.assign({}, state, patch);
    render();
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  function runSim() {
    const spikeConfig = state.spikeActive
      ? { active: true, hour: state.selectedHour }
      : { active: false };
    return CALC.computeSimulation(state.profile, state.partners, state.pricing, spikeConfig);
  }

  function renderSidebarMeta(sim) {
    const el = document.getElementById('sidebar-account-meta');
    if (el) {
      el.innerHTML = `
        <div class="hub-meta-row"><span>City</span><strong>${state.profile.city}</strong></div>
        <div class="hub-meta-row"><span>Fleet</span><strong>${state.profile.truckCount} Electric Trucks</strong></div>
        <div class="hub-meta-row"><span>Own Grid</span><strong style="color:#ea580c;">${state.profile.ownContractedKw} kW</strong></div>
        <div class="hub-meta-row"><span>Peak Need</span><strong style="color:#15803d;">${sim.summary.peakMyDemandKw} kW</strong></div>
      `;
    }

    const pBadge = document.getElementById('nav-partner-count');
    if (pBadge) pBadge.textContent = `${sim.summary.connectedCount}/${sim.summary.totalPartnersCount}`;

    const tLabel = document.getElementById('nav-trucks-label');
    if (tLabel) tLabel.textContent = `My ${state.profile.truckCount} Trucks`;

    const subEl = document.getElementById('sidebar-sub-price');
    if (subEl) subEl.textContent = `€${Math.round(state.pricing.subscriptionFeeEur)} / mo Plan`;
  }

  function renderTopbarStatus(sim) {
    const hr = sim.hours[state.selectedHour];
    const pill = document.getElementById('curtailment-status-pill');
    const text = document.getElementById('curtailment-status-text');
    const spikeBtn = document.getElementById('btn-trigger-spike');

    if (hr.curtailmentTriggered) {
      pill.className = 'status-pill status-warn';
      text.textContent = `95% Guard • -${Math.round(hr.curtailedTotalKw)} kW`;
    } else if (hr.unservedShortageKw > 0) {
      pill.className = 'status-pill status-warn';
      text.textContent = `Shortage • -${Math.round(hr.unservedShortageKw)} kW`;
    } else {
      pill.className = 'status-pill status-ok';
      text.textContent = `95% Guard • ${hr.hubUtilizationPct}%`;
    }

    if (spikeBtn) {
      spikeBtn.className = state.spikeActive ? 'btn btn-orange btn-sm' : 'btn btn-orange-outline btn-sm';
      spikeBtn.textContent = state.spikeActive ? '✕ Clear Spike' : '⚡ Spike Test';
    }
  }

  function render() {
    const sim = runSim();

    document.getElementById('page-title').textContent =
      state.activeView === 'trucks'
        ? `My ${state.profile.truckCount} Electric Trucks`
        : (VIEW_TITLES[state.activeView] || 'Overview');

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === state.activeView);
    });

    renderSidebarMeta(sim);
    renderTopbarStatus(sim);

    const container = document.getElementById('view-container');
    const ctx = { sim, state };
    let html = '';

    if (state.activeView === 'overview') html = VIEWS.renderOverviewView(ctx);
    else if (state.activeView === 'partners') html = VIEWS.renderPartnersView(ctx);
    else if (state.activeView === 'financials') html = VIEWS.renderFinancialsView(ctx);
    else if (state.activeView === 'trucks') html = VIEWS.renderTrucksView(ctx);

    container.innerHTML = html;
    bindViewEvents(sim);

    if (state.detailPartnerId) {
      renderDetailModal(sim);
    }
  }

  function renderDetailModal(sim) {
    const modal = document.getElementById('partner-detail-modal');
    const partner = state.partners.find((p) => p.id === state.detailPartnerId);
    if (!partner) {
      modal.classList.add('hidden');
      return;
    }

    document.getElementById('detail-modal-title').textContent = partner.name;
    document.getElementById('detail-modal-subtitle').textContent =
      `${partner.industry} • ${partner.park}, Venlo • ${partner.distanceKm} km from your depot`;
    document.getElementById('detail-modal-body').innerHTML =
      VIEWS.renderPartnerDetailModal(partner, sim, state.selectedHour);
    modal.classList.remove('hidden');
  }

  function togglePlayback() {
    if (state.isPlaying) {
      clearInterval(playTimer);
      playTimer = null;
      setState({ isPlaying: false });
    } else {
      setState({ isPlaying: true });
      playTimer = setInterval(() => {
        setState({ selectedHour: (state.selectedHour + 1) % 24 });
      }, 900);
    }
  }

  function toggleSpike() {
    const next = !state.spikeActive;
    setState({ spikeActive: next });
    showToast(next
      ? `⚡ Grid spike simulated at ${String(state.selectedHour).padStart(2, '0')}:00 — Priority trucks protected!`
      : 'Grid spike cleared');
  }

  function exportCsv(sim) {
    const s = sim.summary;
    const lines = [
      'Category,Partner,Industry,Shared kWh/mo,Peak Shared kW,I Pay EUR,Partner Profit EUR'
    ];
    sim.partnerFinancials.filter((f) => f.connected).forEach((r) => {
      lines.push([
        'Partner Sharing',
        `"${r.name.replace(/"/g, '""')}"`,
        `"${r.industry}"`,
        r.monthlySharedKwh,
        r.peakSharedKw,
        r.totalPaidToPartnerEur,
        r.partnerNetProfitEur
      ].join(','));
    });
    lines.push(`Own Electric & Grid Bill,"${state.profile.companyName}","Logistics",${s.myOwnMonthlyKwh},${state.profile.ownContractedKw},${s.ownTotalBillEur},0`);
    lines.push(`Platform Subscription,"GridShare SaaS","Subscription",0,0,${s.subscriptionFeeEur},0`);
    lines.push(`TOTAL MONTHLY COST,"All","",${s.myTotalMonthlyKwh},${s.peakMyDemandKw},${s.totalExpenseWithGridShareEur},${s.totalPartnersProfitEur}`);

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GridShare_Venlo_Monthly_Expense.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Monthly expense statement exported (CSV)');
  }

  function bindViewEvents(sim) {
    const playBtn = document.getElementById('btn-play-24h');
    if (playBtn) playBtn.addEventListener('click', togglePlayback);

    const slider = document.getElementById('hour-slider');
    if (slider) {
      slider.addEventListener('input', (e) => setState({ selectedHour: Number(e.target.value) }));
    }

    document.querySelectorAll('[data-jump-hour]').forEach((btn) => {
      btn.addEventListener('click', () => setState({ selectedHour: Number(btn.dataset.jumpHour) }));
    });

    document.querySelectorAll('.chart-hour-col').forEach((col) => {
      col.addEventListener('click', () => setState({ selectedHour: Number(col.dataset.hour) }));
    });

    document.querySelectorAll('[data-action="toggle-spike"]').forEach((btn) => {
      btn.addEventListener('click', toggleSpike);
    });

    document.querySelectorAll('[data-goto-view]').forEach((btn) => {
      btn.addEventListener('click', () => setState({ activeView: btn.dataset.gotoView }));
    });

    // Connect / disconnect partner button (stopPropagation so it doesn't open modal)
    document.querySelectorAll('[data-toggle-partner]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.dataset.togglePartner;
        const nextPartners = state.partners.map((p) =>
          p.id === pid ? Object.assign({}, p, { connected: !p.connected }) : p
        );
        const changed = nextPartners.find((p) => p.id === pid);
        setState({ partners: nextPartners });
        showToast(changed.connected ? `Connected ${changed.name}` : `Disconnected ${changed.name}`);
      });
    });

    document.querySelectorAll('[data-open-partner]').forEach((el) => {
      el.addEventListener('click', () => setState({ detailPartnerId: el.dataset.openPartner }));
    });

    document.querySelectorAll('[data-industry-chip]').forEach((chip) => {
      chip.addEventListener('click', () => setState({ filterIndustry: chip.dataset.industryChip }));
    });

    const searchInput = document.getElementById('partner-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const val = e.target.value;
        const pos = e.target.selectionStart;
        setState({ searchQuery: val });
        const refocused = document.getElementById('partner-search');
        if (refocused) {
          refocused.focus();
          refocused.setSelectionRange(pos, pos);
        }
      });
    }

    // Live fleet/depot sliders (trucks & own capacity)
    document.querySelectorAll('[data-profile]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const key = e.target.dataset.profile;
        const nextProfile = Object.assign({}, state.profile, { [key]: Number(e.target.value) });
        setState({ profile: nextProfile });
      });
    });

    // Live pricing & subscription sliders
    document.querySelectorAll('[data-pricing]').forEach((input) => {
      input.addEventListener('input', (e) => {
        const key = e.target.dataset.pricing;
        const nextPricing = Object.assign({}, state.pricing, { [key]: Number(e.target.value) });
        setState({ pricing: nextPricing });
      });
    });

    const resetBtn = document.getElementById('btn-reset-pricing');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        setState({ pricing: Object.assign({}, DATA.DEFAULT_PRICING) });
        showToast('Rates & subscription reset to defaults');
      });
    }

    const csvBtn = document.getElementById('btn-export-csv');
    if (csvBtn) csvBtn.addEventListener('click', () => exportCsv(sim));
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => setState({ activeView: btn.dataset.view }));
    });

    document.getElementById('btn-trigger-spike').addEventListener('click', toggleSpike);

    const closeDetail = () => {
      document.getElementById('partner-detail-modal').classList.add('hidden');
      state = Object.assign({}, state, { detailPartnerId: null });
    };
    document.getElementById('btn-close-detail').addEventListener('click', closeDetail);
    document.getElementById('partner-detail-modal').addEventListener('click', (e) => {
      if (e.target.id === 'partner-detail-modal') closeDetail();
    });

    const addModal = document.getElementById('add-partner-modal');
    const openAdd = () => addModal.classList.remove('hidden');
    const closeAdd = () => addModal.classList.add('hidden');

    document.getElementById('btn-open-add-partner').addEventListener('click', openAdd);
    document.getElementById('btn-close-add').addEventListener('click', closeAdd);
    document.getElementById('btn-cancel-add').addEventListener('click', closeAdd);
    addModal.addEventListener('click', (e) => {
      if (e.target.id === 'add-partner-modal') closeAdd();
    });

    document.getElementById('add-partner-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('new-name').value.trim();
      const industry = document.getElementById('new-industry').value;
      const park = document.getElementById('new-park').value.trim() || 'Trade Port Noord';
      const contractedKw = Math.max(200, Number(document.getElementById('new-contracted').value) || 900);
      const solarKw = Math.max(0, Number(document.getElementById('new-solar').value) || 0);

      if (!name) return;

      const newPartner = {
        id: 'ptn-custom-' + Date.now(),
        name,
        industry,
        park,
        distanceKm: 0.6,
        connected: true,
        contractedKw,
        solarKw,
        bessKwh: industry === 'Data Center' ? 600 : 150,
        flexibleLoadKw: 90,
        rateMultiplier: 1.0,
        protocol: industry === 'Data Center' ? 'Modbus TCP + OpenADR' : 'Modbus TCP + S2',
        contact: 'Partner Operations',
        ownLoad24h: CALC.generatePartnerLoad24h(industry, contractedKw)
      };

      closeAdd();
      e.target.reset();
      setState({ partners: state.partners.concat([newPartner]) });
      showToast(`Added & connected "${name}" (${contractedKw} kW)`);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDetail();
        closeAdd();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindGlobalEvents();
    render();
  });
})();
