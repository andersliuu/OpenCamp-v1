/** BLM offices that manage land inside Nevada, by ADM_UNIT_CD, as BLM's service listed them on 2026-12-25. The service only carries state-level URLs. */
const office = (name: string, slug: string) => ({ name, url: `https://www.blm.gov/office/${slug}` });
const page = (name: string, path: string) => ({ name, url: `https://www.blm.gov/${path}` });

export const OFFICES: Record<string, { name: string; url: string }> = {
  CAC07000: office('Bishop Field Office (California)', 'bishop-field-office'),
  CAN02000: office('Applegate Field Office (California)', 'applegate-field-office'),
  CAN05000: office('Eagle Lake Field Office (California)', 'eagle-lake-field-office'),
  NVB01000: office('Mount Lewis Field Office', 'mount-lewis-field-office'),
  NVB02000: office('Tonopah Field Office', 'tonopah-field-office'),
  NVC01000: office('Stillwater Field Office', 'stillwater-field-office'),
  NVC02000: office('Sierra Front Field Office', 'sierra-front-field-office'),
  NVE02000: office('Tuscarora Field Office', 'tuscarora-field-office'),
  NVE03000: office('Wells Field Office', 'wells-field-office'),
  NVL03000: office('Caliente Field Office', 'caliente-field-office'),
  NVL05000: page('Basin and Range National Monument Field Office', 'programs/national-conservation-lands/nevada/basin-and-range-national-monument'),
  NVL06000: office('Bristlecone Field Office', 'bristlecone-field-office'),
  NVS01000: office('Las Vegas Field Office', 'las-vegas-field-office'),
  NVS02000: office('Red Rock/Sloan Field Office', 'red-rock-sloan-field-office'),
  NVS03000: office('Pahrump Field Office', 'pahrump-field-office'),
  NVW01000: office('Humboldt River Field Office', 'humboldt-river-field-office'),
  NVW03000: office('Black Rock Field Office', 'black-rock-field-office'),
};
