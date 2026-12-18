// Google Earth Engine Code Editor: Sentinel-5P absorbing aerosol index.
// AAI is a dimensionless index and is NOT PM2.5 concentration.
// Replace this approximate rectangle with your mapped polygon, e.g. var roi = geometry;
var roi = ee.Geometry.Rectangle([43.8, 32.8, 45.4, 34.2], null, false);
var start = ee.Date('2023-01-01');
var end = ee.Date('2027-01-01'); // Exclusive; includes 2026-12-31.
var band = 'absorbing_aerosol_index';
var source = ee.ImageCollection('COPERNICUS/S5P/OFFL/L3_AER_AI')
  .filterBounds(roi).filterDate(start, end).select(band);
Map.centerObject(roi, 8);
Map.addLayer(roi, {color: 'black'}, 'Approximate boundary', false);
print('Source images:', source.size());
print('2026 uses available observations and may be incomplete.');

// Average scenes within each UTC day, then average available days equally.
var offsets = ee.List.sequence(0, end.difference(start, 'day').subtract(1));
var daily = ee.ImageCollection.fromImages(offsets.map(function(n) {
  var date = start.advance(ee.Number(n), 'day');
  var images = source.filterDate(date, date.advance(1, 'day'));
  var blank = ee.Image.constant(0).rename('AAI').updateMask(ee.Image.constant(0));
  var value = ee.Image(ee.Algorithms.If(images.size().gt(0),
    images.mean().rename('AAI'), blank));
  return value.set({'system:time_start': date.millis(), 'source_count': images.size()});
})).filter(ee.Filter.gt('source_count', 0));

function checkAndExport(images, name) {
  images.size().evaluate(function(count, error) {
    if (error) { print('Availability check failed for ' + name, error); return; }
    print(name + ' — days with source scenes:', count);
    if (!count) { print('No data; export skipped:', name); return; }
    print('Last available source day:',
      ee.Date(images.aggregate_max('system:time_start')).format('YYYY-MM-dd'));
    var mean = images.mean().rename('AAI_mean').clip(roi);
    Map.addLayer(mean, {min: -1, max: 3, palette: ['blue', 'white', 'yellow', 'red']}, name, false);
    Export.image.toDrive({
      image: mean.toFloat().unmask({value: -9999, sameFootprint: false}),
      description: name, folder: 'Baghdad_AAI_GeoTIFF', fileNamePrefix: name,
      region: roi, scale: 1113.2, crs: 'EPSG:4326', maxPixels: 1e13,
      fileFormat: 'GeoTIFF', formatOptions: {cloudOptimized: true, noData: -9999}
    });
  });
}
[2023, 2024, 2025, 2026].forEach(function(year) {
  checkAndExport(daily.filterDate(ee.Date.fromYMD(year, 1, 1),
    ee.Date.fromYMD(year + 1, 1, 1)), 'Baghdad_S5P_AAI_annual_mean_' + year);
});
checkAndExport(daily, 'Baghdad_S5P_AAI_mean_2023_2026_available_days');
// Wait for the availability checks, then run the desired exports in Tasks.
// Counts refer to source days and can differ from valid days per pixel.
