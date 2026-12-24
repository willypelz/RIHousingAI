/** Stage and checklist templates per approval category/code. Checklist items always
 *  cite the approval type's official source; fees are never invented. */

export const STAGE_NAMES: Record<string, string> = {
  preparation: 'Application Preparation',
  submission: 'Submission',
  completeness_review: 'Administrative Completeness Review',
  technical_review: 'Technical & Departmental Review',
  rai: 'Requests for Additional Information',
  revisions: 'Applicant Revisions',
  hearing: 'Public Hearing / Board Review',
  decision: 'Decision',
  conditions: 'Conditions of Approval',
  inspections: 'Inspections',
  final_signoff: 'Final Sign-offs / Certificate of Occupancy',
};

export const STAGE_TEMPLATES: Record<string, string[]> = {
  planning: ['preparation','submission','completeness_review','technical_review','rai','revisions','hearing','decision','conditions'],
  building: ['preparation','submission','completeness_review','technical_review','revisions','decision'],
  fire: ['preparation','submission','technical_review','revisions','decision'],
  utility: ['preparation','submission','technical_review','decision'],
  environmental: ['preparation','submission','technical_review','decision'],
  state: ['preparation','submission','decision'],
  inspection: ['inspections','final_signoff'],
};

/** Stage templates for particular approval codes, used instead of their category's template.
 *  Warwick's minor land development review (nine units or fewer) has preliminary and final plan
 *  stages and, under RIGL 45-23-38, no public hearing unless a street is created or unified
 *  development review is requested. */
export const STAGE_OVERRIDES: Record<string, string[]> = {
  warwick_planning_minor: ['preparation','submission','completeness_review','technical_review','rai','revisions','decision','conditions'],
};

export interface ChecklistTemplateItem {
  title: string;
  item_type: 'form'|'document'|'plan'|'certification'|'fee'|'instruction'|'prerequisite'|'referral'|'hearing';
  description: string;
}

