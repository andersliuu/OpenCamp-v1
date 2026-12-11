/** BLM offices that manage land inside California, by ADM_UNIT_CD. The service only carries state-level URLs. */
const office = (name: string, slug: string) => ({ name, url: `https://www.blm.gov/office/${slug}` });

export const OFFICES: Record<string, { name: string; url: string }> = {
  AZC02000: office('Yuma Field Office (Arizona)', 'yuma-field-office'),
  AZC03000: office('Lake Havasu Field Office (Arizona)', 'lake-havasu-field-office'),
  CAC05000: office('Ukiah Field Office', 'ukiah-field-office'),
  CAC06000: office('Bakersfield Field Office', 'bakersfield-field-office'),
  CAC07000: office('Bishop Field Office', 'bishop-field-office'),
  CAC08000: office('Mother Lode Field Office', 'mother-lode-field-office'),
  CAC09000: office('Central Coast Field Office', 'central-coast-field-office'),
  CAD00000: office('California Desert District', 'california-desert-district-office'),
  CAD05000: office('Ridgecrest Field Office', 'ridgecrest-field-office'),
  CAD06000: office('Palm Springs-South Coast Field Office', 'palm-springs-south-coast-field-office'),
  CAD07000: office('El Centro Field Office', 'el-centro-field-office'),
  CAD08000: office('Barstow Field Office', 'barstow-field-office'),
  CAD09000: office('Needles Field Office', 'needles-field-office'),
  CAN02000: office('Applegate Field Office', 'applegate-field-office'),
  CAN03000: office('Arcata Field Office', 'arcata-field-office'),
  CAN05000: office('Eagle Lake Field Office', 'eagle-lake-field-office'),
  CAN06000: office('Redding Field Office', 'redding-field-office'),
  NVB02000: office('Tonopah Field Office (Nevada)', 'tonopah-field-office'),
  NVC01000: office('Stillwater Field Office (Nevada)', 'stillwater-field-office'),
  NVC02000: office('Sierra Front Field Office (Nevada)', 'sierra-front-field-office'),
  NVS01000: office('Las Vegas Field Office (Nevada)', 'las-vegas-field-office'),
  NVS03000: office('Pahrump Field Office (Nevada)', 'pahrump-field-office'),
};
