// Google Earth Engine Code Editor: CAMS surface PM2.5 GeoTIFF exports.
// CAMS is a model-based product, not a direct satellite measurement.
// Replace the approximate rectangle with your map boundary (e.g. var roi = geometry;).
var roi = ee.Geometry.Rectangle([43.8, 32.8, 45.4, 34.2], null, false);
var start = ee.Date('2023-01-01');
var end = ee.Date('2027-01-01'); // Exclusive; includes 2026-12-31.
var band = 'particulate_matter_d_less_than_25_um_surface';
var source = ee.ImageCollection('ECMWF/CAMS/NRT').filterBounds(roi)
  .filterDate(start, end).select(band);
Map.centerObject(roi, 8);
Map.addLayer(roi, {color: 'black'}, 'Approximate boundary', false);
print('Source images:', source.size());
print('CAMS native grid is approximately 44.5 km; 2026 may be incomplete.');

// Daily mean, with valid values converted from kg/m³ to µg/m³.
var offsets = ee.List.sequence(0, end.difference(start, 'day').subtract(1));
var daily = ee.ImageCollection.fromImages(offsets.map(function(n) {
  var date = start.advance(ee.Number(n), 'day');
  var images = source.filterDate(date, date.advance(1, 'day'));
  var blank = ee.Image.constant(0).rename('PM25').updateMask(ee.Image.constant(0));
  var pm = ee.Image(ee.Algorithms.If(images.size().gt(0),
    images.mean().multiply(1e9).rename('PM25'), blank));
  return pm.set({'system:time_start': date.millis(), 'source_count': images.size()});
})).filter(ee.Filter.gt('source_count', 0));

function checkAndExport(images, name) {
  images.size().evaluate(function(count, error) {
    if (error) { print('Availability check failed for ' + name, error); return; }
    print(name + ' — days with source images:', count);
    if (!count) { print('No data; export skipped:', name); return; }
    print('Last available source day:',
      ee.Date(images.aggregate_max('system:time_start')).format('YYYY-MM-dd'));
    var mean = images.mean().rename('PM25_mean_ug_m3').clip(roi);
    Map.addLayer(mean, {min: 0, max: 100, palette: ['blue', 'cyan', 'yellow', 'red']}, name, false);
    // Preserve native grid: the source projection is evaluated only for nonempty periods.
    var projection = ee.Image(source.first()).select(band).projection();
    Export.image.toDrive({
      image: mean.toFloat().unmask({value: -9999, sameFootprint: false}),
      description: name, folder: 'Baghdad_PM25_GeoTIFF', fileNamePrefix: name,
      region: roi, crs: projection, crsTransform: projection.transform(),
      maxPixels: 1e13, fileFormat: 'GeoTIFF',
      formatOptions: {cloudOptimized: true, noData: -9999}
    });
  });
}
[2023, 2024, 2025, 2026].forEach(function(year) {
  checkAndExport(daily.filterDate(ee.Date.fromYMD(year, 1, 1),
    ee.Date.fromYMD(year + 1, 1, 1)), 'Baghdad_CAMS_PM25_annual_mean_' + year);
});
checkAndExport(daily, 'Baghdad_CAMS_PM25_mean_2023_2026_available_days');
// Wait for checks; run each task in the Tasks tab. Files go to Google Drive.
// Counts describe days with source scenes, not valid days at every grid cell.
