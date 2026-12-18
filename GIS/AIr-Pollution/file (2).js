// Google Earth Engine Code Editor — JavaScript
// Sentinel-5P OFFL CO: annual means for 2023–2026 and available-period mean.
// CO_column_number_density is a total atmospheric column in mol/m²,
// NOT a ground-level CO concentration.

// No exact study-area map polygon was supplied in this chat.
// Replace the approximate rectangle with your drawn/imported geometry:
// var roi = geometry;
var roi = ee.Geometry.Rectangle([43.8, 32.8, 45.4, 34.2], null, false);
var start = ee.Date('2023-01-01');
var end = ee.Date('2027-01-01'); // Exclusive; includes 2026-12-31.
var band = 'CO_column_number_density';
var noData = -9999;
var folder = 'Baghdad_CO_GeoTIFF';

var source = ee.ImageCollection('COPERNICUS/S5P/OFFL/L3_CO')
  .filterBounds(roi)
  .filterDate(start, end)
  .select(band);

Map.centerObject(roi, 8);
Map.addLayer(roi, {color: 'black'}, 'Approximate study boundary', false);
print('Available source images:', source.size());
print('2026 exports use available observations only; the year may be incomplete.');

// First average overlapping scenes within each UTC day, then average days.
// Retain the catalog masks; do not turn missing observations into zero.
var offsets = ee.List.sequence(0, end.difference(start, 'day').subtract(1));
var daily = ee.ImageCollection.fromImages(offsets.map(function(offset) {
  var date = start.advance(ee.Number(offset), 'day');
  var scenes = source.filterDate(date, date.advance(1, 'day'));
  var empty = ee.Image.constant(0).rename('CO')
    .updateMask(ee.Image.constant(0));
  var image = ee.Image(ee.Algorithms.If(scenes.size().gt(0),
    scenes.mean().rename('CO'), empty));
  return image.set({
    'system:time_start': date.millis(),
    'source_count': scenes.size()
  });
})).filter(ee.Filter.gt('source_count', 0));

var visualization = {
  min: 0, max: 0.05,
  palette: ['black', 'blue', 'cyan', 'yellow', 'red']
};

function exportMean(images, name) {
  var mean = images.select('CO').mean().rename('CO_mean_mol_m2').clip(roi);
  Map.addLayer(mean, visualization, name, false);
  Export.image.toDrive({
    image: mean.toFloat().unmask({value: noData, sameFootprint: false}),
    description: name,
    folder: folder,
    fileNamePrefix: name,
    region: roi,
    scale: 1113.2, // Approximate catalog grid spacing, not sensor resolving power.
    crs: 'EPSG:4326',
    maxPixels: 1e13,
    fileFormat: 'GeoTIFF',
    formatOptions: {cloudOptimized: true, noData: noData}
  });
}

function checkAndExport(images, name) {
  images.size().evaluate(function(count, error) {
    if (error) {
      print('Availability check failed for ' + name + ':', error);
      return;
    }
    print(name + ' — calendar days with source scenes:', count);
    if (count > 0) {
      print(name + ' — first available source day:',
        ee.Date(images.aggregate_min('system:time_start')).format('YYYY-MM-dd'));
      print(name + ' — last available source day:',
        ee.Date(images.aggregate_max('system:time_start')).format('YYYY-MM-dd'));
      exportMean(images, name);
    } else {
      print('No source observations; export skipped for ' + name);
    }
  });
}

[2023, 2024, 2025, 2026].forEach(function(year) {
  var annual = daily.filterDate(ee.Date.fromYMD(year, 1, 1),
    ee.Date.fromYMD(year + 1, 1, 1));
  checkAndExport(annual, 'Baghdad_S5P_CO_annual_mean_' + year);
});
checkAndExport(daily, 'Baghdad_S5P_CO_mean_2023_2026_available_days');

// Run this script and wait for the asynchronous availability checks.
// In Tasks, click Run for each desired export, then download .tif files
// from Google Drive. Each raster contains one mean CO band in mol/m².
// Missing pixels are encoded as -9999. Source-day counts do not imply
// that every pixel has a valid retrieval on every counted day.
