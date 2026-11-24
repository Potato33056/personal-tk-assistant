const maxFiles=60000;
const maxBytes=1073741824;
const utf8=new TextEncoder();
const crcTable=Uint32Array.from({length:256},(_,value)=>{
  for(let bit=0;bit<8;bit++)value=value&1?(value>>>1)^0xedb88320:value>>>1;
  return value;
});

function crc32(bytes){
  let value=0xffffffff;
  for(const byte of bytes)value=(value>>>8)^crcTable[(value^byte)&0xff];
  return (value^0xffffffff)>>>0;
}

function contentHeader(data,offset,entry,time,day){
  data.setUint16(offset,0x0800,true);
  data.setUint16(offset+4,time,true);
  data.setUint16(offset+6,day,true);
  data.setUint32(offset+8,entry.crc,true);
  data.setUint32(offset+12,entry.size,true);
  data.setUint32(offset+16,entry.size,true);
  data.setUint16(offset+20,entry.name.length,true);
}

export class StoreZipWriter{
  constructor(date=new Date()){
    this.entries=[];
    this.paths=new Set();
    this.parts=[];
    this.bytes=0;
    this.directoryBytes=0;
    this.time=(date.getHours()<<11)|(date.getMinutes()<<5)|(date.getSeconds()>>1);
    this.day=((Math.min(2107,Math.max(1980,date.getFullYear()))-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate();
  }
  fits(path,size){
    return this.entries.length<maxFiles&&this.bytes+this.directoryBytes+76+utf8.encode(path).length*2+size+22<=maxBytes;
  }
  add(path,bytes){
    const name=utf8.encode(path);
    if(!path||path.split('/').some(part=>!part||part==='.'||part==='..'||/[\\:*?"<>|\u0000-\u001f\u007f]/.test(part))||
      this.paths.has(path.toLowerCase())||name.length>65535)throw new Error('压缩包文件路径无效。');
    if(!this.fits(path,bytes.length))throw new Error('压缩包文件大小超过上限。');
    const entry={name,size:bytes.length,crc:crc32(bytes),offset:this.bytes};
    const header=new Uint8Array(30+name.length);
    const data=new DataView(header.buffer);
    data.setUint32(0,0x04034b50,true);
    data.setUint16(4,20,true);
    contentHeader(data,6,entry,this.time,this.day);
    header.set(name,30);
    this.parts.push(header,bytes);
    this.entries.push(entry);
    this.paths.add(path.toLowerCase());
    this.bytes+=header.length+bytes.length;
    this.directoryBytes+=46+name.length;
  }
  finish(){
    const directory=new Uint8Array(this.directoryBytes+22);
    const data=new DataView(directory.buffer);
    let offset=0;
    for(const entry of this.entries){
      data.setUint32(offset,0x02014b50,true);
      data.setUint16(offset+4,20,true);
      data.setUint16(offset+6,20,true);
      contentHeader(data,offset+8,entry,this.time,this.day);
      data.setUint32(offset+42,entry.offset,true);
      directory.set(entry.name,offset+46);
      offset+=46+entry.name.length;
    }
    data.setUint32(offset,0x06054b50,true);
    data.setUint16(offset+8,this.entries.length,true);
    data.setUint16(offset+10,this.entries.length,true);
    data.setUint32(offset+12,this.directoryBytes,true);
    data.setUint32(offset+16,this.bytes,true);
    return new Blob([...this.parts,directory],{type:'application/zip'});
  }
}
