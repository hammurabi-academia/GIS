// Google Earth Engine Code Editor — JavaScript
// Annual mean Sentinel-5P SO2 GeoTIFFs for 2023–2026, plus period mean.
// SO2_column_number_density units: mol/m² (atmospheric column, not surface concentration).

// Replace this approximate rectangle with the exact polygon from your map.
// If your imported/drawn polygon is named geometry, use: var roi = geometry;
var roi = ee.Geometry.Rectangle([43.8, 32.8, 45.4, 34.2], null, false);
var start = ee.Date('2023-01-01');
var end = ee.Date('2027-01-01'); // Exclusive: includes 2026-12-31.
var band = 'SO2_column_number_density';
var noData = -9999;
var folder = 'Baghdad_SO2_GeoTIFF';

var source = ee.ImageCollection('COPERNICUS/S5P/OFFL/L3_SO2')
  .filterBounds(roi)
  .filterDate(start, end)
  .select(band);

Map.centerObject(roi, 8);
Map.addLayer(roi, {color: 'black'}, 'Approximate study boundary', false);
print('Available source images:', source.size());
print('2026 results use available observations only; the year may be incomplete.');

// Equal weighting of available calendar days rather than individual scenes.
// Existing data masks are retained. Negative valid retrievals are not discarded.
var offsets = ee.List.sequence(0, end.difference(start, 'day').subtract(1));
var daily = ee.ImageCollection.fromImages(offsets.map(function(offset) {
  var date = start.advance(ee.Number(offset), 'day');
  var scenes = source.filterDate(date, date.advance(1, 'day'));
  var empty = ee.Image.constant(0).rename('SO2')
    .updateMask(ee.Image.constant(0));
  var image = ee.Image(ee.Algorithms.If(scenes.size().gt(0),
    scenes.mean().rename('SO2'), empty));
  return image.set({
    'system:time_start': date.millis(),
    'source_count': scenes.size()
  });
})).filter(ee.Filter.gt('source_count', 0));

var visualization = {
  min: -0.0005,
  max: 0.002,
  palette: ['blue', 'white', 'yellow', 'orange', 'red']
};

function exportMean(images, name) {
  var image = images.select('SO2').mean().rename('SO2_mean_mol_m2').clip(roi);
  Map.addLayer(image, visualization, name, false);
  Export.image.toDrive({
    image: image.toFloat().unmask({value: noData, sameFootprint: false}),
    description: name,
    folder: folder,
    fileNamePrefix: name,
    region: roi,
    scale: 1113.2, // Approximate product grid spacing, not sensor resolving power.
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
    print(name + ' — days with source scenes:', count);
    if (count > 0) {
      print(name + ' — first day:',
        ee.Date(images.aggregate_min('system:time_start')).format('YYYY-MM-dd'));
      print(name + ' — last day:',
        ee.Date(images.aggregate_max('system:time_start')).format('YYYY-MM-dd'));
      exportMean(images, name);
    } else {
      print('No source observations; export skipped for ' + name);
    }
  });
}

[2023, 2024, 2025, 2026].forEach(function(year) {
  var images = daily.filterDate(ee.Date.fromYMD(year, 1, 1),
    ee.Date.fromYMD(year + 1, 1, 1));
  checkAndExport(images, 'Baghdad_S5P_SO2_annual_mean_' + year);
});
checkAndExport(daily, 'Baghdad_S5P_SO2_mean_2023_2026_available_days');

// After running the script, wait for the availability checks to finish.
// Open Tasks, click Run for each desired export, and download .tif files
// from Google Drive. Each file contains a single mean SO2 band in mol/m².
// Missing pixels are encoded as -9999. NoData and negative valid SO2 differ.
