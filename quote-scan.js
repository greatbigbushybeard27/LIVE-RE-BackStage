/* Scan a quote -> fill in a new event job.
 *
 * - The photo is read ON THE PHONE by a free, open-source reader (ocr/). Nothing is
 *   uploaded and the photo is not kept.
 * - Only booking details are taken: job name, dates, customer, quote number and the
 *   equipment lines (what and how many). Prices, rates and totals are never read
 *   into the app.
 * - Everything is shown in the normal New Event Job form to check before saving.
 * - After the job is created, quote equipment lines are offered as matches to your
 *   stock. Nothing is added unless it is ticked and confirmed.
 */
(function(){
  'use strict';
  if (typeof window !== 'undefined' && window.BackstageQuoteScan) return;

  /* ------------------------------------------------------------------ *
   *  Parsing (pure functions)
   * ------------------------------------------------------------------ */
  var MONTHS = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12 };

  function pad2(n){ return (n < 10 ? '0' : '') + n; }
  function validIso(y, m, d){
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return y + '-' + pad2(m) + '-' + pad2(d);
  }
  // UK order (day first). Returns every date found in the text, in order.
  function findDates(text){
    var s = String(text || '').replace(/(\d)([OoIl])(?=\d)/g, function(_, d, c){ return d + (/[Oo]/.test(c) ? '0' : '1'); });
    var out = [], m;
    var re1 = /(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*[.\/-]\s*(\d{4}|\d{2})(?!\d)/g;
    while ((m = re1.exec(s))) {
      var y = +m[3]; if (m[3].length === 2) y += 2000;
      var iso = validIso(y, +m[2], +m[1]); if (iso) out.push({ iso: iso, at: m.index });
    }
    var re2 = /(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})/gi;
    while ((m = re2.exec(s))) {
      var iso2 = validIso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]); if (iso2) out.push({ iso: iso2, at: m.index });
    }
    out.sort(function(a, b){ return a.at - b.at; });
    return out.map(function(x){ return x.iso; });
  }

  var LOCAL_FIXES = [
    [/\bGue[rm]n?[sc]e[yv]\b/gi, 'Guernsey'], [/\bGuemsey\b/gi, 'Guernsey'], [/\bGuernsay\b/gi, 'Guernsey'],
    [/\bAlder[nm]ey\b/gi, 'Alderney'], [/\bJerse[yv]\b/gi, 'Jersey']
  ];
  function fixLocal(s){ LOCAL_FIXES.forEach(function(f){ s = s.replace(f[0], f[1]); }); return s; }
  function fixPostcode(s){ return s.replace(/\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/g, '$1 $2'); }

  var ORG_WORDS = /\b(club|ltd|limited|llc|plc|association|assoc|school|college|council|parish|church|society|trust|hotel|company|co\.|group|services|committee|rotary|charity|foundation|centre|center|union|league|team|fc|rfc|bar|pub|restaurant|cafe|café|events?|catering|group|states|authority|department|office|guild|friends)\b/i;
  function looksLikeOrganisation(name){ return ORG_WORDS.test(name || ''); }

  function cleanLine(l){ return String(l || '').replace(/[\u00a0\t]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function alnumRatio(l){ var a = (l.match(/[A-Za-z0-9]/g) || []).length; return l.length ? a / l.length : 0; }
  function isNumTok(t){ return /^£?\d[\d,]*(\.\d+)?$/.test(t); }
  function isJunkTok(t){ return /^[^A-Za-z0-9]+$/.test(t); }

  // Split a line into its words and the numbers at the end (quantity, rate, ...).
  // The rate and total are only used to find the quantity and are thrown away.
  function splitTrailingNumbers(line){
    var toks = line.split(' '), nums = [];
    while (toks.length && (isNumTok(toks[toks.length - 1]) || isJunkTok(toks[toks.length - 1]))) {
      var t = toks.pop(); if (isNumTok(t)) nums.unshift(t);
    }
    return { text: toks.join(' ').trim(), nums: nums };
  }
  function qtyFrom(nums){
    if (!nums.length) return null;
    var first = nums[0].replace(/[£,]/g, '');
    return /^\d+$/.test(first) && +first >= 1 && +first <= 9999 ? +first : null;
  }
  function tidyTitle(s){
    s = s.replace(/^[^A-Za-z0-9(]+/, '').replace(/\s+/g, ' ').trim();
    var toks = s.split(' ');
    while (toks.length > 1 && /^[^A-Za-z0-9]$|^[a-z]$/.test(toks[toks.length - 1])) toks.pop();
    return fixLocal(toks.join(' '));
  }

  function parseQuote(raw, opts){
    var cont = !!(opts && opts.continuation);   // page 2, 3...: equipment lines only
    var all = String(raw || '').split(/\r?\n/).map(cleanLine).filter(Boolean);
    var res = { quoteNo: '', customerName: '', address: [], eventName: '', eventDate: '', onsiteDate: '', endDate: '', items: [], notes: [], timeline: [] };

    var iAddr = all.findIndex(function(l){ return /^\W*ADDRESS\b/i.test(l); });
    var iEvt  = all.findIndex(function(l){ return /EVENT\s*DATE/i.test(l); });
    var iDesc = all.findIndex(function(l){ return /^\W*DESCRIPTION\b/i.test(l); });
    // Items stop at the build timeline, the terms or the final total. Bank details are skipped line by line,
    // because they are repeated at the foot of every page of a multi-page quote.
    var iEnd  = all.findIndex(function(l, i){ return i > Math.max(iDesc, 0) && /^\W*(build\s*(and|&)\s*de.?rig|time\s*line|weather\b|thank\s*you|accepted\s*by|terms\b|payment\b)|^\W*total\b.*\d|\bterms\s*(and|&)\s*conditions\b/i.test(l); });
    if (iEnd < 0) iEnd = all.length;

    // Quote number (header only, before the ADDRESS block)
    var head = all.slice(0, iAddr >= 0 ? iAddr : (iEvt > 0 ? iEvt : Math.min(all.length, 14))).join(' ');
    var qm = head.match(/(?:Q?uote|ote)\s*(?:no\.?|number|ref\.?|#|:)?\s*([A-Z]{0,3}\d{3,7})\b/i);
    if (qm) res.quoteNo = qm[1];

    // Customer: the lines under ADDRESS, up to EVENT DATE
    // If the word ADDRESS was not read, the customer starts after the last line of the
    // company's own header (its email, website or phone number) above EVENT DATE.
    var blockStart = iAddr >= 0 ? iAddr + 1 : -1;
    if (blockStart < 0 && iEvt > 0) {
      for (var j = iEvt - 1; j >= 0; j--) { if (/@|www\.|\.com\b|\b0\d{3,4}\s?\d{5,6}\b/i.test(all[j])) { blockStart = j + 1; break; } }
    }
    if (blockStart >= 0) {
      var stop = iEvt > blockStart ? iEvt : (iDesc > blockStart ? iDesc : Math.min(all.length, blockStart + 7));
      var block = all.slice(blockStart, stop).map(function(l){
        return cleanLine(l
          .replace(/\b(\d{1,2}\s*[.\/-]\s*\d{1,2}\s*[.\/-]\s*\d{2,4})\b/g, ' ')
          .replace(/£\s*\d[\d,]*(\.\d+)?/g, ' ')
          .replace(/\b(DATE|TOTAL|QUOTE)\b/gi, ' ')
          .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.)]+$/g, ' '));
      }).filter(function(l){
        var chars = l.toLowerCase().replace(/[^a-z0-9]/g, '');
        var distinct = {}; chars.split('').forEach(function(c){ distinct[c] = 1; });
        return chars.length >= 3 && alnumRatio(l) >= 0.6 && Object.keys(distinct).length >= 4;   // drops scan noise such as "EE eee"
      });
      if (block.length) {
        res.customerName = fixLocal(block[0]);
        res.address = block.slice(1).map(function(l){ return fixPostcode(fixLocal(l)); });
      }
    }

    // Event date(s)
    if (iEvt >= 0) {
      var dates = findDates(all.slice(iEvt, iEvt + 3).join(' '));
      if (dates.length) { res.eventDate = dates[0]; if (dates[1] && dates[1] > dates[0]) res.endDate = dates[1]; }
    }

    // Description area: first plain line is the job name, lines with a quantity are equipment
    var from = iDesc >= 0 ? iDesc + 1 : (iEvt >= 0 ? iEvt + 2 : 0);
    var last = (cont && opts.last) || null, titleTaken = cont;
    for (var i = from; i < iEnd; i++) {
      var line = all[i].replace(/^[^A-Za-z0-9'"(£]+/, '').replace(/^[a-z]{1,3}\s+(?=[A-Z0-9])/, '').replace(/^\d{1,3}\s+(?=\d)/, '');
      if (alnumRatio(line) < 0.5 || line.replace(/[^A-Za-z]/g, '').length < 2) continue;
      // headers repeated on later pages, subtotals, and the bank-details block (money is never read)
      if (/^\W*DESCRIPTION\b/i.test(line) || /^\W*(sub\s*)?total\b|^\W*(deposit|balance|vat)\b/i.test(line) || /^\W*account\b|sort\s*code|\biban\b|\bbank\b/i.test(line)) { last = null; continue; }
      var sp = splitTrailingNumbers(line);
      // a "quantity" with pence (e.g. a delivery charge worked out as a percentage of the total) is a charge, not equipment
      if (sp.nums.length >= 2 && /\./.test(sp.nums[0].replace(/[£,]/g, ''))) { last = null; continue; }
      var qty = qtyFrom(sp.nums);
      // An equipment line ends with its quantity and rate (two or more numbers); anything else is a title or heading.
      if (sp.text.length > 0 && sp.nums.length >= 2) {
        titleTaken = true;
        last = { desc: sp.text, qty: qty || 1, qtyGuessed: !qty };
        res.items.push(last);
      } else if (!titleTaken && !res.eventName) {
        res.eventName = tidyTitle(sp.nums.length === 1 && sp.text ? sp.text : line);   // a lone trailing number is the 0.00 amount column
        titleTaken = true;
        last = null;
      } else if (last && /^[a-z(]/.test(line)) {
        last.desc += ' ' + sp.text;           // wrapped description line
      } else {
        last = null;                          // a heading such as "Stage": not equipment
      }
    }

    if (cont) { res.last = last; return res; }

    // Build / de-rig timeline: gives the onsite date (first build day) and the end date (last day), and is kept as a note.
    var iTl = all.findIndex(function(l, k){ return k > Math.max(iDesc, 0) && /build\s*(and|&)\s*de.?rig|time\s*line/i.test(l); });
    if (iTl >= 0) {
      var tl = [], dts = [];
      for (var k = iTl + 1; k < all.length && tl.length < 40; k++) {
        var tlLine = all[k];
        if (/^\W*(weather\b|thank\s*you|accepted\s*by|terms\b|total\b|account\b)/i.test(tlLine)) break;
        if (alnumRatio(tlLine) < 0.5) continue;
        var found = findDates(tlLine.slice(0, 40));
        if (found.length) { dts = dts.concat(found); tl.push(tlLine.replace(/\s+/g, ' ').slice(0, 200)); }
        else if (tl.length && /^[a-z(]/.test(tlLine)) tl[tl.length - 1] += ' ' + tlLine.replace(/\s+/g, ' ');   // wrapped line
      }
      dts = dts.filter(function(d){ return /^\d{4}-\d{2}-\d{2}$/.test(d); }).sort();
      if (dts.length) {
        if (res.eventDate && dts[0] < res.eventDate) res.onsiteDate = dts[0];
        var lastD = dts[dts.length - 1];
        if (res.eventDate && lastD > res.eventDate) res.endDate = lastD;
      }
      res.timeline = tl;
    }

    // Dates that look odd are flagged for the user to check
    var now = new Date(), y0 = now.getFullYear();
    if (!res.eventDate) res.notes.push('I could not find the event date.');
    else { var yy = +res.eventDate.slice(0, 4); if (yy < y0 - 1 || yy > y0 + 3) res.notes.push('The event date looks unusual: check it.'); }
    if (!res.customerName) res.notes.push('I could not find the customer.');
    if (!res.eventName) res.notes.push('I could not find a job name.');
    return res;
  }

  // Later pages carry only equipment lines (and may repeat the page header); add them to the first page's result.
  function addPage(first, raw){
    var more = parseQuote(raw, { continuation: true, last: first._last || null });
    var seen = {}; first.items.forEach(function(it){ seen[it.desc.toLowerCase() + '|' + it.qty] = 1; });
    var added = 0;
    more.items.forEach(function(it){ var k = it.desc.toLowerCase() + '|' + it.qty; if (!seen[k]) { seen[k] = 1; first.items.push(it); added++; } });
    first._last = first.items[first.items.length - 1] || null;
    return added;
  }

  /* ------------------------------------------------------------------ *
   *  Matching quote lines to stock
   * ------------------------------------------------------------------ */
  var STOP = {};
  'the a an of and for to in on with by per inc incl including whole site main from following size sizes made up your our supply supplied hire'.split(' ').forEach(function(w){ STOP[w] = 1; });
  var SYN = { gen: 'generator', genny: 'generator', gens: 'generator', trestles: 'trestle', mtr: 'm', mtrs: 'm' };

  function normText(s){
    s = String(s || '').toLowerCase().replace(/[’`‘]/g, "'");
    s = s.replace(/(\d)\s*'(?!')/g, '$1ft ').replace(/(\d)\s*(?:"|''|”|″)/g, '$1in ');
    s = s.replace(/(\d)\s*(mtrs?|metres?|meters?)\b/g, '$1m');
    s = s.replace(/(\d)\s*(foot|feet)\b/g, '$1ft');
    s = s.replace(/(\d+)\s*[x×]\s*(?=\d)/g, '$1 ');
    s = s.replace(/\bx\b/g, ' ');
    return s.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2');   // so "100kva" and "100 kVA" match
  }
  function stem(t){
    if (SYN[t]) t = SYN[t];
    if (t.length > 4 && /ies$/.test(t)) return t.slice(0, -3) + 'y';
    if (t.length > 3 && /s$/.test(t) && !/ss$/.test(t)) return t.slice(0, -1);
    return t;
  }
  function tokens(s){
    var seen = {}, out = [];
    normText(s).split(/[^a-z0-9]+/).forEach(function(t){
      if (!t || STOP[t]) return;
      t = stem(t); if (!t || STOP[t] || seen[t]) return;
      seen[t] = 1; out.push(t);
    });
    return out;
  }
  function weight(t){ return /\d/.test(t) ? 1.5 : (t.length >= 3 ? 1 : 0.4); }
  function lev(a, b){
    if (a === b) return 0;
    var m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
  }
  function sameTok(a, b){
    if (a === b) return true;
    if (/\d/.test(a) || /\d/.test(b)) return false;
    if (a.length >= 5 && b.length >= 5 && lev(a, b) <= (a.length >= 9 ? 2 : 1)) return true;
    return false;
  }
  function score(lineToks, invToks){
    if (!lineToks.length || !invToks.length) return 0;
    var tot = 0, got = 0, alphaHit = false, missingNum = 0;
    invToks.forEach(function(t){
      var w = weight(t); tot += w;
      var hit = lineToks.some(function(l){ return sameTok(t, l); });
      if (hit) { got += w; if (!/\d/.test(t) && t.length >= 4) alphaHit = true; }
      else if (/\d/.test(t)) missingNum++;
    });
    if (!alphaHit) return 0;
    var lineTot = 0, lineGot = 0;
    lineToks.forEach(function(l){ var w = weight(l); lineTot += w; if (invToks.some(function(t){ return sameTok(t, l); })) lineGot += w; });
    var cover = Math.max(0, got / tot - 0.35 * missingNum);
    var prec = lineTot ? lineGot / lineTot : 0;
    return cover * 0.85 + Math.min(1, prec * 2) * 0.15;
  }

  // stock: [{k, label, x}] ; returns the best candidates for one quote line
  function candidates(desc, stock){
    var lt = tokens(desc), out = [];
    stock.forEach(function(s){
      var sc = score(lt, tokens(s.x.name));
      if (sc >= 0.45) out.push({ s: s, score: sc });
    });
    out.sort(function(a, b){ return (b.score - a.score) || (String(a.s.x.name).length - String(b.s.x.name).length); });
    return out.slice(0, 6);
  }
  var GOOD = 0.8;

  /* ------------------------------------------------------------------ *
   *  Reading the photo (on the phone)
   * ------------------------------------------------------------------ */
  function abs(p){ return new URL(p, document.baseURI).href; }
  function loadScript(src){
    return new Promise(function(res, rej){
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function(){ rej(new Error('Could not load the reader. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
  }
  // Straighten a crooked photo: find the angle at which the lines of text line up best
  // (most ink on the fewest rows) and turn the picture by that much.
  function findSkew(canvas){
    var sw = Math.min(700, canvas.width), sh = Math.round(canvas.height * sw / canvas.width);
    var sm = document.createElement('canvas'); sm.width = sw; sm.height = sh;
    var sctx = sm.getContext('2d'); sctx.drawImage(canvas, 0, 0, sw, sh);
    var px = sctx.getImageData(0, 0, sw, sh).data, lum = new Float32Array(sw * sh), i, x, y;
    for (i = 0; i < sw * sh; i++) lum[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
    var integ = new Float64Array((sw + 1) * (sh + 1));
    for (y = 0; y < sh; y++) { var row = 0; for (x = 0; x < sw; x++) { row += lum[y * sw + x]; integ[(y + 1) * (sw + 1) + x + 1] = integ[y * (sw + 1) + x + 1] + row; } }
    var R = 5, pts = [];
    for (y = R; y < sh - R; y += 1) for (x = R; x < sw - R; x += 1) {
      var sum = integ[(y + R + 1) * (sw + 1) + x + R + 1] - integ[(y - R) * (sw + 1) + x + R + 1] - integ[(y + R + 1) * (sw + 1) + x - R] + integ[(y - R) * (sw + 1) + x - R];
      var mean = sum / ((2 * R + 1) * (2 * R + 1));
      if (lum[y * sw + x] < mean * 0.8 && lum[y * sw + x] < 200) pts.push(x, y);
    }
    if (pts.length < 400) return 0;
    function fit(deg){
      var t = deg * Math.PI / 180, c = Math.cos(t), sn = Math.sin(t), bins = new Float32Array(sh + sw + 4), off = sw + 2, sc = 0, j;
      for (j = 0; j < pts.length; j += 2) bins[Math.round(pts[j + 1] * c - pts[j] * sn) + off]++;
      for (j = 0; j < bins.length; j++) sc += bins[j] * bins[j];
      return sc;
    }
    var best = 0, bestS = fit(0), base = bestS, d;
    for (d = -20; d <= 20; d += 1) { var v = fit(d); if (v > bestS) { bestS = v; best = d; } }
    var c0 = best; for (d = c0 - 1; d <= c0 + 1; d += 0.25) { var v2 = fit(d); if (v2 > bestS) { bestS = v2; best = d; } }
    return bestS > base * 1.03 ? best : 0;
  }
  function rotateCanvas(canvas, deg){
    var t = -deg * Math.PI / 180, w = canvas.width, h = canvas.height;
    var nw = Math.ceil(Math.abs(w * Math.cos(t)) + Math.abs(h * Math.sin(t))), nh = Math.ceil(Math.abs(w * Math.sin(t)) + Math.abs(h * Math.cos(t)));
    var out = document.createElement('canvas'); out.width = nw; out.height = nh;
    var o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, nw, nh);
    /* Fill the corners with a blurred copy of the photo: big flat blank wedges make the reader give up. */
    try { o.filter = 'blur(40px)'; o.drawImage(canvas, 0, 0, nw, nh); o.filter = 'none'; } catch (e) { o.filter = 'none'; }
    o.translate(nw / 2, nh / 2); o.rotate(t); o.drawImage(canvas, -w / 2, -h / 2);
    return out;
  }

  async function prepImage(file){
    var bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      bmp = await new Promise(function(res, rej){ var u = URL.createObjectURL(file), im = new Image(); im.onload = function(){ res(im); }; im.onerror = function(){ rej(new Error('That file could not be opened as a picture.')); }; im.src = u; });
    }
    var w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
    var sc = Math.min(1, 2200 / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    var ctx = c.getContext('2d');
    try { ctx.filter = 'grayscale(1) contrast(1.15)'; } catch (e) {}
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    var skew = 0; try { skew = findSkew(c); } catch (e) { console.warn('skew check failed', e); }
    api.lastSkew = skew;
    return Math.abs(skew) >= 0.5 ? rotateCanvas(c, skew) : c;
  }
  /* ---- PDFs: read the text that is already in the file (exact), fall back to the photo reader for scanned PDFs ---- */
  function isPdf(f){ return !!f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')); }
  // pdf.js gives separate text pieces with positions; put the pieces on the same row back together, left to right.
  function groupPdfItems(items){
    var rows = [];
    items.forEach(function(it){
      if (!it || typeof it.str !== 'string' || !it.str.trim()) return;
      var x = it.transform[4], y = it.transform[5], h = Math.abs(it.height || it.transform[3] || 10);
      var row = null;
      for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - y) <= Math.max(2.5, h * 0.4)) { row = rows[i]; break; }
      if (!row) { row = { y: y, parts: [] }; rows.push(row); }
      row.parts.push({ x: x, w: it.width || 0, h: h, s: it.str });
    });
    rows.sort(function(a, b){ return b.y - a.y; });
    return rows.map(function(r){
      r.parts.sort(function(a, b){ return a.x - b.x; });
      var out = '', end = null;
      r.parts.forEach(function(p){
        if (end !== null) { var gap = p.x - end; out += gap > p.h * 0.15 ? (gap > p.h * 2 ? '   ' : ' ') : ''; }
        out += p.s; end = p.x + p.w;
      });
      return out.replace(/\s+$/, '');
    }).join('\n');
  }
  async function readPdf(file, onProgress){
    onProgress && onProgress('Opening the PDF…', 0);
    if (!window.pdfjsLib) await loadScript(abs('pdfjs/pdf.min.js?v=1'));
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = abs('pdfjs/pdf.worker.min.js?v=1');
    var doc;
    try { doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
    catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'That PDF is password protected.' : 'That PDF could not be opened.'); }
    var n = Math.min(doc.numPages, 12), texts = [];
    for (var i = 1; i <= n; i++) {
      var page = await doc.getPage(i);
      texts.push(groupPdfItems((await page.getTextContent()).items));
      onProgress && onProgress('Reading the PDF…', i / n);
    }
    var text = texts.join('\n');
    if (text.replace(/[^A-Za-z0-9]/g, '').length >= 60) { try { doc.destroy(); } catch (e) {} return text; }
    // No real text in it: it is a picture of a page. Draw each page and read it like a photo.
    var all = [];
    for (var k = 1; k <= n; k++) {
      var pg = await doc.getPage(k), vp = pg.getViewport({ scale: 2 }), cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      all.push(await readText(cv, function(t, f){ onProgress && onProgress('Page ' + k + ' of ' + n + ': ' + t, f); }));
    }
    try { doc.destroy(); } catch (e) {}
    return all.join('\n');
  }
  async function readText(file, onProgress){
    onProgress && onProgress('Opening the photo…', 0);
    var canvas = (file && typeof file.getContext === 'function') ? file : await prepImage(file);
    if (!window.Tesseract) { onProgress && onProgress('Loading the reader (first time only)…', 0); await loadScript(abs('ocr/tesseract.min.js?v=1')); }
    var worker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: abs('ocr/worker.min.js'), corePath: abs('ocr/core'), langPath: abs('ocr/lang'), gzip: true, cacheMethod: 'none',
      logger: function(m){ if (m && m.status === 'recognizing text' && onProgress) onProgress('Reading the page…', m.progress || 0); else if (m && /loading/.test(m.status || '') && onProgress) onProgress('Loading the reader (first time only)…', m.progress || 0); }
    });
    try {
      var r = await worker.recognize(canvas);
      return r.data.text || '';
    } finally { try { await worker.terminate(); } catch (e) {} }
  }

  /* ------------------------------------------------------------------ *
   *  The New Event Job form
   * ------------------------------------------------------------------ */
  var api;
  var scanned = null, pages = 0;   // first page's result, so more pages can be added
  var pending = null;     // equipment lines waiting for the job to be created
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function(id){ return document.getElementById(id); };

  function styleOnce(){
    if ($('qs_style')) return;
    var st = document.createElement('style'); st.id = 'qs_style';
    st.textContent = '.qs-dupe{margin:0 0 10px;padding:10px;border:1px solid #f0c27b;border-radius:10px;background:#2a2417}.qs-dupe button{margin:8px 0}.qs-box{margin:10px 0 16px;padding:12px;border:1px dashed #3f6a52;border-radius:12px;background:#14201a}' +
      '.qs-box button{width:100%}.qs-msg{margin-top:9px;font-size:.92em;line-height:1.4}.qs-bar{height:6px;border-radius:4px;background:#0c1511;margin-top:8px;overflow:hidden}.qs-bar i{display:block;height:100%;width:0;background:#4ade80;transition:width .2s}' +
      '.qs-filled{outline:2px solid #4ade80 !important;outline-offset:1px}.qs-check{outline:2px solid #f0c27b !important;outline-offset:1px}' +
      '.qs-line{padding:10px 0;border-top:1px solid #2a3b31}.qs-line b{color:#9be0bf}.qs-line select,.qs-line input{width:100%;margin-top:6px}.qs-line .qs-qty{width:6.5em;display:inline-block}';
    document.head.appendChild(st);
  }
  function setField(id, val, uncertain){
    var el = $(id); if (!el || val == null || val === '') return false;
    el.value = val;
    el.classList.remove('qs-filled', 'qs-check'); el.classList.add(uncertain ? 'qs-check' : 'qs-filled');
    try { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    return true;
  }

  function fillForm(p){
    var filled = [], check = [];
    if (setField('e_name', p.eventName)) filled.push('job name');
    if (p.eventDate) {
      setField('e_date', p.eventDate); filled.push('event date');
      setField('e_end_date', p.endDate || p.eventDate);
      if (p.onsiteDate && setField('e_onsite_date', p.onsiteDate)) { filled.push('onsite date'); $('e_onsite_date').classList.add('qs-check'); check.push('check the onsite date (taken from the first day of the build timeline)'); }
      if (p.endDate) { $('e_end_date').classList.add('qs-check'); check.push('check the end date (taken from the last day of the build timeline)'); }
      var ey = +p.eventDate.slice(0, 4), y0 = new Date().getFullYear();
      if (ey < y0 - 1 || ey > y0 + 3) { $('e_date').classList.add('qs-check'); check.push('the event date looks unusual'); }
    }
    if (p.customerName) {
      var org = looksLikeOrganisation(p.customerName);
      var typeEl = $('event-customer-type');
      if (typeEl) { typeEl.value = org ? 'organisation' : 'individual'; if (typeof window.toggleBookingCustomerTypeBV175 === 'function') window.toggleBookingCustomerTypeBV175('event'); }
      if (org) {
        setField('event-organisation-name', p.customerName);
        var c = $('event-contact-name'); if (c) { c.placeholder = 'Who is the contact? (not on the quote)'; c.classList.add('qs-check'); }
        check.push('add the contact name (it is not on the quote)');
      } else setField('event-contact-name', p.customerName);
      filled.push('customer');
    }
    var notes = [];
    if (p.quoteNo) notes.push('Quote ' + p.quoteNo);
    if (p.address.length) notes.push('Customer address: ' + p.address.join(', '));
    if (p.timeline && p.timeline.length) notes.push('Build timeline:\n' + p.timeline.join('\n'));
    if (notes.length) {
      var n = $('e_notes');
      if (n) { var line = notes.slice(0, 2).join(' · ') + (notes.length > 2 ? '\n\n' + notes.slice(2).join('\n') : ''); n.value = (n.value ? n.value + '\n' : '') + line; n.classList.add('qs-filled'); filled.push('notes'); }
    }
    return { filled: filled, check: check };
  }

  async function onPick(input){
    var files = Array.prototype.slice.call(input.files || []); input.value = '';
    if (!files.length) return;
    var more = input === $('qs_file2');
    var msg = $('qs_msg'), bar = $('qs_bar'), btn = $('qs_btn');
    btn.disabled = true; $('qs_more').disabled = true; bar.style.display = 'block';
    var prog = function(text, f){ msg.textContent = text; bar.firstChild.style.width = Math.round((f || 0) * 100) + '%'; };
    try {
      var parsed, r, startAt = 0;
      if (more && scanned) { parsed = scanned; startAt = 0; }
      for (var fi = 0; fi < files.length; fi++) {
        var label = files.length > 1 ? 'Page ' + (fi + 1) + ' of ' + files.length + ': ' : '';
        var text = isPdf(files[fi]) ? await readPdf(files[fi], function(t, f){ prog(label + t, f); }) : await readText(files[fi], function(t, f){ prog(label + t, f); });
        if (!parsed) { parsed = parseQuote(text); parsed._last = parsed.items[parsed.items.length - 1] || null; scanned = parsed; pages = 1; }
        else { addPage(parsed, text); pages++; }
      }
      r = more ? { filled: [], check: [] } : fillForm(parsed);
      var dupe = (!more && parsed.quoteNo) ? findExisting(parsed.quoteNo) : null;
      pending = (parsed.items.length || parsed.quoteNo) ? { items: parsed.items, quoteNo: parsed.quoteNo } : null;
      $('qs_more').style.display = 'inline-block';
      var bits = [];
      if (more) bits.push('<b style="color:#9be0bf">Page added (' + pages + ' page' + (pages === 1 ? '' : 's') + ' so far).</b>');
      else if (r.filled.length) bits.push('<b style="color:#9be0bf">Filled in: ' + esc(r.filled.join(', ')) + '.</b>');
      else bits.push('<b style="color:#f0c27b">I could not find booking details in that file.</b> For a photo, try again with the whole page in view, flat, in good light.');
      if (pending && parsed.items.length) bits.push(parsed.items.length + ' equipment line' + (parsed.items.length === 1 ? '' : 's') + ' found. After you create the job you can match them to your stock.');
      var warn = parsed.notes.concat(r.check.map(function(x){ return x.charAt(0).toUpperCase() + x.slice(1) + '.'; }));
      if (warn.length) bits.push('<span style="color:#f0c27b">' + esc(warn.join(' ')) + '</span>');
      if (dupe) bits.unshift('<div class="qs-dupe"><b>Quote ' + esc(parsed.quoteNo) + ' is already booked as “' + esc(dupe.name) + '”.</b><br><button type="button" onclick="BackstageQuoteScan.startUpdate(\'' + esc(dupe.id) + '\')">🔄 Update that booking</button> <span class="small muted">or carry on below to create a separate booking.</span></div>');
      bits.push('<span class="muted">Please check everything below before creating the job. The photo or PDF was read on this phone and has not been saved or sent anywhere. No prices are used.</span>');
      msg.innerHTML = bits.join('<br>');
    } catch (e) {
      console.error('Quote scan failed', e);
      msg.innerHTML = '<span style="color:#f0c27b">The scan did not work: ' + esc(e && e.message || e) + '</span>';
    } finally { btn.disabled = false; $('qs_more').disabled = false; bar.style.display = 'none'; }
  }

  function injectScanUI(){
    styleOnce();
    var body = $('modalBody'); if (!body || $('qs_box')) return;
    var h = body.querySelector('h2'); if (!h) return;
    h.insertAdjacentHTML('afterend',
      '<div class="qs-box" id="qs_box"><button type="button" class="secondary" id="qs_btn">📷 Scan a quote to fill this in</button>' +
      '<input type="file" id="qs_file" accept="image/*,application/pdf,.pdf" multiple style="display:none">' +
      '<button type="button" class="secondary" id="qs_more" style="display:none;margin-left:6px">➕ Add another page</button><input type="file" id="qs_file2" accept="image/*,application/pdf,.pdf" multiple style="display:none">' +
      '<div class="qs-bar" id="qs_bar" style="display:none"><i></i></div><div class="qs-msg small" id="qs_msg">Take a photo of your quote, or choose a photo or PDF from your phone. For a quote with several pages, choose all the pages together, or add the next page afterwards.</div></div>');
    $('qs_btn').onclick = function(){ $('qs_file').click(); };
    $('qs_file').onchange = function(){ onPick(this); };
    $('qs_more').onclick = function(){ $('qs_file2').click(); };
    $('qs_file2').onchange = function(){ onPick(this); };
  }

  /* ------------------------------------------------------------------ *
   *  Equipment matching (after the job exists)
   * ------------------------------------------------------------------ */
  var SECTIONS = [['marquee', 'Marquee Stock'], ['furniture', 'Furniture & Props'], ['power', 'Power & Distro'], ['portaloo', 'Portaloo'], ['paChillers', 'PA Caravans & Chillers'], ['handling', 'Handling Equipment'], ['av', 'AV Equipment']];
  function stockList(){
    var out = [];
    SECTIONS.forEach(function(sec){
      var arr = []; try { arr = (typeof stockInventoryForSection === 'function' ? stockInventoryForSection(sec[0]) : []) || []; } catch (e) {}
      arr.forEach(function(x){ if (x && x.id && x.name) out.push({ k: sec[0], label: sec[1], x: x }); });
    });
    return out;
  }
  // Which section an unmatched line most likely belongs in (the user can change it).
  function guessSection(desc){
    var d = String(desc || '').toLowerCase();
    if (/\b(loo|loos|toilet|toilets|urinal|wc|portaloo|portaloos)\b/.test(d)) return 'portaloo';
    if (/chiller|fridge|freezer|cold room|caravan|\bpa\b|sound system/.test(d)) return 'paChillers';
    if (/forklift|telehandler|pallet|trolley|loader|handling/.test(d)) return 'handling';
    if (/speaker|microphone|\bmic\b|projector|projection|\bscreen\b|\bav\b|\bdj\b|mixer|amplifier/.test(d)) return 'av';
    if (/generator|kva|distro|cable|power|light|uplight|\bled\b|strip|fluorescent|lamp|socket|diesel|fuel/.test(d)) return 'power';
    if (/chair|table|trestle|\bbar\b|stool|bench|sofa|barrier|carpet|furniture|prop\b/.test(d)) return 'furniture';
    return 'marquee';
  }
  var FREE_SECTIONS = SECTIONS;   // every booking section can take a line as written (vehicles are assigned on the job page, not as lines)
  var ctx = null;     // { eventId, rows:[{item, cands, options}], quoteNo }
  function freeNow(e, x){ try { return stockAvailable(x, e.date || '', e.id, e.endDate || e.date || ''); } catch (err) { return 0; } }

  function showEquipmentMatch(eventId, items, quoteNo, opts){
    var e = (data.events || []).find(function(z){ return z.id === eventId; }); if (!e || !items.length) return;
    styleOnce();
    var stock = stockList();
    var rows = items.map(function(it){ return { item: it, cands: candidates(it.desc, stock) }; });
    var html = '<h2>Equipment from the quote</h2><p class="muted">' + (opts && opts.update ? 'These lines are new on the updated quote for “' + esc(e.name) + '”.' : 'The job “' + esc(e.name) + '” has been created. Below are the equipment lines on the quote.') + ' Pick the matching stock where there is one. Lines that are not in your stock yet are added to the booking exactly as written (with no stock reserved), so nothing on the quote is lost. Availability is checked for the event dates.</p>';
    rows.forEach(function(r, i){
      var best = r.cands[0], pre = best && best.score >= GOOD;
      var seen = {};
      var opts = '<option value="">Not in my stock yet: add as written</option><option value="__skip">Leave this line out</option>';
      if (r.cands.length) {
        opts += '<optgroup label="Suggested matches">';
        r.cands.forEach(function(c){ seen[c.s.k + '|' + c.s.x.id] = 1; opts += '<option value="' + esc(c.s.k + '|' + c.s.x.id) + '"' + (pre && c === best ? ' selected' : '') + '>' + esc(c.s.x.name) + ' · ' + esc(c.s.label) + ' · ' + freeNow(e, c.s.x) + ' free</option>'; });
        opts += '</optgroup>';
      }
      opts += '<optgroup label="All stock">' + stock.filter(function(s){ return !seen[s.k + '|' + s.x.id]; })
        .sort(function(a, b){ return String(a.x.name).localeCompare(String(b.x.name)); })
        .map(function(s){ return '<option value="' + esc(s.k + '|' + s.x.id) + '">' + esc(s.x.name) + ' · ' + esc(s.label) + ' · ' + freeNow(e, s.x) + ' free</option>'; }).join('') + '</optgroup>';
      html += '<div class="qs-line"><b>' + esc(r.item.qty) + ' ×</b> ' + esc(r.item.desc) +
        '<select id="qs_pick_' + i + '">' + opts + '</select>' +
        '<div class="small muted qs-sec" id="qs_secbox_' + i + '" style="margin-top:6px">If added as written, put it under <select id="qs_sec_' + i + '" style="width:auto;display:inline-block">' + FREE_SECTIONS.map(function(z){ return '<option value="' + z[0] + '"' + (z[0] === guessSection(r.item.desc) ? ' selected' : '') + '>' + esc(z[1]) + '</option>'; }).join('') + '</select></div>' +
        '<div style="margin-top:6px"><label class="small" style="display:inline">Quantity </label><input class="qs-qty" id="qs_qty_' + i + '" type="number" min="1" step="1" value="' + esc(r.item.qty) + '"></div>' +
        (pre ? '<div class="small" style="color:#9be0bf;margin-top:4px">Looks like a good match. Check it.</div>' : (r.cands.length ? '<div class="small muted" style="margin-top:4px">Possible matches only. Choose one if it is right.</div>' : '<div class="small muted" style="margin-top:4px">No match in your stock. It will be added to the booking as written.</div>')) +
        '</div>';
    });
    html += '<label class="multi-row" style="margin-top:12px"><input type="checkbox" id="qs_notes" style="width:22px;height:22px;margin:0"><span>Save any lines I leave out into the job notes</span></label>' +
      '<div id="qs_result" class="small" style="margin-top:10px"></div>' +
      '<button style="margin-top:10px;width:100%" onclick="BackstageQuoteScan.applyEquipment()">Add the chosen equipment</button>' +
      '<button class="secondary" style="margin-top:8px;width:100%" onclick="BackstageQuoteScan.skipEquipment()">Skip, I\'ll do it later</button>';
    ctx = { eventId: eventId, rows: rows, stock: stock, quoteNo: quoteNo };
    openModal(html);
    rows.forEach(function(r, i){
      var sel = $('qs_pick_' + i), box = $('qs_secbox_' + i); if (!sel || !box) return;
      var sync = function(){ box.style.display = sel.value === '' ? '' : 'none'; };
      sel.onchange = sync; sync();
    });
  }

  function applyEquipment(){
    if (!ctx) return;
    var e = (data.events || []).find(function(z){ return z.id === ctx.eventId; }); if (!e) return;
    var added = [], problems = [], leftOut = [];
    document.querySelectorAll('.qs-line').forEach(function(l){ l.style.borderColor = ''; l.style.boxShadow = ''; });
    var bad = function(i, msg){
      problems.push(msg);
      var ln = ($('qs_pick_' + i) || {}).closest ? $('qs_pick_' + i).closest('.qs-line') : null;
      if (ln) { ln.style.borderColor = '#f0c27b'; ln.style.boxShadow = '0 0 0 2px #f0c27b'; }
    };
    ctx.rows.forEach(function(r, i){
      var sel = $('qs_pick_' + i); if (!sel) return;
      var pick = sel.value || '';
      var qty = Math.max(1, Math.floor(Number(($('qs_qty_' + i) || {}).value) || 1));
      if (r.done) return;
      if (pick === '__skip') { leftOut.push(r.item.qty + ' × ' + r.item.desc); return; }
      if (!pick) {      // not in stock yet: keep the line on the booking exactly as written
        var fk = ($('qs_sec_' + i) || {}).value || guessSection(r.item.desc);
        e.sections = e.sections || {}; e.sections[fk] = e.sections[fk] || [];
        e.sections[fk].push({ name: r.item.desc, qty: qty, notes: 'From quote. Not matched to stock yet.', inventoryType: fk, inventoryId: '', asset: '', fromQuote: true, quoteDesc: r.item.desc });
        e.categoryStatuses = e.categoryStatuses || {}; e.categoryStatuses[fk] = e.categoryStatuses[fk] || 'Not Started';
        added.push(qty + ' × ' + r.item.desc);
        r.done = true; sel.disabled = true;
        var q0 = $('qs_qty_' + i); if (q0) q0.disabled = true;
        var sb = $('qs_secbox_' + i); if (sb) sb.style.display = 'none';
        sel.insertAdjacentHTML('afterend', '<div class="small" style="color:#9be0bf;margin-top:4px">Added as written under ' + esc((FREE_SECTIONS.find(function(z){ return z[0] === fk; }) || [fk, fk])[1]) + '</div>');
        return;
      }
      var k = pick.split('|')[0], id = pick.slice(k.length + 1);
      var s = ctx.stock.find(function(z){ return z.k === k && String(z.x.id) === id; });
      if (!s) { bad(i, r.item.desc + ': that stock item could not be found.'); return; }
      var free = freeNow(e, s.x);
      if (qty > free) { bad(i, s.x.name + ': only ' + free + ' free for these dates, ' + qty + ' wanted. Not added.'); return; }
      if (!allocateStock(s.x, e.id, qty, e.date || '', e.endDate || e.date || '')) { bad(i, s.x.name + ': could not be reserved. Not added.'); return; }
      e.sections = e.sections || {}; e.sections[k] = e.sections[k] || [];
      e.sections[k].push({ name: s.x.name, qty: qty, notes: '', inventoryType: k, inventoryId: s.x.id, asset: s.x.asset || '', quoteDesc: r.item.desc });
      e.categoryStatuses = e.categoryStatuses || {}; e.categoryStatuses[k] = e.categoryStatuses[k] || 'Not Started';
      added.push(qty + ' × ' + s.x.name);
      r.done = true; sel.value = ''; sel.disabled = true;      // never added twice if the button is pressed again
      var q = $('qs_qty_' + i); if (q) q.disabled = true;
      sel.insertAdjacentHTML('afterend', '<div class="small" style="color:#9be0bf;margin-top:4px">Added: ' + esc(qty + ' × ' + s.x.name) + '</div>');
    });
    var wantNotes = !!($('qs_notes') || {}).checked;
    if (!problems.length && wantNotes && leftOut.length) {
      e.notes = (e.notes ? e.notes + '\n\n' : '') + 'Quote' + (ctx.quoteNo ? ' ' + ctx.quoteNo : '') + ' lines not added from stock:\n' + leftOut.join('\n');
    }
    if (added.length || (!problems.length && wantNotes && leftOut.length)) {
      try { refreshEventOverallStatus(e); } catch (err) {}
      save();
      try { if (typeof googleAccessToken !== 'undefined' && googleAccessToken && typeof syncGoogleEvent === 'function') syncGoogleEvent(e); } catch (err) {}
    }
    var res = $('qs_result');
    if (problems.length) {
      res.innerHTML = '<div style="padding:10px;border:1px solid #f0c27b;border-radius:10px;background:#2a2417"><b style="color:#f0c27b">' + (added.length ? added.length + ' line(s) were added, but ' : '') + problems.length + ' could not be added:</b><br>• ' + problems.map(esc).join('<br>• ') + '<br><span class="muted">The lines are outlined in amber above. Change the choice or the quantity and press the button again, or skip.</span></div>';
      try { res.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
      return;
    }
    ctx = null;
    closeModal();
    try { viewEventJob(e.id); renderEvents(); renderCreate(); renderEquipment(); } catch (err) {}
    toast(added.length ? '✅ ' + added.length + ' equipment line' + (added.length === 1 ? '' : 's') + ' added to “' + e.name + '”' : 'No equipment lines were added');
  }
  function toast(msg){
    try {
      var t = document.createElement('div');
      t.textContent = msg;
      t.style.cssText = 'position:fixed;left:12px;right:12px;bottom:84px;z-index:99999;padding:14px 16px;border-radius:12px;background:#166534;color:#fff;font-weight:600;text-align:center;box-shadow:0 6px 24px rgba(0,0,0,.5)';
      document.body.appendChild(t);
      setTimeout(function(){ t.style.transition = 'opacity .4s'; t.style.opacity = '0'; setTimeout(function(){ t.remove(); }, 450); }, 3500);
    } catch (err) {}
  }
  function skipEquipment(){
    var e = ctx && (data.events || []).find(function(z){ return z.id === ctx.eventId; });
    ctx = null; closeModal();
    if (e) { try { viewEventJob(e.id); } catch (err) {} }
  }


  /* ------------------------------------------------------------------ *
   *  Same quote number again: update the existing booking
   * ------------------------------------------------------------------ */
  var norm = function(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  function findExisting(no){
    no = String(no || '').trim(); if (!no) return null;
    var re = new RegExp('(^|[\\s·])Quote\\s+' + no.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])', 'i');
    var evs = data.events || [];
    return evs.find(function(e){ return String(e.quoteNo || '') === no; }) || evs.find(function(e){ return re.test(String(e.notes || '')); }) || null;
  }
  var upd = null;   // { eventId, parsed, changes }
  function fmt(d){ if (!d) return '(none)'; var m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + '/' + m[2] + '/' + m[1] : d; }
  function startUpdate(eventId){
    var e = (data.events || []).find(function(z){ return z.id === eventId; }); var p = scanned;
    if (!e || !p) { alert('Please scan the quote again.'); return; }
    styleOnce();
    var ch = { fields: [], qty: [], added: [], removed: [], note: '' };
    [['name', 'Job name', p.eventName, e.name], ['date', 'Event date', p.eventDate, e.date], ['onsiteDate', 'Onsite date', p.onsiteDate, e.onsiteDate], ['endDate', 'End date', p.endDate, e.endDate]].forEach(function(f){
      if (f[2] && f[2] !== f[3]) ch.fields.push({ key: f[0], label: f[1], to: f[2], from: f[3] || '' });
    });
    var old = e.quoteLines;
    var hasLines = Object.keys(e.sections || {}).some(function(k){ return (e.sections[k] || []).length; });
    if (!Array.isArray(old) && !hasLines) old = [];   // an empty booking: every quote line counts as new
    if (!Array.isArray(old)) ch.note = 'This booking was made before updates were supported, so I do not have its earlier list of quote lines. Only the job name and dates can be compared.';
    else {
      var oldMap = {}, newMap = {};
      old.forEach(function(it){ oldMap[norm(it.desc)] = it; });
      (p.items || []).forEach(function(it){ newMap[norm(it.desc)] = it; });
      function lineFor(it){
        var hit = null; Object.keys(e.sections || {}).forEach(function(k){ (e.sections[k] || []).forEach(function(l, i){ if (!hit && l.quoteDesc && norm(l.quoteDesc) === norm(it.desc)) hit = { k: k, i: i, line: l }; }); });
        return hit;
      }
      (p.items || []).forEach(function(it){
        var o = oldMap[norm(it.desc)];
        if (!o) ch.added.push(it);
        else if (Number(o.qty) !== Number(it.qty)) { var h = lineFor(it); if (h && Number(h.line.qty) !== Number(it.qty)) ch.qty.push({ it: it, from: h.line.qty, hit: h }); }
      });
      old.forEach(function(o){ if (!newMap[norm(o.desc)]) { var h = lineFor(o); if (h) ch.removed.push({ it: o, hit: h }); } });
    }
    upd = { eventId: eventId, parsed: p, ch: ch };
    var html = '<h2>Update “' + esc(e.name) + '”</h2><p class="muted">Quote ' + esc(p.quoteNo) + ' has changed. Tick what you want to apply.</p>';
    var any = false;
    ch.fields.forEach(function(f, i){ any = true; html += '<label class="multi-row"><input type="checkbox" id="qu_f' + i + '" checked style="width:22px;height:22px;margin:0"><span><b>' + esc(f.label) + '</b>: ' + esc(f.key === 'name' ? (f.from || '(none)') : fmt(f.from)) + ' → <b>' + esc(f.key === 'name' ? f.to : fmt(f.to)) + '</b></span></label>'; });
    ch.qty.forEach(function(c, i){ any = true; html += '<label class="multi-row"><input type="checkbox" id="qu_q' + i + '" checked style="width:22px;height:22px;margin:0"><span><b>' + esc(c.hit.line.name) + '</b>: quantity ' + esc(c.from) + ' → <b>' + esc(c.it.qty) + '</b></span></label>'; });
    ch.added.forEach(function(it, i){ any = true; html += '<label class="multi-row"><input type="checkbox" id="qu_a' + i + '" checked style="width:22px;height:22px;margin:0"><span><b>New line:</b> ' + esc(it.qty) + ' × ' + esc(it.desc) + ' <span class="muted small">(you will match it to stock next)</span></span></label>'; });
    ch.removed.forEach(function(c, i){ any = true; html += '<label class="multi-row"><input type="checkbox" id="qu_r' + i + '" style="width:22px;height:22px;margin:0"><span><b>Dropped from the quote:</b> ' + esc(c.hit.line.qty) + ' × ' + esc(c.hit.line.name) + ' <span class="muted small">(tick to remove it from the booking and release the stock)</span></span></label>'; });
    if (ch.note) html += '<p class="small" style="color:#f0c27b">' + esc(ch.note) + '</p>';
    if (!any) html += '<p>Nothing on the booking needs changing. It already matches this quote.</p>';
    html += (any ? '<button style="margin-top:10px;width:100%" onclick="BackstageQuoteScan.applyUpdate()">Apply the ticked changes</button>' : '') + '<button class="secondary" style="margin-top:8px;width:100%" onclick="BackstageQuoteScan.cancelUpdate()">' + (any ? 'Cancel' : 'Close') + '</button><div id="qu_result" class="small" style="margin-top:8px"></div>';
    openModal(html);
  }
  function cancelUpdate(){ upd = null; closeModal(); }
  function applyUpdate(){
    if (!upd) return;
    var e = (data.events || []).find(function(z){ return z.id === upd.eventId; }); if (!e) return;
    var ch = upd.ch, p = upd.parsed, done = [], warn = [];
    var on = function(id){ var el = $(id); return !!(el && el.checked); };
    // 1. name and dates
    var dateChanged = false;
    ch.fields.forEach(function(f, i){
      if (!on('qu_f' + i)) return;
      e[f.key] = f.to; done.push(f.label + ' → ' + (f.key === 'name' ? f.to : fmt(f.to)));
      if (f.key === 'date' || f.key === 'endDate') dateChanged = true;
    });
    if (e.endDate && e.date && e.endDate < e.date) e.endDate = e.date;
    if (dateChanged) {
      // keep the stock reservations on the same dates as the booking
      Object.keys(e.sections || {}).forEach(function(k){ (e.sections[k] || []).forEach(function(l){
        if (!l.inventoryId) return;
        var inv = null; try { inv = inventoryForEventLine(l); } catch (err) {}
        var a = inv && (inv.allocations || []).find(function(z){ return String(z.jobId) === String(e.id); }); if (!a) return;
        var free = 0; try { free = stockAvailable(inv, e.date || '', e.id, e.endDate || e.date || ''); } catch (err) {}
        if (free < Number(a.qty || 0)) warn.push(l.name + ': only ' + free + ' free for the new dates but ' + a.qty + ' are booked. Please check.');
        a.date = e.date || ''; a.endDate = e.endDate || e.date || '';
      }); });
    }
    var j = (data.jobs || []).find(function(z){ return z.id === e.avJobId; });
    if (j) { j.name = e.name; j.date = e.date; j.onsiteDate = e.onsiteDate; j.endDate = e.endDate; }
    // 2. quantity changes (same rules as editing a quantity on the booking)
    ch.qty.forEach(function(c, i){
      if (!on('qu_q' + i)) return;
      var l = c.hit.line, newQty = Math.max(1, Math.floor(Number(c.it.qty) || 1)), oldQty = Math.max(1, Number(l.qty) || 1);
      if (l.inventoryId) {
        var inv = null; try { inv = inventoryForEventLine(l); } catch (err) {}
        if (inv) {
          if (newQty > oldQty) {
            var add = newQty - oldQty, avail = 0; try { avail = stockAvailable(inv, e.date || '', e.id, e.endDate || e.date || ''); } catch (err) {}
            if (avail < add || !allocateStock(inv, e.id, add, e.date || '', e.endDate || e.date || '')) { warn.push(l.name + ': only ' + avail + ' more available, so the quantity stays at ' + oldQty + '.'); return; }
          } else releaseStock(inv, e.id, oldQty - newQty);
        }
      }
      l.qty = newQty; if (l.allocatedQty != null) l.allocatedQty = Math.min(newQty, Number(l.allocatedQty) || 0);
      l.shortageQty = Math.max(0, newQty - (Number(l.allocatedQty) || 0));
      done.push(l.name + ' quantity ' + oldQty + ' → ' + newQty);
    });
    // 3. removals (highest position first so the others stay put)
    ch.removed.map(function(c, i){ return { c: c, i: i }; }).filter(function(x){ return on('qu_r' + x.i); })
      .sort(function(a, b){ return b.c.hit.i - a.c.hit.i; }).forEach(function(x){
        var h = x.c.hit, l = h.line, arr = e.sections[h.k]; var at = arr.indexOf(l); if (at < 0) return;
        if (l.inventoryId) { var inv = null; try { inv = inventoryForEventLine(l); } catch (err) {} if (inv) releaseStock(inv, e.id, l.allocatedQty != null ? Number(l.allocatedQty) : (Number(l.qty) || 1)); }
        arr.splice(at, 1); if (!arr.length && e.categoryStatuses) delete e.categoryStatuses[h.k];
        done.push('Removed ' + l.name);
      });
    // 4. remember the new quote, and leave a note
    var added = ch.added.filter(function(it, i){ return on('qu_a' + i); });
    var ignoredAdds = ch.added.filter(function(it, i){ return !on('qu_a' + i); });
    e.quoteNo = p.quoteNo || e.quoteNo;
    var keep = (Array.isArray(e.quoteLines) ? e.quoteLines : []).filter(function(o){ return !(p.items || []).some(function(it){ return norm(it.desc) === norm(o.desc); }); });
    e.quoteLines = (p.items || []).filter(function(it){ return ignoredAdds.indexOf(it) < 0; }).map(function(it){ return { desc: it.desc, qty: it.qty }; });
    if (done.length || added.length) {
      var d = new Date().toLocaleDateString('en-GB');
      e.notes = (e.notes ? e.notes + '\n\n' : '') + 'Updated from quote ' + (p.quoteNo || '') + ' on ' + d + ': ' + (done.concat(added.map(function(it){ return 'new line ' + it.qty + ' × ' + it.desc; })).join('; '));
    }
    try { refreshEventOverallStatus(e); } catch (err) {}
    try { save(); } catch (err) {}
    try { if (typeof googleAccessToken !== 'undefined' && googleAccessToken && typeof syncGoogleEvent === 'function') syncGoogleEvent(e); } catch (err) {}
    upd = null;
    try { if (typeof api.onUpdated === 'function') api.onUpdated(e); } catch (err) { console.warn(err); }
    if (warn.length) { alert('Updated, but please check:\n\n' + warn.join('\n')); }
    closeModal();
    try { viewEventJob(e.id); renderEvents(); renderCreate(); renderEquipment(); } catch (err) {}
    if (added.length) setTimeout(function(){ try { showEquipmentMatch(e.id, added, p.quoteNo, { update: true }); } catch (err) { console.error(err); } }, 250);
  }

  /* ------------------------------------------------------------------ *
   *  Hook into the app
   * ------------------------------------------------------------------ */
  function hook(){
    if (typeof window.newEventJob === 'function' && !window.newEventJob.__qs) {
      var origNew = window.newEventJob;
      window.newEventJob = function(){ pending = null; scanned = null; pages = 0; var r = origNew.apply(this, arguments); try { injectScanUI(); } catch (e) { console.warn(e); } return r; };
      window.newEventJob.__qs = true;
    }
    if (typeof window.addEventJob === 'function' && !window.addEventJob.__qs) {
      var origAdd = window.addEventJob;
      window.addEventJob = async function(){
        var before = (data.events || []).length, grab = pending;
        var r = await origAdd.apply(this, arguments);
        if (grab && (data.events || []).length > before) {
          var ev = data.events[data.events.length - 1];
          pending = null;
          if (grab.quoteNo) { ev.quoteNo = grab.quoteNo; ev.quoteLines = grab.items.map(function(it){ return { desc: it.desc, qty: it.qty }; }); try { save(); } catch (e) {} }
          if (grab.items.length) setTimeout(function(){ try { showEquipmentMatch(ev.id, grab.items, grab.quoteNo); } catch (e) { console.error(e); } }, 200);
        }
        return r;
      };
      window.addEventJob.__qs = true;
    }
  }

  // Feed files in from elsewhere (e.g. the Quotes inbox) once New Event Job is open.
  function scanFiles(files){ if (!$('qs_msg')) injectScanUI(); return onPick({ files: files, value: '' }); }

  api = { _setScanned: function(p){ scanned = p; }, startUpdate: startUpdate, applyUpdate: applyUpdate, cancelUpdate: cancelUpdate, findExisting: findExisting, scanFiles: scanFiles, lastSkew: 0, _prep: prepImage, parseQuote: parseQuote, addPage: addPage, findDates: findDates, candidates: candidates, tokens: tokens, score: score, looksLikeOrganisation: looksLikeOrganisation, applyEquipment: applyEquipment, skipEquipment: skipEquipment, showEquipmentMatch: showEquipmentMatch, readText: readText, readPdf: readPdf, groupPdfItems: groupPdfItems, GOOD: GOOD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.BackstageQuoteScan = api; hook(); }
})();
