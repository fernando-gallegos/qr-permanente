/* Códigos QR sin conexión ni dependencias: texto en UTF-8, versiones 1 a 20, niveles L, M, Q y H (norma ISO/IEC 18004).
   const q = QR.crear("https://ejemplo.com", "M");   QR.svg(q)   QR.pintar(canvas, q, 8)   QR.verificar(q) */
const QR = (() => {
  const NIVELES = "LMQH", MAXIMA = 20;
  // Reparto de cada versión, con los niveles L, M, Q y H seguidos: bytes de corrección por bloque y número de bloques.
  const REPARTO = [
    [7,1, 10,1, 13,1, 17,1], [10,1, 16,1, 22,1, 28,1], [15,1, 26,1, 18,2, 22,2], [20,1, 18,2, 26,2, 16,4], [26,1, 24,2, 18,4, 22,4],
    [18,2, 16,4, 24,4, 28,4], [20,2, 18,4, 18,6, 26,5], [24,2, 22,4, 22,6, 26,6], [30,2, 22,5, 20,8, 24,8], [18,4, 26,5, 24,8, 28,8],
    [20,4, 30,5, 28,8, 24,11], [24,4, 22,8, 26,10, 28,11], [26,4, 22,9, 24,12, 22,16], [30,4, 24,9, 20,16, 24,16], [22,6, 24,10, 30,12, 24,18],
    [24,6, 28,10, 24,17, 30,16], [28,6, 28,11, 28,16, 28,19], [30,6, 26,13, 28,18, 28,21], [28,7, 26,14, 26,21, 26,25], [28,8, 26,16, 30,20, 28,25],
  ];
  // Centros de los cuadros de alineación entre el 6 y el último, a partir de la versión 7.
  const CENTROS = [[22], [24], [26], [28], [30], [32], [34], [26,46], [26,48], [26,50], [30,54], [30,56], [30,58], [34,62]];
  const ESQUINA = [0b1111111, 0b1000001, 0b1011101, 0b1011101, 0b1011101, 0b1000001, 0b1111111], CUADRO = [0b11111, 0b10001, 0b10101, 0b10001, 0b11111];
  const MASCARAS = [   // f, fila; c, columna
    (f, c) => (f + c) % 2, f => f % 2, (f, c) => c % 3, (f, c) => (f + c) % 3, (f, c) => ((f >> 1) + Math.floor(c / 3)) % 2,
    (f, c) => f * c % 6, (f, c) => (f * c % 2 + f * c % 3) % 2, (f, c) => (f + c + f * c % 3) % 2,
  ].map(resto => (f, c) => resto(f, c) === 0 ? 1 : 0);

  // ---- Corrección de errores: se multiplica sumando logaritmos ----
  const EXP = [1], LOG = [];
  while (EXP.length < 255) { const x = EXP[EXP.length - 1] * 2; EXP.push(x > 255 ? x ^ 0x11d : x); }
  EXP.forEach((x, i) => { LOG[x] = i; });
  const por = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
  function correccion(datos, n) {   // resto de dividir los datos entre (x - α⁰)(x - α¹)…, con el coeficiente mayor delante
    let divisor = [1];
    for (let i = 0; i < n; i++) divisor = [...divisor, 0].map((k, j) => k ^ por(j && divisor[j - 1], EXP[i]));
    const r = [...datos, ...Array(n).fill(0)];
    datos.forEach((_, i) => { const veces = r[i]; divisor.forEach((k, j) => { r[i + j] ^= por(k, veces); }); });
    return r.slice(datos.length);
  }
  const grado = x => 31 - Math.clz32(x);
  function protegido(dato, divisor) {   // para los bits de formato y de versión
    const g = grado(divisor); let r = dato << g;
    while (grado(r) >= g) r ^= divisor << grado(r) - g;
    return dato << g | r;
  }
  const bitsFormato = (nivel, mascara) => protegido([1, 0, 3, 2][NIVELES.indexOf(nivel)] << 3 | mascara, 0b10100110111) ^ 0b101010000010010;
  const bitsVersion = v => protegido(v, 0b1111100100101);

  // ---- Dibujo: null es una casilla libre para datos ----
  function plantilla(v) {
    const n = 17 + 4 * v, g = Array.from({ length: n }, () => Array(n).fill(null));
    const sello = (f, c, dibujo, ancho) => dibujo.forEach((fila, i) => { for (let j = 0; j < ancho; j++) g[f + i][c + j] = fila >> ancho - 1 - j & 1; });
    for (const [f, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) { sello(f && f - 1, c && c - 1, Array(8).fill(0), 8); sello(f, c, ESQUINA, 7); }
    const centros = v < 2 ? [] : [6, ...CENTROS[v - 7] ?? [], n - 7];
    for (const f of centros) for (const c of centros) if (g[f][c] === null) sello(f - 2, c - 2, CUADRO, 5);
    for (let i = 8; i < n - 8; i++) g[6][i] = g[i][6] = 1 - i % 2;
    if (v > 6) for (let i = 0; i < 18; i++) { const a = Math.floor(i / 3), b = n - 11 + i % 3; g[a][b] = g[b][a] = bitsVersion(v) >> i & 1; }
    casillasFormato(n).flat().forEach(([f, c]) => { g[f][c] = 0; }); g[n - 8][8] = 1;
    return g;
  }
  function casillasFormato(n) {   // las dos copias, del bit 0 al 14; la primera rodea la esquina y se salta la línea de puntos
    const salta = [0, 1, 2, 3, 4, 5, 7, 8], bits = [...Array(15).keys()];
    return [bits.map(i => i < 8 ? [salta[i], 8] : [8, salta[14 - i]]), bits.map(i => i < 8 ? [8, n - 1 - i] : [n - 15 + i, 8])];
  }
  function camino(g) {   // casillas libres en el orden de los datos: columnas de dos en dos desde la derecha, subiendo y bajando
    const n = g.length, columnas = [...Array(n).keys()].filter(c => c !== 6).reverse(), r = [];
    for (let p = 0; p < columnas.length; p += 2) for (let i = 0; i < n; i++) {
      const f = p % 4 ? i : n - 1 - i;
      for (const c of columnas.slice(p, p + 2)) if (g[f][c] === null) r.push([f, c]);
    }
    return r;
  }

  // ---- Datos ----
  const planos = [];
  function plano(v, nivel) {   // casillas de una versión y cómo se reparten sus bytes en bloques
    const { base, libres } = planos[v] || (planos[v] = (g => ({ base: g, libres: camino(g) }))(plantilla(v)));
    const [extra, bloques] = REPARTO[v - 1].slice(2 * NIVELES.indexOf(nivel)), datos = (libres.length >> 3) - extra * bloques;
    const largos = Array.from({ length: bloques }, (_, i) => Math.floor((datos + i) / bloques));   // los más largos, al final
    return { base, libres, extra, datos, largos };
  }
  const cabecera = v => 4 + (v < 10 ? 8 : 16), cabe = (v, nivel) => plano(v, nivel).datos - Math.ceil(cabecera(v) / 8);
  const binario = (x, n) => x.toString(2).padStart(n, "0"), aBytes = s => s.match(/.{8}/g).map(x => parseInt(x, 2));
  const trenza = xs => xs[xs.length - 1].flatMap((_, i) => xs.filter(x => i < x.length).map(x => x[i]));   // el primer byte de cada bloque, luego el segundo…

  function molestia(filas) {   // cuanto más baja, más fácil de leer: sin rachas, manchas ni dibujos parecidos a las esquinas
    const n = filas.length, lineas = [...filas, ...filas.map((_, c) => filas.map(f => f[c]))].map(l => l.join("")); let p = 0;
    for (const l of lineas) {
      for (const [racha] of l.matchAll(/0{5,}|1{5,}/g)) p += racha.length - 2;
      p += 40 * [...l.matchAll(/(?=10111010000|00001011101)/g)].length;
    }
    for (let f = 1; f < n; f++) for (let c = 1; c < n; c++) if ([0, 4].includes(filas[f][c] + filas[f - 1][c] + filas[f][c - 1] + filas[f - 1][c - 1])) p += 3;
    const oscuras = lineas.slice(0, n).join("").replace(/0/g, "").length;
    return p + 10 * Math.floor(Math.abs(oscuras / (n * n) - 0.5) * 20);
  }

  function crear(texto, nivel = "M") {
    if (nivel.length !== 1 || !NIVELES.includes(nivel)) throw Error("Nivel de corrección no válido: " + nivel);
    const bytes = [...new TextEncoder().encode(texto)]; if (!bytes.length) throw Error("El texto está vacío");
    let version = 1; while (version <= MAXIMA && bytes.length > cabe(version, nivel)) version++;
    if (version > MAXIMA) throw Error(`Texto demasiado largo para el QR: ocupa ${bytes.length} bytes y caben ${capacidad(nivel)}`);
    const { base, libres, extra, datos, largos } = plano(version, nivel);
    // 0100 es «bytes»; después, cuántos son, los datos, el cierre y el relleno
    const todo = aBytes(("0100" + binario(bytes.length, cabecera(version) - 4) + bytes.map(b => binario(b, 8)).join("")) + "0000");
    for (let i = 0; todo.length < datos; i++) todo.push(i % 2 ? 0x11 : 0xec);
    let desde = 0; const bloques = largos.map(l => todo.slice(desde, desde += l));
    const bits = [...trenza(bloques), ...trenza(bloques.map(b => correccion(b, extra)))].map(b => binario(b, 8)).join("");
    const opciones = MASCARAS.map((tapa, mascara) => {
      const filas = base.map(f => [...f]), formato = bitsFormato(nivel, mascara);
      libres.forEach(([f, c], i) => { filas[f][c] = (bits[i] ?? 0) ^ tapa(f, c); });
      for (const copia of casillasFormato(filas.length)) copia.forEach(([f, c], i) => { filas[f][c] = formato >> i & 1; });
      return { filas, mascara, p: molestia(filas) };
    });
    const { filas, mascara } = opciones.reduce((a, b) => b.p < a.p ? b : a);
    return { version, nivel, mascara, size: filas.length, bytes: bytes.length, filas };
  }
  const capacidad = (nivel = "M") => cabe(MAXIMA, nivel);

  // Vuelve a leer lo dibujado: las dos copias del formato, la corrección de cada bloque y el texto. No sustituye a probarlo con un teléfono.
  function verificar({ filas }) {
    const r = { formato: false, rs: false, texto: null }, n = filas.length, version = (n - 17) / 4;
    const [a, b] = casillasFormato(n).map(copia => copia.reduce((s, [f, c], i) => s | filas[f][c] << i, 0));
    const [nivel, mascara] = [...NIVELES].flatMap(l => MASCARAS.map((_, m) => [l, m])).find(([l, m]) => bitsFormato(l, m) === a) ?? [];
    if (!nivel || a !== b) return r; r.formato = true;
    const { libres, extra, largos } = plano(version, nivel), leidos = aBytes(libres.map(([f, c]) => filas[f][c] ^ MASCARAS[mascara](f, c)).join(""));
    const bloques = largos.map(() => []); let i = 0;
    for (const tramo of [largos, largos.map(() => extra)]) for (let j = 0; j < tramo[tramo.length - 1]; j++) tramo.forEach((l, k) => { if (j < l) bloques[k].push(leidos[i++]); });
    r.rs = bloques.every(x => EXP.slice(0, extra).every(raiz => x.reduce((s, y) => por(s, raiz) ^ y, 0) === 0));   // un bloque bueno da cero en cada raíz
    const bits = bloques.flatMap((x, k) => x.slice(0, largos[k])).map(x => binario(x, 8)).join(""), h = cabecera(version), largo = parseInt(bits.slice(4, h), 2);
    if (bits.startsWith("0100")) r.texto = new TextDecoder().decode(new Uint8Array(aBytes(bits.slice(h, h + 8 * largo))));
    return r;
  }

  function svg({ filas, size }, { borde = 4, fg = "#000000", bg = "#ffffff", px = 0, titulo = "Código QR" } = {}) {
    const lado = size + 2 * borde, tam = px ? ` width="${px}" height="${px}"` : "";
    const d = filas.map((fila, f) => [...fila.join("").matchAll(/1+/g)].map(({ 0: { length: l }, index }) => `M${index + borde} ${f + borde}h${l}v1h-${l}z`).join("")).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}"${tam} shape-rendering="crispEdges" role="img" aria-label="${titulo}"><rect width="100%" height="100%" fill="${bg}"/><path fill="${fg}" d="${d}"/></svg>`;
  }
  function pintar(lienzo, { filas, size }, escala, { borde = 4, fg = "#000000", bg = "#ffffff" } = {}) {
    lienzo.width = lienzo.height = (size + 2 * borde) * escala; const c = lienzo.getContext("2d");
    c.fillStyle = bg; c.fillRect(0, 0, lienzo.width, lienzo.height); c.fillStyle = fg;
    filas.forEach((fila, f) => fila.forEach((x, i) => { if (x) c.fillRect((i + borde) * escala, (f + borde) * escala, escala, escala); }));
  }
  return { crear, svg, pintar, verificar, capacidad, bitsFormato, bitsVersion };
})();