export const CHECKLIST_TEMPLATES: Record<string, ChecklistTemplateItem[]> = {
  planning_major_land_dev: [
    { title: 'Pre-application concept meeting with Planning Department', item_type: 'instruction', description: 'Recommended first step: schedule a pre-application meeting with the Planning Department to confirm the review track and submission requirements for your project.' },
    { title: 'Master Plan application form', item_type: 'form', description: 'Completed major land development Master Plan application form, signed by the applicant and property owner.' },
    { title: 'Site plans by registered professional', item_type: 'plan', description: 'Existing and proposed conditions site plans prepared and stamped by a RI-registered professional engineer or land surveyor.' },
    { title: 'Utility plan', item_type: 'plan', description: 'Proposed water, sewer and drainage utility layout.' },
    { title: 'Stormwater management plan', item_type: 'plan', description: 'Stormwater management plan consistent with RI stormwater design standards.' },
    { title: 'Landscaping plan', item_type: 'plan', description: 'Proposed landscaping and buffering plan, if required by the regulations for the review stage.' },
    { title: 'Application fee (per Town fee schedule)', item_type: 'fee', description: 'Fee amount is set by the Town fee schedule. Confirm the current amount with the Planning Department before submitting — fee amounts are not predicted by this platform.' },
    { title: 'Radius map and abutter notification list', item_type: 'document', description: 'List of abutting property owners for public notice, as required for public hearing stages.' },
    { title: 'Public hearing (master plan stage, major projects)', item_type: 'hearing', description: 'Major land development master plan review includes a public hearing with notice per RIGL 45-23. The Planning Department schedules the hearing after the application is certified complete.' },
  ],
  building_permit: [
    { title: 'Planning approval (prerequisite)', item_type: 'prerequisite', description: 'Final plan approval from the Planning Board is generally required before a building permit can be issued for a land development project.' },
    { title: 'Building permit application form', item_type: 'form', description: 'Completed building permit application signed by the owner or authorized agent.' },
    { title: 'Stamped construction drawings', item_type: 'plan', description: 'Construction plans stamped by a RI-registered architect or professional engineer (required for multi-unit buildings).' },
    { title: 'Contractor registration information', item_type: 'certification', description: 'RI contractor registration number for the general contractor.' },
    { title: 'Permit fee (based on construction value)', item_type: 'fee', description: 'Calculated per the Town fee schedule based on construction value. Confirm with the Building & Zoning Office.' },
    { title: 'Trade permits (electrical, mechanical, plumbing)', item_type: 'referral', description: 'Separate permits pulled by licensed trades-persons.' },
  ],
  fire_plan_review: [
    { title: 'Fire plan review application', item_type: 'form', description: 'Plan review application to the fire marshal having jurisdiction.' },
    { title: 'Fire protection system plans', item_type: 'plan', description: 'Sprinkler and fire alarm plans prepared by qualified designers, where systems are required for the building type.' },
    { title: 'Confirm reviewing authority', item_type: 'instruction', description: 'Confirm with the Cumberland Fire District whether local or State Fire Marshal review applies to this building type.' },
  ],
  sewer_connection: [
    { title: 'Confirm public sewer availability for the parcel', item_type: 'instruction', description: 'Contact Cumberland DPW to confirm the parcel is served by public sewer and whether capacity review is needed for a multi-unit project.' },
    { title: 'Sewer connection permit application', item_type: 'form', description: 'Sewer connection application to the Department of Public Works.' },
    { title: 'Sewer connection/assessment fee', item_type: 'fee', description: 'Per the Town fee schedule; confirm with DPW.' },
  ],
  ridem_owts: [
    { title: 'OWTS application by licensed designer', item_type: 'form', description: 'OWTS permit application prepared by a RI-licensed OWTS designer; required only if the project is not served by public sewer.' },
    { title: 'Site suitability determination / soil evaluation', item_type: 'document', description: 'Soil evaluation and site suitability documentation per RIDEM OWTS rules.' },
    { title: 'RIDEM application fee', item_type: 'fee', description: 'Published by RIDEM; confirm the current amount on the RIDEM website.' },
  ],
  water_connection: [
    { title: 'Water availability confirmation', item_type: 'instruction', description: 'Request confirmation of water service availability and any capacity/fire-flow requirements from the Cumberland Water Department.' },
    { title: 'Water connection application', item_type: 'form', description: 'New service connection application for each unit or master meter configuration.' },
    { title: 'Connection fee', item_type: 'fee', description: 'Per the Water Department fee schedule; confirm before design.' },
  ],
  ridem_stormwater: [
    { title: 'Confirm land disturbance area', item_type: 'instruction', description: 'This permit applies only if construction disturbs one acre or more (or is part of a larger common plan). Confirm the disturbed area with your engineer.' },
    { title: 'Notice of Intent (RIPDES CGP)', item_type: 'form', description: 'Notice of Intent for coverage under the RIPDES Construction General Permit, if applicable.' },
    { title: 'Stormwater Pollution Prevention Plan (SWPPP)', item_type: 'plan', description: 'SWPPP prepared per RIDEM requirements, if the permit applies.' },
  ],
  e911_addressing: [
    { title: 'Address assignment request', item_type: 'form', description: 'Request official address assignments for all new units through the Town addressing authority.' },
  ],
  inspections_co: [
    { title: 'Building permit issued (prerequisite)', item_type: 'prerequisite', description: 'Inspections begin after the building permit is issued.' },
    { title: 'Milestone inspections', item_type: 'instruction', description: 'Schedule required inspections (footing/foundation, framing, electrical, mechanical, plumbing, insulation, fire) with the Building Official at prescribed milestones.' },
    { title: 'Final inspections and Certificate of Occupancy', item_type: 'certification', description: 'Final inspections by building and fire officials, then Certificate of Occupancy from the Building Official before occupancy.' },
  ],

  // Warwick: from the City's Subdivision and Land Development Review Regulations (adopted 8 May 2024),
  // the Planning Board's major subdivision/land development checklist, the Building Department's
  // forms page, the Bureau of Fire Prevention's plan review requirements, the Warwick Sewer
  // Authority's Rules and Regulations and plan review form, and the City's water districts map.
  warwick_planning_major: [
    { title: 'Pre-application meeting with the Planning Department', item_type: 'instruction', description: 'The regulations provide for pre-application meetings before the master plan stage; the administrative officer (the Planning Director, deputy director or principal planner) may combine review stages.' },
    { title: 'Planning Board application and major land development checklist', item_type: 'form', description: 'Planning Board application signed by the applicant and all property owners, with the items on the City\u2019s Major Subdivision/Land Development checklist for the stage (master, preliminary or final plan), including an electronic (PDF) copy of all plans and documents.' },
    { title: 'Class I survey and site plans', item_type: 'plan', description: 'Class I survey stamped by a RI Professional Land Surveyor, site context map, and plan, profile and cross-sections of proposed streets and utilities, as listed on the checklist.' },
    { title: 'Drainage, grading and soil erosion and sediment control plans', item_type: 'plan', description: 'Drainage plan and calculations by a registered engineer, grading plan and soil erosion and sediment control plan, designed under the regulations\u2019 design standards.' },
    { title: 'Water supply analysis and utility plans', item_type: 'plan', description: 'Water supply analysis (domestic and fire) and water, hydrant and sewer lines shown on the utility plans.' },
    { title: 'Warwick Sewer Authority plan review', item_type: 'referral', description: 'The Warwick Sewer Authority reviews development plans for the Planning Board process. Submit its Application for Plan Review in person with three sets of plans, a brief project explanation and the review fee shown on the form; the Authority contacts you when review is complete.' },
    { title: 'Fire Department review of the proposed development', item_type: 'referral', description: 'The checklist lists Fire Department review of the proposed development; the regulations send master plans to the public works, fire and police departments and the building and zoning department for comment.' },
    { title: 'Traffic impact analysis', item_type: 'document', description: 'Traffic impact analysis by a registered professional engineer, as listed on the checklist.' },
    { title: 'Application fees (per City fee schedule)', item_type: 'fee', description: 'The checklist lists an application filing fee, an engineering inspection fee and a recording fee, and a payment in lieu of open space where it applies. Confirm current amounts with the Planning Department; this platform does not estimate fees.' },
    { title: 'Abutter notice and affidavit', item_type: 'document', description: 'Notice of the public hearing is mailed to owners within 200 feet of the project perimeter (400 feet in or next to the A-40 zone) and published at least 14 days before the hearing, at the applicant\u2019s cost; file the Planning Board notice affidavit.' },
    { title: 'Public hearing (master plan stage)', item_type: 'hearing', description: 'Major land development review includes a public hearing before the master plan decision.' },
  ],
  warwick_planning_minor: [
    { title: 'Confirm the review track with the Planning Department', item_type: 'instruction', description: 'Warwick\u2019s regulations class multi-family or residential condominium development of nine units or fewer as minor land development. Confirm with the Planning Department whether your project needs minor land development review or only development plan review or a building permit.' },
    { title: 'Planning Board application and minor land development checklist', item_type: 'form', description: 'Planning Board application signed by the applicant and all property owners, with the items on the City\u2019s Minor Subdivision/Land Development checklist.' },
    { title: 'Site plans by registered professional', item_type: 'plan', description: 'Existing and proposed conditions plans stamped by a RI-registered professional engineer or land surveyor, as listed on the checklist.' },
    { title: 'Warwick Sewer Authority plan review', item_type: 'referral', description: 'The Warwick Sewer Authority reviews development plans for the Planning Board process. Submit its Application for Plan Review in person with three sets of plans, a brief project explanation and the review fee shown on the form.' },
    { title: 'Application fee (per City fee schedule)', item_type: 'fee', description: 'Fee amounts are set by the City. Confirm the current amount with the Planning Department; this platform does not estimate fees.' },
  ],
  warwick_building_permit: [
    { title: 'Planning approval (prerequisite)', item_type: 'prerequisite', description: 'Land development projects generally need planning approval before a building permit can be issued.' },
    { title: 'Online building permit application', item_type: 'form', description: 'Apply through the City\u2019s online permitting system, following the Building Department\u2019s residential or commercial permit checklist.' },
    { title: 'Stamped construction documents', item_type: 'plan', description: 'Plans, specifications and calculations sealed by the RI-registered architect or engineer responsible for the design, with a survey or site plan for a new building.' },
    { title: 'Fire Safety Code approval of plans', item_type: 'prerequisite', description: 'The commercial permit checklist requires plans and specifications to have prior approval under the Fire Safety Code.' },
    { title: 'Sewer permit (prerequisite)', item_type: 'prerequisite', description: 'Under the Warwick Sewer Authority\u2019s regulations, no building permit is issued for work needing a sewer connection until the owner has obtained a sewer permit.' },
    { title: 'Permit fee (per City permit fee schedule)', item_type: 'fee', description: 'Set by the Building Department\u2019s permit fee schedule. Confirm with the Building Department; this platform does not estimate fees.' },
    { title: 'Trade permits (electrical, plumbing, mechanical)', item_type: 'referral', description: 'The Building Department issues building, electrical, plumbing and mechanical permits.' },
  ],
  warwick_fire_plan_review: [
    { title: 'Code footprint (early design stage)', item_type: 'plan', description: 'Code footprint with the minimum items listed by the Bureau of Fire Prevention (occupancy classification, floor plan, rated corridors and stairs, door and window schedules), submitted early in plan development.' },
    { title: 'Project narrative', item_type: 'document', description: 'Narrative with the project purpose, codes of record, owner and designer, designer\u2019s seal and construction type.' },
    { title: 'Construction documents with fire protection', item_type: 'plan', description: 'Construction documents showing all fire protection requirements, sealed by each trade\u2019s designer, with a Fire Code analysis on the cover sheet.' },
    { title: 'Allow time for review', item_type: 'instruction', description: 'The Bureau reviews plans in the order received and states a review time of about four to six weeks before permits issue.' },
  ],
  warwick_sewer_connection: [
    { title: 'Confirm sewer availability for the parcel', item_type: 'instruction', description: 'Call the Warwick Sewer Authority\u2019s sewer availability line to confirm the parcel is on a public sewer.' },
    { title: 'Connection plan for apartment buildings', item_type: 'plan', description: 'For an apartment or other non-residential building, submit three copies of a plan and the proposed connection method, with a review fee, at least 30 days before the permit is needed.' },
    { title: 'Sewer permit application (licensed contractor)', item_type: 'form', description: 'Apply online through the Authority\u2019s permitting portal. Only a RI-licensed underground utility contractor or master plumber may apply, and the application needs proof of a building permit application.' },
    { title: 'Sewer permit fees', item_type: 'fee', description: 'Set by the Authority\u2019s regulations. Confirm with the Warwick Sewer Authority; this platform does not estimate fees.' },
    { title: 'Connection inspection', item_type: 'instruction', description: 'Inspections are arranged by phone at least one business day ahead; the connection is made under the Authority\u2019s supervision.' },
  ],
  warwick_water_connection: [
    { title: 'Identify the water supplier for the parcel', item_type: 'instruction', description: 'Warwick is served by two water districts: the Warwick Water Division and, in the western part of the city, the Kent County Water Authority. Check the City\u2019s water districts map and contact the supplier for the parcel.' },
    { title: 'Water availability and connection requirements', item_type: 'instruction', description: 'Ask the supplier for availability, connection requirements and any capacity or fire-flow review for a multi-unit project.' },
    { title: 'Connection fee', item_type: 'fee', description: 'Set by the supplier. Confirm before design; this platform does not estimate fees.' },
  ],
  warwick_inspections_co: [
    { title: 'Building permit issued (prerequisite)', item_type: 'prerequisite', description: 'Inspections begin after the building permit is issued.' },
    { title: 'Schedule inspections with the Building Department', item_type: 'instruction', description: 'Schedule permit inspections through the Building Department\u2019s inspection line at the required construction milestones.' },
    { title: 'Final inspections and Certificate of Occupancy', item_type: 'certification', description: 'Final inspections, then a Certificate of Occupancy under the RI State Building Code before occupancy.' },
  ],

  // Generic statewide fallbacks — used for municipalities whose local procedures
  // are not yet verified on this platform. Grounded in statewide frameworks only.
  planning_generic: [
    { title: 'Contact the municipal planning department', item_type: 'instruction', description: 'Confirm the local review track, submission requirements, meeting schedule, and fees with the planning department. Local procedures for this municipality are not yet verified on this platform.' },
    { title: 'Land development application form (local)', item_type: 'form', description: 'Obtain the municipality\u2019s land development / subdivision application form. Major projects follow Master Plan, Preliminary Plan and Final Plan stages under RIGL 45-23.' },
    { title: 'Site plans by registered professional', item_type: 'plan', description: 'Existing and proposed conditions plans prepared and stamped by a RI-registered professional engineer or land surveyor, per RIGL 45-23 and local regulations.' },
    { title: 'Application fee (per local fee schedule)', item_type: 'fee', description: 'Fee amounts are set by the municipality\u2019s fee schedule. Confirm the current amount with the planning department \u2014 this platform does not estimate fees.' },
    { title: 'Public hearing (major projects)', item_type: 'hearing', description: 'Major land development review includes public notice and hearing requirements under RIGL 45-23. Confirm scheduling with the planning department.' },
  ],
  building_permit_generic: [
    { title: 'Planning approval (prerequisite)', item_type: 'prerequisite', description: 'Land development projects generally require planning approval before a building permit can be issued.' },
    { title: 'Building permit application (local building official)', item_type: 'form', description: 'Building permits are issued by the municipal building official under the RI State Building Code. Obtain the local application form.' },
    { title: 'Stamped construction drawings', item_type: 'plan', description: 'Construction plans stamped by a RI-registered architect or professional engineer (required for multi-unit buildings).' },
    { title: 'Permit fee (based on construction value)', item_type: 'fee', description: 'Calculated per the municipal fee schedule. Confirm with the local building office.' },
    { title: 'Trade permits (electrical, mechanical, plumbing)', item_type: 'referral', description: 'Separate permits pulled by licensed trades-persons.' },
  ],
  fire_generic: [
    { title: 'Confirm the fire authority having jurisdiction', item_type: 'instruction', description: 'Determine whether the local fire marshal or the State Fire Marshal reviews plans for this building type, per the RI Fire Safety Code.' },
    { title: 'Fire plan review application', item_type: 'form', description: 'Plan review application to the fire marshal having jurisdiction, including fire protection system plans where required.' },
  ],
  sewer_generic: [
    { title: 'Confirm sewer availability for the parcel', item_type: 'instruction', description: 'Contact the municipal public works / sewer authority to confirm whether the parcel is served by public sewer and what connection approvals apply. If not served, a RIDEM OWTS permit applies instead.' },
  ],
  water_generic: [
    { title: 'Confirm the water supplier and connection requirements', item_type: 'instruction', description: 'Identify the water supplier for the parcel and request availability and connection requirements, including any capacity/fire-flow review for multi-unit projects.' },
  ],
  inspections_generic: [
    { title: 'Building permit issued (prerequisite)', item_type: 'prerequisite', description: 'Inspections begin after the building permit is issued.' },
    { title: 'Milestone inspections and Certificate of Occupancy', item_type: 'instruction', description: 'Schedule required inspections with the municipal building official; occupancy requires final inspections and a Certificate of Occupancy under the RI State Building Code.' },
  ],
};
