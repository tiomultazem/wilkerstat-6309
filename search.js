(function () {
    var w = window.WILKERSTAT || {};
    var map = w.map || (typeof map_b5172ae46edd470b2ce166c0c004988e !== 'undefined' ? map_b5172ae46edd470b2ce166c0c004988e : null);
    var slsGeoJson = w.slsGeoJson || (typeof geo_json_96b7bb089f8f544c54df7b74fb59f524 !== 'undefined' ? geo_json_96b7bb089f8f544c54df7b74fb59f524 : null);
    var slsGroup = w.slsGroup || (typeof feature_group_482c57a4a12ea2bfdc2023acca8ae81e !== 'undefined' ? feature_group_482c57a4a12ea2bfdc2023acca8ae81e : null);
    if (!map || !slsGeoJson || !slsGroup) return;
    var DESA_THRESHOLD = 3;
    var highlighted = [];

    // --- Build search index dari GeoJSON SLS ---
    var index = [];
    slsGeoJson.eachLayer(function (layer) {
        var p = layer.feature && layer.feature.properties;
        if (!p) return;
        var parts = [p.nmdesa, p.nmsls, p.kdsubsls, p.nmkec, p.idsls];
        var searchText = parts.filter(Boolean).join(' ').toUpperCase();
        var display = (p.nmdesa || '') + ' \u2013 ' + (p.nmsls || '') +
                      ' [' + (p.kdsubsls || '') + '] (' + (p.nmkec || '') + ')';
        var desaKey = ((p.nmkec || '') + '|' + (p.nmdesa || '')).toUpperCase();
        index.push({ text: searchText, display: display, desa: desaKey, layer: layer });
    });

    // --- Helpers ---
    function resetHL() {
        highlighted.forEach(function (l) { slsGeoJson.resetStyle(l); });
        highlighted = [];
    }

    function zoomTo(layers) {
        resetHL();
        if (!map.hasLayer(slsGroup)) map.addLayer(slsGroup);
        var b = L.latLngBounds();
        layers.forEach(function (l) {
            b.extend(l.getBounds());
            l.setStyle({
                color: '#ff0000', weight: 4, opacity: 1,
                fillColor: '#ff6600', fillOpacity: 0.40
            });
            if (l.bringToFront) l.bringToFront();
            highlighted.push(l);
        });
        if (b.isValid()) {
            map.fitBounds(b, { padding: [50, 50], maxZoom: 17 });
        }
    }

    function find(q) {
        if (q.length < 2) return [];
        var u = q.toUpperCase();
        return index.filter(function (i) { return i.text.indexOf(u) !== -1; });
    }

    // --- Leaflet Control ---
    var Search = L.Control.extend({
        options: { position: 'topleft' },
        onAdd: function () {
            var box = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
            box.style.cssText =
                'position:relative;background:#fff;padding:6px;' +
                'border-radius:4px;box-shadow:0 1px 5px rgba(0,0,0,.4);';
            L.DomEvent.disableClickPropagation(box);
            L.DomEvent.disableScrollPropagation(box);

            var row = L.DomUtil.create('div', '', box);
            row.style.cssText = 'display:flex;';

            var inp = L.DomUtil.create('input', '', row);
            inp.type = 'text';
            inp.placeholder = 'Cari SLS\u2026';
            inp.style.cssText =
                'width:200px;padding:6px 8px;border:1px solid #ccc;' +
                'border-radius:4px 0 0 4px;outline:none;font-size:13px;';

            var btn = L.DomUtil.create('button', '', row);
            btn.innerHTML = '<i class="fa fa-search"></i>';
            btn.title = 'Cari';
            btn.style.cssText =
                'padding:6px 10px;border:1px solid #007bff;border-radius:0 4px 4px 0;' +
                'background:#007bff;color:#fff;cursor:pointer;font-size:14px;line-height:1;';

            var clearBtn = L.DomUtil.create('button', '', row);
            clearBtn.innerHTML = '\u00d7';
            clearBtn.title = 'Hapus pencarian';
            clearBtn.style.cssText =
                'padding:6px 8px;border:none;background:transparent;color:#999;' +
                'cursor:pointer;font-size:18px;line-height:1;display:none;margin-left:2px;';
            clearBtn.addEventListener('click', function () {
                inp.value = '';
                dd.style.display = 'none';
                dd.innerHTML = '';
                clearBtn.style.display = 'none';
                resetHL();
            });

            var dd = L.DomUtil.create('div', '', box);
            dd.style.cssText =
                'position:absolute;left:6px;right:6px;top:100%;' +
                'background:#fff;border:1px solid #ccc;border-radius:0 0 4px 4px;' +
                'max-height:200px;overflow-y:auto;display:none;z-index:10000;' +
                'box-shadow:0 2px 6px rgba(0,0,0,.25);margin-top:-2px;';

            // Debounce live search
            var timer;
            inp.addEventListener('input', function () {
                clearBtn.style.display = inp.value.length ? 'block' : 'none';
                clearTimeout(timer);
                timer = setTimeout(function () { liveSearch(inp.value.trim()); }, 250);
            });
            inp.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    clearTimeout(timer);
                    doSearch(inp.value.trim());
                }
            });
            btn.addEventListener('click', function () {
                clearTimeout(timer);
                doSearch(inp.value.trim());
            });
            document.addEventListener('click', function (e) {
                if (!box.contains(e.target)) dd.style.display = 'none';
            });

            function makeItem(text, css) {
                var d = document.createElement('div');
                d.style.cssText = 'padding:8px 10px;font-size:12px;' + (css || '');
                d.textContent = text;
                return d;
            }

            function liveSearch(q) {
                dd.innerHTML = '';
                if (q.length < 2) { dd.style.display = 'none'; return; }
                var m = find(q);
                dd.style.display = 'block';

                if (m.length === 0) {
                    dd.appendChild(makeItem('Tidak ditemukan', 'color:#999;'));
                } else {
                    var uniqueDesa = {};
                    m.forEach(function (i) { uniqueDesa[i.desa] = true; });
                    var desaCount = Object.keys(uniqueDesa).length;

                    if (desaCount > DESA_THRESHOLD) {
                        dd.appendChild(makeItem(
                            '\u26a0 Keyword terlalu umum (' + m.length +
                            ' hasil di ' + desaCount + ' desa). Tambahkan nama desa/kecamatan.',
                            'color:#dc3545;font-weight:bold;'
                        ));
                    } else {
                        m.forEach(function (item) {
                        var el = makeItem(item.display,
                            'cursor:pointer;border-bottom:1px solid #eee;');
                        el.addEventListener('mouseenter', function () {
                            el.style.background = '#f0f0f0';
                        });
                        el.addEventListener('mouseleave', function () {
                            el.style.background = '#fff';
                        });
                        el.addEventListener('click', function () {
                            dd.style.display = 'none';
                            inp.value = item.display;
                            zoomTo([item.layer]);
                        });
                        dd.appendChild(el);
                    });
                    }
                }
            }

            function doSearch(q) {
                dd.style.display = 'none';
                if (q.length < 2) return;
                var m = find(q);
                if (m.length === 0) {
                    dd.style.display = 'block';
                    dd.innerHTML = '';
                    dd.appendChild(makeItem('Tidak ditemukan', 'color:#999;'));
                    return;
                }
                var layers = m.map(function (i) { return i.layer; });
                zoomTo(layers);
            }

            return box;
        }
    });

    new Search().addTo(map);
})();

