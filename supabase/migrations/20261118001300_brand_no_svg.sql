-- SVG files can carry scripts; logos/banners are raster images only (the app never accepts SVG uploads).
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif'] where id = 'brand';
