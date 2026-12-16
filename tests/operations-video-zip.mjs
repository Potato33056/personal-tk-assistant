import assert from 'node:assert/strict';

export function unzip(bytes){
  const files=new Map();
  let offset=0;
  while(bytes.readUInt32LE(offset)===0x04034b50){
    assert.equal(bytes.readUInt16LE(offset+8),0);
    const size=bytes.readUInt32LE(offset+18),len=bytes.readUInt16LE(offset+26);
    const start=offset+30+len+bytes.readUInt16LE(offset+28);
    const path=bytes.subarray(offset+30,offset+30+len).toString();
    assert.ok(!files.has(path));
    files.set(path,bytes.subarray(start,start+size));
    offset=start+size;
  }
  assert.equal(bytes.readUInt32LE(offset),0x02014b50);
  return files;
}
