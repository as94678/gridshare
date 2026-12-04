// GridShare Prototype — Venlo Small Logistics Customer Portal Dataset
// Perspective: Small Venlo logistics operator (3 electric trucks, 150 kW own grid limit)
// Business Model: Flat monthly GridShare subscription fee (€0 for capacity donors)

window.GridShareData = (function () {
  'use strict';

  const DEFAULT_PROFILE = Object.freeze({
    companyName: 'Maasland Green Logistics',
    city: 'Venlo',
    park: 'Trade Port Noord',
    dso: 'Enexis',
    spvName: 'Coöperatie Trade Port Noord U.A.',
    truckCount: 3,
    ownContractedKw: 150,          // Own grid limit (too small for 3 e-trucks!)
    depotBaseLoadKw: 25,           // Office / warehouse lighting base load
    chargerKwPerTruck: 105         // Fast depot charging peak per e-truck
  });

  const DEFAULT_PRICING = Object.freeze({
    ownEnergyRate: 0.11,           // EUR / kWh (my own electricity contract)
    dsoGridFeePerKw: 6.80,         // EUR / kW / month (Enexis transport fee)
    partnerWholesaleCost: 0.095,   // EUR / kWh (partner's base off-peak cost)
    partnerSharingRate: 0.145,     // EUR / kWh (rate I pay partners for shared electricity)
    partnerCapacityFeePerKw: 3.50, // EUR / kW / month (headroom fee paid to partner)
    subscriptionFeeEur: 550,       // EUR / month — GridShare SaaS subscription (Our Revenue!)
    publicChargingRate: 0.46,      // EUR / kWh (alternative without GTO sharing)
    zeTruckFinePerDay: 320,        // EUR / truck (Venlo ZE-Zone fine from Jul 2027)
    curtailmentLimitPct: 95,       // 95% automated hardware guard
    daysPerMonth: 30
  });

  const INDUSTRY_META = Object.freeze({
    'Data Center': { color: '#15803d', bg: '#eaf8ee' },
    'Manufacturing': { color: '#d97706', bg: '#fef3c7' },
    'Cold Storage': { color: '#0f766e', bg: '#ecfdf5' },
    'Solar & Warehousing': { color: '#16a34a', bg: '#dcfce7' },
    'Industrial Processing': { color: '#c2410c', bg: '#ffedd5' },
    'Logistics': { color: '#ea580c', bg: '#fff3e8' }
  });

  // 6 Neighboring Partner Companies in Venlo (Trade Port Noord / Groot Boller / Fresh Park / Ubroek)
  // ownLoad24h: partner's own hourly electricity usage (kW) from 00:00 to 23:00
  const INITIAL_PARTNERS = Object.freeze([
    {
      id: 'ptn-dc-01',
      name: 'Limburg Edge Data Center',
      industry: 'Data Center',
      park: 'Trade Port Noord',
      distanceKm: 0.4,
      connected: true,
      contractedKw: 1200,
      solarKw: 180,
      bessKwh: 800,
      flexibleLoadKw: 140,
      rateMultiplier: 1.0,
      protocol: 'Modbus TCP + OpenADR',
      contact: 'R. Vermeer',
      ownLoad24h: [740, 730, 720, 720, 730, 760, 810, 870, 920, 950, 970, 980, 960, 950, 940, 920, 890, 860, 830, 800, 780, 760, 750, 745]
    },
    {
      id: 'ptn-mfg-01',
      name: 'Rijnland Precision Metals',
      industry: 'Manufacturing',
      park: 'Groot Boller',
      distanceKm: 0.7,
      connected: true,
      contractedKw: 950,
      solarKw: 300,
      bessKwh: 0,
      flexibleLoadKw: 90,
      rateMultiplier: 0.96,
      protocol: 'Modbus TCP + S2',
      contact: 'H. Peeters',
      ownLoad24h: [180, 170, 165, 165, 175, 240, 460, 740, 840, 870, 890, 880, 810, 850, 860, 790, 620, 410, 290, 230, 210, 195, 190, 185]
    },
    {
      id: 'ptn-cold-01',
      name: 'FreshPark Venlo Cold Storage',
      industry: 'Cold Storage',
      park: 'Fresh Park Venlo',
      distanceKm: 1.1,
      connected: true,
      contractedKw: 800,
      solarKw: 420,
      bessKwh: 250,
      flexibleLoadKw: 130,
      rateMultiplier: 0.98,
      protocol: 'BACnet + SunSpec',
      contact: 'L. Janssen',
      ownLoad24h: [360, 350, 340, 340, 360, 420, 520, 630, 690, 720, 740, 710, 690, 700, 680, 640, 580, 510, 450, 420, 390, 380, 370, 365]
    },
    {
      id: 'ptn-sol-01',
      name: 'Trade Port Solar Warehousing',
      industry: 'Solar & Warehousing',
      park: 'Trade Port Noord',
      distanceKm: 0.3,
      connected: true,
      contractedKw: 650,
      solarKw: 620,
      bessKwh: 400,
      flexibleLoadKw: 110,
      rateMultiplier: 0.92,
      protocol: 'SunSpec + S2',
      contact: 'S. Bakker',
      ownLoad24h: [120, 115, 115, 110, 115, 140, 180, 230, 270, 290, 300, 290, 270, 280, 260, 240, 210, 180, 155, 140, 130, 125, 125, 120]
    },
    {
      id: 'ptn-ind-01',
      name: 'Venlo Circular Plastics B.V.',
      industry: 'Industrial Processing',
      park: 'Ubroek',
      distanceKm: 1.4,
      connected: true,
      contractedKw: 700,
      solarKw: 150,
      bessKwh: 100,
      flexibleLoadKw: 85,
      rateMultiplier: 1.02,
      protocol: 'Modbus TCP',
      contact: 'K. Hendriks',
      ownLoad24h: [210, 200, 195, 195, 205, 260, 420, 570, 630, 650, 660, 650, 610, 640, 620, 560, 460, 340, 270, 240, 230, 220, 215, 210]
    },
    {
      id: 'ptn-log-02',
      name: 'Limburg Day-Shift Couriers',
      industry: 'Logistics',
      park: 'Groot Boller',
      distanceKm: 0.9,
      connected: false,
      contractedKw: 350,
      solarKw: 110,
      bessKwh: 150,
      flexibleLoadKw: 60,
      rateMultiplier: 1.0,
      protocol: 'OCPP 2.0.1',
      contact: 'P. Smits',
      ownLoad24h: [80, 75, 75, 75, 80, 110, 190, 280, 310, 320, 310, 290, 280, 300, 290, 260, 210, 160, 120, 100, 90, 85, 85, 80]
    }
  ]);

  // My 3 Electric Trucks (Venlo Depot)
  const MY_TRUCKS = Object.freeze([
    {
      id: 'TRK-01',
      model: 'DAF XD Electric (420 kWh)',
      route: 'Venlo → Düsseldorf',
      departure: '05:30',
      soc: 64,
      targetSoc: 98,
      chargerKw: 110,
      priority: 'Critical'
    },
    {
      id: 'TRK-02',
      model: 'Volvo FH Electric (540 kWh)',
      route: 'Venlo → Eindhoven Brainport',
      departure: '06:00',
      soc: 70,
      targetSoc: 95,
      chargerKw: 110,
      priority: 'Critical'
    },
    {
      id: 'TRK-03',
      model: 'Scania 25P Electric (300 kWh)',
      route: 'Venlo ZE-Zone City Delivery',
      departure: '07:15',
      soc: 78,
      targetSoc: 92,
      chargerKw: 95,
      priority: 'Flexible'
    }
  ]);

  return Object.freeze({
    DEFAULT_PROFILE,
    DEFAULT_PRICING,
    INDUSTRY_META,
    INITIAL_PARTNERS,
    MY_TRUCKS
  });
})();
