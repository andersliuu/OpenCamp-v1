export interface Source { key: string; url: string; where: string; outFields: string[]; nameField: string }

const NATL = 'https://gis.blm.gov/natl/rest/services';
const CA = 'https://gis.blm.gov/caarcgis/rest/services';
const EDW = 'https://apps.fs.usda.gov/arcx/rest/services/EDW';

// BLM's route layer also holds routes closed by the West Mojave court order and ones only staff or permit holders may drive.
const DRIVABLE = "(OHV_DSGNTN_LIM_EXPLAIN IS NULL OR (OHV_DSGNTN_LIM_EXPLAIN NOT LIKE 'Closed%' AND OHV_DSGNTN_LIM_EXPLAIN NOT LIKE 'Limited to BLM%' AND OHV_DSGNTN_LIM_EXPLAIN <> 'Authorized/Permitted')) AND (PLAN_ACCESS_RSTRCT IS NULL OR PLAN_ACCESS_RSTRCT NOT IN ('ADMIN ONLY', 'AUTHORIZED/PERMITTED USER ONLY'))";
// A route's name, the code on its signs, and its number in the travel plan. Most have only one of the three.
const ROUTE_NAMES = ['OBJECTID', 'ROUTE_PRMRY_NM', 'ROUTE_SCNDRY_SPCL_DSGNTN_NM', 'ROUTE_PLAN_ID'];
const ROUTES = `${NATL}/transportation/BLM_Natl_GTLF_Public_Display/MapServer`;

export const CA_BBOX: [number, number, number, number] = [-124.48, 32.53, -114.13, 42.01];

