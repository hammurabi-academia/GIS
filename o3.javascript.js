// Google Earth Engine Code Editor — JavaScript
// Sentinel-5P OFFL O3: annual mean GeoTIFFs, 2023–2026, plus period mean.
// This product measures TOTAL COLUMN ozone in mol/m², NOT surface ozone.
// Do not use O3_TCL for Baghdad: its tropical coverage excludes Baghdad.

// Replace this approximate rectangle with the exact polygon from your map.
// If your drawn/imported polygon is named geometry, use: var roi = geometry;
var roi = ee.Geometry.Rectangle([43.8, 32.8, 45.4, 34.2], null, false);
var start = ee.Date('2023-01-01');
var end = ee.Date('2027-01-01'); // Exclusive: includes 2026-12-31.
var band = 'O3_column_number_density';
var noData = -9999;
var folder = 'Baghdad_O3_GeoTIFF';

var source = ee.ImageCollection('COPERNICUS/S5P/OFFL/L3_O3')
  .filterBounds(roi)
  .filterDate(start, end)
  .select(band);

Map.centerObject(roi, 8);
Map.addLayer(roi, {color: 'black'}, 'Approximate study boundary', false);
print('Available source images:', source.size());
print('2026 results use available observations only and may represent a partial year.');

// Give available UTC calendar days equal weight, rather than individual scenes.
// Pixel masks are retained; missing observations are never replaced with zero.
var offsets = ee.List.sequence(0, end.difference(start, 'day').subtract(1));
var daily = ee.ImageCollection.fromImages(offsets.map(function(offset) {
  var date = start.advance(ee.Number(offset), 'day');
  var scenes = source.filterDate(date, date.advance(1, 'day'));
  var empty = ee.Image.constant(0).rename('O3')
    .updateMask(ee.Image.constant(0));
  var image = ee.Image(ee.Algorithms.If(scenes.size().gt(0),
    scenes.mean().rename('O3'), empty));
  return image.set({
    'system:time_start': date.millis(),
    'source_count': scenes.size()
  });
})).filter(ee.Filter.gt('source_count', 0));

var visualization = {
  min: 0.10, max: 0.16,
  palette: ['blue', 'cyan', 'green', 'yellow', 'red']
};

function exportMean(images, name) {
  var mean = images.select('O3').mean().rename('O3_mean_mol_m2').clip(roi);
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
  checkAndExport(annual, 'Baghdad_S5P_O3_annual_mean_' + year);
});
checkAndExport(daily, 'Baghdad_S5P_O3_mean_2023_2026_available_days');

// Run the script and wait for the availability checks to finish.
// Open Tasks and click Run for each desired export. Download the .tif files
// from Google Drive. Each image contains one mean total-column O3 band.
// Missing pixels are encoded as -9999 (NoData).
// Counts refer to days with source scenes; valid days can differ by pixel.
