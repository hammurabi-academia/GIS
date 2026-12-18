// Google Earth Engine JavaScript — Sentinel-5P tropospheric NO2.
// Exports annual mean GeoTIFFs (2023–2026) and a mean for the available period.
// Units: mol/m². These are atmospheric columns, not surface concentrations.

// IMPORTANT: No exact map polygon is available here.
// Replace this approximate rectangle with your drawn/imported boundary:
// var roi = geometry;
var roi = ee.Geometry.Rectangle([43.8, 32.8, 45.4, 34.2], null, false);
var start = ee.Date('2023-01-01');
var end = ee.Date('2027-01-01'); // Exclusive: includes 2026-12-31.
var band = 'tropospheric_NO2_column_number_density';
var folder = 'Baghdad_NO2_GeoTIFF';
var noData = -9999;

var collection = ee.ImageCollection('COPERNICUS/S5P/OFFL/L3_NO2')
  .filterBounds(roi)
  .filterDate(start, end)
  .select(band);

Map.centerObject(roi, 8);
Map.addLayer(roi, {color: 'black'}, 'Approximate study boundary', false);
print('Available source images:', collection.size());
print('First available source time:', collection.aggregate_min('system:time_start'));
print('Last available source time:', collection.aggregate_max('system:time_start'));
print('2026 exports include only available data, not necessarily a complete year.');

// A daily mean prevents days with multiple overpasses receiving extra weight.
var offsets = ee.List.sequence(0, end.difference(start, 'day').subtract(1));
var daily = ee.ImageCollection.fromImages(offsets.map(function(offset) {
  var date = start.advance(ee.Number(offset), 'day');
  var scenes = collection.filterDate(date, date.advance(1, 'day'));
  var empty = ee.Image.constant(0).rename('NO2')
    .updateMask(ee.Image.constant(0));
  var image = ee.Image(ee.Algorithms.If(scenes.size().gt(0),
    scenes.mean().rename('NO2'), empty));
  return image.set({
    'system:time_start': date.millis(),
    'source_count': scenes.size()
  });
})).filter(ee.Filter.gt('source_count', 0));

var visualization = {
  min: 0, max: 0.0002,
  palette: ['black', 'blue', 'cyan', 'yellow', 'red']
};

function exportMean(images, name) {
  var mean = images.select('NO2').mean().rename('NO2_mean_mol_m2').clip(roi);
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

// Create an export only if that year's collection contains observations.
[2023, 2024, 2025, 2026].forEach(function(year) {
  var annual = daily.filterDate(ee.Date.fromYMD(year, 1, 1),
    ee.Date.fromYMD(year + 1, 1, 1));
  annual.size().evaluate(function(count, error) {
    if (error) { print('Could not check year ' + year + ':', error); return; }
    print('Available days in ' + year + ':', count);
    if (count > 0) {
      print('Last available day in ' + year + ':',
        ee.Date(annual.aggregate_max('system:time_start')).format('YYYY-MM-dd'));
      exportMean(annual, 'Baghdad_S5P_NO2_annual_mean_' + year);
    } else {
      print('No observations; no export created for ' + year);
    }
  });
});

daily.size().evaluate(function(count, error) {
  if (error) { print('Could not check full period:', error); return; }
  if (count > 0) {
    exportMean(daily, 'Baghdad_S5P_NO2_mean_2023_2026_available_days');
  } else {
    print('No observations in the requested period.');
  }
});

// Wait for the availability checks to complete, then open Tasks and click Run
// for each desired export. Download the resulting .tif files from Google Drive.
// Masked pixels are stored as -9999 (NoData). Negative valid NO2 retrievals
// are retained; they are not automatically treated as missing observations.
