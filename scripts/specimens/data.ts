import type { Specimen } from './schema';

/**
 * HTS codes printed on the specimens, chosen from the built tariff index (`searchHts`, then `lookupHts`)
 * on 2026-11-15. `rateText` is the index `general` text copied character for character. Every rate is
 * one `parseRateText` supports. None of these lines prints an AD/CVD or Chapter 99 note.
 */
export const HTS_PICKS = [
  { hts: '3924.10.20.00', rateText: '6.5%', goods: 'plastic plates, cups, bowls and serving dishes' },
  { hts: '3924.10.40.00', rateText: '3.4%', goods: 'other plastic tableware and kitchenware' },
  { hts: '4202.32.10.00', rateText: '12.1¢/kg + 4.6%', goods: 'pocket or handbag articles, outer surface of reinforced or laminated plastic sheeting' },
  { hts: '4202.92.31', rateText: '17.6%', goods: 'backpacks with an outer surface of man-made fibers' },
  { hts: '6302.60.00', rateText: '9.1%', goods: 'toilet and kitchen linen of cotton terry toweling' },
  { hts: '6302.91.00', rateText: '9.2%', goods: 'other toilet and kitchen linen of cotton' },
  { hts: '6307.10.20', rateText: '5.3%', goods: 'other dishcloths, dusters and cleaning cloths' },
  { hts: '7117.19.90.00', rateText: '11%', goods: 'other imitation jewelry of base metal' },
  { hts: '9403.60.80', rateText: 'Free', goods: 'other wooden furniture' },
] as const;

/**
 * Filer codes (the first three characters of an entry number) used on specimens. Real filer codes are
 * assigned by CBP; these are invented, ZZ9 style, so a specimen entry number cannot point at a real entry.
 */
export const RESERVED_FAKE_FILER_CODES = ['ZZ9'] as const;

/** Every figure below is a literal typed by a person, never engine output (see design.md, Decisions). */
const specimen1: Specimen = {
  specimenId: 'specimen-1-form28',
  kind: 'cbp_form_28',
  noticeType: 'Request for Information',
  actionType: null,
  entryNumber: 'ZZ9-0417726-3',
  dates: { entry: '2026-10-05', notice: '2026-10-21', responseDeadline: '2026-11-20' },
  importer: { name: 'Hollowmere Home Goods LLC', address: '418 Larch Hollow Road, Asheville, NC 28801' },
  port: 'Savannah, GA',
  courier: null,
  informationRequested: [
    'Commercial invoice and packing list for every line on this entry',
    'Specification sheet giving the material and construction of each item',
    'Photographs of the kitchen towels showing the weave of the fabric',
    'Statement of whether the plates are sold for household or commercial use',
    'Proof of payment to the seller for the goods on this entry',
  ],
  lines: [
    {
      n: 1,
      description: 'Melamine dinner plates and bowls',
      hts: '3924.10.20.00',
      value: '3240.00',
      quantity: '410',
      unit: 'kg',
      rateText: '6.5%',
      dutyStated: null,
    },
    {
      n: 2,
      description: 'Cotton terry kitchen towels',
      hts: '6302.60.00',
      value: '1875.00',
      quantity: '150',
      unit: 'doz.',
      rateText: '9.1%',
      dutyStated: null,
    },
    {
      n: 3,
      description: 'Acacia wood kitchen carts',
      hts: '9403.60.80',
      value: '2160.00',
      quantity: '24',
      unit: 'No.',
      rateText: 'Free',
      dutyStated: null,
    },
  ],
  fees: [],
  statedTotals: [],
  notes: [],
};

const specimen2: Specimen = {
  specimenId: 'specimen-2-form29',
  kind: 'cbp_form_29',
  noticeType: 'Notice of Action',
  actionType: 'rate_advance',
  entryNumber: 'ZZ9-0423518-7',
  dates: { entry: '2026-10-08', notice: '2026-10-27', responseDeadline: '2026-11-16' },
  importer: { name: 'Fernhollow Supply LLC', address: '2210 Quarry Mill Drive, Boise, ID 83702' },
  port: 'Long Beach, CA',
  courier: null,
  informationRequested: [],
  lines: [
    {
      n: 1,
      description: 'Cotton waffle-weave kitchen towels',
      hts: '6302.91.00',
      value: '112350.00',
      quantity: '7480',
      unit: 'doz.',
      rateText: '9.2%',
      dutyStated: '10336.20',
    },
    {
      n: 2,
      description: 'Card wallets, outer surface of laminated plastic sheeting',
      hts: '4202.32.10.00',
      value: '57870.00',
      quantity: '4340',
      unit: 'kg',
      rateText: '12.1¢/kg + 4.6%',
      dutyStated: '3187.16',
    },
    {
      n: 3,
      description: 'Acacia wood side tables',
      hts: '9403.60.80',
      value: '84000.00',
      quantity: '930',
      unit: 'No.',
      rateText: 'Free',
      dutyStated: '0.00',
    },
    {
      n: 4,
      description: 'Melamine dinner plates',
      hts: '3924.10.20.00',
      value: '45500.00',
      quantity: '5200',
      unit: 'kg',
      rateText: '6.5%',
      dutyStated: '2957.50',
    },
  ],
  fees: [
    // Planted: 0.3464% of 299720.00 with no cap. The FY 2027 fee table (CBP Dec. 26-14, 91 FR 48398) caps the MPF at
    // 670.86 for entries from 2026-10-01, so the notice overcharges by 367.37.
    { name: 'Merchandise Processing Fee', kind: 'mpf', stated: '1038.23', plantedError: true, expectedFee: '670.86' },
  ],
  statedTotals: [
    { name: 'Total entered value', stated: '299720.00' },
    { name: 'Total duty', stated: '16480.86' },
    { name: 'Total amount due', stated: '17519.09' },
  ],
  notes: [
    'The MPF is a planted error: the ad valorem percentage of the total entered value, without the fee-table maximum, an overcharge.',
    'Every line duty is right. Total amount due is the arithmetic sum of the stated line duties and the stated MPF, so it carries the planted error.',
  ],
};

