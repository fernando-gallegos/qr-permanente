/* qr.js — generador de códigos QR sin conexión (modo byte, UTF-8, versiones 1 a 20, niveles L/M/Q/H).
   Escrito para este proyecto siguiendo la norma ISO/IEC 18004 (tablas de bloques y polinomio 0x11D).
   Sin dependencias. Uso: const q = QR.crear("https://ejemplo.com", "M"); QR.svg(q); QR.pintar(canvas, q, 8). */
(function (g) {
  "use strict";
  var MAXV = 20;
  var ECC_PB = [ // codewords de corrección por bloque [L,M,Q,H][versión]
    [-1,7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28],
    [-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26],
    [-1,13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30],
    [-1,17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28]];
  var N_BLQ = [ // número de bloques
    [-1,1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8],
    [-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16],
    [-1,1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20],
    [-1,1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25]];
  var NIVEL = { L: 0, M: 1, Q: 2, H: 3 };
  var FMT = [1, 0, 3, 2]; // bits de formato para L,M,Q,H

  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
  function divisor(deg) {
    var r = []; for (var i = 0; i < deg; i++) r.push(0); r[deg - 1] = 1; var raiz = 1;
    for (i = 0; i < deg; i++) { for (var j = 0; j < deg; j++) { r[j] = mul(r[j], raiz); if (j + 1 < deg) r[j] ^= r[j + 1]; } raiz = mul(raiz, 2); }
    return r;
  }
  function resto(datos, div) {
    var r = div.map(function () { return 0; });
    datos.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); });
    return r;
  }
  function modulosBrutos(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function datosCW(v, e) { return Math.floor(modulosBrutos(v) / 8) - ECC_PB[e][v] * N_BLQ[e][v]; }
  function bit(x, i) { return ((x >>> i) & 1) !== 0; }
  function posAlineacion(v) {
    if (v === 1) return [];
    var n = Math.floor(v / 7) + 2, tam = v * 4 + 17;
    var paso = (v === 32) ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    var r = [6]; for (var p = tam - 7; r.length < n; p -= paso) r.splice(1, 0, p);
    return r;
  }
  function bitsFormato(e, mask) {
    var d = (FMT[e] << 3) | mask, rem = d;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((d << 10) | rem) ^ 0x5412;
  }
  function bitsVersion(v) {
    var rem = v; for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    return (v << 12) | rem;
  }
  function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); }

  function QRObj(v, e) {
    this.version = v; this.nivel = e; this.size = v * 4 + 17; this.mask = -1;
    this.m = []; this.f = [];
    for (var y = 0; y < this.size; y++) { this.m.push(new Array(this.size).fill(false)); this.f.push(new Array(this.size).fill(false)); }
  }
  QRObj.prototype.get = function (x, y) { return x >= 0 && y >= 0 && x < this.size && y < this.size && this.m[y][x]; };
  QRObj.prototype.fn = function (x, y, c) { this.m[y][x] = c; this.f[y][x] = true; };
  QRObj.prototype.formato = function (mask) {
    var b = bitsFormato(this.nivel, mask), s = this.size, i;
    for (i = 0; i <= 5; i++) this.fn(8, i, bit(b, i));
    this.fn(8, 7, bit(b, 6)); this.fn(8, 8, bit(b, 7)); this.fn(7, 8, bit(b, 8));
    for (i = 9; i < 15; i++) this.fn(14 - i, 8, bit(b, i));
    for (i = 0; i < 8; i++) this.fn(s - 1 - i, 8, bit(b, i));
    for (i = 8; i < 15; i++) this.fn(8, s - 15 + i, bit(b, i));
    this.fn(8, s - 8, true);
  };
  QRObj.prototype.funciones = function () {
    var s = this.size, i, self = this;
    for (i = 0; i < s; i++) { this.fn(6, i, i % 2 === 0); this.fn(i, 6, i % 2 === 0); }
    function buscador(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < s && y >= 0 && y < s) self.fn(x, y, d !== 2 && d !== 4);
      }
    }
    buscador(3, 3); buscador(s - 4, 3); buscador(3, s - 4);
    var pa = posAlineacion(this.version), n = pa.length;
    for (i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) this.fn(pa[i] + dx, pa[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    this.formato(0);
    if (this.version >= 7) {
      var bv = bitsVersion(this.version);
      for (i = 0; i < 18; i++) { var c = bit(bv, i), a = s - 11 + i % 3, b = Math.floor(i / 3); this.fn(a, b, c); this.fn(b, a, c); }
    }
  };
  function recorrido(q, cb) { // orden de lectura/escritura de módulos de datos
    var s = q.size, i = 0;
    for (var right = s - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < s; vert++) for (var j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? s - 1 - vert : vert;
        if (!q.f[y][x]) { cb(x, y, i); i++; }
      }
    }
    return i;
  }
  function enmascara(q, mask) {
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) {
      var inv;
      switch (mask) {
        case 0: inv = (x + y) % 2 === 0; break;
        case 1: inv = y % 2 === 0; break;
        case 2: inv = x % 3 === 0; break;
        case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: inv = x * y % 2 + x * y % 3 === 0; break;
        case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break;
        default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
      if (!q.f[y][x] && inv) q.m[y][x] = !q.m[y][x];
    }
  }
  function penalizacion(q) {
    var s = q.size, p = 0, x, y, i, oscuros = 0, run, col;
    var pat1 = [1,0,1,1,1,0,1,0,0,0,0], pat2 = [0,0,0,0,1,0,1,1,1,0,1];
    function lin(get) {
      var r = 0; run = 1;
      for (i = 1; i < s; i++) { if (get(i) === get(i - 1)) { run++; if (run === 5) r += 3; else if (run > 5) r++; } else run = 1; }
      for (i = 0; i + 11 <= s; i++) {
        var a = true, b = true;
        for (var k = 0; k < 11; k++) { var v = get(i + k) ? 1 : 0; if (v !== pat1[k]) a = false; if (v !== pat2[k]) b = false; }
        if (a) r += 40; if (b) r += 40;
      }
      return r;
    }
    for (y = 0; y < s; y++) { p += lin(function (k) { return q.m[y][k]; }); }
    for (x = 0; x < s; x++) { p += lin(function (k) { return q.m[k][x]; }); }
    for (y = 0; y < s; y++) for (x = 0; x < s; x++) {
      if (q.m[y][x]) oscuros++;
      if (x + 1 < s && y + 1 < s && q.m[y][x] === q.m[y][x + 1] && q.m[y][x] === q.m[y + 1][x] && q.m[y][x] === q.m[y + 1][x + 1]) p += 3;
    }
    var tot = s * s; p += (Math.ceil(Math.abs(oscuros * 20 - tot * 10) / tot) - 1) * 10;
    return p;
  }

  function crear(texto, nivel) {
    var e = NIVEL[nivel || "M"]; if (e === undefined) throw new Error("Nivel de corrección no válido: " + nivel);
    var bytes = utf8(String(texto)), v, bitsNec;
    if (!bytes.length) throw new Error("El texto está vacío");
    for (v = 1; v <= MAXV; v++) {
      bitsNec = 4 + (v <= 9 ? 8 : 16) + 8 * bytes.length;
      if (bitsNec <= datosCW(v, e) * 8) break;
    }
    if (v > MAXV) throw new Error("El enlace es demasiado largo para este generador (máximo " + capacidad(nivel) + " caracteres con nivel " + (nivel || "M") + ")");
    var bits = [];
    function put(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, v <= 9 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    var cap = datosCW(v, e) * 8;
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var dcw = []; for (var i = 0; i < bits.length; i += 8) { var by = 0; for (var k = 0; k < 8; k++) by = (by << 1) | bits[i + k]; dcw.push(by); }
    var all = entrelazar(dcw, v, e);
    var q = new QRObj(v, e); q.funciones();
    recorrido(q, function (x, y, i) { q.m[y][x] = i < all.length * 8 && bit(all[i >>> 3], 7 - (i & 7)); });
    var mejor = 0, mp = Infinity;
    for (var m = 0; m < 8; m++) { enmascara(q, m); q.formato(m); var pe = penalizacion(q); if (pe < mp) { mp = pe; mejor = m; } enmascara(q, m); }
    enmascara(q, mejor); q.formato(mejor); q.mask = mejor; q.bytes = bytes.length;
    return q;
  }
  function entrelazar(dcw, v, e) {
    var nb = N_BLQ[e][v], el = ECC_PB[e][v], raw = Math.floor(modulosBrutos(v) / 8);
    var nCortos = nb - raw % nb, lenCorto = Math.floor(raw / nb), div = divisor(el), bl = [], k = 0;
    for (var i = 0; i < nb; i++) {
      var dl = lenCorto - el + (i < nCortos ? 0 : 1), d = dcw.slice(k, k + dl); k += dl;
      var ecc = resto(d, div); if (i < nCortos) d.push(0); bl.push(d.concat(ecc));
    }
    var r = [];
    for (i = 0; i < bl[0].length; i++) bl.forEach(function (b, j) { if (i !== lenCorto - el || j >= nCortos) r.push(b[i]); });
    return r;
  }
  function capacidad(nivel) { return Math.floor((datosCW(MAXV, NIVEL[nivel || "M"]) * 8 - 4 - 16) / 8); }

  /* Lectura de vuelta: descodifica la matriz y comprueba formato, Reed-Solomon y texto. No es un lector de cámara. */
  function verificar(q) {
    var s = q.size, ok = { formato: false, rs: false, texto: null }, i;
    var leido = 0;
    var cand = [];
    for (var e = 0; e < 4; e++) for (var m = 0; m < 8; m++) cand.push([e, m, bitsFormato(e, m)]);
    var a = 0; for (i = 0; i <= 5; i++) a |= (q.m[i][8] ? 1 : 0) << i;
    a |= (q.m[7][8] ? 1 : 0) << 6; a |= (q.m[8][8] ? 1 : 0) << 7; a |= (q.m[8][7] ? 1 : 0) << 8;
    for (i = 9; i < 15; i++) a |= (q.m[8][14 - i] ? 1 : 0) << i;
    var b = 0; for (i = 0; i < 8; i++) b |= (q.m[8][s - 1 - i] ? 1 : 0) << i;
    for (i = 8; i < 15; i++) b |= (q.m[s - 15 + i][8] ? 1 : 0) << i;
    var c = cand.filter(function (x) { return x[2] === a && x[2] === b; })[0];
    if (!c) return ok; ok.formato = true;
    var cp = new QRObj(q.version, c[0]); cp.funciones();
    for (var y = 0; y < s; y++) for (var x = 0; x < s; x++) cp.m[y][x] = q.m[y][x];
    enmascara(cp, c[1]);
    var tot = Math.floor(modulosBrutos(q.version) / 8), cw = new Array(tot).fill(0);
    recorrido(cp, function (x, y, k) { if (k < tot * 8 && cp.m[y][x]) cw[k >>> 3] |= 0x80 >>> (k & 7); });
    var v = q.version, nb = N_BLQ[c[0]][v], el = ECC_PB[c[0]][v], nCortos = nb - tot % nb, lenCorto = Math.floor(tot / nb);
    var blocks = []; for (i = 0; i < nb; i++) blocks.push([]);
    var p = 0;
    for (i = 0; i < lenCorto + 1; i++) for (var j = 0; j < nb; j++) {
      if (i === lenCorto - el && j < nCortos) continue; // hueco de bloque corto
      blocks[j].push(cw[p++]);
    }
    var div = divisor(el), datos = [], rsOk = true;
    blocks.forEach(function (bl, j) {
      var dl = lenCorto - el + (j < nCortos ? 0 : 1), d = bl.slice(0, dl), ecc = bl.slice(dl);
      var r = resto(d, div); if (r.join() !== ecc.join()) rsOk = false; datos = datos.concat(d);
    });
    ok.rs = rsOk;
    var bt = []; datos.forEach(function (d) { for (var k = 7; k >= 0; k--) bt.push((d >>> k) & 1); });
    function rd(n) { var r = 0; for (var k = 0; k < n; k++) r = (r << 1) | bt[leido++]; return r; }
    if (rd(4) === 4) { var n = rd(v <= 9 ? 8 : 16), arr = []; for (i = 0; i < n; i++) arr.push(rd(8)); ok.texto = new TextDecoder().decode(new Uint8Array(arr)); }
    return ok;
  }

  function svg(q, o) {
    o = o || {}; var borde = o.borde === undefined ? 4 : o.borde, fg = o.fg || "#000000", bg = o.bg || "#ffffff", px = o.px || 0;
    var n = q.size + borde * 2, d = "";
    for (var y = 0; y < q.size; y++) {
      for (var x = 0; x < q.size; x++) {
        if (!q.m[y][x]) continue; var x0 = x; while (x + 1 < q.size && q.m[y][x + 1]) x++;
        d += "M" + (x0 + borde) + "," + (y + borde) + "h" + (x - x0 + 1) + "v1h-" + (x - x0 + 1) + "z";
      }
    }
    var tam = px ? ' width="' + px + '" height="' + px + '"' : "";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + " " + n + '"' + tam + ' shape-rendering="crispEdges" role="img" aria-label="Código QR">' +
      '<rect width="100%" height="100%" fill="' + bg + '"/><path d="' + d + '" fill="' + fg + '"/></svg>';
  }
  function pintar(canvas, q, escala, o) {
    o = o || {}; var borde = o.borde === undefined ? 4 : o.borde, n = (q.size + borde * 2) * escala;
    canvas.width = n; canvas.height = n; var c = canvas.getContext("2d");
    c.fillStyle = o.bg || "#ffffff"; c.fillRect(0, 0, n, n); c.fillStyle = o.fg || "#000000";
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.m[y][x]) c.fillRect((x + borde) * escala, (y + borde) * escala, escala, escala);
  }
  g.QR = { crear: crear, svg: svg, pintar: pintar, verificar: verificar, capacidad: capacidad, _bitsVersion: bitsVersion, _bitsFormato: function (n, m) { return bitsFormato(NIVEL[n], m); } };
})(typeof window !== "undefined" ? window : globalThis);
