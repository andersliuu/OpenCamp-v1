// Runs inside a browser tab on https://gis.blm.gov (the built-in browser), because the cloud shell cannot reach
// the agencies' GIS hosts. Defines window.__oc.truth(points) -> compact JSON of what each LIVE official layer
// says at each point. Pasted into the page with javascript_tool; the JSON it returns is saved under raw/.
// Every request is a plain read-only ArcGIS REST point query (query or identify), no geometry returned
// except for recreation-site points near the test point, which come back as a distance in metres.
window.__oc = (() => {
  const NATL = 'https://gis.blm.gov/natl/rest/services', CA = 'https://gis.blm.gov/caarcgis/rest/services';
  const EDW = 'https://apps.fs.usda.gov/arcx/rest/services/EDW';
  const PAD = 'https://services.arcgis.com/v01gqwM5QqNysAAi/ArcGIS/rest/services/Manager_Name_PADUS/FeatureServer/0';
  const NPS = 'https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/NPS_Land_Resources_Division_Boundary_and_Tract_Data_Service/FeatureServer/2';
  const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer';
  const NHD = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/12';
  const get = async (url) => {
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(url); const j = await r.json(); if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 80)); return j; }
      catch (e) { if (i === 2) return { err: String(e).slice(0, 90) }; await new Promise((r) => setTimeout(r, 700 * (i + 1))); }
    }
  };
  const pt = (lon, lat) => `geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects`;
  const q = async (layer, lon, lat, fields, pick, extra = '') => {
    const j = await get(`${layer}/query?f=json&${pt(lon, lat)}&outFields=${fields}&returnGeometry=false${extra}`);
    return j.err ? 'ERR ' + j.err : (j.features || []).map((f) => pick(f.attributes));
  };
  const near = async (layer, lon, lat, m, fields, pick, where = '1=1') => {
    const j = await get(`${layer}/query?f=json&${pt(lon, lat)}&distance=${m}&units=esriSRUnit_Meter&where=${encodeURIComponent(where)}&outFields=${fields}&returnGeometry=true&outSR=4326`);
    if (j.err) return 'ERR ' + j.err;
    const k = Math.cos(lat * Math.PI / 180);
    return (j.features || []).map((f) => pick(f.attributes) + '|' + Math.round(Math.hypot((f.geometry.x - lon) * 111320 * k, (f.geometry.y - lat) * 110540)) + 'm');
  };
  const ident = async (svc, layers, lon, lat, pick) => {
    const j = await get(`${svc}/identify?f=json&geometry=${lon},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=${layers}&tolerance=0&mapExtent=${lon - 0.01},${lat - 0.01},${lon + 0.01},${lat + 0.01}&imageDisplay=400,400,96&returnGeometry=false`);
    return j.err ? 'ERR ' + j.err : (j.results || []).map((r) => pick(r.attributes, r));
  };
  const one = async ([id, lon, lat]) => {
    const [sma, bw, bs, ac, nm, rm, rc, rp, fo, fd, fw, fs, pd, np, tp, wb] = await Promise.all([
      ident(`${NATL}/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer`, 'all:18', lon, lat, (a) => `${a.ADMIN_AGENCY_CODE}|${a.ADMIN_UNIT_NAME}|${a.ADMIN_ST}`),
      q(`${NATL}/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/0`, lon, lat, 'NLCS_NAME', (a) => a.NLCS_NAME),
      q(`${NATL}/lands/BLM_Natl_NLCS_WLD_WSA/MapServer/1`, lon, lat, 'NLCS_NAME', (a) => a.NLCS_NAME),
      q(`${NATL}/lands/BLM_Natl_ACEC/MapServer/0`, lon, lat, 'ACEC_NAME', (a) => a.ACEC_NAME),
      q(`${NATL}/lands/BLM_Natl_NLCS_NM_NCA/MapServer/0`, lon, lat, 'NCA_NAME', (a) => a.NCA_NAME),
      q(`${CA}/Recreation/BLM_CA_RMA/FeatureServer/0`, lon, lat, 'RMA_Name,RMA_DSG,RMA_OHV_DSG', (a) => `${a.RMA_Name}|${a.RMA_DSG}|${a.RMA_OHV_DSG}`),
      q(`${CA}/Recreation/BLM_CA_RECS/FeatureServer/1`, lon, lat, 'FET_NAME,FET_SUBTYPE', (a) => `${a.FET_NAME}|${a.FET_SUBTYPE}`),
      near(`${CA}/Recreation/BLM_CA_RECS/FeatureServer/0`, lon, lat, 400, 'FET_NAME,FET_SUBTYPE', (a) => `${a.FET_NAME}|${a.FET_SUBTYPE}`),
      q(`${EDW}/EDW_BasicOwnership_01/MapServer/0`, lon, lat, 'ownerclassification,forestname', (a) => `${a.ownerclassification ?? a.OWNERCLASSIFICATION}|${a.forestname ?? a.FORESTNAME}`),
      q(`${EDW}/EDW_RangerDistricts_03/MapServer/1`, lon, lat, 'forestname,districtname', (a) => `${a.forestname ?? a.FORESTNAME}|${a.districtname ?? a.DISTRICTNAME}`),
      q(`${EDW}/EDW_Wilderness_02/MapServer/0`, lon, lat, 'wildernessname', (a) => a.wildernessname ?? a.WILDERNESSNAME),
      near(`${EDW}/EDW_InfraRecreationSites_01/MapServer/0`, lon, lat, 1700, 'site_name,site_subtype,development_scale,development_status', (a) => `${a.site_name ?? a.SITE_NAME}|${a.site_subtype ?? a.SITE_SUBTYPE}|${a.development_scale ?? a.DEVELOPMENT_SCALE}|${a.development_status ?? a.DEVELOPMENT_STATUS}`, "development_status = 'EXISTING' AND development_scale IN ('2','3','4','5')"),
      q(PAD, lon, lat, 'FeatClass,Mang_Type,Mang_Name,Des_Tp,Unit_Nm,Pub_Access,GAP_Sts', (a) => `${a.FeatClass}|${a.Mang_Type}|${a.Mang_Name}|${a.Des_Tp}|${a.Unit_Nm}|${a.Pub_Access}|${a.GAP_Sts}`),
      q(NPS, lon, lat, 'UNIT_NAME', (a) => a.UNIT_NAME),
      ident(TIGER, 'all:4,5', lon, lat, (a, r) => `${r.layerName === 'Incorporated Places' ? 'city' : 'CDP'}|${a.BASENAME ?? a.NAME}`),
      q(NHD, lon, lat, 'gnis_name,ftype', (a) => `${a.gnis_name ?? a.GNIS_NAME}|${a.ftype ?? a.FTYPE}`),
    ]);
    const o = { id, sma, bw, bs, ac, nm, rm, rc, rp, fo, fd, fw, fs, pd, np, tp, wb };
    for (const k of Object.keys(o)) if (Array.isArray(o[k]) && !o[k].length) delete o[k];
    return o;
  };
  const truth = async (points) => {
    const out = [];
    for (let i = 0; i < points.length; i += 3) out.push(...await Promise.all(points.slice(i, i + 3).map(one)));
    return JSON.stringify({ at: new Date().toISOString(), out });
  };
  return { get, q, near, ident, one, truth, PAD };
})();
'ok'

// As run: the batches were started with a wrapper that stores the result on window instead of awaiting it in the tool call
// (window.__ocRun(points) then window.__ocShort()), because a call that waits two minutes was cut off. __ocShort only shortened
// the strings: sma without the constant unit name, rc without the SRMA/ERMA copies, pd as Mang_Name|Des_Tp|Unit_Nm|Pub_Access.
// The script paths in this folder are the ones used in the audit workspace (/home/claude/work/opencamp); adjust them to re-run.