const specimen3: Specimen = {
  specimenId: 'specimen-3-courier',
  kind: 'courier_duty_invoice',
  noticeType: 'Duty and Tax Invoice',
  actionType: null,
  entryNumber: 'ZZ9-0431962-4',
  dates: { entry: '2026-10-14', notice: '2026-10-19', responseDeadline: '2026-11-02' },
  importer: { name: 'Marigold Thimble Studio', address: '9 Wrenfield Court, Portland, OR 97214' },
  port: null,
  courier: { name: 'Tumbleweed Air Parcel', invoiceNumber: 'TAP-448120', waybill: '7731 0492 5586' },
  informationRequested: [],
  lines: [
    {
      n: 1,
      description: 'Base metal fashion earrings',
      hts: '7117.19.90.00',
      value: '860.00',
      quantity: '6',
      unit: 'kg',
      rateText: '11%',
      dutyStated: '94.60',
    },
    {
      n: 2,
      description: 'Microfiber cleaning cloths',
      hts: '6307.10.20',
      value: '540.00',
      quantity: '40',
      unit: 'doz.',
      rateText: '5.3%',
      dutyStated: '28.62',
    },
    {
      n: 3,
      description: 'Plastic kitchen utensils',
      hts: '3924.10.40.00',
      value: '780.00',
      quantity: '120',
      unit: 'No.',
      rateText: '3.4%',
      dutyStated: '26.52',
    },
  ],
  fees: [
    // Planted: the formal-entry MPF minimum (34.58) charged on an informal entry. A shipment of 2,500 or less may be
    // entered informally (19 CFR 143.21(a)); the FY 2027 informal-entry MPF, automated and not prepared by CBP, is 2.77
    // (CBP Dec. 26-14, 91 FR 48398, Table 2). The invoice overcharges by 31.81.
    { name: 'Merchandise Processing Fee (informal entry)', kind: 'mpf', stated: '34.58', plantedError: true, expectedFee: '2.77' },
    { name: 'Duty disbursement fee', kind: 'courier_fee', stated: '18.00' },
  ],
  statedTotals: [
    { name: 'Total entered value', stated: '2180.00' },
    { name: 'Total payable', stated: '202.32' },
  ],
  notes: [
    'The MPF is a planted error: the formal-entry minimum charged on an informal entry, where the FY 2027 informal-entry MPF is 2.77.',
    'The duty disbursement fee is the courier’s own charge, not a government fee. The duty engine has no formula for it.',
    'Total payable is the arithmetic sum of the stated line duties, the stated MPF and the duty disbursement fee.',
  ],
};

/**
 * A Form 29 rate advance at the wrong rate: line 2 prints its declared code, 4202.32.10.00 (card wallets of laminated
 * plastic sheeting, general rate 12.1¢/kg + 4.6% in the 2026 HTS Revision 23 snapshot), but applies 20%, the rate of
 * the neighbouring subheading 4202.32.20.00. The arithmetic at the printed rate is right; the rate is not. The MPF is
 * right (capped at 670.86).
 */
