npm init -y
npm i remotion@4 @remotion/cli@4 @remotion/fonts@4 react@19 react-dom@19 d3-geo topojson-client world-atlas flag-icons
npm i -D typescript @types/react @types/d3-geo @types/topojson-client
mkdir -p public/flags public/fonts public/sfx public/basemap out
curl -sL "https://githubusercontent.com" -o public/fonts/Gelasio.ttf
curl -sL "https://githubusercontent.com" -o public/fonts/Anton.ttf
node -e "const fs=require('fs'),t=require('topojson-client'),c=require('world-atlas/countries-50m.json'),l=require('world-atlas/land-50m.json');fs.writeFileSync('public/basemap/borders.geojson',JSON.stringify(t.feature(c,c.objects.countries)));fs.writeFileSync('public/basemap/land.geojson',JSON.stringify(t.feature(l,l.objects.land)));console.log('SEMUA SIAP 100%!')"
