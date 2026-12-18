# Read me: Baghdad air-quality GeoTIFF scripts

## Files and outputs

Six JavaScript scripts correspond to the six listed indicators: NO2, SO2, CO, O3, PM2.5 and AAI. Each creates annual-mean raster exports for 2023–2026 and one mean raster across all available days in the requested period. The export is GeoTIFF, not CSV or a trend calculation. Each export contains one data band; missing values are marked as −9999.

| Indicator | Script | Data | Units |
|---|---|---|---|
| NO2 | baghdad_sentinel5p_no2_geotiff.js | Sentinel-5P OFFL tropospheric column | mol/m² |
| SO2 | baghdad_sentinel5p_so2_geotiff.js | Sentinel-5P OFFL column | mol/m² |
| CO | baghdad_sentinel5p_co_geotiff.js | Sentinel-5P OFFL total column | mol/m² |
| O3 | baghdad_sentinel5p_o3_geotiff.js | Sentinel-5P OFFL total column | mol/m² |
| PM2.5 | PM2.5.js | CAMS near-real-time model estimate | µg/m³ |
| AAI | AAI.js | Sentinel-5P OFFL absorbing aerosol index | dimensionless index |

## How to use

1. Open https://code.earthengine.google.com/ and sign in with an Earth Engine-enabled Google account and a configured Cloud project.
2. Open a script file, copy its JavaScript, and paste it into a new Code Editor script. Run each file separately.
3. Replace the `roi` rectangle with your actual Baghdad and surrounding-area polygon. You may draw a polygon using the map tools and use its imported variable, for example `var roi = geometry;`. Alternatively, import your boundary asset and use its geometry. The provided rectangle is approximate and does not reproduce the supplied map boundary.
4. Click **Run**. Wait for the Console to display the availability checks and for export tasks to appear.
5. Open **Tasks**, click **Run** on each desired annual or period-mean task, confirm the settings, and wait for completion. Download the GeoTIFFs from the indicated Google Drive folder.
6. Repeat for the remaining indicators. View the files in GIS software; −9999 represents missing data.

## Interpretation and coverage

The end date is exclusive in Earth Engine: 2027-01-01 includes 2026-12-31. Images available after the run date cannot be included; check the printed last available date, especially for 2026. Source-day counts do not guarantee a valid retrieval in every pixel. The period mean weights available days, so a partial year is not equally weighted with a complete year.

Sentinel-5P gas products are atmospheric column quantities, not near-surface concentrations. AAI is not PM2.5. CAMS PM2.5 is model-based, has an approximately 44.5 km grid, and is not a direct satellite measurement. Sentinel-5P exports use approximately 1.1 km output grid spacing; this does not imply 1.1 km independent instrument resolution. An exact administrative boundary must be supplied by the user.