const specimen4: Specimen = {
  specimenId: 'specimen-4-form29-rate',
  kind: 'cbp_form_29',
  noticeType: 'Notice of Action',
  actionType: 'rate_advance',
  entryNumber: 'ZZ9-0427705-2',
  dates: { entry: '2026-10-09', notice: '2026-10-28', responseDeadline: '2026-11-17' },
  importer: { name: 'Fernhollow Supply LLC', address: '2210 Quarry Mill Drive, Boise, ID 83702' },
  port: 'Long Beach, CA',
  courier: null,
  informationRequested: [],
  lines: [
    { n: 1, description: 'Cotton waffle-weave kitchen towels', hts: '6302.91.00', value: '112350.00', quantity: '7480', unit: 'doz.', rateText: '9.2%', dutyStated: '10336.20' },
    {
      n: 2,
      description: 'Card wallets, outer surface of laminated plastic sheeting',
      hts: '4202.32.10.00',
      value: '57870.00',
      quantity: '4340',
      unit: 'kg',
      // Planted: the 20% rate of 4202.32.20.00 applied under the declared code 4202.32.10.00.
      rateText: '20%',
      dutyStated: '11574.00',
      plantedError: true,
      expectedDuty: '3187.16',
    },
    { n: 3, description: 'Acacia wood side tables', hts: '9403.60.80', value: '84000.00', quantity: '930', unit: 'No.', rateText: 'Free', dutyStated: '0.00' },
    { n: 4, description: 'Melamine dinner plates', hts: '3924.10.20.00', value: '45500.00', quantity: '5200', unit: 'kg', rateText: '6.5%', dutyStated: '2957.50' },
  ],
  fees: [{ name: 'Merchandise Processing Fee', kind: 'mpf', stated: '670.86' }],
  statedTotals: [
    { name: 'Total entered value', stated: '299720.00' },
    { name: 'Total duty', stated: '24867.70' },
    { name: 'Total amount due', stated: '25538.56' },
  ],
  notes: [
    'Line 2 is a planted error: the rate of 4202.32.20.00 (20%) applied under the declared code 4202.32.10.00, whose general rate is 12.1¢/kg + 4.6%.',
    'The arithmetic at the printed rate is right; only the rate is wrong. Total duty and Total amount due carry the planted error.',
  ],
};

/**
 * A Form 29 rate advance that adds Section 301 duty to goods that are not of China. Line 1, polyester backpacks of
 * Vietnamese origin, carries a 25% Section 301 line under heading 9903.88.03 (List 3, chapter 99 U.S. note 20(f) of
 * the 2026 HTS Revision 23). Heading 9903.88.03 applies only to products of China, so the 301 duty on line 2 should
 * be 0.00. Line 4 is a correct 301 charge: cotton kitchen towels of Chinese origin, on List 4A (9903.88.15) at 7.5%.
 * Each line's arithmetic is right at its printed rate. The MPF is right.
 */
const specimen5: Specimen = {
  specimenId: 'specimen-5-form29-301',
  kind: 'cbp_form_29',
  noticeType: 'Notice of Action',
  actionType: 'rate_advance',
  entryNumber: 'ZZ9-0429318-6',
  dates: { entry: '2026-10-12', notice: '2026-10-30', responseDeadline: '2026-11-19' },
  importer: { name: 'Brackenfold Outfitters LLC', address: '77 Tannery Row, Richmond, VA 23219' },
  port: 'Savannah, GA',
  courier: null,
  informationRequested: [],
  lines: [
    { n: 1, description: 'Polyester backpacks (origin: Vietnam)', hts: '4202.92.31', value: '96400.00', quantity: '8200', unit: 'No.', rateText: '17.6%', dutyStated: '16966.40' },
    {
      n: 2,
      description: 'Section 301 duty on line 1',
      hts: '9903.88.03',
      value: '96400.00',
      quantity: null,
      unit: null,
      // Planted: List 3 duty on a product of Vietnam. Heading 9903.88.03 applies only to products of China.
      rateText: '25%',
      dutyStated: '24100.00',
      plantedError: true,
      expectedDuty: '0.00',
    },
    { n: 3, description: 'Cotton waffle-weave kitchen towels (origin: China)', hts: '6302.91.00', value: '52300.00', quantity: '3480', unit: 'doz.', rateText: '9.2%', dutyStated: '4811.60' },
    { n: 4, description: 'Section 301 duty on line 3', hts: '9903.88.15', value: '52300.00', quantity: null, unit: null, rateText: '7.5%', dutyStated: '3922.50' },
  ],
  fees: [{ name: 'Merchandise Processing Fee', kind: 'mpf', stated: '515.10' }],
  statedTotals: [
    { name: 'Total entered value', stated: '148700.00' },
    { name: 'Total duty', stated: '49800.50' },
    { name: 'Total amount due', stated: '50315.60' },
  ],
  notes: [
    'Line 2 is a planted error: Section 301 List 3 duty (9903.88.03, 25%) charged on line 1, whose origin is Vietnam. The heading applies only to products of China, so its duty should be 0.00.',
    'Line 4 is a correct Section 301 charge: line 3 is of China and 6302.91.00 is on List 4A (9903.88.15, 7.5%).',
    'Lines 2 and 4 repeat the value of the line they cover; the total entered value counts lines 1 and 3 only. Total duty and Total amount due carry the planted error.',
  ],
};

export const SPECIMENS: Specimen[] = [specimen1, specimen2, specimen3, specimen4, specimen5];
