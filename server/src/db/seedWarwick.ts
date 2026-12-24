import { insert, all, updateById } from './firestore.js';

/** Verified local procedures for Warwick, the second municipality with local data.
 *  Every fact below comes from a City of Warwick or Warwick Sewer Authority page or document,
 *  read on 24 December 2026 (the URL is stored with each source). Inserted after all other
 *  seed data, so the ids of the original records do not change. last_verified_at stays null
 *  until a person checks each source, as for every other source. */
export async function seedWarwick() {
  const warwick = (await all<any>('municipalities')).find(m => m.name === 'Warwick');
  if (!warwick) throw new Error('seedWarwick: Warwick municipality missing');
  await updateById('municipalities', warwick.id, { coverage_status: 'partial', website: 'https://www.warwickri.gov' });

  const agency = async (level: string, name: string, dept: string | null, phone: string | null, address: string | null, website: string | null) =>
    (await insert('agencies', { municipality_id: warwick.id, level, name, department: dept, phone, email: null, address, website })).id as number;

  const planningId = await agency('municipal', 'City of Warwick', 'Planning Department', '(401) 738-2009', '3275 Post Road, Warwick, RI 02886', 'https://www.warwickri.gov/376/Planning-Department');
  const buildingId = await agency('municipal', 'City of Warwick', 'Building Department (Building Official)', '(401) 738-2007', '65 Centerville Road, 2nd Floor, Warwick, RI 02886', 'https://www.warwickri.gov/187/Building-Department');
  const fireId = await agency('municipal', 'Warwick Fire Department', 'Bureau of Fire Prevention (Fire Marshal)', '(401) 468-4050', '111 Veterans Memorial Drive, Warwick, RI 02886', 'https://www.warwickri.gov/314/Fire-Prevention');
  const sewerId = await agency('municipal', 'Warwick Sewer Authority', null, '(401) 468-4710', '125 Arthur W. Devine Boulevard, Warwick, RI 02886', 'https://www.warwicksewerauthority.com/');
  const waterId = await agency('utility', 'Warwick Water Division', 'Department of Public Works', null, null, 'https://www.warwickri.gov/467/Water-Division');

  const source = async (agencyId: number, authority: string, title: string, url: string, summary: string, content: string, feesNote: string | null, processing: string | null) =>
    (await insert('official_sources', {
      agency_id: agencyId, authority, title, url, summary, content,
      fees_note: feesNote, processing_estimate: processing,
      last_verified_at: null, doc_version: 'seed-curated', published_date: null, effective_date: null,
    })).id as number;

  const sPlanning = await source(planningId,
    'City of Warwick Planning Department',
    'Warwick Subdivision and Land Development Review Regulations (adopted 8 May 2024)',
    'https://www.warwickri.gov/DocumentCenter/View/535/City-of-Warwick-Subdivision-and-Land-Development-Review-Regulations-Adopted-5-8-2024',
    'Warwick\u2019s land development and subdivision review regulations under RIGL 45-23: minor and major land development, review stages, completeness periods and public notice.',
    `Warwick's Subdivision and Land Development Review Regulations, adopted by the Planning Board on 8 May 2024 under RIGL 45-23, set the review procedure. The administrative officer is the director of the Planning Department, the deputy director or the principal planner.
A multi-family or residential condominium development of nine units or fewer is a minor land development project; a project that exceeds the minor thresholds is a major land development project. (Mixed-use development with up to six dwelling units and 2,500 square feet or less of commercial space, and adaptive reuse in a residential zone giving fewer than nine units, are also minor.)
Major land development is reviewed by the Planning Board in master plan, preliminary plan and final plan stages after pre-application meetings; the administrative officer may combine stages. Completeness must be certified within 25 days for a master plan, 25 days for a preliminary plan and 15 days for a final plan.
A public hearing is held before the master plan decision. Notice is published at least 14 days before the hearing and mailed to owners within 200 feet of the project perimeter, or 400 feet where the site is zoned Residential A-40 or most nearby residential parcels are; the applicant pays for notice. Master plans are sent for comment to the departments of public works, fire, police and building and zoning.
The Planning Board's application, checklists and notice affidavit are on the City's Planning Board page. The major land development checklist includes a Class I survey, drainage and soil erosion and sediment control plans, a water supply analysis (domestic and fire), Fire Department review, a traffic impact analysis, and application, engineering inspection and recording fees. The Warwick Sewer Authority reviews development plans for the Planning Board process through its Application for Plan Review.`,
    'The checklist lists application, engineering inspection and recording fees set by the City; confirm current amounts with the Planning Department.',
    'Completeness certification within 25 days (master plan), 25 days (preliminary plan) and 15 days (final plan) under the regulations. These are maximum periods, not predictions of project duration.');

  const sBuilding = await source(buildingId,
    'City of Warwick Building Department',
    'Warwick Building Department Forms and Permit Checklists',
    'https://www.warwickri.gov/188/Building-Department-Forms',
    'Building permit checklists for residential and commercial structures, permit fee schedule and forms of the Warwick Building Department.',
    `The Warwick Building Department enforces the RI State Building Code and the City's zoning ordinance and issues building, electrical, plumbing and mechanical permits. Applications are made through the City's online permitting system, following the Department's checklists for residential and for commercial structures.
The commercial checklist requires plans, specifications and calculations sealed by the RI-registered architect or engineer responsible for the design, prior approval of the plans under the Fire Safety Code, and, for new buildings, a survey or site plan for review by other City departments. The residential checklist requires a scaled site plan and construction documents and may require a Class I survey and an architect or engineer.
Under the Warwick Sewer Authority's regulations, no building permit is issued for work that needs a sewer connection until the owner has obtained a sewer permit.
Permit fees follow the Department's published permit fee schedule.`,
    'Permit fees follow the Building Department\u2019s permit fee schedule; confirm before submitting.',
    null);

  const sInspections = await source(buildingId,
    'City of Warwick Building Department',
    'Warwick Building Department \u2014 Permits and Inspections',
    'https://www.warwickri.gov/187/Building-Department',
    'Contact and inspection scheduling for the Warwick Building Department.',
    `The Warwick Building Department (Building Official) schedules permit inspections through its inspection line, (401) 738-2007 extension 1. Construction is inspected at the milestones required by the RI State Building Code, ending with final inspections and a Certificate of Occupancy before a building is occupied.`,
    null, null);

  const sFire = await source(fireId,
    'Warwick Fire Department, Bureau of Fire Prevention',
    'Warwick Bureau of Fire Prevention \u2014 Documentation Requirements for Plan Review',
    'https://www.warwickri.gov/DocumentCenter/View/8693/Documentation-Requirements-for-Plan-Review',
    'Fire and life-safety plan review by the Warwick Bureau of Fire Prevention as authority having jurisdiction.',
    `The Warwick Fire Department's Bureau of Fire Prevention, under the Fire Marshal, is the authority having jurisdiction for fire and life-safety plan review in Warwick. It asks for plans for every newly constructed building, building addition, change of occupancy or significant renovation. A submission includes a code footprint (submitted early in plan development), a narrative with the codes of record, designer and construction type, and construction documents showing all fire protection requirements, sealed by each trade's designer, with a Fire Code analysis on the cover sheet.
Plans are reviewed in the order received; the Bureau states a review time of about four to six weeks before permits issue. Under the RI Fire Safety Code, residential buildings of three or more units typically require fire plan review; confirm requirements for smaller buildings with the Bureau.`,
    null,
    'The Bureau of Fire Prevention states a plan review time of about four to six weeks. This is the Bureau\u2019s published estimate, not a guarantee.');

  const sSewer = await source(sewerId,
    'Warwick Sewer Authority',
    'Warwick Sewer Authority Rules and Regulations (enacted March 2018, amended)',
    'https://www.warwicksewerauthority.com/pdfs/WSA%20Regulations%202023.pdf',
    'Sewer permits, connection plans, licensed contractors and developer sewer extensions under the Warwick Sewer Authority\u2019s regulations.',
    `Connecting to the public sewer in Warwick requires a permit from the Warwick Sewer Authority (s. 4.1.1(a)). No building permit is issued for construction that needs a sewer connection until the owner has obtained a sewer permit (s. 4.1.1(b)), and no sewer permit is issued without proof of a building permit application (s. 4.1.1(c)).
For an apartment, commercial, industrial or other non-residential building, the applicant submits three copies of a plan and the proposed connection method, with a review fee, at least 30 days before the permit is needed (s. 4.3.7). Sewer work must be done by a RI-licensed underground utility contractor; service connections on private property may be made by a licensed master plumber (s. 4.4.1). Where no connection is possible, an owner may apply to extend the sewer at the developer's cost, including a sewer access charge, with plans approved and work inspected by the Authority (s. 5.7).
Sewer permits are applied for online by licensed contractors; inspections are arranged by phone at least one business day ahead. The Authority also reviews development plans for the Planning Board process through its Application for Plan Review. If the parcel is not served by public sewer, a RIDEM OWTS permit applies instead.`,
    'Permit, plan review and connection fees are set by the Authority; confirm current amounts with the Warwick Sewer Authority.',
    null);

  const sWater = await source(waterId,
    'City of Warwick Water Division',
    'Warwick Water Districts Map',
    'https://www.warwickri.gov/DocumentCenter/View/1074/Water-Districts-Updated',
    'Which water supplier serves a Warwick parcel: the Warwick Water District or the Kent County Water District.',
    `Warwick is served by two public water suppliers. The City's Water Division (Department of Public Works) supplies the Warwick Water District, which covers most of the city and the Potowomut area; the western part of the city lies in the Kent County Water District, served by the Kent County Water Authority. The City's water districts map shows the boundary. Water availability, connection approval and any capacity or fire-flow review for a new development come from the supplier for the parcel; confirm requirements and fees with that supplier.`,
    'Connection fees are set by the supplier for the parcel; confirm before design.',
    null);

  const at = async (code: string, name: string, category: string, description: string, agencyId: number | null, rules: object, sourceId: number, slot: string) => {
    await insert('approval_types', {
      code, name, category, description, agency_id: agencyId,
      applicability_rules: rules, source_id: sourceId,
      municipality_id: warwick.id, slot, is_generic: false,
    });
  };
  const KINDS = ['new_construction', 'conversion', 'addition'];

  await at('warwick_planning_minor', 'Minor Land Development Review', 'planning',
    'Minor land development review under Warwick\u2019s Subdivision and Land Development Review Regulations, for multi-family development of nine units or fewer.',
    planningId, { min_units: 2, max_units: 9, construction_kinds: KINDS, condition_note: 'Warwick classes multi-family development of nine units or fewer as minor land development; confirm the review track (minor land development, development plan review or building permit only) with the Planning Department.' }, sPlanning, 'planning');

  await at('warwick_planning_major', 'Major Land Development Review (Planning Board)', 'planning',
    'Master plan, preliminary plan and final plan review by the Warwick Planning Board for land development above the minor thresholds (ten or more units).',
    planningId, { min_units: 10, construction_kinds: KINDS }, sPlanning, 'planning');

  await at('warwick_building_permit', 'Building Permit', 'building',
    'Building permit from the Warwick Building Department under the RI State Building Code, applied for online. Needs sealed plans, prior Fire Safety Code approval of the plans and, where the building connects to sewer, a Warwick Sewer Authority permit.',
    buildingId, { min_units: 1 }, sBuilding, 'building');

  await at('warwick_fire_plan_review', 'Fire & Life-Safety Plan Review', 'fire',
    'Fire and life-safety plan review by the Warwick Fire Department\u2019s Bureau of Fire Prevention, the authority having jurisdiction in Warwick.',
    fireId, { min_units: 3, condition_note: 'Reviewed by the Warwick Bureau of Fire Prevention; it states a review time of about four to six weeks.' }, sFire, 'fire');

  await at('warwick_sewer_connection', 'Sewer Permit (Warwick Sewer Authority)', 'utility',
    'Sewer permit from the Warwick Sewer Authority, applied for by a licensed contractor; for apartment buildings, a connection plan is reviewed at least 30 days before the permit is needed. Must be obtained before the building permit is issued.',
    sewerId, { requires: { sewer_service: 'public_sewer' }, conditional_on_unknown: 'sewer_service', condition_note: 'Applies only if the parcel is served by public sewer; confirm availability with the Warwick Sewer Authority.' }, sSewer, 'sewer');

  await at('warwick_water_connection', 'Water Service Connection Approval', 'utility',
    'Water availability and connection approval from the supplier for the parcel: the Warwick Water Division or, in the Kent County Water District, the Kent County Water Authority.',
    waterId, { requires: { water_service: 'public_water' }, conditional_on_unknown: 'water_service', condition_note: 'The supplier depends on the parcel\u2019s water district (Warwick Water Division or Kent County Water Authority); check the City\u2019s water districts map.' }, sWater, 'water');

  await at('warwick_inspections_co', 'Construction Inspections & Certificate of Occupancy', 'inspection',
    'Construction inspections scheduled with the Warwick Building Department and a final Certificate of Occupancy.',
    buildingId, { min_units: 1 }, sInspections, 'inspections');
}