// No source filters on administering state: everything is fetched by bounding box and
// clipped to the `state` polygon, so land run by out-of-state offices is kept.
export const SOURCES: Source[] = [
  { key: 'state', url: 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/0', where: "STUSAB='CA'", outFields: ['OBJECTID', 'NAME'], nameField: 'NAME' },
  { key: 'blm', url: `${NATL}/lands/BLM_Natl_SMA_Cached_BLM_Only/MapServer/2`, where: '1=1', outFields: ['OBJECTID', 'ADMIN_ST', 'ADMIN_UNIT_NAME', 'HOLD_AGENCY_CODE'], nameField: 'ADMIN_UNIT_NAME' },
  { key: 'offices', url: `${NATL}/admin_boundaries/BLM_Natl_AdminUnit/MapServer/3`, where: '1=1', outFields: ['OBJECTID', 'ADM_UNIT_CD', 'ADMU_NAME', 'ADMIN_ST'], nameField: 'ADMU_NAME' },
  { key: 'wilderness', url: `${NATL}/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/0`, where: '1=1', outFields: ['OBJECTID', 'NLCS_NAME', 'ADMIN_ST'], nameField: 'NLCS_NAME' },
  { key: 'wsa', url: `${NATL}/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/1`, where: '1=1', outFields: ['OBJECTID', 'NLCS_NAME', 'ADMIN_ST'], nameField: 'NLCS_NAME' },
  { key: 'acec', url: `${NATL}/lands/BLM_Natl_ACEC/MapServer/0`, where: '1=1', outFields: ['OBJECTID', 'ACEC_NAME', 'ADMIN_ST'], nameField: 'ACEC_NAME' },
  { key: 'nlcs', url: `${NATL}/lands/BLM_Natl_NLCS_NM_NCA/MapServer/0`, where: '1=1', outFields: ['OBJECTID', 'NCA_NAME', 'STATE_ADMN'], nameField: 'NCA_NAME' },
  { key: 'rma', url: `${CA}/Recreation/BLM_CA_RMA/FeatureServer/0`, where: '1=1', outFields: ['OBJECTID', 'RMA_Name', 'RMA_DSG', 'RMA_OHV_DSG'], nameField: 'RMA_Name' },
  { key: 'recs', url: `${CA}/Recreation/BLM_CA_RECS/FeatureServer/1`, where: '1=1', outFields: ['OBJECTID', 'FET_NAME', 'FET_SUBTYPE', 'ADM_UNIT_CD'], nameField: 'FET_NAME' },
  { key: 'recpts', url: `${CA}/Recreation/BLM_CA_RECS/FeatureServer/0`, where: '1=1', outFields: ['OBJECTID', 'FET_NAME', 'FET_SUBTYPE'], nameField: 'FET_NAME' },
  // Army Corps of Engineers land is left out: it is dams and lakes that are open to the public.
  { key: 'military', url: `${NATL}/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer/21`, where: "ADMIN_AGENCY_CODE IS NULL OR ADMIN_AGENCY_CODE <> 'USACE'", outFields: ['OBJECTID', 'ADMIN_AGENCY_CODE', 'ADMIN_ST'], nameField: 'ADMIN_AGENCY_CODE' },
  { key: 'parks', url: `${NATL}/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer/23`, where: '1=1', outFields: ['OBJECTID', 'ADMIN_AGENCY_CODE', 'ADMIN_ST'], nameField: 'ADMIN_AGENCY_CODE' },
  // The Park Service's own boundaries, only to name that land: they also take in private land.
  { key: 'parknames', url: 'https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/NPS_Land_Resources_Division_Boundary_and_Tract_Data_Service/FeatureServer/2', where: '1=1', outFields: ['OBJECTID', 'UNIT_NAME', 'STATE'], nameField: 'UNIT_NAME' },
  // National Forests. Basic ownership, not the administrative boundaries: those also take in private land.
  { key: 'forests', url: `${EDW}/EDW_BasicOwnership_01/MapServer/0`, where: "ownerclassification = 'USDA FOREST SERVICE'", outFields: ['objectid', 'forestname'], nameField: 'forestname' },
  { key: 'districts', url: `${EDW}/EDW_RangerDistricts_03/MapServer/1`, where: '1=1', outFields: ['objectid', 'forestname', 'districtname'], nameField: 'districtname' },
  { key: 'fswild', url: `${EDW}/EDW_Wilderness_02/MapServer/0`, where: '1=1', outFields: ['objectid', 'wildernessname'], nameField: 'wildernessname' },
  // Development scale 0 and 1 are dispersed sites.
  { key: 'fssites', url: `${EDW}/EDW_InfraRecreationSites_01/MapServer/0`, where: "development_status = 'EXISTING' AND development_scale IN ('2','3','4','5')", outFields: ['objectid', 'site_name', 'public_site_name', 'site_subtype'], nameField: 'site_name' },
  { key: 'mvum', url: `${EDW}/EDW_MVUM_02/MapServer/1`, where: '1=1', outFields: ['objectid', 'id', 'name', 'symbol', 'forestname'], nameField: 'forestname' },
  { key: 'mvumtrails', url: `${EDW}/EDW_MVUM_02/MapServer/2`, where: '1=1', outFields: ['objectid', 'id', 'name', 'symbol', 'forestname', 'fourwd_gt50inches'], nameField: 'forestname' },
  // BLM roads managed for public, and for limited public, motorized use.
  { key: 'routes', url: `${ROUTES}/0`, where: DRIVABLE, outFields: ROUTE_NAMES, nameField: 'OBJECTID' },
  { key: 'routeslimited', url: `${ROUTES}/1`, where: DRIVABLE, outFields: ROUTE_NAMES, nameField: 'OBJECTID' },
  // Inyo's "recreation restriction areas" and research areas, from the map the forest itself sends campers to.
  { key: 'inyo', url: 'https://services.arcgis.com/rQj5FcfuWPllzwY8/arcgis/rest/services/Camp_Like_A_Pro_Mono_County_WFL1/FeatureServer/0', where: "OwnerDescr IN ('USFS Restricted Recreation Area','Research Natural Areas','PROTECTION AREA USFS','EXPERIMENTAL RESEARCH AREA USFS','Ancient Bristlecone Pine Forest','June Mountain Ski Area')", outFields: ['OBJECTID', 'OwnerDescr'], nameField: 'OwnerDescr' },
  // Desert tortoise critical habitat: the area of the West Mojave court-ordered route closure. Re-check the order at every refresh.
  { key: 'closure', url: 'https://services.arcgis.com/QVENGdaPbd4LUkLV/arcgis/rest/services/USFWS_Critical_Habitat/FeatureServer/0', where: "sciname='Gopherus agassizii'", outFields: ['OBJECTID', 'comname'], nameField: 'comname' },
];
