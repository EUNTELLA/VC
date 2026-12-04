// Created: 2026-12-02 22:03:14
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type); const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, crc]);
}
function rounded(x, y, left, top, width, height, radius) {
  const dx = Math.max(Math.abs(x - left - width / 2) - (width / 2 - radius), 0);
  const dy = Math.max(Math.abs(y - top - height / 2) - (height / 2 - radius), 0);
  return dx * dx + dy * dy <= radius * radius;
}
function white(x, y) {
  return (rounded(x,y,27,30,46,43,6) && !rounded(x,y,30,33,40,37,3))
    || rounded(x,y,36.5,24,3,13,1.5) || rounded(x,y,60.5,24,3,13,1.5)
    || rounded(x,y,28,41.5,44,3,1.5)
    || [[38,53],[52,53],[38,62],[52,62]].some(([left,top]) => rounded(x,y,left,top-1.5,4,3,1.5));
}
for (const size of [180, 192, 512]) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    let samples=0;
    for (const dy of [.25,.75]) for (const dx of [.25,.75]) if (white((x+dx)/size*100,(y+dy)/size*100)) samples++;
    const offset=y*(size*4+1)+1+x*4;
    [38,61,48].forEach((value,index) => raw[offset+index]=Math.round(value+([245,243,236][index]-value)*samples/4));
    raw[offset+3]=255;
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
  fs.writeFileSync(path.join(__dirname, '..', 'frontend', `icon-${size}.png`), png);
}
